import { describe, expect, it } from 'vitest';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '@/data/seed/taqueriaSeed';
import { buildDefaultStoreProfile } from '@/data/sqlite/legacyMigration';
import {
  buildDefaultOnlineMenuConfig,
  buildOnlineMenuSnapshot,
  buildPublicMenuUrl,
  buildWhatsappOrderMessage,
  buildWhatsappOrderUrl,
  collectOnlineMenuInlineMedia,
  formatScheduleSummary,
  isLegacyPlaceholderMenuUrl,
  joinWhatsappPhone,
  MAX_CLOUD_MEDIA_BYTES,
  MAX_ONLINE_MENU_BYTES,
  MAX_ONLINE_MENU_PRODUCTS,
  mergeOnlineMenuConfig,
  mergeOnlineMenuQrStyle,
  mergeOnlineMenuSchedule,
  ONLINE_MENU_PROTOCOL,
  QR_ERROR_CORRECTION_LEVELS,
  resolveDefaultOnlineMenuApiUrl,
  resolveDefaultOnlineMenuBaseUrl,
  resolveReceiptOnlineMenuQrUrl,
  resolveReceiptQrPayload,
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  splitWhatsappPhone,
  validateMenuSlug,
} from './onlineMenu';

describe('onlineMenu domain helpers', () => {
  describe('sanitizeMenuSlug', () => {
    it('strips accents, lowercases, replaces spaces/symbols, collapses dashes, and caps at 48 chars', () => {
      expect(sanitizeMenuSlug('  Taquería El Buen Sabor!!  ')).toBe(
        'taqueria-el-buen-sabor'
      );
      expect(sanitizeMenuSlug('Café & Niño — Sucursal #2')).toBe(
        'cafe-nino-sucursal-2'
      );
      expect(sanitizeMenuSlug('---mi___local---')).toBe('mi-local');

      const longInput =
        'Restaurante Gastronómico Tradicional de Sonora y Sinaloa Centro Histórico';
      const sanitized = sanitizeMenuSlug(longInput);
      expect(sanitized.length).toBeLessThanOrEqual(48);
      expect(sanitized.endsWith('-')).toBe(false);
    });
  });

  describe('sanitizeWhatsappPhone', () => {
    it('keeps digits only and caps at 15 digits', () => {
      expect(sanitizeWhatsappPhone('+52 (642) 136-2078')).toBe('526421362078');
      expect(sanitizeWhatsappPhone('52-662-123-4567-999999')).toBe('526621234567999');
    });

    it('splits and joins country dial codes cleanly without duplicating prefixes', () => {
      const mx = splitWhatsappPhone('526421359965');
      expect(mx.country.iso).toBe('MX');
      expect(mx.localNumber).toBe('6421359965');

      const co = splitWhatsappPhone('573001234567');
      expect(co.country.iso).toBe('CO');
      expect(co.localNumber).toBe('3001234567');

      expect(joinWhatsappPhone('52', '642 135 9965')).toBe('526421359965');
      expect(joinWhatsappPhone('52', '526421359965')).toBe('526421359965');
      expect(joinWhatsappPhone('52', '')).toBe('');
      expect(isLegacyPlaceholderMenuUrl('https://cocinapos-menu.pages.dev')).toBe(true);
    });
  });

  describe('buildPublicMenuUrl', () => {
    it('builds general menu URL cleanly trimming trailing slashes', () => {
      expect(
        buildPublicMenuUrl('https://tumenu.app/', 'Taquería Centro')
      ).toBe('https://tumenu.app/taqueria-centro');
      expect(
        buildPublicMenuUrl('https://tumenu.app///', 'tacos-norte')
      ).toBe('https://tumenu.app/tacos-norte');
    });

    it('appends encoded ?mesa= query parameter when tableName is provided', () => {
      expect(
        buildPublicMenuUrl('https://tumenu.app/', 'tacos-norte', 'Mesa 4')
      ).toBe('https://tumenu.app/tacos-norte?mesa=Mesa%204');
      expect(
        buildPublicMenuUrl('https://tumenu.app', 'tacos-norte', '  Barra #1  ')
      ).toBe('https://tumenu.app/tacos-norte?mesa=Barra%20%231');
      expect(
        buildPublicMenuUrl('https://tumenu.app', 'tacos-norte', '   ')
      ).toBe('https://tumenu.app/tacos-norte');
    });
  });

  describe('buildOnlineMenuSnapshot', () => {
    it('serializes a valid catalog snapshot, resolves store overrides, and excludes non-standalone products', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = {
        ...buildDefaultStoreProfile('Taquería El Buen Sabor', 'Sucursal Centro'),
        logoUrl: 'https://cdn.example.com/logo.png',
        address: 'Blvd. Kino #340',
        phone: '6621234567',
      };
      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        slug: 'El Buen Sabor',
        whatsappPhone: '+52 642 136 2078',
        businessHours: 'Lun a Dom · 12:00 PM - 11:00 PM',
        googleReviewsUrl: 'https://g.page/r/test/review',
        enableWhatsappCart: true,
        allowDeliveryOrders: false,
      };

      // Mark one product non-standalone and one variant unavailable via store override
      catalog.products[0] = {
        ...catalog.products[0],
        product: { ...catalog.products[0].product, sellStandalone: false },
      };
      const targetProduct = catalog.products[1];
      const targetVariants = catalog.variants.filter(
        (v) => v.productId === targetProduct.product.id
      );
      for (const v of targetVariants) {
        catalog.overrides = catalog.overrides.filter(
          (ov) =>
            !(
              ov.variantId === v.id &&
              ov.storeId === catalog.storeId &&
              ov.diningOptionId === null
            )
        );
        catalog.overrides.push({
          id: `ov-unavail-${v.id}`,
          variantId: v.id,
          storeId: catalog.storeId,
          diningOptionId: null,
          stationId: null,
          priceCents: 9900,
          isAvailable: false,
          remainingQty: 0,
        });
      }

      const result = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
        publishedAt: '2026-12-26T10:00:00.000Z',
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.snapshot.protocol).toBe(ONLINE_MENU_PROTOCOL);
      expect(result.snapshot.slug).toBe('el-buen-sabor');
      expect(result.snapshot.publishedAt).toBe('2026-12-26T10:00:00.000Z');
      expect(result.snapshot.store).toMatchObject({
        name: 'Taquería El Buen Sabor',
        branchName: 'Sucursal Centro',
        logoUrl: 'https://cdn.example.com/logo.png',
        whatsappPhone: '526421362078',
        businessHours: 'Lun a Dom · 12:00 PM - 11:00 PM',
        googleReviewsUrl: 'https://g.page/r/test/review',
        enableWhatsappCart: true,
        allowDeliveryOrders: false,
      });

      // Non-standalone product excluded
      expect(
        result.snapshot.products.some((p) => p.id === catalog.products[0].product.id)
      ).toBe(false);
      expect(result.productsCount).toBe(catalog.products.length - 1);

      // Variant override price & availability respected
      const serializedTarget = result.snapshot.products.find(
        (p) => p.id === targetProduct.product.id
      );
      expect(serializedTarget?.isAvailable).toBe(false);
      expect(serializedTarget?.variants[0]?.priceCents).toBe(9900);

      // Delivery dining option filtered out when allowDeliveryOrders is false
      expect(
        result.snapshot.diningOptions.some((d) => d.code === 'DELIVERY')
      ).toBe(false);
    });

    it('skips file:// URIs and oversized data URIs while tracking skippedLocalImages', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = {
        ...buildDefaultStoreProfile('Taquería Test', 'Centro'),
        logoUrl: 'file:///var/mobile/logo.png',
      };
      const config = buildDefaultOnlineMenuConfig('Taquería Test');

      const hugeDataUri = `data:image/png;base64,${'A'.repeat(50_000)}`;
      catalog.products[0] = {
        ...catalog.products[0],
        imageUrl: 'file:///storage/emulated/0/taco.jpg',
      };
      catalog.products[1] = {
        ...catalog.products[1],
        imageUrl: hugeDataUri,
      };
      catalog.products[2] = {
        ...catalog.products[2],
        imageUrl: 'https://cdn.example.com/quesadilla.jpg',
      };

      const result = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.skippedLocalImages).toBe(3);
      expect(result.skippedLocalImageNames).toEqual([
        'Logo de la tienda',
        catalog.products[0].product.name,
        catalog.products[1].product.name,
      ]);
      expect(result.snapshot.store.logoUrl).toBeNull();
      expect(result.snapshot.products[0]?.imageUrl).toBeNull();
      expect(result.snapshot.products[1]?.imageUrl).toBeNull();
      expect(result.snapshot.products[2]?.imageUrl).toBe(
        'https://cdn.example.com/quesadilla.jpg'
      );
    });

    it('rejects catalogs with more than MAX_ONLINE_MENU_PRODUCTS standalone products', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Mega Menú', 'Centro');
      const config = buildDefaultOnlineMenuConfig('Mega Menú');

      const baseProduct = catalog.products[0];
      catalog.products = Array.from({ length: MAX_ONLINE_MENU_PRODUCTS + 1 }, (_, i) => ({
        ...baseProduct,
        product: {
          ...baseProduct.product,
          id: `prod-bulk-${i}`,
          name: `Producto ${i + 1}`,
          sellStandalone: true,
        },
        imageUrl: null,
      }));

      const result = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(result.ok).toBe(false);
      if (result.ok) return;

      expect(result.productsCount).toBe(MAX_ONLINE_MENU_PRODUCTS + 1);
      expect(result.error).toContain(String(MAX_ONLINE_MENU_PRODUCTS));
    });

    it('rejects serialized payloads exceeding MAX_ONLINE_MENU_BYTES (500 KB)', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Fotos Pesadas', 'Centro');
      const config = buildDefaultOnlineMenuConfig('Fotos Pesadas');

      // 20 products each with a 30 KB inline data URI -> ~600 KB total (> 500 KB)
      const validSizedDataUri = `data:image/jpeg;base64,${'B'.repeat(30_000)}`;
      const baseProduct = catalog.products[0];
      catalog.products = Array.from({ length: 20 }, (_, i) => ({
        ...baseProduct,
        product: {
          ...baseProduct.product,
          id: `prod-img-${i}`,
          categoryId: TAQUERIA_IDS.catTacos,
          name: `Platillo ${i + 1}`,
          sellStandalone: true,
        },
        imageUrl: validSizedDataUri,
      }));

      const result = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(result.ok).toBe(false);
      if (result.ok) return;

      expect(result.bytes).toBeGreaterThan(MAX_ONLINE_MENU_BYTES);
      expect(result.error).toContain('500 KB');
    });
  });

  describe('buildWhatsappOrderMessage & buildWhatsappOrderUrl', () => {
    it('formats a readable Spanish WhatsApp order message and encodes wa.me URL', () => {
      const message = buildWhatsappOrderMessage({
        storeName: 'Taquería El Buen Sabor',
        diningOptionName: 'Aquí',
        tableName: 'Mesa 4',
        customerName: 'Luis',
        items: [
          {
            quantity: 2,
            name: 'Taco',
            variantName: 'Asada',
            modifiers: ['Tortilla Maíz', 'Con guacamole'],
            unitPriceCents: 3500,
            notes: 'Bien dorada',
          },
          {
            quantity: 1,
            name: 'Agua Fresca',
            variantName: 'Estándar',
            unitPriceCents: 3000,
          },
        ],
        notes: 'Salsa aparte',
        totalCents: 10000,
      });

      expect(message).toContain('*Taquería El Buen Sabor*');
      expect(message).toContain('Tipo: Aquí');
      expect(message).toContain('Mesa: Mesa 4');
      expect(message).toContain('Nombre: Luis');
      expect(message).toContain('• 2x Taco (Asada) — $70.00');
      expect(message).toContain('+ Tortilla Maíz, Con guacamole');
      expect(message).toContain('Nota: Bien dorada');
      expect(message).toContain('• 1x Agua Fresca — $30.00');
      expect(message).toContain('Notas generales: Salsa aparte');
      expect(message).toContain('*Total estimado: $100.00*');

      const url = buildWhatsappOrderUrl('+52 (642) 136-2078', message);
      expect(url.startsWith('https://wa.me/526421362078?text=')).toBe(true);
      expect(decodeURIComponent(url.split('?text=')[1])).toBe(message);
    });
  });

  describe('mergeOnlineMenuQrStyle & resolveReceiptOnlineMenuQrUrl', () => {
    it('normalizes valid hex colors and falls back safely for invalid values', () => {
      const style = mergeOnlineMenuQrStyle({
        dotStyle: 'DOTS',
        eyeStyle: 'CIRCLE',
        fgColor: '#c2410c',
        bgColor: 'not-a-color',
        showLogo: false,
      });
      expect(style.dotStyle).toBe('DOTS');
      expect(style.eyeStyle).toBe('CIRCLE');
      expect(style.fgColor).toBe('#C2410C');
      expect(style.bgColor).toBe('#FFFFFF');
      expect(style.showLogo).toBe(false);
    });

    it('returns null when disabled and appends ?mesa= when enabled', () => {
      expect(
        resolveReceiptOnlineMenuQrUrl({
          store: { receiptShowOnlineMenuQr: false, organizationName: 'Tacos Luis' },
          onlineMenuConfig: {
            publicBaseUrl: 'http://192.168.100.2:4173',
            slug: 'tacos-luis',
            lastPublishedUrl: null,
          },
          tableName: 'Mesa 4',
        })
      ).toBeNull();

      expect(
        resolveReceiptOnlineMenuQrUrl({
          store: { receiptShowOnlineMenuQr: true, organizationName: 'Tacos Luis' },
          onlineMenuConfig: {
            publicBaseUrl: 'http://192.168.100.2:4173',
            slug: 'tacos-luis',
            lastPublishedUrl: null,
          },
          tableName: 'Mesa 4',
        })
      ).toBe('http://192.168.100.2:4173/tacos-luis?mesa=Mesa%204');
    });

    it('resolves all 4 receipt QR modes (ONLINE_MENU, WHATSAPP, BILLING_WHATSAPP, GOOGLE_REVIEWS)', () => {
      const baseMenu = {
        publicBaseUrl: 'https://cocinapos.pages.dev',
        slug: 'tacos-luis',
        lastPublishedUrl: null,
        whatsappPhone: '526421362078',
        googleReviewsUrl: 'https://g.page/r/tacosluis/review',
      };

      const billing = resolveReceiptQrPayload({
        store: {
          receiptShowOnlineMenuQr: true,
          receiptQrMode: 'BILLING_WHATSAPP',
          receiptBillingWhatsappPhone: '+52 662 999 0000',
          organizationName: 'Tacos Luis',
          phone: '6421362078',
        },
        onlineMenuConfig: baseMenu,
        orderDisplayNumber: 'A-042',
        orderTotalCents: 18500,
      });
      expect(billing?.mode).toBe('BILLING_WHATSAPP');
      expect(billing?.url).toContain('https://wa.me/526629990000?text=');
      expect(decodeURIComponent(billing!.url)).toContain('ticket #A-042');
      expect(decodeURIComponent(billing!.url)).toContain('$185.00');

      const wa = resolveReceiptQrPayload({
        store: {
          receiptShowOnlineMenuQr: true,
          receiptQrMode: 'WHATSAPP',
          organizationName: 'Tacos Luis',
          phone: '',
        },
        onlineMenuConfig: baseMenu,
      });
      expect(wa?.url).toContain('https://wa.me/526421362078?text=');

      const reviews = resolveReceiptQrPayload({
        store: {
          receiptShowOnlineMenuQr: true,
          receiptQrMode: 'GOOGLE_REVIEWS',
          organizationName: 'Tacos Luis',
          phone: '',
        },
        onlineMenuConfig: baseMenu,
      });
      expect(reviews?.url).toBe('https://g.page/r/tacosluis/review');
    });

    it('serializes themePreset, layoutMode, promoBannerText, asset:// images, and modifier metadata', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Taquería El Buen Sabor', 'Centro');
      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        themePreset: 'TAQUERIA_WARM' as const,
        layoutMode: 'LIST' as const,
        promoBannerText: '  2x1 en Tacos los martes  ',
        instagramUrl: '@taqueriaelbuensabor',
        tiktokUrl: 'taqueria_sonora',
        customPrimaryColor: '#c2410c',
        heroBannerUrl: 'asset://combo-3-tacos',
        featuredPromo: {
          enabled: true,
          productId: TAQUERIA_IDS.prodCombo3Tacos,
          badgeText: '  -20% HOY  ',
          originalPriceCents: 15000,
          imageUrl: 'asset://combo-3-tacos',
        },
      };

      const result = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.snapshot.store.themePreset).toBe('TAQUERIA_WARM');
      expect(result.snapshot.store.layoutMode).toBe('LIST');
      expect(result.snapshot.store.promoBannerText).toBe('2x1 en Tacos los martes');
      expect(result.snapshot.store.instagramUrl).toBe(
        'https://instagram.com/taqueriaelbuensabor'
      );
      expect(result.snapshot.store.tiktokUrl).toBe(
        'https://tiktok.com/@taqueria_sonora'
      );
      expect(result.snapshot.store.customPrimaryColor).toBe('#C2410C');
      expect(result.snapshot.store.heroBannerUrl).toBe('asset://combo-3-tacos');
      expect(result.snapshot.store.featuredPromo).toEqual({
        enabled: true,
        productId: TAQUERIA_IDS.prodCombo3Tacos,
        badgeText: '-20% HOY',
        originalPriceCents: 15000,
        imageUrl: 'asset://combo-3-tacos',
      });
      expect(result.snapshot.products[0]?.imageUrl).toBe('asset://taco-asada');
      const tortillaGroup = result.snapshot.modifierGroups.find(
        (g) => g.id === TAQUERIA_IDS.grpTortilla
      );
      expect(tortillaGroup?.options[0]?.isDefault).toBe(true);
    });

    it('migrates legacy tumenu.app placeholders to env/runtime defaults', () => {
      const merged = mergeOnlineMenuConfig(
        {
          publicBaseUrl: 'https://tumenu.app',
          publishEndpointUrl: 'https://api.tumenu.app',
        },
        'Taquería Test'
      );
      expect(merged.publicBaseUrl).toBe(resolveDefaultOnlineMenuBaseUrl());
      expect(merged.publishEndpointUrl).toBe(resolveDefaultOnlineMenuApiUrl());
      expect(merged.publicBaseUrl).not.toContain('tumenu.app');
      expect(merged.publishEndpointUrl).not.toContain('tumenu.app');

      const custom = mergeOnlineMenuConfig(
        {
          publicBaseUrl: 'https://menu.cocinapos.pages.dev/',
          publishEndpointUrl: 'https://api.cocinapos.workers.dev/',
        },
        'Taquería Test'
      );
      expect(custom.publicBaseUrl).toBe('https://menu.cocinapos.pages.dev');
      expect(custom.publishEndpointUrl).toBe('https://api.cocinapos.workers.dev');
    });

    it('normalizes QR errorCorrectionLevel and exposes all 4 density options', () => {
      expect(QR_ERROR_CORRECTION_LEVELS.map((o) => o.level)).toEqual([
        'L',
        'M',
        'Q',
        'H',
      ]);
      expect(mergeOnlineMenuQrStyle(undefined).errorCorrectionLevel).toBe('M');
      expect(
        mergeOnlineMenuQrStyle({ errorCorrectionLevel: 'L' }).errorCorrectionLevel
      ).toBe('L');
      expect(
        mergeOnlineMenuQrStyle({ errorCorrectionLevel: 'H' }).errorCorrectionLevel
      ).toBe('H');
      expect(
        mergeOnlineMenuQrStyle({
          errorCorrectionLevel: 'INVALID' as 'M',
        }).errorCorrectionLevel
      ).toBe('M');
    });
  });

  describe('collectOnlineMenuInlineMedia, mediaUrlOverrides, and estimateWithCloudMedia', () => {
    const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const samplePng = 'data:image/png;base64,iVBORw0KGgo=';
    const sampleWebp = 'data:image/webp;base64,UklGRiQAAABXRUJQ';

    it('collects uploadable inline media across store, categories, standalone products, and transitively triggered modifiers', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = {
        ...buildDefaultStoreProfile('Taquería Cloud', 'Centro'),
        logoUrl: samplePng,
      };
      const config = {
        ...buildDefaultOnlineMenuConfig('Taquería Cloud'),
        heroBannerUrl: sampleJpeg,
        featuredPromo: {
          enabled: true,
          productId: catalog.products[0].product.id,
          badgeText: '-20%',
          originalPriceCents: 12000,
          imageUrl: sampleWebp,
        },
      };

      catalog.categories[0] = {
        ...catalog.categories[0],
        imageUrl: samplePng,
      };
      catalog.products[0] = {
        ...catalog.products[0],
        imageUrl: sampleJpeg,
      };
      // Non-standalone product should NOT be collected
      catalog.products[1] = {
        ...catalog.products[1],
        product: { ...catalog.products[1].product, sellStandalone: false },
        imageUrl: sampleJpeg,
      };

      // Add a transitively triggered modifier group and attach an inline image to its option
      catalog.modifierGroups.push({
        id: 'grp-transitive-salsa',
        organizationId: catalog.organizationId,
        name: 'Nivel de picante',
        minSelect: 0,
        maxSelect: 1,
        isRequired: false,
        sortOrder: 99,
      });
      const firstMod = catalog.modifiers.find(
        (m) => m.groupId === TAQUERIA_IDS.grpTortilla
      );
      if (firstMod) {
        firstMod.triggersGroupId = 'grp-transitive-salsa';
      }
      catalog.modifiers.push({
        id: 'mod-habanero-extra',
        groupId: 'grp-transitive-salsa',
        name: 'Habanero Extra',
        priceDeltaCents: 500,
        costDeltaCents: 100,
        isAllergy: false,
        isDefault: false,
        triggersGroupId: null,
        sortOrder: 1,
        isAvailable: true,
        imageUrl: sampleWebp,
      });

      const entries = collectOnlineMenuInlineMedia({ catalog, storeProfile, config });
      const keys = entries.map((e) => e.overrideKey);

      expect(keys).toContain('logo');
      expect(keys).toContain('banner');
      expect(keys).toContain('promo');
      expect(keys).toContain(`category:${catalog.categories[0].id}`);
      expect(keys).toContain(`product:${catalog.products[0].product.id}`);
      expect(keys).not.toContain(`product:${catalog.products[1].product.id}`);
      expect(keys).toContain('modifier:mod-habanero-extra');

      const modEntry = entries.find((e) => e.overrideKey === 'modifier:mod-habanero-extra');
      expect(modEntry?.kind).toBe('modifier');
      expect(modEntry?.assetId).toBe('mod-habanero-extra');
    });

    it('applies mediaUrlOverrides to snapshot URLs across logo, banner, promo, category, product, and modifier', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = {
        ...buildDefaultStoreProfile('Taquería Overrides', 'Centro'),
        logoUrl: samplePng,
      };
      const config = {
        ...buildDefaultOnlineMenuConfig('Taquería Overrides'),
        heroBannerUrl: sampleJpeg,
        featuredPromo: {
          enabled: true,
          productId: catalog.products[0].product.id,
          badgeText: 'HOY',
          originalPriceCents: 10000,
          imageUrl: sampleWebp,
        },
      };

      const targetCategory = catalog.categories[0];
      const targetProduct = catalog.products[0];
      const targetMod = catalog.modifiers.find(
        (m) => m.groupId === TAQUERIA_IDS.grpTortilla
      )!;
      targetCategory.imageUrl = samplePng;
      targetProduct.imageUrl = sampleJpeg;
      targetMod.imageUrl = sampleWebp;

      const overrides: Record<string, string> = {
        logo: 'https://cdn.example.com/api/v1/media/tacos/logo.png?v=111111111111',
        banner: 'https://cdn.example.com/api/v1/media/tacos/banner.jpg?v=222222222222',
        promo: 'https://cdn.example.com/api/v1/media/tacos/promo.webp?v=333333333333',
        [`category:${targetCategory.id}`]: 'https://cdn.example.com/api/v1/media/tacos/category-1.png?v=444444444444',
        [`product:${targetProduct.product.id}`]: 'https://cdn.example.com/api/v1/media/tacos/product-1.jpg?v=555555555555',
        [`modifier:${targetMod.id}`]: 'https://cdn.example.com/api/v1/media/tacos/modifier-1.webp?v=666666666666',
      };

      const result = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
        mediaUrlOverrides: overrides,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.skippedLocalImages).toBe(0);
      expect(result.snapshot.store.logoUrl).toBe(overrides.logo);
      expect(result.snapshot.store.heroBannerUrl).toBe(overrides.banner);
      expect(result.snapshot.store.featuredPromo?.imageUrl).toBe(overrides.promo);
      expect(
        result.snapshot.categories.find((c) => c.id === targetCategory.id)?.imageUrl
      ).toBe(overrides[`category:${targetCategory.id}`]);
      expect(
        result.snapshot.products.find((p) => p.id === targetProduct.product.id)?.imageUrl
      ).toBe(overrides[`product:${targetProduct.product.id}`]);
      const modGroup = result.snapshot.modifierGroups.find(
        (g) => g.id === TAQUERIA_IDS.grpTortilla
      );
      expect(modGroup?.options.find((o) => o.id === targetMod.id)?.imageUrl).toBe(
        overrides[`modifier:${targetMod.id}`]
      );
    });

    it('estimates cloud media bytes cleanly when estimateWithCloudMedia=true without rejecting or marking as skipped', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Fotos Cloud Preview', 'Centro');
      const config = buildDefaultOnlineMenuConfig('Fotos Cloud Preview');

      // 25 products each with a 60 KB data URI (well under MAX_CLOUD_MEDIA_BYTES, but > 1.5 MB raw)
      const largeValidDataUri = `data:image/jpeg;base64,${'A'.repeat(80_000)}`;
      expect(Math.floor((80_000 * 3) / 4)).toBeLessThan(MAX_CLOUD_MEDIA_BYTES);

      const baseProduct = catalog.products[0];
      catalog.products = Array.from({ length: 25 }, (_, i) => ({
        ...baseProduct,
        product: {
          ...baseProduct.product,
          id: `prod-cloud-${i}`,
          categoryId: TAQUERIA_IDS.catTacos,
          name: `Platillo Cloud ${i + 1}`,
          sellStandalone: true,
        },
        imageUrl: largeValidDataUri,
      }));

      // Without estimateWithCloudMedia: skipped because > 45 KB inline threshold
      const withoutEstimate = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(withoutEstimate.ok).toBe(true);
      if (withoutEstimate.ok) {
        expect(withoutEstimate.skippedLocalImages).toBe(25);
      }

      // With estimateWithCloudMedia: ok, 0 skipped, bytes estimated well below 500 KB, and dataUri kept for local preview
      const withEstimate = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
        estimateWithCloudMedia: true,
      });
      expect(withEstimate.ok).toBe(true);
      if (!withEstimate.ok) return;

      expect(withEstimate.skippedLocalImages).toBe(0);
      expect(withEstimate.bytes).toBeLessThan(MAX_ONLINE_MENU_BYTES);
      expect(withEstimate.snapshot.products[0]?.imageUrl).toBe(largeValidDataUri);
    });

    it('inherits storeProfile.phone in web menu snapshot and billing receipt QR when overrides are blank', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = {
        ...buildDefaultStoreProfile('Taquería Herencia', 'Centro'),
        phone: '+52 662-555-0199',
        receiptShowOnlineMenuQr: true,
        receiptQrMode: 'BILLING_WHATSAPP' as const,
        receiptBillingWhatsappPhone: '',
      };
      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        whatsappPhone: '',
      };

      const snapshotRes = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
      });
      expect(snapshotRes.ok).toBe(true);
      if (snapshotRes.ok) {
        expect(snapshotRes.snapshot.store.whatsappPhone).toBe('526625550199');
      }

      const billingQr = resolveReceiptQrPayload({
        store: storeProfile,
        onlineMenuConfig: config,
        orderDisplayNumber: 'A012',
        orderTotalCents: 18500,
      });
      expect(billingQr?.mode).toBe('BILLING_WHATSAPP');
      expect(billingQr?.url).toContain('https://wa.me/526625550199?text=');
    });

    it('includes modifier groups from combo slot products in published snapshots', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Taquería Combos', 'Centro');
      const config = buildDefaultOnlineMenuConfig(storeProfile.organizationName);

      // Hide child products from standalone catalog to confirm combo still pulls their modifier groups
      catalog.products = catalog.products.map((meta) =>
        meta.product.id === TAQUERIA_IDS.prodTaco ||
        meta.product.id === TAQUERIA_IDS.prodAgua
          ? {
              ...meta,
              product: { ...meta.product, sellStandalone: false },
            }
          : meta
      );

      const res = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      const combo = res.snapshot.products.find(
        (p) => p.id === TAQUERIA_IDS.prodCombo3Tacos
      );
      expect(combo).toBeDefined();
      expect(combo?.modifierGroupIds).toEqual([
        TAQUERIA_IDS.grpTortilla,
        TAQUERIA_IDS.grpCarne,
        TAQUERIA_IDS.grpSaborAgua,
        TAQUERIA_IDS.grpHielo,
      ]);
      expect(combo?.comboSlots).toHaveLength(2);
      expect(combo?.comboSlots?.[0]).toMatchObject({
        id: TAQUERIA_IDS.slotTacos,
        name: 'Tacos',
        requiredQty: 3,
        allowGroupIdentical: true,
      });
      expect(combo?.comboSlots?.[0]?.options[0]?.modifierGroupIds).toEqual([
        TAQUERIA_IDS.grpTortilla,
        TAQUERIA_IDS.grpCarne,
      ]);
      expect(combo?.comboSlots?.[1]).toMatchObject({
        id: TAQUERIA_IDS.slotAgua,
        name: 'Bebida',
        requiredQty: 1,
      });
      expect(combo?.comboSlots?.[1]?.options.map((o) => o.priceDeltaCents)).toEqual([
        0,
        1500,
        0,
        500,
      ]);
      expect(combo?.comboSlots?.[1]?.options[0]?.modifierGroupIds).toEqual([
        TAQUERIA_IDS.grpSaborAgua,
        TAQUERIA_IDS.grpHielo,
      ]);
      expect(combo?.comboSlots?.[1]?.options[2]?.modifierGroupIds).toEqual([]);

      const publishedGroupIds = res.snapshot.modifierGroups.map((g) => g.id);
      expect(publishedGroupIds).toContain(TAQUERIA_IDS.grpTortilla);
      expect(publishedGroupIds).toContain(TAQUERIA_IDS.grpCarne);
      expect(publishedGroupIds).toContain(TAQUERIA_IDS.grpCarnesMixtas);
      expect(publishedGroupIds).toContain(TAQUERIA_IDS.grpSaborAgua);
      expect(publishedGroupIds).toContain(TAQUERIA_IDS.grpEndulzante);
      expect(publishedGroupIds).toContain(TAQUERIA_IDS.grpHielo);
    });

    it('serializes strict schedule, delivery zones, and bank transfer info into online menu snapshot', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Taquería Completa', 'Centro');
      const schedule = mergeOnlineMenuSchedule({
        enabled: true,
        timezone: 'America/Hermosillo',
        isOpen: true,
        estimatedWaitMinutes: '25–35 min',
        allowScheduledOrders: true,
        days: {
          mon: { open: false, from: '12:00', to: '23:00' },
          tue: { open: true, from: '18:00', to: '01:00' },
          wed: { open: true, from: '18:00', to: '01:00' },
          thu: { open: true, from: '18:00', to: '01:00' },
          fri: { open: true, from: '18:00', to: '02:00' },
          sat: { open: true, from: '18:00', to: '02:00' },
          sun: { open: true, from: '18:00', to: '01:00' },
        },
      });
      expect(formatScheduleSummary(schedule)).toContain('Mar a Jue');

      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        schedule,
        deliveryZones: [
          { id: 'z-1', name: 'Centro', feeCents: 2000 },
          { id: 'z-2', name: 'Reforma', feeCents: 3500 },
        ],
        freeDeliveryOverCents: 25000,
        minDeliveryOrderCents: 10000,
        bankTransfer: {
          enabled: true,
          bankName: 'BBVA',
          accountHolder: 'Luis E.',
          accountNumber: '012180015432109876',
        },
      };

      const res = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      expect(res.snapshot.store.schedule?.timezone).toBe('America/Hermosillo');
      expect(res.snapshot.store.businessHours).toContain('Mar a Jue');
      expect(res.snapshot.store.deliveryZones).toHaveLength(2);
      expect(res.snapshot.store.freeDeliveryOverCents).toBe(25000);
      expect(res.snapshot.store.minDeliveryOrderCents).toBe(10000);
      expect(res.snapshot.store.bankTransfer?.bankName).toBe('BBVA');
    });

    it('collects and serializes product galleryUrls with R2 media overrides and deduplication', () => {
      const baseCatalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Taquería Test', 'Centro');
      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        slug: 'taqueria-test',
      };
      const firstProd = baseCatalog.products[0];
      const tinyPng =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8gQAAAAASUVORK5CYII=';
      const catalog = {
        ...baseCatalog,
        products: baseCatalog.products.map((meta, idx) =>
          idx === 0
            ? {
                ...meta,
                imageUrl: 'asset://taco-asada',
                galleryUrls: [
                  'asset://taco-asada', // duplicate of cover should be omitted
                  'asset://orden-tacos',
                  tinyPng,
                ],
              }
            : meta
        ),
      };

      const mediaAssets = collectOnlineMenuInlineMedia({
        catalog,
        storeProfile,
        config,
      });
      const galleryUpload = mediaAssets.find(
        (m) => m.overrideKey === `product:${firstProd.product.id}:g2`
      );
      expect(galleryUpload).toBeDefined();
      expect(galleryUpload?.kind).toBe('product');

      const res = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
        mediaUrlOverrides: {
          [`product:${firstProd.product.id}:g2`]:
            'https://example.com/api/v1/media/taqueria-test/product-g3.png',
        },
      });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      const serialized = res.snapshot.products.find(
        (p) => p.id === firstProd.product.id
      );
      expect(serialized?.galleryUrls).toEqual([
        'asset://orden-tacos',
        'https://example.com/api/v1/media/taqueria-test/product-g3.png',
      ]);
    });

    it('deduplicates, caps, and filters configured cartUpsellProductIds in snapshot store', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Taquería Test', 'Centro');
      const standalone = catalog.products.filter(
        (m) => m.product.sellStandalone !== false
      );
      const pickedIds = standalone.slice(0, 7).map((m) => m.product.id);
      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        slug: 'taqueria-test',
        cartUpsellProductIds: [
          pickedIds[0],
          pickedIds[1],
          pickedIds[0], // duplicate
          'non-existent-id',
          pickedIds[2],
          pickedIds[3],
          pickedIds[4],
          pickedIds[5],
          pickedIds[6], // exceeds max 6
        ],
      };

      const res = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      // merge caps at 6 unique IDs before filtering nonexistent ones -> 5 valid IDs remain
      expect(res.snapshot.store.cartUpsellProductIds).toEqual([
        pickedIds[0],
        pickedIds[1],
        pickedIds[2],
        pickedIds[3],
        pickedIds[4],
      ]);
    });

    it('sanitizes and serializes themeCustom tokens and preserves promoBannerText', () => {
      const catalog = buildTaqueriaSeedData();
      const storeProfile = buildDefaultStoreProfile('Taquería Test', 'Centro');
      const config = {
        ...buildDefaultOnlineMenuConfig(storeProfile.organizationName),
        slug: 'taqueria-test',
        promoBannerText: 'Jueves 2x1 en burros tradicionales',
        themeCustom: {
          primaryColor: '#b91c1c',
          accentColor: 'not-a-hex',
          bgColor: '#fffbeb',
          surfaceColor: '#ffffff',
          borderRadiusPreset: 'PILL' as const,
          cardStyle: 'OUTLINED' as const,
        },
      };

      const res = buildOnlineMenuSnapshot({ catalog, storeProfile, config });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      expect(res.snapshot.store.promoBannerText).toBe(
        'Jueves 2x1 en burros tradicionales'
      );
      expect(res.snapshot.store.customPrimaryColor).toBe('#B91C1C');
      expect(res.snapshot.store.themeCustom).toEqual({
        primaryColor: '#B91C1C',
        bgColor: '#FFFBEB',
        surfaceColor: '#FFFFFF',
        borderRadiusPreset: 'PILL',
        cardStyle: 'OUTLINED',
      });
    });

    it('validates reserved/invalid slugs and builds subdomain URLs on custom domains', () => {
      expect(validateMenuSlug('admin')).toEqual({
        ok: false,
        slug: 'admin',
        reason: 'RESERVED',
      });
      expect(validateMenuSlug('a')).toEqual({
        ok: false,
        slug: 'a',
        reason: 'INVALID_SLUG',
      });
      expect(validateMenuSlug('Taquería Sol')).toEqual({
        ok: true,
        slug: 'taqueria-sol',
      });

      expect(
        buildPublicMenuUrl('https://cocinapos.mx', 'taqueria-sol', 'Mesa 4', true)
      ).toBe('https://taqueria-sol.cocinapos.mx?mesa=Mesa%204');
      // workers.dev does not support wildcard subdomains, so it stays path-based
      expect(
        buildPublicMenuUrl(
          'https://cocinapos-menu-worker.luis-lavz-2300.workers.dev',
          'taqueria-sol',
          null,
          true
        )
      ).toBe('https://cocinapos-menu-worker.luis-lavz-2300.workers.dev/taqueria-sol');
    });
  });
});
