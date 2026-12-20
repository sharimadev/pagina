package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	TursoDatabaseURL  string
	TursoAuthToken    string
	R2AccountID       string
	R2AccessKeyID     string
	R2SecretAccessKey string
	R2BucketName      string
	R2PublicURL       string
	MaxUploadBytes    int64
	AllowedOrigins    []string
}

func Load() (Config, error) {
	cfg := Config{
		TursoDatabaseURL:  strings.TrimSpace(os.Getenv("TURSO_DATABASE_URL")),
		TursoAuthToken:    strings.TrimSpace(os.Getenv("TURSO_AUTH_TOKEN")),
		R2AccountID:       strings.TrimSpace(os.Getenv("R2_ACCOUNT_ID")),
		R2AccessKeyID:     strings.TrimSpace(os.Getenv("R2_ACCESS_KEY_ID")),
		R2SecretAccessKey: strings.TrimSpace(os.Getenv("R2_SECRET_ACCESS_KEY")),
		R2BucketName:      strings.TrimSpace(os.Getenv("R2_BUCKET_NAME")),
		R2PublicURL:       strings.TrimRight(strings.TrimSpace(os.Getenv("R2_PUBLIC_URL")), "/"),
		MaxUploadBytes:    4 * 1024 * 1024,
		AllowedOrigins:    splitCSV(os.Getenv("ALLOWED_ORIGINS")),
	}
	if v := strings.TrimSpace(os.Getenv("MAX_UPLOAD_BYTES")); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil || n <= 0 {
			return Config{}, errors.New("MAX_UPLOAD_BYTES inválido")
		}
		cfg.MaxUploadBytes = n
	}
	if err := cfg.validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

func (c Config) validate() error {
	missing := make([]string, 0, 7)
	for k, v := range map[string]string{
		"TURSO_DATABASE_URL":   c.TursoDatabaseURL,
		"TURSO_AUTH_TOKEN":     c.TursoAuthToken,
		"R2_ACCOUNT_ID":        c.R2AccountID,
		"R2_ACCESS_KEY_ID":     c.R2AccessKeyID,
		"R2_SECRET_ACCESS_KEY": c.R2SecretAccessKey,
		"R2_BUCKET_NAME":       c.R2BucketName,
		"R2_PUBLIC_URL":        c.R2PublicURL,
	} {
		if v == "" {
			missing = append(missing, k)
		}
	}
	if len(missing) > 0 {
		return fmt.Errorf("faltan variables de entorno: %s", strings.Join(missing, ", "))
	}
	if _, err := url.ParseRequestURI(c.R2PublicURL); err != nil {
		return errors.New("R2_PUBLIC_URL inválida")
	}
	return nil
}

func splitCSV(v string) []string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	parts := strings.Split(v, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}
