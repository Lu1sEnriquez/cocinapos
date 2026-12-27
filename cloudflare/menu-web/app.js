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
          '3 tacos de asada o adobada recién salidos de la parrilla + agua fresca mediana.',
        productType: 'COMBO',
        imageUrl: 'asset://combo-3-tacos',
        tileColor: '#16A34A',
        variants: [{ id: 'v-c3t', name: 'Estándar', priceCents: 12000, isDefault: true }],
        modifierGroupIds: ['mg-tortilla', 'mg-carne', 'mg-sabor-agua'],
        isAvailable: true,
      },
      {
        id: 'prod-combo-burro',
        categoryId: 'cat-combos',
        name: 'Combo Burro + Bebida',
        description:
          'Burro tradicional de harina con carne al carbón acompañado de bebida fría.',
        productType: 'COMBO',
        imageUrl: 'asset://burro-tradicional',
        tileColor: '#15803D',
        variants: [{ id: 'v-cb', name: 'Estándar', priceCents: 10500, isDefault: true }],
        modifierGroupIds: ['mg-carne', 'mg-sabor-agua'],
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
      address: '',
      tableNumber: '',
      notes: '',
      error: '',
      lastWaUrl: '',
      lastWaMessage: '',
    },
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
    featuredPromoSection: document.getElementById('featured-promo-section'),
    combosSpotlight: document.getElementById('combos-spotlight'),
    menuCatalog: document.getElementById('menu-catalog'),
    publishedAt: document.getElementById('published-at'),
    cartBar: document.getElementById('cart-bar'),
    cartBarBtn: document.getElementById('cart-bar-btn'),
    cartBarCount: document.getElementById('cart-bar-count'),
    cartBarTotal: document.getElementById('cart-bar-total'),
    productModal: document.getElementById('product-modal'),
    productModalBody: document.getElementById('product-modal-body'),
    productModalFooter: document.getElementById('product-modal-footer'),
    cartModal: document.getElementById('cart-modal'),
    cartModalBody: document.getElementById('cart-modal-body'),
    cartModalFooter: document.getElementById('cart-modal-footer'),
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
      if (
        subdomain &&
        subdomain !== 'www' &&
        subdomain !== 'api' &&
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
  // Cart Persistence & Feature Flags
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

  function applyThemeFromStore(store) {
    var preset = store && store.themePreset ? store.themePreset : 'BISTRO_LIGHT';
    document.documentElement.setAttribute('data-preset', preset);

    var customPrimary =
      store &&
      typeof store.customPrimaryColor === 'string' &&
      /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(store.customPrimaryColor.trim())
        ? store.customPrimaryColor.trim()
        : '';

    if (customPrimary) {
      document.documentElement.style.setProperty('--primary', customPrimary);
      document.documentElement.style.setProperty('--primary-hover', customPrimary);
      document.documentElement.style.setProperty(
        '--primary-soft',
        'color-mix(in srgb, ' + customPrimary + ' 13%, transparent)',
      );
    } else {
      document.documentElement.style.removeProperty('--primary');
      document.documentElement.style.removeProperty('--primary-hover');
      document.documentElement.style.removeProperty('--primary-soft');
    }

    var saved = null;
    try {
      saved = localStorage.getItem('cocina_menu_theme');
    } catch (_err) {
      saved = null;
    }
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      document.documentElement.setAttribute(
        'data-theme',
        preset === 'NOCTURNE_DARK' ? 'dark' : 'light',
      );
    }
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

    renderHero();
    renderCategoryBar();
    renderFeaturedPromo();
    renderCombosSpotlight();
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

    var metaItems = [];
    if (store.businessHours) {
      metaItems.push(
        '<span class="store-meta-item"><span class="status-dot" aria-hidden="true"></span>' +
          escapeHtml(store.businessHours) +
          '</span>',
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

  function renderModifierPreviewChips(product) {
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

    var rightThumbHtml = '';
    if (safeImage) {
      rightThumbHtml =
        '<div class="product-row-thumb">' +
        '<img src="' +
        escapeHtml(safeImage) +
        '" alt="' +
        escapeHtml(product.name) +
        '" loading="lazy" />' +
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

    if (cartLineToEdit) {
      editingCartLineId = cartLineToEdit.id;
      initialVariantId = cartLineToEdit.variantId || defaultVariant.id;
      initialQty = Math.max(1, Number(cartLineToEdit.quantity) || 1);
      initialNote = cartLineToEdit.note || '';
      initialSelections = {};
      (cartLineToEdit.modifiers || []).forEach(function (mod) {
        if (!mod || !mod.groupId || !mod.optionId) return;
        if (!Array.isArray(initialSelections[mod.groupId])) {
          initialSelections[mod.groupId] = [];
        }
        if (initialSelections[mod.groupId].indexOf(mod.optionId) === -1) {
          initialSelections[mod.groupId].push(mod.optionId);
        }
      });
    }

    state.activeProduct = product;
    state.modalDraft = {
      variantId: initialVariantId,
      selections: initialSelections,
      quantity: initialQty,
      note: initialNote,
      error: '',
      errorGroupId: null,
      editingCartLineId: editingCartLineId,
    };

    els.cartModal.classList.add('hidden');
    renderProductModal();
    els.productModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    els.productModalBody.scrollTop = 0;
  }

  function openCartLineEditor(lineId) {
    var line = state.cart.find(function (l) {
      return l.id === lineId;
    });
    if (!line) return;
    openProductModal(line.productId, line);
  }

  function closeModals() {
    els.productModal.classList.add('hidden');
    els.cartModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    state.activeProduct = null;
    state.modalDraft = null;
  }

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

  function scrollAndHighlightInvalidGroup(groupId) {
    if (!groupId) return;
    requestAnimationFrame(function () {
      var selector = '[data-option-group-id="' + groupId.replace(/"/g, '\\"') + '"]';
      var el = els.productModalBody.querySelector(selector);
      if (!el) return;
      el.classList.remove('option-group-invalid');
      void el.offsetWidth;
      el.classList.add('option-group-invalid');
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function renderProductModal() {
    var product = state.activeProduct;
    var draft = state.modalDraft;
    if (!product || !draft) return;

    var cartEnabled = isCartEnabled();
    var safeImg = sanitizeImageUrl(product.imageUrl);
    var leftParts = [];

    if (safeImg) {
      leftParts.push(
        '<div class="modal-product-hero-wrap">' +
          '<img src="' +
          escapeHtml(safeImg) +
          '" alt="' +
          escapeHtml(product.name) +
          '" />' +
          '<div class="modal-product-hero-scrim"></div>' +
          '</div>',
      );
    }

    var priceSummary = getProductPriceSummary(product);
    leftParts.push(
      '<div class="modal-product-summary' +
        (safeImg ? '' : ' no-image') +
        '">' +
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

    var activeTree = getActiveModifierTree(product, draft.selections);
    activeTree.forEach(function (entry) {
      var group = entry.group;
      var firstOptIcon =
        group.options && group.options[0] && group.options[0].iconName
          ? group.options[0].iconName
          : null;
      var groupVisual = getModifierVisual(group.name, firstOptIcon, false, 16);
      var isSingle = Number(group.maxSelect) === 1;
      var isReq = group.isRequired || (Number(group.minSelect) || 0) > 0;
      var isInvalidGroup = draft.errorGroupId === group.id;
      var nestedClass = entry.depth > 0 ? ' option-group-nested' : '';
      var invalidClass = isInvalidGroup ? ' option-group-invalid' : '';

      contentParts.push(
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
          (isInvalidGroup && draft.error
            ? '<div class="option-group-error-hint">' +
              ICONS.alert(14) +
              '<span>' +
              escapeHtml(draft.error) +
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
                '" name="mod-' +
                escapeHtml(group.id) +
                '" data-group-id="' +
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

  function handleAddDraftToCart() {
    if (!state.activeProduct || !state.modalDraft) return;

    var validation = validateDraftSelections();
    if (validation) {
      state.modalDraft.error = validation.message;
      state.modalDraft.errorGroupId = validation.groupId;
      renderProductModal();
      scrollAndHighlightInvalidGroup(validation.groupId);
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
        state.cart[targetIdx] = {
          id: editingLineId,
          signature: signature,
          productId: product.id,
          productName: product.name,
          imageUrl: product.imageUrl || '',
          variantId: variant.id,
          variantName: variants.length > 1 ? variant.name : '',
          modifiers: selectedModifiers,
          note: note,
          unitPriceCents: unitPriceCents,
          quantity: draft.quantity,
        };
      }
    } else {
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
          imageUrl: product.imageUrl || '',
          variantId: variant.id,
          variantName: variants.length > 1 ? variant.name : '',
          modifiers: selectedModifiers,
          note: note,
          unitPriceCents: unitPriceCents,
          quantity: draft.quantity,
        });
      }
    }

    state.checkoutForm.lastWaUrl = '';
    state.checkoutForm.lastWaMessage = '';
    saveCartToStorage();
    closeModals();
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
      return;
    }
    var totals = getCartTotals();
    els.cartBarCount.textContent = String(totals.count);
    els.cartBarTotal.textContent = formatCents(totals.totalCents);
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
    renderCartModal();
    els.cartModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    els.cartModalBody.scrollTop = 0;
  }

  function renderCartModal() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;

    if (state.cart.length === 0) {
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
          '<div class="cart-item" data-line-id="' +
          escapeHtml(line.id) +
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
          (modText ? '<div class="cart-item-meta">+ ' + escapeHtml(modText) + '</div>' : '') +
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

    var extraFieldsHtml = '';
    if (form.orderType === 'delivery') {
      extraFieldsHtml +=
        '<div class="field">' +
        '<label for="checkout-address">Dirección de entrega *</label>' +
        '<input id="checkout-address" type="text" maxlength="180" placeholder="Calle, número, colonia y referencias" value="' +
        escapeHtml(form.address) +
        '" />' +
        '</div>';
    } else if (form.orderType === 'table') {
      extraFieldsHtml +=
        '<div class="field">' +
        '<label for="checkout-table">Número de mesa *</label>' +
        '<input id="checkout-table" type="text" maxlength="24" placeholder="Ej. Mesa 4" value="' +
        escapeHtml(form.tableNumber) +
        '" />' +
        '</div>';
    }

    var waPhoneDigits = String(store.whatsappPhone || '').replace(/\D/g, '');
    var waReadyHtml = form.lastWaUrl
      ? '<div class="wa-ready-box" role="status">' +
        '<div class="wa-ready-title">Pedido listo para enviar por WhatsApp</div>' +
        '<div class="wa-ready-sub">Destino: +' +
        escapeHtml(waPhoneDigits) +
        ' · Si no se abrió automáticamente, usa el botón o copia el texto.</div>' +
        '<div class="wa-ready-actions">' +
        '<a class="btn btn-whatsapp-hero" href="' +
        escapeHtml(form.lastWaUrl) +
        '" target="_blank" rel="noopener noreferrer">' +
        ICONS.whatsapp(16) +
        '<span>Abrir WhatsApp</span></a>' +
        '<button type="button" class="btn btn-secondary" id="copy-wa-message-btn">Copiar mensaje</button>' +
        '</div>' +
        '</div>'
      : '';

    els.cartModalBody.innerHTML =
      '<div class="cart-items">' +
      itemsHtml +
      '</div>' +
      '<div class="field"><label>Tipo de pedido</label>' +
      segmentsHtml +
      '</div>' +
      '<div class="cart-form-grid">' +
      '<div class="field">' +
      '<label for="checkout-name">Tu nombre *</label>' +
      '<input id="checkout-name" type="text" maxlength="80" placeholder="¿A nombre de quién?" value="' +
      escapeHtml(form.customerName) +
      '" />' +
      '</div>' +
      extraFieldsHtml +
      '</div>' +
      '<div class="field">' +
      '<label for="checkout-notes">Notas para el restaurante (opcional)</label>' +
      '<textarea id="checkout-notes" maxlength="240" placeholder="Ej. Pago con billete de $500, cubiertos, salsa roja...">' +
      escapeHtml(form.notes) +
      '</textarea>' +
      '</div>' +
      (form.error ? '<div class="form-error">' + escapeHtml(form.error) + '</div>' : '') +
      waReadyHtml;

    var totals = getCartTotals();
    els.cartModalFooter.innerHTML =
      '<div class="summary-row"><span>Total estimado</span><span>' +
      escapeHtml(formatCents(totals.totalCents)) +
      '</span></div>' +
      '<button type="button" class="btn btn-whatsapp" id="send-whatsapp-btn">' +
      ICONS.whatsapp(18) +
      '<span>Enviar pedido por WhatsApp</span></button>';
  }

  function handleSendWhatsapp() {
    var store = state.snapshot.store;
    var form = state.checkoutForm;

    if (!form.customerName.trim()) {
      form.error = 'Por favor escribe tu nombre para identificar el pedido.';
      renderCartModal();
      return;
    }
    if (form.orderType === 'delivery' && !form.address.trim()) {
      form.error = 'Por favor escribe la dirección de entrega.';
      renderCartModal();
      return;
    }
    if (form.orderType === 'table' && !form.tableNumber.trim()) {
      form.error = 'Por favor indica el número de mesa.';
      renderCartModal();
      return;
    }

    var waPhone = String(store.whatsappPhone || '').replace(/\D/g, '');
    if (!waPhone) {
      form.error = 'Este restaurante aún no configuró su número de WhatsApp.';
      renderCartModal();
      return;
    }

    var orderLabel =
      form.orderType === 'delivery'
        ? 'Domicilio'
        : form.orderType === 'table'
          ? 'En mesa (' + form.tableNumber.trim() + ')'
          : 'Para llevar';

    var lines = [];
    lines.push('Hola *' + store.name + '*, quiero hacer este pedido:');
    lines.push('');
    lines.push('Tipo: ' + orderLabel);
    lines.push('Nombre: ' + form.customerName.trim());
    if (form.orderType === 'delivery') {
      lines.push('Dirección: ' + form.address.trim());
    }
    lines.push('');

    var totals = getCartTotals();
    state.cart.forEach(function (item) {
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
      if (item.modifiers && item.modifiers.length > 0) {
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

    if (form.notes.trim()) {
      lines.push('');
      lines.push('Notas generales: ' + form.notes.trim());
    }

    lines.push('');
    lines.push('*Total estimado: ' + formatCents(totals.totalCents) + '*');

    var waMessage = lines.join('\n');
    var waUrl = 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(waMessage);
    form.error = '';
    form.lastWaUrl = waUrl;
    form.lastWaMessage = waMessage;
    renderCartModal();
    els.cartModalBody.scrollTop = els.cartModalBody.scrollHeight;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    showToast('Pedido listo — abriendo WhatsApp...');
  }

  // =========================================================================
  // Event Binding
  // =========================================================================

  function bindEvents() {
    els.themeToggle.addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme');
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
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

    els.menuCatalog.addEventListener('click', handleProductClick);
    if (els.featuredPromoSection) {
      els.featuredPromoSection.addEventListener('click', handleProductClick);
    }
    if (els.combosSpotlight) {
      els.combosSpotlight.addEventListener('click', handleProductClick);
    }

    els.cartBarBtn.addEventListener('click', openCartModal);

    document.addEventListener('click', function (evt) {
      var closeTrigger = evt.target.closest('[data-close-modal]');
      if (closeTrigger) {
        closeModals();
        return;
      }
      if (evt.target === els.productModal || evt.target === els.cartModal) {
        closeModals();
      }
    });

    document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape') {
        closeModals();
      }
    });

    els.productModalBody.addEventListener('change', function (evt) {
      var target = evt.target;
      if (!state.modalDraft) return;
      state.modalDraft.error = '';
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

      var isSingle = Number(group.maxSelect) === 1;
      if (isSingle) {
        state.modalDraft.selections[groupId] = target.checked ? [optionId] : [];
      } else {
        var current = Array.isArray(state.modalDraft.selections[groupId])
          ? state.modalDraft.selections[groupId].slice()
          : [];
        var idx = current.indexOf(optionId);
        if (target.checked && idx === -1) {
          var max = Number(group.maxSelect) || 0;
          if (max > 0 && current.length >= max) {
            state.modalDraft.error =
              'Puedes elegir máximo ' + max + ' opciones en "' + group.name + '".';
            state.modalDraft.errorGroupId = groupId;
            renderProductModal();
            scrollAndHighlightInvalidGroup(groupId);
            return;
          }
          current.push(optionId);
        } else if (!target.checked && idx !== -1) {
          current.splice(idx, 1);
        }
        state.modalDraft.selections[groupId] = current;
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
        state.checkoutForm.lastWaUrl = '';
        state.checkoutForm.lastWaMessage = '';
        renderCartModal();
      }
    });

    els.cartModalBody.addEventListener('input', function (evt) {
      if (evt.target.id === 'checkout-name') {
        state.checkoutForm.customerName = evt.target.value;
      } else if (evt.target.id === 'checkout-address') {
        state.checkoutForm.address = evt.target.value;
      } else if (evt.target.id === 'checkout-table') {
        state.checkoutForm.tableNumber = evt.target.value;
      } else if (evt.target.id === 'checkout-notes') {
        state.checkoutForm.notes = evt.target.value;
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
