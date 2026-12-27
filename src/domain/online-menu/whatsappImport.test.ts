import { describe, expect, it } from 'vitest';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '@/data/seed/taqueriaSeed';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  computeWhatsappOrderSignature,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  encodeWhatsappPosPayload,
  parseWhatsappOrderMessage,
  type CompactPosPayloadV1,
} from './whatsappImport';

describe('whatsappImport domain parser', () => {
  it('encodes and decodes UTF-8 Spanish strings safely via Base64URL', () => {
    const original = 'Juan Pérez · Av. Niños Héroes #42 · Maíz y Jalapeño 🌮';
    const encoded = encodeBase64UrlUtf8(original);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(decodeBase64UrlUtf8(encoded)).toBe(original);
  });

  it('parses [POS:...] payload for single items + combos and recalculates all prices from SQLite catalog', () => {
    const catalog = buildTaqueriaSeedData();
    const modMaiz = catalog.modifiers.find((m) => m.name === 'Maíz')!;
    const modAsada = catalog.modifiers.find((m) => m.name === 'Asada')!;
    const modTripa = catalog.modifiers.find((m) => m.name === 'Tripa')!;
    const modHorchata = catalog.modifiers.find((m) => m.name === 'Horchata')!;
    const modSinHielo = catalog.modifiers.find((m) => m.name === 'Sin hielo')!;

    const payload: CompactPosPayloadV1 = {
      v: 1,
      r: 'W9K2',
      o: 'delivery',
      p: 'efectivo',
      c: {
        n: 'María López',
        t: '6421234567',
        d: 'Av. Reforma #214',
        ref: 'Portón negro',
      },
      nt: 'Traer cambio de $500',
      i: [
        {
          p: TAQUERIA_IDS.prodTaco,
          v: TAQUERIA_IDS.varTaco,
          q: 2,
          m: [modMaiz.id, modTripa.id],
          n: 'Bien dorada',
        },
        {
          p: TAQUERIA_IDS.prodCombo3Tacos,
          v: TAQUERIA_IDS.varCombo3Tacos,
          q: 1,
          c: [
            {
              s: TAQUERIA_IDS.slotTacos,
              k: 'g',
              x: [{ v: TAQUERIA_IDS.varTaco, m: [modMaiz.id, modAsada.id] }],
            },
            {
              s: TAQUERIA_IDS.slotAgua,
              k: 'g',
              x: [{ v: TAQUERIA_IDS.varAguaLitro, m: [modHorchata.id, modSinHielo.id] }],
            },
          ],
        },
      ],
    };

    // Even if a customer tampers with the human-readable total to "$1.00", TPV ignores it
    const tamperedMessage = [
      '*PEDIDO WEB #W9K2* — Taquería',
      'Cliente: María López',
      '• 2x Taco — $1.00',
      '*Total estimado: $1.00*',
      encodeWhatsappPosPayload(payload),
    ].join('\n');

    const result = parseWhatsappOrderMessage(tamperedMessage, catalog, catalog.customers);
    expect(result).not.toBeNull();
    if (!result) return;

    expect(result.mode).toBe('PAYLOAD');
    expect(result.orderRef).toBe('W9K2');
    expect(result.channel).toBe('delivery');
    expect(result.paymentMethod).toBe('efectivo');
    expect(result.customer.name).toBe('María López');
    expect(result.customer.phone).toBe('6421234567');
    expect(result.customer.address).toBe('Av. Reforma #214');
    expect(result.customer.references).toBe('Portón negro');
    expect(result.generalNotes).toBe('Traer cambio de $500');
    expect(result.items).toHaveLength(2);

    // Taco ($30) + Tripa delta ($15) = $45 × 2 = $90 (9000 cents)
    const tacoItem = result.items[0];
    expect(tacoItem.status).toBe('READY');
    expect(tacoItem.productId).toBe(TAQUERIA_IDS.prodTaco);
    expect(tacoItem.recalculatedUnitPriceCents).toBe(3000 + modTripa.priceDeltaCents);
    expect(tacoItem.recalculatedLineTotalCents).toBe((3000 + modTripa.priceDeltaCents) * 2);
    expect(tacoItem.notes).toBe('Bien dorada');
    expect(tacoItem.modifierInputs.length).toBeGreaterThanOrEqual(2);

    // Combo 3 Tacos ($120) + Agua Litro delta (+$15) = $135 (13500 cents)
    const comboItem = result.items[1];
    expect(comboItem.status).toBe('READY');
    expect(comboItem.isCombo).toBe(true);
    expect(comboItem.comboSlotSelections).toHaveLength(2);
    expect(comboItem.recalculatedUnitPriceCents).toBe(12000 + 1500);
    expect(comboItem.modifierSummaryLines.join(' ')).toContain('Horchata');

    expect(result.recalculatedSubtotalCents).toBe(
      tacoItem.recalculatedLineTotalCents + comboItem.recalculatedLineTotalCents
    );
  });

  it('falls back to plain-text parsing when [POS:...] is removed and flags unmatched products', () => {
    const catalog = buildTaqueriaSeedData();
    const plainMessage = [
      'PEDIDO WEB #W77',
      'Tipo: Domicilio',
      'Cliente: Carlos Ruiz',
      'Tel: 642 999 8877',
      'Dir: Col. Centro #50 (Frente al parque)',
      'Pago: Transferencia',
      '---',
      '• 3x Taco — $90.00',
      '  + Maíz, Asada',
      '  Nota: Sin cebolla',
      '• 1x Platillo Inventado — $50.00',
      '---',
      'Notas: Tocar timbre',
      '*Total estimado: $140.00*',
    ].join('\n');

    const result = parseWhatsappOrderMessage(plainMessage, catalog);
    expect(result).not.toBeNull();
    if (!result) return;

    expect(result.mode).toBe('TEXT_FALLBACK');
    expect(result.orderRef).toBe('W77');
    expect(result.channel).toBe('delivery');
    expect(result.paymentMethod).toBe('transferencia');
    expect(result.customer.name).toBe('Carlos Ruiz');
    expect(result.customer.phone).toBe('6429998877');
    expect(result.customer.address).toBe('Col. Centro #50');
    expect(result.customer.references).toBe('Frente al parque');
    expect(result.items).toHaveLength(2);
    expect(result.items[0].status).toBe('READY');
    expect(result.items[0].productId).toBe(TAQUERIA_IDS.prodTaco);
    expect(result.items[0].quantity).toBe(3);
    expect(result.items[0].notes).toBe('Sin cebolla');
    expect(result.items[1].status).toBe('UNMATCHED');
  });

  it('detects duplicate order refs imported today and matches existing customer by phone', () => {
    const catalog = buildTaqueriaSeedData();
    const existingCustomer = {
      id: 'cust-1',
      organizationId: catalog.organizationId,
      name: 'Ana Gómez',
      phone: '+52 642-111-2233',
      defaultAddress: 'Calle Vieja #1',
      notes: null,
    };
    const todayStr = new Date().toISOString().slice(0, 10);
    const existingOrders = [
      {
        id: 'ord-1',
        storeId: catalog.storeId,
        deviceId: catalog.deviceId,
        businessDate: todayStr,
        displayNumber: 'A009',
        source: 'WEB_WHATSAPP',
        approvalStatus: 'APPROVED',
        status: 'OPEN',
        diningOptionId: null,
        tableId: null,
        orderName: '#W55A · Ana Gómez',
        subtotalCents: 3000,
        discountCents: 0,
        taxCents: 0,
        tipCents: 0,
        totalCents: 3000,
        paidCents: 0,
        notes: '[WA #W55A]',
        createdBy: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        closedAt: null,
        batches: [],
        items: [],
      } satisfies PersistedOrderRecord,
    ];

    const payload: CompactPosPayloadV1 = {
      v: 1,
      r: 'W55A',
      o: 'delivery',
      c: { n: 'Ana Gómez', t: '6421112233', d: 'Calle Nueva #99' },
      i: [{ p: TAQUERIA_IDS.prodTaco, v: TAQUERIA_IDS.varTaco, q: 1 }],
    };

    const result = parseWhatsappOrderMessage(
      encodeWhatsappPosPayload(payload),
      catalog,
      [existingCustomer],
      existingOrders
    );
    expect(result).not.toBeNull();
    if (!result) return;

    expect(result.duplicateOrderDisplayNumber).toBe('A009');
    expect(result.customer.matchedCustomer?.id).toBe('cust-1');
    expect(result.customer.willUpdateExisting).toBe(true);
    expect(result.warnings.some((w) => w.includes('A009'))).toBe(true);
  });

  it('parses scheduled time, delivery zone fee, cash change, and GPS link from [POS:...] payload', () => {
    const catalog = buildTaqueriaSeedData();
    const payload: CompactPosPayloadV1 = {
      v: 1,
      r: 'W88Z',
      o: 'delivery',
      p: 'efectivo',
      ch: '$500',
      sch: '20:30',
      z: 'Col. Reforma',
      df: 2500,
      gps: 'https://maps.google.com/?q=29.072967,-110.955919',
      c: { n: 'Luis', t: '6421234567', d: 'Reforma #10' },
      i: [{ p: TAQUERIA_IDS.prodTaco, v: TAQUERIA_IDS.varTaco, q: 2 }],
    };

    const result = parseWhatsappOrderMessage(
      `Código de sistema (no borrar):\n${encodeWhatsappPosPayload(payload)}`,
      catalog
    );
    expect(result).not.toBeNull();
    if (!result) return;

    expect(result.scheduledTime).toBe('20:30');
    expect(result.deliveryZoneName).toBe('Col. Reforma');
    expect(result.deliveryFeeCents).toBe(2500);
    expect(result.cashChangeFor).toBe('$500');
    expect(result.gpsUrl).toBe('https://maps.google.com/?q=29.072967,-110.955919');
  });

  it('verifies configured coupons locally and flags spin-wheel prizes cleanly', () => {
    const catalog = buildTaqueriaSeedData();
    const coupons = [
      {
        id: 'cp-1',
        code: 'BIENVENIDO10',
        label: '10% de descuento',
        type: 'PERCENT' as const,
        value: 10,
        minOrderCents: 5000,
        active: true,
      },
    ];
    const couponPayload: CompactPosPayloadV1 = {
      v: 1,
      r: 'W91C',
      o: 'takeout',
      pr: { k: 'c', cd: 'BIENVENIDO10', t: 'pct', v: 10 },
      c: { n: 'Sofía' },
      i: [{ p: TAQUERIA_IDS.prodTaco, v: TAQUERIA_IDS.varTaco, q: 2 }],
    };

    const res = parseWhatsappOrderMessage(
      encodeWhatsappPosPayload(couponPayload),
      catalog,
      [],
      [],
      coupons
    );
    expect(res?.promo?.verifiedInCatalog).toBe(true);
    expect(res?.promo?.codeOrLabel).toBe('BIENVENIDO10');
    expect(res?.promo?.estimatedDiscountCents).toBe(600); // 10% of $60
  });

  it('parses clean human WhatsApp format with combo slots, GPS, delivery status, and verified short signature', () => {
    const catalog = buildTaqueriaSeedData();
    const body = [
      '*PEDIDO WEB #WHCL2*',
      'Taquería Perronas',
      '',
      '*Entrega:* Domicilio · AGENDADO 12:30 PM',
      '*Cliente:* Luis Arturo',
      '*Tel:* 6421359965',
      '*Colonia:* Bahuises (Envío gratis)',
      '*Dirección:* Agus 219',
      '*Mapa:* https://maps.google.com/?q=27.054090,-109.430401',
      '*Pago:* Transferencia',
      '',
      '*Pedido:*',
      '• 1x Orden de Tacos — $125.00',
      '  + Maíz, Tripa',
      '',
      '• 1x Combo Burro + Bebida — $105.00',
      '  · Burro: Burro Tradicional (Asada)',
      '  · Bebida: Agua Fresca (Mediana 500ml) (Limón, Con azúcar, Con hielo)',
      '',
      '• 1x Combo 3 Tacos + Agua — $120.00',
      '  · Tacos: 3x Taco (Harina, Cabeza)',
      '  · Bebida: Agua Fresca (Mediana 500ml) (Jamaica)',
      '',
      '*Envío (Bahuises):* Gratis',
      '*Total estimado:* $350.00',
    ].join('\n');

    const sig = computeWhatsappOrderSignature(body);
    const fullMessage = `${body}\n\nRef: #WHCL2 · ${sig}`;

    const parsed = parseWhatsappOrderMessage(fullMessage, catalog);
    expect(parsed).not.toBeNull();
    if (!parsed) return;

    expect(parsed.integrity).toBe('VERIFIED');
    expect(parsed.orderRef).toBe('WHCL2');
    expect(parsed.channel).toBe('delivery');
    expect(parsed.scheduledTime).toBe('12:30 PM');
    expect(parsed.deliveryZoneName).toBe('Bahuises');
    expect(parsed.deliveryFeeStatus).toBe('FREE');
    expect(parsed.deliveryFeeCents).toBe(0);
    expect(parsed.gpsUrl).toBe('https://maps.google.com/?q=27.054090,-109.430401');
    expect(parsed.items).toHaveLength(3);

    const comboBurro = parsed.items[1];
    expect(comboBurro.isCombo).toBe(true);
    expect(comboBurro.status).toBe('READY');
    expect(comboBurro.comboSlotSelections).toHaveLength(2);
    expect(comboBurro.modifierSummaryLines.join(' ')).toContain('Limón');
    expect(comboBurro.modifierSummaryLines.join(' ')).toContain('Asada');

    const combo3Tacos = parsed.items[2];
    expect(combo3Tacos.isCombo).toBe(true);
    expect(combo3Tacos.status).toBe('READY');
    expect(combo3Tacos.modifierSummaryLines.join(' ')).toContain('Harina');
    expect(combo3Tacos.modifierSummaryLines.join(' ')).toContain('Jamaica');
  });

  it('flags manually edited messages as MODIFIED and blocks unverified discounts', () => {
    const catalog = buildTaqueriaSeedData();
    const originalBody = [
      '*PEDIDO WEB #W999*',
      'Taquería Perronas',
      '',
      '*Entrega:* Domicilio',
      '*Cliente:* Juan',
      '*Dirección:* Calle 5',
      '*Pago:* Efectivo',
      '',
      '*Pedido:*',
      '• 2x Taco — $60.00',
      '  + Maíz, Asada',
      '',
      '*Envío:* Por confirmar',
      '*Total estimado:* $60.00',
    ].join('\n');
    const sig = computeWhatsappOrderSignature(originalBody);

    // Customer tampers with text to inject a fake 50% discount!
    const tampered = `${originalBody.replace('*Envío:* Por confirmar', '*Cupón:* FAKE50 (-$30.00)\n*Envío:* Por confirmar')}\n\nRef: #W999 · ${sig}`;
    const parsed = parseWhatsappOrderMessage(tampered, catalog, [], [], []);
    expect(parsed).not.toBeNull();
    if (!parsed) return;

    expect(parsed.integrity).toBe('MODIFIED');
    expect(parsed.deliveryFeeStatus).toBe('PENDING_CONFIRM');
    expect(parsed.promo?.verifiedInCatalog).toBe(false);
    expect(parsed.promo?.estimatedDiscountCents).toBe(0);
    expect(parsed.warnings.some((w) => w.toLowerCase().includes('revísalo'))).toBe(true);
  });
});
