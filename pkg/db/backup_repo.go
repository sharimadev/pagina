package db

import (
	"context"
	"database/sql"
	"time"
)

type Backup struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Payload   string `json:"payload"`
	CreatedAt string `json:"created_at"`
}

func CreateBackup(ctx context.Context, conn *sql.DB, name, payload string) (Backup, error) {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	res, err := conn.ExecContext(ctx, `INSERT INTO backups (name, payload, created_at) VALUES (?, ?, ?)`, name, payload, now)
	if err != nil {
		return Backup{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Backup{}, err
	}
	return Backup{ID: id, Name: name, Payload: payload, CreatedAt: now}, nil
}

func ListBackups(ctx context.Context, conn *sql.DB, limit int) ([]Backup, error) {
	if limit <= 0 { limit = 20 }
	rows, err := conn.QueryContext(ctx, `SELECT id, name, created_at FROM backups ORDER BY created_at DESC, id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Backup, 0)
	for rows.Next() {
		var b Backup
		if err := rows.Scan(&b.ID, &b.Name, &b.CreatedAt); err != nil {
			return nil, err
		}
		items = append(items, b)
	}
	return items, rows.Err()
}

func GetBackup(ctx context.Context, conn *sql.DB, id int64) (Backup, error) {
	row := conn.QueryRowContext(ctx, `SELECT id, name, payload, created_at FROM backups WHERE id = ?`, id)
	var b Backup
	if err := row.Scan(&b.ID, &b.Name, &b.Payload, &b.CreatedAt); err != nil {
		return Backup{}, err
	}
	return b, nil
}

func PruneBackups(ctx context.Context, conn *sql.DB, keep int) error {
	if keep < 1 { keep = 1 }
	_, err := conn.ExecContext(ctx, `
		DELETE FROM backups
		WHERE id NOT IN (
			SELECT id FROM backups ORDER BY created_at DESC, id DESC LIMIT ?
		)`, keep)
	return err
}

func DeleteBackup(ctx context.Context, conn *sql.DB, id int64) error {
	_, err := conn.ExecContext(ctx, `DELETE FROM backups WHERE id = ?`, id)
	return err
}
