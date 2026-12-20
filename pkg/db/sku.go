package db

import (
	"crypto/rand"
	"fmt"
	"strings"
	"time"
	"unicode"
)

// NormalizeSKU convierte v a mayúsculas, elimina caracteres que no sean
// letras ni dígitos y los reemplaza por guiones, colapsando guiones
// consecutivos. Trunca a 64 caracteres.
func NormalizeSKU(v string) string {
	v = strings.TrimSpace(strings.ToUpper(v))
	var b strings.Builder
	lastDash := false
	for _, r := range v {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			lastDash = false
			continue
		}
		if !lastDash && b.Len() > 0 {
			b.WriteByte('-')
			lastDash = true
		}
	}
	out := strings.Trim(b.String(), "-")
	if len(out) > 64 {
		out = strings.Trim(out[:64], "-")
	}
	return out
}

// SKUPart extrae hasta n caracteres alfanuméricos en mayúsculas de v.
func SKUPart(v string, n int) string {
	v = strings.TrimSpace(strings.ToUpper(v))
	var b strings.Builder
	for _, r := range v {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
		if b.Len() >= n {
			break
		}
	}
	return b.String()
}

// AutoSKU genera un SKU a partir de categoría, subcategoría, nombre y un
// sufijo aleatorio de 4 caracteres.
func AutoSKU(in ProductInput) string {
	cat := SKUPart(in.Category, 3)
	sub := SKUPart(in.Subcategory, 3)
	if cat == "" {
		cat = "PRD"
	}
	base := cat
	if sub != "" {
		base += "-" + sub
	}
	name := SKUPart(in.Name, 4)
	if name != "" {
		base += "-" + name
	}
	return NormalizeSKU(base + "-" + randomSuffix(4))
}

func randomSuffix(n int) string {
	const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	buf := make([]byte, n)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano()%100000)
	}
	for i := range buf {
		buf[i] = chars[int(buf[i])%len(chars)]
	}
	return string(buf)
}
