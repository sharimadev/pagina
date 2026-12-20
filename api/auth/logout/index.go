package handler

import (
	"net/http"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

func Handler(w http.ResponseWriter, r *http.Request) {
	if !httpx.CORS(w, r, "POST, OPTIONS") {
		return
	}
	if !httpx.AllowAPI(r) {
		httpx.Error(w, http.StatusTooManyRequests, "demasiadas solicitudes")
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST, OPTIONS")
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
		return
	}
	conn, err := app.DB()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	sid := httpx.ReadSessionCookie(r)
	ctx, cancel := httpx.Timeout(r)
	defer cancel()
	if sid != "" {
		_ = db.DeleteSession(ctx, conn, sid)
	}
	httpx.ClearSessionCookie(w, r)
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true})
}
