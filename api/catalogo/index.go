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
		w.Header().Set("Allow", http.MethodGet)
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
		return
	}
	conn, err := app.DB()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "no se pudo conectar a la base de datos")
		return
	}
	ctx, cancel := httpx.Timeout(r)
	defer cancel()
	items, err := db.ListPublishedProducts(ctx, conn)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "no se pudo cargar la vitrina")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=30, stale-while-revalidate=120")
	httpx.JSON(w, http.StatusOK, items)
}
