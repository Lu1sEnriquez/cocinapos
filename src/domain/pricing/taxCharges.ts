import type { OrderItemDraft, TaxRule, TaxType } from '../types';
import {
  SYSTEM_DELIVERY_FEE_PRODUCT_ID,
  SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID,
} from './channelFees';

export const SYSTEM_CHARGE_RULE_PRODUCT_PREFIX = 'sys-charge-rule:';

export type TaxChargeScope = 'ALL_ITEMS' | 'CATEGORIES' | 'PRODUCTS';

export interface TaxChargeRule {
  id: string;
  name: string;
  /** Rate in basis points (e.g. 1600 = 16%, 360 = 3.6%). */
  rateBps: number;
  /** 'ADDED' adds on top of item subtotal; 'INCLUDED' extracts from existing price for breakdown. */
  taxType: TaxType;
  isActive: boolean;
  scope: TaxChargeScope;
  /** Included category IDs when scope === 'CATEGORIES'. */
  categoryIds: string[];
  /** Included product IDs when scope === 'PRODUCTS'. */
  productIds: string[];
  /** Category IDs explicitly excluded in ALL_ITEMS or CATEGORIES scope. */
  excludedCategoryIds?: string[];
  /** Product IDs explicitly excluded in any scope. */
  excludedProductIds: string[];
  /** Empty = applies to all payment methods (evaluated on the order). Non-empty = activates only at checkout for matching methods. */
  paymentMethodIds: string[];
  /** Empty = applies to all dining options. Non-empty = activates only for matching dining options. */
  diningOptionIds: string[];
}

export interface EvaluatedChargeLine {
  ruleId: string;
  name: string;
  rateBps: number;
  taxType: TaxType;
  amountCents: number;
}

export interface EvaluatedPaymentCharges {
  totalAddedCents: number;
  totalIncludedCents: number;
  lines: EvaluatedChargeLine[];
}

export function isSystemChargeItem(productId: string): boolean {
  return (
    productId === SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID ||
    productId === SYSTEM_DELIVERY_FEE_PRODUCT_ID ||
    productId.startsWith(SYSTEM_CHARGE_RULE_PRODUCT_PREFIX)
  );
}

/**
 * Checks whether a given tax/charge rule applies to an order item under the current dining option.
 * Does NOT check `paymentMethodIds` (caller decides whether to evaluate order-level or checkout-level rules).
 */
export function doesRuleApplyToItem(
  rule: TaxChargeRule,
  item: Pick<OrderItemDraft, 'productId' | 'prepStatus'>,
  productCategoryById: Readonly<Record<string, string | null | undefined>>,
  diningOptionId: string | null
): boolean {
  if (!rule.isActive || rule.rateBps <= 0) {
    return false;
  }
  if (item.prepStatus === 'VOIDED' || isSystemChargeItem(item.productId)) {
    return false;
  }
  if (
    rule.diningOptionIds.length > 0 &&
    (!diningOptionId || !rule.diningOptionIds.includes(diningOptionId))
  ) {
    return false;
  }
  if (rule.excludedProductIds.includes(item.productId)) {
    return false;
  }
  const categoryId = productCategoryById[item.productId] ?? null;
  if (
    categoryId &&
    rule.excludedCategoryIds &&
    rule.excludedCategoryIds.includes(categoryId)
  ) {
    return false;
  }

  if (rule.scope === 'ALL_ITEMS') {
    return true;
  }
  if (rule.scope === 'PRODUCTS') {
    return rule.productIds.includes(item.productId);
  }
  // scope === 'CATEGORIES'
  return Boolean(categoryId && rule.categoryIds.includes(categoryId));
}

function getActiveItemNetBaseCents(item: OrderItemDraft): number {
  const modifiersTotal = item.modifiers.reduce(
    (sum, mod) => sum + mod.totalPriceDeltaCents,
    0
  );
  const grossCents = Math.max(0, item.unitPriceCents * item.quantity + modifiersTotal);
  const itemDiscountCents = Math.max(0, Math.min(grossCents, item.discountCents));
  return Math.max(0, grossCents - itemDiscountCents);
}

function computeRuleAmountForBase(
  baseCents: number,
  rateBps: number,
  taxType: TaxType
): number {
  if (baseCents <= 0 || rateBps <= 0) return 0;
  if (taxType === 'INCLUDED') {
    return Math.round((baseCents * rateBps) / (10_000 + rateBps));
  }
  return Math.round((baseCents * rateBps) / 10_000);
}

/**
 * Builds the `itemTaxesByItemId` map expected by `calculateOrderTotals` using all
 * active rules that apply unconditionally across ALL payment methods (`paymentMethodIds.length === 0`).
 */
export function buildOrderItemTaxesMap(params: {
  items: readonly OrderItemDraft[];
  rules: readonly TaxChargeRule[];
  productCategoryById: Readonly<Record<string, string | null | undefined>>;
  diningOptionId: string | null;
}): Record<string, TaxRule[]> {
  const { items, rules, productCategoryById, diningOptionId } = params;
  const orderLevelRules = rules.filter(
    (r) => r.isActive && r.rateBps > 0 && r.paymentMethodIds.length === 0
  );
  if (orderLevelRules.length === 0) {
    return {};
  }

  const map: Record<string, TaxRule[]> = {};
  for (const item of items) {
    const matched: TaxRule[] = [];
    for (const rule of orderLevelRules) {
      if (doesRuleApplyToItem(rule, item, productCategoryById, diningOptionId)) {
        matched.push({
          id: rule.id,
          name: rule.name,
          rateBps: rule.rateBps,
          taxType: rule.taxType,
        });
      }
    }
    if (matched.length > 0) {
      map[item.id] = matched;
    }
  }
  return map;
}

/**
 * Evaluates active rules restricted to specific payment methods (`paymentMethodIds.length > 0`)
 * for the selected payment method during checkout.
 */
export function evaluatePaymentTriggeredRules(params: {
  items: readonly OrderItemDraft[];
  rules: readonly TaxChargeRule[];
  productCategoryById: Readonly<Record<string, string | null | undefined>>;
  diningOptionId: string | null;
  paymentMethodId: string | null | undefined;
}): EvaluatedPaymentCharges {
  const { items, rules, productCategoryById, diningOptionId, paymentMethodId } = params;
  if (!paymentMethodId) {
    return { totalAddedCents: 0, totalIncludedCents: 0, lines: [] };
  }

  const triggeredRules = rules.filter(
    (r) =>
      r.isActive &&
      r.rateBps > 0 &&
      r.paymentMethodIds.length > 0 &&
      r.paymentMethodIds.includes(paymentMethodId)
  );
  if (triggeredRules.length === 0) {
    return { totalAddedCents: 0, totalIncludedCents: 0, lines: [] };
  }

  const lines: EvaluatedChargeLine[] = [];
  let totalAddedCents = 0;
  let totalIncludedCents = 0;

  for (const rule of triggeredRules) {
    let ruleBaseCents = 0;
    for (const item of items) {
      if (doesRuleApplyToItem(rule, item, productCategoryById, diningOptionId)) {
        ruleBaseCents += getActiveItemNetBaseCents(item);
      }
    }
    const amountCents = computeRuleAmountForBase(
      ruleBaseCents,
      rule.rateBps,
      rule.taxType
    );
    if (amountCents <= 0) continue;
    lines.push({
      ruleId: rule.id,
      name: rule.name,
      rateBps: rule.rateBps,
      taxType: rule.taxType,
      amountCents,
    });
    if (rule.taxType === 'ADDED') {
      totalAddedCents += amountCents;
    } else {
      totalIncludedCents += amountCents;
    }
  }

  return { totalAddedCents, totalIncludedCents, lines };
}

export interface ProductTaxRuleStatus {
  enabled: boolean;
  canToggle: boolean;
  reason: string;
}

/**
 * Evaluates whether a tax/charge rule applies to a single product in the catalog editor
 * and whether toggling it directly at the product level is valid without altering the rule's scope.
 */
export function getProductTaxRuleStatus(
  rule: TaxChargeRule,
  productId: string,
  categoryId: string | null
): ProductTaxRuleStatus {
  const isExcludedProduct = rule.excludedProductIds.includes(productId);
  const isExcludedCategory = Boolean(
    categoryId && rule.excludedCategoryIds?.includes(categoryId)
  );
  const inactiveSuffix = rule.isActive ? '' : ' · Regla inactiva';

  if (rule.scope === 'PRODUCTS') {
    const included = rule.productIds.includes(productId) && !isExcludedProduct;
    return {
      enabled: included,
      canToggle: true,
      reason: `${included ? 'Incluido en esta regla' : 'No incluido'}${inactiveSuffix}`,
    };
  }

  if (rule.scope === 'CATEGORIES') {
    const inCategory = Boolean(categoryId && rule.categoryIds.includes(categoryId));
    if (!inCategory || isExcludedCategory) {
      return {
        enabled: false,
        canToggle: false,
        reason: isExcludedCategory
          ? 'Categoría excluida en esta regla'
          : 'Categoría fuera de esta regla',
      };
    }
    return {
      enabled: !isExcludedProduct,
      canToggle: true,
      reason: `${isExcludedProduct ? 'Excluido de esta regla' : 'Aplica por categoría'}${inactiveSuffix}`,
    };
  }

  // scope === 'ALL_ITEMS'
  if (isExcludedCategory) {
    return {
      enabled: false,
      canToggle: false,
      reason: 'Categoría excluida en esta regla',
    };
  }
  return {
    enabled: !isExcludedProduct,
    canToggle: true,
    reason: `${isExcludedProduct ? 'Excluido de esta regla' : 'Aplica a este producto'}${inactiveSuffix}`,
  };
}

/**
 * Builds the minimal TaxChargeRule patch to enable or disable a single product without changing rule scope.
 */
export function buildProductTaxRuleTogglePatch(
  rule: TaxChargeRule,
  productId: string,
  enabled: boolean
): Partial<Omit<TaxChargeRule, 'id'>> {
  if (rule.scope === 'PRODUCTS') {
    return enabled
      ? {
          productIds: [...new Set([...rule.productIds, productId])],
          excludedProductIds: rule.excludedProductIds.filter((id) => id !== productId),
        }
      : {
          productIds: rule.productIds.filter((id) => id !== productId),
        };
  }
  return {
    excludedProductIds: enabled
      ? rule.excludedProductIds.filter((id) => id !== productId)
      : [...new Set([...rule.excludedProductIds, productId])],
  };
}
