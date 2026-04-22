package handlers

import (
	"errors"
	"strings"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/middleware"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type ParticipantHandler struct {
	DB       *pgxpool.Pool
	Validate *validator.Validate
}

type inviteReq struct {
	Email string `json:"email" validate:"required,email"`
	Name  string `json:"name"  validate:"omitempty,max=200"`
}

type rsvpReq struct {
	Status string `json:"rsvp_status" validate:"required,oneof=pending accepted declined"`
}

// Invite creates or reuses a user by email and attaches them as a participant.
// Only the meeting organizer may invite.
func (h *ParticipantHandler) Invite(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if err := requireOrganizer(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}

	var body inviteReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}
	email := strings.ToLower(strings.TrimSpace(body.Email))
	name := body.Name
	if name == "" {
		name = email
	}

	ctx := c.Context()
	tx, err := h.DB.Begin(ctx)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db begin")
	}
	defer tx.Rollback(ctx)

	var userID string
	err = tx.QueryRow(ctx, `select id from users where email = $1`, email).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		// shell user: empty password_hash means they still need to register
		if err := tx.QueryRow(ctx,
			`insert into users (name, email, password_hash) values ($1, $2, '') returning id`,
			name, email,
		).Scan(&userID); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "create shell user")
		}
	} else if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "lookup user")
	}

	var p models.Participant
	err = tx.QueryRow(ctx, `
		insert into participants (meeting_id, user_id) values ($1, $2)
		on conflict (meeting_id, user_id) do update set rsvp_status = participants.rsvp_status
		returning id, meeting_id, user_id, rsvp_status, attended
	`, meetingID, userID).Scan(&p.ID, &p.MeetingID, &p.UserID, &p.RSVPStatus, &p.Attended)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "attach participant")
	}
	p.Email = email
	p.Name = name

	if err := tx.Commit(ctx); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db commit")
	}
	return c.Status(fiber.StatusCreated).JSON(p)
}

// List returns everyone on a meeting the caller can see.
func (h *ParticipantHandler) List(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if _, err := fetchMeetingForUser(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	rows, err := h.DB.Query(c.Context(), `
		select p.id, p.meeting_id, p.user_id, u.name, u.email, p.rsvp_status, p.attended
		from participants p join users u on u.id = p.user_id
		where p.meeting_id = $1
		order by u.name
	`, meetingID)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	defer rows.Close()
	out := make([]models.Participant, 0)
	for rows.Next() {
		var p models.Participant
		if err := rows.Scan(&p.ID, &p.MeetingID, &p.UserID, &p.Name, &p.Email, &p.RSVPStatus, &p.Attended); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db scan")
		}
		out = append(out, p)
	}
	return c.JSON(out)
}

// SetRSVP: the caller may only change their own RSVP.
func (h *ParticipantHandler) SetRSVP(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	partID := c.Params("pid")
	uid := middleware.UserID(c)

	var body rsvpReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	res, err := h.DB.Exec(c.Context(), `
		update participants set rsvp_status = $1
		where id = $2 and meeting_id = $3 and user_id = $4
	`, body.Status, partID, meetingID, uid)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db update")
	}
	if res.RowsAffected() == 0 {
		return fiber.NewError(fiber.StatusForbidden, "not your participant row")
	}
	return c.SendStatus(fiber.StatusNoContent)
}
