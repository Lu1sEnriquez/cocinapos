import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '@/data/seed/taqueriaSeed';
import type { PersistedOrderRecord } from '@/data/repository';
import { getLocalBusinessDate } from '@/utils/format';
import {
  buildWhatsappCorrectionReplyMessage,
  buildWhatsappImportAudit,
  buildWhatsappReplyUrl,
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
    const todayStr = getLocalBusinessDate();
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

  it('overrides tampered shipping fee with authoritative configured delivery zone tariff', () => {
    const catalog = buildTaqueriaSeedData();
    const deliveryConfig = {
      deliveryZones: [
        { id: 'z-1', name: 'Bahuises', feeCents: 6000 },
        { id: 'z-2', name: 'Centro', feeCents: 3500 },
      ],
      deliveryFeeMode: 'ZONES_OR_FIXED' as const,
      freeDeliveryOverCents: null,
    };

    const tamperedFeeMsg = [
      '*PEDIDO WEB #W101*',
      '*Entrega:* Domicilio',
      '*Cliente:* Pedro',
      '*Colonia:* Col. Bahuíses ($50.00)',
      '*Dirección:* Calle 1',
      '*Pedido:*',
      '• 2x Taco — $60.00',
      '*Envío (Bahuises):* $50.00',
      '*Total estimado:* $110.00',
    ].join('\n');

    const res1 = parseWhatsappOrderMessage(
      tamperedFeeMsg,
      catalog,
      [],
      [],
      [],
      deliveryConfig
    );
    expect(res1).not.toBeNull();
    if (!res1) return;

    expect(res1.matchedDeliveryZone?.id).toBe('z-1');
    expect(res1.deliveryFeeCents).toBe(6000);
    expect(res1.deliveryFeeStatus).toBe('FIXED');
    expect(res1.deliveryFeeSource).toBe('ZONE_CONFIG');
    expect(res1.claimedDeliveryFeeCents).toBe(5000);
    expect(res1.warnings.some((w) => w.includes('corregido automáticamente'))).toBe(true);

    const tamperedFreeMsg = tamperedFeeMsg
      .replace('*Colonia:* Col. Bahuíses ($50.00)', '*Colonia:* Bahuises (Envío gratis)')
      .replace('*Envío (Bahuises):* $50.00', '*Envío (Bahuises):* Gratis');

    const res2 = parseWhatsappOrderMessage(
      tamperedFreeMsg,
      catalog,
      [],
      [],
      [],
      deliveryConfig
    );
    expect(res2?.deliveryFeeCents).toBe(6000);
    expect(res2?.deliveryFeeStatus).toBe('FIXED');
    expect(res2?.deliveryFeeSource).toBe('ZONE_CONFIG');
    expect(res2?.claimedDeliveryFeeCents).toBe(0);
  });

  it('marks unrecognized zone as PENDING_CONFIRM + UNRECOGNIZED_ZONE when store has zones configured', () => {
    const catalog = buildTaqueriaSeedData();
    const deliveryConfig = {
      deliveryZones: [{ id: 'z-1', name: 'Bahuises', feeCents: 6000 }],
      deliveryFeeMode: 'ZONES_OR_FIXED' as const,
      freeDeliveryOverCents: null,
    };

    const msg = [
      '*PEDIDO WEB #W102*',
      '*Entrega:* Domicilio',
      '*Cliente:* Laura',
      '*Colonia:* Colonia Inventada ($10.00)',
      '*Dirección:* Calle 2',
      '*Pedido:*',
      '• 2x Taco — $60.00',
      '*Envío (Colonia Inventada):* $10.00',
      '*Total estimado:* $70.00',
    ].join('\n');

    const res = parseWhatsappOrderMessage(msg, catalog, [], [], [], deliveryConfig);
    expect(res).not.toBeNull();
    if (!res) return;

    expect(res.matchedDeliveryZone).toBeNull();
    expect(res.deliveryFeeCents).toBe(0);
    expect(res.deliveryFeeStatus).toBe('PENDING_CONFIRM');
    expect(res.deliveryFeeSource).toBe('UNRECOGNIZED_ZONE');
    expect(res.claimedDeliveryFeeCents).toBe(1000);
  });

  it('auto-applies free delivery when subtotal reaches freeDeliveryOverCents threshold', () => {
    const catalog = buildTaqueriaSeedData();
    const deliveryConfig = {
      deliveryZones: [{ id: 'z-1', name: 'Bahuises', feeCents: 6000 }],
      deliveryFeeMode: 'ZONES_OR_FIXED' as const,
      freeDeliveryOverCents: 10000,
    };

    const msg = [
      '*PEDIDO WEB #W103*',
      '*Entrega:* Domicilio',
      '*Cliente:* Mario',
      '*Colonia:* Bahuises ($60.00)',
      '*Dirección:* Calle 3',
      '*Pedido:*',
      '• 4x Taco — $120.00',
      '*Envío (Bahuises):* $60.00',
      '*Total estimado:* $180.00',
    ].join('\n');

    const res = parseWhatsappOrderMessage(msg, catalog, [], [], [], deliveryConfig);
    expect(res).not.toBeNull();
    if (!res) return;

    expect(res.recalculatedSubtotalCents).toBe(12000);
    expect(res.deliveryFeeCents).toBe(0);
    expect(res.deliveryFeeStatus).toBe('FREE');
    expect(res.deliveryFeeSource).toBe('FREE_THRESHOLD');
  });

  it('parses claimed item/order prices and builds audit results for matching vs mismatched orders', () => {
    const catalog = buildTaqueriaSeedData();
    const deliveryConfig = {
      deliveryZones: [{ id: 'z-1', name: 'Bahuises', feeCents: 6000 }],
      deliveryFeeMode: 'ZONES_OR_FIXED' as const,
      freeDeliveryOverCents: null,
    };

    const okMsg = [
      '*PEDIDO WEB #W200*',
      '*Entrega:* Domicilio',
      '*Cliente:* Elena',
      '*Colonia:* Bahuises ($60.00)',
      '*Dirección:* Calle 4',
      '*Pedido:*',
      '• 2x Taco — $60.00',
      '*Envío (Bahuises):* $60.00',
      '*Total a pagar:* $120.00',
    ].join('\n');

    const parsedOk = parseWhatsappOrderMessage(okMsg, catalog, [], [], [], deliveryConfig)!;
    expect(parsedOk.items[0].claimedLineTotalCents).toBe(6000);
    expect(parsedOk.claimedTotalCents).toBe(12000);

    const auditOk = buildWhatsappImportAudit({
      parsed: parsedOk,
      items: parsedOk.items.map((i) => ({
        productName: i.productName,
        variantName: i.variantName,
        quantity: i.quantity,
        status: i.status,
        selected: true,
        claimedLineTotalCents: i.claimedLineTotalCents,
        effectiveTotalCents: i.recalculatedLineTotalCents,
      })),
      effectiveDeliveryFeeCents: parsedOk.deliveryFeeCents,
      finalTotalCents: parsedOk.recalculatedSubtotalCents + parsedOk.deliveryFeeCents,
    });
    expect(auditOk.allGood).toBe(true);
    expect(auditOk.hasPriceOrTotalDiff).toBe(false);
    expect(auditOk.diffs).toHaveLength(0);
    expect(auditOk.totalDeltaCents).toBe(0);

    const diffMsg = [
      '*PEDIDO WEB #W201*',
      '*Entrega:* Domicilio',
      '*Cliente:* Elena',
      '*Colonia:* Bahuises ($20.00)',
      '*Dirección:* Calle 4',
      '*Pedido:*',
      '• 2x Taco ($40.00)',
      '*Envío (Bahuises):* $20.00',
      '*Total:* $60.00',
    ].join('\n');

    const parsedDiff = parseWhatsappOrderMessage(diffMsg, catalog, [], [], [], deliveryConfig)!;
    expect(parsedDiff.items[0].claimedLineTotalCents).toBe(4000);
    expect(parsedDiff.claimedTotalCents).toBe(6000);

    const auditDiff = buildWhatsappImportAudit({
      parsed: parsedDiff,
      items: parsedDiff.items.map((i) => ({
        productName: i.productName,
        variantName: i.variantName,
        quantity: i.quantity,
        status: i.status,
        selected: true,
        claimedLineTotalCents: i.claimedLineTotalCents,
        effectiveTotalCents: i.recalculatedLineTotalCents,
      })),
      effectiveDeliveryFeeCents: parsedDiff.deliveryFeeCents,
      finalTotalCents: parsedDiff.recalculatedSubtotalCents + parsedDiff.deliveryFeeCents,
    });
    expect(auditDiff.allGood).toBe(false);
    expect(auditDiff.hasPriceOrTotalDiff).toBe(true);
    expect(auditDiff.totalDeltaCents).toBe(6000);
    expect(auditDiff.diffs.length).toBeGreaterThanOrEqual(3);
  });

  it('builds Spanish correction reply message and WhatsApp URL with or without phone', () => {
    const message = buildWhatsappCorrectionReplyMessage({
      storeName: 'Taquería Perronas',
      customerName: 'Elena',
      orderRef: 'W201',
      diffs: ['Envío (Bahuises): cliente indicó $20.00 → tarifa real $60.00'],
      subtotalCents: 6000,
      deliveryFeeCents: 6000,
      deliveryZoneName: 'Bahuises',
      isDeliveryOrder: true,
      finalTotalCents: 12000,
    });

    expect(message).toContain('Elena');
    expect(message).toContain('#W201');
    expect(message).toContain('Taquería Perronas');
    expect(message).toContain('$60.00');
    expect(message).toContain('*Total actualizado: $120.00*');
    expect(message).toContain('¿Nos confirmas');

    const urlWithPhone = buildWhatsappReplyUrl('+52 (642) 123-4567', message);
    expect(urlWithPhone.startsWith('https://wa.me/526421234567?text=')).toBe(true);

    const urlWithoutPhone = buildWhatsappReplyUrl(null, message);
    expect(urlWithoutPhone.startsWith('https://wa.me/?text=')).toBe(true);
  });

  it('scopes modifier name lookup to product-attached groups when duplicate names exist across groups', () => {
    const base = buildTaqueriaSeedData();
    const tacoGroupId = base.productModifierGroups.find(
      (l) => l.productId === TAQUERIA_IDS.prodTaco
    )!.modifierGroupId;
    const otherGroupId = 'grp-unrelated-burgers';
    const catalog = {
      ...base,
      modifierGroups: [
        ...base.modifierGroups,
        {
          id: otherGroupId,
          organizationId: base.organizationId,
          name: 'Extras Hamburguesa',
          minSelect: 0,
          maxSelect: 5,
          isRequired: false,
          sortOrder: 99,
        },
      ],
      modifiers: [
        ...base.modifiers,
        {
          id: 'mod-queso-taco',
          groupId: tacoGroupId,
          name: 'Extra Queso Especial',
          priceDeltaCents: 1000,
          costDeltaCents: 300,
          isDefault: false,
          isAvailable: true,
          isAllergy: false,
          triggersGroupId: null,
          iconName: null,
          imageUrl: null,
          sortOrder: 98,
        },
        {
          id: 'mod-queso-burger',
          groupId: otherGroupId,
          name: 'Extra Queso Especial',
          priceDeltaCents: 2500,
          costDeltaCents: 800,
          isDefault: false,
          isAvailable: true,
          isAllergy: false,
          triggersGroupId: null,
          iconName: null,
          imageUrl: null,
          sortOrder: 99,
        },
      ],
    };

    const msg = [
      '*PEDIDO WEB #4821*',
      'Taquería Perronas',
      '',
      '*Entrega:* Para llevar',
      '*Cliente:* Pedro',
      '*Pago:* Efectivo',
      '',
      '*Pedido:*',
      '• 1x Taco — $40.00',
      '  + Extra Queso Especial',
    ].join('\n');

    const parsed = parseWhatsappOrderMessage(msg, catalog)!;
    expect(parsed.items).toHaveLength(1);
    const taco = parsed.items[0];
    // Must resolve to Taco's attached group (+$10), NOT the unrelated burger group (+$25)
    expect(taco.recalculatedUnitPriceCents).toBe(3000 + 1000);
    expect(taco.modifierInputs[0].groupId).toBe(tacoGroupId);
  });

  it('maintains bit-for-bit signature and numeric ref contract parity with cloudflare/menu-web/app.js', () => {
    const appJsPath = resolve(process.cwd(), 'cloudflare/menu-web/app.js');
    const source = readFileSync(appJsPath, 'utf8');

    const extractFn = (name: string): string => {
      const start = source.indexOf(`function ${name}(`);
      expect(start).toBeGreaterThan(-1);
      let depth = 0;
      let started = false;
      for (let i = start; i < source.length; i += 1) {
        if (source[i] === '{') {
          depth += 1;
          started = true;
        } else if (source[i] === '}') {
          depth -= 1;
          if (started && depth === 0) {
            return source.slice(start, i + 1);
          }
        }
      }
      throw new Error(`Could not extract ${name} from app.js`);
    };

    const fnBlock = [
      extractFn('generateWebOrderRef'),
      extractFn('canonicalizeWhatsappOrderBody'),
      extractFn('computeWhatsappOrderSignature'),
      'return { generateWebOrderRef, canonicalizeWhatsappOrderBody, computeWhatsappOrderSignature };',
    ].join('\n');

    const webFns = new Function(fnBlock)() as {
      generateWebOrderRef: () => string;
      canonicalizeWhatsappOrderBody: (raw: string) => string;
      computeWhatsappOrderSignature: (raw: string) => string;
    };

    const ref = webFns.generateWebOrderRef();
    expect(ref).toMatch(/^\d{4}$/);

    const catalog = buildTaqueriaSeedData();
    const body = [
      `*PEDIDO WEB #${ref}*`,
      'Taquería Perronas',
      '',
      '*Entrega:* Domicilio',
      '*Cliente:* María José',
      '*Tel:* 6421234567',
      '*Colonia:* Bahuises',
      '*Dirección:* Av. Niños Héroes #42 (Portón café)',
      '*Mapa:* https://maps.google.com/?q=27.054090,-109.430401',
      '*Pago:* Transferencia',
      '',
      '*Pedido:*',
      '• 2x Taco — $60.00',
      '  + Maíz, Asada',
      '',
      '*Envío (Bahuises):* $50.00',
      '*Total estimado:* $110.00',
    ].join('\n');

    const webSig = webFns.computeWhatsappOrderSignature(body);
    const posSig = computeWhatsappOrderSignature(body);
    expect(webSig).toBe(posSig);
    expect(webSig).toMatch(/^[A-Z0-9]{6}$/);

    // Verify full round-trip with CRLF line endings (as copied from WhatsApp Windows/Android)
    const waMessage = `${body}\r\n\r\nRef: #${ref} · ${webSig}`;
    const parsed = parseWhatsappOrderMessage(waMessage, catalog, [], [], [], {
      deliveryZones: [{ id: 'z1', name: 'Bahuises', feeCents: 5000 }],
      deliveryFeeMode: 'ZONES_OR_FIXED',
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.integrity).toBe('VERIFIED');
    expect(parsed?.orderRef).toBe(ref);
    expect(parsed?.deliveryFeeCents).toBe(5000);
    expect(parsed?.items[0].recalculatedLineTotalCents).toBe(6000);
  });
});
