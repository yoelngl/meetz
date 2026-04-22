package handlers

import (
	"context"
	"errors"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/middleware"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type ActionItemHandler struct {
	DB       *pgxpool.Pool
	Validate *validator.Validate
}

type actionItemReq struct {
	Description string  `json:"description" validate:"required,min=1,max=500"`
	AssigneeID  *string `json:"assignee_id" validate:"omitempty,uuid4"`
	DueDate     *string `json:"due_date" validate:"omitempty,datetime=2006-01-02"`
	Status      *string `json:"status" validate:"omitempty,oneof=open in_progress done"`
}

type actionItemPatchReq struct {
	Description *string `json:"description" validate:"omitempty,min=1,max=500"`
	AssigneeID  *string `json:"assignee_id" validate:"omitempty,uuid4"`
	DueDate     *string `json:"due_date" validate:"omitempty,datetime=2006-01-02"`
	Status      *string `json:"status" validate:"omitempty,oneof=open in_progress done"`
}

// List returns action items for a meeting. Visible to organizer or participants.
func (h *ActionItemHandler) List(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if _, err := fetchMeetingForUser(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	rows, err := h.DB.Query(c.Context(), `
		select ai.id, ai.meeting_id, ai.assignee_id, ai.description,
		       to_char(ai.due_date, 'YYYY-MM-DD'), ai.status,
		       coalesce(u.name, ''), coalesce(u.email, '')
		from action_items ai
		left join users u on u.id = ai.assignee_id
		where ai.meeting_id = $1
		order by
		  case ai.status when 'open' then 0 when 'in_progress' then 1 else 2 end,
		  ai.due_date nulls last
	`, meetingID)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	defer rows.Close()
	out := make([]models.ActionItem, 0)
	for rows.Next() {
		var a models.ActionItem
		if err := rows.Scan(&a.ID, &a.MeetingID, &a.AssigneeID, &a.Description, &a.DueDate, &a.Status, &a.AssigneeName, &a.AssigneeEmail); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db scan")
		}
		out = append(out, a)
	}
	return c.JSON(out)
}

// Create: organizer or participant may create an action item.
func (h *ActionItemHandler) Create(c *fiber.Ctx) error {
	meetingID := c.Params("id")
	uid := middleware.UserID(c)
	if _, err := fetchMeetingForUser(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	var body actionItemReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}
	status := "open"
	if body.Status != nil {
		status = *body.Status
	}

	var a models.ActionItem
	err := h.DB.QueryRow(c.Context(), `
		insert into action_items (meeting_id, assignee_id, description, due_date, status)
		values ($1, $2, $3, $4, $5)
		returning id, meeting_id, assignee_id, description, to_char(due_date, 'YYYY-MM-DD'), status
	`, meetingID, body.AssigneeID, body.Description, body.DueDate, status).
		Scan(&a.ID, &a.MeetingID, &a.AssigneeID, &a.Description, &a.DueDate, &a.Status)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db insert")
	}
	return c.Status(fiber.StatusCreated).JSON(a)
}

// Patch: organizer or assignee can update.
func (h *ActionItemHandler) Patch(c *fiber.Ctx) error {
	id := c.Params("id")
	uid := middleware.UserID(c)

	var meetingID string
	var assigneeID *string
	err := h.DB.QueryRow(c.Context(), `select meeting_id, assignee_id from action_items where id=$1`, id).
		Scan(&meetingID, &assigneeID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fiber.NewError(fiber.StatusNotFound, "action item not found")
		}
		return fiber.NewError(fiber.StatusInternalServerError, "db")
	}
	if err := requireOrganizerOrAssignee(c.Context(), h.DB, meetingID, uid, assigneeID); err != nil {
		return err
	}

	var body actionItemPatchReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	var a models.ActionItem
	err = h.DB.QueryRow(c.Context(), `
		update action_items set
		  description = coalesce($2, description),
		  assignee_id = coalesce($3, assignee_id),
		  due_date    = coalesce($4::date, due_date),
		  status      = coalesce($5, status)
		where id = $1
		returning id, meeting_id, assignee_id, description, to_char(due_date, 'YYYY-MM-DD'), status
	`, id, body.Description, body.AssigneeID, body.DueDate, body.Status).
		Scan(&a.ID, &a.MeetingID, &a.AssigneeID, &a.Description, &a.DueDate, &a.Status)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db update")
	}
	return c.JSON(a)
}

// Delete: organizer only.
func (h *ActionItemHandler) Delete(c *fiber.Ctx) error {
	id := c.Params("id")
	uid := middleware.UserID(c)

	var meetingID string
	if err := h.DB.QueryRow(c.Context(), `select meeting_id from action_items where id=$1`, id).Scan(&meetingID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fiber.NewError(fiber.StatusNotFound, "action item not found")
		}
		return fiber.NewError(fiber.StatusInternalServerError, "db")
	}
	if err := requireOrganizer(c.Context(), h.DB, meetingID, uid); err != nil {
		return err
	}
	if _, err := h.DB.Exec(c.Context(), `delete from action_items where id=$1`, id); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db delete")
	}
	return c.SendStatus(fiber.StatusNoContent)
}

// Mine returns open/in_progress items assigned to the caller, with meeting
// title enriched for dashboard display.
func (h *ActionItemHandler) Mine(c *fiber.Ctx) error {
	uid := middleware.UserID(c)
	rows, err := h.DB.Query(c.Context(), `
		select ai.id, ai.meeting_id, ai.assignee_id, ai.description,
		       to_char(ai.due_date, 'YYYY-MM-DD'), ai.status, m.title
		from action_items ai
		join meetings m on m.id = ai.meeting_id
		where ai.assignee_id = $1 and ai.status != 'done'
		order by ai.due_date nulls last, m.start_time
	`, uid)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	defer rows.Close()
	out := make([]models.ActionItem, 0)
	for rows.Next() {
		var a models.ActionItem
		if err := rows.Scan(&a.ID, &a.MeetingID, &a.AssigneeID, &a.Description, &a.DueDate, &a.Status, &a.MeetingTitle); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db scan")
		}
		out = append(out, a)
	}
	return c.JSON(out)
}

// requireOrganizerOrAssignee: caller is the meeting organizer OR the
// action item's assignee. Used for patches.
func requireOrganizerOrAssignee(ctx context.Context, pool *pgxpool.Pool, meetingID, userID string, assigneeID *string) error {
	if assigneeID != nil && *assigneeID == userID {
		return nil
	}
	return requireOrganizer(ctx, pool, meetingID, userID)
}
