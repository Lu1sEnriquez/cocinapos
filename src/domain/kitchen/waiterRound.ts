import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import type { OrderItemDraft, OrderKitchenSummary } from '@/domain/types';
import { deriveOrderKitchenSummary } from './kds';

export interface HeldCourseGroup {
  courseNumber: number;
  itemCount: number;
  totalQuantity: number;
}

export interface TableStatusCardModel {
  table: SeedDiningTable;
  openOrder: PersistedOrderRecord | null;
  summary: OrderKitchenSummary | null;
  draftItemsCount: number;
  heldCourses: HeldCourseGroup[];
  roundCount: number;
  sinceIso: string | null;
}

export interface ReadyOrderAlert {
  orderId: string;
  displayNumber: string;
  title: string;
  tableId: string | null;
  readyCount: number;
}

function getComboParentIds(items: readonly OrderItemDraft[]): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.parentItemId) {
      ids.add(item.parentItemId);
    }
  }
  return ids;
}

/**
 * Summarizes held items grouped by course number (e.g. T2, T3) for waiter course firing.
 */
export function getHeldCoursesSummary(items: readonly OrderItemDraft[]): HeldCourseGroup[] {
  const comboParentIds = getComboParentIds(items);
  const byCourse = new Map<number, HeldCourseGroup>();

  for (const item of items) {
    if (comboParentIds.has(item.id)) continue;
    if (item.prepStatus !== 'HOLD') continue;

    const existing = byCourse.get(item.courseNumber);
    if (existing) {
      existing.itemCount += 1;
      existing.totalQuantity += item.quantity;
    } else {
      byCourse.set(item.courseNumber, {
        courseNumber: item.courseNumber,
        itemCount: 1,
        totalQuantity: item.quantity,
      });
    }
  }

  return [...byCourse.values()].sort((a, b) => a.courseNumber - b.courseNumber);
}

/**
 * Builds the live table map models pairing each dining table with its active OPEN order.
 */
export function buildWaiterTableModels(
  tables: readonly SeedDiningTable[],
  orders: readonly PersistedOrderRecord[]
): TableStatusCardModel[] {
  const openOrderByTableId = new Map<string, PersistedOrderRecord>();
  for (const order of orders) {
    if (order.status === 'OPEN' && order.tableId && !openOrderByTableId.has(order.tableId)) {
      openOrderByTableId.set(order.tableId, order);
    }
  }

  return [...tables]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((table) => {
      const openOrder = openOrderByTableId.get(table.id) ?? null;
      if (!openOrder) {
        return {
          table,
          openOrder: null,
          summary: null,
          draftItemsCount: 0,
          heldCourses: [],
          roundCount: 0,
          sinceIso: null,
        };
      }

      const summary = deriveOrderKitchenSummary(openOrder.items);
      const draftItemsCount = openOrder.items.filter(
        (i) => i.parentItemId === null && i.prepStatus === 'DRAFT'
      ).length;
      const heldCourses = getHeldCoursesSummary(openOrder.items);
      const roundCount = openOrder.batches.length;
      const sinceIso = openOrder.batches[0]?.sentAt ?? openOrder.createdAt;

      return {
        table,
        openOrder,
        summary,
        draftItemsCount,
        heldCourses,
        roundCount,
        sinceIso,
      };
    });
}

/**
 * Collects open orders that currently have kitchen-ready items awaiting pickup/serving.
 */
export function getReadyOrderAlerts(
  orders: readonly PersistedOrderRecord[],
  tables: readonly SeedDiningTable[]
): ReadyOrderAlert[] {
  const tableNameById = new Map(tables.map((t) => [t.id, t.name]));
  const alerts: ReadyOrderAlert[] = [];

  for (const order of orders) {
    if (order.status !== 'OPEN') continue;
    const summary = deriveOrderKitchenSummary(order.items);
    if (!summary.shouldNotifyPickup || summary.readyCount <= 0) continue;

    const tableTitle = order.tableId ? tableNameById.get(order.tableId) : null;
    const rawName = order.orderName?.trim() ?? '';
    const title =
      tableTitle ||
      (rawName &&
      rawName !== `Mostrador ${order.displayNumber}` &&
      rawName !== `Ticket ${order.displayNumber}`
        ? rawName
        : 'Mostrador');

    alerts.push({
      orderId: order.id,
      displayNumber: order.displayNumber,
      title,
      tableId: order.tableId,
      readyCount: summary.readyCount,
    });
  }

  return alerts;
}
