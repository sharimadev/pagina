package handler

import (
	"net/http"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

func Handler(w http.ResponseWriter, r *http.Request) {
	if !httpx.CORS(w, r, "GET, OPTIONS") {
		return
	}
	if !httpx.AllowAPI(r) {
		httpx.Error(w, http.StatusTooManyRequests, "demasiadas solicitudes")
		return
	}
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", "GET, OPTIONS")
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
		return
	}
	conn, err := app.DB()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	ctx, cancel := httpx.Timeout(r)
	defer cancel()
	if err := db.EnsureSchema(ctx, conn); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	n, err := db.CountUsers(ctx, conn)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"has_user": n > 0})
}
