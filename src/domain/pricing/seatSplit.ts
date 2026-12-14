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
