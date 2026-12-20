package httpx

import (
	"net/http"
	"os"
	"strings"
)

func CORS(w http.ResponseWriter, r *http.Request, methods string) bool {
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	allowed := allowedOrigin(origin)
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

func allowedOrigin(origin string) string {
	if origin == "" {
		return ""
	}
	raw := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS"))
	if raw == "" {
		appURL := strings.TrimSpace(os.Getenv("APP_URL"))
		if appURL != "" && origin == appURL {
			return origin
		}
		if strings.HasPrefix(origin, "http://localhost:") || strings.HasPrefix(origin, "http://127.0.0.1:") {
			return origin
		}
		return ""
	}
	for _, item := range strings.Split(raw, ",") {
		item = strings.TrimSpace(item)
		if item == "*" || item == origin {
			return origin
		}
	}
	return ""
}
