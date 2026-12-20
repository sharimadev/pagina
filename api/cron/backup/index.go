package handler

import (
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

type exportPayload struct {
	CreatedAt string       `json:"created_at"`
	Type      string       `json:"type"`
	Products  []db.Product `json:"products"`
}

func Handler(w http.ResponseWriter, r *http.Request) {
	if !httpx.CORS(w, r, "GET, POST, OPTIONS") {
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, POST, OPTIONS")
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
		return
	}
	secret := strings.TrimSpace(os.Getenv("CRON_SECRET"))
	auth := strings.TrimSpace(r.Header.Get("Authorization"))
	token := strings.TrimPrefix(auth, "Bearer ")
	if secret == "" || token != secret {
		httpx.Error(w, http.StatusUnauthorized, "no autorizado")
		return
	}
	conn, err := app.DB()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	ctx, cancel := httpx.Timeout(r)
	defer cancel()

	keep, _ := db.GetSettingInt(ctx, conn, "backup_keep", 7)
	if keep < 1 { keep = 1 }
	if keep > 30 { keep = 30 }
	enabledInt, _ := db.GetSettingInt(ctx, conn, "backup_enabled", 1)
	day, _ := db.GetSettingString(ctx, conn, "backup_day", "daily")
	hour, _ := db.GetSettingInt(ctx, conn, "backup_hour", 3)
	if hour < 0 || hour > 23 { hour = 3 }

	now := time.Now().UTC()
	// Limpiar sesiones expiradas en cada ejecución del cron,
	// independientemente de si el backup está habilitado o no.
	_ = db.DeleteExpiredSessions(ctx, conn)

	if enabledInt == 0 {
		httpx.JSON(w, http.StatusOK, map[string]any{"ok": true, "skipped": "disabled"})
		return
	}
	if !dayMatches(day, now) || now.Hour() != hour {
		httpx.JSON(w, http.StatusOK, map[string]any{"ok": true, "skipped": "schedule", "utc_hour": now.Hour(), "config_hour": hour, "config_day": day})
		return
	}

	products, err := db.ListProducts(ctx, conn)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	payload, err := json.Marshal(exportPayload{CreatedAt: now.Format(time.RFC3339), Type: "auto", Products: products})
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	name := "auto-" + now.Format("20060102-1504") + ".json"
	item, err := db.CreateBackup(ctx, conn, name, string(payload))
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	_ = db.PruneBackups(ctx, conn, keep)
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true, "created": item.ID, "name": name, "count": len(products), "keep": keep})
}

func dayMatches(day string, now time.Time) bool {
	switch strings.ToLower(strings.TrimSpace(day)) {
	case "", "daily", "diario", "todos", "*":
		return true
	case "mon", "monday", "lun", "lunes":
		return now.Weekday() == time.Monday
	case "tue", "tuesday", "mar", "martes":
		return now.Weekday() == time.Tuesday
	case "wed", "wednesday", "mie", "miercoles", "miércoles":
		return now.Weekday() == time.Wednesday
	case "thu", "thursday", "jue", "jueves":
		return now.Weekday() == time.Thursday
	case "fri", "friday", "vie", "viernes":
		return now.Weekday() == time.Friday
	case "sat", "saturday", "sab", "sabado", "sábado":
		return now.Weekday() == time.Saturday
	case "sun", "sunday", "dom", "domingo":
		return now.Weekday() == time.Sunday
	default:
		return false
	}
}
