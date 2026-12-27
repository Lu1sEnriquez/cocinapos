/**
 * CocinaPOS Online Menu configuration.
 *
 * Single-origin Cloudflare Worker hosts the API, R2 media, demo photos, menu web, and admin.html.
 * On localhost / LAN port 4173, app.js automatically routes API calls to local port 8788.
 */
window.COCINA_MENU_CONFIG = {
  apiBaseUrl: 'https://cocinapos-menu-worker.luis-lavz-2300.workers.dev',
  rootDomain: 'cocinapos-menu-worker.luis-lavz-2300.workers.dev',
};
