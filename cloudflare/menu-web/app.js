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

  // =========================================================================
  // Lucide-Synced Crisp Vector Icon Library (Zero Windows Emojis!)
  // Matches ModifierSelectorPanel.tsx icon keys: beef, flame, wheat, leaf,
  // cup, snowflake, droplets, sparkles, default + social/contact icons.
  // =========================================================================

  function svgIcon(paths, size, strokeWidth) {
    var s = size || 16;
    var sw = strokeWidth || 2;
    return (
      '<svg viewBox="0 0 24 24" width="' +
      s +
      '" height="' +
      s +
      '" fill="none" stroke="currentColor" stroke-width="' +
      sw +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      paths +
      '</svg>'
    );
  }

  var ICONS = {
    beef: function (s) {
      return svgIcon(
        '<circle cx="12.5" cy="8.5" r="2.5"></circle><path d="M12.5 2a6.5 6.5 0 0 0-6.22 4.6c-1.1 3.13-.78 3.9-3.18 6.08A3 3 0 0 0 5 18c4 0 8.4-1.8 11.4-4.3A6.5 6.5 0 0 0 12.5 2Z"></path><path d="m18.5 6 2.19 4.5a6.48 6.48 0 0 1 .31 2 6.49 6.49 0 0 1-2.6 5.2C15.4 20.2 11 22 7 22a3 3 0 0 1-2.68-1.66L2.4 16.5"></path>',
        s,
      );
    },
    flame: function (s) {
      return svgIcon(
        '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path>',
        s,
      );
    },
    wheat: function (s) {
      return svgIcon(
        '<path d="M2 22 16 8"></path><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"></path><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"></path><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"></path><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"></path><path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"></path><path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"></path><path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"></path>',
        s,
      );
    },
    leaf: function (s) {
      return svgIcon(
        '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path>',
        s,
      );
    },
    cup: function (s) {
      return svgIcon(
        '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"></path><path d="M5 8h14"></path><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"></path><path d="m12 8 1-6h2"></path>',
        s,
      );
    },
    snowflake: function (s) {
      return svgIcon(
        '<line x1="2" x2="22" y1="12" y2="12"></line><line x1="12" x2="12" y1="2" y2="22"></line><path d="m20 16-4-4 4-4"></path><path d="m4 8 4 4-4 4"></path><path d="m16 4-4 4-4-4"></path><path d="m8 20 4-4 4 4"></path>',
        s,
      );
    },
    droplets: function (s) {
      return svgIcon(
        '<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"></path><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"></path>',
        s,
      );
    },
    sparkles: function (s) {
      return svgIcon(
        '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"></path>',
        s,
      );
    },
    alert: function (s) {
      return svgIcon(
        '<circle cx="12" cy="12" r="10"></circle><path d="m4.9 4.9 14.2 14.2"></path>',
        s,
      );
    },
    utensils: function (s) {
      return svgIcon(
        '<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"></path><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7"></path><path d="m2.1 21.8 6.4-6.3"></path><path d="m19 5-7 7"></path>',
        s,
      );
    },
    ruler: function (s) {
      return svgIcon(
        '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"></path><path d="m14.5 12.5 2-2"></path><path d="m11.5 9.5 2-2"></path><path d="m8.5 6.5 2-2"></path><path d="m17.5 15.5 2-2"></path>',
        s,
      );
    },
    mapPin: function (s) {
      return svgIcon(
        '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle>',
        s,
      );
    },
    phone: function (s) {
      return svgIcon(
        '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>',
        s,
      );
    },
    bag: function (s) {
      return svgIcon(
        '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"></path><path d="M3 6h18"></path><path d="M16 10a4 4 0 0 1-8 0"></path>',
        s,
      );
    },
    bike: function (s) {
      return svgIcon(
        '<circle cx="18.5" cy="17.5" r="3.5"></circle><circle cx="5.5" cy="17.5" r="3.5"></circle><circle cx="15" cy="5" r="1"></circle><path d="M12 17.5V14l-3-3 4-3 2 3h2"></path>',
        s,
      );
    },
    star: function (s) {
      return (
        '<svg viewBox="0 0 24 24" width="' +
        (s || 16) +
        '" height="' +
        (s || 16) +
        '" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>'
      );
    },
    whatsapp: function (s) {
      return (
        '<svg viewBox="0 0 24 24" width="' +
        (s || 16) +
        '" height="' +
        (s || 16) +
        '" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.86 11.86 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.24-.37a9.87 9.87 0 0 1-1.52-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.87-9.9 9.87zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>'
      );
    },
    instagram: function (s) {
      return svgIcon(
        '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"></line>',
        s,
      );
    },
    facebook: function (s) {
      return svgIcon(
        '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>',
        s,
      );
    },
    tiktok: function (s) {
      return svgIcon(
        '<path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"></path>',
        s,
      );
    },
    copy: function (s) {
      return svgIcon(
        '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>',
        s,
      );
    },
    check: function (s) {
      return svgIcon('<path d="M20 6 9 17l-5-5"></path>', s, 2.5);
    },
    clock: function (s) {
      return svgIcon(
        '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
        s,
      );
    },
    navigation: function (s) {
      return svgIcon(
        '<polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>',
        s,
      );
    },
    creditCard: function (s) {
      return svgIcon(
        '<rect width="20" height="14" x="2" y="5" rx="2"></rect><line x1="2" x2="22" y1="10" y2="10"></line>',
        s,
      );
    },
    gift: function (s) {
      return svgIcon(
        '<polyline points="20 12 20 22 4 22 4 12"></polyline><rect width="20" height="5" x="2" y="7"></rect><line x1="12" x2="12" y1="22" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path>',
        s,
      );
    },
    tag: function (s) {
      return svgIcon(
        '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"></path><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"></circle>',
        s,
      );
    },
  };

  // Authentic Taquería demo snapshot with real photos, socials & Lucide modifier icons.
  var DEMO_SNAPSHOT = {
    protocol: 'COCINA_WEB_MENU_V1',
    slug: 'taqueria-el-buen-sabor',
    publishedAt: new Date().toISOString(),
    store: {
      name: 'Taquería El Buen Sabor',
      branchName: 'Sucursal Centro',
      heroBannerUrl: 'asset://combo-3-tacos',
      address: 'Av. Reforma #214, Col. Centro',
      phone: '+52 642 136 2078',
      whatsappPhone: '526421362078',
      businessHours: 'Jue a Lun · 12:00 PM – 12:00 AM',
      googleReviewsUrl: 'https://maps.google.com/',
      instagramUrl: 'https://instagram.com/taqueriaelbuensabor',
      facebookUrl: 'https://facebook.com/taqueriaelbuensabor',
      tiktokUrl: '',
      enableWhatsappCart: true,
      allowDeliveryOrders: true,
      allowTableWhatsappOrders: false,
      themePreset: 'TAQUERIA_WARM',
      layoutMode: 'LIST',
      customPrimaryColor: null,
      promoBannerText: '',
      featuredPromo: {
        enabled: true,
        productId: 'prod-combo-3-tacos',
        badgeText: '-20%',
        originalPriceCents: 15000,
        imageUrl: 'asset://combo-3-tacos',
      },
      schedule: {
        enabled: true,
        timezone: 'America/Hermosillo',
        isOpen: true,
        estimatedWaitMinutes: '25–35 min',
        allowScheduledOrders: true,
        days: {
          mon: { open: true, from: '12:00', to: '23:30' },
          tue: { open: true, from: '12:00', to: '23:30' },
          wed: { open: true, from: '12:00', to: '23:30' },
          thu: { open: true, from: '12:00', to: '23:30' },
          fri: { open: true, from: '12:00', to: '01:00' },
          sat: { open: true, from: '12:00', to: '01:00' },
          sun: { open: true, from: '12:00', to: '23:30' },
        },
      },
      deliveryZones: [
        { id: 'zone-centro', name: 'Col. Centro', feeCents: 2000 },
        { id: 'zone-reforma', name: 'Col. Reforma', feeCents: 2500 },
        { id: 'zone-arboledas', name: 'Arboledas / Norte', feeCents: 3500 },
      ],
      freeDeliveryOverCents: 25000,
      minDeliveryOrderCents: 8000,
      bankTransfer: {
        enabled: true,
        bankName: 'BBVA',
        accountHolder: 'Taquería El Buen Sabor',
        accountNumber: '012180015432109876',
      },
      coupons: [
        {
          id: 'cp-demo-1',
          code: 'BIENVENIDO10',
          label: '10% de descuento',
          type: 'PERCENT',
          value: 10,
          minOrderCents: 10000,
          active: true,
        },
        {
          id: 'cp-demo-2',
          code: 'ENVIOGRATIS',
          label: 'Envío gratis',
          type: 'FREE_DELIVERY',
          value: 0,
          minOrderCents: 12000,
          active: true,
        },
      ],
      deliveryFeeMode: 'ZONES_OR_FIXED',
      storeLat: 27.0706,
      storeLng: -109.4437,
    },
    categories: [
      { id: 'cat-combos', name: 'Combos', color: '#16A34A', sortOrder: 1 },
      { id: 'cat-tacos', name: 'Tacos y Plancha', color: '#EA580C', sortOrder: 2 },
      { id: 'cat-burros', name: 'Burros', color: '#B45309', sortOrder: 3 },
      { id: 'cat-snacks', name: 'Papas y Snacks', color: '#D97706', sortOrder: 4 },
      { id: 'cat-hamburguesas', name: 'Hamburguesas', color: '#DC2626', sortOrder: 5 },
      { id: 'cat-bebidas', name: 'Bebidas', color: '#2563EB', sortOrder: 6 },
    ],
    modifierGroups: [
      {
        id: 'mg-tortilla',
        name: 'Tortilla',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-maiz', name: 'Maíz', priceDeltaCents: 0, iconName: 'wheat', isDefault: true },
          { id: 'opt-maiz-dorado', name: 'Maíz dorado', priceDeltaCents: 0, iconName: 'wheat' },
          { id: 'opt-harina', name: 'Harina', priceDeltaCents: 0, iconName: 'wheat' },
        ],
      },
      {
        id: 'mg-carne',
        name: 'Carne al carbón',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-asada', name: 'Asada', priceDeltaCents: 0, iconName: 'beef', isDefault: true },
          { id: 'opt-adobada', name: 'Adobada', priceDeltaCents: 0, iconName: 'flame' },
          {
            id: 'opt-mixta',
            name: 'Mixta (elige 2)',
            priceDeltaCents: 500,
            iconName: 'sparkles',
            triggersGroupId: 'mg-carnes-mixtas',
          },
          { id: 'opt-tripa', name: 'Tripa doradita', priceDeltaCents: 1500, iconName: 'beef' },
          { id: 'opt-cabeza', name: 'Cabeza', priceDeltaCents: 0, iconName: 'beef' },
        ],
      },
      {
        id: 'mg-carnes-mixtas',
        name: 'Elige tus 2 carnes',
        minSelect: 2,
        maxSelect: 2,
        isRequired: true,
        options: [
          { id: 'opt-mix-asada', name: 'Asada', priceDeltaCents: 0, iconName: 'beef' },
          { id: 'opt-mix-adobada', name: 'Adobada', priceDeltaCents: 0, iconName: 'flame' },
          { id: 'opt-mix-cabeza', name: 'Cabeza', priceDeltaCents: 0, iconName: 'beef' },
          { id: 'opt-mix-tripa', name: 'Tripa', priceDeltaCents: 1000, iconName: 'beef' },
        ],
      },
      {
        id: 'mg-extras',
        name: 'Extras opcionales',
        minSelect: 0,
        maxSelect: 3,
        isRequired: false,
        options: [
          { id: 'opt-queso', name: 'Extra queso fundido', priceDeltaCents: 1500, iconName: 'droplets' },
          { id: 'opt-guac', name: 'Guacamole fresco', priceDeltaCents: 2000, iconName: 'leaf' },
          { id: 'opt-tocino', name: 'Tocino crujiente', priceDeltaCents: 1500, iconName: 'beef' },
        ],
      },
      {
        id: 'mg-papas',
        name: 'Guarnición de papas',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-papas-fr', name: 'Papas a la francesa', priceDeltaCents: 0, iconName: 'sparkles', isDefault: true },
          { id: 'opt-papas-sz', name: 'Papas sazonadas', priceDeltaCents: 1500, iconName: 'flame' },
          { id: 'opt-sin-papas', name: 'Sin papas', priceDeltaCents: -1500, isAllergy: false },
        ],
      },
      {
        id: 'mg-sabor-agua',
        name: 'Sabor del día',
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { id: 'opt-horchata', name: 'Horchata artesanal', priceDeltaCents: 0, iconName: 'cup', isDefault: true },
          { id: 'opt-jamaica', name: 'Jamaica natural', priceDeltaCents: 0, iconName: 'cup' },
          { id: 'opt-cebada', name: 'Cebada fresca', priceDeltaCents: 0, iconName: 'cup' },
          { id: 'opt-limon', name: 'Limón con chía', priceDeltaCents: 0, iconName: 'leaf' },
        ],
      },
      {
        id: 'mg-hielo',
        name: 'Hielo',
        minSelect: 0,
        maxSelect: 1,
        isRequired: false,
        options: [
          { id: 'opt-con-hielo', name: 'Con hielo', priceDeltaCents: 0, iconName: 'snowflake', isDefault: true },
          { id: 'opt-sin-hielo', name: 'Sin hielo', priceDeltaCents: 0 },
        ],
      },
    ],
    products: [
      {
        id: 'prod-combo-3-tacos',
        categoryId: 'cat-combos',
        name: 'Combo 3 Tacos + Agua',
        description:
          '3 tacos de asada o adobada recién salidos de la parrilla + bebida a elegir.',
        productType: 'COMBO',
        imageUrl: 'asset://combo-3-tacos',
        tileColor: '#16A34A',
        variants: [{ id: 'v-c3t', name: 'Estándar', priceCents: 12000, isDefault: true }],
        modifierGroupIds: ['mg-tortilla', 'mg-carne', 'mg-sabor-agua', 'mg-hielo'],
        comboSlots: [
          {
            id: 'slot-c3t-tacos',
            name: 'Tacos',
            requiredQty: 3,
            allowGroupIdentical: true,
            options: [
              {
                id: 'opt-c3t-taco',
                variantId: 'v-taco',
                productId: 'prod-taco',
                name: 'Taco al Carbón',
                imageUrl: 'asset://taco-asada',
                priceDeltaCents: 0,
                isDefault: true,
                modifierGroupIds: ['mg-tortilla', 'mg-carne'],
              },
            ],
          },
          {
            id: 'slot-c3t-bebida',
            name: 'Bebida',
            requiredQty: 1,
            allowGroupIdentical: true,
            options: [
              {
                id: 'opt-c3t-agua-m',
                variantId: 'v-ag-m',
                productId: 'prod-agua',
                name: 'Agua Fresca (Mediana 500 ml)',
                imageUrl: 'asset://agua-horchata',
                priceDeltaCents: 0,
                isDefault: true,
                modifierGroupIds: ['mg-sabor-agua', 'mg-hielo'],
              },
              {
                id: 'opt-c3t-agua-l',
                variantId: 'v-ag-l',
                productId: 'prod-agua',
                name: 'Agua Fresca (Litro 1 L)',
                imageUrl: 'asset://agua-horchata',
                priceDeltaCents: 1500,
                isDefault: false,
                modifierGroupIds: ['mg-sabor-agua', 'mg-hielo'],
              },
              {
                id: 'opt-c3t-ref-lata',
                variantId: 'v-ref-lata',
                productId: 'prod-refresco',
                name: 'Refresco (Lata 355 ml)',
                imageUrl: 'asset://refresco-lata',
                priceDeltaCents: 0,
                isDefault: false,
                modifierGroupIds: [],
              },
              {
                id: 'opt-c3t-ref-600',
                variantId: 'v-ref-600',
                productId: 'prod-refresco',
                name: 'Refresco (Botella 600 ml)',
                imageUrl: 'asset://refresco-600',
                priceDeltaCents: 500,
                isDefault: false,
                modifierGroupIds: [],
              },
            ],
          },
        ],
        isAvailable: true,
      },
      {
        id: 'prod-combo-burro',
        categoryId: 'cat-combos',
        name: 'Combo Burro + Bebida',
        description:
          'Burro de harina con carne al carbón acompañado de bebida fría a elegir.',
        productType: 'COMBO',
        imageUrl: 'asset://burro-tradicional',
        tileColor: '#15803D',
        variants: [{ id: 'v-cb', name: 'Estándar', priceCents: 10500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-extras', 'mg-sabor-agua', 'mg-hielo'],
        comboSlots: [
          {
            id: 'slot-cb-burro',
            name: 'Burro',
            requiredQty: 1,
            allowGroupIdentical: true,
            options: [
              {
                id: 'opt-cb-trad',
                variantId: 'v-btrad',
                productId: 'prod-burro-trad',
                name: 'Burro Tradicional',
                imageUrl: 'asset://burro-tradicional',
                priceDeltaCents: 0,
                isDefault: true,
                modifierGroupIds: ['mg-carne'],
              },
              {
                id: 'opt-cb-esp',
                variantId: 'v-besp',
                productId: 'prod-burro-esp',
                name: 'Burro Especial Percherón',
                imageUrl: 'asset://burro-especial',
                priceDeltaCents: 3000,
                isDefault: false,
                modifierGroupIds: ['mg-carne', 'mg-extras'],
              },
            ],
          },
          {
            id: 'slot-cb-bebida',
            name: 'Bebida',
            requiredQty: 1,
            allowGroupIdentical: true,
            options: [
              {
                id: 'opt-cb-agua-m',
                variantId: 'v-ag-m',
                productId: 'prod-agua',
                name: 'Agua Fresca (Mediana 500 ml)',
                imageUrl: 'asset://agua-horchata',
                priceDeltaCents: 0,
                isDefault: true,
                modifierGroupIds: ['mg-sabor-agua', 'mg-hielo'],
              },
              {
                id: 'opt-cb-agua-l',
                variantId: 'v-ag-l',
                productId: 'prod-agua',
                name: 'Agua Fresca (Litro 1 L)',
                imageUrl: 'asset://agua-horchata',
                priceDeltaCents: 1500,
                isDefault: false,
                modifierGroupIds: ['mg-sabor-agua', 'mg-hielo'],
              },
              {
                id: 'opt-cb-ref-lata',
                variantId: 'v-ref-lata',
                productId: 'prod-refresco',
                name: 'Refresco (Lata 355 ml)',
                imageUrl: 'asset://refresco-lata',
                priceDeltaCents: 0,
                isDefault: false,
                modifierGroupIds: [],
              },
            ],
          },
        ],
        isAvailable: true,
      },
      {
        id: 'prod-taco',
        categoryId: 'cat-tacos',
        name: 'Taco al Carbón',
        description:
          'Tortilla recién calentada con carne asada al mezquite, cebolla asada y barra de salsas.',
        productType: 'SINGLE',
        imageUrl: 'asset://taco-asada',
        galleryUrls: ['asset://orden-tacos', 'asset://quesadilla'],
        tileColor: '#EA580C',
        variants: [{ id: 'v-taco', name: 'Estándar', priceCents: 3000, isDefault: true }],
        modifierGroupIds: ['mg-tortilla', 'mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-orden-tacos',
        categoryId: 'cat-tacos',
        name: 'Orden de Tacos (4 pzas)',
        description:
          'Cuatro tacos generosos con tu carne favorita y guarnición de cebollitas y limones.',
        productType: 'SINGLE',
        imageUrl: 'asset://orden-tacos',
        galleryUrls: ['asset://taco-asada', 'asset://combo-3-tacos'],
        tileColor: '#EA580C',
        variants: [{ id: 'v-ord', name: 'Estándar', priceCents: 11000, isDefault: true }],
        modifierGroupIds: ['mg-tortilla', 'mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-quesadilla',
        categoryId: 'cat-tacos',
        name: 'Quesadilla con Carne',
        description: 'Queso chihuahua gratinado al comal con carne al carbón bien doradita.',
        productType: 'SINGLE',
        imageUrl: 'asset://quesadilla',
        tileColor: '#D97706',
        variants: [{ id: 'v-qsd', name: 'Estándar', priceCents: 4500, isDefault: true }],
        modifierGroupIds: ['mg-tortilla', 'mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-caramelo',
        categoryId: 'cat-tacos',
        name: 'Caramelo Sonorense',
        description: 'Doble tortilla de harina tostada con queso fundido y carne asada.',
        productType: 'SINGLE',
        imageUrl: 'asset://caramelo',
        tileColor: '#C2410C',
        variants: [{ id: 'v-crm', name: 'Estándar', priceCents: 6500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-vampiro',
        categoryId: 'cat-tacos',
        name: 'Vampiro Crujiente',
        description: 'Tostada al carbón con costra de queso dorado y carne jugosa.',
        productType: 'SINGLE',
        imageUrl: 'asset://vampiro',
        tileColor: '#B45309',
        variants: [{ id: 'v-vmp', name: 'Estándar', priceCents: 5500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-burro-esp',
        categoryId: 'cat-burros',
        name: 'Burro Especial Percherón',
        description:
          'Tortilla sobaquera gigante con doble porción de carne, queso fundido, aguacate y frijoles.',
        productType: 'SINGLE',
        imageUrl: 'asset://burro-especial',
        galleryUrls: ['asset://burro-tradicional', 'asset://papa-asada'],
        tileColor: '#B45309',
        variants: [{ id: 'v-besp', name: 'Estándar', priceCents: 11500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-papa-asada',
        categoryId: 'cat-snacks',
        name: 'Papa Asada al Carbón',
        description: 'Papa horneada con mantequilla, crema, queso gratinado y carne al gusto.',
        productType: 'SINGLE',
        imageUrl: 'asset://papa-asada',
        tileColor: '#D97706',
        variants: [{ id: 'v-papa', name: 'Estándar', priceCents: 10500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-nachos',
        categoryId: 'cat-snacks',
        name: 'Nachos con Carne Asada',
        description: 'Totopos crujientes bañados en queso amarillo, jalapeños y carne al carbón.',
        productType: 'SINGLE',
        imageUrl: 'asset://nachos',
        tileColor: '#CA8A04',
        variants: [{ id: 'v-nac', name: 'Estándar', priceCents: 9500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-hamburguesa',
        categoryId: 'cat-hamburguesas',
        name: 'Hamburguesa al Carbón',
        description: 'Carne de res 100% a la parrilla, queso americano, lechuga y tomate.',
        productType: 'SINGLE',
        imageUrl: 'asset://hamburguesa',
        tileColor: '#DC2626',
        variants: [
          { id: 'v-ham-s', name: 'Sencilla', priceCents: 9500, isDefault: true },
          { id: 'v-ham-d', name: 'Doble carne', priceCents: 13000, isDefault: false },
        ],
        modifierGroupIds: ['mg-papas', 'mg-extras'],
        isAvailable: true,
      },
      {
        id: 'prod-agua',
        categoryId: 'cat-bebidas',
        name: 'Agua Fresca Natural',
        description: 'Preparada todos los días con fruta fresca y recetas de la casa.',
        productType: 'SINGLE',
        imageUrl: 'asset://agua-horchata',
        tileColor: '#2563EB',
        variants: [
          { id: 'v-ag-m', name: 'Mediana 500 ml', priceCents: 3000, isDefault: true },
          { id: 'v-ag-l', name: 'Litro 1 L', priceCents: 4500, isDefault: false },
        ],
        modifierGroupIds: ['mg-sabor-agua', 'mg-hielo'],
        isAvailable: true,
      },
      {
        id: 'prod-refresco',
        categoryId: 'cat-bebidas',
        name: 'Refresco Frío',
        description: 'Coca-Cola, Sprite, Fanta o Mundet bien frío.',
        productType: 'SINGLE',
        imageUrl: 'asset://refresco-600',
        tileColor: '#1D4ED8',
        variants: [
          { id: 'v-ref-lata', name: 'Lata 355 ml', priceCents: 2500, isDefault: false },
          { id: 'v-ref-600', name: 'Botella 600 ml', priceCents: 3200, isDefault: true },
        ],
        modifierGroupIds: [],
        isAvailable: true,
      },
    ],
    diningOptions: [
      { id: 'do-takeout', name: 'Para llevar', code: 'TAKEOUT' },
      { id: 'do-delivery', name: 'Domicilio', code: 'DELIVERY' },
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
    layoutMode: 'LIST',
    searchQuery: '',
    cart: [],
    activeProduct: null,
    modalDraft: null,
    checkoutForm: {
      orderType: 'takeout',
      customerName: '',
      customerPhone: '',
      address: '',
      references: '',
      deliveryZoneId: '',
      gpsUrl: '',
      gpsLoading: false,
      tableNumber: '',
      scheduleMode: 'asap',
      scheduledSlot: '',
      paymentMethod: 'efectivo',
      cashChangeFor: '',
      couponInput: '',
      couponError: '',
      appliedCoupon: null,
      notes: '',
      error: '',
      errorField: null,
      lastOrderRef: '',
      lastWaUrl: '',
      lastWaMessage: '',
      lastSentCount: 0,
      lastSentTotalCents: 0,
    },
    mapPicker: {
      loaded: false,
      loadingPromise: null,
      instance: null,
      lat: null,
      lng: null,
    },
    lightbox: {
      open: false,
      images: [],
      index: 0,
      title: '',
      priceText: '',
      zoomed: false,
      touchStartX: null,
    },
    modalTouchStartX: null,
    freeDeliveryWasUnlocked: false,
    toastTimer: null,
  };

  var els = {
    topbarTitle: document.getElementById('topbar-title'),
    topbarMesaChip: document.getElementById('topbar-mesa-chip'),
    themeToggle: document.getElementById('theme-toggle'),
    demoBanner: document.getElementById('demo-banner'),
    loadingState: document.getElementById('loading-state'),
    errorState: document.getElementById('error-state'),
    errorTitle: document.getElementById('error-title'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    openDemoBtn: document.getElementById('open-demo-btn'),
    appContent: document.getElementById('app-content'),
    promoTicker: document.getElementById('promo-ticker'),
    promoTickerTrack: document.getElementById('promo-ticker-track'),
    heroCover: document.getElementById('hero-cover'),
    storeLogoWrap: document.getElementById('store-logo-wrap'),
    storeName: document.getElementById('store-name'),
    mesaPill: document.getElementById('mesa-pill'),
    storeBranch: document.getElementById('store-branch'),
    storeMeta: document.getElementById('store-meta'),
    tableReadonlyHint: document.getElementById('table-readonly-hint'),
    heroSocialBar: document.getElementById('hero-social-bar'),
    searchInput: document.getElementById('search-input'),
    searchClear: document.getElementById('search-clear'),
    layoutListBtn: document.getElementById('layout-list-btn'),
    layoutGridBtn: document.getElementById('layout-grid-btn'),
    categoryBar: document.getElementById('category-bar'),
    repeatOrderSection: document.getElementById('repeat-order-section'),
    featuredPromoSection: document.getElementById('featured-promo-section'),
    combosSpotlight: document.getElementById('combos-spotlight'),
    menuCatalog: document.getElementById('menu-catalog'),
    publishedAt: document.getElementById('published-at'),
    cartBar: document.getElementById('cart-bar'),
    cartBarBtn: document.getElementById('cart-bar-btn'),
    cartBarCount: document.getElementById('cart-bar-count'),
    cartBarSub: document.getElementById('cart-bar-sub'),
    cartBarTotal: document.getElementById('cart-bar-total'),
    cartBarProgressTrack: document.getElementById('cart-bar-progress-track'),
    cartBarProgressFill: document.getElementById('cart-bar-progress-fill'),
    mapPickerModal: document.getElementById('map-picker-modal'),
    mapCanvas: document.getElementById('leaflet-map-canvas'),
    mapCoords: document.getElementById('map-picker-coords'),
    mapGpsLocateBtn: document.getElementById('map-gps-locate-btn'),
    confirmMapPinBtn: document.getElementById('confirm-map-pin-btn'),
    productModal: document.getElementById('product-modal'),
    productModalBody: document.getElementById('product-modal-body'),
    productModalFooter: document.getElementById('product-modal-footer'),
    cartModal: document.getElementById('cart-modal'),
    cartModalBody: document.getElementById('cart-modal-body'),
    cartModalFooter: document.getElementById('cart-modal-footer'),
    lightboxModal: document.getElementById('lightbox-modal'),
    lightboxStage: document.getElementById('lightbox-stage'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxTitle: document.getElementById('lightbox-title'),
    lightboxMeta: document.getElementById('lightbox-meta'),
    lightboxPrev: document.getElementById('lightbox-prev'),
    lightboxNext: document.getElementById('lightbox-next'),
    lightboxZoomBtn: document.getElementById('lightbox-zoom-btn'),
    lightboxThumbs: document.getElementById('lightbox-thumbs'),
    toast: document.getElementById('toast'),
  };

  // =========================================================================
  // Utilities & Synced Lucide Modifier Icon/Color Resolver
  // =========================================================================

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeImageUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    var trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (/^asset:\/\/[a-z0-9-]+$/i.test(trimmed)) {
      var slug = trimmed.slice('asset://'.length).toLowerCase();
      return './assets/demo/' + slug + '.jpg';
    }
    if (trimmed.indexOf('data:image/') === 0) {
      return trimmed;
    }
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

  function resolveModifierIconKey(name, explicitIconName, isAllergy) {
    if (isAllergy) return 'alert';
    if (
      explicitIconName &&
      explicitIconName !== 'auto' &&
      typeof ICONS[explicitIconName] === 'function'
    ) {
      return explicitIconName;
    }
    var lower = String(name || '').toLowerCase();
    if (/\b(sin |no |alerg)/i.test(lower)) return 'alert';
    if (/(ma[ií]z|harina|tortilla|pan|bolillo)/.test(lower)) return 'wheat';
    if (/(asada|pastor|tripa|cabeza|suadero|birria|carne|pollo|res|cerdo|tocino|mixta)/.test(lower)) {
      return 'beef';
    }
    if (/(salsa|chile|picante|habanero|jalape|chipotle|adobada|fuego|sazonada)/.test(lower)) {
      return 'flame';
    }
    if (/(cebolla|cilantro|lechuga|aguacate|guacamole|lim[oó]n|verdura|nopales|ensalada)/.test(lower)) {
      return 'leaf';
    }
    if (/(hielo|fr[ií]o|helado)/.test(lower)) return 'snowflake';
    if (/(horchata|jamaica|cebada|pi[nñ]a|agua|refresco|jugo|caf[eé]|sabor|bebida)/.test(lower)) {
      return 'cup';
    }
    if (/(az[uú]car|miel|crema|queso|endulzante|extra|cheddar|chihuahua)/.test(lower)) {
      return 'droplets';
    }
    return 'utensils';
  }

  var MODIFIER_PALETTE = {
    beef: { bg: 'rgba(194, 65, 12, 0.12)', border: 'rgba(194, 65, 12, 0.28)', ink: '#C2410C' },
    flame: { bg: 'rgba(220, 38, 38, 0.12)', border: 'rgba(220, 38, 38, 0.28)', ink: '#DC2626' },
    wheat: { bg: 'rgba(180, 83, 9, 0.13)', border: 'rgba(180, 83, 9, 0.28)', ink: '#B45309' },
    leaf: { bg: 'rgba(21, 128, 61, 0.12)', border: 'rgba(21, 128, 61, 0.26)', ink: '#15803D' },
    cup: { bg: 'rgba(29, 78, 216, 0.11)', border: 'rgba(29, 78, 216, 0.24)', ink: '#1D4ED8' },
    snowflake: { bg: 'rgba(3, 105, 161, 0.12)', border: 'rgba(3, 105, 161, 0.26)', ink: '#0369A1' },
    droplets: { bg: 'rgba(202, 138, 4, 0.14)', border: 'rgba(202, 138, 4, 0.32)', ink: '#A16207' },
    sparkles: { bg: 'rgba(15, 76, 92, 0.11)', border: 'rgba(15, 76, 92, 0.24)', ink: '#0F4C5C' },
    alert: { bg: 'rgba(220, 38, 38, 0.12)', border: 'rgba(220, 38, 38, 0.28)', ink: '#B91C1C' },
    utensils: { bg: 'rgba(15, 76, 92, 0.10)', border: 'rgba(15, 76, 92, 0.22)', ink: '#0F4C5C' },
  };

  function getModifierVisual(name, explicitIconName, isAllergy, iconSize) {
    var key = resolveModifierIconKey(name, explicitIconName, isAllergy);
    var colors = MODIFIER_PALETTE[key] || MODIFIER_PALETTE.utensils;
    var renderFn = ICONS[key] || ICONS.utensils;
    return {
      key: key,
      svg: renderFn(iconSize || 15),
      bg: colors.bg,
      border: colors.border,
      ink: colors.ink,
    };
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
      return { mode: 'demo', slug: 'taqueria-el-buen-sabor' };
    }

    var querySlug = (params.get('slug') || '').trim().toLowerCase();
    if (querySlug && SLUG_REGEX.test(querySlug)) {
      return { mode: 'remote', slug: querySlug };
    }

    if (window.location.protocol === 'file:') {
      return { mode: 'demo', slug: 'taqueria-el-buen-sabor' };
    }

    var rootDomain = String(CONFIG.rootDomain || '')
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (rootDomain && hostname.endsWith('.' + rootDomain)) {
      var subdomain = hostname.slice(0, hostname.length - rootDomain.length - 1);
      var reservedSubs = [
        'www',
        'api',
        'admin',
        'app',
        'assets',
        'cdn',
        'demo',
        'health',
        'mail',
        'menu',
        'static',
        'support',
      ];
      if (
        subdomain &&
        subdomain.indexOf('.') === -1 &&
        reservedSubs.indexOf(subdomain) === -1 &&
        SLUG_REGEX.test(subdomain)
      ) {
        return { mode: 'remote', slug: subdomain };
      }
    }

    var segments = window.location.pathname.split('/').filter(Boolean);
    if (segments.length > 0) {
      var firstSegment = segments[0].toLowerCase();
      if (firstSegment === 'demo') {
        return { mode: 'demo', slug: 'taqueria-el-buen-sabor' };
      }
      if (firstSegment !== 'index.html' && SLUG_REGEX.test(firstSegment)) {
        return { mode: 'remote', slug: firstSegment };
      }
    }

    return { mode: 'demo', slug: 'taqueria-el-buen-sabor' };
  }

  // =========================================================================
  // Cart Persistence, Customer Profile & Last Order (localStorage)
  // =========================================================================

  var CUSTOMER_PROFILE_KEY = 'cocina_customer_profile_v1';

  function getCartStorageKey() {
    return 'cocina_cart_' + (state.slug || 'default');
  }

  function getLastOrderStorageKey() {
    return 'cocina_last_order_v1_' + (state.slug || 'default');
  }

  function loadSavedCustomerProfile() {
    try {
      var raw = localStorage.getItem(CUSTOMER_PROFILE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_err) {
      return null;
    }
  }

  function saveCustomerProfile() {
    try {
      var form = state.checkoutForm;
      var payload = {
        customerName: (form.customerName || '').trim(),
        customerPhone: (form.customerPhone || '').trim(),
        address: (form.address || '').trim(),
        references: (form.references || '').trim(),
        deliveryZoneId: form.deliveryZoneId || '',
        gpsUrl: form.gpsUrl || '',
        paymentMethod: form.paymentMethod || 'efectivo',
      };
      localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify(payload));
    } catch (_err) {
      // Ignore storage failures.
    }
  }

  function loadLastOrder() {
    try {
      var raw = localStorage.getItem(getLastOrderStorageKey());
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
      return parsed;
    } catch (_err) {
      return null;
    }
  }

  function saveLastOrder(items, totalCents, count) {
    try {
      if (!Array.isArray(items) || items.length === 0) return;
      localStorage.setItem(
        getLastOrderStorageKey(),
        JSON.stringify({
          sentAt: new Date().toISOString(),
          count: count,
          totalCents: totalCents,
          items: items,
        }),
      );
    } catch (_err) {
      // Ignore storage failures.
    }
  }

  function getRestorableLastOrder() {
    if (!state.snapshot || !Array.isArray(state.snapshot.products)) return null;
    var saved = loadLastOrder();
    if (!saved) return null;
    var productMap = new Map();
    state.snapshot.products.forEach(function (p) {
      productMap.set(p.id, p);
    });
    var validItems = saved.items.filter(function (line) {
      var prod = productMap.get(line.productId);
      return Boolean(prod && prod.isAvailable !== false);
    });
    if (validItems.length === 0) return null;
    return {
      sentAt: saved.sentAt,
      items: validItems,
      skippedCount: saved.items.length - validItems.length,
    };
  }

  function restoreLastOrderToCart() {
    var restorable = getRestorableLastOrder();
    if (!restorable) {
      showToast('Tu último pedido ya no está disponible en el menú actual');
      return;
    }
    var productMap = new Map();
    (state.snapshot.products || []).forEach(function (p) {
      productMap.set(p.id, p);
    });

    state.cart = restorable.items.map(function (line, idx) {
      var prod = productMap.get(line.productId);
      var variants = getProductVariants(prod);
      var matchedVar =
        variants.find(function (v) {
          return v.id === line.variantId;
        }) || getDefaultVariant(prod);
      var recomputedUnitCents = matchedVar.priceCents || 0;
      if (hasComboSlots(prod) && line.comboConfig) {
        prod.comboSlots.forEach(function (slot) {
          var sd = line.comboConfig[slot.id];
          if (!sd) return;
          var qty = Math.max(1, Number(slot.requiredQty) || 1);
          if (sd.mode === 'GROUPED_IDENTICAL') {
            var gOpt = findSlotOption(slot, sd.groupedPiece.optionId, sd.groupedPiece.variantId);
            if (gOpt) {
              recomputedUnitCents +=
                ((gOpt.priceDeltaCents || 0) +
                  computeModifiersDeltaCents(gOpt.modifierGroupIds || [], sd.groupedPiece.selections)) *
                qty;
            }
          } else {
            (sd.individualPieces || []).forEach(function (piece) {
              var pOpt = findSlotOption(slot, piece.optionId, piece.variantId);
              if (pOpt) {
                recomputedUnitCents +=
                  (pOpt.priceDeltaCents || 0) +
                  computeModifiersDeltaCents(pOpt.modifierGroupIds || [], piece.selections);
              }
            });
          }
        });
      } else if (Array.isArray(line.modifiers)) {
        line.modifiers.forEach(function (m) {
          var grp = m.groupId ? state.modifierGroupMap.get(m.groupId) : null;
          var opt = grp && Array.isArray(grp.options)
            ? grp.options.find(function (o) {
                return o.id === m.optionId;
              })
            : null;
          if (opt) {
            recomputedUnitCents += opt.priceDeltaCents || 0;
          }
        });
      }

      return Object.assign({}, line, {
        id: 'line_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6),
        productName: prod.name,
        imageUrl: prod.imageUrl || line.imageUrl || '',
        variantId: matchedVar.id,
        variantName: variants.length > 1 ? matchedVar.name : '',
        unitPriceCents: recomputedUnitCents,
      });
    });

    state.checkoutForm.lastWaUrl = '';
    state.checkoutForm.lastWaMessage = '';
    saveCartToStorage();
    renderRepeatOrderBanner();
    renderCartBar(true);
    renderFeaturedPromo();
    renderCombosSpotlight();
    renderCatalog();
    openCartModal();
    showToast(
      restorable.skippedCount > 0
        ? 'Último pedido cargado (' + restorable.skippedCount + ' agotado omitido)'
        : 'Último pedido cargado — revisa y envía',
    );
  }

  function encodeBase64Url(text) {
    try {
      var bytes = new TextEncoder().encode(String(text));
      var binary = '';
      for (var i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (_err) {
      return '';
    }
  }

  function generateWebOrderRef() {
    var num = 1000 + Math.floor(Math.random() * 9000);
    return String(num);
  }

  // =========================================================================
  // Live Store Schedule, Delivery Zones & Scheduled Time Slots
  // =========================================================================

  var WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  var WEEKDAY_SHORT_ES = {
    sun: 'Dom',
    mon: 'Lun',
    tue: 'Mar',
    wed: 'Mié',
    thu: 'Jue',
    fri: 'Vie',
    sat: 'Sáb',
  };

  function parseHhmmToMinutes(hhmm) {
    var m = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function formatMinutesTo12h(totalMin) {
    var wrapped = ((totalMin % 1440) + 1440) % 1440;
    var h = Math.floor(wrapped / 60);
    var m = wrapped % 60;
    var period = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + String(m).padStart(2, '0') + ' ' + period;
  }

  function formatMinutesTo24h(totalMin) {
    var wrapped = ((totalMin % 1440) + 1440) % 1440;
    var h = Math.floor(wrapped / 60);
    var m = wrapped % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function getNowInTimezone(tz) {
    var now = new Date();
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz || 'America/Hermosillo',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(now);
      var map = {};
      parts.forEach(function (p) {
        map[p.type] = p.value;
      });
      var wdMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var dayIdx = typeof wdMap[map.weekday] === 'number' ? wdMap[map.weekday] : now.getDay();
      var hour = Number(map.hour);
      if (hour === 24) hour = 0;
      var minute = Number(map.minute);
      return { dayIdx: dayIdx, minutes: hour * 60 + minute };
    } catch (_err) {
      return { dayIdx: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
    }
  }

  function evaluateStoreSchedule(store) {
    var sched = store && store.schedule;
    if (!sched || !sched.enabled || !sched.days) {
      return {
        hasSchedule: false,
        isOpenNow: true,
        pausedManually: false,
        statusLabel: 'Abierto',
        waitLabel: '',
        slotsToday: [],
      };
    }

    var waitLabel = (sched.estimatedWaitMinutes || '').trim();
    var nowTz = getNowInTimezone(sched.timezone);
    var todayKey = WEEKDAY_KEYS[nowTz.dayIdx];
    var yestKey = WEEKDAY_KEYS[(nowTz.dayIdx + 6) % 7];
    var todayCfg = sched.days[todayKey];
    var yestCfg = sched.days[yestKey];

    // Check manual pause first
    if (sched.isOpen === false) {
      return {
        hasSchedule: true,
        isOpenNow: false,
        pausedManually: true,
        statusLabel: 'Pedidos pausados temporalmente',
        waitLabel: waitLabel,
        slotsToday: [],
      };
    }

    var isOpenNow = false;

    // 1. Check overnight carryover from yesterday
    if (yestCfg && yestCfg.open) {
      var yFrom = parseHhmmToMinutes(yestCfg.from);
      var yTo = parseHhmmToMinutes(yestCfg.to);
      if (yFrom !== null && yTo !== null && yTo <= yFrom && nowTz.minutes < yTo) {
        isOpenNow = true;
      }
    }

    // 2. Check today's window
    var tFrom = todayCfg && todayCfg.open ? parseHhmmToMinutes(todayCfg.from) : null;
    var tTo = todayCfg && todayCfg.open ? parseHhmmToMinutes(todayCfg.to) : null;
    if (!isOpenNow && tFrom !== null && tTo !== null) {
      if (tTo > tFrom) {
        if (nowTz.minutes >= tFrom && nowTz.minutes < tTo) isOpenNow = true;
      } else {
        if (nowTz.minutes >= tFrom) isOpenNow = true;
      }
    }

    // Build 30-min scheduled slots for today
    var slotsToday = [];
    if (sched.allowScheduledOrders !== false && tFrom !== null && tTo !== null) {
      var endMin = tTo > tFrom ? tTo : 1440 + tTo;
      var earliest = Math.max(tFrom + 30, Math.ceil((nowTz.minutes + 30) / 30) * 30);
      var lastSlot = Math.min(endMin - 30, 1440 + 180); // up to 3 AM overnight
      for (var m = earliest; m <= lastSlot && slotsToday.length < 24; m += 30) {
        slotsToday.push({
          value: formatMinutesTo24h(m),
          label: formatMinutesTo12h(m),
        });
      }
    }

    var statusLabel = 'Abierto';
    if (!isOpenNow) {
      if (tFrom !== null && nowTz.minutes < tFrom) {
        statusLabel = 'Cerrado · Abrimos hoy a las ' + formatMinutesTo12h(tFrom);
      } else {
        var nextLabel = 'Cerrado por hoy';
        for (var offset = 1; offset <= 7; offset += 1) {
          var nextKey = WEEKDAY_KEYS[(nowTz.dayIdx + offset) % 7];
          var nextCfg = sched.days[nextKey];
          if (nextCfg && nextCfg.open) {
            var nFrom = parseHhmmToMinutes(nextCfg.from);
            if (nFrom !== null) {
              var dayWord = offset === 1 ? 'mañana' : WEEKDAY_SHORT_ES[nextKey];
              nextLabel = 'Cerrado · Abrimos ' + dayWord + ' ' + formatMinutesTo12h(nFrom);
              break;
            }
          }
        }
        statusLabel = nextLabel;
      }
    } else if (waitLabel) {
      statusLabel = 'Abierto · ' + waitLabel;
    }

    return {
      hasSchedule: true,
      isOpenNow: isOpenNow,
      pausedManually: false,
      statusLabel: statusLabel,
      waitLabel: waitLabel,
      slotsToday: slotsToday,
    };
  }

  function getSelectedDeliveryZone(store, form) {
    var zones = Array.isArray(store && store.deliveryZones) ? store.deliveryZones : [];
    if (zones.length === 0 || !form.deliveryZoneId) return null;
    for (var i = 0; i < zones.length; i += 1) {
      if (zones[i].id === form.deliveryZoneId) return zones[i];
    }
    return null;
  }

  function getStoreDeliveryFeeMode(store) {
    var mode = store && store.deliveryFeeMode;
    if (mode === 'CONFIRM_AT_POS' || mode === 'EXTERNAL_COURIER') return mode;
    return 'ZONES_OR_FIXED';
  }

  function computeDeliveryFeeSummary(store, form, subtotalCents) {
    if (form.orderType !== 'delivery') {
      return {
        mode: 'ZONES_OR_FIXED',
        zone: null,
        feeCents: 0,
        isFreeUnlocked: false,
        missingForFreeCents: 0,
      };
    }
    var mode = getStoreDeliveryFeeMode(store);
    var zone = mode === 'ZONES_OR_FIXED' ? getSelectedDeliveryZone(store, form) : null;
    var rawFee = mode === 'ZONES_OR_FIXED' && zone ? Math.max(0, Number(zone.feeCents) || 0) : 0;
    var freeOver =
      mode !== 'EXTERNAL_COURIER' &&
      typeof store.freeDeliveryOverCents === 'number' &&
      store.freeDeliveryOverCents > 0
        ? store.freeDeliveryOverCents
        : 0;
    var isFreeUnlocked = freeOver > 0 && subtotalCents >= freeOver;
    var missingForFreeCents = freeOver > 0 ? Math.max(0, freeOver - subtotalCents) : 0;
    return {
      mode: mode,
      zone: zone,
      feeCents: isFreeUnlocked ? 0 : rawFee,
      isFreeUnlocked: isFreeUnlocked,
      missingForFreeCents: missingForFreeCents,
    };
  }

  function computeActivePromoSummary(_store, form, subtotalCents, rawDeliveryFeeCents) {
    var promoObj = form.appliedCoupon || null;
    if (!promoObj) {
      return {
        hasPromo: false,
        source: null,
        codeOrLabel: '',
        label: '',
        type: null,
        value: 0,
        discountCents: 0,
        grantsFreeDelivery: false,
        freeItemNote: '',
        minMissingCents: 0,
      };
    }

    var minOrderCents = Number(promoObj.minOrderCents) || 0;
    var minMissingCents = minOrderCents > 0 ? Math.max(0, minOrderCents - subtotalCents) : 0;
    if (minMissingCents > 0) {
      return {
        hasPromo: true,
        source: 'coupon',
        codeOrLabel: promoObj.code,
        label: promoObj.label || promoObj.code || 'Promoción',
        type: promoObj.type,
        value: Number(promoObj.value) || 0,
        discountCents: 0,
        grantsFreeDelivery: false,
        freeItemNote: '',
        minMissingCents: minMissingCents,
      };
    }

    var discountCents = 0;
    var grantsFreeDelivery = false;
    var freeItemNote = '';

    if (promoObj.type === 'PERCENT') {
      discountCents = Math.min(
        subtotalCents,
        Math.round((subtotalCents * Math.max(0, Number(promoObj.value) || 0)) / 100),
      );
    } else if (promoObj.type === 'FIXED_CENTS') {
      discountCents = Math.min(subtotalCents, Math.max(0, Number(promoObj.value) || 0));
    } else if (promoObj.type === 'FREE_DELIVERY') {
      grantsFreeDelivery = true;
      discountCents = Math.max(0, Number(rawDeliveryFeeCents) || 0);
    } else if (promoObj.type === 'FREE_ITEM') {
      freeItemNote = promoObj.label || 'Cortesía';
    }

    return {
      hasPromo: true,
      source: 'coupon',
      codeOrLabel: promoObj.code,
      label: promoObj.label || promoObj.code || 'Promoción',
      type: promoObj.type,
      value: Number(promoObj.value) || 0,
      discountCents: discountCents,
      grantsFreeDelivery: grantsFreeDelivery,
      freeItemNote: freeItemNote,
      minMissingCents: 0,
    };
  }

  function canonicalizeWhatsappOrderBody(rawText) {
    var rawLines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
    var kept = [];
    for (var i = 0; i < rawLines.length; i += 1) {
      var clean = rawLines[i]
        .replace(/\*/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!clean) continue;
      if (/^[-─_]{3,}$/.test(clean)) continue;
      if (/^Ref:\s*#[A-Z0-9_-]+\s*[·•\-]\s*[A-Z0-9]{4,10}$/i.test(clean)) break;
      if (/^C[oó]digo de sistema/i.test(clean)) break;
      if (/^\[POS:/i.test(clean)) break;
      kept.push(clean.normalize('NFC').toLowerCase());
    }
    return kept.join('\n');
  }

  function computeWhatsappOrderSignature(rawText) {
    var canonical = canonicalizeWhatsappOrderBody(rawText);
    var h1 = 0x811c9dc5;
    var h2 = 0x01000193;
    for (var i = 0; i < canonical.length; i += 1) {
      var ch = canonical.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= ch ^ ((i + 1) & 0xff);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    var p1 = (h1 >>> 0).toString(36).toUpperCase().padStart(3, '0').slice(-3);
    var p2 = (h2 >>> 0).toString(36).toUpperCase().padStart(3, '0').slice(-3);
    return p1 + p2;
  }

  function parseCoordsFromGpsUrl(url) {
    var match = String(url || '').match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (!match) return null;
    var lat = Number.parseFloat(match[1]);
    var lng = Number.parseFloat(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat: lat, lng: lng };
  }

  function loadLeafletAssets() {
    if (window.L && typeof window.L.map === 'function') {
      return Promise.resolve(window.L);
    }
    if (state.mapPicker.loadingPromise) {
      return state.mapPicker.loadingPromise;
    }
    state.mapPicker.loadingPromise = new Promise(function (resolve, reject) {
      if (!document.getElementById('leaflet-css-cdn')) {
        var link = document.createElement('link');
        link.id = 'leaflet-css-cdn';
        link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }
      var script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
      script.async = true;
      script.onload = function () {
        if (window.L && typeof window.L.map === 'function') {
          state.mapPicker.loaded = true;
          resolve(window.L);
        } else {
          state.mapPicker.loadingPromise = null;
          reject(new Error('Leaflet failed to initialize'));
        }
      };
      script.onerror = function () {
        state.mapPicker.loadingPromise = null;
        reject(new Error('No se pudo cargar el mapa'));
      };
      document.head.appendChild(script);
    });
    return state.mapPicker.loadingPromise;
  }

  function updateMapCoordsDisplay(lat, lng) {
    state.mapPicker.lat = Number(lat);
    state.mapPicker.lng = Number(lng);
    if (els.mapCoords) {
      els.mapCoords.textContent =
        'Pin fijado en: ' +
        state.mapPicker.lat.toFixed(6) +
        ', ' +
        state.mapPicker.lng.toFixed(6);
    }
  }

  function locateUserOnMap(showErrors) {
    if (!navigator.geolocation) {
      if (showErrors) showToast('Tu navegador no soporta GPS');
      return;
    }
    if (els.mapGpsLocateBtn) {
      els.mapGpsLocateBtn.disabled = true;
    }
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        if (els.mapGpsLocateBtn) els.mapGpsLocateBtn.disabled = false;
        var lat = Number(pos.coords.latitude);
        var lng = Number(pos.coords.longitude);
        updateMapCoordsDisplay(lat, lng);
        if (state.mapPicker.instance) {
          state.mapPicker.instance.setView([lat, lng], 17, { animate: true });
        }
      },
      function () {
        if (els.mapGpsLocateBtn) els.mapGpsLocateBtn.disabled = false;
        if (showErrors) {
          showToast('No se pudo obtener tu GPS. Mueve el mapa manualmente.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function openMapPickerModal(autoLocateIfEmpty) {
    if (!els.mapPickerModal || !els.mapCanvas) return;
    var store = (state.snapshot && state.snapshot.store) || {};
    var existingCoords = parseCoordsFromGpsUrl(state.checkoutForm.gpsUrl);
    var defaultLat = existingCoords
      ? existingCoords.lat
      : typeof store.storeLat === 'number' && Number.isFinite(store.storeLat)
        ? store.storeLat
        : 27.0706;
    var defaultLng = existingCoords
      ? existingCoords.lng
      : typeof store.storeLng === 'number' && Number.isFinite(store.storeLng)
        ? store.storeLng
        : -109.4437;

    els.mapPickerModal.classList.remove('hidden');
    if (els.mapCoords) els.mapCoords.textContent = 'Cargando mapa interactivo...';

    loadLeafletAssets()
      .then(function (L) {
        if (!state.mapPicker.instance) {
          var map = L.map(els.mapCanvas, {
            center: [defaultLat, defaultLng],
            zoom: existingCoords ? 17 : 14,
            zoomControl: true,
          });
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19,
          }).addTo(map);
          map.on('move', function () {
            var c = map.getCenter();
            updateMapCoordsDisplay(c.lat, c.lng);
          });
          map.on('movestart', function () {
            var pin = els.mapPickerModal && els.mapPickerModal.querySelector('.map-center-pin');
            if (pin) pin.classList.add('dragging');
          });
          map.on('moveend', function () {
            var pin = els.mapPickerModal && els.mapPickerModal.querySelector('.map-center-pin');
            if (pin) pin.classList.remove('dragging');
            var c = map.getCenter();
            updateMapCoordsDisplay(c.lat, c.lng);
          });
          state.mapPicker.instance = map;
        } else {
          state.mapPicker.instance.setView([defaultLat, defaultLng], existingCoords ? 17 : 15);
        }

        updateMapCoordsDisplay(defaultLat, defaultLng);
        setTimeout(function () {
          if (state.mapPicker.instance) {
            state.mapPicker.instance.invalidateSize();
          }
        }, 120);

        if (autoLocateIfEmpty && !existingCoords) {
          locateUserOnMap(false);
        }
      })
      .catch(function () {
        els.mapPickerModal.classList.add('hidden');
        if (!navigator.geolocation) {
          showToast('No se pudo cargar el mapa ni acceder al GPS.');
          return;
        }
        state.checkoutForm.gpsLoading = true;
        renderCartModal();
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            var lat = Number(pos.coords.latitude).toFixed(6);
            var lng = Number(pos.coords.longitude).toFixed(6);
            state.checkoutForm.gpsUrl = 'https://maps.google.com/?q=' + lat + ',' + lng;
            state.checkoutForm.gpsLoading = false;
            renderCartModal();
            showToast('Ubicación GPS adjunta al pedido');
          },
          function () {
            state.checkoutForm.gpsLoading = false;
            renderCartModal();
            showToast('No se pudo obtener tu ubicación. Revisa los permisos.');
          },
          { enableHighAccuracy: true, timeout: 10000 },
        );
      });
  }

  function closeMapPickerModal() {
    if (els.mapPickerModal) {
      els.mapPickerModal.classList.add('hidden');
    }
  }

  function buildPosImportPayload(orderRef, form, cartItems, deliverySummary, promoSummary) {
    var customer = { n: form.customerName.trim() };
    var phoneDigits = String(form.customerPhone || '').replace(/\D/g, '').slice(0, 15);
    if (phoneDigits) customer.t = phoneDigits;
    if (form.orderType === 'delivery' && form.address.trim()) {
      customer.d = form.address.trim();
      if (form.references.trim()) customer.ref = form.references.trim();
    }

    var compactItems = cartItems.map(function (item) {
      var entry = {
        p: item.productId,
        v: item.variantId,
        q: Math.max(1, Number(item.quantity) || 1),
      };
      if (item.comboConfig && typeof item.comboConfig === 'object') {
        var slotKeys = Object.keys(item.comboConfig);
        if (slotKeys.length > 0) {
          entry.c = slotKeys.map(function (slotId) {
            var sd = item.comboConfig[slotId];
            var isGrouped = sd.mode === 'GROUPED_IDENTICAL';
            var pieces = isGrouped ? [sd.groupedPiece] : sd.individualPieces || [];
            return {
              s: slotId,
              k: isGrouped ? 'g' : 'i',
              x: pieces.map(function (pc) {
                var modIds = [];
                if (pc && pc.selections && typeof pc.selections === 'object') {
                  Object.keys(pc.selections).forEach(function (gid) {
                    (pc.selections[gid] || []).forEach(function (oid) {
                      if (modIds.indexOf(oid) === -1) modIds.push(oid);
                    });
                  });
                }
                var out = { v: pc.variantId };
                if (modIds.length > 0) out.m = modIds;
                return out;
              }),
            };
          });
        }
      } else if (Array.isArray(item.modifiers) && item.modifiers.length > 0) {
        entry.m = item.modifiers
          .map(function (m) {
            return m.optionId;
          })
          .filter(Boolean);
      }
      if (item.note && item.note.trim()) {
        entry.n = item.note.trim();
      }
      return entry;
    });

    var payload = {
      v: 1,
      r: orderRef,
      o: form.orderType || 'takeout',
      c: customer,
      i: compactItems,
    };
    if (form.orderType === 'table' && form.tableNumber.trim()) {
      payload.tb = form.tableNumber.trim();
    }
    if (form.paymentMethod) {
      payload.p = form.paymentMethod;
    }
    if (form.paymentMethod === 'efectivo' && form.cashChangeFor) {
      payload.ch = form.cashChangeFor;
    }
    if (form.scheduleMode === 'scheduled' && form.scheduledSlot) {
      payload.sch = form.scheduledSlot;
    }
    if (form.orderType === 'delivery') {
      if (deliverySummary && deliverySummary.zone) {
        payload.z = deliverySummary.zone.name;
        payload.df = deliverySummary.feeCents;
      }
      if (form.gpsUrl) {
        payload.gps = form.gpsUrl;
      }
    }
    if (promoSummary && promoSummary.hasPromo && promoSummary.minMissingCents === 0) {
      var pType =
        promoSummary.type === 'PERCENT'
          ? 'pct'
          : promoSummary.type === 'FIXED_CENTS'
            ? 'fix'
            : promoSummary.type === 'FREE_DELIVERY'
              ? 'fd'
              : 'fi';
      payload.pr = {
        k: promoSummary.source === 'wheel' ? 'w' : 'c',
        cd: promoSummary.codeOrLabel,
        t: pType,
        v: promoSummary.value,
        d: promoSummary.discountCents,
      };
    }
    if (form.notes && form.notes.trim()) {
      payload.nt = form.notes.trim();
    }
    return payload;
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
      // Ignore storage failures.
    }
  }

  function isCartEnabled() {
    var store = state.snapshot && state.snapshot.store;
    if (!store || !store.enableWhatsappCart) return false;
    if (state.mesa && store.allowTableWhatsappOrders !== true) {
      return false;
    }
    return true;
  }

  // =========================================================================
  // Snapshot Loading & Theme Application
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

  function sanitizeThemeHex(raw) {
    if (typeof raw !== 'string') return '';
    var trimmed = raw.trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)
      ? trimmed.toUpperCase()
      : '';
  }

  function isHexDark(hex) {
    if (!hex) return false;
    var clean = hex.replace(/^#/, '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (!/^[0-9a-f]{6}$/i.test(clean)) return false;
    var r = parseInt(clean.slice(0, 2), 16);
    var g = parseInt(clean.slice(2, 4), 16);
    var b = parseInt(clean.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 145;
  }

  function applyCustomSurfaceOverrides(store) {
    var rootStyle = document.documentElement.style;
    var tc = (store && store.themeCustom) || null;
    var customBg = sanitizeThemeHex(tc && tc.bgColor);
    var customSurface = sanitizeThemeHex(tc && tc.surfaceColor);
    var activeTheme = document.documentElement.getAttribute('data-theme') || 'light';

    // Respect manual dark/light toggle if visitor chose the opposite brightness of custom bg
    var bgMatchesTheme =
      !customBg || (activeTheme === 'dark') === isHexDark(customBg);
    var surfaceMatchesTheme =
      !customSurface || (activeTheme === 'dark') === isHexDark(customSurface);

    if (customBg && bgMatchesTheme) {
      rootStyle.setProperty('--bg', customBg);
    } else {
      rootStyle.removeProperty('--bg');
    }

    if (customSurface && surfaceMatchesTheme) {
      rootStyle.setProperty('--surface', customSurface);
      var darkSurf = isHexDark(customSurface);
      rootStyle.setProperty('--ink', darkSurf ? '#f5f5f3' : '#18181b');
      rootStyle.setProperty('--ink-secondary', darkSurf ? '#c4c7d0' : '#52525b');
      rootStyle.setProperty('--ink-muted', darkSurf ? '#8b91a0' : '#71717a');
      rootStyle.setProperty(
        '--border',
        darkSurf ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 24, 27, 0.11)',
      );
      rootStyle.setProperty(
        '--border-strong',
        darkSurf ? 'rgba(255, 255, 255, 0.24)' : 'rgba(24, 24, 27, 0.2)',
      );
      rootStyle.setProperty(
        '--surface-alt',
        darkSurf
          ? 'color-mix(in srgb, ' + customSurface + ' 88%, #ffffff)'
          : 'color-mix(in srgb, ' + customSurface + ' 94%, #000000)',
      );
    } else {
      rootStyle.removeProperty('--surface');
      rootStyle.removeProperty('--surface-alt');
      rootStyle.removeProperty('--ink');
      rootStyle.removeProperty('--ink-secondary');
      rootStyle.removeProperty('--ink-muted');
      rootStyle.removeProperty('--border');
      rootStyle.removeProperty('--border-strong');
    }
  }

  function applyThemeFromStore(store) {
    var root = document.documentElement;
    var rootStyle = root.style;
    var preset = store && store.themePreset ? store.themePreset : 'BISTRO_LIGHT';
    var tc = (store && store.themeCustom) || null;
    root.setAttribute('data-preset', preset);

    var customPrimary =
      sanitizeThemeHex(tc && tc.primaryColor) ||
      sanitizeThemeHex(store && store.customPrimaryColor);
    var customAccent = sanitizeThemeHex(tc && tc.accentColor);
    var customBg = sanitizeThemeHex(tc && tc.bgColor);

    if (customPrimary) {
      rootStyle.setProperty('--primary', customPrimary);
      rootStyle.setProperty('--primary-hover', customPrimary);
      rootStyle.setProperty(
        '--primary-soft',
        'color-mix(in srgb, ' + customPrimary + ' 13%, transparent)',
      );
      rootStyle.setProperty(
        '--primary-contrast',
        isHexDark(customPrimary) ? '#ffffff' : '#111113',
      );
      var metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', customPrimary);
    } else {
      rootStyle.removeProperty('--primary');
      rootStyle.removeProperty('--primary-hover');
      rootStyle.removeProperty('--primary-soft');
      rootStyle.removeProperty('--primary-contrast');
    }

    if (customAccent) {
      rootStyle.setProperty('--accent', customAccent);
      rootStyle.setProperty(
        '--accent-soft',
        'color-mix(in srgb, ' + customAccent + ' 14%, transparent)',
      );
    } else {
      rootStyle.removeProperty('--accent');
      rootStyle.removeProperty('--accent-soft');
    }

    var radiusPreset = tc && tc.borderRadiusPreset ? tc.borderRadiusPreset : 'ROUNDED';
    if (radiusPreset === 'SHARP') {
      rootStyle.setProperty('--radius-sm', '4px');
      rootStyle.setProperty('--radius-md', '8px');
      rootStyle.setProperty('--radius-lg', '12px');
    } else if (radiusPreset === 'PILL') {
      rootStyle.setProperty('--radius-sm', '14px');
      rootStyle.setProperty('--radius-md', '22px');
      rootStyle.setProperty('--radius-lg', '28px');
    } else {
      rootStyle.removeProperty('--radius-sm');
      rootStyle.removeProperty('--radius-md');
      rootStyle.removeProperty('--radius-lg');
    }

    var cardStyle = tc && tc.cardStyle ? tc.cardStyle : 'ELEVATED';
    if (cardStyle === 'OUTLINED' || cardStyle === 'SOFT') {
      root.setAttribute('data-card-style', cardStyle);
    } else {
      root.removeAttribute('data-card-style');
    }

    var saved = null;
    try {
      saved = localStorage.getItem('cocina_menu_theme');
    } catch (_err) {
      saved = null;
    }
    if (saved === 'light' || saved === 'dark') {
      root.setAttribute('data-theme', saved);
    } else {
      var defaultDark = customBg
        ? isHexDark(customBg)
        : preset === 'NOCTURNE_DARK';
      root.setAttribute('data-theme', defaultDark ? 'dark' : 'light');
    }

    applyCustomSurfaceOverrides(store);
  }

  function setLayoutMode(mode) {
    state.layoutMode = mode === 'GRID' ? 'GRID' : 'LIST';
    if (els.layoutListBtn) {
      els.layoutListBtn.classList.toggle('active', state.layoutMode === 'LIST');
    }
    if (els.layoutGridBtn) {
      els.layoutGridBtn.classList.toggle('active', state.layoutMode === 'GRID');
    }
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

    var savedProfile = loadSavedCustomerProfile();
    if (savedProfile) {
      if (!state.checkoutForm.customerName && savedProfile.customerName) {
        state.checkoutForm.customerName = savedProfile.customerName;
      }
      if (!state.checkoutForm.customerPhone && savedProfile.customerPhone) {
        state.checkoutForm.customerPhone = savedProfile.customerPhone;
      }
      if (!state.checkoutForm.address && savedProfile.address) {
        state.checkoutForm.address = savedProfile.address;
      }
      if (!state.checkoutForm.references && savedProfile.references) {
        state.checkoutForm.references = savedProfile.references;
      }
      if (!state.checkoutForm.deliveryZoneId && savedProfile.deliveryZoneId) {
        state.checkoutForm.deliveryZoneId = savedProfile.deliveryZoneId;
      }
      if (!state.checkoutForm.gpsUrl && savedProfile.gpsUrl) {
        state.checkoutForm.gpsUrl = savedProfile.gpsUrl;
      }
      if (
        savedProfile.paymentMethod === 'efectivo' ||
        savedProfile.paymentMethod === 'tarjeta' ||
        savedProfile.paymentMethod === 'transferencia'
      ) {
        state.checkoutForm.paymentMethod = savedProfile.paymentMethod;
      }
    }

    applyThemeFromStore(snapshot.store);
    setLayoutMode(snapshot.store && snapshot.store.layoutMode ? snapshot.store.layoutMode : 'LIST');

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

    renderPromoTicker();
    renderHero();
    renderCategoryBar();
    renderRepeatOrderBanner();
    renderFeaturedPromo();
    renderCombosSpotlight();
    renderCatalog();
    renderCartBar();
  }

  function getProductGallery(product) {
    if (!product) return [];
    var urls = [];
    var primary = sanitizeImageUrl(product.imageUrl);
    if (primary) urls.push(primary);
    if (Array.isArray(product.galleryUrls)) {
      product.galleryUrls.forEach(function (raw) {
        var clean = sanitizeImageUrl(raw);
        if (clean && urls.indexOf(clean) === -1) {
          urls.push(clean);
        }
      });
    }
    // For combo products without manual extra gallery, include distinct slot item photos
    if (
      urls.length === 1 &&
      product.productType === 'COMBO' &&
      Array.isArray(product.comboSlots)
    ) {
      product.comboSlots.forEach(function (slot) {
        (slot.options || []).forEach(function (opt) {
          if (urls.length >= 5) return;
          var optImg = sanitizeImageUrl(opt.imageUrl);
          if (optImg && urls.indexOf(optImg) === -1) {
            urls.push(optImg);
          }
        });
      });
    }
    return urls.slice(0, 6);
  }

  function renderPromoTicker() {
    if (!els.promoTicker || !els.promoTickerTrack) return;
    var store = (state.snapshot && state.snapshot.store) || {};
    var items = [];

    if (store.promoBannerText && store.promoBannerText.trim()) {
      items.push({ icon: 'flame', text: store.promoBannerText.trim() });
    }
    if (
      store.allowDeliveryOrders &&
      getStoreDeliveryFeeMode(store) !== 'EXTERNAL_COURIER' &&
      typeof store.freeDeliveryOverCents === 'number' &&
      store.freeDeliveryOverCents > 0
    ) {
      items.push({
        icon: 'bike',
        text: 'Envío GRATIS en pedidos desde ' + formatCents(store.freeDeliveryOverCents),
      });
    }
    var activeCoupons = Array.isArray(store.coupons)
      ? store.coupons.filter(function (c) {
          return c && c.active !== false && c.code;
        })
      : [];
    if (activeCoupons.length > 0) {
      items.push({
        icon: 'tag',
        text: 'Cupón ' + activeCoupons[0].code + ': ' + (activeCoupons[0].label || 'Descuento activo'),
      });
    }
    var liveSchedule = evaluateStoreSchedule(store);
    if (liveSchedule.hasSchedule) {
      var alreadyHasWait =
        liveSchedule.waitLabel &&
        liveSchedule.statusLabel.indexOf(liveSchedule.waitLabel) !== -1;
      items.push({
        icon: 'clock',
        text:
          liveSchedule.statusLabel +
          (liveSchedule.waitLabel && liveSchedule.isOpenNow && !alreadyHasWait
            ? ' · Entrega estimada ' + liveSchedule.waitLabel
            : ''),
      });
    }
    if (isCartEnabled()) {
      items.push({
        icon: 'whatsapp',
        text: 'Pide rápido y directo por WhatsApp · Sin comisiones',
      });
    }

    if (items.length === 0) {
      els.promoTicker.classList.add('hidden');
      return;
    }

    var renderGroup = function () {
      return (
        '<div class="promo-ticker-group">' +
        items
          .map(function (it) {
            var ic =
              it.icon === 'bike'
                ? ICONS.bike(14)
                : it.icon === 'tag'
                  ? ICONS.tag(14)
                  : it.icon === 'clock'
                    ? ICONS.clock(14)
                    : it.icon === 'whatsapp'
                      ? ICONS.whatsapp(14)
                      : ICONS.sparkles(14);
            return (
              '<span class="promo-ticker-item">' +
              '<span class="promo-ticker-icon" aria-hidden="true">' +
              ic +
              '</span>' +
              '<span>' +
              escapeHtml(it.text) +
              '</span>' +
              '<span class="promo-ticker-sep" aria-hidden="true">•</span>' +
              '</span>'
            );
          })
          .join('') +
        '</div>'
      );
    };

    var groupHtml = renderGroup();
    els.promoTickerTrack.innerHTML = groupHtml + groupHtml;
    els.promoTicker.classList.remove('hidden');
  }

  function renderLightbox() {
    var lb = state.lightbox;
    if (!els.lightboxModal || !lb.open || lb.images.length === 0) return;
    var safeIdx = Math.max(0, Math.min(lb.images.length - 1, lb.index));
    lb.index = safeIdx;
    var hasMultiple = lb.images.length > 1;

    if (els.lightboxImg) {
      els.lightboxImg.src = lb.images[safeIdx];
      els.lightboxImg.alt = lb.title || 'Foto del producto';
      els.lightboxImg.classList.toggle('zoomed', Boolean(lb.zoomed));
    }
    if (els.lightboxTitle) {
      els.lightboxTitle.textContent = lb.title || '';
    }
    if (els.lightboxMeta) {
      var metaParts = [];
      if (lb.priceText) metaParts.push(lb.priceText);
      if (hasMultiple) metaParts.push((safeIdx + 1) + ' / ' + lb.images.length);
      els.lightboxMeta.textContent = metaParts.join(' · ');
    }
    if (els.lightboxPrev) els.lightboxPrev.classList.toggle('hidden', !hasMultiple);
    if (els.lightboxNext) els.lightboxNext.classList.toggle('hidden', !hasMultiple);
    if (els.lightboxThumbs) {
      if (hasMultiple) {
        els.lightboxThumbs.innerHTML = lb.images
          .map(function (url, idx) {
            return (
              '<button type="button" class="lightbox-thumb' +
              (idx === safeIdx ? ' active' : '') +
              '" data-lb-index="' +
              idx +
              '" aria-label="Ver foto ' +
              (idx + 1) +
              '">' +
              '<img src="' +
              escapeHtml(url) +
              '" alt="" />' +
              '</button>'
            );
          })
          .join('');
        els.lightboxThumbs.classList.remove('hidden');
      } else {
        els.lightboxThumbs.innerHTML = '';
        els.lightboxThumbs.classList.add('hidden');
      }
    }
  }

  function openLightbox(images, startIndex, title, priceText) {
    if (!els.lightboxModal || !Array.isArray(images) || images.length === 0) return;
    state.lightbox.open = true;
    state.lightbox.images = images.slice();
    state.lightbox.index = Math.max(0, Math.min(images.length - 1, Number(startIndex) || 0));
    state.lightbox.title = title || '';
    state.lightbox.priceText = priceText || '';
    state.lightbox.zoomed = false;
    renderLightbox();
    els.lightboxModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeLightbox() {
    if (!els.lightboxModal) return;
    state.lightbox.open = false;
    state.lightbox.zoomed = false;
    els.lightboxModal.classList.add('hidden');
    var otherModalOpen =
      (els.productModal && !els.productModal.classList.contains('hidden')) ||
      (els.cartModal && !els.cartModal.classList.contains('hidden'));
    if (!otherModalOpen) {
      document.body.classList.remove('modal-open');
    }
  }

  function stepLightbox(delta) {
    if (!state.lightbox.open || state.lightbox.images.length <= 1) return;
    var len = state.lightbox.images.length;
    state.lightbox.index = (state.lightbox.index + delta + len) % len;
    state.lightbox.zoomed = false;
    renderLightbox();
    if (state.modalDraft && state.activeProduct) {
      state.modalDraft.galleryIndex = state.lightbox.index;
      renderProductModal();
    }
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
  // Rendering: Hero, Social Bar, Combos Spotlight, Categories, Catalog
  // =========================================================================

  function pickHeroCoverImage() {
    var store = state.snapshot.store;
    var explicitBanner = sanitizeImageUrl(store && store.heroBannerUrl);
    if (explicitBanner) return explicitBanner;

    var products = state.snapshot.products || [];
    for (var i = 0; i < products.length; i += 1) {
      if (products[i].productType === 'COMBO') {
        var comboImg = sanitizeImageUrl(products[i].imageUrl);
        if (comboImg) return comboImg;
      }
    }
    for (var j = 0; j < products.length; j += 1) {
      var prodImg = sanitizeImageUrl(products[j].imageUrl);
      if (prodImg) return prodImg;
    }
    return '';
  }

  function renderHero() {
    var store = state.snapshot.store;
    var titleText = store.branchName ? store.name + ' · ' + store.branchName : store.name;
    document.title = titleText + ' — Menú digital';
    els.topbarTitle.textContent = store.name;
    els.storeName.textContent = store.name;

    var coverUrl = pickHeroCoverImage();
    if (els.heroCover) {
      if (coverUrl) {
        els.heroCover.style.backgroundImage = 'url("' + coverUrl.replace(/"/g, '\\"') + '")';
      } else {
        els.heroCover.style.backgroundImage = '';
      }
    }

    if (store.branchName) {
      els.storeBranch.textContent = store.branchName;
      els.storeBranch.classList.remove('hidden');
    } else {
      els.storeBranch.classList.add('hidden');
    }

    if (state.mesa) {
      els.mesaPill.textContent = 'Mesa: ' + state.mesa;
      els.mesaPill.classList.remove('hidden');
      if (els.topbarMesaChip) {
        els.topbarMesaChip.textContent = state.mesa;
        els.topbarMesaChip.classList.remove('hidden');
      }
    } else {
      els.mesaPill.classList.add('hidden');
      if (els.topbarMesaChip) {
        els.topbarMesaChip.classList.add('hidden');
      }
    }

    var safeLogo = sanitizeImageUrl(store.logoUrl);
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

    var liveSchedule = evaluateStoreSchedule(store);
    var metaItems = [];
    if (liveSchedule.hasSchedule) {
      metaItems.push(
        '<span class="store-status-pill ' +
          (liveSchedule.isOpenNow ? 'open' : 'closed') +
          '"><span class="status-dot ' +
          (liveSchedule.isOpenNow ? '' : 'closed') +
          '" aria-hidden="true"></span>' +
          escapeHtml(liveSchedule.statusLabel) +
          '</span>',
      );
    }
    if (store.businessHours) {
      metaItems.push(
        '<span class="store-meta-item">' +
          ICONS.clock(14) +
          '<span>' +
          escapeHtml(store.businessHours) +
          '</span></span>',
      );
    }
    if (store.address) {
      metaItems.push(
        '<span class="store-meta-item">' +
          ICONS.mapPin(14) +
          '<span>' +
          escapeHtml(store.address) +
          '</span></span>',
      );
    }
    if (store.phone) {
      var telHref = 'tel:' + store.phone.replace(/[^+\d]/g, '');
      metaItems.push(
        '<span class="store-meta-item">' +
          ICONS.phone(14) +
          '<a href="' +
          escapeHtml(telHref) +
          '">' +
          escapeHtml(store.phone) +
          '</a></span>',
      );
    }
    els.storeMeta.innerHTML = metaItems.join('');

    var isReadonlyTable = Boolean(state.mesa && !isCartEnabled());
    if (els.tableReadonlyHint) {
      els.tableReadonlyHint.classList.toggle('hidden', !isReadonlyTable);
    }

    // Compact Social & Quick Contact Bar (replaces redundant large WhatsApp CTA without items)
    var socialLinks = [];
    var waDigits = String(store.whatsappPhone || '').replace(/\D/g, '');
    if (waDigits && !isReadonlyTable) {
      var waMsg = encodeURIComponent(
        'Hola ' + (store.name || '') + ', tengo una consulta sobre su menú.',
      );
      socialLinks.push(
        '<a class="social-chip social-chip-wa" href="https://wa.me/' +
          escapeHtml(waDigits) +
          '?text=' +
          waMsg +
          '" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="Escribir por WhatsApp">' +
          ICONS.whatsapp(16) +
          '<span>WhatsApp</span></a>',
      );
    }
    var igUrl = sanitizeHttpUrl(store.instagramUrl);
    if (igUrl) {
      socialLinks.push(
        '<a class="social-chip social-chip-ig social-chip-icon-only" href="' +
          escapeHtml(igUrl) +
          '" target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram">' +
          ICONS.instagram(17) +
          '</a>',
      );
    }
    var fbUrl = sanitizeHttpUrl(store.facebookUrl);
    if (fbUrl) {
      socialLinks.push(
        '<a class="social-chip social-chip-fb social-chip-icon-only" href="' +
          escapeHtml(fbUrl) +
          '" target="_blank" rel="noopener noreferrer" aria-label="Facebook" title="Facebook">' +
          ICONS.facebook(17) +
          '</a>',
      );
    }
    var ttUrl = sanitizeHttpUrl(store.tiktokUrl);
    if (ttUrl) {
      socialLinks.push(
        '<a class="social-chip social-chip-tt social-chip-icon-only" href="' +
          escapeHtml(ttUrl) +
          '" target="_blank" rel="noopener noreferrer" aria-label="TikTok" title="TikTok">' +
          ICONS.tiktok(17) +
          '</a>',
      );
    }
    var safeReviewsUrl = sanitizeHttpUrl(store.googleReviewsUrl);
    if (safeReviewsUrl) {
      socialLinks.push(
        '<a class="social-chip social-chip-review" href="' +
          escapeHtml(safeReviewsUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          ICONS.star(15) +
          '<span>Reseñas</span></a>',
      );
    }

    if (els.heroSocialBar) {
      if (socialLinks.length > 0) {
        els.heroSocialBar.innerHTML = socialLinks.join('');
        els.heroSocialBar.classList.remove('hidden');
      } else {
        els.heroSocialBar.innerHTML = '';
        els.heroSocialBar.classList.add('hidden');
      }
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
        '" data-category-id="ALL">Todos (' +
        products.length +
        ')</button>',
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

  function renderRepeatOrderBanner() {
    if (!els.repeatOrderSection) return;
    if (
      !isCartEnabled() ||
      state.cart.length > 0 ||
      state.selectedCategoryId !== 'ALL' ||
      state.searchQuery.trim().length > 0
    ) {
      els.repeatOrderSection.classList.add('hidden');
      return;
    }

    var restorable = getRestorableLastOrder();
    if (!restorable) {
      els.repeatOrderSection.classList.add('hidden');
      return;
    }

    var summaryNames = restorable.items
      .slice(0, 3)
      .map(function (it) {
        return (it.quantity > 1 ? it.quantity + '× ' : '') + it.productName;
      })
      .join(', ');
    if (restorable.items.length > 3) {
      summaryNames += ' +' + (restorable.items.length - 3) + ' más';
    }

    els.repeatOrderSection.innerHTML =
      '<div class="repeat-order-card">' +
      '<div class="repeat-order-copy">' +
      '<span class="repeat-order-title">¿Lo mismo de la última vez?</span>' +
      '<span class="repeat-order-sub">' +
      escapeHtml(summaryNames) +
      '</span>' +
      '</div>' +
      '<button type="button" class="btn btn-primary repeat-order-btn" id="repeat-last-order-btn">' +
      'Repetir pedido' +
      '</button>' +
      '</div>';
    els.repeatOrderSection.classList.remove('hidden');
  }

  function renderFeaturedPromo() {
    if (!els.featuredPromoSection) return;
    if (state.selectedCategoryId !== 'ALL' || state.searchQuery.trim().length > 0) {
      els.featuredPromoSection.classList.add('hidden');
      return;
    }

    var store = state.snapshot && state.snapshot.store;
    var promo = store && store.featuredPromo;
    if (!promo || !promo.enabled || !promo.productId) {
      els.featuredPromoSection.classList.add('hidden');
      return;
    }

    var product = (state.snapshot.products || []).find(function (p) {
      return p.id === promo.productId && p.isAvailable !== false;
    });
    if (!product) {
      els.featuredPromoSection.classList.add('hidden');
      return;
    }

    var imageUrl = sanitizeImageUrl(promo.imageUrl || product.imageUrl);
    var priceInfo = getProductPriceSummary(product);
    var oldPriceCents =
      typeof promo.originalPriceCents === 'number' &&
      promo.originalPriceCents > priceInfo.priceCents
        ? promo.originalPriceCents
        : null;
    var badgeLabel = (promo.badgeText || '').trim() || 'Promo';
    var cartEnabled = isCartEnabled();

    els.featuredPromoSection.innerHTML =
      '<button type="button" class="featured-promo-card" data-product-id="' +
      escapeHtml(product.id) +
      '">' +
      (imageUrl
        ? '<div class="featured-promo-media">' +
          '<img src="' +
          escapeHtml(imageUrl) +
          '" alt="' +
          escapeHtml(product.name) +
          '" loading="lazy" />' +
          '<div class="featured-promo-media-scrim"></div>' +
          '<span class="featured-promo-badge">' +
          ICONS.flame(13) +
          '<span>' +
          escapeHtml(badgeLabel) +
          '</span></span>' +
          '</div>'
        : '') +
      '<div class="featured-promo-body">' +
      '<span class="featured-promo-eyebrow">' +
      escapeHtml(imageUrl ? 'Promoción destacada' : 'Promoción · ' + badgeLabel) +
      '</span>' +
      '<h2 class="featured-promo-title">' +
      escapeHtml(product.name) +
      '</h2>' +
      (product.description
        ? '<p class="featured-promo-desc">' + escapeHtml(product.description) + '</p>'
        : '') +
      '<div class="featured-promo-footer">' +
      '<div class="featured-promo-prices">' +
      (oldPriceCents
        ? '<span class="featured-promo-old-price">' +
          escapeHtml(formatCents(oldPriceCents)) +
          '</span>'
        : '') +
      '<span class="featured-promo-new-price">' +
      escapeHtml(formatCents(priceInfo.priceCents)) +
      '</span>' +
      '</div>' +
      '<span class="featured-promo-cta">' +
      escapeHtml(cartEnabled ? 'Aprovechar promo' : 'Ver promoción') +
      '</span>' +
      '</div>' +
      '</div>' +
      '</button>';

    els.featuredPromoSection.classList.remove('hidden');
  }

  function renderCombosSpotlight() {
    if (!els.combosSpotlight) return;
    if (state.selectedCategoryId !== 'ALL' || state.searchQuery.trim().length > 0) {
      els.combosSpotlight.classList.add('hidden');
      return;
    }

    var featuredId =
      state.snapshot.store &&
      state.snapshot.store.featuredPromo &&
      state.snapshot.store.featuredPromo.enabled
        ? state.snapshot.store.featuredPromo.productId
        : null;

    var combos = (state.snapshot.products || []).filter(function (p) {
      return p.productType === 'COMBO' && p.isAvailable !== false && p.id !== featuredId;
    });

    if (combos.length === 0) {
      els.combosSpotlight.classList.add('hidden');
      return;
    }

    var cartEnabled = isCartEnabled();
    var cardsHtml = combos
      .map(function (combo) {
        var safeImg = sanitizeImageUrl(combo.imageUrl);
        var priceInfo = getProductPriceSummary(combo);
        var qtyInCart = cartEnabled ? getCartQuantityForProduct(combo.id) : 0;

        return (
          '<button type="button" class="combo-card" data-product-id="' +
          escapeHtml(combo.id) +
          '">' +
          (safeImg
            ? '<div class="combo-card-media">' +
              '<img src="' +
              escapeHtml(safeImg) +
              '" alt="' +
              escapeHtml(combo.name) +
              '" loading="lazy" />' +
              '<span class="combo-ribbon">COMBO</span>' +
              '</div>'
            : '') +
          '<div class="combo-card-body">' +
          '<h3 class="combo-card-name">' +
          escapeHtml(combo.name) +
          '</h3>' +
          (combo.description
            ? '<p class="combo-card-desc">' + escapeHtml(combo.description) + '</p>'
            : '') +
          '<div class="combo-card-footer">' +
          '<span class="product-price">' +
          escapeHtml(formatCents(priceInfo.priceCents)) +
          '</span>' +
          (cartEnabled
            ? '<span class="inline-add-pill' +
              (qtyInCart > 0 ? ' has-qty' : '') +
              '">' +
              (qtyInCart > 0 ? qtyInCart + ' en pedido' : '+ Pedir') +
              '</span>'
            : '<span class="product-cta-text">Ver detalle</span>') +
          '</div>' +
          '</div>' +
          '</button>'
        );
      })
      .join('');

    els.combosSpotlight.innerHTML =
      '<div class="spotlight-header">' +
      '<h2 class="spotlight-title"><span style="display:inline-flex;color:var(--accent)">' +
      ICONS.flame(19) +
      '</span><span>Combos y Promociones</span><span class="spotlight-badge">Destacados</span></h2>' +
      '</div>' +
      '<div class="combos-track">' +
      cardsHtml +
      '</div>';
    els.combosSpotlight.classList.remove('hidden');
  }

  function hasComboSlots(product) {
    return Boolean(product && Array.isArray(product.comboSlots) && product.comboSlots.length > 0);
  }

  function renderModifierPreviewChips(product) {
    if (hasComboSlots(product)) {
      var slotChips = product.comboSlots.slice(0, 3).map(function (slot) {
        var visual = getModifierVisual(slot.name, null, false, 12);
        var label =
          slot.requiredQty > 1 ? slot.requiredQty + '× ' + slot.name : slot.name;
        return (
          '<span class="mod-preview-chip" style="--chip-bg:' +
          visual.bg +
          ';--chip-border:' +
          visual.border +
          ';--chip-ink:' +
          visual.ink +
          '">' +
          visual.svg +
          '<span>' +
          escapeHtml(label) +
          '</span></span>'
        );
      });
      return slotChips.length > 0
        ? '<div class="mod-preview-chips">' + slotChips.join('') + '</div>'
        : '';
    }
    var groupIds = Array.isArray(product.modifierGroupIds) ? product.modifierGroupIds : [];
    if (groupIds.length === 0) return '';
    var chips = [];
    for (var i = 0; i < groupIds.length && chips.length < 3; i += 1) {
      var group = state.modifierGroupMap.get(groupIds[i]);
      if (!group) continue;
      var firstIcon =
        group.options && group.options[0] && group.options[0].iconName
          ? group.options[0].iconName
          : null;
      var visual = getModifierVisual(group.name, firstIcon, false, 12);
      chips.push(
        '<span class="mod-preview-chip" style="--chip-bg:' +
          visual.bg +
          ';--chip-border:' +
          visual.border +
          ';--chip-ink:' +
          visual.ink +
          '">' +
          visual.svg +
          '<span>' +
          escapeHtml(group.name) +
          '</span></span>',
      );
    }
    if (chips.length === 0) return '';
    return '<div class="mod-preview-chips">' + chips.join('') + '</div>';
  }

  function renderProductListCardHtml(product, categoryColor) {
    var priceInfo = getProductPriceSummary(product);
    var safeImage = sanitizeImageUrl(product.imageUrl);
    var accentColor = sanitizeColor(categoryColor || product.tileColor, '#0F4C5C');
    var available = product.isAvailable !== false;
    var cartEnabled = isCartEnabled();
    var qtyInCart = cartEnabled ? getCartQuantityForProduct(product.id) : 0;
    var isCombo = product.productType === 'COMBO';
    var galleryCount = getProductGallery(product).length;

    var rightThumbHtml = '';
    if (safeImage) {
      rightThumbHtml =
        '<div class="product-row-thumb">' +
        '<img src="' +
        escapeHtml(safeImage) +
        '" alt="' +
        escapeHtml(product.name) +
        '" loading="lazy" />' +
        (galleryCount > 1
          ? '<span class="photo-count-pill" aria-label="' +
            galleryCount +
            ' fotos">' +
            galleryCount +
            ' fotos</span>'
          : '') +
        (!available
          ? '<span class="product-badge">Agotado</span>'
          : cartEnabled
            ? '<span class="quick-add-fab' +
              (qtyInCart > 0 ? ' has-qty' : '') +
              '">' +
              (qtyInCart > 0 ? qtyInCart : '+') +
              '</span>'
            : '') +
        '</div>';
    }

    var inlineActionHtml = '';
    if (!available) {
      inlineActionHtml = '<span class="product-unavailable-tag">Agotado</span>';
    } else if (!safeImage && cartEnabled) {
      inlineActionHtml =
        '<span class="inline-add-pill' +
        (qtyInCart > 0 ? ' has-qty' : '') +
        '">' +
        (qtyInCart > 0 ? qtyInCart + ' en pedido' : '+ Agregar') +
        '</span>';
    } else if (!cartEnabled && available) {
      inlineActionHtml = '<span class="product-cta-text">Ver opciones</span>';
    }

    return (
      '<button type="button" class="product-row-card' +
      (safeImage ? '' : ' no-photo') +
      (available ? '' : ' unavailable') +
      '" style="--card-accent:' +
      escapeHtml(accentColor) +
      '" data-product-id="' +
      escapeHtml(product.id) +
      '"' +
      (available ? '' : ' aria-disabled="true"') +
      '>' +
      '<div class="product-row-info">' +
      '<div class="product-title-line">' +
      '<h3 class="product-name">' +
      escapeHtml(product.name) +
      '</h3>' +
      (isCombo ? '<span class="product-combo-tag">Combo</span>' : '') +
      '</div>' +
      (product.description
        ? '<p class="product-desc">' + escapeHtml(product.description) + '</p>'
        : '') +
      renderModifierPreviewChips(product) +
      '<div class="product-footer">' +
      '<span class="product-price">' +
      (priceInfo.fromPrefix ? '<span class="product-price-prefix">Desde</span>' : '') +
      escapeHtml(formatCents(priceInfo.priceCents)) +
      '</span>' +
      inlineActionHtml +
      '</div>' +
      '</div>' +
      rightThumbHtml +
      '</button>'
    );
  }

  function renderProductGridCardHtml(product, categoryColor) {
    var priceInfo = getProductPriceSummary(product);
    var safeImage = sanitizeImageUrl(product.imageUrl);
    var accentColor = sanitizeColor(categoryColor || product.tileColor, '#0F4C5C');
    var available = product.isAvailable !== false;
    var cartEnabled = isCartEnabled();
    var qtyInCart = cartEnabled ? getCartQuantityForProduct(product.id) : 0;
    var isCombo = product.productType === 'COMBO';
    var galleryCount = getProductGallery(product).length;

    return (
      '<button type="button" class="product-grid-card' +
      (safeImage ? '' : ' no-photo') +
      (available ? '' : ' unavailable') +
      '" style="--card-accent:' +
      escapeHtml(accentColor) +
      '" data-product-id="' +
      escapeHtml(product.id) +
      '"' +
      (available ? '' : ' aria-disabled="true"') +
      '>' +
      (safeImage
        ? '<div class="product-grid-media">' +
          '<img src="' +
          escapeHtml(safeImage) +
          '" alt="' +
          escapeHtml(product.name) +
          '" loading="lazy" />' +
          (galleryCount > 1
            ? '<span class="photo-count-pill" aria-label="' +
              galleryCount +
              ' fotos">' +
              galleryCount +
              ' fotos</span>'
            : '') +
          (!available ? '<span class="product-badge">Agotado</span>' : '') +
          (available && cartEnabled
            ? '<span class="quick-add-fab' +
              (qtyInCart > 0 ? ' has-qty' : '') +
              '">' +
              (qtyInCart > 0 ? qtyInCart : '+') +
              '</span>'
            : '') +
          '</div>'
        : '') +
      '<div class="product-grid-body">' +
      '<div class="product-title-line">' +
      '<h3 class="product-name">' +
      escapeHtml(product.name) +
      '</h3>' +
      (isCombo ? '<span class="product-combo-tag">Combo</span>' : '') +
      '</div>' +
      (product.description
        ? '<p class="product-desc">' + escapeHtml(product.description) + '</p>'
        : '') +
      '<div class="product-footer">' +
      '<span class="product-price">' +
      (priceInfo.fromPrefix ? '<span class="product-price-prefix">Desde</span>' : '') +
      escapeHtml(formatCents(priceInfo.priceCents)) +
      '</span>' +
      (!available ? '<span class="product-unavailable-tag">Agotado</span>' : '') +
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
        '<p>No encontramos platillos que coincidan con tu búsqueda.</p>' +
        '</div>';
      return;
    }

    var sectionsHtml = [];
    var categoryMap = new Map();
    categories.forEach(function (cat) {
      categoryMap.set(cat.id, cat);
    });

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

    var containerClass = state.layoutMode === 'GRID' ? 'product-grid' : 'product-list';
    var renderCard =
      state.layoutMode === 'GRID' ? renderProductGridCardHtml : renderProductListCardHtml;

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
          '<span class="category-count">' +
          items.length +
          '</span>' +
          '</h2>' +
          '<div class="' +
          containerClass +
          '">' +
          items
            .map(function (item) {
              return renderCard(item, barColor);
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
          '<span>Otros platillos</span>' +
          '<span class="category-count">' +
          uncategorized.length +
          '</span>' +
          '</h2>' +
          '<div class="' +
          containerClass +
          '">' +
          uncategorized
            .map(function (item) {
              return renderCard(item, '#0F4C5C');
            })
            .join('') +
          '</div>' +
          '</section>',
      );
    }

    els.menuCatalog.innerHTML = sectionsHtml.join('');
  }

  // =========================================================================
  // Responsive Product Detail & Lucide Modifier Bottom Sheet
  // =========================================================================

  function buildInitialSelections() {
    // Public web menu intentionally starts with no pre-selected modifiers so customers
    // actively confirm their choices instead of accidentally sending unwanted defaults.
    return {};
  }

  function cloneSelectionsMap(selections) {
    var copy = {};
    if (!selections || typeof selections !== 'object') return copy;
    Object.keys(selections).forEach(function (gid) {
      if (Array.isArray(selections[gid])) {
        copy[gid] = selections[gid].slice();
      }
    });
    return copy;
  }

  function hasAnySelection(selections) {
    if (!selections || typeof selections !== 'object') return false;
    return Object.keys(selections).some(function (gid) {
      return Array.isArray(selections[gid]) && selections[gid].length > 0;
    });
  }

  function getDefaultSlotOption(slot) {
    var opts = Array.isArray(slot.options) ? slot.options : [];
    for (var i = 0; i < opts.length; i += 1) {
      if (opts[i].isDefault) return opts[i];
    }
    return opts[0] || null;
  }

  function findSlotOption(slot, optionId, variantId) {
    var opts = Array.isArray(slot.options) ? slot.options : [];
    for (var i = 0; i < opts.length; i += 1) {
      if (optionId && opts[i].id === optionId) return opts[i];
    }
    for (var j = 0; j < opts.length; j += 1) {
      if (variantId && opts[j].variantId === variantId) return opts[j];
    }
    return getDefaultSlotOption(slot);
  }

  function buildInitialComboSlotDrafts(product, savedComboConfig) {
    var drafts = {};
    if (!hasComboSlots(product)) return drafts;

    product.comboSlots.forEach(function (slot) {
      var defOpt = getDefaultSlotOption(slot);
      if (!defOpt) return;
      var requiredQty = Math.max(1, Number(slot.requiredQty) || 1);
      var allowGroup = Boolean(slot.allowGroupIdentical);
      var saved = savedComboConfig && savedComboConfig[slot.id] ? savedComboConfig[slot.id] : null;

      if (saved) {
        var mode =
          saved.mode === 'INDIVIDUAL' || !allowGroup ? 'INDIVIDUAL' : 'GROUPED_IDENTICAL';
        var savedGrouped = saved.groupedPiece || null;
        var grpOpt = findSlotOption(
          slot,
          savedGrouped && savedGrouped.optionId,
          savedGrouped && savedGrouped.variantId,
        );
        var groupedPiece = {
          optionId: grpOpt.id,
          variantId: grpOpt.variantId,
          selections: cloneSelectionsMap(savedGrouped && savedGrouped.selections),
        };

        var savedIndiv = Array.isArray(saved.individualPieces) ? saved.individualPieces : [];
        var individualPieces = [];
        for (var i = 0; i < requiredQty; i += 1) {
          var src = savedIndiv[i] || savedGrouped || null;
          var pOpt = findSlotOption(slot, src && src.optionId, src && src.variantId);
          individualPieces.push({
            optionId: pOpt.id,
            variantId: pOpt.variantId,
            selections: cloneSelectionsMap(src && src.selections),
          });
        }

        drafts[slot.id] = {
          mode: mode,
          activePieceIndex: 0,
          groupedPiece: groupedPiece,
          individualPieces: individualPieces,
        };
        return;
      }

      var pieces = [];
      for (var k = 0; k < requiredQty; k += 1) {
        pieces.push({
          optionId: defOpt.id,
          variantId: defOpt.variantId,
          selections: {},
        });
      }
      drafts[slot.id] = {
        mode: allowGroup ? 'GROUPED_IDENTICAL' : 'INDIVIDUAL',
        activePieceIndex: 0,
        groupedPiece: {
          optionId: defOpt.id,
          variantId: defOpt.variantId,
          selections: {},
        },
        individualPieces: pieces,
      };
    });

    return drafts;
  }

  function cloneComboSlotDrafts(slotDrafts) {
    var result = {};
    if (!slotDrafts) return result;
    Object.keys(slotDrafts).forEach(function (slotId) {
      var sd = slotDrafts[slotId];
      if (!sd) return;
      result[slotId] = {
        mode: sd.mode,
        activePieceIndex: 0,
        groupedPiece: {
          optionId: sd.groupedPiece.optionId,
          variantId: sd.groupedPiece.variantId,
          selections: cloneSelectionsMap(sd.groupedPiece.selections),
        },
        individualPieces: (sd.individualPieces || []).map(function (p) {
          return {
            optionId: p.optionId,
            variantId: p.variantId,
            selections: cloneSelectionsMap(p.selections),
          };
        }),
      };
    });
    return result;
  }

  function openProductModal(productId, cartLineToEdit) {
    var product = (state.snapshot.products || []).find(function (p) {
      return p.id === productId;
    });
    if (!product || product.isAvailable === false) return;

    var defaultVariant = getDefaultVariant(product);
    var initialSelections = buildInitialSelections(product);
    var initialVariantId = defaultVariant.id;
    var initialQty = 1;
    var initialNote = '';
    var editingCartLineId = null;
    var savedComboConfig = null;

    if (cartLineToEdit) {
      editingCartLineId = cartLineToEdit.id;
      initialVariantId = cartLineToEdit.variantId || defaultVariant.id;
      initialQty = Math.max(1, Number(cartLineToEdit.quantity) || 1);
      initialNote = cartLineToEdit.note || '';
      savedComboConfig = cartLineToEdit.comboConfig || null;
      initialSelections = {};
      (cartLineToEdit.modifiers || []).forEach(function (mod) {
        if (!mod || !mod.optionId) return;
        var resolvedGroupId = mod.groupId || null;
        if (!resolvedGroupId) {
          state.modifierGroupMap.forEach(function (grp, grpId) {
            if (resolvedGroupId) return;
            if (
              Array.isArray(grp.options) &&
              grp.options.some(function (opt) {
                return opt.id === mod.optionId;
              })
            ) {
              resolvedGroupId = grpId;
            }
          });
        }
        if (!resolvedGroupId) return;
        if (!Array.isArray(initialSelections[resolvedGroupId])) {
          initialSelections[resolvedGroupId] = [];
        }
        if (initialSelections[resolvedGroupId].indexOf(mod.optionId) === -1) {
          initialSelections[resolvedGroupId].push(mod.optionId);
        }
      });
    }

    state.activeProduct = product;
    state.modalDraft = {
      variantId: initialVariantId,
      selections: initialSelections,
      slotDrafts: buildInitialComboSlotDrafts(product, savedComboConfig),
      quantity: initialQty,
      note: initialNote,
      galleryIndex: 0,
      error: '',
      errorSlotId: null,
      errorGroupId: null,
      editingCartLineId: editingCartLineId,
    };

    els.cartModal.classList.add('hidden');
    renderProductModal();
    els.productModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    els.productModalBody.scrollTop = 0;
    var optionsCol = els.productModalBody.querySelector('.modal-product-options-col');
    if (optionsCol) optionsCol.scrollTop = 0;
  }

  function openCartLineEditor(lineId) {
    var line = state.cart.find(function (l) {
      return l.id === lineId;
    });
    if (!line) return;
    openProductModal(line.productId, line);
  }

  function closeModals(forceCloseAll) {
    if (!forceCloseAll && state.lightbox.open) {
      closeLightbox();
      return;
    }

    if (
      !forceCloseAll &&
      els.mapPickerModal &&
      !els.mapPickerModal.classList.contains('hidden')
    ) {
      closeMapPickerModal();
      return;
    }

    var wasEditingCartLine =
      !forceCloseAll &&
      Boolean(
        state.modalDraft &&
          state.modalDraft.editingCartLineId &&
          !els.productModal.classList.contains('hidden'),
      );

    els.productModal.classList.add('hidden');
    els.cartModal.classList.add('hidden');
    closeLightbox();
    closeMapPickerModal();
    document.body.classList.remove('modal-open');
    state.activeProduct = null;
    state.modalDraft = null;

    if (wasEditingCartLine) {
      openCartModal();
      return;
    }

    state.checkoutForm.error = '';
    state.checkoutForm.errorField = null;
    state.checkoutForm.lastWaUrl = '';
    state.checkoutForm.lastWaMessage = '';
    state.checkoutForm.lastSentCount = 0;
    state.checkoutForm.lastSentTotalCents = 0;
  }

  function getActiveModifierTreeForGroupIds(groupIds, selections) {
    var result = [];
    var visited = new Set();
    var safeSelections = selections || {};

    function visitGroup(groupId, depth) {
      if (!groupId || visited.has(groupId)) return;
      var group = state.modifierGroupMap.get(groupId);
      if (!group || !Array.isArray(group.options) || group.options.length === 0) return;

      visited.add(groupId);
      var selectedIds = Array.isArray(safeSelections[groupId]) ? safeSelections[groupId] : [];
      result.push({ group: group, depth: depth, selectedIds: selectedIds });

      group.options.forEach(function (opt) {
        if (opt.triggersGroupId && selectedIds.indexOf(opt.id) !== -1) {
          visitGroup(opt.triggersGroupId, depth + 1);
        }
      });
    }

    (groupIds || []).forEach(function (groupId) {
      visitGroup(groupId, 0);
    });

    return result;
  }

  function getActiveModifierTree(product, selections) {
    return getActiveModifierTreeForGroupIds(product.modifierGroupIds || [], selections);
  }

  function computeModifiersDeltaCents(groupIds, selections) {
    var delta = 0;
    var tree = getActiveModifierTreeForGroupIds(groupIds, selections);
    tree.forEach(function (entry) {
      entry.group.options.forEach(function (opt) {
        if (entry.selectedIds.indexOf(opt.id) !== -1) {
          delta += opt.priceDeltaCents || 0;
        }
      });
    });
    return delta;
  }

  function summarizeTreeModifiers(groupIds, selections) {
    var tree = getActiveModifierTreeForGroupIds(groupIds, selections);
    var names = [];
    tree.forEach(function (entry) {
      entry.group.options.forEach(function (opt) {
        if (entry.selectedIds.indexOf(opt.id) !== -1) {
          names.push(opt.name);
        }
      });
    });
    return names.join(', ');
  }

  function validateModifierTree(groupIds, selections) {
    var activeTree = getActiveModifierTreeForGroupIds(groupIds, selections);
    for (var i = 0; i < activeTree.length; i += 1) {
      var group = activeTree[i].group;
      var count = activeTree[i].selectedIds.length;
      var min = Math.max(0, Number(group.minSelect) || 0);
      if (group.isRequired && min === 0) min = 1;
      var max = Number(group.maxSelect) || 0;

      if (count < min) {
        return {
          groupId: group.id,
          message:
            'Selecciona al menos ' +
            min +
            ' opción' +
            (min > 1 ? 'es' : '') +
            ' en "' +
            group.name +
            '".',
        };
      }
      if (max > 0 && count > max) {
        return {
          groupId: group.id,
          message: 'Puedes elegir máximo ' + max + ' en "' + group.name + '".',
        };
      }
    }
    return null;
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

    if (hasComboSlots(product)) {
      product.comboSlots.forEach(function (slot) {
        var slotDraft = draft.slotDrafts && draft.slotDrafts[slot.id];
        if (!slotDraft) return;
        var requiredQty = Math.max(1, Number(slot.requiredQty) || 1);
        if (slotDraft.mode === 'GROUPED_IDENTICAL') {
          var gOpt = findSlotOption(
            slot,
            slotDraft.groupedPiece.optionId,
            slotDraft.groupedPiece.variantId,
          );
          if (!gOpt) return;
          var gModsDelta = computeModifiersDeltaCents(
            gOpt.modifierGroupIds || [],
            slotDraft.groupedPiece.selections,
          );
          unitCents += ((gOpt.priceDeltaCents || 0) + gModsDelta) * requiredQty;
        } else {
          (slotDraft.individualPieces || []).forEach(function (piece) {
            var pOpt = findSlotOption(slot, piece.optionId, piece.variantId);
            if (!pOpt) return;
            var pModsDelta = computeModifiersDeltaCents(
              pOpt.modifierGroupIds || [],
              piece.selections,
            );
            unitCents += (pOpt.priceDeltaCents || 0) + pModsDelta;
          });
        }
      });
      return unitCents;
    }

    unitCents += computeModifiersDeltaCents(product.modifierGroupIds || [], draft.selections);
    return unitCents;
  }

  function validateDraftSelections() {
    var product = state.activeProduct;
    var draft = state.modalDraft;

    if (hasComboSlots(product)) {
      for (var s = 0; s < product.comboSlots.length; s += 1) {
        var slot = product.comboSlots[s];
        var slotDraft = draft.slotDrafts && draft.slotDrafts[slot.id];
        if (!slotDraft) continue;

        if (slotDraft.mode === 'GROUPED_IDENTICAL') {
          var gOpt = findSlotOption(
            slot,
            slotDraft.groupedPiece.optionId,
            slotDraft.groupedPiece.variantId,
          );
          var gErr = gOpt
            ? validateModifierTree(gOpt.modifierGroupIds || [], slotDraft.groupedPiece.selections)
            : null;
          if (gErr) {
            return {
              slotId: slot.id,
              pieceIndex: 0,
              groupId: gErr.groupId,
              message: slot.name + ': ' + gErr.message,
            };
          }
        } else {
          var pieces = slotDraft.individualPieces || [];
          for (var p = 0; p < pieces.length; p += 1) {
            var pOpt = findSlotOption(slot, pieces[p].optionId, pieces[p].variantId);
            var pErr = pOpt
              ? validateModifierTree(pOpt.modifierGroupIds || [], pieces[p].selections)
              : null;
            if (pErr) {
              var piecePrefix =
                pieces.length > 1
                  ? slot.name + ' (Pieza ' + (p + 1) + '): '
                  : slot.name + ': ';
              return {
                slotId: slot.id,
                pieceIndex: p,
                groupId: pErr.groupId,
                message: piecePrefix + pErr.message,
              };
            }
          }
        }
      }
      return null;
    }

    var singleErr = validateModifierTree(product.modifierGroupIds || [], draft.selections);
    if (singleErr) {
      return {
        slotId: null,
        pieceIndex: 0,
        groupId: singleErr.groupId,
        message: singleErr.message,
      };
    }
    return null;
  }

  function scrollAndHighlightInvalidGroup(groupId, slotId) {
    if (!groupId) return;
    requestAnimationFrame(function () {
      var safeGroup = groupId.replace(/"/g, '\\"');
      var selector = slotId
        ? '[data-combo-slot-id="' +
          slotId.replace(/"/g, '\\"') +
          '"] [data-option-group-id="' +
          safeGroup +
          '"]'
        : '[data-option-group-id="' + safeGroup + '"]';
      var el = els.productModalBody.querySelector(selector);
      if (!el) return;
      el.classList.remove('option-group-invalid');
      void el.offsetWidth;
      el.classList.add('option-group-invalid');
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function renderModifierGroupsHtml(groupIds, selections, opts) {
    var config = opts || {};
    var slotId = config.slotId || '';
    var namePrefix = slotId ? 'mod-slot-' + slotId + '-' : 'mod-';
    var activeTree = getActiveModifierTreeForGroupIds(groupIds, selections);
    var htmlParts = [];

    activeTree.forEach(function (entry) {
      var group = entry.group;
      var firstOptIcon =
        group.options && group.options[0] && group.options[0].iconName
          ? group.options[0].iconName
          : null;
      var groupVisual = getModifierVisual(group.name, firstOptIcon, false, 16);
      var isSingle = Number(group.maxSelect) === 1;
      var isReq = group.isRequired || (Number(group.minSelect) || 0) > 0;
      var isInvalidGroup =
        config.errorGroupId === group.id &&
        (!slotId ? !config.errorSlotId : config.errorSlotId === slotId);
      var nestedClass = entry.depth > 0 ? ' option-group-nested' : '';
      var invalidClass = isInvalidGroup ? ' option-group-invalid' : '';

      htmlParts.push(
        '<div class="option-group' +
          nestedClass +
          invalidClass +
          '" data-option-group-id="' +
          escapeHtml(group.id) +
          '">' +
          '<div class="option-group-header">' +
          '<h3 class="option-group-title"><span style="display:inline-flex;color:' +
          (isInvalidGroup ? 'var(--danger)' : groupVisual.ink) +
          '">' +
          groupVisual.svg +
          '</span><span>' +
          escapeHtml(group.name) +
          '</span></h3>' +
          '<span class="' +
          (isInvalidGroup ? 'badge-missing' : isReq ? 'badge-required' : 'badge-optional') +
          '">' +
          (isInvalidGroup ? 'Falta elegir' : isReq ? 'Obligatorio' : 'Opcional') +
          '</span>' +
          '</div>' +
          '<div class="option-group-hint">' +
          escapeHtml(getGroupSelectionHint(group)) +
          '</div>' +
          (isInvalidGroup && config.errorMessage
            ? '<div class="option-group-error-hint">' +
              ICONS.alert(14) +
              '<span>' +
              escapeHtml(config.errorMessage) +
              '</span></div>'
            : '') +
          '<div class="option-list">' +
          group.options
            .map(function (opt) {
              var selected = entry.selectedIds.indexOf(opt.id) !== -1;
              var deltaText = formatDeltaCents(opt.priceDeltaCents);
              var optVisual = getModifierVisual(
                opt.name + ' ' + group.name,
                opt.iconName || null,
                Boolean(opt.isAllergy),
                15,
              );
              var optImg = sanitizeImageUrl(opt.imageUrl);
              return (
                '<label class="option-row' +
                (selected ? ' selected' : '') +
                '">' +
                '<span class="option-row-left">' +
                '<input type="' +
                (isSingle ? 'radio' : 'checkbox') +
                '" name="' +
                escapeHtml(namePrefix + group.id) +
                '"' +
                (slotId ? ' data-combo-slot-id="' + escapeHtml(slotId) + '"' : '') +
                ' data-group-id="' +
                escapeHtml(group.id) +
                '" data-option-id="' +
                escapeHtml(opt.id) +
                '"' +
                (selected ? ' checked' : '') +
                ' />' +
                '<span class="mod-icon-badge" style="--mod-bg:' +
                optVisual.bg +
                ';--mod-border:' +
                optVisual.border +
                ';--mod-ink:' +
                optVisual.ink +
                '">' +
                (optImg
                  ? '<img src="' + escapeHtml(optImg) + '" alt="" />'
                  : optVisual.svg) +
                '</span>' +
                '<span class="option-row-copy">' +
                '<span class="option-row-name">' +
                escapeHtml(opt.name) +
                '</span>' +
                (opt.isAllergy
                  ? '<span class="option-allergy-tag">Alérgeno / restricción</span>'
                  : '') +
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

    return htmlParts.join('');
  }

  function renderComboSlotsHtml(product, draft) {
    return product.comboSlots
      .map(function (slot, slotIdx) {
        var slotDraft = draft.slotDrafts && draft.slotDrafts[slot.id];
        if (!slotDraft) return '';
        var requiredQty = Math.max(1, Number(slot.requiredQty) || 1);
        var options = Array.isArray(slot.options) ? slot.options : [];
        var activePiece =
          slotDraft.mode === 'GROUPED_IDENTICAL'
            ? slotDraft.groupedPiece
            : slotDraft.individualPieces[slotDraft.activePieceIndex] || slotDraft.groupedPiece;
        var activeOpt = findSlotOption(slot, activePiece.optionId, activePiece.variantId);

        var modeSwitchHtml = '';
        if (requiredQty > 1 && slot.allowGroupIdentical) {
          modeSwitchHtml =
            '<div class="combo-mode-switch" role="group" aria-label="Modo de elección para ' +
            escapeHtml(slot.name) +
            '">' +
            '<button type="button" class="combo-mode-pill' +
            (slotDraft.mode === 'GROUPED_IDENTICAL' ? ' active' : '') +
            '" data-combo-mode-slot="' +
            escapeHtml(slot.id) +
            '" data-combo-mode="GROUPED_IDENTICAL">Los ' +
            requiredQty +
            ' iguales</button>' +
            '<button type="button" class="combo-mode-pill' +
            (slotDraft.mode === 'INDIVIDUAL' ? ' active' : '') +
            '" data-combo-mode-slot="' +
            escapeHtml(slot.id) +
            '" data-combo-mode="INDIVIDUAL">Uno por uno</button>' +
            '</div>';
        }

        var pieceTabsHtml = '';
        if (slotDraft.mode === 'INDIVIDUAL' && requiredQty > 1) {
          var tabs = slotDraft.individualPieces
            .map(function (piece, pIdx) {
              var pOpt = findSlotOption(slot, piece.optionId, piece.variantId);
              var pInvalid = pOpt
                ? validateModifierTree(pOpt.modifierGroupIds || [], piece.selections)
                : null;
              var isActive = pIdx === slotDraft.activePieceIndex;
              return (
                '<button type="button" class="combo-piece-tab' +
                (isActive ? ' active' : '') +
                (!pInvalid ? ' complete' : '') +
                '" data-combo-piece-slot="' +
                escapeHtml(slot.id) +
                '" data-combo-piece-idx="' +
                pIdx +
                '">' +
                (!pInvalid
                  ? '<span class="combo-piece-check">' + ICONS.check(12) + '</span>'
                  : '') +
                '<span>Pieza ' +
                (pIdx + 1) +
                '</span></button>'
              );
            })
            .join('');

          var copyBtn =
            slotDraft.activePieceIndex > 0
              ? '<button type="button" class="combo-copy-btn" data-combo-copy-prev="' +
                escapeHtml(slot.id) +
                '">' +
                ICONS.copy(13) +
                '<span>Copiar anterior</span></button>'
              : '';

          pieceTabsHtml = '<div class="combo-piece-tabs">' + tabs + copyBtn + '</div>';
        }

        var slotOptionsHtml = '';
        if (options.length > 1) {
          slotOptionsHtml =
            '<div class="combo-slot-options">' +
            options
              .map(function (opt) {
                var isSelected = activeOpt && activeOpt.id === opt.id;
                var optImg = sanitizeImageUrl(opt.imageUrl);
                var deltaText = formatDeltaCents(opt.priceDeltaCents);
                return (
                  '<button type="button" class="combo-slot-option' +
                  (isSelected ? ' selected' : '') +
                  '" data-combo-opt-slot="' +
                  escapeHtml(slot.id) +
                  '" data-combo-opt-id="' +
                  escapeHtml(opt.id) +
                  '">' +
                  '<span class="combo-slot-opt-left">' +
                  '<span class="combo-radio' +
                  (isSelected ? ' checked' : '') +
                  '"></span>' +
                  (optImg
                    ? '<span class="combo-slot-opt-thumb"><img src="' +
                      escapeHtml(optImg) +
                      '" alt="" loading="lazy" /></span>'
                    : '') +
                  '<span class="combo-slot-opt-name">' +
                  escapeHtml(opt.name) +
                  '</span>' +
                  '</span>' +
                  '<span class="combo-slot-opt-price">' +
                  escapeHtml(deltaText || 'Incluido') +
                  '</span>' +
                  '</button>'
                );
              })
              .join('') +
            '</div>';
        }

        var pieceModsHtml =
          activeOpt && Array.isArray(activeOpt.modifierGroupIds) && activeOpt.modifierGroupIds.length > 0
            ? '<div class="combo-slot-mods">' +
              renderModifierGroupsHtml(activeOpt.modifierGroupIds, activePiece.selections, {
                slotId: slot.id,
                errorSlotId: draft.errorSlotId,
                errorGroupId: draft.errorGroupId,
                errorMessage: draft.error,
              }) +
              '</div>'
            : '';

        return (
          '<div class="combo-slot-card" data-combo-slot-id="' +
          escapeHtml(slot.id) +
          '">' +
          '<div class="combo-slot-header">' +
          '<div class="combo-slot-title-row">' +
          '<span class="combo-slot-num">' +
          (slotIdx + 1) +
          '</span>' +
          '<h3 class="combo-slot-title">' +
          escapeHtml(slot.name) +
          ' (' +
          requiredQty +
          ')</h3>' +
          '</div>' +
          modeSwitchHtml +
          '</div>' +
          pieceTabsHtml +
          slotOptionsHtml +
          pieceModsHtml +
          '</div>'
        );
      })
      .join('');
  }

  function renderProductModal() {
    var product = state.activeProduct;
    var draft = state.modalDraft;
    if (!product || !draft) return;

    var cartEnabled = isCartEnabled();
    var gallery = getProductGallery(product);
    var activeGalleryIdx = Math.max(
      0,
      Math.min(gallery.length - 1, Number(draft.galleryIndex) || 0),
    );
    draft.galleryIndex = activeGalleryIdx;
    var safeImg = gallery[activeGalleryIdx] || null;
    var leftParts = [];

    if (safeImg) {
      var hasMultiPhotos = gallery.length > 1;
      leftParts.push(
        '<div class="modal-product-hero-wrap has-lightbox" id="modal-gallery-stage">' +
          '<img class="modal-gallery-img" src="' +
          escapeHtml(safeImg) +
          '" alt="' +
          escapeHtml(product.name) +
          '" data-open-lightbox="1" />' +
          '<div class="modal-product-hero-scrim"></div>' +
          (hasMultiPhotos
            ? '<button type="button" class="gallery-nav-btn gallery-nav-prev" data-gallery-step="-1" aria-label="Foto anterior">&#8249;</button>' +
              '<button type="button" class="gallery-nav-btn gallery-nav-next" data-gallery-step="1" aria-label="Foto siguiente">&#8250;</button>' +
              '<span class="gallery-counter-pill">' +
              (activeGalleryIdx + 1) +
              ' / ' +
              gallery.length +
              '</span>'
            : '') +
          '<button type="button" class="gallery-zoom-pill" data-open-lightbox="1" aria-label="Ver foto en grande">' +
          '<span>Ver en grande</span>' +
          '</button>' +
          '</div>' +
          (hasMultiPhotos
            ? '<div class="modal-gallery-thumbs" role="tablist" aria-label="Fotos del platillo">' +
              gallery
                .map(function (url, idx) {
                  return (
                    '<button type="button" class="modal-gallery-thumb' +
                    (idx === activeGalleryIdx ? ' active' : '') +
                    '" data-gallery-index="' +
                    idx +
                    '" aria-label="Foto ' +
                    (idx + 1) +
                    '">' +
                    '<img src="' +
                    escapeHtml(url) +
                    '" alt="" />' +
                    '</button>'
                  );
                })
                .join('') +
              '</div>'
            : ''),
      );
    }

    var priceSummary = getProductPriceSummary(product);
    leftParts.push(
      '<div class="modal-product-summary' +
        (safeImg ? '' : ' no-image') +
        '">' +
        (draft.editingCartLineId
          ? '<span class="editing-cart-pill">Editando artículo del carrito</span>'
          : '') +
        '<div class="modal-product-title-row">' +
        '<h2 id="product-modal-title" class="modal-title">' +
        escapeHtml(product.name) +
        '</h2>' +
        (product.productType === 'COMBO'
          ? '<span class="product-combo-tag">Combo</span>'
          : '') +
        '</div>' +
        '<div class="product-price" style="font-size:1.06rem;color:var(--primary)">' +
        (priceSummary.fromPrefix ? '<span class="product-price-prefix">Desde</span>' : '') +
        escapeHtml(formatCents(priceSummary.priceCents)) +
        '</div>' +
        (product.description
          ? '<p class="modal-desc">' + escapeHtml(product.description) + '</p>'
          : '') +
        '</div>',
    );

    var contentParts = [];

    var variants = getProductVariants(product);
    if (variants.length > 1) {
      contentParts.push(
        '<div class="option-group">' +
          '<div class="option-group-header">' +
          '<h3 class="option-group-title"><span style="display:inline-flex;color:var(--primary)">' +
          ICONS.ruler(16) +
          '</span><span>Tamaño o presentación</span></h3>' +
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

    if (hasComboSlots(product)) {
      contentParts.push(renderComboSlotsHtml(product, draft));
    } else {
      contentParts.push(
        renderModifierGroupsHtml(product.modifierGroupIds || [], draft.selections, {
          errorSlotId: null,
          errorGroupId: draft.errorGroupId,
          errorMessage: draft.error,
        }),
      );
    }

    if (cartEnabled) {
      contentParts.push(
        '<div class="field">' +
          '<label for="item-note-input">Instrucciones especiales (opcional)</label>' +
          '<textarea id="item-note-input" maxlength="200" placeholder="Ej. Sin cebolla, salsa aparte...">' +
          escapeHtml(draft.note) +
          '</textarea>' +
          '</div>',
      );
    }

    if (draft.error) {
      contentParts.push('<div class="form-error">' + escapeHtml(draft.error) + '</div>');
    }

    els.productModalBody.innerHTML =
      '<div class="modal-product-layout' +
      (safeImg ? '' : ' no-image-layout') +
      '">' +
      '<div class="modal-product-left">' +
      leftParts.join('') +
      '</div>' +
      '<div class="modal-product-options-col">' +
      contentParts.join('') +
      '</div>' +
      '</div>';

    var unitCents = computeDraftUnitPrice();
    var lineTotalCents = unitCents * draft.quantity;
    var pendingValidation = cartEnabled ? validateDraftSelections() : null;

    if (cartEnabled) {
      els.productModalFooter.innerHTML =
        '<div class="qty-stepper" aria-label="Cantidad">' +
        '<button type="button" class="qty-btn" id="draft-qty-dec" aria-label="Restar uno">&minus;</button>' +
        '<span class="qty-val" id="draft-qty-val">' +
        draft.quantity +
        '</span>' +
        '<button type="button" class="qty-btn" id="draft-qty-inc" aria-label="Sumar uno">+</button>' +
        '</div>' +
        '<button type="button" class="btn btn-primary' +
        (pendingValidation ? ' btn-needs-selection' : '') +
        '" id="add-to-cart-btn" style="flex:1">' +
        (pendingValidation
          ? 'Elige opciones · '
          : draft.editingCartLineId
            ? 'Guardar cambios · '
            : 'Agregar · ') +
        escapeHtml(formatCents(lineTotalCents)) +
        '</button>';
    } else {
      els.productModalFooter.innerHTML =
        '<div>' +
        '<div class="product-price" style="font-size:1.12rem">' +
        escapeHtml(formatCents(unitCents)) +
        '</div>' +
        '<div class="readonly-modal-note">Pídelo directamente con tu mesero</div>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary" data-close-modal="product" style="margin-left:auto">' +
        'Cerrar' +
        '</button>';
    }
  }

  function buildComboSummaryLines(product, slotDrafts) {
    var lines = [];
    if (!hasComboSlots(product)) return lines;

    product.comboSlots.forEach(function (slot) {
      var sd = slotDrafts && slotDrafts[slot.id];
      if (!sd) return;
      var requiredQty = Math.max(1, Number(slot.requiredQty) || 1);
      var hasMultipleOpts = Array.isArray(slot.options) && slot.options.length > 1;

      if (sd.mode === 'GROUPED_IDENTICAL') {
        var gOpt = findSlotOption(slot, sd.groupedPiece.optionId, sd.groupedPiece.variantId);
        if (!gOpt) return;
        var gMods = summarizeTreeModifiers(gOpt.modifierGroupIds || [], sd.groupedPiece.selections);
        var qtyPrefix = requiredQty > 1 ? requiredQty + 'x ' : '';
        lines.push(
          slot.name +
            ': ' +
            qtyPrefix +
            gOpt.name +
            (gMods ? ' (' + gMods + ')' : ''),
        );
      } else {
        var pieceSummaries = (sd.individualPieces || []).map(function (piece, idx) {
          var pOpt = findSlotOption(slot, piece.optionId, piece.variantId);
          if (!pOpt) return '';
          var pMods = summarizeTreeModifiers(pOpt.modifierGroupIds || [], piece.selections);
          var label =
            requiredQty === 1
              ? pOpt.name + (pMods ? ' (' + pMods + ')' : '')
              : '#' +
                (idx + 1) +
                (hasMultipleOpts ? ' ' + pOpt.name : '') +
                (pMods ? (hasMultipleOpts ? ' (' + pMods + ')' : ' ' + pMods) : !hasMultipleOpts ? ' ' + pOpt.name : '');
          return label.trim();
        });
        lines.push(slot.name + ': ' + pieceSummaries.filter(Boolean).join(' · '));
      }
    });

    return lines;
  }

  function handleAddDraftToCart() {
    if (!state.activeProduct || !state.modalDraft) return;

    var validation = validateDraftSelections();
    if (validation) {
      state.modalDraft.error = validation.message;
      state.modalDraft.errorSlotId = validation.slotId || null;
      state.modalDraft.errorGroupId = validation.groupId;
      if (
        validation.slotId &&
        state.modalDraft.slotDrafts &&
        state.modalDraft.slotDrafts[validation.slotId] &&
        state.modalDraft.slotDrafts[validation.slotId].mode === 'INDIVIDUAL'
      ) {
        state.modalDraft.slotDrafts[validation.slotId].activePieceIndex =
          validation.pieceIndex || 0;
      }
      renderProductModal();
      scrollAndHighlightInvalidGroup(validation.groupId, validation.slotId);
      showToast(validation.message);
      return;
    }

    var product = state.activeProduct;
    var draft = state.modalDraft;
    var variants = getProductVariants(product);
    var variant =
      variants.find(function (v) {
        return v.id === draft.variantId;
      }) || variants[0];

    var isComboWithSlots = hasComboSlots(product);
    var selectedModifiers = [];
    var comboSummaryLines = [];
    var comboConfig = null;

    if (isComboWithSlots) {
      comboConfig = cloneComboSlotDrafts(draft.slotDrafts);
      comboSummaryLines = buildComboSummaryLines(product, comboConfig);
    } else {
      var activeTree = getActiveModifierTree(product, draft.selections);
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
    }

    var note = (draft.note || '').trim();
    var unitPriceCents = computeDraftUnitPrice();
    var signature = JSON.stringify({
      p: product.id,
      v: variant.id,
      m: selectedModifiers.map(function (m) {
        return m.groupId + ':' + m.optionId;
      }),
      c: comboConfig,
      n: note,
    });

    var newLineBase = {
      signature: signature,
      productId: product.id,
      productName: product.name,
      imageUrl: product.imageUrl || '',
      variantId: variant.id,
      variantName: variants.length > 1 ? variant.name : '',
      modifiers: selectedModifiers,
      comboSummaryLines: comboSummaryLines,
      comboConfig: comboConfig,
      note: note,
      unitPriceCents: unitPriceCents,
      quantity: draft.quantity,
    };

    var editingLineId = draft.editingCartLineId || null;
    if (editingLineId) {
      var targetIdx = state.cart.findIndex(function (line) {
        return line.id === editingLineId;
      });
      var duplicateIdx = state.cart.findIndex(function (line) {
        return line.signature === signature && line.id !== editingLineId;
      });
      if (duplicateIdx !== -1) {
        state.cart[duplicateIdx].quantity += draft.quantity;
        if (targetIdx !== -1) state.cart.splice(targetIdx, 1);
      } else if (targetIdx !== -1) {
        state.cart[targetIdx] = Object.assign({ id: editingLineId }, newLineBase);
      }
    } else {
      var existing = state.cart.find(function (line) {
        return line.signature === signature;
      });

      if (existing) {
        existing.quantity += draft.quantity;
      } else {
        state.cart.push(
          Object.assign(
            { id: 'line_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) },
            newLineBase,
          ),
        );
      }
    }

    state.checkoutForm.lastWaUrl = '';
    state.checkoutForm.lastWaMessage = '';
    state.checkoutForm.lastSentCount = 0;
    state.checkoutForm.lastSentTotalCents = 0;
    saveCartToStorage();
    closeModals(true);
    renderRepeatOrderBanner();
    renderCartBar(true);
    renderFeaturedPromo();
    renderCombosSpotlight();
    renderCatalog();
    if (editingLineId) {
      openCartModal();
      showToast('Actualizado: ' + product.name);
    } else {
      showToast('Agregado: ' + product.name);
    }
  }

  // =========================================================================
  // Cart Bar & WhatsApp Checkout Modal
  // =========================================================================

  function getCartTotals() {
    var count = 0;
    var totalCents = 0;
    for (var i = 0; i < state.cart.length; i += 1) {
      count += state.cart[i].quantity;
      totalCents += state.cart[i].unitPriceCents * state.cart[i].quantity;
    }
    return { count: count, totalCents: totalCents };
  }

  function renderCartBar(shouldAnimate) {
    if (!isCartEnabled() || state.cart.length === 0) {
      els.cartBar.classList.add('hidden');
      state.freeDeliveryWasUnlocked = false;
      return;
    }
    var store = state.snapshot && state.snapshot.store;
    var totals = getCartTotals();
    els.cartBarCount.textContent = String(totals.count);
    els.cartBarTotal.textContent = formatCents(totals.totalCents);

    var freeOver =
      store &&
      store.allowDeliveryOrders &&
      typeof store.freeDeliveryOverCents === 'number' &&
      store.freeDeliveryOverCents > 0
        ? store.freeDeliveryOverCents
        : 0;

    if (freeOver > 0 && els.cartBarSub && els.cartBarProgressTrack && els.cartBarProgressFill) {
      var unlocked = totals.totalCents >= freeOver;
      var pct = Math.min(100, Math.round((totals.totalCents / freeOver) * 100));
      els.cartBarSub.textContent = unlocked
        ? '¡Envío gratis desbloqueado!'
        : 'Te faltan ' + formatCents(freeOver - totals.totalCents) + ' para envío gratis';
      els.cartBarProgressTrack.classList.remove('hidden');
      els.cartBarProgressFill.style.width = pct + '%';
      els.cartBarBtn.classList.toggle('free-delivery-unlocked', unlocked);
      if (unlocked && !state.freeDeliveryWasUnlocked) {
        state.freeDeliveryWasUnlocked = true;
        showToast('¡Envío gratis desbloqueado!');
      } else if (!unlocked) {
        state.freeDeliveryWasUnlocked = false;
      }
    } else {
      if (els.cartBarSub) els.cartBarSub.textContent = 'Enviar por WhatsApp';
      if (els.cartBarProgressTrack) els.cartBarProgressTrack.classList.add('hidden');
      els.cartBarBtn.classList.remove('free-delivery-unlocked');
    }

    els.cartBar.classList.remove('hidden');

    if (shouldAnimate && els.cartBarBtn) {
      els.cartBarBtn.classList.remove('bump');
      void els.cartBarBtn.offsetWidth;
      els.cartBarBtn.classList.add('bump');
    }
  }

  function openCartModal() {
    if (!isCartEnabled()) return;
    state.checkoutForm.error = '';
    state.checkoutForm.errorField = null;
    renderCartModal();
    els.cartModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    els.cartModalBody.scrollTop = 0;
  }

  function validateCheckoutForm() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;
    var totals = getCartTotals();
    var liveSchedule = evaluateStoreSchedule(store);

    if (liveSchedule.hasSchedule) {
      if (liveSchedule.pausedManually) {
        return {
          field: null,
          inputId: null,
          message: 'El negocio pausó temporalmente los pedidos web. Intenta más tarde.',
        };
      }
      if (!liveSchedule.isOpenNow && form.scheduleMode !== 'scheduled') {
        if (liveSchedule.slotsToday.length > 0) {
          return {
            field: 'schedule',
            inputId: null,
            message: 'Estamos cerrados ahora. Selecciona «Agendar hora» para programar tu pedido.',
          };
        }
        return {
          field: null,
          inputId: null,
          message: liveSchedule.statusLabel + '. No se pueden enviar pedidos ahora.',
        };
      }
      if (form.scheduleMode === 'scheduled' && !form.scheduledSlot) {
        return {
          field: 'schedule',
          inputId: null,
          message: 'Elige una hora programada para tu pedido.',
        };
      }
    }

    if (
      form.orderType === 'delivery' &&
      typeof store.minDeliveryOrderCents === 'number' &&
      store.minDeliveryOrderCents > 0 &&
      totals.totalCents < store.minDeliveryOrderCents
    ) {
      return {
        field: null,
        inputId: null,
        message:
          'El pedido mínimo a domicilio es de ' +
          formatCents(store.minDeliveryOrderCents) +
          '.',
      };
    }

    if (!form.customerName.trim()) {
      return {
        field: 'name',
        inputId: 'checkout-name',
        message: 'Por favor escribe tu nombre para identificar el pedido.',
      };
    }
    if (
      form.orderType === 'delivery' &&
      getStoreDeliveryFeeMode(store) === 'ZONES_OR_FIXED' &&
      Array.isArray(store.deliveryZones) &&
      store.deliveryZones.length > 0 &&
      !getSelectedDeliveryZone(store, form)
    ) {
      return {
        field: 'zone',
        inputId: 'checkout-zone',
        message: 'Por favor elige tu colonia para calcular el envío.',
      };
    }
    if (form.orderType === 'delivery' && !form.address.trim()) {
      return {
        field: 'address',
        inputId: 'checkout-address',
        message: 'Por favor escribe la dirección de entrega.',
      };
    }
    if (form.orderType === 'table' && !form.tableNumber.trim()) {
      return {
        field: 'table',
        inputId: 'checkout-table',
        message: 'Por favor indica el número de mesa.',
      };
    }
    var waPhone = String(store.whatsappPhone || '').replace(/\D/g, '');
    if (!waPhone) {
      return {
        field: null,
        inputId: null,
        message: 'Este restaurante aún no configuró su número de WhatsApp.',
      };
    }
    return null;
  }

  function renderCartUpsellHtml() {
    var products = (state.snapshot && state.snapshot.products) || [];
    var categories = (state.snapshot && state.snapshot.categories) || [];
    var store = (state.snapshot && state.snapshot.store) || {};
    if (products.length === 0 || state.cart.length === 0) return '';

    var catById = new Map();
    categories.forEach(function (c) {
      catById.set(c.id, c);
    });

    var productById = new Map();
    products.forEach(function (p) {
      productById.set(p.id, p);
    });

    var cartProductIds = new Set(
      state.cart.map(function (l) {
        return l.productId;
      }),
    );

    var configuredIds = Array.isArray(store.cartUpsellProductIds)
      ? store.cartUpsellProductIds
      : [];
    var picks = [];
    var headingText = '¿Complementas tu pedido?';

    if (configuredIds.length > 0) {
      configuredIds.forEach(function (id) {
        var prod = productById.get(id);
        if (!prod || prod.isAvailable === false || cartProductIds.has(prod.id)) {
          return;
        }
        if (picks.indexOf(prod) === -1) {
          picks.push(prod);
        }
      });
      picks = picks.slice(0, 4);
    } else {
      var hasDrinkInCart = state.cart.some(function (l) {
        var p = productById.get(l.productId);
        if (!p) return false;
        var cat = catById.get(p.categoryId);
        var text = ((cat ? cat.name : '') + ' ' + p.name).toLowerCase();
        return /(bebida|agua|refresco|jugo|caf[eé]|t[eé]|malteada|licuado)/.test(text);
      });

      var candidates = products.filter(function (p) {
        if (p.isAvailable === false || cartProductIds.has(p.id)) return false;
        var cat = catById.get(p.categoryId);
        var text = ((cat ? cat.name : '') + ' ' + p.name).toLowerCase();
        if (!hasDrinkInCart) {
          return /(bebida|agua|refresco|jugo|caf[eé]|papa|nacho|extra|postre)/.test(text);
        }
        return /(papa|nacho|extra|postre|snack|guacamole|frijol)/.test(text);
      });

      picks = candidates.slice(0, 4);
      headingText = hasDrinkInCart
        ? '¿Complementas tu pedido?'
        : '¿Le agregas una bebida o snack?';
    }

    if (picks.length === 0) return '';

    return (
      '<div class="cart-upsell-box">' +
      '<div class="cart-upsell-title">' +
      escapeHtml(headingText) +
      '</div>' +
      '<div class="cart-upsell-row">' +
      picks
        .map(function (p) {
          var img = sanitizeImageUrl(p.imageUrl);
          var pSum = getProductPriceSummary(p);
          return (
            '<button type="button" class="cart-upsell-card" data-upsell-product-id="' +
            escapeHtml(p.id) +
            '">' +
            (img
              ? '<div class="cart-upsell-thumb"><img src="' +
                escapeHtml(img) +
                '" alt="' +
                escapeHtml(p.name) +
                '" loading="lazy" /></div>'
              : '') +
            '<div class="cart-upsell-info">' +
            '<span class="cart-upsell-name">' +
            escapeHtml(p.name) +
            '</span>' +
            '<span class="cart-upsell-price">' +
            escapeHtml(formatCents(pSum.priceCents)) +
            '</span>' +
            '</div>' +
            '<span class="cart-upsell-add">+</span>' +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '</div>'
    );
  }

  function scrollAndHighlightCheckoutField(fieldKey, inputId) {
    if (!fieldKey) return;
    requestAnimationFrame(function () {
      var selector = '[data-checkout-field="' + fieldKey.replace(/"/g, '\\"') + '"]';
      var el = els.cartModalBody.querySelector(selector);
      if (!el) return;
      el.classList.remove('field-invalid');
      void el.offsetWidth;
      el.classList.add('field-invalid');
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (inputId) {
        var input = document.getElementById(inputId);
        if (input && typeof input.focus === 'function') {
          try {
            input.focus({ preventScroll: true });
          } catch (_err) {
            input.focus();
          }
        }
      }
    });
  }

  function renderCartModal() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;

    if (state.cart.length === 0) {
      var waDigitsSent = String(store.whatsappPhone || '').replace(/\D/g, '');
      if (form.lastWaUrl) {
        els.cartModalBody.innerHTML =
          '<div class="wa-sent-state" role="status">' +
          '<div class="wa-sent-icon" aria-hidden="true">' +
          ICONS.whatsapp(28) +
          '</div>' +
          '<h3 class="wa-sent-title">¡Pedido ' +
          (form.lastOrderRef ? '#' + escapeHtml(form.lastOrderRef) + ' ' : '') +
          'listo en WhatsApp!</h3>' +
          '<p class="wa-sent-desc">Tu carrito se limpió automáticamente' +
          (form.lastSentCount > 0
            ? ' (' +
              form.lastSentCount +
              ' artículo' +
              (form.lastSentCount > 1 ? 's' : '') +
              ' · ' +
              escapeHtml(formatCents(form.lastSentTotalCents)) +
              ')'
            : '') +
          '. Si WhatsApp no se abrió automáticamente, usa el botón o copia el texto.</p>' +
          '<div class="wa-ready-box">' +
          '<div class="wa-ready-sub">Destino: +' +
          escapeHtml(waDigitsSent) +
          '</div>' +
          '<div class="wa-ready-actions">' +
          '<a class="btn btn-whatsapp-hero" href="' +
          escapeHtml(form.lastWaUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          ICONS.whatsapp(16) +
          '<span>Abrir WhatsApp</span></a>' +
          '<button type="button" class="btn btn-secondary" id="copy-wa-message-btn">Copiar mensaje</button>' +
          '</div>' +
          '</div>' +
          '</div>';
        els.cartModalFooter.innerHTML =
          '<button type="button" class="btn btn-primary" data-close-modal="cart">Hacer otro pedido</button>';
        return;
      }

      els.cartModalBody.innerHTML =
        '<div class="empty-state">' +
        '<h3>Tu pedido está vacío</h3>' +
        '<p>Agrega platillos del menú para enviarlos por WhatsApp.</p>' +
        '</div>';
      els.cartModalFooter.innerHTML =
        '<button type="button" class="btn btn-secondary" data-close-modal="cart">Volver al menú</button>';
      return;
    }

    var itemsHtml = state.cart
      .map(function (line) {
        var modText = (line.modifiers || [])
          .map(function (m) {
            return m.optionName;
          })
          .join(', ');
        var lineTotal = line.unitPriceCents * line.quantity;
        var rawImg = line.imageUrl || '';
        if (!rawImg && state.snapshot && Array.isArray(state.snapshot.products)) {
          var matched = state.snapshot.products.find(function (p) {
            return p.id === line.productId;
          });
          if (matched && matched.imageUrl) rawImg = matched.imageUrl;
        }
        var safeThumb = sanitizeImageUrl(rawImg);

        return (
          '<div class="cart-item cart-item-editable" data-line-id="' +
          escapeHtml(line.id) +
          '" role="button" tabindex="0" aria-label="Editar ' +
          escapeHtml(line.productName) +
          '">' +
          '<div class="cart-item-top">' +
          '<div class="cart-item-lead">' +
          (safeThumb
            ? '<div class="cart-item-thumb"><img src="' +
              escapeHtml(safeThumb) +
              '" alt="' +
              escapeHtml(line.productName) +
              '" loading="lazy" /></div>'
            : '') +
          '<div class="cart-item-copy">' +
          '<div class="cart-item-name">' +
          escapeHtml(line.productName) +
          (line.variantName ? ' (' + escapeHtml(line.variantName) + ')' : '') +
          '</div>' +
          (Array.isArray(line.comboSummaryLines) && line.comboSummaryLines.length > 0
            ? line.comboSummaryLines
                .map(function (cLine) {
                  return '<div class="cart-item-meta">· ' + escapeHtml(cLine) + '</div>';
                })
                .join('')
            : modText
              ? '<div class="cart-item-meta">+ ' + escapeHtml(modText) + '</div>'
              : '') +
          (line.note ? '<div class="cart-item-meta">Nota: ' + escapeHtml(line.note) + '</div>' : '') +
          '</div>' +
          '</div>' +
          '<span class="product-price">' +
          escapeHtml(formatCents(lineTotal)) +
          '</span>' +
          '</div>' +
          '<div class="cart-item-bottom">' +
          '<div class="cart-item-actions">' +
          '<button type="button" class="cart-edit-btn" data-edit-line="' +
          escapeHtml(line.id) +
          '">Editar</button>' +
          '<button type="button" class="cart-remove-btn" data-remove-line="' +
          escapeHtml(line.id) +
          '">Quitar</button>' +
          '</div>' +
          '<div class="qty-stepper">' +
          '<button type="button" class="qty-btn" data-cart-dec="' +
          escapeHtml(line.id) +
          '" aria-label="Restar">&minus;</button>' +
          '<span class="qty-val">' +
          line.quantity +
          '</span>' +
          '<button type="button" class="qty-btn" data-cart-inc="' +
          escapeHtml(line.id) +
          '" aria-label="Sumar">+</button>' +
          '</div>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    var orderTypes = [{ id: 'takeout', label: 'Para llevar', icon: ICONS.bag(15) }];
    if (store.allowDeliveryOrders) {
      orderTypes.push({ id: 'delivery', label: 'Domicilio', icon: ICONS.bike(15) });
    }
    if (state.mesa && store.allowTableWhatsappOrders) {
      orderTypes.unshift({
        id: 'table',
        label: 'Mesa ' + state.mesa,
        icon: ICONS.utensils(15),
      });
    }

    var segmentsHtml =
      '<div class="segment-group">' +
      orderTypes
        .map(function (opt) {
          return (
            '<button type="button" class="segment-btn' +
            (form.orderType === opt.id ? ' active' : '') +
            '" data-order-type="' +
            opt.id +
            '">' +
            opt.icon +
            '<span>' +
            escapeHtml(opt.label) +
            '</span></button>'
          );
        })
        .join('') +
      '</div>';

    var totals = getCartTotals();
    var liveSchedule = evaluateStoreSchedule(store);
    var deliverySummary = computeDeliveryFeeSummary(store, form, totals.totalCents);
    var promoSummary = computeActivePromoSummary(
      store,
      form,
      totals.totalCents,
      deliverySummary.feeCents,
    );
    var effectiveDeliveryFeeCents = promoSummary.grantsFreeDelivery ? 0 : deliverySummary.feeCents;
    var itemDiscountCents = promoSummary.grantsFreeDelivery ? 0 : promoSummary.discountCents;
    var grandTotalCents = Math.max(
      0,
      totals.totalCents - itemDiscountCents + effectiveDeliveryFeeCents,
    );

    if (
      liveSchedule.hasSchedule &&
      !liveSchedule.isOpenNow &&
      liveSchedule.slotsToday.length > 0 &&
      form.scheduleMode === 'asap'
    ) {
      form.scheduleMode = 'scheduled';
      if (!form.scheduledSlot) {
        form.scheduledSlot = liveSchedule.slotsToday[0].value;
      }
    }

    var isNameInvalid = form.errorField === 'name';
    var isZoneInvalid = form.errorField === 'zone';
    var isAddressInvalid = form.errorField === 'address';
    var isTableInvalid = form.errorField === 'table';
    var isScheduleInvalid = form.errorField === 'schedule';

    var scheduleStatusBannerHtml = '';
    if (liveSchedule.hasSchedule && !liveSchedule.isOpenNow) {
      scheduleStatusBannerHtml =
        '<div class="store-closed-banner">' +
        ICONS.clock(16) +
        '<div><strong>' +
        escapeHtml(liveSchedule.statusLabel) +
        '</strong>' +
        (liveSchedule.slotsToday.length > 0
          ? '<span>Puedes agendar tu pedido para más tarde hoy.</span>'
          : '<span>Por el momento no se reciben pedidos inmediatos.</span>') +
        '</div></div>';
    }

    var scheduleSelectorHtml = '';
    if (
      liveSchedule.hasSchedule &&
      !liveSchedule.pausedManually &&
      store.schedule &&
      store.schedule.allowScheduledOrders !== false &&
      (liveSchedule.isOpenNow || liveSchedule.slotsToday.length > 0)
    ) {
      var asapDisabled = !liveSchedule.isOpenNow;
      scheduleSelectorHtml =
        '<div class="field field-checkout' +
        (isScheduleInvalid ? ' field-invalid' : '') +
        '" data-checkout-field="schedule">' +
        '<div class="field-label-row"><label>¿Cuándo lo quieres?</label>' +
        (isScheduleInvalid ? '<span class="badge-missing">Elige hora</span>' : '') +
        '</div>' +
        '<div class="segment-group">' +
        '<button type="button" class="segment-btn' +
        (form.scheduleMode === 'asap' && !asapDisabled ? ' active' : '') +
        '" data-schedule-mode="asap"' +
        (asapDisabled ? ' disabled style="opacity:0.45;cursor:not-allowed"' : '') +
        '>' +
        ICONS.clock(14) +
        '<span>Lo antes posible' +
        (liveSchedule.waitLabel ? ' (' + escapeHtml(liveSchedule.waitLabel) + ')' : '') +
        '</span></button>' +
        (liveSchedule.slotsToday.length > 0
          ? '<button type="button" class="segment-btn' +
            (form.scheduleMode === 'scheduled' ? ' active' : '') +
            '" data-schedule-mode="scheduled">' +
            ICONS.clock(14) +
            '<span>Agendar hora</span></button>'
          : '') +
        '</div>' +
        (form.scheduleMode === 'scheduled' && liveSchedule.slotsToday.length > 0
          ? '<div class="schedule-slots-row">' +
            liveSchedule.slotsToday
              .map(function (slot) {
                var activeSlot = form.scheduledSlot === slot.value;
                return (
                  '<button type="button" class="schedule-slot-chip' +
                  (activeSlot ? ' active' : '') +
                  '" data-scheduled-slot="' +
                  escapeHtml(slot.value) +
                  '">' +
                  escapeHtml(slot.label) +
                  '</button>'
                );
              })
              .join('') +
            '</div>'
          : '') +
        '</div>';
    }

    var freeDeliveryProgressHtml = '';
    if (
      form.orderType === 'delivery' &&
      deliverySummary.mode !== 'EXTERNAL_COURIER' &&
      typeof store.freeDeliveryOverCents === 'number' &&
      store.freeDeliveryOverCents > 0
    ) {
      var pct = Math.min(
        100,
        Math.round((totals.totalCents / store.freeDeliveryOverCents) * 100),
      );
      freeDeliveryProgressHtml =
        '<div class="delivery-progress-box' +
        (deliverySummary.isFreeUnlocked ? ' unlocked' : '') +
        '">' +
        '<div class="delivery-progress-header">' +
        '<span class="delivery-progress-text">' +
        (deliverySummary.isFreeUnlocked
          ? '¡Envío gratis desbloqueado!'
          : 'Te faltan <strong>' +
            escapeHtml(formatCents(deliverySummary.missingForFreeCents)) +
            '</strong> para envío gratis') +
        '</span>' +
        '<span class="delivery-progress-pct">' +
        pct +
        '%</span>' +
        '</div>' +
        '<div class="delivery-progress-track"><div class="delivery-progress-fill' +
        (deliverySummary.isFreeUnlocked ? ' unlocked' : '') +
        '" style="width:' +
        pct +
        '%"></div></div>' +
        '</div>';
    }

    var minDeliveryWarnHtml = '';
    if (
      form.orderType === 'delivery' &&
      typeof store.minDeliveryOrderCents === 'number' &&
      store.minDeliveryOrderCents > 0 &&
      totals.totalCents < store.minDeliveryOrderCents
    ) {
      minDeliveryWarnHtml =
        '<div class="form-error">Pedido mínimo a domicilio: ' +
        escapeHtml(formatCents(store.minDeliveryOrderCents)) +
        ' (te faltan ' +
        escapeHtml(formatCents(store.minDeliveryOrderCents - totals.totalCents)) +
        ').</div>';
    }

    var extraFieldsHtml = '';
    if (form.orderType === 'delivery') {
      var zones =
        deliverySummary.mode === 'ZONES_OR_FIXED' && Array.isArray(store.deliveryZones)
          ? store.deliveryZones
          : [];
      if (zones.length > 0) {
        extraFieldsHtml +=
          '<div class="field field-checkout' +
          (isZoneInvalid ? ' field-invalid' : '') +
          '" data-checkout-field="zone">' +
          '<div class="field-label-row">' +
          '<label for="checkout-zone">Colonia / Zona de envío *</label>' +
          '<span class="' +
          (isZoneInvalid ? 'badge-missing' : 'badge-required') +
          '">' +
          (isZoneInvalid ? 'Falta elegir' : 'Obligatorio') +
          '</span>' +
          '</div>' +
          (isZoneInvalid && form.error
            ? '<div class="field-error-hint">' +
              ICONS.alert(14) +
              '<span>' +
              escapeHtml(form.error) +
              '</span></div>'
            : '') +
          '<select id="checkout-zone" class="select-input"' +
          (isZoneInvalid ? ' aria-invalid="true"' : '') +
          '>' +
          '<option value="">Selecciona tu colonia...</option>' +
          zones
            .map(function (z) {
              var sel = z.id === form.deliveryZoneId ? ' selected' : '';
              var feeLabel = deliverySummary.isFreeUnlocked
                ? 'Gratis'
                : z.feeCents > 0
                  ? '+' + formatCents(z.feeCents)
                  : 'Gratis';
              return (
                '<option value="' +
                escapeHtml(z.id) +
                '"' +
                sel +
                '>' +
                escapeHtml(z.name + ' (' + feeLabel + ')') +
                '</option>'
              );
            })
            .join('') +
          '</select>' +
          '</div>';
      }

      extraFieldsHtml +=
        '<div class="field field-checkout' +
        (isAddressInvalid ? ' field-invalid' : '') +
        '" data-checkout-field="address">' +
        '<div class="field-label-row">' +
        '<label for="checkout-address">Dirección de entrega *</label>' +
        '<span class="' +
        (isAddressInvalid ? 'badge-missing' : 'badge-required') +
        '">' +
        (isAddressInvalid ? 'Falta completar' : 'Obligatorio') +
        '</span>' +
        '</div>' +
        (isAddressInvalid && form.error
          ? '<div class="field-error-hint">' +
            ICONS.alert(14) +
            '<span>' +
            escapeHtml(form.error) +
            '</span></div>'
          : '') +
        '<input id="checkout-address" type="text" maxlength="180" autocomplete="street-address" placeholder="Calle, número y colonia" value="' +
        escapeHtml(form.address) +
        '"' +
        (isAddressInvalid ? ' aria-invalid="true"' : '') +
        ' />' +
        '<div class="gps-row">' +
        (form.gpsUrl
          ? '<span class="gps-attached-pill">' +
            ICONS.mapPin(13) +
            '<span>Ubicación fijada en mapa</span>' +
            '<button type="button" class="gps-edit-btn" id="open-map-picker-btn">Mover pin</button>' +
            '<button type="button" class="gps-clear-btn" id="clear-gps-btn" aria-label="Quitar GPS">&times;</button>' +
            '</span>'
          : '<button type="button" class="gps-btn" id="open-map-picker-btn"' +
            (form.gpsLoading ? ' disabled' : '') +
            '>' +
            ICONS.mapPin(13) +
            '<span>' +
            (form.gpsLoading ? 'Obteniendo ubicación...' : 'Ubicar en el mapa / Mi GPS') +
            '</span></button>') +
        '</div>' +
        (deliverySummary.mode === 'CONFIRM_AT_POS' && !deliverySummary.isFreeUnlocked
          ? '<div class="delivery-mode-hint">El costo de envío se confirma al recibir tu pedido según tu ubicación.</div>'
          : deliverySummary.mode === 'EXTERNAL_COURIER'
            ? '<div class="delivery-mode-hint">El envío lo cobra directamente el repartidor al entregar.</div>'
            : '') +
        '</div>' +
        '<div class="field field-checkout">' +
        '<label for="checkout-references">Referencias (opcional)</label>' +
        '<input id="checkout-references" type="text" maxlength="140" placeholder="Ej. Portón negro, casa esquina..." value="' +
        escapeHtml(form.references) +
        '" />' +
        '</div>';
    } else if (form.orderType === 'table') {
      extraFieldsHtml +=
        '<div class="field field-checkout' +
        (isTableInvalid ? ' field-invalid' : '') +
        '" data-checkout-field="table">' +
        '<div class="field-label-row">' +
        '<label for="checkout-table">Número de mesa *</label>' +
        '<span class="' +
        (isTableInvalid ? 'badge-missing' : 'badge-required') +
        '">' +
        (isTableInvalid ? 'Falta completar' : 'Obligatorio') +
        '</span>' +
        '</div>' +
        (isTableInvalid && form.error
          ? '<div class="field-error-hint">' +
            ICONS.alert(14) +
            '<span>' +
            escapeHtml(form.error) +
            '</span></div>'
          : '') +
        '<input id="checkout-table" type="text" maxlength="24" placeholder="Ej. Mesa 4" value="' +
        escapeHtml(form.tableNumber) +
        '"' +
        (isTableInvalid ? ' aria-invalid="true"' : '') +
        ' />' +
        '</div>';
    }

    var paymentMethods = [
      { id: 'efectivo', label: 'Efectivo' },
      { id: 'tarjeta', label: 'Tarjeta' },
      { id: 'transferencia', label: 'Transferencia' },
    ];
    var cashChangeHtml = '';
    if (form.paymentMethod === 'efectivo') {
      var cashPresets = ['Exacto', '$200', '$500', '$1,000'];
      cashChangeHtml =
        '<div class="cash-change-wrap">' +
        '<span class="cash-change-label">¿Con cuánto pagas? (opcional)</span>' +
        '<div class="cash-change-chips">' +
        cashPresets
          .map(function (val) {
            return (
              '<button type="button" class="cash-chip' +
              (form.cashChangeFor === val ? ' active' : '') +
              '" data-cash-change="' +
              escapeHtml(val) +
              '">' +
              escapeHtml(val) +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        '</div>';
    }

    var bankTransferHtml = '';
    if (
      form.paymentMethod === 'transferencia' &&
      store.bankTransfer &&
      store.bankTransfer.enabled &&
      store.bankTransfer.accountNumber
    ) {
      bankTransferHtml =
        '<div class="bank-transfer-card">' +
        '<div class="bank-transfer-header">' +
        '<span class="bank-transfer-title">' +
        ICONS.creditCard(15) +
        '<span>Datos para transferencia</span></span>' +
        '<button type="button" class="bank-copy-btn" id="copy-bank-account-btn">' +
        ICONS.copy(13) +
        '<span>Copiar cuenta</span></button>' +
        '</div>' +
        (store.bankTransfer.bankName
          ? '<div class="bank-transfer-row"><span>Banco:</span><strong>' +
            escapeHtml(store.bankTransfer.bankName) +
            '</strong></div>'
          : '') +
        (store.bankTransfer.accountHolder
          ? '<div class="bank-transfer-row"><span>Titular:</span><strong>' +
            escapeHtml(store.bankTransfer.accountHolder) +
            '</strong></div>'
          : '') +
        '<div class="bank-transfer-row"><span>CLABE / Tarjeta:</span><strong class="bank-account-num">' +
        escapeHtml(store.bankTransfer.accountNumber) +
        '</strong></div>' +
        '<div class="bank-transfer-note">Envía tu comprobante de pago por WhatsApp junto con el pedido.</div>' +
        '</div>';
    }

    var paymentHtml =
      '<div class="field">' +
      '<label>Forma de pago preferida</label>' +
      '<div class="segment-group">' +
      paymentMethods
        .map(function (pm) {
          return (
            '<button type="button" class="segment-btn' +
            (form.paymentMethod === pm.id ? ' active' : '') +
            '" data-payment-method="' +
            pm.id +
            '">' +
            escapeHtml(pm.label) +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      cashChangeHtml +
      bankTransferHtml +
      '</div>';

    var hasStoreCoupons = Array.isArray(store.coupons) && store.coupons.length > 0;
    var promoSectionHtml = '';
    if (hasStoreCoupons || promoSummary.hasPromo) {
      var appliedBannerHtml = '';
      if (promoSummary.hasPromo) {
        appliedBannerHtml =
          '<div class="promo-applied-card' +
          (promoSummary.minMissingCents > 0 ? ' pending' : '') +
          '">' +
          '<div class="promo-applied-copy">' +
          '<span class="promo-applied-title">' +
          (promoSummary.source === 'wheel' ? ICONS.gift(14) : ICONS.tag(14)) +
          '<span>' +
          escapeHtml(
            (promoSummary.source === 'wheel' ? 'Premio ruleta: ' : 'Cupón ' + promoSummary.codeOrLabel + ': ') +
              promoSummary.label,
          ) +
          '</span></span>' +
          (promoSummary.minMissingCents > 0
            ? '<span class="promo-applied-sub">Agrega ' +
              escapeHtml(formatCents(promoSummary.minMissingCents)) +
              ' más para activar este beneficio</span>'
            : promoSummary.discountCents > 0
              ? '<span class="promo-applied-sub">Ahorras ' +
                escapeHtml(formatCents(promoSummary.discountCents)) +
                '</span>'
              : '<span class="promo-applied-sub">Beneficio activo en tu pedido</span>') +
          '</div>' +
          (promoSummary.source === 'coupon'
            ? '<button type="button" class="promo-remove-btn" id="remove-coupon-btn">Quitar</button>'
            : '') +
          '</div>';
      }

      var couponInputHtml = hasStoreCoupons && !form.appliedCoupon
        ? '<div class="coupon-input-row">' +
          '<input id="checkout-coupon" type="text" maxlength="20" placeholder="Código de cupón (ej. BIENVENIDO10)" value="' +
          escapeHtml(form.couponInput) +
          '" />' +
          '<button type="button" class="btn btn-secondary coupon-apply-btn" id="apply-coupon-btn">Aplicar</button>' +
          '</div>' +
          (form.couponError
            ? '<div class="field-error-hint">' +
              ICONS.alert(13) +
              '<span>' +
              escapeHtml(form.couponError) +
              '</span></div>'
            : '')
        : '';

      promoSectionHtml =
        '<div class="field">' +
        '<label>Cupones y promociones</label>' +
        appliedBannerHtml +
        couponInputHtml +
        '</div>';
    }

    els.cartModalBody.innerHTML =
      scheduleStatusBannerHtml +
      '<div class="cart-items-hint">Toca cualquier platillo para editar sus opciones o modificadores</div>' +
      '<div class="cart-items">' +
      itemsHtml +
      '</div>' +
      renderCartUpsellHtml() +
      '<div class="field"><label>Tipo de pedido</label>' +
      segmentsHtml +
      '</div>' +
      freeDeliveryProgressHtml +
      minDeliveryWarnHtml +
      scheduleSelectorHtml +
      '<div class="cart-form-grid">' +
      '<div class="field field-checkout' +
      (isNameInvalid ? ' field-invalid' : '') +
      '" data-checkout-field="name">' +
      '<div class="field-label-row">' +
      '<label for="checkout-name">Tu nombre *</label>' +
      '<span class="' +
      (isNameInvalid ? 'badge-missing' : 'badge-required') +
      '">' +
      (isNameInvalid ? 'Falta completar' : 'Obligatorio') +
      '</span>' +
      '</div>' +
      (isNameInvalid && form.error
        ? '<div class="field-error-hint">' +
          ICONS.alert(14) +
          '<span>' +
          escapeHtml(form.error) +
          '</span></div>'
        : '') +
      '<input id="checkout-name" type="text" maxlength="80" autocomplete="name" placeholder="¿A nombre de quién?" value="' +
      escapeHtml(form.customerName) +
      '"' +
      (isNameInvalid ? ' aria-invalid="true"' : '') +
      ' />' +
      '</div>' +
      '<div class="field field-checkout">' +
      '<label for="checkout-phone">Teléfono (opcional)</label>' +
      '<input id="checkout-phone" type="tel" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="Ej. 6421234567" value="' +
      escapeHtml(form.customerPhone) +
      '" />' +
      '</div>' +
      extraFieldsHtml +
      '</div>' +
      promoSectionHtml +
      paymentHtml +
      '<div class="field">' +
      '<label for="checkout-notes">Notas para el restaurante (opcional)</label>' +
      '<textarea id="checkout-notes" maxlength="240" placeholder="Ej. Cubiertos, salsa roja aparte...">' +
      escapeHtml(form.notes) +
      '</textarea>' +
      '</div>' +
      (form.error && !form.errorField
        ? '<div class="form-error">' + escapeHtml(form.error) + '</div>'
        : '');

    var discountRowHtml = '';
    if (promoSummary.hasPromo && promoSummary.minMissingCents === 0 && itemDiscountCents > 0) {
      discountRowHtml =
        '<div class="summary-sub-row summary-discount-row"><span>Descuento (' +
        escapeHtml(promoSummary.codeOrLabel) +
        ')</span><span>-' +
        escapeHtml(formatCents(itemDiscountCents)) +
        '</span></div>';
    }

    var deliveryRowHtml = '';
    if (form.orderType === 'delivery') {
      if (deliverySummary.mode === 'EXTERNAL_COURIER') {
        deliveryRowHtml =
          '<div class="summary-sub-row"><span>Envío</span><span>Lo cobra el repartidor</span></div>';
      } else if (deliverySummary.mode === 'CONFIRM_AT_POS') {
        deliveryRowHtml =
          '<div class="summary-sub-row"><span>Envío</span><span>' +
          (deliverySummary.isFreeUnlocked || promoSummary.grantsFreeDelivery
            ? 'Gratis'
            : 'Por confirmar') +
          '</span></div>';
      } else if (deliverySummary.zone) {
        deliveryRowHtml =
          '<div class="summary-sub-row"><span>Envío (' +
          escapeHtml(deliverySummary.zone.name) +
          ')</span><span>' +
          (effectiveDeliveryFeeCents > 0
            ? escapeHtml(formatCents(effectiveDeliveryFeeCents))
            : 'Gratis') +
          '</span></div>';
      }
    }

    els.cartModalFooter.innerHTML =
      discountRowHtml +
      deliveryRowHtml +
      '<div class="summary-row"><span>Total estimado</span><span>' +
      escapeHtml(formatCents(grandTotalCents)) +
      '</span></div>' +
      '<button type="button" class="btn btn-whatsapp" id="send-whatsapp-btn">' +
      ICONS.whatsapp(18) +
      '<span>' +
      (form.scheduleMode === 'scheduled' && form.scheduledSlot
        ? 'Agendar por WhatsApp (' + escapeHtml(formatMinutesTo12h(parseHhmmToMinutes(form.scheduledSlot) || 0)) + ')'
        : 'Enviar pedido por WhatsApp') +
      '</span></button>';
  }

  function handleSendWhatsapp() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;

    var validation = validateCheckoutForm();
    if (validation) {
      form.error = validation.message;
      form.errorField = validation.field;
      renderCartModal();
      if (validation.field) {
        scrollAndHighlightCheckoutField(validation.field, validation.inputId);
      } else {
        els.cartModalBody.scrollTop = els.cartModalBody.scrollHeight;
      }
      showToast(validation.message);
      return;
    }

    var waPhone = String(store.whatsappPhone || '').replace(/\D/g, '');
    var orderRef = generateWebOrderRef();
    var totals = getCartTotals();
    var deliverySummary = computeDeliveryFeeSummary(store, form, totals.totalCents);
    var promoSummary = computeActivePromoSummary(
      store,
      form,
      totals.totalCents,
      deliverySummary.feeCents,
    );
    var effectiveDeliveryFeeCents = promoSummary.grantsFreeDelivery ? 0 : deliverySummary.feeCents;
    var itemDiscountCents = promoSummary.grantsFreeDelivery ? 0 : promoSummary.discountCents;
    var grandTotalCents = Math.max(
      0,
      totals.totalCents - itemDiscountCents + effectiveDeliveryFeeCents,
    );
    var orderLabel =
      form.orderType === 'delivery'
        ? 'Domicilio'
        : form.orderType === 'table'
          ? 'En mesa (' + form.tableNumber.trim() + ')'
          : 'Para llevar';
    var paymentLabel =
      form.paymentMethod === 'tarjeta'
        ? 'Tarjeta'
        : form.paymentMethod === 'transferencia'
          ? 'Transferencia'
          : 'Efectivo';
    if (form.paymentMethod === 'efectivo' && form.cashChangeFor) {
      paymentLabel += ' (Paga con ' + form.cashChangeFor + ')';
    }

    var lines = [];
    lines.push('*PEDIDO WEB #' + orderRef + '*');
    lines.push(store.name);
    lines.push('');

    var entregaLine = orderLabel;
    if (form.scheduleMode === 'scheduled' && form.scheduledSlot) {
      var schMin = parseHhmmToMinutes(form.scheduledSlot);
      entregaLine +=
        ' · AGENDADO ' +
        (schMin !== null ? formatMinutesTo12h(schMin) : form.scheduledSlot);
    }
    lines.push('*Entrega:* ' + entregaLine);
    lines.push('*Cliente:* ' + form.customerName.trim());
    if (form.customerPhone && form.customerPhone.trim()) {
      lines.push('*Tel:* ' + form.customerPhone.trim());
    }
    if (form.orderType === 'delivery') {
      if (deliverySummary.zone) {
        lines.push('*Colonia:* ' + deliverySummary.zone.name);
      }
      var dirLine = form.address.trim();
      if (form.references && form.references.trim()) {
        dirLine += ' (' + form.references.trim() + ')';
      }
      lines.push('*Dirección:* ' + dirLine);
      if (form.gpsUrl) {
        lines.push('*Mapa:* ' + form.gpsUrl);
      }
    }
    lines.push('*Pago:* ' + paymentLabel);
    lines.push('');
    lines.push('*Pedido:*');

    state.cart.forEach(function (item, itemIdx) {
      if (itemIdx > 0) lines.push('');
      var variantText = item.variantName ? ' (' + item.variantName + ')' : '';
      lines.push(
        '• ' +
          item.quantity +
          'x ' +
          item.productName +
          variantText +
          ' — ' +
          formatCents(item.unitPriceCents * item.quantity),
      );
      if (Array.isArray(item.comboSummaryLines) && item.comboSummaryLines.length > 0) {
        item.comboSummaryLines.forEach(function (cLine) {
          lines.push('  · ' + cLine);
        });
      } else if (item.modifiers && item.modifiers.length > 0) {
        lines.push(
          '  + ' +
            item.modifiers
              .map(function (m) {
                return m.optionName;
              })
              .join(', '),
        );
      }
      if (item.note) {
        lines.push('  Nota: ' + item.note);
      }
    });

    lines.push('');
    if (promoSummary.hasPromo && promoSummary.minMissingCents === 0) {
      lines.push(
        '*Cupón:* ' +
          promoSummary.codeOrLabel +
          (promoSummary.discountCents > 0
            ? ' (-' + formatCents(promoSummary.discountCents) + ')'
            : ' (' + promoSummary.label + ')'),
      );
    }
    if (form.orderType === 'delivery') {
      if (deliverySummary.mode === 'EXTERNAL_COURIER') {
        lines.push('*Envío:* Lo cobra el repartidor');
      } else if (deliverySummary.mode === 'CONFIRM_AT_POS') {
        lines.push(
          '*Envío:* ' +
            (deliverySummary.isFreeUnlocked || promoSummary.grantsFreeDelivery
              ? 'Gratis'
              : 'Por confirmar'),
        );
      } else if (deliverySummary.zone) {
        lines.push(
          '*Envío (' +
            deliverySummary.zone.name +
            '):* ' +
            (effectiveDeliveryFeeCents > 0 ? formatCents(effectiveDeliveryFeeCents) : 'Gratis'),
        );
      } else if (deliverySummary.isFreeUnlocked || promoSummary.grantsFreeDelivery) {
        lines.push('*Envío:* Gratis');
      }
    }
    if (form.notes.trim()) {
      lines.push('*Notas:* ' + form.notes.trim());
    }
    lines.push('*Total estimado:* ' + formatCents(grandTotalCents));

    var bodyForSig = lines.join('\n');
    var integrityCode = computeWhatsappOrderSignature(bodyForSig);
    lines.push('');
    lines.push('Ref: #' + orderRef + ' · ' + integrityCode);

    var waMessage = lines.join('\n');
    var waUrl = 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(waMessage);

    // Save customer profile and last order for 1-click repeat before clearing cart.
    saveCustomerProfile();
    saveLastOrder(state.cart, totals.totalCents, totals.count);

    // Always clear the cart after sending so the next order starts clean.
    state.cart = [];
    saveCartToStorage();
    form.notes = '';
    form.cashChangeFor = '';
    form.appliedCoupon = null;
    form.couponInput = '';
    form.couponError = '';
    form.scheduleMode = 'asap';
    form.scheduledSlot = '';
    form.error = '';
    form.errorField = null;
    form.lastOrderRef = orderRef;
    form.lastWaUrl = waUrl;
    form.lastWaMessage = waMessage;
    form.lastSentCount = totals.count;
    form.lastSentTotalCents = grandTotalCents;

    renderRepeatOrderBanner();
    renderCartBar();
    renderFeaturedPromo();
    renderCombosSpotlight();
    renderCatalog();
    renderCartModal();
    els.cartModalBody.scrollTop = 0;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    showToast('Pedido #' + orderRef + ' enviado — carrito limpiado');
  }

  // =========================================================================
  // Event Binding
  // =========================================================================

  function bindEvents() {
    els.themeToggle.addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme');
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      applyCustomSurfaceOverrides(state.snapshot && state.snapshot.store);
      try {
        localStorage.setItem('cocina_menu_theme', next);
      } catch (_err) {
        // Ignore storage failures.
      }
    });

    els.retryBtn.addEventListener('click', function () {
      loadMenu();
    });

    els.openDemoBtn.addEventListener('click', function () {
      state.mode = 'demo';
      state.slug = 'taqueria-el-buen-sabor';
      applySnapshot(DEMO_SNAPSHOT, true);
    });

    els.searchInput.addEventListener('input', function () {
      state.searchQuery = els.searchInput.value;
      els.searchClear.classList.toggle('hidden', state.searchQuery.length === 0);
      renderFeaturedPromo();
      renderCombosSpotlight();
      renderCatalog();
    });

    els.searchClear.addEventListener('click', function () {
      state.searchQuery = '';
      els.searchInput.value = '';
      els.searchClear.classList.add('hidden');
      renderFeaturedPromo();
      renderCombosSpotlight();
      renderCatalog();
      els.searchInput.focus();
    });

    if (els.layoutListBtn) {
      els.layoutListBtn.addEventListener('click', function () {
        setLayoutMode('LIST');
        renderCatalog();
      });
    }
    if (els.layoutGridBtn) {
      els.layoutGridBtn.addEventListener('click', function () {
        setLayoutMode('GRID');
        renderCatalog();
      });
    }

    els.categoryBar.addEventListener('click', function (evt) {
      var pill = evt.target.closest('[data-category-id]');
      if (!pill) return;
      state.selectedCategoryId = pill.getAttribute('data-category-id') || 'ALL';
      renderCategoryBar();
      renderFeaturedPromo();
      renderCombosSpotlight();
      renderCatalog();
    });

    function handleProductClick(evt) {
      var card = evt.target.closest('[data-product-id]');
      if (!card || card.classList.contains('unavailable')) return;
      openProductModal(card.getAttribute('data-product-id'));
    }

    if (els.repeatOrderSection) {
      els.repeatOrderSection.addEventListener('click', function (evt) {
        if (evt.target.closest('#repeat-last-order-btn')) {
          restoreLastOrderToCart();
        }
      });
    }

    els.menuCatalog.addEventListener('click', handleProductClick);
    if (els.featuredPromoSection) {
      els.featuredPromoSection.addEventListener('click', handleProductClick);
    }
    if (els.combosSpotlight) {
      els.combosSpotlight.addEventListener('click', handleProductClick);
    }

    els.cartBarBtn.addEventListener('click', openCartModal);

    if (els.mapGpsLocateBtn) {
      els.mapGpsLocateBtn.addEventListener('click', function () {
        locateUserOnMap(true);
      });
    }

    if (els.confirmMapPinBtn) {
      els.confirmMapPinBtn.addEventListener('click', function () {
        if (
          typeof state.mapPicker.lat === 'number' &&
          typeof state.mapPicker.lng === 'number'
        ) {
          state.checkoutForm.gpsUrl =
            'https://maps.google.com/?q=' +
            state.mapPicker.lat.toFixed(6) +
            ',' +
            state.mapPicker.lng.toFixed(6);
          saveCustomerProfile();
          closeMapPickerModal();
          renderCartModal();
          showToast('Ubicación confirmada en el mapa');
        }
      });
    }

    document.addEventListener('click', function (evt) {
      var closeTrigger = evt.target.closest('[data-close-modal]');
      if (closeTrigger) {
        var targetModal = closeTrigger.getAttribute('data-close-modal');
        if (targetModal === 'map') {
          closeMapPickerModal();
        } else if (targetModal === 'lightbox') {
          closeLightbox();
        } else {
          closeModals();
        }
        return;
      }
      if (evt.target === els.lightboxModal || evt.target === els.lightboxStage) {
        closeLightbox();
        return;
      }
      if (evt.target === els.mapPickerModal) {
        closeMapPickerModal();
        return;
      }
      if (evt.target === els.productModal || evt.target === els.cartModal) {
        closeModals();
      }
    });

    if (els.lightboxPrev) {
      els.lightboxPrev.addEventListener('click', function (evt) {
        evt.stopPropagation();
        stepLightbox(-1);
      });
    }
    if (els.lightboxNext) {
      els.lightboxNext.addEventListener('click', function (evt) {
        evt.stopPropagation();
        stepLightbox(1);
      });
    }
    if (els.lightboxZoomBtn) {
      els.lightboxZoomBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        state.lightbox.zoomed = !state.lightbox.zoomed;
        renderLightbox();
      });
    }
    if (els.lightboxImg) {
      els.lightboxImg.addEventListener('click', function (evt) {
        evt.stopPropagation();
        state.lightbox.zoomed = !state.lightbox.zoomed;
        renderLightbox();
      });
    }
    if (els.lightboxThumbs) {
      els.lightboxThumbs.addEventListener('click', function (evt) {
        var btn = evt.target.closest('[data-lb-index]');
        if (!btn) return;
        evt.stopPropagation();
        var nextIdx = Number.parseInt(btn.getAttribute('data-lb-index'), 10);
        if (Number.isFinite(nextIdx)) {
          state.lightbox.index = nextIdx;
          state.lightbox.zoomed = false;
          renderLightbox();
          if (state.modalDraft && state.activeProduct) {
            state.modalDraft.galleryIndex = nextIdx;
            renderProductModal();
          }
        }
      });
    }
    if (els.lightboxStage) {
      els.lightboxStage.addEventListener(
        'touchstart',
        function (evt) {
          if (evt.touches && evt.touches.length === 1) {
            state.lightbox.touchStartX = evt.touches[0].clientX;
          }
        },
        { passive: true },
      );
      els.lightboxStage.addEventListener(
        'touchend',
        function (evt) {
          if (state.lightbox.touchStartX === null || !evt.changedTouches || !evt.changedTouches[0]) {
            return;
          }
          var dx = evt.changedTouches[0].clientX - state.lightbox.touchStartX;
          state.lightbox.touchStartX = null;
          if (Math.abs(dx) > 42) {
            stepLightbox(dx < 0 ? 1 : -1);
          }
        },
        { passive: true },
      );
    }

    document.addEventListener('keydown', function (evt) {
      if (state.lightbox.open) {
        if (evt.key === 'Escape') {
          closeLightbox();
          return;
        }
        if (evt.key === 'ArrowLeft') {
          stepLightbox(-1);
          return;
        }
        if (evt.key === 'ArrowRight') {
          stepLightbox(1);
          return;
        }
      }
      if (evt.key === 'Escape') {
        closeModals();
      }
    });

    els.productModalBody.addEventListener(
      'touchstart',
      function (evt) {
        if (!evt.target.closest('#modal-gallery-stage')) return;
        if (evt.touches && evt.touches.length === 1) {
          state.modalTouchStartX = evt.touches[0].clientX;
        }
      },
      { passive: true },
    );

    els.productModalBody.addEventListener(
      'touchend',
      function (evt) {
        if (
          state.modalTouchStartX === null ||
          !state.modalDraft ||
          !state.activeProduct ||
          !evt.changedTouches ||
          !evt.changedTouches[0]
        ) {
          return;
        }
        var dx = evt.changedTouches[0].clientX - state.modalTouchStartX;
        state.modalTouchStartX = null;
        var gallery = getProductGallery(state.activeProduct);
        if (gallery.length > 1 && Math.abs(dx) > 42) {
          var step = dx < 0 ? 1 : -1;
          state.modalDraft.galleryIndex =
            ((Number(state.modalDraft.galleryIndex) || 0) + step + gallery.length) % gallery.length;
          renderProductModal();
        }
      },
      { passive: true },
    );

    els.productModalBody.addEventListener('click', function (evt) {
      if (!state.modalDraft || !state.activeProduct) return;

      var galStepBtn = evt.target.closest('[data-gallery-step]');
      if (galStepBtn) {
        evt.stopPropagation();
        var galleryList = getProductGallery(state.activeProduct);
        if (galleryList.length > 1) {
          var stepVal = Number.parseInt(galStepBtn.getAttribute('data-gallery-step'), 10) || 1;
          state.modalDraft.galleryIndex =
            ((Number(state.modalDraft.galleryIndex) || 0) + stepVal + galleryList.length) %
            galleryList.length;
          renderProductModal();
        }
        return;
      }

      var galThumbBtn = evt.target.closest('[data-gallery-index]');
      if (galThumbBtn) {
        evt.stopPropagation();
        var nextGalIdx = Number.parseInt(galThumbBtn.getAttribute('data-gallery-index'), 10);
        if (Number.isFinite(nextGalIdx)) {
          state.modalDraft.galleryIndex = nextGalIdx;
          renderProductModal();
        }
        return;
      }

      if (evt.target.closest('[data-open-lightbox]')) {
        evt.stopPropagation();
        var lbImages = getProductGallery(state.activeProduct);
        var priceInfo = getProductPriceSummary(state.activeProduct);
        openLightbox(
          lbImages,
          Number(state.modalDraft.galleryIndex) || 0,
          state.activeProduct.name,
          formatCents(priceInfo.priceCents),
        );
        return;
      }

      var modeBtn = evt.target.closest('[data-combo-mode-slot]');
      if (modeBtn) {
        var modeSlotId = modeBtn.getAttribute('data-combo-mode-slot');
        var nextMode = modeBtn.getAttribute('data-combo-mode');
        var sd = state.modalDraft.slotDrafts && state.modalDraft.slotDrafts[modeSlotId];
        if (sd && nextMode && sd.mode !== nextMode) {
          if (nextMode === 'INDIVIDUAL' && hasAnySelection(sd.groupedPiece.selections)) {
            var allIndivEmpty = sd.individualPieces.every(function (p) {
              return !hasAnySelection(p.selections);
            });
            if (allIndivEmpty) {
              sd.individualPieces = sd.individualPieces.map(function () {
                return {
                  optionId: sd.groupedPiece.optionId,
                  variantId: sd.groupedPiece.variantId,
                  selections: cloneSelectionsMap(sd.groupedPiece.selections),
                };
              });
            }
          } else if (
            nextMode === 'GROUPED_IDENTICAL' &&
            !hasAnySelection(sd.groupedPiece.selections) &&
            sd.individualPieces[0] &&
            hasAnySelection(sd.individualPieces[0].selections)
          ) {
            sd.groupedPiece = {
              optionId: sd.individualPieces[0].optionId,
              variantId: sd.individualPieces[0].variantId,
              selections: cloneSelectionsMap(sd.individualPieces[0].selections),
            };
          }
          sd.mode = nextMode;
          state.modalDraft.error = '';
          state.modalDraft.errorSlotId = null;
          state.modalDraft.errorGroupId = null;
          renderProductModal();
        }
        return;
      }

      var pieceBtn = evt.target.closest('[data-combo-piece-slot]');
      if (pieceBtn) {
        var pieceSlotId = pieceBtn.getAttribute('data-combo-piece-slot');
        var pieceIdx = Number(pieceBtn.getAttribute('data-combo-piece-idx'));
        var psd = state.modalDraft.slotDrafts && state.modalDraft.slotDrafts[pieceSlotId];
        if (psd && Number.isInteger(pieceIdx) && pieceIdx >= 0 && pieceIdx < psd.individualPieces.length) {
          psd.activePieceIndex = pieceIdx;
          state.modalDraft.error = '';
          state.modalDraft.errorSlotId = null;
          state.modalDraft.errorGroupId = null;
          renderProductModal();
        }
        return;
      }

      var copyBtn = evt.target.closest('[data-combo-copy-prev]');
      if (copyBtn) {
        var copySlotId = copyBtn.getAttribute('data-combo-copy-prev');
        var csd = state.modalDraft.slotDrafts && state.modalDraft.slotDrafts[copySlotId];
        if (csd && csd.activePieceIndex > 0) {
          var prevPiece = csd.individualPieces[csd.activePieceIndex - 1];
          if (prevPiece) {
            csd.individualPieces[csd.activePieceIndex] = {
              optionId: prevPiece.optionId,
              variantId: prevPiece.variantId,
              selections: cloneSelectionsMap(prevPiece.selections),
            };
            state.modalDraft.error = '';
            state.modalDraft.errorSlotId = null;
            state.modalDraft.errorGroupId = null;
            renderProductModal();
            showToast('Copiado de Pieza ' + csd.activePieceIndex);
          }
        }
        return;
      }

      var optBtn = evt.target.closest('[data-combo-opt-slot]');
      if (optBtn) {
        var optSlotId = optBtn.getAttribute('data-combo-opt-slot');
        var optId = optBtn.getAttribute('data-combo-opt-id');
        var osd = state.modalDraft.slotDrafts && state.modalDraft.slotDrafts[optSlotId];
        var slotObj = (state.activeProduct.comboSlots || []).find(function (s) {
          return s.id === optSlotId;
        });
        if (osd && slotObj) {
          var chosenOpt = findSlotOption(slotObj, optId, null);
          if (chosenOpt) {
            var targetPiece =
              osd.mode === 'GROUPED_IDENTICAL'
                ? osd.groupedPiece
                : osd.individualPieces[osd.activePieceIndex];
            if (targetPiece && targetPiece.optionId !== chosenOpt.id) {
              targetPiece.optionId = chosenOpt.id;
              targetPiece.variantId = chosenOpt.variantId;
              targetPiece.selections = {};
              state.modalDraft.error = '';
              state.modalDraft.errorSlotId = null;
              state.modalDraft.errorGroupId = null;
              renderProductModal();
            }
          }
        }
      }
    });

    els.productModalBody.addEventListener('change', function (evt) {
      var target = evt.target;
      if (!state.modalDraft) return;
      state.modalDraft.error = '';
      state.modalDraft.errorSlotId = null;
      state.modalDraft.errorGroupId = null;

      if (target.name === 'variant-select') {
        state.modalDraft.variantId = target.value;
        renderProductModal();
        return;
      }

      var groupId = target.getAttribute('data-group-id');
      var optionId = target.getAttribute('data-option-id');
      if (!groupId || !optionId) return;

      var group = state.modifierGroupMap.get(groupId);
      if (!group) return;

      var comboSlotId = target.getAttribute('data-combo-slot-id');
      var targetSelections = state.modalDraft.selections;
      if (comboSlotId) {
        var slotDraft = state.modalDraft.slotDrafts && state.modalDraft.slotDrafts[comboSlotId];
        if (!slotDraft) return;
        var activePiece =
          slotDraft.mode === 'GROUPED_IDENTICAL'
            ? slotDraft.groupedPiece
            : slotDraft.individualPieces[slotDraft.activePieceIndex];
        if (!activePiece) return;
        targetSelections = activePiece.selections;
      }

      var isSingle = Number(group.maxSelect) === 1;
      if (isSingle) {
        targetSelections[groupId] = target.checked ? [optionId] : [];
      } else {
        var current = Array.isArray(targetSelections[groupId])
          ? targetSelections[groupId].slice()
          : [];
        var idx = current.indexOf(optionId);
        if (target.checked && idx === -1) {
          var max = Number(group.maxSelect) || 0;
          if (max > 0 && current.length >= max) {
            state.modalDraft.error =
              'Puedes elegir máximo ' + max + ' opciones en "' + group.name + '".';
            state.modalDraft.errorSlotId = comboSlotId || null;
            state.modalDraft.errorGroupId = groupId;
            renderProductModal();
            scrollAndHighlightInvalidGroup(groupId, comboSlotId || null);
            return;
          }
          current.push(optionId);
        } else if (!target.checked && idx !== -1) {
          current.splice(idx, 1);
        }
        targetSelections[groupId] = current;
      }

      renderProductModal();
    });

    els.productModalBody.addEventListener('input', function (evt) {
      if (evt.target.id === 'item-note-input' && state.modalDraft) {
        state.modalDraft.note = evt.target.value;
      }
    });

    els.productModalFooter.addEventListener('click', function (evt) {
      if (!state.modalDraft) return;
      if (evt.target.closest('#draft-qty-dec')) {
        state.modalDraft.quantity = Math.max(1, state.modalDraft.quantity - 1);
        renderProductModal();
      } else if (evt.target.closest('#draft-qty-inc')) {
        state.modalDraft.quantity = Math.min(99, state.modalDraft.quantity + 1);
        renderProductModal();
      } else if (evt.target.closest('#add-to-cart-btn')) {
        handleAddDraftToCart();
      }
    });

    els.cartModalBody.addEventListener('click', function (evt) {
      if (evt.target.closest('#copy-wa-message-btn')) {
        if (state.checkoutForm.lastWaMessage && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(state.checkoutForm.lastWaMessage)
            .then(function () {
              showToast('Mensaje copiado al portapapeles');
            })
            .catch(function () {
              showToast('No se pudo copiar automáticamente');
            });
        } else {
          showToast('Usa el botón Abrir WhatsApp');
        }
        return;
      }

      var editTrigger = evt.target.closest('[data-edit-line]');
      var editId = editTrigger ? editTrigger.getAttribute('data-edit-line') : null;
      if (editId) {
        openCartLineEditor(editId);
        return;
      }

      var removeTrigger = evt.target.closest('[data-remove-line]');
      var removeId = removeTrigger ? removeTrigger.getAttribute('data-remove-line') : null;
      if (removeId) {
        state.cart = state.cart.filter(function (l) {
          return l.id !== removeId;
        });
        state.checkoutForm.lastWaUrl = '';
        state.checkoutForm.lastWaMessage = '';
        saveCartToStorage();
        renderCartModal();
        renderCartBar();
        renderFeaturedPromo();
        renderCombosSpotlight();
        renderCatalog();
        return;
      }

      var decTrigger = evt.target.closest('[data-cart-dec]');
      var decId = decTrigger ? decTrigger.getAttribute('data-cart-dec') : null;
      if (decId) {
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
          state.checkoutForm.lastWaUrl = '';
          state.checkoutForm.lastWaMessage = '';
          saveCartToStorage();
          renderCartModal();
          renderCartBar();
          renderFeaturedPromo();
          renderCombosSpotlight();
          renderCatalog();
        }
        return;
      }

      var incTrigger = evt.target.closest('[data-cart-inc]');
      var incId = incTrigger ? incTrigger.getAttribute('data-cart-inc') : null;
      if (incId) {
        var incLine = state.cart.find(function (l) {
          return l.id === incId;
        });
        if (incLine) {
          incLine.quantity = Math.min(99, incLine.quantity + 1);
          state.checkoutForm.lastWaUrl = '';
          state.checkoutForm.lastWaMessage = '';
          saveCartToStorage();
          renderCartModal();
          renderCartBar();
          renderFeaturedPromo();
          renderCombosSpotlight();
          renderCatalog();
        }
        return;
      }

      var orderTypeBtn = evt.target.closest('[data-order-type]');
      if (orderTypeBtn) {
        state.checkoutForm.orderType = orderTypeBtn.getAttribute('data-order-type');
        state.checkoutForm.error = '';
        state.checkoutForm.errorField = null;
        state.checkoutForm.lastWaUrl = '';
        state.checkoutForm.lastWaMessage = '';
        renderCartModal();
        return;
      }

      var paymentBtn = evt.target.closest('[data-payment-method]');
      if (paymentBtn) {
        state.checkoutForm.paymentMethod = paymentBtn.getAttribute('data-payment-method') || 'efectivo';
        state.checkoutForm.lastWaUrl = '';
        state.checkoutForm.lastWaMessage = '';
        saveCustomerProfile();
        renderCartModal();
        return;
      }

      var cashChip = evt.target.closest('[data-cash-change]');
      if (cashChip) {
        var val = cashChip.getAttribute('data-cash-change') || '';
        state.checkoutForm.cashChangeFor = state.checkoutForm.cashChangeFor === val ? '' : val;
        renderCartModal();
        return;
      }

      if (evt.target.closest('#copy-bank-account-btn')) {
        var acc =
          state.snapshot &&
          state.snapshot.store &&
          state.snapshot.store.bankTransfer &&
          state.snapshot.store.bankTransfer.accountNumber;
        if (acc && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(acc)
            .then(function () {
              showToast('Cuenta copiada: ' + acc);
            })
            .catch(function () {
              showToast('No se pudo copiar automáticamente');
            });
        }
        return;
      }

      var schedModeBtn = evt.target.closest('[data-schedule-mode]');
      if (schedModeBtn && !schedModeBtn.disabled) {
        var nextSchedMode = schedModeBtn.getAttribute('data-schedule-mode') || 'asap';
        state.checkoutForm.scheduleMode = nextSchedMode;
        if (nextSchedMode === 'scheduled' && !state.checkoutForm.scheduledSlot) {
          var evalS = evaluateStoreSchedule(state.snapshot.store);
          if (evalS.slotsToday.length > 0) {
            state.checkoutForm.scheduledSlot = evalS.slotsToday[0].value;
          }
        }
        state.checkoutForm.error = '';
        state.checkoutForm.errorField = null;
        renderCartModal();
        return;
      }

      var slotChip = evt.target.closest('[data-scheduled-slot]');
      if (slotChip) {
        state.checkoutForm.scheduledSlot = slotChip.getAttribute('data-scheduled-slot') || '';
        state.checkoutForm.error = '';
        state.checkoutForm.errorField = null;
        renderCartModal();
        return;
      }

      if (evt.target.closest('#clear-gps-btn')) {
        state.checkoutForm.gpsUrl = '';
        renderCartModal();
        return;
      }

      if (evt.target.closest('#open-map-picker-btn')) {
        openMapPickerModal(true);
        return;
      }

      if (evt.target.closest('#apply-coupon-btn')) {
        var code = String(state.checkoutForm.couponInput || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '');
        var storeCoupons = (state.snapshot && state.snapshot.store && state.snapshot.store.coupons) || [];
        var found = storeCoupons.find(function (c) {
          return c.active !== false && String(c.code || '').toUpperCase() === code;
        });
        if (!found) {
          state.checkoutForm.couponError = 'Cupón no válido o inactivo.';
          renderCartModal();
          return;
        }
        state.checkoutForm.appliedCoupon = found;
        state.checkoutForm.couponInput = '';
        state.checkoutForm.couponError = '';
        renderCartModal();
        showToast('Cupón ' + found.code + ' aplicado');
        return;
      }

      if (evt.target.closest('#remove-coupon-btn')) {
        state.checkoutForm.appliedCoupon = null;
        state.checkoutForm.couponError = '';
        renderCartModal();
        return;
      }

      var upsellCard = evt.target.closest('[data-upsell-product-id]');
      if (upsellCard) {
        var upId = upsellCard.getAttribute('data-upsell-product-id');
        if (upId) {
          openProductModal(upId);
        }
        return;
      }

      if (evt.target.closest('.qty-stepper')) {
        return;
      }

      var cartItemCard = evt.target.closest('.cart-item[data-line-id]');
      if (cartItemCard) {
        var cardLineId = cartItemCard.getAttribute('data-line-id');
        if (cardLineId) {
          openCartLineEditor(cardLineId);
        }
      }
    });

    els.cartModalBody.addEventListener('keydown', function (evt) {
      if (evt.key !== 'Enter' && evt.key !== ' ') return;
      if (evt.target.closest('button, a, input, textarea')) return;
      var cartItemCard = evt.target.closest('.cart-item[data-line-id]');
      if (!cartItemCard) return;
      evt.preventDefault();
      var cardLineId = cartItemCard.getAttribute('data-line-id');
      if (cardLineId) {
        openCartLineEditor(cardLineId);
      }
    });

    els.cartModalBody.addEventListener('change', function (evt) {
      if (evt.target.id === 'checkout-zone') {
        state.checkoutForm.deliveryZoneId = evt.target.value || '';
        state.checkoutForm.error = '';
        state.checkoutForm.errorField = null;
        saveCustomerProfile();
        renderCartModal();
      }
    });

    els.cartModalBody.addEventListener('input', function (evt) {
      var fieldKey = null;
      if (evt.target.id === 'checkout-name') {
        state.checkoutForm.customerName = evt.target.value;
        fieldKey = 'name';
      } else if (evt.target.id === 'checkout-phone') {
        state.checkoutForm.customerPhone = evt.target.value;
      } else if (evt.target.id === 'checkout-address') {
        state.checkoutForm.address = evt.target.value;
        fieldKey = 'address';
      } else if (evt.target.id === 'checkout-references') {
        state.checkoutForm.references = evt.target.value;
      } else if (evt.target.id === 'checkout-table') {
        state.checkoutForm.tableNumber = evt.target.value;
        fieldKey = 'table';
      } else if (evt.target.id === 'checkout-coupon') {
        state.checkoutForm.couponInput = evt.target.value.toUpperCase();
        state.checkoutForm.couponError = '';
      } else if (evt.target.id === 'checkout-notes') {
        state.checkoutForm.notes = evt.target.value;
      }

      if (fieldKey && state.checkoutForm.errorField === fieldKey && evt.target.value.trim()) {
        state.checkoutForm.error = '';
        state.checkoutForm.errorField = null;
        evt.target.removeAttribute('aria-invalid');
        var fieldWrap = evt.target.closest('[data-checkout-field]');
        if (fieldWrap) {
          fieldWrap.classList.remove('field-invalid');
          var badge = fieldWrap.querySelector('.badge-missing');
          if (badge) {
            badge.className = 'badge-required';
            badge.textContent = 'Obligatorio';
          }
          var hint = fieldWrap.querySelector('.field-error-hint');
          if (hint) hint.remove();
        }
      }

      state.checkoutForm.lastWaUrl = '';
      state.checkoutForm.lastWaMessage = '';
    });

    els.cartModalFooter.addEventListener('click', function (evt) {
      if (evt.target.closest('#send-whatsapp-btn')) {
        handleSendWhatsapp();
      }
    });
  }

  // =========================================================================
  // Bootstrap
  // =========================================================================

  var resolved = resolveUrlParams();
  state.mode = resolved.mode;
  state.slug = resolved.slug;
  bindEvents();
  loadMenu();
})();
