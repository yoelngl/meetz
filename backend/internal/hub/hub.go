package hub

import (
	"sync"
)

// Hub is a per-meeting broadcast fan-out. It tracks every connected client
// grouped by meetingID and ships any broadcast to everyone in that room.
type Hub struct {
	mu      sync.RWMutex
	rooms   map[string]map[*Client]struct{}
}

func NewHub() *Hub {
	return &Hub{rooms: make(map[string]map[*Client]struct{})}
}

func (h *Hub) Register(meetingID string, c *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if _, ok := h.rooms[meetingID]; !ok {
		h.rooms[meetingID] = make(map[*Client]struct{})
	}
	h.rooms[meetingID][c] = struct{}{}
}

func (h *Hub) Unregister(meetingID string, c *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if room, ok := h.rooms[meetingID]; ok {
		delete(room, c)
		if len(room) == 0 {
			delete(h.rooms, meetingID)
		}
	}
}

// Broadcast sends msg to everyone in meetingID EXCEPT the sender. A client's
// send channel that would block is dropped silently (it will be cleaned up
// when its read pump errors).
func (h *Hub) Broadcast(meetingID string, sender *Client, msg []byte) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	room, ok := h.rooms[meetingID]
	if !ok {
		return
	}
	for c := range room {
		if c == sender {
			continue
		}
		select {
		case c.send <- msg:
		default:
		}
	}
}
