package handler

import (
	"net/http"
	"os"
	"strings"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

type setupInput struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Token    string `json:"token"`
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
	var in setupInput
	if err := httpx.DecodeJSON(w, r, &in, 4096); err != nil {
		httpx.Error(w, http.StatusBadRequest, "json inválido")
		return
	}
	bootstrap := strings.TrimSpace(os.Getenv("BOOTSTRAP_TOKEN"))
	if bootstrap == "" || in.Token == "" || in.Token != bootstrap {
		httpx.Error(w, http.StatusForbidden, "no autorizado")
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
	if n > 0 {
		httpx.Error(w, http.StatusConflict, "ya existe un usuario")
		return
	}
	if err := db.CreateUser(ctx, conn, in.Username, in.Password, "admin"); err != nil {
		httpx.Error(w, http.StatusBadRequest, "no se pudo crear usuario")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"ok": true})
}
