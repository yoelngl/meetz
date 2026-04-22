package handlers

import (
	"context"
	"errors"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/middleware"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type MeetingHandler struct {
	DB       *pgxpool.Pool
	Validate *validator.Validate
}

type meetingReq struct {
	Title       string    `json:"title" validate:"required,min=1,max=300"`
	Description *string   `json:"description"`
	RoomID      *string   `json:"room_id" validate:"omitempty,uuid4"`
	StartTime   time.Time `json:"start_time" validate:"required"`
	EndTime     time.Time `json:"end_time" validate:"required,gtfield=StartTime"`
}

// List returns meetings the caller organizes OR participates in.
func (h *MeetingHandler) List(c *fiber.Ctx) error {
	uid := middleware.UserID(c)
	rows, err := h.DB.Query(c.Context(), `
		select distinct m.id, m.title, m.description, m.organizer_id, m.room_id,
		       m.start_time, m.end_time, m.status, m.created_at
		from meetings m
		left join participants p on p.meeting_id = m.id
		where m.organizer_id = $1 or p.user_id = $1
		order by m.start_time desc
	`, uid)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	defer rows.Close()

	out := make([]models.Meeting, 0)
	for rows.Next() {
		var m models.Meeting
		if err := rows.Scan(&m.ID, &m.Title, &m.Description, &m.OrganizerID, &m.RoomID, &m.StartTime, &m.EndTime, &m.Status, &m.CreatedAt); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db scan")
		}
		out = append(out, m)
	}
	return c.JSON(out)
}

func (h *MeetingHandler) Create(c *fiber.Ctx) error {
	var body meetingReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	uid := middleware.UserID(c)
	if body.RoomID != nil {
		if err := checkRoomConflict(c.Context(), h.DB, *body.RoomID, body.StartTime, body.EndTime, ""); err != nil {
			return err
		}
	}
	var m models.Meeting
	err := h.DB.QueryRow(c.Context(), `
		insert into meetings (title, description, organizer_id, room_id, start_time, end_time)
		values ($1, $2, $3, $4, $5, $6)
		returning id, title, description, organizer_id, room_id, start_time, end_time, status, created_at
	`, body.Title, body.Description, uid, body.RoomID, body.StartTime, body.EndTime).
		Scan(&m.ID, &m.Title, &m.Description, &m.OrganizerID, &m.RoomID, &m.StartTime, &m.EndTime, &m.Status, &m.CreatedAt)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db insert")
	}
	return c.Status(fiber.StatusCreated).JSON(m)
}

func (h *MeetingHandler) Get(c *fiber.Ctx) error {
	id := c.Params("id")
	uid := middleware.UserID(c)
	m, err := fetchMeetingForUser(c.Context(), h.DB, id, uid)
	if err != nil {
		return err
	}
	return c.JSON(m)
}

type meetingPatchReq struct {
	Title       *string    `json:"title" validate:"omitempty,min=1,max=300"`
	Description *string    `json:"description"`
	RoomID      *string    `json:"room_id" validate:"omitempty,uuid4"`
	StartTime   *time.Time `json:"start_time"`
	EndTime     *time.Time `json:"end_time"`
}

func (h *MeetingHandler) Patch(c *fiber.Ctx) error {
	id := c.Params("id")
	uid := middleware.UserID(c)
	if err := requireOrganizer(c.Context(), h.DB, id, uid); err != nil {
		return err
	}
	var body meetingPatchReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	// If the caller is changing the room OR the time window, re-check for
	// conflicts against the resulting (room, window).
	if body.RoomID != nil || body.StartTime != nil || body.EndTime != nil {
		var curRoomID *string
		var curStart, curEnd time.Time
		if err := h.DB.QueryRow(c.Context(),
			`select room_id, start_time, end_time from meetings where id=$1`, id,
		).Scan(&curRoomID, &curStart, &curEnd); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db")
		}
		resolvedRoom := curRoomID
		if body.RoomID != nil {
			resolvedRoom = body.RoomID
		}
		resolvedStart := curStart
		if body.StartTime != nil {
			resolvedStart = *body.StartTime
		}
		resolvedEnd := curEnd
		if body.EndTime != nil {
			resolvedEnd = *body.EndTime
		}
		if resolvedRoom != nil {
			if err := checkRoomConflict(c.Context(), h.DB, *resolvedRoom, resolvedStart, resolvedEnd, id); err != nil {
				return err
			}
		}
	}

	var m models.Meeting
	err := h.DB.QueryRow(c.Context(), `
		update meetings set
		  title        = coalesce($2, title),
		  description  = coalesce($3, description),
		  room_id      = coalesce($4, room_id),
		  start_time   = coalesce($5, start_time),
		  end_time     = coalesce($6, end_time)
		where id = $1
		returning id, title, description, organizer_id, room_id, start_time, end_time, status, created_at
	`, id, body.Title, body.Description, body.RoomID, body.StartTime, body.EndTime).
		Scan(&m.ID, &m.Title, &m.Description, &m.OrganizerID, &m.RoomID, &m.StartTime, &m.EndTime, &m.Status, &m.CreatedAt)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db update")
	}
	return c.JSON(m)
}

func (h *MeetingHandler) Cancel(c *fiber.Ctx) error {
	id := c.Params("id")
	uid := middleware.UserID(c)
	if err := requireOrganizer(c.Context(), h.DB, id, uid); err != nil {
		return err
	}
	if _, err := h.DB.Exec(c.Context(), `update meetings set status='cancelled' where id=$1`, id); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db update")
	}
	return c.SendStatus(fiber.StatusNoContent)
}

// Helpers -------------------------------------------------------------

func fetchMeetingForUser(ctx context.Context, pool *pgxpool.Pool, meetingID, userID string) (models.Meeting, error) {
	var m models.Meeting
	err := pool.QueryRow(ctx, `
		select m.id, m.title, m.description, m.organizer_id, m.room_id,
		       m.start_time, m.end_time, m.status, m.created_at
		from meetings m
		left join participants p on p.meeting_id = m.id and p.user_id = $2
		where m.id = $1 and (m.organizer_id = $2 or p.user_id = $2)
	`, meetingID, userID).
		Scan(&m.ID, &m.Title, &m.Description, &m.OrganizerID, &m.RoomID, &m.StartTime, &m.EndTime, &m.Status, &m.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return models.Meeting{}, fiber.NewError(fiber.StatusNotFound, "meeting not found")
		}
		return models.Meeting{}, fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	return m, nil
}

// checkRoomConflict returns a 409 fiber error if another scheduled/live
// meeting overlaps the given time window in the same room. excludeMeetingID
// may be empty for inserts.
func checkRoomConflict(ctx context.Context, pool *pgxpool.Pool, roomID string, start, end time.Time, excludeMeetingID string) error {
	var existing string
	err := pool.QueryRow(ctx, `
		select id from meetings
		where room_id = $1
		  and status != 'cancelled'
		  and ($4 = '' or id::text != $4)
		  and start_time < $3
		  and end_time > $2
		limit 1
	`, roomID, start, end, excludeMeetingID).Scan(&existing)
	if err == nil {
		return fiber.NewError(fiber.StatusConflict, "room already booked during this time")
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return fiber.NewError(fiber.StatusInternalServerError, "db conflict check")
	}
	return nil
}

func requireOrganizer(ctx context.Context, pool *pgxpool.Pool, meetingID, userID string) error {
	var orgID string
	err := pool.QueryRow(ctx, `select organizer_id from meetings where id=$1`, meetingID).Scan(&orgID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fiber.NewError(fiber.StatusNotFound, "meeting not found")
		}
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	if orgID != userID {
		return fiber.NewError(fiber.StatusForbidden, "only the organizer can perform this action")
	}
	return nil
}
