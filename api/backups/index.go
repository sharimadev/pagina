package handler

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/db"
	"github.com/sharimadev/inventario/pkg/httpx"
)

type backupReq struct {
	Action   string            `json:"action"`
	Keep     *int              `json:"keep"`
	Day      *string           `json:"day"`
	Hour     *int              `json:"hour"`
	Enabled  *bool             `json:"enabled"`
	Products []db.ProductInput `json:"products"`
	Payload  json.RawMessage   `json:"payload"`
}

type exportPayload struct {
	CreatedAt string       `json:"created_at"`
	Type      string       `json:"type"`
	Products  []db.Product `json:"products"`
}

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
		httpx.Error(w, http.StatusInternalServerError, "no se pudo conectar a la base de datos")
		return
	}
	ctx, cancel := httpx.Timeout(r)
	defer cancel()

	switch r.Method {
	case http.MethodGet:
		idRaw := strings.TrimSpace(r.URL.Query().Get("id"))
		if idRaw != "" {
			id, err := strconv.ParseInt(idRaw, 10, 64)
			if err != nil || id <= 0 {
				httpx.Error(w, http.StatusBadRequest, "id inválido")
				return
			}
			item, err := db.GetBackup(ctx, conn, id)
			if err != nil {
				httpx.Error(w, http.StatusNotFound, "respaldo no encontrado")
				return
			}
			name := item.Name
			if !strings.HasSuffix(strings.ToLower(name), ".json") {
				name += ".json"
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Content-Disposition", "attachment; filename=\""+sanitizeName(name)+"\"")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(item.Payload))
			return
		}
		writeStatus(w, ctx, conn)
	case http.MethodPost:
		var body backupReq
		if r.ContentLength > 0 {
			if err := httpx.DecodeJSON(w, r, &body, 10<<20); err != nil {
				httpx.Error(w, http.StatusBadRequest, "json inválido")
				return
			}
		}
		action := strings.TrimSpace(strings.ToLower(body.Action))
		if action == "" {
			action = "create"
		}
		switch action {
		case "config":
			if err := applyConfig(ctx, conn, body); err != nil {
				httpx.Error(w, http.StatusBadRequest, err.Error())
				return
			}
			writeStatus(w, ctx, conn)
		case "create":
			if err := applyConfig(ctx, conn, body); err != nil {
				httpx.Error(w, http.StatusBadRequest, err.Error())
				return
			}
			keep, _, _, _ := readConfig(ctx, conn)
			products, err := db.ListProducts(ctx, conn)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "no se pudo leer inventario")
				return
			}
			payload, _ := json.Marshal(exportPayload{CreatedAt: time.Now().UTC().Format(time.RFC3339), Type: "manual", Products: products})
			name := "backup-" + time.Now().UTC().Format("20060102-150405") + ".json"
			if _, err := db.CreateBackup(ctx, conn, name, string(payload)); err != nil {
				httpx.Error(w, http.StatusInternalServerError, "no se pudo guardar respaldo")
				return
			}
			_ = db.PruneBackups(ctx, conn, keep)
			writeStatus(w, ctx, conn)
		case "export":
			products, err := db.ListProducts(ctx, conn)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "no se pudo leer inventario")
				return
			}
			payload, _ := json.Marshal(exportPayload{CreatedAt: time.Now().UTC().Format(time.RFC3339), Type: "export", Products: products})
			name := "inventario-export-" + time.Now().UTC().Format("20060102-150405") + ".json"
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Content-Disposition", "attachment; filename=\""+name+"\"")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write(payload)
		case "import":
			items, err := parseImport(body)
			if err != nil {
				httpx.Error(w, http.StatusBadRequest, err.Error())
				return
			}
			if err := replaceProducts(ctx, conn, items); err != nil {
				httpx.Error(w, http.StatusBadRequest, "no se pudo importar: "+err.Error())
				return
			}
			// Save a snapshot backup after import.
			keep, _, _, _ := readConfig(ctx, conn)
			products, _ := db.ListProducts(ctx, conn)
			payload, _ := json.Marshal(exportPayload{CreatedAt: time.Now().UTC().Format(time.RFC3339), Type: "import", Products: products})
			name := "import-" + time.Now().UTC().Format("20060102-150405") + ".json"
			_, _ = db.CreateBackup(ctx, conn, name, string(payload))
			_ = db.PruneBackups(ctx, conn, keep)
			writeStatus(w, ctx, conn)
		default:
			httpx.Error(w, http.StatusBadRequest, "acción inválida")
		}
	default:
		w.Header().Set("Allow", http.MethodGet+", "+http.MethodPost)
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
	}
}

func parseImport(body backupReq) ([]db.ProductInput, error) {
	var items []db.ProductInput
	if len(body.Products) > 0 {
		items = body.Products
	} else if len(body.Payload) > 0 {
		var wrap struct {
			Products []db.ProductInput `json:"products"`
		}
		if err := json.Unmarshal(body.Payload, &wrap); err == nil && len(wrap.Products) > 0 {
			items = wrap.Products
		} else {
			if err := json.Unmarshal(body.Payload, &items); err != nil {
				return nil, badReq("respaldo inválido")
			}
		}
	}
	if len(items) == 0 {
		return nil, badReq("no hay productos para importar")
	}
	if len(items) > 5000 {
		return nil, badReq("respaldo demasiado grande")
	}
	return items, nil
}

type badReq string

func (e badReq) Error() string { return string(e) }

func replaceProducts(ctx context.Context, conn *sql.DB, items []db.ProductInput) error {
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.ExecContext(ctx, `DELETE FROM products`); err != nil {
		return err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO products (sku, cdi_identity, name, category, subcategory, description, price_cents, offer_price_cents, stock, unit, image_key, image_url, published, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
	if err != nil {
		return err
	}
	defer stmt.Close()
	seen := map[string]int{}
	for i, in := range items {
		in.SKU = strings.TrimSpace(in.SKU)
		if in.SKU == "" {
			// let repo logic be simple here by calling helper-like generation via CreateProduct? no tx.
			in.SKU = autoSKUInput(in)
		}
		in.SKU = normalizeSKU(in.SKU)
		if in.SKU == "" {
			in.SKU = autoSKUInput(in)
		}
		base := in.SKU
		for {
			if n, ok := seen[in.SKU]; !ok {
				seen[in.SKU] = 1
				break
			} else {
				seen[in.SKU] = n + 1
				in.SKU = normalizeSKU(base + "-" + strconv.Itoa(n+1))
			}
		}
		if err := in.Validate(); err != nil {
			return badReq("fila " + strconv.Itoa(i+1) + ": " + err.Error())
		}
		pub := 0
		if in.Published { pub = 1 }
		if _, err := stmt.ExecContext(ctx, in.SKU, strings.TrimSpace(in.CDIIdentity), strings.TrimSpace(in.Name), strings.TrimSpace(in.Category), strings.TrimSpace(in.Subcategory), strings.TrimSpace(in.Description), in.PriceCents, in.OfferPriceCents, in.Stock, strings.TrimSpace(in.Unit), strings.TrimSpace(in.ImageKey), strings.TrimSpace(in.ImageURL), pub, now, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// local helpers duplicated lightly to avoid exporting internals.
func normalizeSKU(v string) string {
	v = strings.TrimSpace(strings.ToUpper(v))
	var b strings.Builder
	lastDash := false
	for _, r := range v {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastDash = false
		} else if !lastDash && b.Len() > 0 {
			b.WriteByte('-')
			lastDash = true
		}
	}
	out := strings.Trim(b.String(), "-")
	if len(out) > 64 { out = strings.Trim(out[:64], "-") }
	return out
}
func skuPart(v string, n int) string {
	v = strings.TrimSpace(strings.ToUpper(v))
	var b strings.Builder
	for _, r := range v {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
		if b.Len() >= n { break }
	}
	return b.String()
}
func autoSKUInput(in db.ProductInput) string {
	cat := skuPart(in.Category, 3)
	sub := skuPart(in.Subcategory, 3)
	if cat == "" { cat = "PRD" }
	base := cat
	if sub != "" { base += "-" + sub }
	name := skuPart(in.Name, 4)
	if name != "" { base += "-" + name }
	return normalizeSKU(base + "-" + strconv.FormatInt(time.Now().UnixNano()%10000, 10))
}

func readConfig(ctx context.Context, conn *sql.DB) (keep int, day string, hour int, enabled bool) {
	keep, _ = db.GetSettingInt(ctx, conn, "backup_keep", 7)
	if keep < 1 { keep = 1 }
	if keep > 30 { keep = 30 }
	day, _ = db.GetSettingString(ctx, conn, "backup_day", "daily")
	day = normalizeDay(day)
	if day == "" { day = "daily" }
	hour, _ = db.GetSettingInt(ctx, conn, "backup_hour", 3)
	if hour < 0 || hour > 23 { hour = 3 }
	enabledInt, _ := db.GetSettingInt(ctx, conn, "backup_enabled", 1)
	enabled = enabledInt != 0
	return
}

func applyConfig(ctx context.Context, conn *sql.DB, body backupReq) error {
	if body.Keep != nil {
		if *body.Keep < 1 || *body.Keep > 30 { return badReq("keep debe estar entre 1 y 30") }
		if err := db.SetSetting(ctx, conn, "backup_keep", strconv.Itoa(*body.Keep)); err != nil { return err }
	}
	if body.Day != nil {
		day := normalizeDay(*body.Day)
		if day == "" { return badReq("día inválido") }
		if err := db.SetSetting(ctx, conn, "backup_day", day); err != nil { return err }
	}
	if body.Hour != nil {
		if *body.Hour < 0 || *body.Hour > 23 { return badReq("hora inválida") }
		if err := db.SetSetting(ctx, conn, "backup_hour", strconv.Itoa(*body.Hour)); err != nil { return err }
	}
	if body.Enabled != nil {
		v := "0"
		if *body.Enabled { v = "1" }
		if err := db.SetSetting(ctx, conn, "backup_enabled", v); err != nil { return err }
	}
	return nil
}

func normalizeDay(v string) string {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "daily", "diario", "todos", "*":
		return "daily"
	case "mon", "monday", "lun", "lunes":
		return "mon"
	case "tue", "tuesday", "mar", "martes":
		return "tue"
	case "wed", "wednesday", "mie", "miercoles", "miércoles", "mié", "miér", "miér.":
		return "wed"
	case "thu", "thursday", "jue", "jueves":
		return "thu"
	case "fri", "friday", "vie", "viernes":
		return "fri"
	case "sat", "saturday", "sab", "sabado", "sábado":
		return "sat"
	case "sun", "sunday", "dom", "domingo":
		return "sun"
	default:
		return ""
	}
}

func writeStatus(w http.ResponseWriter, ctx context.Context, conn *sql.DB) {
	keep, day, hour, enabled := readConfig(ctx, conn)
	items, err := db.ListBackups(ctx, conn, 20)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "no se pudieron listar respaldos")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"keep": keep, "day": day, "hour": hour, "enabled": enabled, "items": items})
}

func sanitizeName(name string) string {
	name = strings.TrimSpace(name)
	if name == "" {
		return "backup.json"
	}
	repl := strings.NewReplacer("/", "-", "\\", "-", "\"", "", "\n", "", "\r", "")
	return repl.Replace(name)
}
