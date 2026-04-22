package handlers

import (
	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/middleware"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type RoomHandler struct {
	DB       *pgxpool.Pool
	Validate *validator.Validate
}

type roomReq struct {
	Name      string   `json:"name" validate:"required,min=1,max=200"`
	Location  *string  `json:"location" validate:"omitempty,max=200"`
	Capacity  *int     `json:"capacity" validate:"omitempty,min=1,max=10000"`
	Equipment []string `json:"equipment"`
	IsVirtual bool     `json:"is_virtual"`
}

type roomPatchReq struct {
	Name      *string  `json:"name" validate:"omitempty,min=1,max=200"`
	Location  *string  `json:"location" validate:"omitempty,max=200"`
	Capacity  *int     `json:"capacity" validate:"omitempty,min=1,max=10000"`
	Equipment []string `json:"equipment"`
	IsVirtual *bool    `json:"is_virtual"`
}

// List is open to any authenticated user.
func (h *RoomHandler) List(c *fiber.Ctx) error {
	rows, err := h.DB.Query(c.Context(), `
		select id, name, location, capacity, coalesce(equipment, '{}'::text[]),
		       is_virtual, created_at
		from rooms order by name
	`)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	defer rows.Close()
	out := make([]models.Room, 0)
	for rows.Next() {
		var r models.Room
		if err := rows.Scan(&r.ID, &r.Name, &r.Location, &r.Capacity, &r.Equipment, &r.IsVirtual, &r.CreatedAt); err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "db scan")
		}
		out = append(out, r)
	}
	return c.JSON(out)
}

// Create: admin only.
func (h *RoomHandler) Create(c *fiber.Ctx) error {
	if err := requireAdmin(c); err != nil {
		return err
	}
	var body roomReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}
	if body.Equipment == nil {
		body.Equipment = []string{}
	}

	var r models.Room
	err := h.DB.QueryRow(c.Context(), `
		insert into rooms (name, location, capacity, equipment, is_virtual)
		values ($1, $2, $3, $4, $5)
		returning id, name, location, capacity, coalesce(equipment, '{}'::text[]),
		         is_virtual, created_at
	`, body.Name, body.Location, body.Capacity, body.Equipment, body.IsVirtual).
		Scan(&r.ID, &r.Name, &r.Location, &r.Capacity, &r.Equipment, &r.IsVirtual, &r.CreatedAt)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db insert")
	}
	return c.Status(fiber.StatusCreated).JSON(r)
}

// Patch: admin only.
func (h *RoomHandler) Patch(c *fiber.Ctx) error {
	if err := requireAdmin(c); err != nil {
		return err
	}
	id := c.Params("id")
	var body roomPatchReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	var r models.Room
	err := h.DB.QueryRow(c.Context(), `
		update rooms set
		  name       = coalesce($2, name),
		  location   = coalesce($3, location),
		  capacity   = coalesce($4, capacity),
		  equipment  = coalesce($5, equipment),
		  is_virtual = coalesce($6, is_virtual)
		where id = $1
		returning id, name, location, capacity, coalesce(equipment, '{}'::text[]),
		         is_virtual, created_at
	`, id, body.Name, body.Location, body.Capacity, body.Equipment, body.IsVirtual).
		Scan(&r.ID, &r.Name, &r.Location, &r.Capacity, &r.Equipment, &r.IsVirtual, &r.CreatedAt)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db update")
	}
	return c.JSON(r)
}

// Delete: admin only.
func (h *RoomHandler) Delete(c *fiber.Ctx) error {
	if err := requireAdmin(c); err != nil {
		return err
	}
	if _, err := h.DB.Exec(c.Context(), `delete from rooms where id=$1`, c.Params("id")); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db delete")
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func requireAdmin(c *fiber.Ctx) error {
	if middleware.Role(c) != "admin" {
		return fiber.NewError(fiber.StatusForbidden, "admin only")
	}
	return nil
}
