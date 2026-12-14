import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import type { OrderItemDraft, PrepStatus } from '@/domain/types';
import {
  buildWaiterTableModels,
  getHeldCoursesSummary,
  getReadyOrderAlerts,
} from './waiterRound';

const TABLES: SeedDiningTable[] = [
  { id: 't2', storeId: 's1', zone: 'Terraza', name: 'Mesa 2', capacity: 4, sortOrder: 2 },
  { id: 't1', storeId: 's1', zone: 'Salón', name: 'Mesa 1', capacity: 4, sortOrder: 1 },
];

function makeItem(
  overrides: Partial<OrderItemDraft> & { id: string; orderId: string; prepStatus: PrepStatus }
): OrderItemDraft {
  const { id, orderId, prepStatus, ...rest } = overrides;
  return {
    id,
    orderId,
    kitchenBatchId: prepStatus === 'DRAFT' ? null : 'b1',
    parentItemId: null,
    comboSlotId: null,
    productId: 'p1',
    variantId: 'v1',
    stationId: 'st1',
    productNameSnapshot: 'Taco',
    variantNameSnapshot: null,
    seatNumber: 1,
    courseNumber: 1,
    quantity: 1,
    unitPriceCents: 2500,
    allocatedPriceCents: 2500,
    unitCostCents: 800,
    discountCents: 0,
    taxCents: 0,
    totalCents: 2500,
    prepMinutes: 5,
    prepStatus,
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
    ...rest,
  };
}

function makeOrder(
  overrides: Partial<PersistedOrderRecord> & { id: string; displayNumber: string }
): PersistedOrderRecord {
  const { id, displayNumber, ...rest } = overrides;
  return {
    id,
    storeId: 's1',
    deviceId: 'd1',
    businessDate: '2026-12-14',
    displayNumber,
    source: 'WAITER',
    approvalStatus: 'APPROVED',
    status: 'OPEN',
    diningOptionId: 'do-1',
    tableId: null,
    customerId: null,
    customerNameSnapshot: null,
    customerPhoneSnapshot: null,
    orderName: null,
    subtotalCents: 5000,
    discountCents: 0,
    taxCents: 0,
    tipCents: 0,
    totalCents: 5000,
    paidCents: 0,
    notes: null,
    createdBy: 'u1',
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
    closedAt: null,
    batches: [{ id: 'b1', orderId: id, batchNumber: 1, sentBy: 'u1', sentAt: '2026-12-14T10:02:00.000Z', recallCount: 0 }],
    items: [],
    ...rest,
  };
}

describe('waiterRound helpers', () => {
  it('groups held items by courseNumber and ignores combo parent wrappers', () => {
    const items: OrderItemDraft[] = [
      makeItem({ id: 'combo-p', orderId: 'o1', prepStatus: 'HOLD', courseNumber: 2, quantity: 1 }),
      makeItem({ id: 'combo-c1', orderId: 'o1', parentItemId: 'combo-p', prepStatus: 'HOLD', courseNumber: 2, quantity: 3 }),
      makeItem({ id: 'combo-c2', orderId: 'o1', parentItemId: 'combo-p', prepStatus: 'HOLD', courseNumber: 2, quantity: 1 }),
      makeItem({ id: 'postre', orderId: 'o1', prepStatus: 'HOLD', courseNumber: 3, quantity: 2 }),
      makeItem({ id: 'taco-cooking', orderId: 'o1', prepStatus: 'COOKING', courseNumber: 1, quantity: 4 }),
    ];

    expect(getHeldCoursesSummary(items)).toEqual([
      { courseNumber: 2, itemCount: 2, totalQuantity: 4 },
      { courseNumber: 3, itemCount: 1, totalQuantity: 2 },
    ]);
  });

  it('builds table models sorted by sortOrder with occupancy, draft count, and held courses', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-t2',
        displayNumber: 'A-002',
        tableId: 't2',
        orderName: 'Mesa 2',
        items: [
          makeItem({ id: 'i1', orderId: 'o-t2', prepStatus: 'DRAFT', courseNumber: 1 }),
          makeItem({ id: 'i2', orderId: 'o-t2', prepStatus: 'HOLD', courseNumber: 2, quantity: 2 }),
          makeItem({ id: 'i3', orderId: 'o-t2', prepStatus: 'READY', courseNumber: 1 }),
        ],
      }),
    ];

    const models = buildWaiterTableModels(TABLES, orders);
    expect(models.map((m) => m.table.id)).toEqual(['t1', 't2']);
    expect(models[0]?.openOrder).toBeNull();
    expect(models[1]?.openOrder?.id).toBe('o-t2');
    expect(models[1]?.draftItemsCount).toBe(1);
    expect(models[1]?.roundCount).toBe(1);
    expect(models[1]?.heldCourses).toEqual([{ courseNumber: 2, itemCount: 1, totalQuantity: 2 }]);
    expect(models[1]?.summary?.readyCount).toBe(1);
  });

  it('extracts ready alerts only for OPEN orders with ready kitchen items', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-ready-table',
        displayNumber: 'A-010',
        tableId: 't1',
        items: [makeItem({ id: 'i1', orderId: 'o-ready-table', prepStatus: 'READY' })],
      }),
      makeOrder({
        id: 'o-ready-paid',
        displayNumber: 'A-011',
        status: 'PAID',
        items: [makeItem({ id: 'i2', orderId: 'o-ready-paid', prepStatus: 'READY' })],
      }),
      makeOrder({
        id: 'o-cooking',
        displayNumber: 'A-012',
        tableId: 't2',
        items: [makeItem({ id: 'i3', orderId: 'o-cooking', prepStatus: 'COOKING' })],
      }),
    ];

    expect(getReadyOrderAlerts(orders, TABLES)).toEqual([
      {
        orderId: 'o-ready-table',
        displayNumber: 'A-010',
        title: 'Mesa 1',
        tableId: 't1',
        readyCount: 1,
      },
    ]);
  });
});
