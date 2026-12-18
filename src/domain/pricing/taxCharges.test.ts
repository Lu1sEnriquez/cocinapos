import { describe, expect, it } from 'vitest';
import type { OrderItemDraft } from '../types';
import {
  buildOrderItemTaxesMap,
  buildProductTaxRuleTogglePatch,
  evaluatePaymentTriggeredRules,
  getProductTaxRuleStatus,
  isSystemChargeItem,
  SYSTEM_CHARGE_RULE_PRODUCT_PREFIX,
  type TaxChargeRule,
} from './taxCharges';

function makeItem(overrides: Partial<OrderItemDraft>): OrderItemDraft {
  return {
    id: overrides.id ?? 'i-1',
    orderId: 'o-1',
    kitchenBatchId: null,
    parentItemId: null,
    comboSlotId: null,
    productId: overrides.productId ?? 'p-taco',
    variantId: 'v-1',
    stationId: 'st-1',
    productNameSnapshot: overrides.productNameSnapshot ?? 'Taco',
    variantNameSnapshot: null,
    seatNumber: 1,
    courseNumber: 1,
    quantity: overrides.quantity ?? 1,
    unitPriceCents: overrides.unitPriceCents ?? 10000,
    allocatedPriceCents: overrides.unitPriceCents ?? 10000,
    unitCostCents: 0,
    discountCents: overrides.discountCents ?? 0,
    taxCents: 0,
    totalCents: overrides.totalCents ?? 10000,
    prepMinutes: 3,
    prepStatus: overrides.prepStatus ?? 'DRAFT',
    fireAt: null,
    startedAt: null,
    readyAt: null,
    servedAt: null,
    notes: null,
    hasAllergy: false,
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    modifiers: overrides.modifiers ?? [],
  };
}

const CAT_MAP: Record<string, string | null> = {
  'p-taco': 'cat-tacos',
  'p-quesadilla': 'cat-tacos',
  'p-refresco': 'cat-bebidas',
  'p-envio': null,
};

function makeRule(overrides: Partial<TaxChargeRule>): TaxChargeRule {
  return {
    id: overrides.id ?? 'r-1',
    name: overrides.name ?? 'IVA',
    rateBps: overrides.rateBps ?? 1600,
    taxType: overrides.taxType ?? 'ADDED',
    isActive: overrides.isActive ?? true,
    scope: overrides.scope ?? 'ALL_ITEMS',
    categoryIds: overrides.categoryIds ?? [],
    productIds: overrides.productIds ?? [],
    excludedCategoryIds: overrides.excludedCategoryIds ?? [],
    excludedProductIds: overrides.excludedProductIds ?? [],
    paymentMethodIds: overrides.paymentMethodIds ?? [],
    diningOptionIds: overrides.diningOptionIds ?? [],
  };
}

describe('taxCharges', () => {
  it('applies ALL_ITEMS and CATEGORIES order-level rules while respecting exclusions', () => {
    const items = [
      makeItem({ id: 'i-taco', productId: 'p-taco', unitPriceCents: 5000 }),
      makeItem({ id: 'i-ques', productId: 'p-quesadilla', unitPriceCents: 5000 }),
      makeItem({ id: 'i-ref', productId: 'p-refresco', unitPriceCents: 3000 }),
      makeItem({ id: 'i-void', productId: 'p-taco', prepStatus: 'VOIDED' }),
      makeItem({
        id: 'i-sys',
        productId: `${SYSTEM_CHARGE_RULE_PRODUCT_PREFIX}r-9`,
        unitPriceCents: 500,
      }),
    ];

    const ivaAllExceptRefresco = makeRule({
      id: 'r-iva',
      name: 'IVA',
      rateBps: 1600,
      scope: 'ALL_ITEMS',
      excludedProductIds: ['p-refresco'],
    });
    const tacosOnlyExceptQues = makeRule({
      id: 'r-tacos',
      name: 'Cargo cocina',
      rateBps: 500,
      scope: 'CATEGORIES',
      categoryIds: ['cat-tacos'],
      excludedProductIds: ['p-quesadilla'],
    });
    const paymentOnly = makeRule({
      id: 'r-pay',
      name: 'Comisión',
      rateBps: 360,
      paymentMethodIds: ['pm-card'],
    });

    const map = buildOrderItemTaxesMap({
      items,
      rules: [ivaAllExceptRefresco, tacosOnlyExceptQues, paymentOnly],
      productCategoryById: CAT_MAP,
      diningOptionId: 'do-dine',
    });

    expect(map['i-taco']?.map((t) => t.id)).toEqual(['r-iva', 'r-tacos']);
    expect(map['i-ques']?.map((t) => t.id)).toEqual(['r-iva']);
    expect(map['i-ref']).toBeUndefined();
    expect(map['i-void']).toBeUndefined();
    expect(map['i-sys']).toBeUndefined();
    expect(isSystemChargeItem('sys-payment-surcharge')).toBe(true);
    expect(isSystemChargeItem(`${SYSTEM_CHARGE_RULE_PRODUCT_PREFIX}abc`)).toBe(true);
    expect(isSystemChargeItem('p-taco')).toBe(false);
  });

  it('evaluates payment-triggered and dining-option-restricted rules accurately', () => {
    const items = [
      makeItem({ id: 'i-1', productId: 'p-taco', unitPriceCents: 10000 }),
      makeItem({ id: 'i-2', productId: 'p-refresco', unitPriceCents: 5000 }),
    ];

    const rules: TaxChargeRule[] = [
      makeRule({
        id: 'r-com',
        name: 'Comisión',
        rateBps: 400, // 4%
        scope: 'ALL_ITEMS',
        excludedProductIds: ['p-refresco'],
        paymentMethodIds: ['pm-card'],
      }),
      makeRule({
        id: 'r-dom',
        name: 'Servicio reparto',
        rateBps: 1000, // 10%
        scope: 'PRODUCTS',
        productIds: ['p-taco', 'p-refresco'],
        paymentMethodIds: ['pm-card'],
        diningOptionIds: ['do-delivery'],
      }),
    ];

    // Paying with cash triggers nothing
    const cashRes = evaluatePaymentTriggeredRules({
      items,
      rules,
      productCategoryById: CAT_MAP,
      diningOptionId: 'do-dine',
      paymentMethodId: 'pm-card'.replace('card', 'cash'),
    });
    expect(cashRes.totalAddedCents).toBe(0);
    expect(cashRes.lines).toEqual([]);

    // Paying with card on dine-in triggers only Comisión on taco ($100 * 4% = $4.00)
    const cardDine = evaluatePaymentTriggeredRules({
      items,
      rules,
      productCategoryById: CAT_MAP,
      diningOptionId: 'do-dine',
      paymentMethodId: 'pm-card',
    });
    expect(cardDine.totalAddedCents).toBe(400);
    expect(cardDine.lines).toHaveLength(1);
    expect(cardDine.lines[0]?.name).toBe('Comisión');

    // Paying with card on delivery triggers both Comisión ($4) + Servicio reparto ($15)
    const cardDelivery = evaluatePaymentTriggeredRules({
      items,
      rules,
      productCategoryById: CAT_MAP,
      diningOptionId: 'do-delivery',
      paymentMethodId: 'pm-card',
    });
    expect(cardDelivery.totalAddedCents).toBe(1900);
    expect(cardDelivery.lines).toHaveLength(2);
  });

  it('extracts INCLUDED tax/charge rules without adding to totalAddedCents', () => {
    const items = [makeItem({ id: 'i-1', productId: 'p-taco', unitPriceCents: 11600 })];
    const rules = [
      makeRule({
        id: 'r-inc',
        name: 'IVA incluido',
        rateBps: 1600,
        taxType: 'INCLUDED',
        paymentMethodIds: ['pm-card'],
      }),
    ];

    const res = evaluatePaymentTriggeredRules({
      items,
      rules,
      productCategoryById: CAT_MAP,
      diningOptionId: 'do-dine',
      paymentMethodId: 'pm-card',
    });
    expect(res.totalAddedCents).toBe(0);
    expect(res.totalIncludedCents).toBe(1600);
  });

  it('excludes entire categories via excludedCategoryIds alongside excluded products', () => {
    const items = [
      makeItem({ id: 'i-taco', productId: 'p-taco', unitPriceCents: 3000 }),
      makeItem({ id: 'i-ques', productId: 'p-quesadilla', unitPriceCents: 4500 }),
      makeItem({ id: 'i-ref', productId: 'p-refresco', unitPriceCents: 3200 }),
    ];
    const rule = makeRule({
      id: 'r-ex-cat',
      name: 'IVA',
      rateBps: 1600,
      scope: 'ALL_ITEMS',
      excludedCategoryIds: ['cat-bebidas'],
      excludedProductIds: ['p-quesadilla'],
    });
    const map = buildOrderItemTaxesMap({
      items,
      rules: [rule],
      productCategoryById: CAT_MAP,
      diningOptionId: 'do-dine',
    });
    expect(map['i-taco']?.map((t) => t.id)).toEqual(['r-ex-cat']);
    expect(map['i-ques']).toBeUndefined();
    expect(map['i-ref']).toBeUndefined();
  });

  it('computes product-level toggle status and minimal patches across all scopes', () => {
    const allRule = makeRule({
      id: 'r-all',
      scope: 'ALL_ITEMS',
      excludedCategoryIds: ['cat-bebidas'],
      excludedProductIds: ['p-quesadilla'],
    });
    expect(getProductTaxRuleStatus(allRule, 'p-taco', 'cat-tacos').enabled).toBe(true);
    expect(getProductTaxRuleStatus(allRule, 'p-quesadilla', 'cat-tacos').enabled).toBe(false);
    expect(getProductTaxRuleStatus(allRule, 'p-refresco', 'cat-bebidas')).toMatchObject({
      enabled: false,
      canToggle: false,
    });
    expect(buildProductTaxRuleTogglePatch(allRule, 'p-taco', false)).toEqual({
      excludedProductIds: ['p-quesadilla', 'p-taco'],
    });
    expect(buildProductTaxRuleTogglePatch(allRule, 'p-quesadilla', true)).toEqual({
      excludedProductIds: [],
    });

    const catRule = makeRule({
      id: 'r-cat',
      scope: 'CATEGORIES',
      categoryIds: ['cat-tacos'],
    });
    expect(getProductTaxRuleStatus(catRule, 'p-taco', 'cat-tacos').enabled).toBe(true);
    expect(getProductTaxRuleStatus(catRule, 'p-refresco', 'cat-bebidas')).toMatchObject({
      enabled: false,
      canToggle: false,
    });

    const prodRule = makeRule({
      id: 'r-prod',
      scope: 'PRODUCTS',
      productIds: ['p-taco'],
    });
    expect(getProductTaxRuleStatus(prodRule, 'p-taco', 'cat-tacos').enabled).toBe(true);
    expect(buildProductTaxRuleTogglePatch(prodRule, 'p-quesadilla', true)).toEqual({
      productIds: ['p-taco', 'p-quesadilla'],
      excludedProductIds: [],
    });
    expect(buildProductTaxRuleTogglePatch(prodRule, 'p-taco', false)).toEqual({
      productIds: [],
    });
  });
});
