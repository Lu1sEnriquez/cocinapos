import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '../../data/repository';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '../../data/seed/taqueriaSeed';
import type { OrderItemDraft } from '../types';
import {
  buildCancelledOpenOrder,
  buildSwappedTableOrders,
  orderHasSentKitchenItems,
} from './orderTableOps';

function makeItem(overrides: Partial<OrderItemDraft>): OrderItemDraft {
  return {
    id: overrides.id ?? 'item-1',
    orderId: overrides.orderId ?? 'ord-1',
    kitchenBatchId: overrides.kitchenBatchId ?? null,
    parentItemId: overrides.parentItemId ?? null,
    comboSlotId: null,
    productId: TAQUERIA_IDS.prodTaco,
    variantId: TAQUERIA_IDS.varTaco,
    stationId: TAQUERIA_IDS.stationPlancha,
    productNameSnapshot: 'Taco',
    variantNameSnapshot: null,
    seatNumber: 1,
    courseNumber: 1,
    quantity: 1,
    unitPriceCents: 3000,
    allocatedPriceCents: 3000,
    unitCostCents: 0,
    discountCents: 0,
    taxCents: 0,
    totalCents: 3000,
    prepMinutes: 3,
    prepStatus: overrides.prepStatus ?? 'DRAFT',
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
}

function makeOrder(overrides: Partial<PersistedOrderRecord>): PersistedOrderRecord {
  return {
    id: overrides.id ?? 'ord-1',
    storeId: TAQUERIA_IDS.store,
    deviceId: TAQUERIA_IDS.device,
    businessDate: '2026-12-14',
    displayNumber: overrides.displayNumber ?? 'A001',
    source: 'WAITER',
    approvalStatus: 'APPROVED',
    status: 'OPEN',
    diningOptionId: TAQUERIA_IDS.doDineIn,
    tableId: overrides.tableId ?? null,
    orderName: overrides.orderName ?? null,
    subtotalCents: overrides.subtotalCents ?? 3000,
    discountCents: 0,
    taxCents: 0,
    tipCents: 0,
    totalCents: overrides.totalCents ?? 3000,
    paidCents: 0,
    notes: overrides.notes ?? null,
    createdBy: null,
    createdAt: '2026-12-14T12:00:00.000Z',
    updatedAt: '2026-12-14T12:00:00.000Z',
    closedAt: null,
    batches: [],
    items: overrides.items ?? [makeItem({})],
  };
}

describe('orderTableOps', () => {
  const catalog = buildTaqueriaSeedData();
  const [table1, table2] = catalog.tables;

  it('swaps table assignments and updates default table names while preserving custom names', () => {
    const orderA = makeOrder({
      id: 'ord-a',
      tableId: table1.id,
      orderName: table1.name,
    });
    const orderB = makeOrder({
      id: 'ord-b',
      tableId: table2.id,
      orderName: `${table2.name} · Familia López`,
    });

    const { updatedA, updatedB } = buildSwappedTableOrders({
      orderA,
      orderB,
      tables: catalog.tables,
      nowIso: '2026-12-14T12:30:00.000Z',
    });

    expect(updatedA.tableId).toBe(table2.id);
    expect(updatedA.orderName).toBe(table2.name);
    expect(updatedB.tableId).toBe(table1.id);
    expect(updatedB.orderName).toBe(`${table1.name} · Familia López`);
  });

  it('detects whether an open order already has active items sent to kitchen', () => {
    const draftOnly = makeOrder({
      items: [makeItem({ prepStatus: 'DRAFT', kitchenBatchId: null })],
    });
    const sent = makeOrder({
      items: [makeItem({ prepStatus: 'COOKING', kitchenBatchId: 'batch-1' })],
    });
    const sentButVoided = makeOrder({
      items: [makeItem({ prepStatus: 'VOIDED', kitchenBatchId: 'batch-1' })],
    });

    expect(orderHasSentKitchenItems(draftOnly)).toBe(false);
    expect(orderHasSentKitchenItems(sent)).toBe(true);
    expect(orderHasSentKitchenItems(sentButVoided)).toBe(false);
  });

  it('cancels an open order, voids all active items, zeroes totals, and frees the table', () => {
    const open = makeOrder({
      id: 'ord-cancel',
      tableId: table1.id,
      orderName: table1.name,
      subtotalCents: 6000,
      totalCents: 6000,
      items: [
        makeItem({ id: 'i1', prepStatus: 'COOKING', kitchenBatchId: 'b1' }),
        makeItem({ id: 'i2', prepStatus: 'DRAFT', kitchenBatchId: null }),
      ],
    });

    const cancelled = buildCancelledOpenOrder({
      order: open,
      reason: 'Cliente se retiró',
      actorUserId: 'usr-1',
      nowIso: '2026-12-14T12:45:00.000Z',
    });

    expect(cancelled.status).toBe('VOIDED');
    expect(cancelled.tableId).toBeNull();
    expect(cancelled.totalCents).toBe(0);
    expect(cancelled.closedAt).toBe('2026-12-14T12:45:00.000Z');
    expect(cancelled.items.every((i) => i.prepStatus === 'VOIDED')).toBe(true);
    expect(cancelled.items[0].voidReason).toBe('Cliente se retiró');
  });
});
