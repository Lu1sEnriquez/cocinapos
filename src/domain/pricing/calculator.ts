import type {
  DiscountRule,
  OrderItemDraft,
  OrderTotals,
  ProductVariant,
  ResolvedVariantConfig,
  TaxRule,
  VariantStoreOverride,
} from '../types';

/**
 * Resolves the effective price, station, and availability for a variant at a specific store
 * and optional dining option. Precedence:
 * 1. Exact match on (variantId, storeId, diningOptionId)
 * 2. Store-wide match on (variantId, storeId, diningOptionId = null)
 * 3. Variant default price with no station restriction and available = true
 */
export function resolveVariantConfig(
  variant: ProductVariant,
  overrides: readonly VariantStoreOverride[],
  storeId: string,
  diningOptionId: string | null = null
): ResolvedVariantConfig {
  const storeOverrides = overrides.filter(
    (o) => o.variantId === variant.id && o.storeId === storeId
  );

  const diningOverride = diningOptionId
    ? storeOverrides.find((o) => o.diningOptionId === diningOptionId)
    : undefined;
  const storeWideOverride = storeOverrides.find((o) => o.diningOptionId === null);

  const priceCents =
    diningOverride?.priceCents ??
    storeWideOverride?.priceCents ??
    variant.defaultPriceCents;

  const stationId =
    diningOverride?.stationId ?? storeWideOverride?.stationId ?? null;

  const isAvailable =
    diningOverride?.isAvailable ?? storeWideOverride?.isAvailable ?? true;

  const remainingQty =
    diningOverride?.remainingQty ?? storeWideOverride?.remainingQty ?? null;

  return {
    priceCents,
    stationId,
    isAvailable,
    remainingQty,
  };
}

/**
 * Computes exact integer cents for a modifier line.
 * `modifierQty` is the modifier count per single unit of the parent order item.
 */
export function calculateModifierLineCents(
  unitPriceDeltaCents: number,
  modifierQty: number,
  itemQty: number
): number {
  if (modifierQty < 0 || itemQty < 0) {
    throw new Error('Quantities for modifier price calculation must be non-negative.');
  }
  return Math.trunc(unitPriceDeltaCents) * Math.trunc(modifierQty) * Math.trunc(itemQty);
}

/**
 * Distributes `comboBasePriceCents` across component weights using the largest-remainder
 * integer allocation so the sum of returned cents strictly equals `comboBasePriceCents`.
 * When all weights are 0, weights default to equal (1 each).
 */
export function allocateComboPriceCents(
  comboBasePriceCents: number,
  componentWeightsCents: readonly number[]
): number[] {
  if (componentWeightsCents.length === 0) {
    return [];
  }
  if (comboBasePriceCents < 0) {
    throw new Error('Combo base price must be non-negative.');
  }

  const sanitizedWeights = componentWeightsCents.map((w) => Math.max(0, Math.trunc(w)));
  const rawWeightSum = sanitizedWeights.reduce((acc, w) => acc + w, 0);
  const effectiveWeights =
    rawWeightSum > 0 ? sanitizedWeights : sanitizedWeights.map(() => 1);
  const totalWeight = effectiveWeights.reduce((acc, w) => acc + w, 0);

  const exactShares = effectiveWeights.map((weight, index) => {
    const numerator = comboBasePriceCents * weight;
    const floorValue = Math.floor(numerator / totalWeight);
    const remainder = numerator % totalWeight;
    return { index, floorValue, remainder };
  });

  const allocatedSum = exactShares.reduce((acc, s) => acc + s.floorValue, 0);
  let centsToDistribute = comboBasePriceCents - allocatedSum;

  const sortedByRemainder = [...exactShares].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    return a.index - b.index;
  });

  const allocations = exactShares.map((s) => s.floorValue);
  for (let i = 0; i < sortedByRemainder.length && centsToDistribute > 0; i++) {
    allocations[sortedByRemainder[i].index] += 1;
    centsToDistribute -= 1;
  }

  return allocations;
}

export interface CalculateOrderTotalsParams {
  items: readonly OrderItemDraft[];
  itemTaxesByItemId?: Readonly<Record<string, readonly TaxRule[]>>;
  defaultTaxes?: readonly TaxRule[];
  orderDiscount?: DiscountRule | null;
  deliveryFeeCents?: number;
  tipCents?: number;
  paidCents?: number;
}

function computeDiscountCents(baseCents: number, discount: DiscountRule): number {
  if (baseCents <= 0) {
    return 0;
  }
  if (discount.discountType === 'PERCENT') {
    const clampedBps = Math.max(0, Math.min(10000, discount.value));
    return Math.round((baseCents * clampedBps) / 10000);
  }
  return Math.max(0, Math.min(baseCents, discount.value));
}

/**
 * Authoritative order totals engine.
 * Excludes VOIDED items and avoids double-counting combo parent + children because
 * combo children hold upgrade deltas in `unitPriceCents` (0 when included in combo).
 */
export function calculateOrderTotals(params: CalculateOrderTotalsParams): OrderTotals {
  const {
    items,
    itemTaxesByItemId = {},
    defaultTaxes = [],
    orderDiscount = null,
    deliveryFeeCents = 0,
    tipCents = 0,
    paidCents = 0,
  } = params;

  const activeItems = items.filter((item) => item.prepStatus !== 'VOIDED');

  const lineEntries = activeItems.map((item) => {
    const modifiersTotal = item.modifiers.reduce(
      (sum, mod) => sum + mod.totalPriceDeltaCents,
      0
    );
    const grossCents = Math.max(0, item.unitPriceCents * item.quantity + modifiersTotal);
    const itemDiscountCents = Math.max(0, Math.min(grossCents, item.discountCents));
    const afterItemDiscountCents = grossCents - itemDiscountCents;

    return {
      item,
      grossCents,
      itemDiscountCents,
      afterItemDiscountCents,
    };
  });

  const subtotalCents = lineEntries.reduce((sum, entry) => sum + entry.grossCents, 0);
  const totalItemDiscountCents = lineEntries.reduce(
    (sum, entry) => sum + entry.itemDiscountCents,
    0
  );
  const netBeforeOrderDiscountCents = subtotalCents - totalItemDiscountCents;

  const orderDiscountCents = orderDiscount
    ? computeDiscountCents(netBeforeOrderDiscountCents, orderDiscount)
    : 0;

  // Allocate order-level discount proportionally across items so per-item tax rates stay exact
  const orderDiscountShares =
    orderDiscountCents > 0 && netBeforeOrderDiscountCents > 0
      ? allocateComboPriceCents(
          orderDiscountCents,
          lineEntries.map((entry) => entry.afterItemDiscountCents)
        )
      : lineEntries.map(() => 0);

  let includedTaxCents = 0;
  let addedTaxCents = 0;

  lineEntries.forEach((entry, index) => {
    const taxableBaseCents = Math.max(
      0,
      entry.afterItemDiscountCents - orderDiscountShares[index]
    );
    if (taxableBaseCents === 0) {
      return;
    }

    const taxes = itemTaxesByItemId[entry.item.id] ?? defaultTaxes;
    for (const tax of taxes) {
      if (tax.rateBps <= 0) {
        continue;
      }
      if (tax.taxType === 'INCLUDED') {
        includedTaxCents += Math.round(
          (taxableBaseCents * tax.rateBps) / (10000 + tax.rateBps)
        );
      } else {
        addedTaxCents += Math.round((taxableBaseCents * tax.rateBps) / 10000);
      }
    }
  });

  const discountCents = totalItemDiscountCents + orderDiscountCents;
  const taxCents = includedTaxCents + addedTaxCents;
  const totalCents = Math.max(
    0,
    subtotalCents - discountCents + addedTaxCents + deliveryFeeCents + tipCents
  );
  const balanceDueCents = Math.max(0, totalCents - paidCents);

  return {
    subtotalCents,
    discountCents,
    includedTaxCents,
    addedTaxCents,
    taxCents,
    deliveryFeeCents,
    tipCents,
    totalCents,
    paidCents,
    balanceDueCents,
  };
}

export interface CashChangeResult {
  appliedAmountCents: number;
  tenderedCents: number;
  changeCents: number;
}

/**
 * Validates cash payment inputs and calculates exact change returned to the customer.
 */
export function calculateCashChange(
  balanceDueCents: number,
  tenderedCents: number
): CashChangeResult {
  if (balanceDueCents < 0 || tenderedCents < 0) {
    throw new Error('Balance due and tendered amount must be non-negative.');
  }
  const appliedAmountCents = Math.min(balanceDueCents, tenderedCents);
  const changeCents = Math.max(0, tenderedCents - appliedAmountCents);

  return {
    appliedAmountCents,
    tenderedCents,
    changeCents,
  };
}
