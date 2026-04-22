package auth

import (
	"testing"
	"time"
)

func TestSignAndParse(t *testing.T) {
	const secret = "shhh-very-secret"
	tok, err := Sign(secret, "user-123", "member", time.Hour)
	if err != nil {
		t.Fatalf("sign: %v", err)
	}
	claims, err := Parse(secret, tok)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if claims.UserID != "user-123" {
		t.Errorf("UserID = %q, want user-123", claims.UserID)
	}
	if claims.Role != "member" {
		t.Errorf("Role = %q, want member", claims.Role)
	}
}

func TestParseRejectsWrongSecret(t *testing.T) {
	tok, _ := Sign("secret-a", "u", "member", time.Hour)
	if _, err := Parse("secret-b", tok); err == nil {
		t.Fatal("expected error for wrong secret")
	}
}

func TestParseRejectsExpired(t *testing.T) {
	tok, _ := Sign("s", "u", "member", -time.Second)
	if _, err := Parse("s", tok); err == nil {
		t.Fatal("expected error for expired token")
	}
}
