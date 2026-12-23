package app

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

func RequireSession(w http.ResponseWriter, r *http.Request) (db.Session, bool) {
	conn, err := DB()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return db.Session{}, false
	}
	sid := httpx.ReadSessionCookie(r)
	if sid == "" {
		httpx.Error(w, http.StatusUnauthorized, "inicia sesión")
		return db.Session{}, false
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	sess, err := db.GetSession(ctx, conn, sid)
	if errors.Is(err, db.ErrUnauthorized) {
		httpx.ClearSessionCookie(w, r)
		httpx.Error(w, http.StatusUnauthorized, "inicia sesión")
		return db.Session{}, false
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return db.Session{}, false
	}
	if httpx.NeedsCSRF(r.Method) && !httpx.RequireCSRF(r, sess.CSRFToken) {
		httpx.Error(w, http.StatusForbidden, "csrf inválido")
		return db.Session{}, false
	}
	return sess, true
}
