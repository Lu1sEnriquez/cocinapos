import { describe, expect, it } from 'vitest';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '@/data/seed/taqueriaSeed';
import { buildDefaultStoreProfile } from '@/data/sqlite/legacyMigration';
import {
  buildDefaultOnlineMenuConfig,
  buildOnlineMenuSnapshot,
  buildPublicMenuUrl,
  buildWhatsappOrderMessage,
  buildWhatsappOrderUrl,
  isLegacyPlaceholderMenuUrl,
  joinWhatsappPhone,
  MAX_ONLINE_MENU_BYTES,
  MAX_ONLINE_MENU_PRODUCTS,
  mergeOnlineMenuConfig,
  mergeOnlineMenuQrStyle,
  ONLINE_MENU_PROTOCOL,
  QR_ERROR_CORRECTION_LEVELS,
  resolveDefaultOnlineMenuApiUrl,
  resolveDefaultOnlineMenuBaseUrl,
  resolveReceiptOnlineMenuQrUrl,
  resolveReceiptQrPayload,
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  splitWhatsappPhone,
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
});
