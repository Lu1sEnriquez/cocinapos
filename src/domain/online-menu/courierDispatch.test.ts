import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '@/data/repository';
import { SYSTEM_DELIVERY_FEE_PRODUCT_ID } from '@/domain/pricing/channelFees';
import {
  buildCourierWhatsappMessage,
  buildCourierWhatsappUrl,
  composeCustomerNotesWithMapsUrl,
  extractCustomerMapsUrl,
  stripCustomerMapsUrl,
} from './courierDispatch';

describe('courierDispatch domain helpers', () => {
  it('extracts, strips, and composes Google Maps URLs inside customer notes safely', () => {
    const composed = composeCustomerNotesWithMapsUrl(
      'Tocar timbre, casa azul',
      'https://maps.google.com/?q=27.054090,-109.430401'
    );
    expect(composed).toBe(
      'Tocar timbre, casa azul · Mapa: https://maps.google.com/?q=27.054090,-109.430401'
    );
    expect(extractCustomerMapsUrl(composed)).toBe(
      'https://maps.google.com/?q=27.054090,-109.430401'
    );
    expect(stripCustomerMapsUrl(composed)).toBe('Tocar timbre, casa azul');
  });

  it('builds a street-ready WhatsApp courier message with address, Maps link, items, and amount due', () => {
    const order: PersistedOrderRecord = {
      id: 'ord-1',
      storeId: 'store-1',
      deviceId: 'dev-1',
      businessDate: '2026-12-27',
      displayNumber: 'A015',
      source: 'WEB_WHATSAPP',
      approvalStatus: 'APPROVED',
      status: 'OPEN',
      diningOptionId: 'do-delivery',
      tableId: null,
      orderName: '#WHCL2 · Luis Arturo',
      subtotalCents: 16000,
      discountCents: 0,
      taxCents: 0,
      tipCents: 0,
      totalCents: 16000,
      paidCents: 0,
      notes:
        '[WA #WHCL2] · Col. Bahuises · Dir: Agus 219 (Portón negro) · GPS: https://maps.google.com/?q=27.054090,-109.430401 · Pago: Efectivo (con $500)',
      createdBy: null,
      createdAt: '2026-12-27T18:00:00.000Z',
      updatedAt: '2026-12-27T18:00:00.000Z',
      closedAt: null,
      batches: [],
      items: [
        {
          id: 'it-1',
          orderId: 'ord-1',
          kitchenBatchId: null,
          parentItemId: null,
          comboSlotId: null,
          productId: 'p-1',
          variantId: 'v-1',
          stationId: 'st-1',
          productNameSnapshot: 'Orden de Tacos',
          variantNameSnapshot: null,
          seatNumber: 1,
          courseNumber: 1,
          quantity: 1,
          unitPriceCents: 12500,
          allocatedPriceCents: 12500,
          unitCostCents: 0,
          discountCents: 0,
          taxCents: 0,
          totalCents: 12500,
          prepMinutes: 5,
          prepStatus: 'DRAFT',
          fireAt: null,
          startedAt: null,
          readyAt: null,
          servedAt: null,
          notes: null,
          hasAllergy: false,
          voidReason: null,
          voidedBy: null,
          voidedAt: null,
          modifiers: [
            {
              id: 'm-1',
              orderItemId: 'it-1',
              parentItemModifierId: null,
              modifierId: 'mod-1',
              groupNameSnapshot: 'Tortilla',
              modifierNameSnapshot: 'Maíz',
              quantity: 1,
              unitPriceDeltaCents: 0,
              totalPriceDeltaCents: 0,
              costDeltaCents: 0,
              isAllergy: false,
            },
          ],
        },
        {
          id: 'it-2',
          orderId: 'ord-1',
          kitchenBatchId: null,
          parentItemId: null,
          comboSlotId: null,
          productId: SYSTEM_DELIVERY_FEE_PRODUCT_ID,
          variantId: SYSTEM_DELIVERY_FEE_PRODUCT_ID,
          stationId: null,
          productNameSnapshot: 'Envío a domicilio',
          variantNameSnapshot: null,
          seatNumber: 0,
          courseNumber: 1,
          quantity: 1,
          unitPriceCents: 3500,
          allocatedPriceCents: 3500,
          unitCostCents: 0,
          discountCents: 0,
          taxCents: 0,
          totalCents: 3500,
          prepMinutes: 0,
          prepStatus: 'SERVED',
          fireAt: null,
          startedAt: null,
          readyAt: null,
          servedAt: null,
          notes: null,
          hasAllergy: false,
          voidReason: null,
          voidedBy: null,
          voidedAt: null,
          modifiers: [],
        },
      ],
    };

    const msg = buildCourierWhatsappMessage({
      storeName: 'Taquería Perronas',
      order,
      diningOptionName: 'Domicilio',
      customer: {
        id: 'c-1',
        organizationId: 'org-1',
        name: 'Luis Arturo',
        phone: '6421359965',
        defaultAddress: 'Agus 219',
        notes: null,
      },
    });

    expect(msg).toContain('DOMICILIO #A015 · #WHCL2 · Luis Arturo');
    expect(msg).toContain('6421359965');
    expect(msg).toContain('Agus 219 (Portón negro)');
    expect(msg).toContain('https://maps.google.com/?q=27.054090,-109.430401');
    expect(msg).toContain('1x Orden de Tacos · Maíz');
    expect(msg).toContain('*Envío:* $35.00');
    expect(msg).toContain('*Cobrar:* $160.00 (Efectivo (con $500))');

    expect(buildCourierWhatsappUrl('526421234567', msg)).toMatch(
      /^https:\/\/wa\.me\/526421234567\?text=/
    );
    expect(buildCourierWhatsappUrl(null, msg)).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });
});
