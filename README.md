# Sharima Inventario + Almacen

Un solo proyecto Vercel:
- `/` = almacen pública (sin login, solo lectura).
- `/admin/` = inventario privado (login + sesión + CSRF).
- `/api/*` = backend Go serverless.

La almacen **no lee JSON**: consume `/api/catalogo` (datos publicados en Turso).

## Qué incluye
- Productos con `sku`, `cdi_identity` (CDI para repuesto), categoría, subcategoría, precio, cantidad, foto, publicado.
- Almacen táctil: botones grandes, categorías con conteo, subcategorías por toque, búsqueda por nombre/código/CDI.
- Inventario táctil: menú Productos/Categorías/Respaldo, +/- para precio/cantidad, selectores, foto WebP comprimida en navegador antes de subir.
- Respaldo manual y automático diario (cron). Retención configurable (default 7, borra el más viejo).
- Seguridad: SQL parametrizado, validación/sanitización, sesión HttpOnly + CSRF, contraseñas hasheadas (bcrypt), CORS por origen, rate limit básico, headers de seguridad, sin secretos en frontend/Git.

## Estructura
```text
inventario/
├── api/
│   ├── auth/{login,logout,me,setup,status}/index.go
│   ├── backups/index.go
│   ├── catalogo/index.go          # público, solo publicados
│   ├── cron/backup/index.go       # respaldo automático (CRON_SECRET)
│   ├── producto_id/index.go       # protegido
│   ├── productos/index.go         # protegido
│   └── upload/index.go            # protegido
├── internal/
│   ├── app/{services.go,auth.go}
│   ├── config/env.go
│   ├── db/{connect.go,migrate.go,product_repo.go,backup_repo.go,settings_repo.go,auth_repo.go}
│   ├── httpx/{respond.go,request.go,cors.go,ratelimit.go,auth.go}
│   └── storage/{r2_client.go,upload_image.go}
├── public/
│   ├── index.html styles.css app.js        # almacen pública
│   └── admin/index.html admin.js            # inventario privado
├── schema.sql
├── .env.example
├── vercel.json
└── go.mod
```

## Requisitos
- Go 1.22+
- Cuenta Turso
- Bucket Cloudflare R2
- Vercel (Hobby sirve; cron según plan/config)

## Instalación local
1. Copiar variables:
```bash
cp .env.example .env
```
2. Completar `.env` (no subir a Git).
3. Instalar dependencias:
```bash
go mod tidy
```
4. Crear esquema en Turso:
```bash
turso db shell <tu-db> < schema.sql
```
5. Levantar:
```bash
vercel dev
```

## Variables de entorno
Ver `.env.example`.

Obligatorias:
- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`

Recomendadas:
- `APP_URL` (URL real de Vercel)
- `ALLOWED_ORIGINS` (dominios permitidos, separados por coma)
- `BOOTSTRAP_TOKEN` (solo para crear el primer usuario)
- `CRON_SECRET` (protege respaldo automático)
- `MAX_UPLOAD_BYTES` (default 4194304)

## Primer usuario (una sola vez)
Con `BOOTSTRAP_TOKEN` configurado:
```bash
curl -X POST "$APP_URL/api/auth/setup" \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"clave-larga-segura","token":"TU_BOOTSTRAP_TOKEN"}'
```
Después entra en `/admin/`.

## API
Pública:
- `GET /api/catalogo` — productos publicados para almacen.

Privada (sesión + CSRF):
- `GET/POST /api/productos`
- `GET/PUT/DELETE /api/producto_id?id=<id>`
- `POST /api/upload` (multipart campo `image`)
- `GET/POST /api/backups` (POST crea respaldo y/o guarda `keep` 1-30)

Auth:
- `POST /api/auth/setup` (solo primer usuario, requiere `BOOTSTRAP_TOKEN`)
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/auth/status`

Cron:
- `GET/POST /api/cron/backup` con `Authorization: Bearer $CRON_SECRET`

## Respaldo automático
`vercel.json` incluye cron diario:
```json
{ "path": "/api/cron/backup", "schedule": "0 8 * * *" }
```
Ajusta hora/plan en Vercel. Mantiene solo los últimos `backup_keep` (default 7).

## Notas
- La almacen no muestra inventario privado: solo productos con `published=1`.
- CDI es obligatorio cuando la categoría es `Repuestos`.
- Las imágenes se comprimen a WebP en el navegador antes de `/api/upload` (límite Vercel 4.5MB).
- El respaldo guarda snapshot JSON de productos en Turso; las imágenes quedan en R2.
- Código JS anterior respaldado en `../backups/inventario-js/`.
