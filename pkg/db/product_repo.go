package db

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
)

var ErrNotFound = errors.New("producto no encontrado")
var ErrDuplicateSKU = errors.New("ya existe un producto con ese SKU")

// isDuplicateSKU detecta la violación de UNIQUE en la columna sku.
// SQLite retorna: "UNIQUE constraint failed: products.sku"
func isDuplicateSKU(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "unique constraint failed") && strings.Contains(msg, "products.sku")
}

type Product struct {
	ID              int64  `json:"id"`
	SKU             string `json:"sku"`
	CDIIdentity     string `json:"cdi_identity"`
	Name            string `json:"name"`
	Category        string `json:"category"`
	Subcategory     string `json:"subcategory"`
	Description     string `json:"description"`
	PriceCents      int64  `json:"price_cents"`
	OfferPriceCents *int64 `json:"offer_price_cents,omitempty"`
	Stock           int64  `json:"stock"`
	Unit            string `json:"unit"`
	ImageKey        string `json:"image_key"`
	ImageURL        string `json:"image_url"`
	Published       bool   `json:"published"`
	CreatedAt       string `json:"created_at"`
	UpdatedAt       string `json:"updated_at"`
}

type ProductInput struct {
	SKU             string `json:"sku"`
	CDIIdentity     string `json:"cdi_identity"`
	Name            string `json:"name"`
	Category        string `json:"category"`
	Subcategory     string `json:"subcategory"`
	Description     string `json:"description"`
	PriceCents      int64  `json:"price_cents"`
	OfferPriceCents *int64 `json:"offer_price_cents"`
	Stock           int64  `json:"stock"`
	Unit            string `json:"unit"`
	ImageKey        string `json:"image_key"`
	ImageURL        string `json:"image_url"`
	Published       bool   `json:"published"`
}

func (in ProductInput) Validate() error {
	in.SKU = NormalizeSKU(in.SKU)
	switch {
	case len(in.SKU) > 64:
		return errors.New("sku demasiado largo")
	case len(in.CDIIdentity) > 64:
		return errors.New("CDI demasiado largo")
	case strings.TrimSpace(in.Name) == "":
		return errors.New("nombre requerido")
	case len(in.Name) > 160:
		return errors.New("nombre demasiado largo")
	case len(in.Category) > 80:
		return errors.New("categoría demasiado larga")
	case len(in.Subcategory) > 80:
		return errors.New("subcategoría demasiado larga")
	case len(in.Description) > 2000:
		return errors.New("descripción demasiado larga")
	case in.PriceCents < 0:
		return errors.New("precio inválido")
	case in.OfferPriceCents != nil && *in.OfferPriceCents < 0:
		return errors.New("precio oferta inválido")
	case in.Stock < 0:
		return errors.New("stock inválido")
	case strings.TrimSpace(in.Unit) == "":
		return errors.New("unidad requerida")
	case len(in.Unit) > 32:
		return errors.New("unidad demasiado larga")
	case len(in.ImageKey) > 256:
		return errors.New("image_key inválida")
	case len(in.ImageURL) > 512:
		return errors.New("image_url inválida")
	}
	isSpare := strings.EqualFold(strings.TrimSpace(in.Category), "repuestos") || strings.EqualFold(strings.TrimSpace(in.Category), "repuesto")
	if isSpare && strings.TrimSpace(in.CDIIdentity) == "" {
		return errors.New("CDI requerido para repuesto")
	}
	return nil
}

func ListProducts(ctx context.Context, conn *sql.DB) ([]Product, error) {
	return queryProducts(ctx, conn, `SELECT id, sku, cdi_identity, name, category, subcategory, description, price_cents, offer_price_cents, stock, unit, image_key, image_url, published, created_at, updated_at FROM products ORDER BY updated_at DESC, id DESC`)
}

func ListPublishedProducts(ctx context.Context, conn *sql.DB) ([]Product, error) {
	return queryProducts(ctx, conn, `SELECT id, sku, cdi_identity, name, category, subcategory, description, price_cents, offer_price_cents, stock, unit, image_key, image_url, published, created_at, updated_at FROM products WHERE published = 1 ORDER BY category ASC, subcategory ASC, name ASC, id DESC`)
}

func queryProducts(ctx context.Context, conn *sql.DB, query string, args ...any) ([]Product, error) {
	rows, err := conn.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Product, 0)
	for rows.Next() {
		p, err := scanProduct(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, p)
	}
	return items, rows.Err()
}

func GetProduct(ctx context.Context, conn *sql.DB, id int64) (Product, error) {
	row := conn.QueryRowContext(ctx, `SELECT id, sku, cdi_identity, name, category, subcategory, description, price_cents, offer_price_cents, stock, unit, image_key, image_url, published, created_at, updated_at FROM products WHERE id = ?`, id)
	p, err := scanProduct(row)
	if errors.Is(err, sql.ErrNoRows) {
		return Product{}, ErrNotFound
	}
	return p, err
}

func CreateProduct(ctx context.Context, conn *sql.DB, in ProductInput) (Product, error) {
	in.SKU = NormalizeSKU(in.SKU)
	if in.SKU == "" { in.SKU = AutoSKU(in) }
	if err := in.Validate(); err != nil {
		return Product{}, err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	res, err := conn.ExecContext(ctx, `
		INSERT INTO products (sku, cdi_identity, name, category, subcategory, description, price_cents, offer_price_cents, stock, unit, image_key, image_url, published, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		in.SKU, trim(in.CDIIdentity), trim(in.Name), trim(in.Category), trim(in.Subcategory), trim(in.Description),
		in.PriceCents, in.OfferPriceCents, in.Stock, trimDefault(in.Unit, "unidad"), trim(in.ImageKey), trim(in.ImageURL),
		boolToInt(in.Published), now, now,
	)
	if err != nil {
		if isDuplicateSKU(err) {
			return Product{}, ErrDuplicateSKU
		}
		return Product{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Product{}, err
	}
	return GetProduct(ctx, conn, id)
}

func UpdateProduct(ctx context.Context, conn *sql.DB, id int64, in ProductInput) (Product, error) {
	in.SKU = NormalizeSKU(in.SKU)
	if in.SKU == "" { in.SKU = AutoSKU(in) }
	if err := in.Validate(); err != nil {
		return Product{}, err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	res, err := conn.ExecContext(ctx, `
		UPDATE products
		SET sku = ?, cdi_identity = ?, name = ?, category = ?, subcategory = ?, description = ?, price_cents = ?, offer_price_cents = ?, stock = ?, unit = ?, image_key = ?, image_url = ?, published = ?, updated_at = ?
		WHERE id = ?`,
		in.SKU, trim(in.CDIIdentity), trim(in.Name), trim(in.Category), trim(in.Subcategory), trim(in.Description),
		in.PriceCents, in.OfferPriceCents, in.Stock, trimDefault(in.Unit, "unidad"), trim(in.ImageKey), trim(in.ImageURL),
		boolToInt(in.Published), now, id,
	)
	if err != nil {
		if isDuplicateSKU(err) {
			return Product{}, ErrDuplicateSKU
		}
		return Product{}, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return Product{}, err
	}
	if n == 0 {
		return Product{}, ErrNotFound
	}
	return GetProduct(ctx, conn, id)
}

func DeleteProduct(ctx context.Context, conn *sql.DB, id int64) error {
	res, err := conn.ExecContext(ctx, `DELETE FROM products WHERE id = ?`, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func CountProductImageKey(ctx context.Context, conn *sql.DB, key string, excludeID int64) (int, error) {
	key = strings.TrimSpace(key)
	if key == "" { return 0, nil }
	row := conn.QueryRowContext(ctx, `SELECT COUNT(*) FROM products WHERE image_key = ? AND id != ?`, key, excludeID)
	var n int
	if err := row.Scan(&n); err != nil { return 0, err }
	return n, nil
}

type scanner interface { Scan(dest ...any) error }

func scanProduct(s scanner) (Product, error) {
	var p Product
	var offer sql.NullInt64
	var published int
	if err := s.Scan(&p.ID, &p.SKU, &p.CDIIdentity, &p.Name, &p.Category, &p.Subcategory, &p.Description, &p.PriceCents, &offer, &p.Stock, &p.Unit, &p.ImageKey, &p.ImageURL, &published, &p.CreatedAt, &p.UpdatedAt); err != nil {
		return Product{}, err
	}
	if offer.Valid {
		v := offer.Int64
		p.OfferPriceCents = &v
	}
	p.Published = published == 1
	return p, nil
}

func boolToInt(v bool) int {
	if v { return 1 }
	return 0
}

func trim(v string) string { return strings.TrimSpace(v) }
func trimDefault(v, fallback string) string {
	v = strings.TrimSpace(v)
	if v == "" { return fallback }
	return v
}
