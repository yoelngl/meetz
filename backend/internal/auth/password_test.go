package auth

import "testing"

func TestHashAndVerify(t *testing.T) {
	h, err := HashPassword("correct horse battery staple")
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if h == "" {
		t.Fatal("empty hash")
	}
	if !VerifyPassword(h, "correct horse battery staple") {
		t.Fatal("verify should succeed for correct password")
	}
	if VerifyPassword(h, "wrong password") {
		t.Fatal("verify should fail for wrong password")
	}
}

func TestHashDifferentEachTime(t *testing.T) {
	h1, _ := HashPassword("same")
	h2, _ := HashPassword("same")
	if h1 == h2 {
		t.Fatal("bcrypt should salt; identical hashes returned")
	}
}
