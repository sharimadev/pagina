package handler

import (
	"net/http"
	"path"
	"strings"

	"github.com/sharimadev/inventario/pkg/app"
	"github.com/sharimadev/inventario/pkg/httpx"
	"github.com/sharimadev/inventario/pkg/storage"
)

func Handler(w http.ResponseWriter, r *http.Request) {
	if !httpx.CORS(w, r, "POST, OPTIONS") {
		return
	}
	if !httpx.AllowUpload(r) {
		httpx.Error(w, http.StatusTooManyRequests, "demasiadas solicitudes")
		return
	}
	if _, ok := app.RequireSession(w, r); !ok {
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST, OPTIONS")
		httpx.Error(w, http.StatusMethodNotAllowed, "método no permitido")
		return
	}

	cfg, err := app.Config()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, cfg.MaxUploadBytes+1024)
	if err := r.ParseMultipartForm(cfg.MaxUploadBytes); err != nil {
		httpx.Error(w, http.StatusBadRequest, "archivo inválido")
		return
	}
	file, header, err := r.FormFile("image")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "imagen requerida")
		return
	}
	defer file.Close()

	contentType := strings.ToLower(strings.TrimSpace(header.Header.Get("Content-Type")))
	if contentType == "" {
		contentType = mimeByExt(header.Filename)
	}
	body, err := storage.ReadUpload(file, cfg.MaxUploadBytes)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "archivo inválido")
		return
	}

	ctx, cancel := httpx.Timeout(r)
	defer cancel()
	client, err := storage.NewR2Client(ctx, cfg.R2AccountID, cfg.R2AccessKeyID, cfg.R2SecretAccessKey)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "error interno")
		return
	}
	result, err := storage.UploadImage(ctx, client, cfg.R2BucketName, cfg.R2PublicURL, header.Filename, contentType, body, cfg.MaxUploadBytes)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "no se pudo subir la imagen")
		return
	}
	httpx.JSON(w, http.StatusCreated, result)
}

func mimeByExt(name string) string {
	switch strings.ToLower(path.Ext(name)) {
	case ".webp":
		return "image/webp"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".png":
		return "image/png"
	default:
		return ""
	}
}
