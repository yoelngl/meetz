package routes

import (
	"strings"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/contrib/websocket"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/config"
	"github.com/yoelngl/meetz/backend/internal/handlers"
	"github.com/yoelngl/meetz/backend/internal/hub"
	"github.com/yoelngl/meetz/backend/internal/middleware"
)

func Register(app *fiber.App, cfg *config.Config, pool *pgxpool.Pool, h *hub.Hub) {
	app.Use(recover.New())
	app.Use(logger.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins:     strings.Join(cfg.CORSOrigins, ","),
		AllowMethods:     "GET,POST,PATCH,DELETE,OPTIONS",
		AllowHeaders:     "Authorization,Content-Type",
		AllowCredentials: false,
	}))

	v := validator.New(validator.WithRequiredStructEnabled())

	app.Get("/health", func(c *fiber.Ctx) error {
		if err := pool.Ping(c.Context()); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"status": "db_down"})
		}
		return c.JSON(fiber.Map{"status": "ok"})
	})

	authH := &handlers.AuthHandler{DB: pool, JWTSecret: cfg.JWTSecret, Validate: v}
	app.Post("/auth/register", authH.Register)
	app.Post("/auth/login", authH.Login)

	// WebSocket endpoint — its auth runs in UpgradeAuth from ?token=
	notesH := &handlers.NotesHandler{DB: pool, Hub: h, JWTSecret: cfg.JWTSecret}
	app.Get("/meetings/:id/notes/ws", notesH.UpgradeAuth, websocket.New(notesH.HandleWS))

	api := app.Group("", middleware.RequireAuth(cfg.JWTSecret))

	mH := &handlers.MeetingHandler{DB: pool, Validate: v}
	api.Get("/meetings", mH.List)
	api.Post("/meetings", mH.Create)
	api.Get("/meetings/:id", mH.Get)
	api.Patch("/meetings/:id", mH.Patch)
	api.Post("/meetings/:id/cancel", mH.Cancel)

	pH := &handlers.ParticipantHandler{DB: pool, Validate: v}
	api.Get("/meetings/:id/participants", pH.List)
	api.Post("/meetings/:id/participants", pH.Invite)
	api.Patch("/meetings/:id/participants/:pid/rsvp", pH.SetRSVP)

	aH := &handlers.AgendaHandler{DB: pool, Validate: v}
	api.Get("/meetings/:id/agenda", aH.List)
	api.Post("/meetings/:id/agenda", aH.Create)
	api.Patch("/agenda/:id", aH.Patch)
	api.Delete("/agenda/:id", aH.Delete)

	// Phase 2: notes REST, action items, rooms
	api.Get("/meetings/:id/notes", notesH.Get)

	aiH := &handlers.ActionItemHandler{DB: pool, Validate: v}
	api.Get("/meetings/:id/action-items", aiH.List)
	api.Post("/meetings/:id/action-items", aiH.Create)
	api.Patch("/action-items/:id", aiH.Patch)
	api.Delete("/action-items/:id", aiH.Delete)
	api.Get("/action-items/mine", aiH.Mine)

	rH := &handlers.RoomHandler{DB: pool, Validate: v}
	api.Get("/rooms", rH.List)
	api.Post("/rooms", rH.Create)
	api.Patch("/rooms/:id", rH.Patch)
	api.Delete("/rooms/:id", rH.Delete)
}
