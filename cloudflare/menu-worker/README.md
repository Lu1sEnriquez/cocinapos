# CocinaPOS Menu Worker (`cocinapos-menu-worker`)

API ligera en **Cloudflare Workers + R2 + KV** para publicar y servir menús digitales de CocinaPOS (`COCINA_WEB_MENU_V1`).

## Requisitos previos

1. Una cuenta gratuita o de pago en [Cloudflare](https://dash.cloudflare.com/) con **R2** habilitado.
2. Node.js 18 o superior instalado en tu equipo.
3. Un dominio propio gestionado en Cloudflare (opcional para pruebas, recomendado para producción, por ejemplo `tumenu.app`).

---

## Paso 1: Instalar dependencias e iniciar sesión en Wrangler

Desde esta carpeta (`cloudflare/menu-worker`):

```bash
npm install
npx wrangler login
```

---

## Paso 2: Crear el bucket de R2

Crea el bucket donde se almacenarán los archivos `menus/<slug>.json`:

```bash
npx wrangler r2 bucket create cocinapos-menus
```

---

## Paso 3: Crear el namespace de KV para licencias y cuotas

```bash
npx wrangler kv namespace create LICENSES_KV
```

Copia el valor de `id` que te devuelva la terminal y reemplaza `REPLACE_WITH_KV_NAMESPACE_ID` dentro de `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "LICENSES_KV"
id = "TU_KV_NAMESPACE_ID_AQUI"
```

---

## Paso 4: Configurar tu dominio público

En `wrangler.toml`, actualiza `PUBLIC_MENU_BASE_URL` con el dominio donde desplegarás `cloudflare/menu-web`:

```toml
[vars]
PUBLIC_MENU_BASE_URL = "https://tu-dominio.com"
```

---

## Paso 5: Configurar el secreto de administración (`ADMIN_SECRET`)

Genera una contraseña larga y aleatoria (por ejemplo de 32+ caracteres) y guárdala como secreto en Cloudflare:

```bash
npx wrangler secret put ADMIN_SECRET
```

---

## Paso 6: Verificar tipos y desplegar el Worker

```bash
npm run typecheck
npx wrangler deploy
```

Al terminar, Wrangler mostrará la URL del Worker (por ejemplo `https://cocinapos-menu-worker.<tu-subdominio>.workers.dev`).

Verifica que responda correctamente:

```bash
curl https://cocinapos-menu-worker.<tu-subdominio>.workers.dev/health
```

Respuesta esperada:

```json
{"ok":true,"service":"cocinapos-menu-worker"}
```

---

## Paso 7: Conectar un dominio personalizado (`api.<tu-dominio>`)

1. Abre el **Cloudflare Dashboard** → **Workers & Pages** → `cocinapos-menu-worker`.
2. Entra en **Settings** → **Domains & Routes** → **Add** → **Custom Domain**.
3. Escribe `api.<tu-dominio>` (por ejemplo `api.tumenu.app`) y confirma.
4. Cloudflare emitirá el certificado SSL y creará el registro DNS automáticamente.
5. Usa `https://api.<tu-dominio>` tanto en CocinaPOS como en `cloudflare/menu-web/config.js`.

---

## Paso 8: Emitir o actualizar una licencia de cliente

Cada negocio necesita una licencia registrada en `LICENSES_KV` vinculada a su `slug`.

### Con `curl` (macOS / Linux / Git Bash)

```bash
curl -X POST "https://api.tumenu.app/api/v1/admin/licenses" \
  -H "Authorization: Bearer TU_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "licenseKey": "CPOS-GUERO-9F4A2C8E",
    "slug": "tacos-el-guero",
    "active": true,
    "maxProducts": 120,
    "maxDailyPublishes": 10,
    "maxBytes": 500000,
    "ownerNote": "Tacos El Güero - Sucursal Centro"
  }'
```

### Con PowerShell (Windows)

```powershell
$headers = @{
  "Authorization" = "Bearer TU_ADMIN_SECRET"
  "Content-Type"  = "application/json"
}

$body = @{
  licenseKey        = "CPOS-GUERO-9F4A2C8E"
  slug              = "tacos-el-guero"
  active            = $true
  maxProducts       = 120
  maxDailyPublishes = 10
  maxBytes          = 500000
  ownerNote         = "Tacos El Güero - Sucursal Centro"
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "https://api.tumenu.app/api/v1/admin/licenses" `
  -Headers $headers `
  -Body $body
```

### Consultar el estado y consumo diario de una licencia

```bash
curl "https://api.tumenu.app/api/v1/admin/licenses/CPOS-GUERO-9F4A2C8E" \
  -H "Authorization: Bearer TU_ADMIN_SECRET"
```

### Suspender una licencia

Envía de nuevo `POST /api/v1/admin/licenses` con la misma `licenseKey`, mismo `slug` y `"active": false`.

---

## Desarrollo local

Para probar el Worker en tu computadora:

```bash
npm run dev
```

Luego puedes probar el frontend (`cloudflare/menu-web`) apuntando al Worker local pasando `?slug=tacos-el-guero&api=http://127.0.0.1:8787` en la URL.

---

## Resumen de endpoints

| Método | Ruta | Autenticación | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Pública | Verificación de estado del servicio |
| `GET` | `/api/v1/menu/:slug` | Pública | Devuelve el menú publicado desde R2 con `ETag` y `Cache-Control` |
| `POST` | `/api/v1/publish` | `Bearer <licenseKey>` o `X-License-Key` | Valida y publica el snapshot `COCINA_WEB_MENU_V1` en R2 |
| `POST` | `/api/v1/admin/licenses` | `Bearer <ADMIN_SECRET>` | Crea o actualiza una licencia en KV |
| `GET` | `/api/v1/admin/licenses/:key` | `Bearer <ADMIN_SECRET>` | Consulta una licencia y su consumo del día |
