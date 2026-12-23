package storage

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path"
	"regexp"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

var allowedMIME = map[string]string{
	"image/webp": ".webp",
	"image/jpeg": ".jpg",
	"image/png":  ".png",
}

var safeName = regexp.MustCompile(`[^a-z0-9._-]+`)

type UploadResult struct {
	Key string `json:"key"`
	URL string `json:"url"`
}

func UploadImage(ctx context.Context, client *s3.Client, bucket, publicBaseURL string, fileName string, contentType string, body []byte, maxBytes int64) (UploadResult, error) {
	if len(body) == 0 {
		return UploadResult{}, errors.New("archivo vacío")
	}
	if int64(len(body)) > maxBytes {
		return UploadResult{}, errors.New("archivo supera el límite permitido")
	}
	detected := http.DetectContentType(body)
	if !strings.HasPrefix(detected, contentType+";") && detected != contentType {
		if !(contentType == "image/webp" && detected == "application/octet-stream") {
			return UploadResult{}, errors.New("tipo de archivo no coincide con el contenido")
		}
	}
	ext, ok := allowedMIME[contentType]
	if !ok {
		return UploadResult{}, errors.New("tipo de imagen no permitido")
	}
	key := buildKey(fileName, ext)
	_, err := client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:       aws.String(bucket),
		Key:          aws.String(key),
		Body:         bytes.NewReader(body),
		ContentType:  aws.String(contentType),
		CacheControl: aws.String("public, max-age=31536000, immutable"),
	})
	if err != nil {
		return UploadResult{}, fmt.Errorf("subir imagen: %w", err)
	}
	return UploadResult{Key: key, URL: strings.TrimRight(publicBaseURL, "/") + "/" + key}, nil
}

func ReadUpload(r io.Reader, maxBytes int64) ([]byte, error) {
	limited := io.LimitReader(r, maxBytes+1)
	body, err := io.ReadAll(limited)
	if err != nil {
		return nil, err
	}
	if int64(len(body)) > maxBytes {
		return nil, errors.New("archivo supera el límite permitido")
	}
	return body, nil
}

func buildKey(fileName, ext string) string {
	base := strings.TrimSuffix(strings.ToLower(path.Base(fileName)), path.Ext(fileName))
	base = safeName.ReplaceAllString(base, "-")
	base = strings.Trim(base, "-.")
	if base == "" {
		base = "producto"
	}
	if len(base) > 48 {
		base = base[:48]
	}
	var rnd [6]byte
	_, _ = rand.Read(rnd[:])
	return fmt.Sprintf("productos/%s/%s-%s%s", time.Now().UTC().Format("2006/01"), base, hex.EncodeToString(rnd[:]), ext)
}

func DeleteImage(ctx context.Context, client *s3.Client, bucket, key string) error {
	key = strings.TrimSpace(key)
	if key == "" || !strings.HasPrefix(key, "productos/") {
		return nil
	}
	_, err := client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return fmt.Errorf("eliminar imagen: %w", err)
	}
	return nil
}
