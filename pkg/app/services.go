package app

import (
	"context"
	"database/sql"
	"sync"
	"time"

	"github.com/sharimadev/inventario/pkg/config"
	"github.com/sharimadev/inventario/pkg/db"
)

var (
	cfgOnce sync.Once
	cfgVal  config.Config
	cfgErr  error

	dbOnce sync.Once
	dbVal  *sql.DB
	dbErr  error
)

func Config() (config.Config, error) {
	cfgOnce.Do(func() { cfgVal, cfgErr = config.Load() })
	return cfgVal, cfgErr
}

func DB() (*sql.DB, error) {
	dbOnce.Do(func() {
		cfg, err := Config()
		if err != nil {
			dbErr = err
			return
		}
		dbVal, dbErr = db.Connect(cfg.TursoDatabaseURL, cfg.TursoAuthToken)
		if dbErr != nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := dbVal.PingContext(ctx); err != nil {
			dbErr = err
			return
		}
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
			defer cancel()
			_ = db.EnsureSchema(ctx, dbVal)
		}()
	})
	return dbVal, dbErr
}
