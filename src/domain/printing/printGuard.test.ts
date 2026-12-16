import { describe, expect, it } from 'vitest';
import type { OrderItemDraft } from '../types';
import {
  buildPrintContentFingerprint,
  buildPrintJobKey,
  evaluatePrintGuard,
  recordCompletedPrint,
  type FingerprintableOrder,
} from './printGuard';

function makeOrder(overrides: Partial<FingerprintableOrder> = {}): FingerprintableOrder {
  const item: OrderItemDraft = {
    id: 'i-1',
    orderId: 'ord-1',
    kitchenBatchId: 'batch-1',
    parentItemId: null,
    comboSlotId: null,
    productId: 'prod-taco',
    variantId: 'var-taco',
    stationId: 'st-plancha',
    productNameSnapshot: 'Taco',
    variantNameSnapshot: null,
    seatNumber: 1,
    courseNumber: 1,
    quantity: 2,
    unitPriceCents: 3000,
    allocatedPriceCents: 6000,
    unitCostCents: 1000,
    discountCents: 0,
    taxCents: 0,
    totalCents: 6000,
    prepMinutes: 5,
    prepStatus: 'COOKING',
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
  };

  return {
    id: 'ord-1',
    totalCents: 6000,
    paidCents: 0,
    batches: [
      {
        id: 'batch-1',
        orderId: 'ord-1',
        batchNumber: 1,
        sentBy: 'u-1',
        sentAt: '2026-12-16T18:00:00.000Z',
        recallCount: 0,
      },
    ],
    items: [item],
    ...overrides,
  };
}

describe('printGuard', () => {
  it('blocks concurrent prints while the same job is already in flight', () => {
    const order = makeOrder();
    const key = buildPrintJobKey(order.id, 'RECEIPT');
    const fingerprint = buildPrintContentFingerprint(order, 'RECEIPT');

    const decision = evaluatePrintGuard({
      key,
      fingerprint,
      inFlightKeys: { [key]: true },
      history: {},
    });

    expect(decision.status).toBe('IN_FLIGHT');
  });

  it('alerts when re-printing an unchanged ticket and tracks copy count', () => {
    const order = makeOrder();
    const key = buildPrintJobKey(order.id, 'PREBILL');
    const fingerprint = buildPrintContentFingerprint(order, 'PREBILL');

    const firstCheck = evaluatePrintGuard({
      key,
      fingerprint,
      inFlightKeys: {},
      history: {},
    });
    expect(firstCheck.status).toBe('ALLOW');

    let history = recordCompletedPrint(
      {},
      {
        key,
        fingerprint,
        nowIso: '2026-12-16T18:00:00.000Z',
        printerName: 'Caja 80mm',
      }
    );

    const secondCheck = evaluatePrintGuard({
      key,
      fingerprint,
      inFlightKeys: {},
      history,
      nowMs: Date.parse('2026-12-16T18:02:00.000Z'),
    });
    expect(secondCheck.status).toBe('ALREADY_PRINTED');
    if (secondCheck.status === 'ALREADY_PRINTED') {
      expect(secondCheck.previousRecord.count).toBe(1);
      expect(secondCheck.elapsedLabel).toBe('hace 2 min');
      expect(secondCheck.message).toContain('Caja 80mm');
    }

    history = recordCompletedPrint(history, {
      key,
      fingerprint,
      nowIso: '2026-12-16T18:02:05.000Z',
      printerName: 'Caja 80mm',
    });
    expect(history[key].count).toBe(2);
  });

  it('allows printing without duplicate warning once order content changes', () => {
    const orderBefore = makeOrder({ totalCents: 6000 });
    const key = buildPrintJobKey(orderBefore.id, 'PREBILL');
    const fpBefore = buildPrintContentFingerprint(orderBefore, 'PREBILL');

    const history = recordCompletedPrint(
      {},
      {
        key,
        fingerprint: fpBefore,
        nowIso: '2026-12-16T18:00:00.000Z',
        printerName: 'Caja 80mm',
      }
    );

    const orderAfter = makeOrder({
      totalCents: 9000,
      items: [
        {
          ...orderBefore.items[0],
          quantity: 3,
          totalCents: 9000,
        },
      ],
    });
    const fpAfter = buildPrintContentFingerprint(orderAfter, 'PREBILL');

    const check = evaluatePrintGuard({
      key,
      fingerprint: fpAfter,
      inFlightKeys: {},
      history,
      nowMs: Date.parse('2026-12-16T18:01:00.000Z'),
    });

    expect(check.status).toBe('ALLOW');
  });
});
