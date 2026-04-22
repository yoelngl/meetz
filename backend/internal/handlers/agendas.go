package handlers

import (
	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/middleware"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type AgendaHandler struct {
	DB       *pgxpool.Pool
	Validate *validator.Validate
}

type agendaReq struct {
	Item            string `json:"item" validate:"required,min=1,max=500"`
	OrderIndex      int    `json:"order_index"`
	DurationMinutes *int   `json:"duration_minutes" validate:"omitempty,min=0,max=1440"`
}

func (h *AgendaHandler) List(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if _, err := fetchMeetingForUser(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	rows, err := h.DB.Query(c.Context(),
		`select id, meeting_id, item, order_index, duration_minutes
		   from agendas where meeting_id = $1 order by order_index`, meetingID)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	defer rows.Close()
	out := make([]models.AgendaItem, 0)
	for rows.Next() {
		var a models.AgendaItem
		if err := rows.Scan(&a.ID, &a.MeetingID, &a.Item, &a.OrderIndex, &a.DurationMinutes); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db scan")
		}
		out = append(out, a)
	}
	return c.JSON(out)
}

func (h *AgendaHandler) Create(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if err := requireOrganizer(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	var body agendaReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	var a models.AgendaItem
	err := h.DB.QueryRow(c.Context(), `
		insert into agendas (meeting_id, item, order_index, duration_minutes)
		values ($1, $2, $3, $4)
		returning id, meeting_id, item, order_index, duration_minutes
	`, meetingID, body.Item, body.OrderIndex, body.DurationMinutes).
		Scan(&a.ID, &a.MeetingID, &a.Item, &a.OrderIndex, &a.DurationMinutes)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db insert")
	}
	return c.Status(fiber.StatusCreated).JSON(a)
}

type agendaPatchReq struct {
	Item            *string `json:"item" validate:"omitempty,min=1,max=500"`
	OrderIndex      *int    `json:"order_index"`
	DurationMinutes *int    `json:"duration_minutes" validate:"omitempty,min=0,max=1440"`
}

func (h *AgendaHandler) Patch(c *fiber.Ctx) error {
	agendaID := c.Params("id")
	uid := middleware.UserID(c)

	// resolve meeting → require organizer
	var meetingID string
	if err := h.DB.QueryRow(c.Context(), `select meeting_id from agendas where id=$1`, agendaID).Scan(&meetingID); err != nil {
		return fiber.NewError(fiber.StatusNotFound, "agenda item not found")
	}
	if err := requireOrganizer(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}

	var body agendaPatchReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	var a models.AgendaItem
	err := h.DB.QueryRow(c.Context(), `
		update agendas set
		  item             = coalesce($2, item),
		  order_index      = coalesce($3, order_index),
		  duration_minutes = coalesce($4, duration_minutes)
		where id = $1
		returning id, meeting_id, item, order_index, duration_minutes
	`, agendaID, body.Item, body.OrderIndex, body.DurationMinutes).
		Scan(&a.ID, &a.MeetingID, &a.Item, &a.OrderIndex, &a.DurationMinutes)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db update")
	}
	return c.JSON(a)
}

func (h *AgendaHandler) Delete(c *fiber.Ctx) error {
	agendaID := c.Params("id")
	uid := middleware.UserID(c)

	var meetingID string
	if err := h.DB.QueryRow(c.Context(), `select meeting_id from agendas where id=$1`, agendaID).Scan(&meetingID); err != nil {
		return fiber.NewError(fiber.StatusNotFound, "agenda item not found")
	}
	if err := requireOrganizer(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	if _, err := h.DB.Exec(c.Context(), `delete from agendas where id=$1`, agendaID); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db delete")
	}
	return c.SendStatus(fiber.StatusNoContent)
}
