package hub

import (
	"github.com/gofiber/contrib/websocket"
)

// Client wraps one WebSocket connection inside a Hub room.
type Client struct {
	conn *websocket.Conn
	send chan []byte
}

func NewClient(conn *websocket.Conn) *Client {
	return &Client{conn: conn, send: make(chan []byte, 16)}
}

// Writer drains the send channel onto the socket. Returns when the socket is
// closed or a write fails.
func (c *Client) Writer() {
	for msg := range c.send {
		if err := c.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
			return
		}
	}
}

// Close shuts the send channel so Writer exits; the caller still needs to
// close the underlying conn.
func (c *Client) Close() {
	close(c.send)
}

func (c *Client) Conn() *websocket.Conn { return c.conn }
