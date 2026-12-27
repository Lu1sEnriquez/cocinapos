import { describe, expect, it } from 'vitest';
import type {
  OrderItemDraft,
  OrderKitchenOverallState,
  OrderKitchenSummary,
} from '../types';
import { deriveOrderKitchenSummary } from './kds';
import {
  deriveOrderSemaphoreStage,
  getNextSemaphoreStage,
  ORDER_SEMAPHORE_META,
  ORDER_SEMAPHORE_STAGES,
  transitionOrderItemsToSemaphoreStage,
} from './orderSemaphore';

function createSeqIdGenerator(prefix = 'sem') {
  let seq = 0;
  return () => `${prefix}-${++seq}`;
}

function makeItem(overrides: Partial<OrderItemDraft>): OrderItemDraft {
  return {
    id: 'item-1',
    orderId: 'ord-1',
    kitchenBatchId: 'batch-1',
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
    prepStatus: 'QUEUED',
    fireAt: '2026-12-27T18:00:00.000Z',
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

function makeSummary(
  overallState: OrderKitchenOverallState,
  totalItems = 2
): OrderKitchenSummary {
  return {
    totalItems,
    holdCount: overallState === 'HOLD' ? totalItems : 0,
    queuedCount: overallState === 'QUEUED' ? totalItems : 0,
    cookingCount: overallState === 'COOKING' ? totalItems : 0,
    readyCount: overallState === 'READY' || overallState === 'PARTIAL_READY' ? 1 : 0,
    servedCount: overallState === 'SERVED' ? totalItems : 0,
    voidedCount: 0,
    overallState,
    shouldNotifyPickup: overallState === 'READY' || overallState === 'PARTIAL_READY',
  };
}

describe('orderSemaphore metadata & stage progression', () => {
  it('defines all 4 stages in order with metadata', () => {
    expect(ORDER_SEMAPHORE_STAGES).toEqual([
      'PENDING',
      'PREPARING',
      'READY',
      'DELIVERED',
    ]);
    expect(ORDER_SEMAPHORE_META.PENDING.nextLabel).toBe('Iniciar');
    expect(ORDER_SEMAPHORE_META.PREPARING.nextLabel).toBe('Marcar listo');
    expect(ORDER_SEMAPHORE_META.READY.nextLabel).toBe('Entregar');
    expect(ORDER_SEMAPHORE_META.DELIVERED.nextLabel).toBeNull();
  });

  it('progresses stages via getNextSemaphoreStage', () => {
    expect(getNextSemaphoreStage('PENDING')).toBe('PREPARING');
    expect(getNextSemaphoreStage('PREPARING')).toBe('READY');
    expect(getNextSemaphoreStage('READY')).toBe('DELIVERED');
    expect(getNextSemaphoreStage('DELIVERED')).toBeNull();
  });
});

describe('deriveOrderSemaphoreStage', () => {
  it('maps every OrderKitchenOverallState accurately', () => {
    expect(deriveOrderSemaphoreStage(makeSummary('DRAFT', 0))).toBeNull();
    expect(deriveOrderSemaphoreStage(makeSummary('DRAFT', 2))).toBeNull();
    expect(deriveOrderSemaphoreStage(makeSummary('QUEUED', 0))).toBeNull();
    expect(deriveOrderSemaphoreStage(makeSummary('HOLD', 2))).toBe('PENDING');
    expect(deriveOrderSemaphoreStage(makeSummary('QUEUED', 2))).toBe('PENDING');
    expect(deriveOrderSemaphoreStage(makeSummary('COOKING', 2))).toBe('PREPARING');
    expect(deriveOrderSemaphoreStage(makeSummary('PARTIAL_READY', 2))).toBe('PREPARING');
    expect(deriveOrderSemaphoreStage(makeSummary('READY', 2))).toBe('READY');
    expect(deriveOrderSemaphoreStage(makeSummary('SERVED', 2))).toBe('DELIVERED');
  });
});

describe('transitionOrderItemsToSemaphoreStage', () => {
  const nowIso = '2026-12-27T19:00:00.000Z';

  it('transitions step-by-step PENDING -> PREPARING -> READY -> DELIVERED', () => {
    const initial = [
      makeItem({ id: 'i1', prepStatus: 'QUEUED' }),
      makeItem({ id: 'i2', prepStatus: 'HOLD', courseNumber: 2 }),
    ];

    const step1 = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items: initial,
      targetStage: 'PREPARING',
      actorUserId: 'user-1',
      nowIso,
      idGenerator: createSeqIdGenerator('s1'),
    });
    expect(step1.changedCount).toBe(2);
    expect(step1.events.map((e) => e.eventType)).toEqual(['STARTED', 'STARTED']);
    expect(step1.updatedItems.every((i) => i.prepStatus === 'COOKING')).toBe(true);
    expect(step1.updatedItems.every((i) => i.startedAt === nowIso)).toBe(true);
    expect(
      deriveOrderSemaphoreStage(deriveOrderKitchenSummary(step1.updatedItems))
    ).toBe('PREPARING');

    const step2 = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items: step1.updatedItems,
      targetStage: 'READY',
      actorUserId: 'user-1',
      nowIso: '2026-12-27T19:05:00.000Z',
      idGenerator: createSeqIdGenerator('s2'),
    });
    expect(step2.changedCount).toBe(2);
    expect(step2.events.map((e) => e.eventType)).toEqual(['READY', 'READY']);
    expect(step2.updatedItems.every((i) => i.prepStatus === 'READY')).toBe(true);
    expect(
      deriveOrderSemaphoreStage(deriveOrderKitchenSummary(step2.updatedItems))
    ).toBe('READY');

    const step3 = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items: step2.updatedItems,
      targetStage: 'DELIVERED',
      actorUserId: 'user-1',
      nowIso: '2026-12-27T19:10:00.000Z',
      idGenerator: createSeqIdGenerator('s3'),
    });
    expect(step3.changedCount).toBe(2);
    expect(step3.events.map((e) => e.eventType)).toEqual(['SERVED', 'SERVED']);
    expect(step3.updatedItems.every((i) => i.prepStatus === 'SERVED')).toBe(true);
    expect(
      deriveOrderSemaphoreStage(deriveOrderKitchenSummary(step3.updatedItems))
    ).toBe('DELIVERED');
  });

  it('supports direct jump PENDING -> DELIVERED emitting intermediate valid KDS events', () => {
    const items = [
      makeItem({ id: 'i-hold', prepStatus: 'HOLD' }),
      makeItem({ id: 'i-queued', prepStatus: 'QUEUED' }),
    ];

    const res = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items,
      targetStage: 'DELIVERED',
      actorUserId: 'user-1',
      nowIso,
      idGenerator: createSeqIdGenerator('jump'),
    });

    expect(res.changedCount).toBe(2);
    expect(res.updatedItems.every((i) => i.prepStatus === 'SERVED')).toBe(true);
    // HOLD -> COOKING -> READY -> SERVED (3 events), QUEUED -> READY -> SERVED (2 events)
    expect(res.events.map((e) => `${e.orderItemId}:${e.eventType}`)).toEqual([
      'i-hold:STARTED',
      'i-hold:READY',
      'i-hold:SERVED',
      'i-queued:READY',
      'i-queued:SERVED',
    ]);
    expect(res.updatedItems[0].startedAt).toBe(nowIso);
    expect(res.updatedItems[0].readyAt).toBe(nowIso);
    expect(res.updatedItems[0].servedAt).toBe(nowIso);
  });

  it('supports recall READY -> PREPARING emitting RECALLED event', () => {
    const items = [
      makeItem({
        id: 'i-ready',
        prepStatus: 'READY',
        startedAt: '2026-12-27T18:50:00.000Z',
        readyAt: '2026-12-27T18:55:00.000Z',
      }),
    ];

    const res = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items,
      targetStage: 'PREPARING',
      actorUserId: 'user-1',
      nowIso,
      idGenerator: createSeqIdGenerator('rec'),
    });

    expect(res.changedCount).toBe(1);
    expect(res.updatedItems[0].prepStatus).toBe('COOKING');
    expect(res.events).toHaveLength(1);
    expect(res.events[0].eventType).toBe('RECALLED');
  });

  it('skips VOIDED, DRAFT, non-kitchen (stationId=null), and combo-parent items', () => {
    const items = [
      makeItem({ id: 'combo-parent', prepStatus: 'QUEUED' }),
      makeItem({
        id: 'combo-child',
        parentItemId: 'combo-parent',
        prepStatus: 'QUEUED',
      }),
      makeItem({ id: 'voided-item', prepStatus: 'VOIDED' }),
      makeItem({ id: 'draft-item', prepStatus: 'DRAFT', kitchenBatchId: null }),
      makeItem({
        id: 'delivery-fee',
        stationId: null,
        prepStatus: 'SERVED',
      }),
    ];

    const res = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items,
      targetStage: 'READY',
      actorUserId: 'user-1',
      nowIso,
      idGenerator: createSeqIdGenerator('skip'),
    });

    expect(res.changedCount).toBe(1);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].orderItemId).toBe('combo-child');

    const byId = new Map(res.updatedItems.map((i) => [i.id, i]));
    expect(byId.get('combo-parent')?.prepStatus).toBe('QUEUED');
    expect(byId.get('combo-child')?.prepStatus).toBe('READY');
    expect(byId.get('voided-item')?.prepStatus).toBe('VOIDED');
    expect(byId.get('draft-item')?.prepStatus).toBe('DRAFT');
    expect(byId.get('delivery-fee')?.prepStatus).toBe('SERVED');
  });

  it('handles target PENDING by only firing HOLD -> QUEUED and leaving others untouched', () => {
    const items = [
      makeItem({ id: 'i-hold', prepStatus: 'HOLD' }),
      makeItem({ id: 'i-queued', prepStatus: 'QUEUED' }),
      makeItem({ id: 'i-cooking', prepStatus: 'COOKING' }),
    ];

    const res = transitionOrderItemsToSemaphoreStage({
      storeId: 'store-1',
      items,
      targetStage: 'PENDING',
      actorUserId: 'user-1',
      nowIso,
      idGenerator: createSeqIdGenerator('pend'),
    });

    expect(res.changedCount).toBe(1);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].orderItemId).toBe('i-hold');
    expect(res.events[0].eventType).toBe('FIRED');
    expect(res.updatedItems[0].prepStatus).toBe('QUEUED');
    expect(res.updatedItems[1].prepStatus).toBe('QUEUED');
    expect(res.updatedItems[2].prepStatus).toBe('COOKING');
  });
});
