export type ProductType = 'SINGLE' | 'COMBO';
export type PricingType = 'FIXED' | 'VARIABLE';
export type TaxType = 'INCLUDED' | 'ADDED';
export type DiscountType = 'PERCENT' | 'FIXED';
export type DiscountScope = 'ORDER' | 'ITEM';
export type KdsMode = 'ONE_TAP' | 'TWO_STEP';

export type PrepStatus =
  | 'DRAFT'
  | 'HOLD'
  | 'QUEUED'
  | 'COOKING'
  | 'READY'
  | 'SERVED'
  | 'VOIDED';

export type KitchenEventType =
  | 'SENT'
  | 'FIRED'
  | 'STARTED'
  | 'READY'
  | 'SERVED'
  | 'VOIDED'
  | 'RECALLED';

export interface Product {
  id: string;
  organizationId: string;
  categoryId: string | null;
  name: string;
  productType: ProductType;
  prepMinutes: number;
  sellStandalone: boolean;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string | null;
  option1Value: string | null;
  option2Value: string | null;
  pricingType: PricingType;
  defaultPriceCents: number;
  costCents: number;
  isDefault: boolean;
}

export interface VariantStoreOverride {
  id: string;
  variantId: string;
  storeId: string;
  diningOptionId: string | null;
  stationId: string | null;
  priceCents: number | null;
  isAvailable: boolean;
  remainingQty: number | null;
}

export interface ResolvedVariantConfig {
  priceCents: number;
  stationId: string | null;
  isAvailable: boolean;
  remainingQty: number | null;
}

export interface ModifierGroup {
  id: string;
  organizationId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  sortOrder: number;
}

export interface Modifier {
  id: string;
  groupId: string;
  name: string;
  priceDeltaCents: number;
  costDeltaCents: number;
  isAllergy: boolean;
  isDefault: boolean;
  isAvailable: boolean;
  triggersGroupId: string | null;
  sortOrder: number;
  iconName?: string | null;
  imageUrl?: string | null;
}

export interface ComboSlot {
  id: string;
  comboProductId: string;
  name: string;
  requiredQty: number;
  allowGroupIdentical: boolean;
  sortOrder: number;
}

export interface ComboSlotOption {
  id: string;
  slotId: string;
  variantId: string;
  priceDeltaCents: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface TaxRule {
  id: string;
  name: string;
  rateBps: number;
  taxType: TaxType;
}

export interface DiscountRule {
  id: string;
  name: string;
  discountType: DiscountType;
  value: number; // bps when PERCENT, cents when FIXED
  scope: DiscountScope;
}

export interface OrderItemModifierDraft {
  id: string;
  orderItemId: string;
  parentItemModifierId: string | null;
  modifierId: string;
  groupNameSnapshot: string;
  modifierNameSnapshot: string;
  quantity: number;
  unitPriceDeltaCents: number;
  totalPriceDeltaCents: number;
  costDeltaCents: number;
  isAllergy: boolean;
}

export interface OrderItemDraft {
  id: string;
  orderId: string;
  kitchenBatchId: string | null;
  parentItemId: string | null;
  comboSlotId: string | null;
  productId: string;
  variantId: string;
  stationId: string | null;
  productNameSnapshot: string;
  variantNameSnapshot: string | null;
  seatNumber: number;
  courseNumber: number;
  quantity: number;
  unitPriceCents: number;
  allocatedPriceCents: number;
  unitCostCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  prepMinutes: number;
  prepStatus: PrepStatus;
  fireAt: string | null;
  startedAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  notes: string | null;
  hasAllergy: boolean;
  voidReason: string | null;
  voidedBy: string | null;
  voidedAt: string | null;
  modifiers: OrderItemModifierDraft[];
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  includedTaxCents: number;
  addedTaxCents: number;
  taxCents: number;
  deliveryFeeCents: number;
  tipCents: number;
  totalCents: number;
  paidCents: number;
  balanceDueCents: number;
}

export interface KitchenBatchDraft {
  id: string;
  orderId: string;
  batchNumber: number;
  sentBy: string;
  sentAt: string;
  recallCount: number;
}

export interface KitchenEvent {
  id: string;
  storeId: string;
  orderId: string;
  orderItemId: string | null;
  kitchenBatchId: string | null;
  stationId: string | null;
  eventType: KitchenEventType;
  actorUserId: string | null;
  metadataJson: string;
  createdAt: string;
}

export type OrderKitchenOverallState =
  | 'DRAFT'
  | 'HOLD'
  | 'QUEUED'
  | 'COOKING'
  | 'PARTIAL_READY'
  | 'READY'
  | 'SERVED';

export interface OrderKitchenSummary {
  totalItems: number;
  holdCount: number;
  queuedCount: number;
  cookingCount: number;
  readyCount: number;
  servedCount: number;
  voidedCount: number;
  overallState: OrderKitchenOverallState;
  shouldNotifyPickup: boolean;
}

export interface AllDayItemSummary {
  key: string;
  productId: string;
  variantId: string;
  productName: string;
  variantName: string | null;
  stationId: string | null;
  modifierSummary: string;
  totalQuantity: number;
}
