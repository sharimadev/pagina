package handler

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strings"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
	"github.com/sharimadev/inventario/pkg/storage"
)

func Handler(w http.ResponseWriter, r *http.Request) {
	if !httpx.CORS(w, r, "GET, PUT, DELETE, OPTIONS") {
		return
	}
	if !httpx.AllowAPI(r) {
		httpx.Error(w, http.StatusTooManyRequests, "demasiadas solicitudes")
		return
	}
	if _, ok := app.RequireSession(w, r); !ok {
		return
	}
	id, err := httpx.ParseID(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "id inválido")
		return
	}
	conn, err := app.DB()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}

	switch r.Method {
	case http.MethodGet:
		ctx, cancel := httpx.Timeout(r)
		defer cancel()
		item, err := db.GetProduct(ctx, conn, id)
		if errors.Is(err, db.ErrNotFound) {
			httpx.Error(w, http.StatusNotFound, "producto no encontrado")
			return
		}
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "error interno")
			return
		}
		httpx.JSON(w, http.StatusOK, item)

	case http.MethodPut:
		var in db.ProductInput
		if err := httpx.DecodeJSON(w, r, &in, 1<<20); err != nil {
			httpx.Error(w, http.StatusBadRequest, "json inválido")
			return
		}
		ctx, cancel := httpx.Timeout(r)
		defer cancel()
		current, err := db.GetProduct(ctx, conn, id)
		if errors.Is(err, db.ErrNotFound) {
			httpx.Error(w, http.StatusNotFound, "producto no encontrado")
			return
		}
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "error interno")
			return
		}
		item, err := db.UpdateProduct(ctx, conn, id, in)
		if errors.Is(err, db.ErrNotFound) {
			httpx.Error(w, http.StatusNotFound, "producto no encontrado")
			return
		}
		if errors.Is(err, db.ErrDuplicateSKU) {
			httpx.Error(w, http.StatusConflict, err.Error())
			return
		}
		if err != nil {
			httpx.Error(w, http.StatusBadRequest, err.Error())
			return
		}
		if strings.TrimSpace(current.ImageKey) != "" && strings.TrimSpace(current.ImageKey) != strings.TrimSpace(item.ImageKey) {
			_ = deleteProductImage(ctx, conn, current.ImageKey, id)
		}
		httpx.JSON(w, http.StatusOK, item)

	case http.MethodDelete:
		ctx, cancel := httpx.Timeout(r)
		defer cancel()
		item, err := db.GetProduct(ctx, conn, id)
		if errors.Is(err, db.ErrNotFound) {
			httpx.Error(w, http.StatusNotFound, "producto no encontrado")
			return
		}
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "error interno")
			return
		}
		if err := db.DeleteProduct(ctx, conn, id); err != nil {
			if errors.Is(err, db.ErrNotFound) {
				httpx.Error(w, http.StatusNotFound, "producto no encontrado")
				return
			}
			httpx.Error(w, http.StatusInternalServerError, "error interno")
			return
		}
		_ = deleteProductImage(ctx, conn, item.ImageKey, id)
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)

	default:
		w.Header().Set("Allow", "GET, PUT, DELETE, OPTIONS")
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
	}
}

func deleteProductImage(ctx context.Context, conn *sql.DB, key string, excludeID int64) error {
	key = strings.TrimSpace(key)
	if key == "" || !strings.HasPrefix(key, "productos/") {
		return nil
	}
	refs, err := db.CountProductImageKey(ctx, conn, key, excludeID)
	if err != nil || refs > 0 {
		return err
	}
	cfg, err := app.Config()
	if err != nil {
		return err
	}
	client, err := storage.NewR2Client(ctx, cfg.R2AccountID, cfg.R2AccessKeyID, cfg.R2SecretAccessKey)
	if err != nil {
		return err
	}
	return storage.DeleteImage(ctx, client, cfg.R2BucketName, key)
}
