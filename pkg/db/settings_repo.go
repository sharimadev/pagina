package db

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"time"
)

func GetSettingInt(ctx context.Context, conn *sql.DB, key string, fallback int) (int, error) {
	var value string
	err := conn.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return fallback, nil
	}
	if err != nil {
		return fallback, err
	}
	n, err := strconv.Atoi(value)
	if err != nil {
		return fallback, nil
	}
	return n, nil
}

func GetSettingString(ctx context.Context, conn *sql.DB, key string, fallback string) (string, error) {
	var value string
	err := conn.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return fallback, nil
	}
	if err != nil {
		return fallback, err
	}
	if value == "" {
		return fallback, nil
	}
	return value, nil
}

func SetSetting(ctx context.Context, conn *sql.DB, key, value string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err := conn.ExecContext(ctx, `
		INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
	`, key, value, now)
	return err
}
