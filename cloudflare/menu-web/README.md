# CocinaPOS Menu Web (Cloudflare Pages)

Aplicación web estática, rápida y sin compilación (*zero-build*) para mostrar menús digitales de CocinaPOS (`COCINA_WEB_MENU_V1`) con carrito opcional por WhatsApp.

---

## Paso 1: Configurar tu dominio en `config.js`

Abre `config.js` y reemplaza las URLs de ejemplo por el dominio que hayas comprado:

```js
window.COCINA_MENU_CONFIG = {
  apiBaseUrl: 'https://api.tu-dominio.com',
  rootDomain: 'tu-dominio.com',
};
```

---

## Paso 2: Desplegar en Cloudflare Pages

Puedes publicar esta carpeta de cualquiera de estas dos formas:

### Opción A: Arrastrar y soltar (*Direct Upload*)

1. Inicia sesión en [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Asigna un nombre al proyecto (por ejemplo `cocinapos-menu-web`).
3. Arrastra todo el contenido de la carpeta `cloudflare/menu-web` (incluyendo `_redirects`, `index.html`, `styles.css`, `app.js` y `config.js`).
4. Haz clic en **Deploy site**.

### Opción B: Desde Git o mediante Wrangler CLI

Desde esta carpeta (`cloudflare/menu-web`):

```bash
npx wrangler pages deploy . --project-name cocinapos-menu-web
```

Si conectas un repositorio Git en Cloudflare Pages:

- **Build command**: *(vacío — no requiere compilación)*
- **Build output directory**: `cloudflare/menu-web`

---

## Paso 3: Conectar tu dominio personalizado (y subdominios opcionales)

1. En el proyecto de Cloudflare Pages entra a **Custom domains** → **Set up a custom domain**.
2. Agrega tu dominio raíz, por ejemplo `tu-dominio.com`.
   - Gracias al archivo `_redirects` (`/* /index.html 200`), las rutas como `https://tu-dominio.com/tacos-el-guero` funcionarán automáticamente.
3. **(Opcional) Subdominios por comercio (`tacos-el-guero.tu-dominio.com`)**:
   - Agrega un dominio comodín o subdominios específicos apuntando a tu proyecto de Pages en Cloudflare DNS (`CNAME` hacia `<tu-proyecto>.pages.dev` con proxy activado).
   - `app.js` detecta automáticamente el `slug` desde `?slug=...`, desde el subdominio (ignorando `www` y `api`) o desde el primer segmento de la ruta (`/<slug>`).

---

## Vista previa y pruebas locales

- **Demo instantáneo**: abre `index.html` directamente en tu navegador (o visita `/?demo=1`) para probar categorías, variantes, modificadores anidados (`triggersGroupId`) y el flujo completo de WhatsApp.
- **Modo mesa QR**: agrega `?mesa=4` a la URL (por ejemplo `https://tu-dominio.com/tacos-el-guero?mesa=4`) para mostrar la etiqueta `Mesa: 4` y preseleccionar *En mesa* en el pedido.
- **Pruebas contra el Worker local**: abre `index.html?slug=tacos-el-guero&api=http://127.0.0.1:8787` mientras ejecutas `npm run dev` en `cloudflare/menu-worker`.
