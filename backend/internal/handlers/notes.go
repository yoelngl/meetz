package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/gofiber/contrib/websocket"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/auth"
	"github.com/yoelngl/meetz/backend/internal/hub"
	"github.com/yoelngl/meetz/backend/internal/middleware"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type NotesHandler struct {
	DB        *pgxpool.Pool
	Hub       *hub.Hub
	JWTSecret string
}

// Get returns the (single) notes document for a meeting. Creates an empty one
// on first access so the client always has something to bind to.
func (h *NotesHandler) Get(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if _, err := fetchMeetingForUser(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}

	note, err := loadOrInitNote(c.Context(), h.DB, meetingID)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db")
	}
	return c.JSON(note)
}

// UpgradeAuth is a Fiber middleware that authenticates a WebSocket handshake
// from a `?token=` query param (browsers cannot set Authorization headers on
// WS handshakes). It also verifies the caller can see this meeting and
// stashes user_id + meeting_id on Locals for the handler below.
func (h *NotesHandler) UpgradeAuth(c *fiber.Ctx) error {
	token := c.Query("token")
	if token == "" {
		return fiber.NewError(fiber.StatusUnauthorized, "missing token")
	}
	claims, err := auth.Parse(h.JWTSecret, token)
	if err != nil {
		return fiber.NewError(fiber.StatusUnauthorized, "invalid token")
	}
	meetingID := c.Params("id")
	if _, err := fetchMeetingForUser(c.Context(), h.DB, meetingID, claims.UserID); err != nil {
		return err
	}
	c.Locals("ws_user_id", claims.UserID)
	c.Locals("ws_meeting_id", meetingID)
	if !websocket.IsWebSocketUpgrade(c) {
		return fiber.ErrUpgradeRequired
	}
	return c.Next()
}

type wsMessage struct {
	Content string `json:"content"`
}

type wsBroadcast struct {
	Content   string    `json:"content"`
	UserID    string    `json:"user_id"`
	UpdatedAt time.Time `json:"updated_at"`
}

// HandleWS is the actual WebSocket handler. Registered with
// websocket.New(...) in the router.
func (h *NotesHandler) HandleWS(conn *websocket.Conn) {
	userID, _ := conn.Locals("ws_user_id").(string)
	meetingID, _ := conn.Locals("ws_meeting_id").(string)

	client := hub.NewClient(conn)
	h.Hub.Register(meetingID, client)
	defer func() {
		h.Hub.Unregister(meetingID, client)
		client.Close()
		_ = conn.Close()
	}()

	go client.Writer()

	for {
		_, raw, err := conn.ReadMessage()
		if err != nil {
			return
		}
		var msg wsMessage
		if err := json.Unmarshal(raw, &msg); err != nil {
			continue
		}
		now, err := persistNote(context.Background(), h.DB, meetingID, userID, msg.Content)
		if err != nil {
			continue
		}
		out, err := json.Marshal(wsBroadcast{Content: msg.Content, UserID: userID, UpdatedAt: now})
		if err != nil {
			continue
		}
		h.Hub.Broadcast(meetingID, client, out)
	}
}

// Helpers ---------------------------------------------------------------------

func loadOrInitNote(ctx context.Context, pool *pgxpool.Pool, meetingID string) (models.Note, error) {
	var n models.Note
	err := pool.QueryRow(ctx, `
		select id, meeting_id, coalesce(content, ''), created_by, updated_at
		from notes where meeting_id = $1
	`, meetingID).Scan(&n.ID, &n.MeetingID, &n.Content, &n.CreatedBy, &n.UpdatedAt)
	if err == nil {
		return n, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return models.Note{}, err
	}
	err = pool.QueryRow(ctx, `
		insert into notes (meeting_id, content) values ($1, '')
		returning id, meeting_id, content, created_by, updated_at
	`, meetingID).Scan(&n.ID, &n.MeetingID, &n.Content, &n.CreatedBy, &n.UpdatedAt)
	return n, err
}

func persistNote(ctx context.Context, pool *pgxpool.Pool, meetingID, userID, content string) (time.Time, error) {
	var updated time.Time
	// upsert: there is at most one note row per meeting. First try update; if
	// no row, insert.
	err := pool.QueryRow(ctx, `
		update notes set content = $1, created_by = $2, updated_at = now()
		where meeting_id = $3
		returning updated_at
	`, content, userID, meetingID).Scan(&updated)
	if errors.Is(err, pgx.ErrNoRows) {
		err = pool.QueryRow(ctx, `
			insert into notes (meeting_id, content, created_by) values ($1, $2, $3)
			returning updated_at
		`, meetingID, content, userID).Scan(&updated)
	}
	return updated, err
}
