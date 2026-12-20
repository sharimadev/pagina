package db

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

var ErrUnauthorized = errors.New("no autorizado")

type User struct {
	ID           int64
	Username     string
	PasswordHash string
	Role         string
}

type Session struct {
	ID        string
	UserID    int64
	CSRFToken string
	ExpiresAt string
}

func EnsureAuthSchema(ctx context.Context, conn *sql.DB) error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','editor')), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,
		`CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf_token TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,
		`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
	}
	for _, s := range stmts {
		if _, err := conn.ExecContext(ctx, s); err != nil {
			return err
		}
	}
	return nil
}

func CountUsers(ctx context.Context, conn *sql.DB) (int, error) {
	var n int
	err := conn.QueryRowContext(ctx, `SELECT COUNT(1) FROM users`).Scan(&n)
	return n, err
}

func CreateUser(ctx context.Context, conn *sql.DB, username, password, role string) error {
	username = strings.TrimSpace(username)
	if username == "" || len(password) < 8 {
		return errors.New("datos inválidos")
	}
	if role != "admin" && role != "editor" {
		role = "admin"
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_, err = conn.ExecContext(ctx, `INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)`, username, string(hash), role)
	return err
}

func AuthenticateUser(ctx context.Context, conn *sql.DB, username, password string) (User, error) {
	username = strings.TrimSpace(username)
	var u User
	err := conn.QueryRowContext(ctx, `SELECT id, username, password_hash, role FROM users WHERE username = ?`, username).Scan(&u.ID, &u.Username, &u.PasswordHash, &u.Role)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrUnauthorized
	}
	if err != nil {
		return User{}, err
	}
	if bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)) != nil {
		return User{}, ErrUnauthorized
	}
	return u, nil
}

func CreateSession(ctx context.Context, conn *sql.DB, userID int64, ttl time.Duration) (Session, error) {
	id, err := randomToken(32)
	if err != nil {
		return Session{}, err
	}
	csrf, err := randomToken(32)
	if err != nil {
		return Session{}, err
	}
	expires := time.Now().UTC().Add(ttl).Format(time.RFC3339Nano)
	_, err = conn.ExecContext(ctx, `INSERT INTO sessions (id, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)`, id, userID, csrf, expires)
	if err != nil {
		return Session{}, err
	}
	return Session{ID: id, UserID: userID, CSRFToken: csrf, ExpiresAt: expires}, nil
}

func GetSession(ctx context.Context, conn *sql.DB, sessionID string) (Session, error) {
	var s Session
	err := conn.QueryRowContext(ctx, `SELECT id, user_id, csrf_token, expires_at FROM sessions WHERE id = ?`, sessionID).Scan(&s.ID, &s.UserID, &s.CSRFToken, &s.ExpiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Session{}, ErrUnauthorized
	}
	if err != nil {
		return Session{}, err
	}
	exp, err := time.Parse(time.RFC3339Nano, s.ExpiresAt)
	if err != nil || time.Now().UTC().After(exp) {
		_, _ = conn.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, sessionID)
		return Session{}, ErrUnauthorized
	}
	return s, nil
}

func DeleteSession(ctx context.Context, conn *sql.DB, sessionID string) error {
	_, err := conn.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, sessionID)
	return err
}

func DeleteExpiredSessions(ctx context.Context, conn *sql.DB) error {
	_, err := conn.ExecContext(ctx, `DELETE FROM sessions WHERE expires_at < ?`, time.Now().UTC().Format(time.RFC3339Nano))
	return err
}

func randomToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
