import type { PersistedOrderRecord } from '../../data/repository';
import type { TaqueriaCatalogSnapshot } from '../../data/seed/taqueriaSeed';
import type { RefundRecord } from '../../store/usePosStore';
import { calculateCommissionCents } from '../pricing/channelFees';
import { isSystemChargeItem } from '../pricing/taxCharges';
import type { ThermalTicketPaymentInfo } from '../printing/escpos';
import type { ShiftRecord } from '../shifts/shift';

export type SalesReportRange =
  | 'TODAY'
  | 'YESTERDAY'
  | 'LAST_7_DAYS'
  | 'THIS_MONTH'
  | 'PREV_MONTH'
  | 'ALL';
export type PaymentMethodBucketType = 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
export type SalesChannelKey = 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';

export interface SalesReportHourRange {
  /** Inclusive start hour in local 24h time (0-23). */
  startHour: number;
  /** Inclusive end hour in local 24h time (0-23). Supports overnight ranges when startHour > endHour. */
  endHour: number;
}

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

export interface DiningOptionSalesBreakdown {
  diningOptionId: string;
  label: string;
  code: SalesChannelKey;
  amountCents: number;
  commissionCents: number;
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

export interface CategorySalesBreakdown {
  categoryId: string;
  label: string;
  color: string;
  amountCents: number;
  quantitySold: number;
  sharePercent: number;
}

export interface DailySalesBucket {
  businessDate: string;
  label: string;
  ordersCount: number;
  salesCents: number;
}

export interface AuditVoidedItemRow {
  orderId: string;
  displayNumber: string;
  orderName: string;
  productName: string;
  quantity: number;
  amountCents: number;
  reason: string;
  voidedAt: string | null;
}

export interface SalesAuditSummary {
  voidedItemsCount: number;
  voidedItemsValueCents: number;
  voidedOrdersCount: number;
  discountsCents: number;
  refundsCount: number;
  refundsCents: number;
  recentVoidedItems: AuditVoidedItemRow[];
}

export interface SalesReportSummary {
  range: SalesReportRange;
  hourRange: SalesReportHourRange | null;
  referenceBusinessDate: string;
  grossSalesCents: number;
  discountsCents: number;
  refundsCents: number;
  netSalesCents: number;
  tipsCents: number;
  totalCollectedCents: number;
  estimatedPaymentFeesCents: number;
  estimatedChannelFeesCents: number;
  netAfterCommissionsCents: number;
  paidOrdersCount: number;
  voidedOrdersCount: number;
  averageTicketCents: number;
  byPaymentMethod: PaymentMethodBreakdown[];
  byChannel: ChannelSalesBreakdown[];
  byDiningOption: DiningOptionSalesBreakdown[];
  byCategory: CategorySalesBreakdown[];
  topProducts: TopProductRow[];
  peakHours: HourlySalesBucket[];
  dailySales: DailySalesBucket[];
  auditSummary: SalesAuditSummary;
}

export interface BuildSalesReportInput {
  orders: readonly PersistedOrderRecord[];
  refunds: readonly RefundRecord[];
  catalog: TaqueriaCatalogSnapshot | null;
  shifts: readonly ShiftRecord[];
  paymentInfoByOrderId: Readonly<Record<string, ThermalTicketPaymentInfo>>;
  range: SalesReportRange;
  hourRange?: SalesReportHourRange | null;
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

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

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

function getPreviousMonthPrefix(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return isoDate.slice(0, 7);
  }
  const [year, month] = parts;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
}

function formatShortDayLabel(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [, month, day] = parts;
  const monthLabel = SHORT_MONTHS_ES[month - 1] ?? String(month).padStart(2, '0');
  return `${day} ${monthLabel}`;
}

function isBusinessDateInRange(
  businessDate: string,
  range: SalesReportRange,
  referenceBusinessDate: string
): boolean {
  if (range === 'ALL') return true;
  if (range === 'TODAY') return businessDate === referenceBusinessDate;
  if (range === 'YESTERDAY') {
    return businessDate === subtractDaysFromIsoDate(referenceBusinessDate, 1);
  }
  if (range === 'THIS_MONTH') {
    return businessDate.slice(0, 7) === referenceBusinessDate.slice(0, 7);
  }
  if (range === 'PREV_MONTH') {
    return businessDate.slice(0, 7) === getPreviousMonthPrefix(referenceBusinessDate);
  }
  const startDate = subtractDaysFromIsoDate(referenceBusinessDate, 6);
  return businessDate >= startDate && businessDate <= referenceBusinessDate;
}

/**
 * Checks whether a local 24h hour (0-23) falls within an inclusive hour range.
 * Handles overnight ranges (e.g., 20..3 for night taquería shifts).
 */
export function isHourInRange(
  hour: number,
  hourRange?: SalesReportHourRange | null
): boolean {
  if (!hourRange) return true;
  const start = ((Math.trunc(hourRange.startHour) % 24) + 24) % 24;
  const end = ((Math.trunc(hourRange.endHour) % 24) + 24) % 24;
  if (start <= end) {
    return hour >= start && hour <= end;
  }
  return hour >= start || hour <= end;
}

function resolveOrderHour(order: PersistedOrderRecord): number | null {
  const ts = new Date(order.closedAt ?? order.createdAt);
  if (Number.isNaN(ts.getTime())) return null;
  return ts.getHours();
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
    hourRange = null,
    referenceBusinessDate,
  } = input;

  const filteredOrders = orders.filter((o) => {
    if (!isBusinessDateInRange(o.businessDate, range, referenceBusinessDate)) {
      return false;
    }
    if (!hourRange) return true;
    const hour = resolveOrderHour(o);
    return hour !== null && isHourInRange(hour, hourRange);
  });
  const paidOrders = filteredOrders.filter((o) => o.status === 'PAID');
  const voidedOrdersCount = filteredOrders.filter(
    (o) => o.status === 'VOIDED'
  ).length;

  const paidOrderIds = new Set(paidOrders.map((o) => o.id));
  const refundsByOrderId = new Map<string, number>();
  let refundsCount = 0;
  for (const refund of refunds) {
    if (!paidOrderIds.has(refund.orderId)) continue;
    refundsCount += 1;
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

  // Payment method breakdown & estimated processor commissions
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
  const paymentMethodById = new Map(
    catalog?.paymentMethods.map((m) => [m.id, m]) ?? []
  );
  let estimatedPaymentFeesCents = 0;

  for (const shift of shifts) {
    for (const entry of shift.payments) {
      if (!paidOrderIds.has(entry.orderId)) continue;
      const bucket = entry.methodType;
      const amt = Math.max(0, entry.amountCents);
      methodTotals[bucket] += amt;
      methodOrders[bucket].add(entry.orderId);
      coveredOrderIds.add(entry.orderId);
      const pmMeta = paymentMethodById.get(entry.paymentMethodId);
      const effectiveBps = entry.commissionBpsSnapshot ?? pmMeta?.commissionBps;
      estimatedPaymentFeesCents += calculateCommissionCents(amt, effectiveBps);
    }
  }

  for (const order of paidOrders) {
    if (coveredOrderIds.has(order.id)) continue;
    const bucket = inferFallbackPaymentType(order, paymentInfoByOrderId, catalog);
    const collected = Math.max(
      0,
      order.paidCents > 0 ? order.paidCents : Math.max(0, order.totalCents)
    );
    methodTotals[bucket] += collected;
    methodOrders[bucket].add(order.id);
    const infoName = paymentInfoByOrderId[order.id]?.methodName?.trim().toLowerCase();
    const matchedPm = infoName
      ? catalog?.paymentMethods.find((m) => m.name.trim().toLowerCase() === infoName)
      : catalog?.paymentMethods.find((m) => m.methodType === bucket);
    estimatedPaymentFeesCents += calculateCommissionCents(
      collected,
      matchedPm?.commissionBps
    );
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

  // Channel breakdown + per-dining-option breakdown with platform commissions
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
  const diningOptionById = new Map(
    catalog?.diningOptions.map((d) => [d.id, d]) ?? []
  );
  const diningOptionAgg = new Map<
    string,
    {
      diningOptionId: string;
      label: string;
      code: SalesChannelKey;
      amountCents: number;
      commissionCents: number;
      ordersCount: number;
    }
  >();
  let estimatedChannelFeesCents = 0;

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

    const diningOpt = order.diningOptionId
      ? diningOptionById.get(order.diningOptionId)
      : undefined;
    const optKey = diningOpt?.id ?? channel;
    const optLabel = diningOpt?.name ?? CHANNEL_LABELS[channel];
    const optCode = diningOpt?.code ?? channel;
    const optCommissionCents = calculateCommissionCents(
      orderNetCents,
      diningOpt?.commissionBps
    );
    estimatedChannelFeesCents += optCommissionCents;

    const prevOpt = diningOptionAgg.get(optKey);
    if (prevOpt) {
      prevOpt.amountCents += orderNetCents;
      prevOpt.commissionCents += optCommissionCents;
      prevOpt.ordersCount += 1;
    } else {
      diningOptionAgg.set(optKey, {
        diningOptionId: optKey,
        label: optLabel,
        code: optCode,
        amountCents: orderNetCents,
        commissionCents: optCommissionCents,
        ordersCount: 1,
      });
    }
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

  const byDiningOption: DiningOptionSalesBreakdown[] = Array.from(
    diningOptionAgg.values()
  )
    .sort((a, b) => b.amountCents - a.amountCents)
    .map((entry) => ({
      ...entry,
      sharePercent: computeSharePercent(entry.amountCents, totalChannelSales),
    }));

  const netAfterCommissionsCents = Math.max(
    0,
    netSalesCents - estimatedPaymentFeesCents - estimatedChannelFeesCents
  );

  // Top products, combos, and category breakdown without double-counting combo children
  const catalogProductMap = new Map(
    catalog?.products.map((m) => [m.product.id, m.product]) ?? []
  );
  const catalogCategoryMap = new Map(
    catalog?.categories.map((c) => [c.id, c]) ?? []
  );
  const productAgg = new Map<string, TopProductRow>();
  const categoryAgg = new Map<
    string,
    { categoryId: string; label: string; color: string; amountCents: number; quantitySold: number }
  >();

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
      if (isSystemChargeItem(root.productId)) {
        continue;
      }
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

      const category = catalogProduct?.categoryId
        ? catalogCategoryMap.get(catalogProduct.categoryId)
        : undefined;
      const catId = category?.id ?? 'uncategorized';
      const catLabel = category?.name ?? 'Sin categoría';
      const catColor = category?.color ?? '#64748B';
      const existingCat = categoryAgg.get(catId);
      if (existingCat) {
        existingCat.amountCents += lineRevenueCents;
        existingCat.quantitySold += root.quantity;
      } else {
        categoryAgg.set(catId, {
          categoryId: catId,
          label: catLabel,
          color: catColor,
          amountCents: lineRevenueCents,
          quantitySold: root.quantity,
        });
      }
    }
  }

  const totalCategorySalesCents = Array.from(categoryAgg.values()).reduce(
    (sum, c) => sum + c.amountCents,
    0
  );
  const byCategory: CategorySalesBreakdown[] = Array.from(categoryAgg.values())
    .sort((a, b) => b.amountCents - a.amountCents)
    .map((c) => ({
      ...c,
      sharePercent: computeSharePercent(c.amountCents, totalCategorySalesCents),
    }));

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

  // Peak hours & daily sales series
  const hourlyMap = new Map<number, HourlySalesBucket>();
  const dailyMap = new Map<string, DailySalesBucket>();
  for (const order of paidOrders) {
    const orderNetCents = Math.max(
      0,
      order.subtotalCents -
        order.discountCents -
        (refundsByOrderId.get(order.id) ?? 0)
    );

    const existingDay = dailyMap.get(order.businessDate);
    if (existingDay) {
      existingDay.ordersCount += 1;
      existingDay.salesCents += orderNetCents;
    } else {
      dailyMap.set(order.businessDate, {
        businessDate: order.businessDate,
        label: formatShortDayLabel(order.businessDate),
        ordersCount: 1,
        salesCents: orderNetCents,
      });
    }

    const hour = resolveOrderHour(order);
    if (hour === null) continue;
    const existingHour = hourlyMap.get(hour);
    if (existingHour) {
      existingHour.ordersCount += 1;
      existingHour.salesCents += orderNetCents;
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
  const dailySales = Array.from(dailyMap.values()).sort((a, b) =>
    a.businessDate.localeCompare(b.businessDate)
  );

  // Loss-prevention audit summary: voided kitchen items across filtered orders
  const voidedItemsRows: AuditVoidedItemRow[] = [];
  let voidedItemsCount = 0;
  let voidedItemsValueCents = 0;

  for (const order of filteredOrders) {
    const voidedRootItems = order.items.filter(
      (item) => item.prepStatus === 'VOIDED' && !item.parentItemId
    );
    for (const item of voidedRootItems) {
      const valueCents = Math.max(0, item.totalCents);
      voidedItemsCount += item.quantity;
      voidedItemsValueCents += valueCents;
      voidedItemsRows.push({
        orderId: order.id,
        displayNumber: order.displayNumber,
        orderName: order.orderName?.trim() || `#${order.displayNumber}`,
        productName: item.productNameSnapshot,
        quantity: item.quantity,
        amountCents: valueCents,
        reason: item.voidReason?.trim() || 'Sin motivo registrado',
        voidedAt: item.voidedAt,
      });
    }
  }

  voidedItemsRows.sort((a, b) => {
    const aTime = a.voidedAt ?? '';
    const bTime = b.voidedAt ?? '';
    return bTime.localeCompare(aTime);
  });

  const auditSummary: SalesAuditSummary = {
    voidedItemsCount,
    voidedItemsValueCents,
    voidedOrdersCount,
    discountsCents,
    refundsCount,
    refundsCents,
    recentVoidedItems: voidedItemsRows.slice(0, 10),
  };

  return {
    range,
    hourRange,
    referenceBusinessDate,
    grossSalesCents,
    discountsCents,
    refundsCents,
    netSalesCents,
    tipsCents,
    totalCollectedCents,
    estimatedPaymentFeesCents,
    estimatedChannelFeesCents,
    netAfterCommissionsCents,
    paidOrdersCount,
    voidedOrdersCount,
    averageTicketCents,
    byPaymentMethod,
    byChannel,
    byDiningOption,
    byCategory,
    topProducts,
    peakHours,
    dailySales,
    auditSummary,
  };
}
