import { describe, expect, it } from 'vitest';
import type { OrderItemDraft, PrepStatus } from '@/domain/types';
import { buildSeatBreakdown, computeOptionalTipCents } from './seatSplit';

function makeItem(
  overrides: Partial<OrderItemDraft> & { id: string; seatNumber: number }
): OrderItemDraft {
  const { id, seatNumber, ...rest } = overrides;
  return {
    id,
    orderId: 'o1',
    kitchenBatchId: null,
    parentItemId: null,
    comboSlotId: null,
    productId: 'p1',
    variantId: 'v1',
    stationId: 'st1',
    productNameSnapshot: 'Taco',
    variantNameSnapshot: null,
    seatNumber,
    courseNumber: 1,
    quantity: 1,
    unitPriceCents: 2500,
    allocatedPriceCents: 2500,
    unitCostCents: 800,
    discountCents: 0,
    taxCents: 0,
    totalCents: 2500,
    prepMinutes: 5,
    prepStatus: 'DRAFT' as PrepStatus,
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
    ...rest,
  };
}

describe('seatSplit helpers', () => {
  it('returns a single breakdown entry for single-seat orders', () => {
    const items = [
      makeItem({ id: 'i1', seatNumber: 1, totalCents: 3000 }),
      makeItem({ id: 'i2', seatNumber: 1, totalCents: 2000 }),
    ];
    expect(buildSeatBreakdown(items)).toEqual([
      { seatNumber: 1, label: 'Plato 1', itemCount: 2, subtotalCents: 5000 },
    ]);
  });

  it('groups multi-seat orders with combos and upgrade deltas accurately, excludes VOIDED, and puts Centro last', () => {
    const items = [
      makeItem({ id: 'p-centro', seatNumber: 0, totalCents: 4500 }),
      makeItem({ id: 'p-s2-combo', seatNumber: 2, totalCents: 11000 }),
      makeItem({ id: 'c-s2-taco', parentItemId: 'p-s2-combo', seatNumber: 2, totalCents: 0 }),
      makeItem({ id: 'c-s2-agua', parentItemId: 'p-s2-combo', seatNumber: 2, totalCents: 1500 }),
      makeItem({ id: 'p-s1-taco', seatNumber: 1, totalCents: 2500 }),
      makeItem({ id: 'p-s1-void', seatNumber: 1, totalCents: 9000, prepStatus: 'VOIDED' }),
    ];

    expect(buildSeatBreakdown(items)).toEqual([
      { seatNumber: 1, label: 'Plato 1', itemCount: 1, subtotalCents: 2500 },
      { seatNumber: 2, label: 'Plato 2', itemCount: 1, subtotalCents: 12500 },
      { seatNumber: 0, label: 'Centro', itemCount: 1, subtotalCents: 4500 },
    ]);
  });

  it('computes optional tip cents from basis-point presets and custom cents', () => {
    expect(computeOptionalTipCents(10000, 1000, 0)).toBe(1000);
    expect(computeOptionalTipCents(12500, 1500, 0)).toBe(1875);
    expect(computeOptionalTipCents(10000, null, 2000)).toBe(2000);
    expect(computeOptionalTipCents(10000, 0, 500)).toBe(0);
  });
});
