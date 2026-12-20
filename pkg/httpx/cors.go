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
// Reglas (en orden):
//  1. Same-host: si el origin tiene el mismo host que el request, siempre permitido.
//  2. ALLOWED_ORIGINS env var: lista CSV con soporte de "*" o exacto.
//  3. APP_URL env var: coincidencia exacta.
//  4. localhost / 127.0.0.1 en cualquier puerto (desarrollo).
func allowedOrigin(r *http.Request, origin string) string {
	if origin == "" {
		return ""
	}

	// 1. Same-host: origin cuyo host coincide con el del request.
	if isSameHost(r, origin) {
		return origin
	}

	// 2. ALLOWED_ORIGINS CSV.
	if raw := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS")); raw != "" {
		for _, item := range strings.Split(raw, ",") {
			item = strings.TrimSpace(item)
			if item == "*" || item == origin {
				return origin
			}
		}
		// Si ALLOWED_ORIGINS está configurada pero no coincide, denegar.
		return ""
	}

	// 3. APP_URL exacto.
	if appURL := strings.TrimSpace(os.Getenv("APP_URL")); appURL != "" && origin == appURL {
		return origin
	}

	// 4. Localhost para desarrollo local.
	if strings.HasPrefix(origin, "http://localhost:") || strings.HasPrefix(origin, "http://127.0.0.1:") {
		return origin
	}

	return ""
}

// isSameHost reporta si el origin tiene el mismo host (sin puerto) que r.Host.
func isSameHost(r *http.Request, origin string) bool {
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	originHost := u.Hostname()
	if originHost == "" {
		return false
	}
	// r.Host puede traer puerto; lo eliminamos para comparar solo hostname.
	requestHost := r.Host
	if h, _, err2 := splitHost(requestHost); err2 == nil {
		requestHost = h
	}
	return strings.EqualFold(originHost, requestHost)
}

// splitHost separa "host:port" → (host, port, nil). Si no hay puerto devuelve (host, "", nil).
func splitHost(hostport string) (string, string, error) {
	if idx := strings.LastIndex(hostport, ":"); idx >= 0 {
		return hostport[:idx], hostport[idx+1:], nil
	}
	return hostport, "", nil
}
