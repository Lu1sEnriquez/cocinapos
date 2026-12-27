(function () {
  'use strict';

  var SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,47}$/;

  var CONFIG = Object.assign(
    {
      apiBaseUrl: 'https://api.tumenu.app',
      rootDomain: 'tumenu.app',
    },
    window.COCINA_MENU_CONFIG || {},
  );

  // Built-in demo snapshot conforming to COCINA_WEB_MENU_V1 for instant local or Pages preview.
  var DEMO_SNAPSHOT = {
    protocol: 'COCINA_WEB_MENU_V1',
    slug: 'demo-bistro',
    publishedAt: new Date().toISOString(),
    store: {
      name: 'Bistró La Brasa',
      branchName: 'Sucursal Centro',
      address: 'Av. Reforma 240, Col. Centro',
      phone: '+52 55 1234 5678',
      whatsappPhone: '5215512345678',
      businessHours: 'Lun–Dom 12:00 – 22:30',
      googleReviewsUrl: 'https://maps.google.com/',
      enableWhatsappCart: true,
      allowDeliveryOrders: true,
    },
    categories: [
      { id: 'cat-entradas', name: 'Entradas', color: '#E36414', sortOrder: 1 },
      { id: 'cat-fuertes', name: 'Platos fuertes', color: '#0F4C5C', sortOrder: 2 },
      { id: 'cat-bebidas', name: 'Bebidas', color: '#2A9D8F', sortOrder: 3 },
      { id: 'cat-postres', name: 'Postres', color: '#9A031E', sortOrder: 4 },
    ],
    modifierGroups: [
      {
        id: 'mg-termino',
        name: 'Término de la carne',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-medio', name: 'Término medio', priceDeltaCents: 0 },
          { id: 'opt-tres-cuartos', name: 'Tres cuartos', priceDeltaCents: 0 },
          { id: 'opt-bien-cocido', name: 'Bien cocido', priceDeltaCents: 0 },
        ],
      },
      {
        id: 'mg-guarnicion',
        name: 'Guarnición',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-papas', name: 'Papas a la francesa', priceDeltaCents: 0 },
          { id: 'opt-ensalada', name: 'Ensalada fresca', priceDeltaCents: 0 },
          {
            id: 'opt-papas-salsa',
            name: 'Papas bravas con salsa artesanal',
            priceDeltaCents: 2500,
            triggersGroupId: 'mg-salsa',
          },
        ],
      },
      {
        id: 'mg-salsa',
        name: 'Elige tu salsa artesanal',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-chipotle', name: 'Alioli de chipotle (suave)', priceDeltaCents: 0 },
          { id: 'opt-habanero', name: 'Salsa de habanero asado (picante)', priceDeltaCents: 0 },
          { id: 'opt-ajo', name: 'Ajo rostizado y hierbas', priceDeltaCents: 0 },
        ],
      },
      {
        id: 'mg-extras',
        name: 'Extras',
        minSelect: 0,
        maxSelect: 3,
        isRequired: false,
        options: [
          { id: 'opt-tocino', name: 'Tocino crujiente', priceDeltaCents: 3000 },
          { id: 'opt-queso', name: 'Queso cheddar extra', priceDeltaCents: 2200 },
          { id: 'opt-aguacate', name: 'Aguacate fresco', priceDeltaCents: 2500 },
        ],
      },
      {
        id: 'mg-hielo',
        name: 'Preparación',
        minSelect: 0,
        maxSelect: 2,
        isRequired: false,
        options: [
          { id: 'opt-sin-hielo', name: 'Sin hielo', priceDeltaCents: 0 },
          { id: 'opt-mineral', name: 'Con agua mineral', priceDeltaCents: 1000 },
        ],
      },
    ],
    products: [
      {
        id: 'prod-guacamole',
        categoryId: 'cat-entradas',
        name: 'Guacamole de la Casa',
        description: 'Preparado al momento con aguacate Hass, tomate, cilantro y totopos horneados.',
        productType: 'FOOD',
        tileColor: '#2A9D8F',
        variants: [
          { id: 'v-guac-ind', name: 'Individual', priceCents: 9500, isDefault: true },
          { id: 'v-guac-comp', name: 'Para compartir', priceCents: 15500, isDefault: false },
        ],
        modifierGroupIds: [],
        isAvailable: true,
      },
      {
        id: 'prod-provoleta',
        categoryId: 'cat-entradas',
        name: 'Provoleta a la Parrilla',
        description: 'Queso provolone fundido con orégano fresco, tomate confitado y pan artesanal.',
        productType: 'FOOD',
        tileColor: '#E36414',
        variants: [{ id: 'v-prov-std', name: 'Estándar', priceCents: 13500, isDefault: true }],
        modifierGroupIds: [],
        isAvailable: true,
      },
      {
        id: 'prod-burger',
        categoryId: 'cat-fuertes',
        name: 'Hamburguesa La Brasa',
        description: 'Carne de res 100% a la parrilla en pan brioche con cebolla caramelizada y queso fundido.',
        productType: 'FOOD',
        tileColor: '#0F4C5C',
        variants: [
          { id: 'v-burg-senc', name: 'Sencilla (180 g)', priceCents: 16500, isDefault: true },
          { id: 'v-burg-doble', name: 'Doble (320 g)', priceCents: 22500, isDefault: false },
        ],
        modifierGroupIds: ['mg-termino', 'mg-guarnicion', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-tacos-arrachera',
        categoryId: 'cat-fuertes',
        name: 'Tacos de Arrachera (Orden de 3)',
        description: 'Tortillas recién hechas con arrachera marinada, cebolla asada y salsa de la casa.',
        productType: 'FOOD',
        tileColor: '#3B6E8C',
        variants: [{ id: 'v-tacos-3', name: 'Orden de 3', priceCents: 17500, isDefault: true }],
        modifierGroupIds: ['mg-termino', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-limonada',
        categoryId: 'cat-bebidas',
        name: 'Limonada con Hierbabuena',
        description: 'Limón recién exprimido con hojas frescas de hierbabuena y toque ligero de jarabe natural.',
        productType: 'DRINK',
        tileColor: '#1E7A72',
        variants: [
          { id: 'v-lim-vaso', name: 'Vaso (450 ml)', priceCents: 5500, isDefault: true },
          { id: 'v-lim-jarra', name: 'Jarra (1.5 L)', priceCents: 14500, isDefault: false },
        ],
        modifierGroupIds: ['mg-hielo'],
        isAvailable: true,
      },
      {
        id: 'prod-flan',
        categoryId: 'cat-postres',
        name: 'Flan de Vainilla y Caramelo',
        description: 'Receta tradicional horneada a baño María con vaina de vainilla natural.',
        productType: 'DESSERT',
        tileColor: '#9A031E',
        variants: [{ id: 'v-flan-std', name: 'Porción', priceCents: 8500, isDefault: true }],
        modifierGroupIds: [],
        isAvailable: true,
      },
      {
        id: 'prod-coulant',
        categoryId: 'cat-postres',
        name: 'Volcán de Chocolate Semiamargo',
        description: 'Bizcocho tibio con centro líquido acompañado de helado de vainilla.',
        productType: 'DESSERT',
        tileColor: '#5F0F40',
        variants: [{ id: 'v-coul-std', name: 'Porción', priceCents: 11000, isDefault: true }],
        modifierGroupIds: [],
        isAvailable: false,
      },
    ],
    diningOptions: [
      { id: 'do-takeout', name: 'Para llevar', code: 'TAKEOUT' },
      { id: 'do-delivery', name: 'A domicilio', code: 'DELIVERY' },
      { id: 'do-dinein', name: 'En mesa', code: 'DINE_IN' },
    ],
  };

  var state = {
    mode: 'remote',
    slug: '',
    apiBaseUrl: CONFIG.apiBaseUrl,
    mesa: '',
    snapshot: null,
    modifierGroupMap: new Map(),
    selectedCategoryId: 'ALL',
    searchQuery: '',
    cart: [],
    activeProduct: null,
    modalDraft: null,
    checkoutForm: {
      orderType: 'takeout',
      customerName: '',
      address: '',
      tableNumber: '',
      notes: '',
      error: '',
    },
    toastTimer: null,
  };

  // Cached DOM references
  var els = {
    topbarTitle: document.getElementById('topbar-title'),
    themeToggle: document.getElementById('theme-toggle'),
    demoBanner: document.getElementById('demo-banner'),
    loadingState: document.getElementById('loading-state'),
    errorState: document.getElementById('error-state'),
    errorTitle: document.getElementById('error-title'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    openDemoBtn: document.getElementById('open-demo-btn'),
    appContent: document.getElementById('app-content'),
    storeLogoWrap: document.getElementById('store-logo-wrap'),
    storeName: document.getElementById('store-name'),
    mesaPill: document.getElementById('mesa-pill'),
    storeBranch: document.getElementById('store-branch'),
    storeMeta: document.getElementById('store-meta'),
    tableReadonlyHint: document.getElementById('table-readonly-hint'),
    heroActions: document.getElementById('hero-actions'),
    whatsappCta: document.getElementById('whatsapp-cta'),
    reviewsCta: document.getElementById('reviews-cta'),
    searchInput: document.getElementById('search-input'),
    searchClear: document.getElementById('search-clear'),
    categoryBar: document.getElementById('category-bar'),
    menuCatalog: document.getElementById('menu-catalog'),
    publishedAt: document.getElementById('published-at'),
    cartBar: document.getElementById('cart-bar'),
    cartBarBtn: document.getElementById('cart-bar-btn'),
    cartBarCount: document.getElementById('cart-bar-count'),
    cartBarTotal: document.getElementById('cart-bar-total'),
    productModal: document.getElementById('product-modal'),
    productModalTitle: document.getElementById('product-modal-title'),
    productModalBody: document.getElementById('product-modal-body'),
    productModalFooter: document.getElementById('product-modal-footer'),
    cartModal: document.getElementById('cart-modal'),
    cartModalBody: document.getElementById('cart-modal-body'),
    cartModalFooter: document.getElementById('cart-modal-footer'),
    toast: document.getElementById('toast'),
  };

  // =========================================================================
  // Utilities
  // =========================================================================

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeHttpUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    var trimmed = rawUrl.trim();
    if (!trimmed) return '';
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (_err) {
      return '';
    }
    return '';
  }

  function sanitizeColor(color, fallback) {
    if (typeof color === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.trim())) {
      return color.trim();
    }
    return fallback || '#0F4C5C';
  }

  function formatCents(cents) {
    var safeCents = Number.isFinite(cents) ? cents : 0;
    var amount = safeCents / 100;
    return (
      '$' +
      amount.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }

  function formatDeltaCents(deltaCents) {
    if (!deltaCents) return '';
    var prefix = deltaCents > 0 ? '+' : '-';
    return prefix + formatCents(Math.abs(deltaCents));
  }

  function getInitials(name) {
    var words = String(name || 'M')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return 'M';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function showToast(message) {
    if (state.toastTimer) clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    state.toastTimer = setTimeout(function () {
      els.toast.classList.add('hidden');
    }, 2400);
  }

  function resolveUrlParams() {
    var params = new URLSearchParams(window.location.search);

    var apiOverride = sanitizeHttpUrl(params.get('api') || '');
    var hostname = window.location.hostname.toLowerCase();
    var isLocalHost =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      /^192\.168\.\d+\.\d+$/.test(hostname) ||
      /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(hostname);
    var localDefaultApi =
      isLocalHost && window.location.port === '4173'
        ? 'http://' + hostname + ':8788'
        : '';
    state.apiBaseUrl = (
      apiOverride ||
      localDefaultApi ||
      CONFIG.apiBaseUrl ||
      'https://api.tumenu.app'
    ).replace(/\/+$/, '');

    var rawMesa = (params.get('mesa') || '').trim();
    if (rawMesa) {
      state.mesa = rawMesa.slice(0, 24);
      state.checkoutForm.orderType = 'table';
      state.checkoutForm.tableNumber = state.mesa;
    }

    if (params.get('demo') === '1') {
      return { mode: 'demo', slug: 'demo-bistro' };
    }

    var querySlug = (params.get('slug') || '').trim().toLowerCase();
    if (querySlug && SLUG_REGEX.test(querySlug)) {
      return { mode: 'remote', slug: querySlug };
    }

    // Direct local file preview defaults cleanly to demo mode.
    if (window.location.protocol === 'file:') {
      return { mode: 'demo', slug: 'demo-bistro' };
    }

    // Subdomain detection (<slug>.<rootDomain>, ignoring www and api).
    var rootDomain = String(CONFIG.rootDomain || '')
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    var hostname = window.location.hostname.toLowerCase();
    if (rootDomain && hostname.endsWith('.' + rootDomain)) {
      var subdomain = hostname.slice(0, hostname.length - rootDomain.length - 1);
      if (
        subdomain &&
        subdomain !== 'www' &&
        subdomain !== 'api' &&
        SLUG_REGEX.test(subdomain)
      ) {
        return { mode: 'remote', slug: subdomain };
      }
    }

    // First URL path segment (/<slug>).
    var segments = window.location.pathname.split('/').filter(Boolean);
    if (segments.length > 0) {
      var firstSegment = segments[0].toLowerCase();
      if (firstSegment === 'demo') {
        return { mode: 'demo', slug: 'demo-bistro' };
      }
      if (firstSegment !== 'index.html' && SLUG_REGEX.test(firstSegment)) {
        return { mode: 'remote', slug: firstSegment };
      }
    }

    return { mode: 'demo', slug: 'demo-bistro' };
  }

  // =========================================================================
  // Cart Persistence
  // =========================================================================

  function getCartStorageKey() {
    return 'cocina_cart_' + (state.slug || 'default');
  }

  function loadCartFromStorage() {
    try {
      var raw = sessionStorage.getItem(getCartStorageKey());
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      return [];
    }
  }

  function saveCartToStorage() {
    try {
      sessionStorage.setItem(getCartStorageKey(), JSON.stringify(state.cart));
    } catch (_err) {
      // Ignore storage quota or private mode failures.
    }
  }

  function isCartEnabled() {
    var store = state.snapshot && state.snapshot.store;
    if (!store || !store.enableWhatsappCart) return false;
    // Table QR scans (?mesa=X) default to read-only menu unless store explicitly enables table WhatsApp orders
    if (state.mesa && store.allowTableWhatsappOrders !== true) {
      return false;
    }
    return true;
  }

  // =========================================================================
  // Snapshot Loading & Normalization
  // =========================================================================

  function getProductVariants(product) {
    if (Array.isArray(product.variants) && product.variants.length > 0) {
      return product.variants;
    }
    return [{ id: 'default', name: 'Estándar', priceCents: 0, isDefault: true }];
  }

  function getDefaultVariant(product) {
    var variants = getProductVariants(product);
    for (var i = 0; i < variants.length; i += 1) {
      if (variants[i].isDefault) return variants[i];
    }
    return variants[0];
  }

  function getProductPriceSummary(product) {
    var variants = getProductVariants(product);
    var minPrice = variants[0].priceCents;
    var hasDifferentPrices = false;
    for (var i = 1; i < variants.length; i += 1) {
      if (variants[i].priceCents !== variants[0].priceCents) {
        hasDifferentPrices = true;
      }
      if (variants[i].priceCents < minPrice) {
        minPrice = variants[i].priceCents;
      }
    }
    return {
      priceCents: hasDifferentPrices ? minPrice : getDefaultVariant(product).priceCents,
      fromPrefix: hasDifferentPrices,
    };
  }

  function applySnapshot(snapshot, isDemo) {
    state.snapshot = snapshot;
    state.mode = isDemo ? 'demo' : 'remote';
    state.modifierGroupMap = new Map();
    (snapshot.modifierGroups || []).forEach(function (group) {
      state.modifierGroupMap.set(group.id, group);
    });
    state.selectedCategoryId = 'ALL';
    state.searchQuery = '';
    els.searchInput.value = '';
    els.searchClear.classList.add('hidden');
    state.cart = isCartEnabled() ? loadCartFromStorage() : [];

    // Ensure checkout order type is valid for this store.
    if (state.mesa) {
      state.checkoutForm.orderType = 'table';
      state.checkoutForm.tableNumber = state.mesa;
    } else if (
      state.checkoutForm.orderType === 'delivery' &&
      !snapshot.store.allowDeliveryOrders
    ) {
      state.checkoutForm.orderType = 'takeout';
    } else if (state.checkoutForm.orderType === 'table') {
      state.checkoutForm.orderType = 'takeout';
    }

    els.loadingState.classList.add('hidden');
    els.errorState.classList.add('hidden');
    els.appContent.classList.remove('hidden');
    els.demoBanner.classList.toggle('hidden', !isDemo);

    renderHero();
    renderCategoryBar();
    renderCatalog();
    renderCartBar();
  }

  function showError(title, message) {
    els.loadingState.classList.add('hidden');
    els.appContent.classList.add('hidden');
    els.demoBanner.classList.add('hidden');
    els.cartBar.classList.add('hidden');
    els.errorTitle.textContent = title;
    els.errorMessage.textContent = message;
    els.errorState.classList.remove('hidden');
  }

  async function loadMenu() {
    els.errorState.classList.add('hidden');
    els.appContent.classList.add('hidden');
    els.loadingState.classList.remove('hidden');

    if (state.mode === 'demo') {
      applySnapshot(DEMO_SNAPSHOT, true);
      return;
    }

    var endpoint = state.apiBaseUrl + '/api/v1/menu/' + encodeURIComponent(state.slug);
    try {
      var response = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
      });

      if (response.status === 404) {
        showError(
          'Menú no encontrado',
          'Este comercio aún no ha publicado su menú digital o el enlace cambió.',
        );
        return;
      }

      if (!response.ok) {
        var errText = 'No fue posible obtener el menú en este momento. Intenta de nuevo.';
        try {
          var errPayload = await response.json();
          if (errPayload && typeof errPayload.error === 'string') {
            errText = errPayload.error;
          }
        } catch (_parseErr) {
          // Use generic message.
        }
        showError('Error al cargar el menú', errText);
        return;
      }

      var data = await response.json();
      if (!data || data.protocol !== 'COCINA_WEB_MENU_V1' || !data.store) {
        showError(
          'Formato de menú no compatible',
          'El menú recibido no coincide con la versión esperada.',
        );
        return;
      }

      applySnapshot(data, false);
    } catch (_networkErr) {
      showError(
        'Sin conexión con el servidor',
        'Revisa tu conexión a internet o intenta recargar en unos segundos.',
      );
    }
  }

  // =========================================================================
  // Rendering: Hero, Categories, Catalog
  // =========================================================================

  function renderHero() {
    var store = state.snapshot.store;
    var titleText = store.branchName ? store.name + ' · ' + store.branchName : store.name;
    document.title = titleText + ' — Menú digital';
    els.topbarTitle.textContent = store.name;
    els.storeName.textContent = store.name;

    if (store.branchName) {
      els.storeBranch.textContent = store.branchName;
      els.storeBranch.classList.remove('hidden');
    } else {
      els.storeBranch.classList.add('hidden');
    }

    if (state.mesa) {
      els.mesaPill.textContent = 'Mesa: ' + state.mesa;
      els.mesaPill.classList.remove('hidden');
    } else {
      els.mesaPill.classList.add('hidden');
    }

    var safeLogo = sanitizeHttpUrl(store.logoUrl);
    els.storeLogoWrap.innerHTML = '';
    if (safeLogo) {
      var img = document.createElement('img');
      img.src = safeLogo;
      img.alt = store.name;
      img.onerror = function () {
        els.storeLogoWrap.textContent = getInitials(store.name);
      };
      els.storeLogoWrap.appendChild(img);
    } else {
      els.storeLogoWrap.textContent = getInitials(store.name);
    }

    var metaItems = [];
    if (store.businessHours) {
      metaItems.push(
        '<span class="store-meta-item"><strong>Horario:</strong> ' +
          escapeHtml(store.businessHours) +
          '</span>',
      );
    }
    if (store.address) {
      metaItems.push(
        '<span class="store-meta-item">' + escapeHtml(store.address) + '</span>',
      );
    }
    if (store.phone) {
      var telHref = 'tel:' + store.phone.replace(/[^+\d]/g, '');
      metaItems.push(
        '<span class="store-meta-item"><a href="' +
          escapeHtml(telHref) +
          '">' +
          escapeHtml(store.phone) +
          '</a></span>',
      );
    }
    els.storeMeta.innerHTML = metaItems.join('');

    var safeReviewsUrl = sanitizeHttpUrl(store.googleReviewsUrl);
    var waDigits = String(store.whatsappPhone || '').replace(/\D/g, '');
    var isReadonlyTable = Boolean(state.mesa && !isCartEnabled());

    if (els.tableReadonlyHint) {
      if (isReadonlyTable) {
        els.tableReadonlyHint.classList.remove('hidden');
      } else {
        els.tableReadonlyHint.classList.add('hidden');
      }
    }

    var hasAnyHeroAction = false;
    if (els.whatsappCta) {
      if (waDigits && !isReadonlyTable) {
        var waMsg = encodeURIComponent(
          'Hola ' + (store.name || '') + ', vi su menú digital y me gustaría hacer un pedido.'
        );
        els.whatsappCta.href = 'https://wa.me/' + waDigits + '?text=' + waMsg;
        els.whatsappCta.classList.remove('hidden');
        hasAnyHeroAction = true;
      } else {
        els.whatsappCta.classList.add('hidden');
      }
    }

    if (safeReviewsUrl) {
      els.reviewsCta.href = safeReviewsUrl;
      els.reviewsCta.classList.remove('hidden');
      hasAnyHeroAction = true;
    } else {
      els.reviewsCta.classList.add('hidden');
    }

    if (hasAnyHeroAction) {
      els.heroActions.classList.remove('hidden');
    } else {
      els.heroActions.classList.add('hidden');
    }

    if (state.snapshot.publishedAt) {
      var date = new Date(state.snapshot.publishedAt);
      if (!Number.isNaN(date.getTime())) {
        els.publishedAt.textContent =
          'Actualizado: ' +
          date.toLocaleDateString('es-MX', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });
      } else {
        els.publishedAt.textContent = '';
      }
    }
  }

  function getSortedCategories() {
    return (state.snapshot.categories || []).slice().sort(function (a, b) {
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    });
  }

  function renderCategoryBar() {
    var categories = getSortedCategories();
    var products = state.snapshot.products || [];
    var usedCategoryIds = new Set(
      products.map(function (p) {
        return p.categoryId;
      }),
    );

    var buttons = [
      '<button type="button" class="category-pill' +
        (state.selectedCategoryId === 'ALL' ? ' active' : '') +
        '" data-category-id="ALL">Todos</button>',
    ];

    categories.forEach(function (cat) {
      if (!usedCategoryIds.has(cat.id)) return;
      var active = state.selectedCategoryId === cat.id ? ' active' : '';
      var dotColor = sanitizeColor(cat.color, '#0F4C5C');
      buttons.push(
        '<button type="button" class="category-pill' +
          active +
          '" data-category-id="' +
          escapeHtml(cat.id) +
          '"><span class="category-dot" style="background:' +
          escapeHtml(dotColor) +
          '"></span>' +
          escapeHtml(cat.name) +
          '</button>',
      );
    });

    els.categoryBar.innerHTML = buttons.join('');
  }

  function getCartQuantityForProduct(productId) {
    var total = 0;
    for (var i = 0; i < state.cart.length; i += 1) {
      if (state.cart[i].productId === productId) {
        total += state.cart[i].quantity;
      }
    }
    return total;
  }

  function renderProductCardHtml(product, categoryColor) {
    var priceInfo = getProductPriceSummary(product);
    var safeImage = sanitizeHttpUrl(product.imageUrl);
    var tileColor = sanitizeColor(product.tileColor || categoryColor, '#0F4C5C');
    var available = product.isAvailable !== false;
    var cartEnabled = isCartEnabled();
    var qtyInCart = cartEnabled ? getCartQuantityForProduct(product.id) : 0;

    var mediaHtml = safeImage
      ? '<img src="' +
        escapeHtml(safeImage) +
        '" alt="' +
        escapeHtml(product.name) +
        '" loading="lazy" />'
      : '<div class="product-media-tile" style="background:' +
        escapeHtml(tileColor) +
        '">' +
        escapeHtml(getInitials(product.name)) +
        '</div>';

    var badgesHtml = '';
    if (!available) {
      badgesHtml += '<span class="product-badge">Agotado</span>';
    }
    if (qtyInCart > 0) {
      badgesHtml +=
        '<span class="product-badge product-badge-qty">' + qtyInCart + ' en pedido</span>';
    }

    var actionHtml = '';
    if (!available) {
      actionHtml = '<span class="product-unavailable-tag">No disponible</span>';
    } else if (cartEnabled) {
      var needsOptions =
        getProductVariants(product).length > 1 ||
        (Array.isArray(product.modifierGroupIds) && product.modifierGroupIds.length > 0);
      actionHtml =
        '<span class="product-cta">' + (needsOptions ? 'Personalizar' : '+ Agregar') + '</span>';
    }

    return (
      '<button type="button" class="product-card' +
      (available ? '' : ' unavailable') +
      '" data-product-id="' +
      escapeHtml(product.id) +
      '"' +
      (available ? '' : ' aria-disabled="true"') +
      '>' +
      '<div class="product-media">' +
      mediaHtml +
      badgesHtml +
      '</div>' +
      '<div class="product-body">' +
      '<h3 class="product-name">' +
      escapeHtml(product.name) +
      '</h3>' +
      (product.description
        ? '<p class="product-desc">' + escapeHtml(product.description) + '</p>'
        : '') +
      '<div class="product-footer">' +
      '<span class="product-price">' +
      (priceInfo.fromPrefix ? '<span class="product-price-prefix">Desde</span>' : '') +
      escapeHtml(formatCents(priceInfo.priceCents)) +
      '</span>' +
      actionHtml +
      '</div>' +
      '</div>' +
      '</button>'
    );
  }

  function renderCatalog() {
    var categories = getSortedCategories();
    var products = state.snapshot.products || [];
    var query = state.searchQuery.trim().toLowerCase();

    var filtered = products.filter(function (product) {
      if (state.selectedCategoryId !== 'ALL' && product.categoryId !== state.selectedCategoryId) {
        return false;
      }
      if (!query) return true;
      var haystack = (product.name + ' ' + (product.description || '')).toLowerCase();
      return haystack.indexOf(query) !== -1;
    });

    if (filtered.length === 0) {
      els.menuCatalog.innerHTML =
        '<div class="empty-state">' +
        '<h3>Sin resultados</h3>' +
        '<p>No encontramos productos que coincidan con tu búsqueda.</p>' +
        '</div>';
      return;
    }

    var sectionsHtml = [];
    var categoryMap = new Map();
    categories.forEach(function (cat) {
      categoryMap.set(cat.id, cat);
    });

    // Preserve category order and collect any uncategorized items safely.
    var grouped = new Map();
    categories.forEach(function (cat) {
      grouped.set(cat.id, []);
    });
    var uncategorized = [];

    filtered.forEach(function (product) {
      if (grouped.has(product.categoryId)) {
        grouped.get(product.categoryId).push(product);
      } else {
        uncategorized.push(product);
      }
    });

    grouped.forEach(function (items, catId) {
      if (items.length === 0) return;
      var cat = categoryMap.get(catId);
      var barColor = sanitizeColor(cat.color, '#0F4C5C');
      sectionsHtml.push(
        '<section class="category-section">' +
          '<h2 class="category-heading">' +
          '<span class="category-heading-bar" style="background:' +
          escapeHtml(barColor) +
          '"></span>' +
          '<span>' +
          escapeHtml(cat.name) +
          '</span>' +
          '<span class="category-count">(' +
          items.length +
          ')</span>' +
          '</h2>' +
          '<div class="product-grid">' +
          items
            .map(function (item) {
              return renderProductCardHtml(item, barColor);
            })
            .join('') +
          '</div>' +
          '</section>',
      );
    });

    if (uncategorized.length > 0) {
      sectionsHtml.push(
        '<section class="category-section">' +
          '<h2 class="category-heading">' +
          '<span class="category-heading-bar"></span>' +
          '<span>Otros productos</span>' +
          '<span class="category-count">(' +
          uncategorized.length +
          ')</span>' +
          '</h2>' +
          '<div class="product-grid">' +
          uncategorized
            .map(function (item) {
              return renderProductCardHtml(item, '#0F4C5C');
            })
            .join('') +
          '</div>' +
          '</section>',
      );
    }

    els.menuCatalog.innerHTML = sectionsHtml.join('');
  }

  // =========================================================================
  // Product Detail & Modifier Modal (with recursive triggersGroupId support)
  // =========================================================================

  function openProductModal(productId) {
    var product = (state.snapshot.products || []).find(function (p) {
      return p.id === productId;
    });
    if (!product || product.isAvailable === false) return;

    var defaultVariant = getDefaultVariant(product);
    state.activeProduct = product;
    state.modalDraft = {
      variantId: defaultVariant.id,
      // Map of groupId -> array of selected optionIds
      selections: {},
      quantity: 1,
      note: '',
      error: '',
    };

    renderProductModal();
    els.productModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeModals() {
    els.productModal.classList.add('hidden');
    els.cartModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    state.activeProduct = null;
    state.modalDraft = null;
  }

  /**
   * Walks root modifier groups and recursively collects triggered sub-groups
   * based on currently selected options, guarding against cycles.
   */
  function getActiveModifierTree(product, selections) {
    var result = [];
    var visited = new Set();

    function visitGroup(groupId, depth) {
      if (!groupId || visited.has(groupId)) return;
      var group = state.modifierGroupMap.get(groupId);
      if (!group || !Array.isArray(group.options) || group.options.length === 0) return;

      visited.add(groupId);
      var selectedIds = Array.isArray(selections[groupId]) ? selections[groupId] : [];
      result.push({ group: group, depth: depth, selectedIds: selectedIds });

      group.options.forEach(function (opt) {
        if (opt.triggersGroupId && selectedIds.indexOf(opt.id) !== -1) {
          visitGroup(opt.triggersGroupId, depth + 1);
        }
      });
    }

    (product.modifierGroupIds || []).forEach(function (groupId) {
      visitGroup(groupId, 0);
    });

    return result;
  }

  function getGroupSelectionHint(group) {
    var min = Math.max(0, Number(group.minSelect) || 0);
    var max = Number(group.maxSelect) || 0;
    if (group.isRequired && min === 0) min = 1;

    if (max === 1) {
      return min >= 1 ? 'Elige 1 opción' : 'Elige hasta 1 opción';
    }
    if (max > 1 && min > 0 && min === max) {
      return 'Elige exactamente ' + max + ' opciones';
    }
    if (max > 1 && min > 0) {
      return 'Elige entre ' + min + ' y ' + max + ' opciones';
    }
    if (max > 1) {
      return 'Elige hasta ' + max + ' opciones';
    }
    if (min > 0) {
      return 'Elige al menos ' + min + ' opción' + (min > 1 ? 'es' : '');
    }
    return 'Opcional';
  }

  function computeDraftUnitPrice() {
    var product = state.activeProduct;
    var draft = state.modalDraft;
    var variants = getProductVariants(product);
    var variant =
      variants.find(function (v) {
        return v.id === draft.variantId;
      }) || variants[0];

    var unitCents = variant.priceCents || 0;
    var activeTree = getActiveModifierTree(product, draft.selections);
    activeTree.forEach(function (entry) {
      entry.group.options.forEach(function (opt) {
        if (entry.selectedIds.indexOf(opt.id) !== -1) {
          unitCents += opt.priceDeltaCents || 0;
        }
      });
    });

    return unitCents;
  }

  function validateDraftSelections() {
    var activeTree = getActiveModifierTree(state.activeProduct, state.modalDraft.selections);
    for (var i = 0; i < activeTree.length; i += 1) {
      var group = activeTree[i].group;
      var count = activeTree[i].selectedIds.length;
      var min = Math.max(0, Number(group.minSelect) || 0);
      if (group.isRequired && min === 0) min = 1;
      var max = Number(group.maxSelect) || 0;

      if (count < min) {
        return (
          'Selecciona al menos ' +
          min +
          ' opción' +
          (min > 1 ? 'es' : '') +
          ' en "' +
          group.name +
          '".'
        );
      }
      if (max > 0 && count > max) {
        return 'Puedes elegir máximo ' + max + ' en "' + group.name + '".';
      }
    }
    return '';
  }

  function renderProductModal() {
    var product = state.activeProduct;
    var draft = state.modalDraft;
    if (!product || !draft) return;

    var cartEnabled = isCartEnabled();
    els.productModalTitle.textContent = product.name;

    var bodyParts = [];
    var safeImg = sanitizeHttpUrl(product.imageUrl);
    if (safeImg) {
      bodyParts.push(
        '<img class="modal-hero-img" src="' +
          escapeHtml(safeImg) +
          '" alt="' +
          escapeHtml(product.name) +
          '" />',
      );
    }
    if (product.description) {
      bodyParts.push('<p class="modal-desc">' + escapeHtml(product.description) + '</p>');
    }

    var variants = getProductVariants(product);
    if (variants.length > 1) {
      bodyParts.push(
        '<div class="option-group">' +
          '<div class="option-group-header">' +
          '<h3 class="option-group-title">Tamaño o presentación</h3>' +
          '<span class="badge-required">Obligatorio</span>' +
          '</div>' +
          '<div class="option-list">' +
          variants
            .map(function (v) {
              var checked = v.id === draft.variantId;
              return (
                '<label class="option-row' +
                (checked ? ' selected' : '') +
                '">' +
                '<span class="option-row-left">' +
                '<input type="radio" name="variant-select" value="' +
                escapeHtml(v.id) +
                '"' +
                (checked ? ' checked' : '') +
                ' />' +
                '<span class="option-row-name">' +
                escapeHtml(v.name) +
                '</span>' +
                '</span>' +
                '<span class="option-row-price">' +
                escapeHtml(formatCents(v.priceCents)) +
                '</span>' +
                '</label>'
              );
            })
            .join('') +
          '</div>' +
          '</div>',
      );
    }

    var activeTree = getActiveModifierTree(product, draft.selections);
    activeTree.forEach(function (entry) {
      var group = entry.group;
      var isSingle = Number(group.maxSelect) === 1;
      var isReq = group.isRequired || (Number(group.minSelect) || 0) > 0;
      var nestedClass = entry.depth > 0 ? ' option-group-nested' : '';

      bodyParts.push(
        '<div class="option-group' +
          nestedClass +
          '">' +
          '<div class="option-group-header">' +
          '<h3 class="option-group-title">' +
          escapeHtml(group.name) +
          '</h3>' +
          '<span class="' +
          (isReq ? 'badge-required' : 'badge-optional') +
          '">' +
          (isReq ? 'Obligatorio' : 'Opcional') +
          '</span>' +
          '</div>' +
          '<div class="option-group-hint">' +
          escapeHtml(getGroupSelectionHint(group)) +
          '</div>' +
          '<div class="option-list">' +
          group.options
            .map(function (opt) {
              var selected = entry.selectedIds.indexOf(opt.id) !== -1;
              var deltaText = formatDeltaCents(opt.priceDeltaCents);
              return (
                '<label class="option-row' +
                (selected ? ' selected' : '') +
                '">' +
                '<span class="option-row-left">' +
                '<input type="' +
                (isSingle ? 'radio' : 'checkbox') +
                '" name="mod-' +
                escapeHtml(group.id) +
                '" data-group-id="' +
                escapeHtml(group.id) +
                '" data-option-id="' +
                escapeHtml(opt.id) +
                '"' +
                (selected ? ' checked' : '') +
                ' />' +
                '<span class="option-row-name">' +
                escapeHtml(opt.name) +
                '</span>' +
                '</span>' +
                (deltaText
                  ? '<span class="option-row-price">' + escapeHtml(deltaText) + '</span>'
                  : '') +
                '</label>'
              );
            })
            .join('') +
          '</div>' +
          '</div>',
      );
    });

    if (cartEnabled) {
      bodyParts.push(
        '<div class="field">' +
          '<label for="item-note-input">Instrucciones especiales (opcional)</label>' +
          '<textarea id="item-note-input" maxlength="200" placeholder="Ej. Sin cebolla, aderezo aparte...">' +
          escapeHtml(draft.note) +
          '</textarea>' +
          '</div>',
      );
    }

    if (draft.error) {
      bodyParts.push('<div class="form-error">' + escapeHtml(draft.error) + '</div>');
    }

    els.productModalBody.innerHTML = bodyParts.join('');

    var unitCents = computeDraftUnitPrice();
    var lineTotalCents = unitCents * draft.quantity;

    if (cartEnabled) {
      els.productModalFooter.innerHTML =
        '<div class="qty-stepper" aria-label="Cantidad">' +
        '<button type="button" class="qty-btn" id="draft-qty-dec" aria-label="Restar uno">&minus;</button>' +
        '<span class="qty-val" id="draft-qty-val">' +
        draft.quantity +
        '</span>' +
        '<button type="button" class="qty-btn" id="draft-qty-inc" aria-label="Sumar uno">+</button>' +
        '</div>' +
        '<button type="button" class="btn btn-primary" id="add-to-cart-btn" style="flex:1">' +
        'Agregar · ' +
        escapeHtml(formatCents(lineTotalCents)) +
        '</button>';
    } else {
      els.productModalFooter.innerHTML =
        '<span class="product-price" style="font-size:1.1rem">' +
        escapeHtml(formatCents(unitCents)) +
        '</span>' +
        '<button type="button" class="btn btn-secondary" data-close-modal="product" style="margin-left:auto">' +
        'Cerrar' +
        '</button>';
    }
  }

  function handleAddDraftToCart() {
    if (!state.activeProduct || !state.modalDraft) return;

    var validationError = validateDraftSelections();
    if (validationError) {
      state.modalDraft.error = validationError;
      renderProductModal();
      return;
    }

    var product = state.activeProduct;
    var draft = state.modalDraft;
    var variants = getProductVariants(product);
    var variant =
      variants.find(function (v) {
        return v.id === draft.variantId;
      }) || variants[0];

    // Collect only currently active modifiers (drops orphaned triggered groups cleanly).
    var activeTree = getActiveModifierTree(product, draft.selections);
    var selectedModifiers = [];
    activeTree.forEach(function (entry) {
      entry.group.options.forEach(function (opt) {
        if (entry.selectedIds.indexOf(opt.id) !== -1) {
          selectedModifiers.push({
            groupId: entry.group.id,
            groupName: entry.group.name,
            optionId: opt.id,
            optionName: opt.name,
            priceDeltaCents: opt.priceDeltaCents || 0,
          });
        }
      });
    });

    var note = (draft.note || '').trim();
    var unitPriceCents = computeDraftUnitPrice();
    var signature = JSON.stringify({
      p: product.id,
      v: variant.id,
      m: selectedModifiers.map(function (m) {
        return m.groupId + ':' + m.optionId;
      }),
      n: note,
    });

    var existing = state.cart.find(function (line) {
      return line.signature === signature;
    });

    if (existing) {
      existing.quantity += draft.quantity;
    } else {
      state.cart.push({
        id: 'line_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        signature: signature,
        productId: product.id,
        productName: product.name,
        variantId: variant.id,
        variantName: variants.length > 1 ? variant.name : '',
        modifiers: selectedModifiers,
        note: note,
        unitPriceCents: unitPriceCents,
        quantity: draft.quantity,
      });
    }

    saveCartToStorage();
    closeModals();
    renderCartBar();
    renderCatalog();
    showToast('Agregado: ' + product.name);
  }

  // =========================================================================
  // Cart Bar & WhatsApp Checkout Sheet
  // =========================================================================

  function getCartTotals() {
    var count = 0;
    var totalCents = 0;
    state.cart.forEach(function (item) {
      count += item.quantity;
      totalCents += item.unitPriceCents * item.quantity;
    });
    return { count: count, totalCents: totalCents };
  }

  function renderCartBar() {
    if (!isCartEnabled() || state.cart.length === 0) {
      els.cartBar.classList.add('hidden');
      return;
    }
    var totals = getCartTotals();
    els.cartBarCount.textContent = String(totals.count);
    els.cartBarTotal.textContent = formatCents(totals.totalCents);
    els.cartBar.classList.remove('hidden');
  }

  function openCartModal() {
    if (!isCartEnabled()) return;
    state.checkoutForm.error = '';
    renderCartModal();
    els.cartModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function renderCartModal() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;

    if (state.cart.length === 0) {
      els.cartModalBody.innerHTML =
        '<div class="empty-state">' +
        '<h3>Tu pedido está vacío</h3>' +
        '<p>Agrega platillos del menú para enviar tu orden por WhatsApp.</p>' +
        '</div>';
      els.cartModalFooter.innerHTML =
        '<button type="button" class="btn btn-secondary" data-close-modal="cart">Volver al menú</button>';
      return;
    }

    var itemsHtml = state.cart
      .map(function (line) {
        var modLines = line.modifiers.map(function (m) {
          var delta = formatDeltaCents(m.priceDeltaCents);
          return escapeHtml(m.optionName) + (delta ? ' (' + escapeHtml(delta) + ')' : '');
        });

        return (
          '<div class="cart-item">' +
          '<div class="cart-item-top">' +
          '<div>' +
          '<div class="cart-item-title">' +
          escapeHtml(line.productName) +
          (line.variantName ? ' · ' + escapeHtml(line.variantName) : '') +
          '</div>' +
          (modLines.length > 0
            ? '<p class="cart-item-sub">' + modLines.join(', ') + '</p>'
            : '') +
          (line.note
            ? '<p class="cart-item-sub">Nota: ' + escapeHtml(line.note) + '</p>'
            : '') +
          '</div>' +
          '<button type="button" class="cart-remove-btn" data-remove-line="' +
          escapeHtml(line.id) +
          '">Quitar</button>' +
          '</div>' +
          '<div class="cart-item-bottom">' +
          '<div class="qty-stepper qty-stepper-sm">' +
          '<button type="button" class="qty-btn" data-line-dec="' +
          escapeHtml(line.id) +
          '" aria-label="Restar">&minus;</button>' +
          '<span class="qty-val">' +
          line.quantity +
          '</span>' +
          '<button type="button" class="qty-btn" data-line-inc="' +
          escapeHtml(line.id) +
          '" aria-label="Sumar">+</button>' +
          '</div>' +
          '<span class="cart-item-price">' +
          escapeHtml(formatCents(line.unitPriceCents * line.quantity)) +
          '</span>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    var orderTypes = [];
    if (state.mesa) {
      orderTypes.push({ id: 'table', label: 'En mesa (' + state.mesa + ')' });
    }
    orderTypes.push({ id: 'takeout', label: 'Para llevar' });
    if (store.allowDeliveryOrders) {
      orderTypes.push({ id: 'delivery', label: 'A domicilio' });
    }

    var orderTypeHtml =
      '<div class="field">' +
      '<label>Tipo de pedido</label>' +
      '<div class="order-type-grid">' +
      orderTypes
        .map(function (ot) {
          var active = form.orderType === ot.id ? ' active' : '';
          return (
            '<button type="button" class="order-type-btn' +
            active +
            '" data-order-type="' +
            escapeHtml(ot.id) +
            '">' +
            escapeHtml(ot.label) +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '</div>';

    var formFieldsHtml =
      '<div class="field">' +
      '<label for="checkout-name">Tu nombre *</label>' +
      '<input id="checkout-name" type="text" maxlength="80" placeholder="Ej. María López" value="' +
      escapeHtml(form.customerName) +
      '" />' +
      '</div>' +
      (form.orderType === 'delivery'
        ? '<div class="field">' +
          '<label for="checkout-address">Dirección de entrega *</label>' +
          '<input id="checkout-address" type="text" maxlength="200" placeholder="Calle, número, colonia y referencias" value="' +
          escapeHtml(form.address) +
          '" />' +
          '</div>'
        : '') +
      '<div class="field">' +
      '<label for="checkout-notes">Notas del pedido (opcional)</label>' +
      '<textarea id="checkout-notes" maxlength="250" placeholder="Ej. Cubiertos, cambio de billete, timbre...">' +
      escapeHtml(form.notes) +
      '</textarea>' +
      '</div>';

    var errorHtml = form.error
      ? '<div class="form-error">' + escapeHtml(form.error) + '</div>'
      : '';

    els.cartModalBody.innerHTML =
      '<div class="cart-list">' +
      itemsHtml +
      '</div>' +
      orderTypeHtml +
      formFieldsHtml +
      errorHtml;

    var totals = getCartTotals();
    els.cartModalFooter.innerHTML =
      '<div class="cart-total-row">' +
      '<span>Total estimado</span>' +
      '<span>' +
      escapeHtml(formatCents(totals.totalCents)) +
      '</span>' +
      '</div>' +
      '<button type="button" id="whatsapp-submit-btn" class="btn btn-whatsapp">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">' +
      '<path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .1 5.37.1 11.96c0 2.11.55 4.17 1.6 5.99L0 24l6.22-1.63a11.9 11.9 0 0 0 5.84 1.5h.01c6.59 0 11.96-5.37 11.96-11.96 0-3.2-1.25-6.2-3.51-8.43zM12.06 21.86h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.69.97.98-3.6-.23-.37a9.88 9.88 0 0 1-1.52-5.31c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.9-9.93 9.9zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"></path>' +
      '</svg>' +
      '<span>Enviar pedido por WhatsApp</span>' +
      '</button>';
  }

  function buildWhatsappOrderMessage() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;
    var totals = getCartTotals();

    var orderTypeLabel = 'Para llevar';
    if (form.orderType === 'table') {
      orderTypeLabel = 'En mesa (Mesa ' + (form.tableNumber || state.mesa) + ')';
    } else if (form.orderType === 'delivery') {
      orderTypeLabel = 'A domicilio';
    }

    var lines = [
      'Hola, me gustaría hacer el siguiente pedido en *' + store.name + '*:',
      '',
      '*Tipo de pedido:* ' + orderTypeLabel,
      '*Cliente:* ' + form.customerName.trim(),
    ];

    if (form.orderType === 'delivery' && form.address.trim()) {
      lines.push('*Dirección:* ' + form.address.trim());
    }

    lines.push('');
    lines.push('*Detalle del pedido:*');

    state.cart.forEach(function (item) {
      var title =
        item.quantity +
        'x ' +
        item.productName +
        (item.variantName ? ' (' + item.variantName + ')' : '') +
        ' — ' +
        formatCents(item.unitPriceCents * item.quantity);
      lines.push('• ' + title);

      item.modifiers.forEach(function (mod) {
        var delta = formatDeltaCents(mod.priceDeltaCents);
        lines.push('  - ' + mod.groupName + ': ' + mod.optionName + (delta ? ' (' + delta + ')' : ''));
      });

      if (item.note) {
        lines.push('  - Nota: ' + item.note);
      }
    });

    lines.push('');
    lines.push('*Total estimado:* ' + formatCents(totals.totalCents));

    if (form.notes.trim()) {
      lines.push('*Notas:* ' + form.notes.trim());
    }

    return lines.join('\n');
  }

  function handleWhatsappSubmit() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;

    var digits = String(store.whatsappPhone || store.phone || '').replace(/\D/g, '');
    if (digits.length < 8) {
      form.error = 'Este comercio no tiene un número de WhatsApp configurado todavía.';
      renderCartModal();
      return;
    }

    if (!form.customerName.trim()) {
      form.error = 'Por favor escribe tu nombre para identificar el pedido.';
      renderCartModal();
      return;
    }

    if (form.orderType === 'delivery' && !form.address.trim()) {
      form.error = 'Por favor ingresa la dirección de entrega.';
      renderCartModal();
      return;
    }

    form.error = '';
    var message = buildWhatsappOrderMessage();
    var waUrl = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================

  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-theme') || 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('cocina_menu_theme', next);
    } catch (_err) {
      // Ignore storage errors.
    }
  }

  els.themeToggle.addEventListener('click', toggleTheme);

  els.retryBtn.addEventListener('click', function () {
    loadMenu();
  });

  els.openDemoBtn.addEventListener('click', function () {
    state.mode = 'demo';
    state.slug = 'demo-bistro';
    loadMenu();
  });

  els.searchInput.addEventListener('input', function (event) {
    state.searchQuery = event.target.value;
    els.searchClear.classList.toggle('hidden', state.searchQuery.length === 0);
    renderCatalog();
  });

  els.searchClear.addEventListener('click', function () {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.searchClear.classList.add('hidden');
    renderCatalog();
    els.searchInput.focus();
  });

  els.categoryBar.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-category-id]');
    if (!btn) return;
    state.selectedCategoryId = btn.getAttribute('data-category-id') || 'ALL';
    renderCategoryBar();
    renderCatalog();
  });

  els.menuCatalog.addEventListener('click', function (event) {
    var card = event.target.closest('[data-product-id]');
    if (!card || card.classList.contains('unavailable')) return;
    openProductModal(card.getAttribute('data-product-id'));
  });

  els.cartBarBtn.addEventListener('click', openCartModal);

  // Close modals via close buttons or backdrop click
  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-close-modal]')) {
      closeModals();
      return;
    }
    if (event.target === els.productModal || event.target === els.cartModal) {
      closeModals();
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closeModals();
    }
  });

  // Product modal interactions
  els.productModalBody.addEventListener('change', function (event) {
    if (!state.activeProduct || !state.modalDraft) return;
    var target = event.target;

    if (target.name === 'variant-select') {
      state.modalDraft.variantId = target.value;
      state.modalDraft.error = '';
      renderProductModal();
      return;
    }

    var groupId = target.getAttribute('data-group-id');
    var optionId = target.getAttribute('data-option-id');
    if (!groupId || !optionId) return;

    var group = state.modifierGroupMap.get(groupId);
    if (!group) return;

    var isSingle = Number(group.maxSelect) === 1;
    var current = Array.isArray(state.modalDraft.selections[groupId])
      ? state.modalDraft.selections[groupId].slice()
      : [];

    if (isSingle) {
      state.modalDraft.selections[groupId] = [optionId];
    } else if (target.checked) {
      var max = Number(group.maxSelect) || 0;
      if (max > 0 && current.length >= max) {
        target.checked = false;
        showToast('Máximo ' + max + ' opciones en ' + group.name);
        return;
      }
      if (current.indexOf(optionId) === -1) current.push(optionId);
      state.modalDraft.selections[groupId] = current;
    } else {
      state.modalDraft.selections[groupId] = current.filter(function (id) {
        return id !== optionId;
      });
    }

    state.modalDraft.error = '';
    renderProductModal();
  });

  els.productModalBody.addEventListener('input', function (event) {
    if (event.target.id === 'item-note-input' && state.modalDraft) {
      state.modalDraft.note = event.target.value;
    }
  });

  els.productModalFooter.addEventListener('click', function (event) {
    if (!state.modalDraft) return;
    if (event.target.closest('#draft-qty-dec')) {
      state.modalDraft.quantity = Math.max(1, state.modalDraft.quantity - 1);
      renderProductModal();
      return;
    }
    if (event.target.closest('#draft-qty-inc')) {
      state.modalDraft.quantity = Math.min(99, state.modalDraft.quantity + 1);
      renderProductModal();
      return;
    }
    if (event.target.closest('#add-to-cart-btn')) {
      handleAddDraftToCart();
    }
  });

  // Cart modal interactions
  els.cartModalBody.addEventListener('click', function (event) {
    var decBtn = event.target.closest('[data-line-dec]');
    if (decBtn) {
      var decId = decBtn.getAttribute('data-line-dec');
      var decLine = state.cart.find(function (l) {
        return l.id === decId;
      });
      if (decLine) {
        decLine.quantity -= 1;
        if (decLine.quantity <= 0) {
          state.cart = state.cart.filter(function (l) {
            return l.id !== decId;
          });
        }
        saveCartToStorage();
        renderCartModal();
        renderCartBar();
        renderCatalog();
      }
      return;
    }

    var incBtn = event.target.closest('[data-line-inc]');
    if (incBtn) {
      var incId = incBtn.getAttribute('data-line-inc');
      var incLine = state.cart.find(function (l) {
        return l.id === incId;
      });
      if (incLine) {
        incLine.quantity = Math.min(99, incLine.quantity + 1);
        saveCartToStorage();
        renderCartModal();
        renderCartBar();
        renderCatalog();
      }
      return;
    }

    var remBtn = event.target.closest('[data-remove-line]');
    if (remBtn) {
      var remId = remBtn.getAttribute('data-remove-line');
      state.cart = state.cart.filter(function (l) {
        return l.id !== remId;
      });
      saveCartToStorage();
      renderCartModal();
      renderCartBar();
      renderCatalog();
      return;
    }

    var orderTypeBtn = event.target.closest('[data-order-type]');
    if (orderTypeBtn) {
      state.checkoutForm.orderType = orderTypeBtn.getAttribute('data-order-type');
      state.checkoutForm.error = '';
      renderCartModal();
    }
  });

  els.cartModalBody.addEventListener('input', function (event) {
    var target = event.target;
    if (target.id === 'checkout-name') {
      state.checkoutForm.customerName = target.value;
    } else if (target.id === 'checkout-address') {
      state.checkoutForm.address = target.value;
    } else if (target.id === 'checkout-notes') {
      state.checkoutForm.notes = target.value;
    }
  });

  els.cartModalFooter.addEventListener('click', function (event) {
    if (event.target.closest('#whatsapp-submit-btn')) {
      handleWhatsappSubmit();
    }
  });

  // =========================================================================
  // Bootstrap
  // =========================================================================

  var resolved = resolveUrlParams();
  state.mode = resolved.mode;
  state.slug = resolved.slug;
  loadMenu();
})();
