import { describe, expect, it } from 'vitest';
import {
  buildAllDaySummary,
  deriveOrderKitchenSummary,
  dispatchKitchenBatch,
  fireCourse,
  formatOfflineDisplayNumber,
  transitionPrepStatus,
} from './kds';
import type { KitchenBatchDraft, OrderItemDraft } from '../types';

function createSeqIdGenerator(prefix = 'k') {
  let seq = 0;
  return () => `${prefix}-${++seq}`;
}

function makeItem(overrides: Partial<OrderItemDraft>): OrderItemDraft {
  return {
    id: 'item-1',
    orderId: 'ord-1',
    kitchenBatchId: null,
    parentItemId: null,
    comboSlotId: null,
    productId: 'prod-1',
    variantId: 'var-1',
    stationId: 'st-plancha',
    productNameSnapshot: 'Taco de Asada',
    variantNameSnapshot: null,
    seatNumber: 1,
    courseNumber: 1,
    quantity: 1,
    unitPriceCents: 3000,
    allocatedPriceCents: 3000,
    unitCostCents: 1000,
    discountCents: 0,
    taxCents: 0,
    totalCents: 3000,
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
    modifiers: [],
    ...overrides,
  };
}

describe('formatOfflineDisplayNumber', () => {
  it('formats collision-free per-device numbers', () => {
    expect(formatOfflineDisplayNumber('a', 1)).toBe('A-001');
    expect(formatOfflineDisplayNumber('M1', 14)).toBe('M1-014');
  });
});

describe('dispatchKitchenBatch & multi-round kitchen batches', () => {
  it('dispatches only DRAFT items per round, auto-paces by prepMinutes, and holds course 2', () => {
    const nowIso = '2026-12-07T20:00:00.000Z';
    const items: OrderItemDraft[] = [
      makeItem({
        id: 'corte',
        productNameSnapshot: 'Arrachera',
        stationId: 'st-parrilla',
        courseNumber: 1,
        prepMinutes: 18,
      }),
      makeItem({
        id: 'papas',
        productNameSnapshot: 'Papas Fritas',
        stationId: 'st-freidora',
        courseNumber: 1,
        prepMinutes: 4,
      }),
      makeItem({
        id: 'postre',
        productNameSnapshot: 'Flan',
        stationId: 'st-barra',
        courseNumber: 2,
        prepMinutes: 2,
      }),
    ];

    const round1 = dispatchKitchenBatch({
      storeId: 'store-1',
      orderId: 'ord-1',
      items,
      existingBatches: [],
      kdsMode: 'ONE_TAP',
      actorUserId: 'waiter-1',
      activeCourseNumber: 1,
      nowIso,
      idGenerator: createSeqIdGenerator('b1'),
    });

    expect(round1.batch.batchNumber).toBe(1);
    const corte = round1.updatedItems.find((i) => i.id === 'corte')!;
    const papas = round1.updatedItems.find((i) => i.id === 'papas')!;
    const postre = round1.updatedItems.find((i) => i.id === 'postre')!;

    expect(corte.prepStatus).toBe('COOKING');
    expect(corte.fireAt).toBe('2026-12-07T20:00:00.000Z');
    // Papas (4 min) held 14 min behind Arrachera (18 min)
    expect(papas.prepStatus).toBe('COOKING');
    expect(papas.fireAt).toBe('2026-12-07T20:14:00.000Z');
    expect(postre.prepStatus).toBe('HOLD');

    // Add newly ordered drinks in round 2 -> batch 1 items stay untouched
    const withRound2Draft = [
      ...round1.updatedItems,
      makeItem({
        id: 'cerveza',
        productNameSnapshot: 'Cerveza',
        stationId: 'st-barra',
        courseNumber: 1,
        prepMinutes: 1,
      }),
    ];

    const existingBatches: KitchenBatchDraft[] = [round1.batch];
    const round2 = dispatchKitchenBatch({
      storeId: 'store-1',
      orderId: 'ord-1',
      items: withRound2Draft,
      existingBatches,
      kdsMode: 'TWO_STEP',
      actorUserId: 'waiter-1',
      activeCourseNumber: 1,
      nowIso: '2026-12-07T20:05:00.000Z',
      idGenerator: createSeqIdGenerator('b2'),
    });

    expect(round2.batch.batchNumber).toBe(2);
    expect(round2.updatedItems.find((i) => i.id === 'corte')!.kitchenBatchId).toBe(
      round1.batch.id
    );
    const cerveza = round2.updatedItems.find((i) => i.id === 'cerveza')!;
    expect(cerveza.kitchenBatchId).toBe(round2.batch.id);
    expect(cerveza.prepStatus).toBe('QUEUED');
  });

  it('fires course 2 HOLD items via fireCourse', () => {
    const heldItems: OrderItemDraft[] = [
      makeItem({
        id: 'postre',
        courseNumber: 2,
        prepMinutes: 3,
        prepStatus: 'HOLD',
        kitchenBatchId: 'batch-1',
      }),
    ];

    const fired = fireCourse({
      storeId: 'store-1',
      orderId: 'ord-1',
      items: heldItems,
      courseNumber: 2,
      kdsMode: 'ONE_TAP',
      actorUserId: 'waiter-1',
      nowIso: '2026-12-07T20:25:00.000Z',
      idGenerator: createSeqIdGenerator('fc'),
    });

    expect(fired.updatedItems[0].prepStatus).toBe('COOKING');
    expect(fired.events[0].eventType).toBe('FIRED');
  });
});

describe('transitionPrepStatus & deriveOrderKitchenSummary', () => {
  it('enforces valid transitions, requires voidReason, and triggers pickup notification on READY', () => {
    const item1 = makeItem({ id: 'i-1', prepStatus: 'COOKING' });
    const item2 = makeItem({ id: 'i-2', prepStatus: 'COOKING', stationId: 'st-barra' });

    expect(() =>
      transitionPrepStatus({
        storeId: 'store-1',
        item: item1,
        nextStatus: 'VOIDED',
        actorUserId: 'mgr-1',
        nowIso: '2026-12-07T20:10:00.000Z',
        voidReason: '   ',
        idGenerator: createSeqIdGenerator('t'),
      })
    ).toThrow(/motivo/i);

    const readyStep = transitionPrepStatus({
      storeId: 'store-1',
      item: item1,
      nextStatus: 'READY',
      actorUserId: 'cook-1',
      nowIso: '2026-12-07T20:10:00.000Z',
      idGenerator: createSeqIdGenerator('t'),
    });

    expect(readyStep.updatedItem.prepStatus).toBe('READY');
    expect(readyStep.event.eventType).toBe('READY');

    const partialSummary = deriveOrderKitchenSummary([readyStep.updatedItem, item2]);
    expect(partialSummary.readyCount).toBe(1);
    expect(partialSummary.totalItems).toBe(2);
    expect(partialSummary.overallState).toBe('PARTIAL_READY');
    expect(partialSummary.shouldNotifyPickup).toBe(true);

    const servedStep1 = transitionPrepStatus({
      storeId: 'store-1',
      item: readyStep.updatedItem,
      nextStatus: 'SERVED',
      actorUserId: 'waiter-1',
      nowIso: '2026-12-07T20:11:00.000Z',
      idGenerator: createSeqIdGenerator('t'),
    });
    const readyStep2 = transitionPrepStatus({
      storeId: 'store-1',
      item: item2,
      nextStatus: 'READY',
      actorUserId: 'bar-1',
      nowIso: '2026-12-07T20:11:00.000Z',
      idGenerator: createSeqIdGenerator('t'),
    });
    const servedStep2 = transitionPrepStatus({
      storeId: 'store-1',
      item: readyStep2.updatedItem,
      nextStatus: 'SERVED',
      actorUserId: 'waiter-1',
      nowIso: '2026-12-07T20:12:00.000Z',
      idGenerator: createSeqIdGenerator('t'),
    });

    const servedSummary = deriveOrderKitchenSummary([
      servedStep1.updatedItem,
      servedStep2.updatedItem,
    ]);
    expect(servedSummary.overallState).toBe('SERVED');
    expect(servedSummary.shouldNotifyPickup).toBe(false);
  });
});

describe('buildAllDaySummary', () => {
  it('aggregates active QUEUED/COOKING items per station ignoring combo parent wrappers', () => {
    const items: OrderItemDraft[] = [
      makeItem({
        id: 'combo-parent',
        productId: 'prod-combo',
        variantId: 'var-combo',
        productNameSnapshot: 'Combo 3 Tacos',
        stationId: null,
        prepStatus: 'COOKING',
      }),
      makeItem({
        id: 'tacos-a',
        parentItemId: 'combo-parent',
        productId: 'prod-taco',
        variantId: 'var-taco',
        productNameSnapshot: 'Taco',
        stationId: 'st-plancha',
        quantity: 3,
        prepStatus: 'COOKING',
      }),
      makeItem({
        id: 'tacos-b',
        productId: 'prod-taco',
        variantId: 'var-taco',
        productNameSnapshot: 'Taco',
        stationId: 'st-plancha',
        quantity: 4,
        prepStatus: 'QUEUED',
      }),
      makeItem({
        id: 'agua-a',
        parentItemId: 'combo-parent',
        productId: 'prod-agua',
        variantId: 'var-agua',
        productNameSnapshot: 'Agua Horchata',
        stationId: 'st-barra',
        quantity: 1,
        prepStatus: 'READY', // Already ready -> excluded from active All-Day prep
      }),
    ];

    const planchaAllDay = buildAllDaySummary(items, 'st-plancha');
    expect(planchaAllDay).toHaveLength(1);
    expect(planchaAllDay[0].totalQuantity).toBe(7);
  });
});
