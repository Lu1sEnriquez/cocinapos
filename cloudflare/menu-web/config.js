/**
 * CocinaPOS Online Menu configuration.
 *
 * Points to the deployed Cloudflare Worker API and Cloudflare Pages site.
 * On localhost / LAN port 4173, app.js automatically routes API calls to local port 8788.
 */
window.COCINA_MENU_CONFIG = {
  apiBaseUrl: 'https://cocinapos-menu-worker.luis-lavz-2300.workers.dev',
  rootDomain: 'cocinapos-menu.pages.dev',
};
