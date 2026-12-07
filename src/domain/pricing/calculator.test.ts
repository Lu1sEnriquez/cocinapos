import { describe, expect, it } from 'vitest';
import {
  allocateComboPriceCents,
  calculateCashChange,
  calculateModifierLineCents,
  calculateOrderTotals,
  resolveVariantConfig,
} from './calculator';
import type { OrderItemDraft, ProductVariant, VariantStoreOverride } from '../types';

function makeOrderItem(overrides: Partial<OrderItemDraft>): OrderItemDraft {
  return {
    id: 'item-1',
    orderId: 'ord-1',
    kitchenBatchId: null,
    parentItemId: null,
    comboSlotId: null,
    productId: 'prod-1',
    variantId: 'var-1',
    stationId: 'station-grill',
    productNameSnapshot: 'Taco',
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
    prepStatus: 'DRAFT',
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
    ...overrides,
  };
}

describe('resolveVariantConfig', () => {
  const variant: ProductVariant = {
    id: 'var-taco',
    productId: 'prod-taco',
    sku: 'TAC-01',
    option1Value: null,
    option2Value: null,
    pricingType: 'FIXED',
    defaultPriceCents: 2500,
    costCents: 900,
    isDefault: true,
  };

  const overrides: VariantStoreOverride[] = [
    {
      id: 'ov-store',
      variantId: 'var-taco',
      storeId: 'store-1',
      diningOptionId: null,
      stationId: 'st-plancha',
      priceCents: 2800,
      isAvailable: true,
      remainingQty: 10,
    },
    {
      id: 'ov-delivery',
      variantId: 'var-taco',
      storeId: 'store-1',
      diningOptionId: 'do-delivery',
      stationId: 'st-plancha',
      priceCents: 3500,
      isAvailable: false,
      remainingQty: 0,
    },
  ];

  it('falls back to variant default when no store override matches', () => {
    const resolved = resolveVariantConfig(variant, overrides, 'store-2', null);
    expect(resolved).toEqual({
      priceCents: 2500,
      stationId: null,
      isAvailable: true,
      remainingQty: null,
    });
  });

  it('uses store-wide override when dining option has no specific override', () => {
    const resolved = resolveVariantConfig(variant, overrides, 'store-1', 'do-dine-in');
    expect(resolved).toEqual({
      priceCents: 2800,
      stationId: 'st-plancha',
      isAvailable: true,
      remainingQty: 10,
    });
  });

  it('prioritizes dining-option override over store-wide override', () => {
    const resolved = resolveVariantConfig(variant, overrides, 'store-1', 'do-delivery');
    expect(resolved).toEqual({
      priceCents: 3500,
      stationId: 'st-plancha',
      isAvailable: false,
      remainingQty: 0,
    });
  });
});

describe('allocateComboPriceCents', () => {
  it('distributes remainder cents deterministically so sum equals combo price ($1.00 / 3)', () => {
    expect(allocateComboPriceCents(100, [0, 0, 0])).toEqual([34, 33, 33]);
  });

  it('allocates proportionally by standalone weights and keeps exact sum', () => {
    const allocated = allocateComboPriceCents(12000, [3000, 3000, 3000, 3000]);
    expect(allocated).toEqual([3000, 3000, 3000, 3000]);
    expect(allocated.reduce((a, b) => a + b, 0)).toBe(12000);

    const uneven = allocateComboPriceCents(10000, [3500, 3500, 3500, 2500]);
    expect(uneven.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it('returns empty array for empty weights', () => {
    expect(allocateComboPriceCents(1000, [])).toEqual([]);
  });
});

describe('calculateModifierLineCents', () => {
  it('multiplies unit delta * modifierQty * itemQty', () => {
    expect(calculateModifierLineCents(1500, 1, 3)).toBe(4500);
    expect(calculateModifierLineCents(500, 2, 3)).toBe(3000);
  });
});

describe('calculateOrderTotals', () => {
  it('handles INCLUDED and ADDED taxes, item/order discounts, delivery fee, tip, and voided items', () => {
    const items: OrderItemDraft[] = [
      makeOrderItem({
        id: 'i-1',
        unitPriceCents: 10000,
        quantity: 1,
        discountCents: 1000, // -$10 item discount -> $90
      }),
      makeOrderItem({
        id: 'i-2',
        unitPriceCents: 5000,
        quantity: 2, // $100
      }),
      makeOrderItem({
        id: 'i-void',
        unitPriceCents: 9999,
        prepStatus: 'VOIDED',
      }),
    ];

    const totals = calculateOrderTotals({
      items,
      itemTaxesByItemId: {
        'i-1': [{ id: 'tx-inc', name: 'IVA Incluido', rateBps: 1600, taxType: 'INCLUDED' }],
        'i-2': [{ id: 'tx-add', name: 'IVA Agregado', rateBps: 1600, taxType: 'ADDED' }],
      },
      orderDiscount: {
        id: 'disc-10',
        name: '10% Cupón',
        discountType: 'PERCENT',
        value: 1000,
        scope: 'ORDER',
      },
      deliveryFeeCents: 2000,
      tipCents: 1500,
      paidCents: 10000,
    });

    // Subtotal = 10000 + 10000 = 20000
    // After item discount = 19000 -> 10% order discount = 1900 -> total discount = 2900
    expect(totals.subtotalCents).toBe(20000);
    expect(totals.discountCents).toBe(2900);
    // Item 1 taxable = 9000 - 900 = 8100 -> INCLUDED 16%: round(8100 * 1600 / 11600) = 1117
    expect(totals.includedTaxCents).toBe(1117);
    // Item 2 taxable = 10000 - 1000 = 9000 -> ADDED 16%: round(9000 * 1600 / 10000) = 1440
    expect(totals.addedTaxCents).toBe(1440);
    // Total = 20000 - 2900 + 1440 + 2000 + 1500 = 22040
    expect(totals.totalCents).toBe(22040);
    expect(totals.balanceDueCents).toBe(12040);
  });
});

describe('calculateCashChange', () => {
  it('computes exact applied amount and cash change', () => {
    expect(calculateCashChange(16500, 20000)).toEqual({
      appliedAmountCents: 16500,
      tenderedCents: 20000,
      changeCents: 3500,
    });

    expect(calculateCashChange(16500, 10000)).toEqual({
      appliedAmountCents: 10000,
      tenderedCents: 10000,
      changeCents: 0,
    });
  });
});
