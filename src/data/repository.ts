import type { KitchenBatchDraft, KitchenEvent, OrderItemDraft } from '@/domain/types';
import type { TaqueriaCatalogSnapshot } from './seed/taqueriaSeed';

export interface PersistedOrderRecord {
  id: string;
  storeId: string;
  deviceId: string | null;
  businessDate: string;
  displayNumber: string;
  source: 'POS' | 'WAITER' | 'WEB_WHATSAPP';
  approvalStatus: 'APPROVED' | 'PENDING_REVIEW' | 'REJECTED';
  status: 'OPEN' | 'PAID' | 'VOIDED' | 'MERGED';
  diningOptionId: string | null;
  tableId: string | null;
  customerId?: string | null;
  customerNameSnapshot?: string | null;
  customerPhoneSnapshot?: string | null;
  orderName: string | null;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  tipCents: number;
  totalCents: number;
  paidCents: number;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  batches: KitchenBatchDraft[];
  items: OrderItemDraft[];
}

export interface PersistedPaymentInput {
  id: string;
  orderId: string;
  paymentMethodId: string;
  idempotencyKey: string;
  amountCents: number;
  tenderedCents: number;
  changeCents: number;
  tipCents: number;
  createdBy: string | null;
  createdAt: string;
}

export interface PosRepository {
  initialize(): Promise<void>;
  loadCatalog(): Promise<TaqueriaCatalogSnapshot>;
  loadOrders(): Promise<PersistedOrderRecord[]>;
  nextOrderDisplayNumber(deviceCode: string, businessDate: string): Promise<string>;
  saveOrder(order: PersistedOrderRecord, events?: readonly KitchenEvent[]): Promise<void>;
  recordPayment(payment: PersistedPaymentInput, updatedOrder: PersistedOrderRecord): Promise<void>;
  setVariantAvailability(
    storeId: string,
    variantId: string,
    isAvailable: boolean,
    remainingQty?: number | null
  ): Promise<void>;
  loadLocalConfig(key: string): Promise<string | null>;
  saveLocalConfig(key: string, valueJson: string): Promise<void>;
}
