export const SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID = 'sys-payment-surcharge';
export const SYSTEM_DELIVERY_FEE_PRODUCT_ID = 'sys-delivery-fee';

export interface ChannelPricingLike {
  priceMarkupBps?: number;
  commissionBps?: number;
  fixedFeeCents?: number;
  isActive?: boolean;
}

export interface PaymentMethodFeeLike {
  commissionBps?: number;
  surchargeBps?: number;
  passFeeToCustomer?: boolean;
  isActive?: boolean;
}

/**
 * Applies a channel percentage markup (in basis points, e.g. 2500 = +25%) to a
 * fixed base price in cents using integer rounding.
 */
export function applyChannelPriceMarkupCents(
  basePriceCents: number,
  priceMarkupBps?: number
): number {
  const safeBase = Math.max(0, Math.round(basePriceCents));
  const safeBps = Math.max(0, Math.round(priceMarkupBps ?? 0));
  if (safeBase === 0 || safeBps === 0) {
    return safeBase;
  }
  return safeBase + Math.round((safeBase * safeBps) / 10_000);
}

/**
 * Computes optional customer-facing payment surcharge in cents.
 * Always returns 0 unless `passFeeToCustomer` is explicitly enabled.
 */
export function calculatePaymentSurchargeCents(
  baseAmountCents: number,
  method?: PaymentMethodFeeLike | null
): number {
  const safeBase = Math.max(0, Math.round(baseAmountCents));
  if (!method?.passFeeToCustomer) {
    return 0;
  }
  const safeBps = Math.max(0, Math.round(method.surchargeBps ?? 0));
  if (safeBase === 0 || safeBps === 0) {
    return 0;
  }
  return Math.round((safeBase * safeBps) / 10_000);
}

/**
 * Computes internal commission (terminal or delivery platform) in cents for reporting.
 */
export function calculateCommissionCents(
  amountCents: number,
  commissionBps?: number
): number {
  const safeAmount = Math.max(0, Math.round(amountCents));
  const safeBps = Math.max(0, Math.round(commissionBps ?? 0));
  if (safeAmount === 0 || safeBps === 0) {
    return 0;
  }
  return Math.round((safeAmount * safeBps) / 10_000);
}

/**
 * Formats basis points as a clean human percentage string (e.g. 360 -> "3.6%", 2500 -> "25%").
 */
export function formatBpsPercent(bps?: number): string {
  const safeBps = Math.max(0, Math.round(bps ?? 0));
  const pct = safeBps / 100;
  if (Number.isInteger(pct)) {
    return `${pct}%`;
  }
  return `${Number(pct.toFixed(2))}%`;
}

/**
 * Parses a user-entered percentage string (e.g. "3.6", "25", "3,5") into clamped basis points (0..10000).
 */
export function parsePercentToBps(raw: string): number {
  const cleaned = raw.trim().replace('%', '').replace(',', '.');
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(10_000, Math.round(parsed * 100));
}
