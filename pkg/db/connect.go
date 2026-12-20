package db

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	_ "github.com/tursodatabase/libsql-client-go/libsql"
)

func Connect(databaseURL, authToken string) (*sql.DB, error) {
	dsn := databaseURL
	if authToken != "" {
		sep := "?"
		for i := 0; i < len(dsn); i++ {
			if dsn[i] == '?' {
				sep = "&"
				break
			}
		}
		dsn = dsn + sep + "authToken=" + authToken
	}

	db, err := sql.Open("libsql", dsn)
	if err != nil {
		return nil, fmt.Errorf("abrir conexión: %w", err)
	}

	db.SetMaxOpenConns(5)
	db.SetMaxIdleConns(2)
	db.SetConnMaxLifetime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("verificar conexión: %w", err)
	}

	return db, nil
}
