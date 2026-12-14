import type { PersistedOrderRecord } from '../../data/repository';
import type { TaqueriaCatalogSnapshot } from '../../data/seed/taqueriaSeed';
import type { RefundRecord } from '../../store/usePosStore';
import type { ThermalTicketPaymentInfo } from '../printing/escpos';
import type { ShiftRecord } from '../shifts/shift';

export type SalesReportRange = 'TODAY' | 'LAST_7_DAYS' | 'ALL';
export type PaymentMethodBucketType = 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
export type SalesChannelKey = 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';

export interface PaymentMethodBreakdown {
  methodType: PaymentMethodBucketType;
  label: string;
  amountCents: number;
  ordersCount: number;
  sharePercent: number;
}

export interface ChannelSalesBreakdown {
  channelKey: SalesChannelKey;
  label: string;
  amountCents: number;
  ordersCount: number;
  sharePercent: number;
}

export interface TopProductRow {
  productId: string;
  productName: string;
  isCombo: boolean;
  quantitySold: number;
  revenueCents: number;
}

export interface HourlySalesBucket {
  hour: number;
  label: string;
  ordersCount: number;
  salesCents: number;
}

export interface SalesReportSummary {
  range: SalesReportRange;
  referenceBusinessDate: string;
  grossSalesCents: number;
  discountsCents: number;
  refundsCents: number;
  netSalesCents: number;
  tipsCents: number;
  totalCollectedCents: number;
  paidOrdersCount: number;
  voidedOrdersCount: number;
  averageTicketCents: number;
  byPaymentMethod: PaymentMethodBreakdown[];
  byChannel: ChannelSalesBreakdown[];
  topProducts: TopProductRow[];
  peakHours: HourlySalesBucket[];
}

export interface BuildSalesReportInput {
  orders: readonly PersistedOrderRecord[];
  refunds: readonly RefundRecord[];
  catalog: TaqueriaCatalogSnapshot | null;
  shifts: readonly ShiftRecord[];
  paymentInfoByOrderId: Readonly<Record<string, ThermalTicketPaymentInfo>>;
  range: SalesReportRange;
  referenceBusinessDate: string;
}

const PAYMENT_LABELS: Record<PaymentMethodBucketType, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  OTHER: 'Otro',
};

const CHANNEL_LABELS: Record<SalesChannelKey, string> = {
  DINE_IN: 'Comer aquí / Mesas',
  TAKEOUT: 'Para llevar',
  DELIVERY: 'Domicilio',
};

/**
 * Subtracts a whole number of days from a `YYYY-MM-DD` date string using UTC
 * calendar arithmetic so DST changes never shift the date boundary.
 */
function subtractDaysFromIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const utc = new Date(Date.UTC(year, month - 1, day - days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isBusinessDateInRange(
  businessDate: string,
  range: SalesReportRange,
  referenceBusinessDate: string
): boolean {
  if (range === 'ALL') return true;
  if (range === 'TODAY') return businessDate === referenceBusinessDate;
  const startDate = subtractDaysFromIsoDate(referenceBusinessDate, 6);
  return businessDate >= startDate && businessDate <= referenceBusinessDate;
}

function inferFallbackPaymentType(
  order: PersistedOrderRecord,
  paymentInfoByOrderId: Readonly<Record<string, ThermalTicketPaymentInfo>>,
  catalog: TaqueriaCatalogSnapshot | null
): PaymentMethodBucketType {
  const info = paymentInfoByOrderId[order.id];
  if (!info?.methodName) {
    return 'CASH';
  }
  const normalized = info.methodName.trim().toLowerCase();
  const matchedCatalog = catalog?.paymentMethods.find(
    (m) => m.name.trim().toLowerCase() === normalized
  );
  if (matchedCatalog) {
    return matchedCatalog.methodType;
  }
  if (normalized.includes('tarjeta') || normalized.includes('card')) {
    return 'CARD';
  }
  if (normalized.includes('transfer')) {
    return 'TRANSFER';
  }
  if (normalized.includes('efectivo') || normalized.includes('cash')) {
    return 'CASH';
  }
  return 'OTHER';
}

function classifyOrderChannel(
  order: PersistedOrderRecord,
  catalog: TaqueriaCatalogSnapshot | null
): SalesChannelKey {
  const diningOpt = catalog?.diningOptions.find(
    (d) => d.id === order.diningOptionId
  );
  if (diningOpt?.code === 'DELIVERY') {
    return 'DELIVERY';
  }
  if (diningOpt?.code === 'TAKEOUT' && order.tableId === null) {
    return 'TAKEOUT';
  }
  return 'DINE_IN';
}

function computeSharePercent(partCents: number, totalCents: number): number {
  if (totalCents <= 0 || partCents <= 0) return 0;
  return Math.round((partCents / totalCents) * 100);
}

/**
 * Computes daily/period POS sales analytics directly from persisted orders,
 * refunds, shifts, and catalog snapshots.
 */
export function buildSalesReport(input: BuildSalesReportInput): SalesReportSummary {
  const {
    orders,
    refunds,
    catalog,
    shifts,
    paymentInfoByOrderId,
    range,
    referenceBusinessDate,
  } = input;

  const filteredOrders = orders.filter((o) =>
    isBusinessDateInRange(o.businessDate, range, referenceBusinessDate)
  );
  const paidOrders = filteredOrders.filter((o) => o.status === 'PAID');
  const voidedOrdersCount = filteredOrders.filter(
    (o) => o.status === 'VOIDED'
  ).length;

  const paidOrderIds = new Set(paidOrders.map((o) => o.id));
  const refundsByOrderId = new Map<string, number>();
  for (const refund of refunds) {
    if (!paidOrderIds.has(refund.orderId)) continue;
    const prev = refundsByOrderId.get(refund.orderId) ?? 0;
    refundsByOrderId.set(refund.orderId, prev + Math.max(0, refund.amountCents));
  }

  let grossSalesCents = 0;
  let discountsCents = 0;
  let refundsCents = 0;
  let tipsCents = 0;

  for (const order of paidOrders) {
    grossSalesCents += Math.max(0, order.subtotalCents);
    discountsCents += Math.max(0, order.discountCents);
    refundsCents += refundsByOrderId.get(order.id) ?? 0;
    tipsCents += Math.max(0, order.tipCents);
  }

  const netSalesCents = Math.max(
    0,
    grossSalesCents - discountsCents - refundsCents
  );
  const totalCollectedCents = netSalesCents + tipsCents;
  const paidOrdersCount = paidOrders.length;
  const averageTicketCents =
    paidOrdersCount > 0 ? Math.round(netSalesCents / paidOrdersCount) : 0;

  // Payment method breakdown
  const methodTotals: Record<PaymentMethodBucketType, number> = {
    CASH: 0,
    CARD: 0,
    TRANSFER: 0,
    OTHER: 0,
  };
  const methodOrders: Record<PaymentMethodBucketType, Set<string>> = {
    CASH: new Set(),
    CARD: new Set(),
    TRANSFER: new Set(),
    OTHER: new Set(),
  };
  const coveredOrderIds = new Set<string>();

  for (const shift of shifts) {
    for (const entry of shift.payments) {
      if (!paidOrderIds.has(entry.orderId)) continue;
      const bucket = entry.methodType;
      methodTotals[bucket] += Math.max(0, entry.amountCents);
      methodOrders[bucket].add(entry.orderId);
      coveredOrderIds.add(entry.orderId);
    }
  }

  for (const order of paidOrders) {
    if (coveredOrderIds.has(order.id)) continue;
    const bucket = inferFallbackPaymentType(order, paymentInfoByOrderId, catalog);
    const collected =
      order.paidCents > 0 ? order.paidCents : Math.max(0, order.totalCents);
    methodTotals[bucket] += Math.max(0, collected);
    methodOrders[bucket].add(order.id);
  }

  const totalMethodCollected =
    methodTotals.CASH +
    methodTotals.CARD +
    methodTotals.TRANSFER +
    methodTotals.OTHER;

  const basePaymentTypes: PaymentMethodBucketType[] = ['CASH', 'CARD', 'TRANSFER'];
  if (methodTotals.OTHER > 0 || methodOrders.OTHER.size > 0) {
    basePaymentTypes.push('OTHER');
  }

  const byPaymentMethod: PaymentMethodBreakdown[] = basePaymentTypes.map(
    (methodType) => ({
      methodType,
      label: PAYMENT_LABELS[methodType],
      amountCents: methodTotals[methodType],
      ordersCount: methodOrders[methodType].size,
      sharePercent: computeSharePercent(
        methodTotals[methodType],
        totalMethodCollected
      ),
    })
  );

  // Channel breakdown
  const channelTotals: Record<SalesChannelKey, number> = {
    DINE_IN: 0,
    TAKEOUT: 0,
    DELIVERY: 0,
  };
  const channelOrders: Record<SalesChannelKey, number> = {
    DINE_IN: 0,
    TAKEOUT: 0,
    DELIVERY: 0,
  };

  for (const order of paidOrders) {
    const channel = classifyOrderChannel(order, catalog);
    const orderNetCents = Math.max(
      0,
      order.subtotalCents -
        order.discountCents -
        (refundsByOrderId.get(order.id) ?? 0)
    );
    channelTotals[channel] += orderNetCents;
    channelOrders[channel] += 1;
  }

  const totalChannelSales =
    channelTotals.DINE_IN + channelTotals.TAKEOUT + channelTotals.DELIVERY;

  const byChannel: ChannelSalesBreakdown[] = (
    ['DINE_IN', 'TAKEOUT', 'DELIVERY'] as const
  ).map((channelKey) => ({
    channelKey,
    label: CHANNEL_LABELS[channelKey],
    amountCents: channelTotals[channelKey],
    ordersCount: channelOrders[channelKey],
    sharePercent: computeSharePercent(
      channelTotals[channelKey],
      totalChannelSales
    ),
  }));

  // Top products & combos without double-counting combo children
  const catalogProductMap = new Map(
    catalog?.products.map((m) => [m.product.id, m.product]) ?? []
  );
  const productAgg = new Map<string, TopProductRow>();

  for (const order of paidOrders) {
    const activeItems = order.items.filter((i) => i.prepStatus !== 'VOIDED');
    const childrenByParentId = new Map<string, typeof activeItems>();
    const rootItems: typeof activeItems = [];

    for (const item of activeItems) {
      if (item.parentItemId) {
        const list = childrenByParentId.get(item.parentItemId);
        if (list) {
          list.push(item);
        } else {
          childrenByParentId.set(item.parentItemId, [item]);
        }
      } else {
        rootItems.push(item);
      }
    }

    for (const root of rootItems) {
      const children = childrenByParentId.get(root.id) ?? [];
      const childrenDeltaCents = children.reduce(
        (sum, child) => sum + Math.max(0, child.totalCents),
        0
      );
      const lineRevenueCents = Math.max(0, root.totalCents) + childrenDeltaCents;
      const catalogProduct = catalogProductMap.get(root.productId);
      const isCombo = catalogProduct
        ? catalogProduct.productType === 'COMBO'
        : children.length > 0;
      const productName = catalogProduct?.name ?? root.productNameSnapshot;

      const existing = productAgg.get(root.productId);
      if (existing) {
        existing.quantitySold += root.quantity;
        existing.revenueCents += lineRevenueCents;
      } else {
        productAgg.set(root.productId, {
          productId: root.productId,
          productName,
          isCombo,
          quantitySold: root.quantity,
          revenueCents: lineRevenueCents,
        });
      }
    }
  }

  const topProducts = Array.from(productAgg.values())
    .sort((a, b) => {
      if (b.quantitySold !== a.quantitySold) {
        return b.quantitySold - a.quantitySold;
      }
      if (b.revenueCents !== a.revenueCents) {
        return b.revenueCents - a.revenueCents;
      }
      return a.productName.localeCompare(b.productName);
    })
    .slice(0, 10);

  // Peak hours
  const hourlyMap = new Map<number, HourlySalesBucket>();
  for (const order of paidOrders) {
    const ts = new Date(order.closedAt ?? order.createdAt);
    if (Number.isNaN(ts.getTime())) continue;
    const hour = ts.getHours();
    const orderNetCents = Math.max(
      0,
      order.subtotalCents -
        order.discountCents -
        (refundsByOrderId.get(order.id) ?? 0)
    );
    const existing = hourlyMap.get(hour);
    if (existing) {
      existing.ordersCount += 1;
      existing.salesCents += orderNetCents;
    } else {
      hourlyMap.set(hour, {
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        ordersCount: 1,
        salesCents: orderNetCents,
      });
    }
  }

  const peakHours = Array.from(hourlyMap.values()).sort((a, b) => a.hour - b.hour);

  return {
    range,
    referenceBusinessDate,
    grossSalesCents,
    discountsCents,
    refundsCents,
    netSalesCents,
    tipsCents,
    totalCollectedCents,
    paidOrdersCount,
    voidedOrdersCount,
    averageTicketCents,
    byPaymentMethod,
    byChannel,
    topProducts,
    peakHours,
  };
}
