package httpx

import (
	"net/http"
	"os"
	"strings"
)

const SessionCookieName = "sharima_session"

func CookieSecure(r *http.Request) bool {
	if strings.EqualFold(os.Getenv("COOKIE_SECURE"), "false") {
		return false
	}
	if strings.EqualFold(os.Getenv("COOKIE_SECURE"), "true") {
		return true
	}
	return r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https")
}

func SetSessionCookie(w http.ResponseWriter, r *http.Request, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    value,
		Path:     "/",
		HttpOnly: true,
		Secure:   CookieSecure(r),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAge,
	})
}

func ClearSessionCookie(w http.ResponseWriter, r *http.Request) {
	SetSessionCookie(w, r, "", -1)
}

func ReadSessionCookie(r *http.Request) string {
	c, err := r.Cookie(SessionCookieName)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(c.Value)
}

func RequireCSRF(r *http.Request, expected string) bool {
	if expected == "" {
		return false
	}
	got := strings.TrimSpace(r.Header.Get("X-CSRF-Token"))
	return got != "" && got == expected
}

func NeedsCSRF(method string) bool {
	switch method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		return true
	default:
		return false
	}
}
