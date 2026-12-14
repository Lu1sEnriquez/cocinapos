import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningOption, SeedDiningTable } from '@/data/seed/taqueriaSeed';
import type { OrderKitchenOverallState } from '@/domain/types';
import { deriveOrderKitchenSummary } from './kds';

export type DeliveryChannelFilter = 'ALL' | 'PICKUP' | 'TABLES';

export interface DeliveryBoardCard {
  orderId: string;
  displayNumber: string;
  label: string;
  channelLabel: string;
  isTableOrder: boolean;
  overallState: OrderKitchenOverallState;
  totalItems: number;
  readyCount: number;
  cookingCount: number;
  sentAt: string;
  latestReadyAt: string | null;
}

export interface DeliveryBoardState {
  preparing: DeliveryBoardCard[];
  ready: DeliveryBoardCard[];
}

function resolveDisplayLabel(
  order: PersistedOrderRecord,
  table: SeedDiningTable | null,
  diningOpt: SeedDiningOption | null
): string {
  const raw = order.orderName?.trim() ?? '';
  const isRedundantDefault =
    raw.length === 0 ||
    raw === `Mostrador ${order.displayNumber}` ||
    raw === `Ticket ${order.displayNumber}` ||
    raw === `Pedido ${order.displayNumber}`;

  if (!isRedundantDefault) {
    return raw;
  }
  return table?.name ?? order.customerNameSnapshot ?? diningOpt?.name ?? 'Mostrador';
}

function resolveLatestReadyAt(order: PersistedOrderRecord): string | null {
  let latest: string | null = null;
  for (const item of order.items) {
    if (item.prepStatus === 'VOIDED' || !item.readyAt) continue;
    if (!latest || item.readyAt > latest) {
      latest = item.readyAt;
    }
  }
  return latest;
}

/**
 * Classifies kitchen-dispatched orders into "Preparing" and "Ready for Pickup"
 * columns for the counter / TV delivery display board.
 */
export function buildDeliveryBoard(params: {
  orders: readonly PersistedOrderRecord[];
  diningOptions: readonly SeedDiningOption[];
  tables: readonly SeedDiningTable[];
  filter?: DeliveryChannelFilter;
}): DeliveryBoardState {
  const { orders, diningOptions, tables, filter = 'ALL' } = params;
  const tablesById = new Map(tables.map((t) => [t.id, t]));
  const diningById = new Map(diningOptions.map((d) => [d.id, d]));

  const preparing: DeliveryBoardCard[] = [];
  const ready: DeliveryBoardCard[] = [];

  for (const order of orders) {
    if (order.status === 'VOIDED' || order.status === 'MERGED') continue;
    if (order.batches.length === 0) continue;

    const table = order.tableId ? (tablesById.get(order.tableId) ?? null) : null;
    const diningOpt = order.diningOptionId
      ? (diningById.get(order.diningOptionId) ?? null)
      : null;
    const isTableOrder = order.tableId !== null;

    if (filter === 'PICKUP' && isTableOrder) continue;
    if (filter === 'TABLES' && !isTableOrder) continue;

    const summary = deriveOrderKitchenSummary(order.items);
    if (
      summary.totalItems === 0 ||
      summary.overallState === 'DRAFT' ||
      summary.overallState === 'SERVED'
    ) {
      continue;
    }

    const card: DeliveryBoardCard = {
      orderId: order.id,
      displayNumber: order.displayNumber,
      label: resolveDisplayLabel(order, table, diningOpt),
      channelLabel: table ? table.name : (diningOpt?.name ?? 'Mostrador'),
      isTableOrder,
      overallState: summary.overallState,
      totalItems: summary.totalItems,
      readyCount: summary.readyCount,
      cookingCount: summary.cookingCount + summary.queuedCount,
      sentAt: order.batches[0]?.sentAt ?? order.createdAt,
      latestReadyAt: resolveLatestReadyAt(order),
    };

    if (summary.overallState === 'READY') {
      ready.push(card);
    } else if (
      summary.overallState === 'HOLD' ||
      summary.overallState === 'QUEUED' ||
      summary.overallState === 'COOKING' ||
      summary.overallState === 'PARTIAL_READY'
    ) {
      preparing.push(card);
    }
  }

  preparing.sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  ready.sort((a, b) => {
    const aKey = a.latestReadyAt ?? a.sentAt;
    const bKey = b.latestReadyAt ?? b.sentAt;
    return bKey.localeCompare(aKey);
  });

  return { preparing, ready };
}
