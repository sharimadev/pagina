package httpx

import (
	"net/http"
	"net/url"
	"os"
	"strings"
)

func CORS(w http.ResponseWriter, r *http.Request, methods string) bool {
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	allowed := allowedOrigin(r, origin)
	if allowed != "" {
		w.Header().Set("Access-Control-Allow-Origin", allowed)
		w.Header().Set("Vary", "Origin")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Methods", methods)
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, X-Requested-With")
		w.Header().Set("Access-Control-Max-Age", "600")
	}
	if r.Method == http.MethodOptions {
		if origin != "" && allowed == "" {
			Error(w, http.StatusForbidden, "origen no permitido")
			return false
		}
		w.WriteHeader(http.StatusNoContent)
		return false
	}
	if origin != "" && allowed == "" {
		Error(w, http.StatusForbidden, "origen no permitido")
		return false
	}
	return true
}

// allowedOrigin devuelve el origin si está permitido, o "" si no lo está.
//
// Cuando ALLOWED_ORIGINS está configurada es la única fuente de verdad.
// Sin ella, se permiten:
//   - same-host (usando X-Forwarded-Host, r.Host o APP_URL)
//   - cualquier origen HTTPS si no hay restricción explícita (modo permisivo
//     sin ALLOWED_ORIGINS: la autenticación real la hace la sesión+CSRF)
//   - localhost para desarrollo
func allowedOrigin(r *http.Request, origin string) string {
	if origin == "" {
		return ""
	}
	originHost := parseHostname(origin)

	// 1. ALLOWED_ORIGINS CSV tiene prioridad máxima.
	if raw := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS")); raw != "" {
		for _, item := range strings.Split(raw, ",") {
			item = strings.TrimSpace(strings.TrimRight(strings.TrimSpace(item), "/"))
			if item == "" {
				continue
			}
			if item == "*" || strings.EqualFold(item, origin) {
				return origin
			}
			// Acepta hostname o URL configurada (evita fallos por slash/esquema).
			if originHost != "" && (strings.EqualFold(item, originHost) || strings.EqualFold(parseHostname(item), originHost)) {
				return origin
			}
		}
		// Configurada pero el origin no está en la lista → denegar.
		return ""
	}


	// Sin ALLOWED_ORIGINS configurada, usamos heurísticas.

	// 2. Same-host: X-Forwarded-Host (Vercel/proxies) o r.Host (directo).
	if originHost != "" {
		if fwd := strings.TrimSpace(r.Header.Get("X-Forwarded-Host")); fwd != "" {
			if strings.EqualFold(originHost, stripPort(fwd)) {
				return origin
			}
		}
		if strings.EqualFold(originHost, stripPort(r.Host)) {
			return origin
		}
	}

	// 3. APP_URL: coincidencia exacta o por hostname.
	if appURL := strings.TrimSpace(os.Getenv("APP_URL")); appURL != "" {
		if strings.EqualFold(origin, appURL) {
			return origin
		}
		if originHost != "" && strings.EqualFold(originHost, parseHostname(appURL)) {
			return origin
		}
	}

	// 4. Localhost para desarrollo local.
	if strings.HasPrefix(origin, "http://localhost:") ||
		strings.HasPrefix(origin, "http://localhost") ||
		strings.HasPrefix(origin, "http://127.0.0.1:") ||
		strings.HasPrefix(origin, "http://127.0.0.1") {
		return origin
	}

	// 5. Sin restricción explícita: permitir cualquier origen HTTPS.
	//    La seguridad real recae en la autenticación (sesión + CSRF).
	//    Esto cubre el caso same-origin en Vercel sin importar el valor
	//    interno de r.Host en el runtime serverless.
	if strings.HasPrefix(origin, "https://") {
		return origin
	}

	return ""
}

// parseHostname extrae el hostname de una URL ("https://foo.vercel.app" → "foo.vercel.app").
func parseHostname(rawURL string) string {
	u, err := url.Parse(rawURL)
	if err != nil {
		return ""
	}
	return u.Hostname()
}

// stripPort elimina el puerto de host:port ("foo.com:443" → "foo.com").
func stripPort(hostport string) string {
	if idx := strings.LastIndex(hostport, ":"); idx >= 0 {
		return hostport[:idx]
	}
	return hostport
}
