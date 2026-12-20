package httpx

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

type limiter struct {
	mu     sync.Mutex
	hits   map[string][]time.Time
	limit  int
	window time.Duration
}

var uploadLimiter = &limiter{hits: map[string][]time.Time{}, limit: 20, window: time.Minute}
var apiLimiter = &limiter{hits: map[string][]time.Time{}, limit: 120, window: time.Minute}

// loginLimiter es más estricto que el apiLimiter general: 10 intentos
// por IP por minuto para mitigar fuerza bruta contra el login.
var loginLimiter = &limiter{hits: map[string][]time.Time{}, limit: 10, window: time.Minute}

func AllowUpload(r *http.Request) bool { return uploadLimiter.allow(clientIP(r)) }
func AllowAPI(r *http.Request) bool    { return apiLimiter.allow(clientIP(r)) }
func AllowLogin(r *http.Request) bool  { return loginLimiter.allow(clientIP(r)) }

func (l *limiter) allow(key string) bool {
	now := time.Now()
	cutoff := now.Add(-l.window)
	l.mu.Lock()
	defer l.mu.Unlock()
	kept := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= l.limit {
		l.hits[key] = kept
		return false
	}
	l.hits[key] = append(kept, now)
	return true
}

func clientIP(r *http.Request) string {
	xff := strings.TrimSpace(r.Header.Get("X-Forwarded-For"))
	if xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[0])
	}
	host, _, err := net.SplitHostPort(strings.TrimSpace(r.RemoteAddr))
	if err == nil {
		return host
	}
	return r.RemoteAddr
}
