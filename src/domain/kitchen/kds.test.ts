import { describe, expect, it } from 'vitest';
import {
  buildAllDaySummary,
  buildItemModifierSignature,
  deriveOrderKitchenSummary,
  dispatchKitchenBatch,
  fireCourse,
  formatOfflineDisplayNumber,
  mergeOrAppendDraftItem,
  selectVisibleKdsStationItems,
  transitionPrepStatus,
} from './kds';
import type {
  KitchenBatchDraft,
  OrderItemDraft,
  OrderItemModifierDraft,
} from '../types';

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

function makeMod(overrides: Partial<OrderItemModifierDraft>): OrderItemModifierDraft {
  return {
    id: 'im-1',
    orderItemId: 'item-1',
    parentItemModifierId: null,
    modifierId: 'mod-asada',
    groupNameSnapshot: 'Carne',
    modifierNameSnapshot: 'Asada',
    quantity: 1,
    unitPriceDeltaCents: 0,
    totalPriceDeltaCents: 0,
    costDeltaCents: 300,
    isAllergy: false,
    ...overrides,
  };
}

describe('mergeOrAppendDraftItem', () => {
  it('merges identical DRAFT items even when modifier order differs and scales totals', () => {
    const first = makeItem({
      id: 'item-1',
      quantity: 1,
      unitPriceCents: 3000,
      allocatedPriceCents: 3000,
      totalCents: 3500,
      modifiers: [
        makeMod({ id: 'im-1', modifierId: 'mod-asada', modifierNameSnapshot: 'Asada', unitPriceDeltaCents: 0, totalPriceDeltaCents: 0, costDeltaCents: 200 }),
        makeMod({ id: 'im-2', modifierId: 'mod-queso', modifierNameSnapshot: 'Extra queso', unitPriceDeltaCents: 500, totalPriceDeltaCents: 500, costDeltaCents: 150 }),
      ],
    });
    const second = makeItem({
      id: 'item-2',
      quantity: 2,
      unitPriceCents: 3000,
      allocatedPriceCents: 6000,
      totalCents: 7000,
      modifiers: [
        makeMod({ id: 'im-3', orderItemId: 'item-2', modifierId: 'mod-queso', modifierNameSnapshot: 'Extra queso', unitPriceDeltaCents: 500, totalPriceDeltaCents: 1000, costDeltaCents: 300 }),
        makeMod({ id: 'im-4', orderItemId: 'item-2', modifierId: 'mod-asada', modifierNameSnapshot: 'Asada', unitPriceDeltaCents: 0, totalPriceDeltaCents: 0, costDeltaCents: 400 }),
      ],
    });

    expect(buildItemModifierSignature(first.modifiers)).toBe(
      buildItemModifierSignature(second.modifiers)
    );

    const merged = mergeOrAppendDraftItem([first], second);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('item-1');
    expect(merged[0].quantity).toBe(3);
    expect(merged[0].allocatedPriceCents).toBe(9000);
    expect(merged[0].totalCents).toBe(10500);
    expect(merged[0].modifiers[1].totalPriceDeltaCents).toBe(1500);
    expect(merged[0].modifiers[1].costDeltaCents).toBe(450);
  });

  it('appends separately when seat, notes, modifiers, or prepStatus differ', () => {
    const sentItem = makeItem({ id: 'item-sent', prepStatus: 'COOKING' });
    const seat1Draft = makeItem({ id: 'item-seat1', seatNumber: 1 });
    const diffSeat = makeItem({ id: 'item-seat2', seatNumber: 2 });
    const diffNote = makeItem({ id: 'item-note', seatNumber: 1, notes: 'Sin cebolla' });
    const diffMod = makeItem({
      id: 'item-mod',
      seatNumber: 1,
      modifiers: [makeMod({ modifierId: 'mod-pastor', modifierNameSnapshot: 'Pastor' })],
    });

    let items = mergeOrAppendDraftItem([sentItem], seat1Draft);
    expect(items).toHaveLength(2);

    items = mergeOrAppendDraftItem(items, diffSeat);
    expect(items).toHaveLength(3);

    items = mergeOrAppendDraftItem(items, diffNote);
    expect(items).toHaveLength(4);

    items = mergeOrAppendDraftItem(items, diffMod);
    expect(items).toHaveLength(5);
  });
});

describe('selectVisibleKdsStationItems', () => {
  it('hides READY items from completed earlier rounds while keeping active-round READY items visible', () => {
    const items: OrderItemDraft[] = [
      makeItem({
        id: 'r1-done',
        kitchenBatchId: 'batch-1',
        prepStatus: 'READY',
        stationId: 'st-plancha',
      }),
      makeItem({
        id: 'r2-done',
        kitchenBatchId: 'batch-2',
        prepStatus: 'READY',
        stationId: 'st-plancha',
      }),
      makeItem({
        id: 'r2-cooking',
        kitchenBatchId: 'batch-2',
        prepStatus: 'COOKING',
        stationId: 'st-plancha',
      }),
    ];

    const visible = selectVisibleKdsStationItems(items, 'st-plancha');
    expect(visible.hasActiveWork).toBe(true);
    expect(visible.activeBatchIds).toEqual(['batch-2']);
    expect(visible.stationItems.map((i) => i.id)).toEqual(['r2-done', 'r2-cooking']);
  });

  it('returns no active work once every item in all batches is READY', () => {
    const items: OrderItemDraft[] = [
      makeItem({
        id: 'r1-done',
        kitchenBatchId: 'batch-1',
        prepStatus: 'READY',
        stationId: 'st-plancha',
      }),
      makeItem({
        id: 'r2-done',
        kitchenBatchId: 'batch-2',
        prepStatus: 'READY',
        stationId: 'st-plancha',
      }),
    ];

    const visible = selectVisibleKdsStationItems(items, 'st-plancha');
    expect(visible.hasActiveWork).toBe(false);
    expect(visible.stationItems).toEqual([]);
  });

  it('bypasses KDS for standalone non-kitchen items (stationId: null, e.g. delivery fee)', () => {
    const items = [
      makeItem({
        id: 'taco-1',
        stationId: 'st-plancha',
        prepStatus: 'DRAFT',
        productNameSnapshot: 'Taco',
      }),
      makeItem({
        id: 'envio-1',
        stationId: null,
        prepStatus: 'DRAFT',
        productNameSnapshot: 'Envío a domicilio',
        unitPriceCents: 3500,
        totalCents: 3500,
      }),
    ];

    const dispatched = dispatchKitchenBatch({
      storeId: 'store-1',
      orderId: 'ord-1',
      items,
      existingBatches: [],
      kdsMode: 'ONE_TAP',
      actorUserId: 'user-1',
      nowIso: '2026-12-17T20:00:00.000Z',
      idGenerator: () => 'gen-id',
    });

    const envio = dispatched.updatedItems.find((i) => i.id === 'envio-1');
    const taco = dispatched.updatedItems.find((i) => i.id === 'taco-1');
    expect(envio?.prepStatus).toBe('SERVED');
    expect(taco?.prepStatus).toBe('COOKING');

    const visibleAll = selectVisibleKdsStationItems(dispatched.updatedItems, null);
    expect(visibleAll.stationItems.map((i) => i.id)).toEqual(['taco-1']);
  });
});
