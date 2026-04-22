package handlers

import (
	"context"
	"errors"
	"strings"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/yoelngl/meetz/backend/internal/auth"
	"github.com/yoelngl/meetz/backend/internal/models"
)

type AuthHandler struct {
	DB        *pgxpool.Pool
	JWTSecret string
	Validate  *validator.Validate
}

type registerReq struct {
	Name     string `json:"name" validate:"required,min=1,max=200"`
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required,min=8,max=200"`
}

type loginReq struct {
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required"`
}

type authResp struct {
	Token string      `json:"token"`
	User  models.User `json:"user"`
}

func (h *AuthHandler) Register(c *fiber.Ctx) error {
	var body registerReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}
	body.Email = strings.ToLower(strings.TrimSpace(body.Email))

	hash, err := auth.HashPassword(body.Password)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "hash failed")
	}

	ctx := c.Context()
	tx, err := h.DB.Begin(ctx)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db begin")
	}
	defer tx.Rollback(ctx)

	// If a shell user exists (invited by email, empty hash) claim it; else create new.
	user, err := upsertRegistrant(ctx, tx, body.Name, body.Email, hash)
	if err != nil {
		if errors.Is(err, errEmailTaken) {
			return fiber.NewError(fiber.StatusConflict, "email already registered")
		}
		return fiber.NewError(fiber.StatusInternalServerError, "db insert")
	}
	if err := tx.Commit(ctx); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "db commit")
	}

	tok, err := auth.Sign(h.JWTSecret, user.ID, user.Role, 0)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "sign failed")
	}
	return c.Status(fiber.StatusCreated).JSON(authResp{Token: tok, User: user})
}

func (h *AuthHandler) Login(c *fiber.Ctx) error {
	var body loginReq
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid json body")
	}
	if err := h.Validate.Struct(body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}
	body.Email = strings.ToLower(strings.TrimSpace(body.Email))

	var (
		user models.User
		hash string
	)
	err := h.DB.QueryRow(c.Context(), `
		select id, name, email, role, department, avatar_url, created_at, password_hash
		from users where email = $1
	`, body.Email).Scan(&user.ID, &user.Name, &user.Email, &user.Role, &user.Department, &user.AvatarURL, &user.CreatedAt, &hash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fiber.NewError(fiber.StatusUnauthorized, "invalid credentials")
		}
		return fiber.NewError(fiber.StatusInternalServerError, "db query")
	}
	if hash == "" || !auth.VerifyPassword(hash, body.Password) {
		return fiber.NewError(fiber.StatusUnauthorized, "invalid credentials")
	}

	tok, err := auth.Sign(h.JWTSecret, user.ID, user.Role, 0)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "sign failed")
	}
	return c.JSON(authResp{Token: tok, User: user})
}

var errEmailTaken = errors.New("email taken")

// upsertRegistrant: if a shell row (empty password_hash) exists for the email,
// fill in the name + hash and return it; otherwise insert a fresh user.
func upsertRegistrant(ctx context.Context, tx pgx.Tx, name, email, hash string) (models.User, error) {
	var u models.User
	var existingHash string
	err := tx.QueryRow(ctx, `select id, name, email, role, department, avatar_url, created_at, password_hash from users where email=$1`, email).
		Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Department, &u.AvatarURL, &u.CreatedAt, &existingHash)
	if err == nil {
		if existingHash != "" {
			return models.User{}, errEmailTaken
		}
		if err := tx.QueryRow(ctx, `update users set name=$1, password_hash=$2 where id=$3 returning id, name, email, role, department, avatar_url, created_at`, name, hash, u.ID).
			Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Department, &u.AvatarURL, &u.CreatedAt); err != nil {
			return models.User{}, err
		}
		return u, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return models.User{}, err
	}
	if err := tx.QueryRow(ctx, `
		insert into users (name, email, password_hash) values ($1, $2, $3)
		returning id, name, email, role, department, avatar_url, created_at
	`, name, email, hash).Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Department, &u.AvatarURL, &u.CreatedAt); err != nil {
		return models.User{}, err
	}
	return u, nil
}
