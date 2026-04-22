package main

import (
	"context"
	"log"

	"github.com/gofiber/fiber/v2"

	"github.com/yoelngl/meetz/backend/internal/config"
	"github.com/yoelngl/meetz/backend/internal/db"
	"github.com/yoelngl/meetz/backend/internal/hub"
	"github.com/yoelngl/meetz/backend/internal/routes"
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

	app := fiber.New(fiber.Config{AppName: "meetz-api"})
	routes.Register(app, cfg, pool, hub.NewHub())

	addr := ":" + cfg.Port
	log.Printf("listening on %s", addr)
	if err := app.Listen(addr); err != nil {
		log.Fatalf("listen: %v", err)
	}
}
