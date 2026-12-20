package handler

import (
	"net/http"
	"time"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

type loginInput struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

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
	var in loginInput
	if err := httpx.DecodeJSON(w, r, &in, 4096); err != nil {
		httpx.Error(w, http.StatusBadRequest, "json inválido")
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
	user, err := db.AuthenticateUser(ctx, conn, in.Username, in.Password)
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "usuario o clave incorrectos")
		return
	}
	_ = db.DeleteExpiredSessions(ctx, conn)
	sess, err := db.CreateSession(ctx, conn, user.ID, 12*time.Hour)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	httpx.SetSessionCookie(w, r, sess.ID, 12*60*60)
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true, "username": user.Username, "role": user.Role, "csrf_token": sess.CSRFToken})
}
