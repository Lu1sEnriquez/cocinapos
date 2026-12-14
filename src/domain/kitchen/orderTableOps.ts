import type { PersistedOrderRecord } from '../../data/repository';
import type { SeedDiningTable } from '../../data/seed/taqueriaSeed';

function resolveTableSwapOrderName(
  order: PersistedOrderRecord,
  previousTable: SeedDiningTable | undefined,
  nextTable: SeedDiningTable | undefined
): string | null {
  const nextTableName = nextTable?.name ?? order.orderName;
  if (!order.orderName || !previousTable) {
    return nextTableName;
  }
  const trimmed = order.orderName.trim();
  if (trimmed === previousTable.name.trim()) {
    return nextTableName;
  }
  if (trimmed.startsWith(`${previousTable.name.trim()} · `)) {
    const suffix = trimmed.slice(previousTable.name.trim().length);
    return `${nextTableName}${suffix}`;
  }
  return order.orderName;
}

/**
 * Produces the updated pair of open orders after swapping their assigned dining tables.
 */
export function buildSwappedTableOrders(params: {
  orderA: PersistedOrderRecord;
  orderB: PersistedOrderRecord;
  tables: readonly SeedDiningTable[];
  nowIso: string;
}): { updatedA: PersistedOrderRecord; updatedB: PersistedOrderRecord } {
  const { orderA, orderB, tables, nowIso } = params;
  const tableA = tables.find((t) => t.id === orderA.tableId);
  const tableB = tables.find((t) => t.id === orderB.tableId);

  const updatedA: PersistedOrderRecord = {
    ...orderA,
    tableId: orderB.tableId,
    orderName: resolveTableSwapOrderName(orderA, tableA, tableB),
    updatedAt: nowIso,
  };

  const updatedB: PersistedOrderRecord = {
    ...orderB,
    tableId: orderA.tableId,
    orderName: resolveTableSwapOrderName(orderB, tableB, tableA),
    updatedAt: nowIso,
  };

  return { updatedA, updatedB };
}

/**
 * Returns whether cancelling an open order requires manager authorization
 * (true when at least one active item was already sent to the kitchen).
 */
export function orderHasSentKitchenItems(order: PersistedOrderRecord): boolean {
  return order.items.some(
    (item) =>
      item.prepStatus !== 'DRAFT' &&
      item.prepStatus !== 'VOIDED' &&
      item.kitchenBatchId !== null
  );
}

/**
 * Cancels an entire open order, voiding all remaining active items and releasing its table.
 */
export function buildCancelledOpenOrder(params: {
  order: PersistedOrderRecord;
  reason: string;
  actorUserId: string | null;
  nowIso: string;
}): PersistedOrderRecord {
  const { order, reason, actorUserId, nowIso } = params;
  const cleanReason = reason.trim() || 'Cuenta cancelada';

  const updatedItems = order.items.map((item) => {
    if (item.prepStatus === 'VOIDED') {
      return item;
    }
    return {
      ...item,
      prepStatus: 'VOIDED' as const,
      voidReason: cleanReason,
      voidedBy: actorUserId,
      voidedAt: nowIso,
    };
  });

  return {
    ...order,
    status: 'VOIDED',
    tableId: null,
    subtotalCents: 0,
    discountCents: 0,
    taxCents: 0,
    tipCents: 0,
    totalCents: 0,
    items: updatedItems,
    notes: order.notes
      ? `${order.notes} · Cancelado: ${cleanReason}`
      : `Cancelado: ${cleanReason}`,
    closedAt: nowIso,
    updatedAt: nowIso,
  };
}
