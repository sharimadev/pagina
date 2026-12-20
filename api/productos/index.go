package handler

import (
	"errors"
	"net/http"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

func Handler(w http.ResponseWriter, r *http.Request) {
	if !httpx.CORS(w, r, "GET, POST, OPTIONS") {
		return
	}
	if !httpx.AllowAPI(r) {
		httpx.Error(w, http.StatusTooManyRequests, "demasiadas solicitudes")
		return
	}
	if _, ok := app.RequireSession(w, r); !ok {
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
		items, err := db.ListProducts(ctx, conn)
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "error interno")
			return
		}
		httpx.JSON(w, http.StatusOK, items)

	case http.MethodPost:
		var in db.ProductInput
		if err := httpx.DecodeJSON(w, r, &in, 1<<20); err != nil {
			httpx.Error(w, http.StatusBadRequest, "json inválido")
			return
		}
		ctx, cancel := httpx.Timeout(r)
		defer cancel()
		item, err := db.CreateProduct(ctx, conn, in)
		if errors.Is(err, db.ErrDuplicateSKU) {
			httpx.Error(w, http.StatusConflict, err.Error())
			return
		}
		if err != nil {
			httpx.Error(w, http.StatusBadRequest, err.Error())
			return
		}
		httpx.JSON(w, http.StatusCreated, item)

	default:
		w.Header().Set("Allow", "GET, POST, OPTIONS")
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
	}
}
