import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningOption, SeedDiningTable } from '@/data/seed/taqueriaSeed';
import type { OrderItemDraft, PrepStatus } from '@/domain/types';
import { buildDeliveryBoard } from './deliveryBoard';

const DINING_OPTIONS: SeedDiningOption[] = [
  { id: 'do-dine', storeId: 's1', name: 'Comer aquí', code: 'DINE_IN', isDefault: true, sortOrder: 1 },
  { id: 'do-takeout', storeId: 's1', name: 'Para llevar', code: 'TAKEOUT', isDefault: false, sortOrder: 2 },
];

const TABLES: SeedDiningTable[] = [
  { id: 'tbl-1', storeId: 's1', zone: 'Salón', name: 'Mesa 1', capacity: 4, sortOrder: 1 },
];

function makeItem(
  id: string,
  orderId: string,
  prepStatus: PrepStatus,
  readyAt: string | null = null
): OrderItemDraft {
  return {
    id,
    orderId,
    kitchenBatchId: prepStatus === 'DRAFT' ? null : 'batch-1',
    parentItemId: null,
    comboSlotId: null,
    productId: 'p1',
    variantId: 'v1',
    stationId: 'st1',
    productNameSnapshot: 'Taco al Pastor',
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
    fireAt: '2026-12-14T10:00:00.000Z',
    startedAt: '2026-12-14T10:00:00.000Z',
    readyAt,
    servedAt: null,
    notes: null,
    hasAllergy: false,
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    modifiers: [],
  };
}

function makeOrder(overrides: Partial<PersistedOrderRecord> & { id: string; displayNumber: string }): PersistedOrderRecord {
  const { id, displayNumber, ...rest } = overrides;
  return {
    id,
    storeId: 's1',
    deviceId: 'dev-1',
    businessDate: '2026-12-14',
    displayNumber,
    source: 'POS',
    approvalStatus: 'APPROVED',
    status: 'OPEN',
    diningOptionId: 'do-takeout',
    tableId: null,
    customerId: null,
    customerNameSnapshot: null,
    customerPhoneSnapshot: null,
    orderName: `Mostrador ${displayNumber}`,
    subtotalCents: 2500,
    discountCents: 0,
    taxCents: 0,
    tipCents: 0,
    totalCents: 2500,
    paidCents: 0,
    notes: null,
    createdBy: 'u1',
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
    closedAt: null,
    batches: [{ id: 'b1', orderId: id, batchNumber: 1, sentBy: 'u1', sentAt: '2026-12-14T10:00:00.000Z', recallCount: 0 }],
    items: [makeItem(`${id}-i1`, id, 'COOKING')],
    ...rest,
  };
}

describe('buildDeliveryBoard', () => {
  it('includes both OPEN and PAID dispatched orders and excludes unsent drafts, VOIDED, MERGED, and SERVED orders', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({ id: 'o-open', displayNumber: 'A-001', status: 'OPEN', items: [makeItem('i1', 'o-open', 'COOKING')] }),
      makeOrder({ id: 'o-paid', displayNumber: 'A-002', status: 'PAID', items: [makeItem('i2', 'o-paid', 'READY', '2026-12-14T10:05:00.000Z')] }),
      makeOrder({ id: 'o-draft', displayNumber: 'A-003', batches: [], items: [makeItem('i3', 'o-draft', 'DRAFT')] }),
      makeOrder({ id: 'o-void', displayNumber: 'A-004', status: 'VOIDED', items: [makeItem('i4', 'o-void', 'VOIDED')] }),
      makeOrder({ id: 'o-merged', displayNumber: 'A-005', status: 'MERGED', items: [makeItem('i5', 'o-merged', 'COOKING')] }),
      makeOrder({ id: 'o-served', displayNumber: 'A-006', status: 'PAID', items: [makeItem('i6', 'o-served', 'SERVED')] }),
    ];

    const board = buildDeliveryBoard({ orders, diningOptions: DINING_OPTIONS, tables: TABLES });

    expect(board.preparing.map((c) => c.orderId)).toEqual(['o-open']);
    expect(board.ready.map((c) => c.orderId)).toEqual(['o-paid']);
    expect(board.preparing[0]?.label).toBe('Para llevar');
  });

  it('places PARTIAL_READY, COOKING, QUEUED, and HOLD in preparing and only full READY in ready', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-partial',
        displayNumber: 'A-010',
        items: [
          makeItem('i1', 'o-partial', 'READY', '2026-12-14T10:03:00.000Z'),
          makeItem('i2', 'o-partial', 'COOKING'),
        ],
      }),
      makeOrder({ id: 'o-queued', displayNumber: 'A-011', items: [makeItem('i3', 'o-queued', 'QUEUED')] }),
      makeOrder({ id: 'o-hold', displayNumber: 'A-012', items: [makeItem('i4', 'o-hold', 'HOLD')] }),
      makeOrder({
        id: 'o-ready',
        displayNumber: 'A-013',
        items: [
          makeItem('i5', 'o-ready', 'READY', '2026-12-14T10:04:00.000Z'),
          makeItem('i6', 'o-ready', 'SERVED'),
        ],
      }),
    ];

    const board = buildDeliveryBoard({ orders, diningOptions: DINING_OPTIONS, tables: TABLES });

    expect(board.preparing.map((c) => c.orderId)).toEqual(['o-partial', 'o-queued', 'o-hold']);
    expect(board.preparing[0]?.readyCount).toBe(1);
    expect(board.preparing[0]?.totalItems).toBe(2);
    expect(board.ready.map((c) => c.orderId)).toEqual(['o-ready']);
  });

  it('filters PICKUP vs TABLES vs ALL accurately', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-pickup',
        displayNumber: 'A-020',
        tableId: null,
        diningOptionId: 'do-takeout',
        customerNameSnapshot: 'Carlos',
      }),
      makeOrder({
        id: 'o-table',
        displayNumber: 'A-021',
        tableId: 'tbl-1',
        diningOptionId: 'do-dine',
        orderName: 'Mesa 1',
      }),
    ];

    expect(
      buildDeliveryBoard({ orders, diningOptions: DINING_OPTIONS, tables: TABLES, filter: 'ALL' }).preparing.map((c) => c.orderId)
    ).toEqual(['o-pickup', 'o-table']);

    expect(
      buildDeliveryBoard({ orders, diningOptions: DINING_OPTIONS, tables: TABLES, filter: 'PICKUP' }).preparing.map((c) => c.orderId)
    ).toEqual(['o-pickup']);

    expect(
      buildDeliveryBoard({ orders, diningOptions: DINING_OPTIONS, tables: TABLES, filter: 'TABLES' }).preparing.map((c) => c.orderId)
    ).toEqual(['o-table']);
  });

  it('sorts preparing oldest-first and ready newest-ready-first', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'prep-new',
        displayNumber: 'A-031',
        batches: [{ id: 'b2', orderId: 'prep-new', batchNumber: 1, sentBy: 'u1', sentAt: '2026-12-14T10:08:00.000Z', recallCount: 0 }],
        items: [makeItem('i1', 'prep-new', 'COOKING')],
      }),
      makeOrder({
        id: 'prep-old',
        displayNumber: 'A-030',
        batches: [{ id: 'b1', orderId: 'prep-old', batchNumber: 1, sentBy: 'u1', sentAt: '2026-12-14T10:01:00.000Z', recallCount: 0 }],
        items: [makeItem('i2', 'prep-old', 'COOKING')],
      }),
      makeOrder({
        id: 'ready-old',
        displayNumber: 'A-032',
        items: [makeItem('i3', 'ready-old', 'READY', '2026-12-14T10:04:00.000Z')],
      }),
      makeOrder({
        id: 'ready-new',
        displayNumber: 'A-033',
        items: [makeItem('i4', 'ready-new', 'READY', '2026-12-14T10:09:00.000Z')],
      }),
    ];

    const board = buildDeliveryBoard({ orders, diningOptions: DINING_OPTIONS, tables: TABLES });

    expect(board.preparing.map((c) => c.orderId)).toEqual(['prep-old', 'prep-new']);
    expect(board.ready.map((c) => c.orderId)).toEqual(['ready-new', 'ready-old']);
  });
});
