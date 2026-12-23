package handler

import (
	"context"
	"errors"
	"net/http"
	"time"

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
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	// Contar usuarios una sola vez — lo necesitamos para el mensaje de 401.
	n, _ := db.CountUsers(ctx, conn)
	hasUser := n > 0

	sid := httpx.ReadSessionCookie(r)
	if sid == "" {
		httpx.JSON(w, http.StatusUnauthorized, map[string]any{"error": "inicia sesión", "has_user": hasUser})
		return
	}
	sess, err := db.GetSession(ctx, conn, sid)
	if errors.Is(err, db.ErrUnauthorized) {
		httpx.ClearSessionCookie(w, r)
		httpx.JSON(w, http.StatusUnauthorized, map[string]any{"error": "inicia sesión", "has_user": hasUser})
		return
	}
	if err != nil {
		httpx.JSON(w, http.StatusInternalServerError, map[string]any{"error": "error interno", "has_user": hasUser})
		return
	}
	var username, role string
	err = conn.QueryRowContext(ctx, `SELECT username, role FROM users WHERE id = ?`, sess.UserID).Scan(&username, &role)
	if err != nil {
		httpx.JSON(w, http.StatusInternalServerError, map[string]any{"error": "error interno", "has_user": hasUser})
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true, "username": username, "role": role, "csrf_token": sess.CSRFToken, "has_user": true})
}
