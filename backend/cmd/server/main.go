package main

import (
	"context"
	"log"

	"github.com/gofiber/fiber/v2"

	"github.com/yoelngl/meetz/backend/internal/config"
	"github.com/yoelngl/meetz/backend/internal/db"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	ctx := context.Background()
	pool, err := db.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("db: %v", err)
	}
	defer pool.Close()

	app := fiber.New(fiber.Config{
		AppName:               "meetz-api",
		DisableStartupMessage: false,
	})

	app.Get("/health", func(c *fiber.Ctx) error {
		if err := pool.Ping(c.Context()); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"status": "db_down", "error": err.Error()})
		}
		return c.JSON(fiber.Map{"status": "ok"})
	})

	addr := ":" + cfg.Port
	log.Printf("listening on %s", addr)
	if err := app.Listen(addr); err != nil {
		log.Fatalf("listen: %v", err)
	}
}
