import type { OrderItemDraft } from '@/domain/types';

export interface SeatBreakdownEntry {
  seatNumber: number;
  label: string;
  itemCount: number;
  subtotalCents: number;
}

/**
 * Computes per-seat item count and subtotal cents from order items.
 * Excludes VOIDED items; sums top-level and combo-child delta cents per seat
 * without double-counting combo base prices.
 */
export function buildSeatBreakdown(
  items: readonly OrderItemDraft[]
): SeatBreakdownEntry[] {
  const bySeat = new Map<number, SeatBreakdownEntry>();

  for (const item of items) {
    if (item.prepStatus === 'VOIDED') continue;
    const seat = item.seatNumber;
    const existing = bySeat.get(seat);
    const topLevelIncrement = item.parentItemId === null ? 1 : 0;

    if (existing) {
      existing.itemCount += topLevelIncrement;
      existing.subtotalCents += item.totalCents;
    } else {
      bySeat.set(seat, {
        seatNumber: seat,
        label: seat === 0 ? 'Centro' : `Plato ${seat}`,
        itemCount: topLevelIncrement,
        subtotalCents: item.totalCents,
      });
    }
  }

  return [...bySeat.values()].sort((a, b) => {
    if (a.seatNumber === 0) return 1;
    if (b.seatNumber === 0) return -1;
    return a.seatNumber - b.seatNumber;
  });
}

/**
 * Computes optional tip cents from either a basis-point percentage preset (e.g. 1000 = 10%)
 * or an explicit custom cent amount.
 */
export function computeOptionalTipCents(
  baseAmountCents: number,
  presetBps: number | null,
  customTipCents: number
): number {
  if (presetBps !== null) {
    return Math.max(
      0,
      Math.round((Math.max(0, baseAmountCents) * presetBps) / 10000)
    );
  }
  return Math.max(0, Math.round(customTipCents));
}

/**
 * Splits a cent total across `parts` equal-ish integer shares so the sum
 * strictly equals `totalCents` (any remainder cents go to the earliest shares).
 */
export function buildEqualSplitAmountsCents(
  totalCents: number,
  parts: number
): number[] {
  const safeTotal = Math.max(0, Math.trunc(totalCents));
  const safeParts = Math.max(1, Math.min(12, Math.trunc(parts)));
  const base = Math.floor(safeTotal / safeParts);
  const remainder = safeTotal % safeParts;
  return Array.from({ length: safeParts }, (_, idx) =>
    idx < remainder ? base + 1 : base
  );
}

const MXN_DENOMINATIONS_CENTS = [5000, 10000, 20000, 50000, 100000] as const;

/**
 * Returns up to 4 useful MXN cash bills strictly greater than `balanceDueCents`
 * so quick-cash buttons never accidentally register a partial payment.
 */
export function buildSmartCashBillsCents(balanceDueCents: number): number[] {
  const safeBalance = Math.max(0, Math.trunc(balanceDueCents));
  if (safeBalance === 0) return [5000, 10000, 20000, 50000];

  const candidates = new Set<number>();

  // Nearest rounded 50-peso and 100-peso bills strictly above balance
  const next50 = Math.ceil((safeBalance + 1) / 5000) * 5000;
  const next100 = Math.ceil((safeBalance + 1) / 10000) * 10000;
  candidates.add(next50);
  candidates.add(next100);

  for (const bill of MXN_DENOMINATIONS_CENTS) {
    if (bill > safeBalance) {
      candidates.add(bill);
    }
  }

  return [...candidates].sort((a, b) => a - b).slice(0, 4);
}
