import type { PrinterConfig } from '@/data/device-config/schemas';
import type { PinSecuritySettings, StaffMember } from '@/domain/auth/pinAuth';
import type { OnlineMenuConfig } from '@/domain/online-menu/onlineMenu';
import type { TaxChargeRule } from '@/domain/pricing/taxCharges';
import type {
  KitchenRoundPrintMode,
  ThermalPaperWidth,
  ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import type {
  ThermalLogoMode,
  ThermalLogoRaster,
  ThermalLogoSize,
} from '@/domain/printing/thermalLogo';
import type { CashMovementRecord, ShiftRecord } from '@/domain/shifts/shift';
import type { FloorRoom } from '@/domain/tables/floorMap';
import type {
  KdsMode,
  KitchenBatchDraft,
  KitchenEvent,
  OrderItemDraft,
} from '@/domain/types';
import type {
  PosPageConfig,
  SeedCustomer,
  SeedDiningTable,
  TaqueriaCatalogSnapshot,
} from './seed/taqueriaSeed';

export type TileVisualStyle = 'MODERN_PHOTO' | 'LOYVERSE_CLASSIC';
export type TileBorderRadiusPreset = 'SQUARE' | 'SOFT' | 'ROUNDED';
export type ModifierControlStyle = 'CARDS_WITH_INDICATORS' | 'LOYVERSE_LIST';
export type PosOperationMode = 'RESTAURANT' | 'BASIC_POS';

export type ReceiptQrMode =
  | 'ONLINE_MENU'
  | 'WHATSAPP'
  | 'BILLING_WHATSAPP'
  | 'GOOGLE_REVIEWS';

export interface StoreProfile {
  organizationName: string;
  storeName: string;
  logoUrl: string | null;
  phone: string;
  address: string;
  receiptHeader?: string;
  receiptFooter: string;
  receiptShowLogo?: boolean;
  receiptShowStoreName?: boolean;
  receiptShowAddress?: boolean;
  receiptShowPhone?: boolean;
  receiptShowOrderNotes?: boolean;
  receiptShowOnlineMenuQr?: boolean;
  receiptQrMode?: ReceiptQrMode;
  receiptOnlineMenuQrLabel?: string;
  receiptBillingWhatsappPhone?: string;
  thermalLogoSourceUrl?: string | null;
  thermalLogoMode?: ThermalLogoMode;
  thermalLogoThreshold?: number;
  thermalLogoInvert?: boolean;
  thermalLogoSize?: ThermalLogoSize;
  thermalLogoPreviewUri?: string | null;
  thermalLogoRaster?: ThermalLogoRaster | null;
}

export interface RefundRecord {
  id: string;
  orderId: string;
  orderDisplayNumber: string;
  amountCents: number;
  reason: string;
  itemIds: string[];
  methodType: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
  createdAt: string;
}

export interface PosLayoutPrefs {
  operationMode: PosOperationMode;
  mobileColumns: 2 | 3;
  tabletColumns: 3 | 4 | 5;
  tileStyle: TileVisualStyle;
  tileRadius: TileBorderRadiusPreset;
  tileBorderWidth: 0 | 1 | 2;
  modifierStyle: ModifierControlStyle;
  showPriceOnGrid: boolean;
  showTableZoneAndCapacity: boolean;
  enableSeatSelection: boolean;
  enableCourses: boolean;
  enableWaiterMode: boolean;
  allowWaiterCheckout?: boolean;
  enableDeliveryBoard: boolean;
  enableOrderStatusSemaphore?: boolean;
  enableCardTips: boolean;
  enableSounds: boolean;
  enableFloorMap: boolean;
  showFloorChairs: boolean;
  floorMapCols: number;
  floorMapRows: number;
  thermalPaperWidth: ThermalPaperWidth;
  kitchenRoundPrintMode?: KitchenRoundPrintMode;
}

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
  shiftId?: string | null;
  paymentMethodId: string;
  paymentMethodNameSnapshot?: string | null;
  methodTypeSnapshot?: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER' | null;
  commissionBpsSnapshot?: number;
  idempotencyKey: string;
  amountCents: number;
  tenderedCents: number;
  changeCents: number;
  tipCents: number;
  createdBy: string | null;
  createdAt: string;
}

export interface PersistedStoreSettings {
  storeProfile: StoreProfile;
  kdsMode: KdsMode;
  pinSecurity: PinSecuritySettings;
  autoPrintKitchenOnSend: boolean;
  catalogUpdatedAt: string | null;
  floorMapGrid: { cols: number; rows: number };
  onlineMenuConfig?: OnlineMenuConfig;
  seedVersion?: number;
}

export interface PersistedStoreState extends PersistedStoreSettings {
  onlineMenuConfig: OnlineMenuConfig;
  floorRooms: FloorRoom[];
  printers: PrinterConfig[];
  taxChargeRules: TaxChargeRule[];
  posPages: PosPageConfig[];
  kdsStationAssignments: Record<string, string[]>;
  staffMembers: StaffMember[];
  customers: SeedCustomer[];
}

export interface PersistedSharedStateBundle {
  catalog: TaqueriaCatalogSnapshot;
  settings: PersistedStoreSettings;
  floorRooms: FloorRoom[];
  printers: PrinterConfig[];
  taxChargeRules: TaxChargeRule[];
  posPages: PosPageConfig[];
  kdsStationAssignments: Record<string, string[]>;
  staffMembers: StaffMember[];
  customers: SeedCustomer[];
}

export interface PosRepository {
  initialize(): Promise<void>;
  loadCatalog(): Promise<TaqueriaCatalogSnapshot>;
  loadStoreState(): Promise<PersistedStoreState>;
  loadOrders(): Promise<PersistedOrderRecord[]>;
  loadShifts(): Promise<ShiftRecord[]>;
  loadRefunds(): Promise<RefundRecord[]>;
  loadPaymentInfoByOrderId(): Promise<Record<string, ThermalTicketPaymentInfo>>;
  nextOrderDisplayNumber(deviceCode: string, businessDate: string): Promise<string>;
  saveOrder(order: PersistedOrderRecord, events?: readonly KitchenEvent[]): Promise<void>;
  recordPayment(payment: PersistedPaymentInput, updatedOrder: PersistedOrderRecord): Promise<void>;
  setVariantAvailability(
    storeId: string,
    variantId: string,
    isAvailable: boolean,
    remainingQty?: number | null
  ): Promise<void>;
  saveCatalogSnapshot(catalog: TaqueriaCatalogSnapshot): Promise<void>;
  saveStoreSettings(
    storeId: string,
    organizationId: string,
    settings: PersistedStoreSettings
  ): Promise<void>;
  saveFloorRoomsAndTables(
    storeId: string,
    rooms: readonly FloorRoom[],
    tables: readonly SeedDiningTable[]
  ): Promise<void>;
  saveCustomers(organizationId: string, customers: readonly SeedCustomer[]): Promise<void>;
  saveStaffMembers(
    storeId: string,
    organizationId: string,
    staff: readonly StaffMember[]
  ): Promise<void>;
  savePrinters(storeId: string, printers: readonly PrinterConfig[]): Promise<void>;
  saveTaxChargeRules(storeId: string, rules: readonly TaxChargeRule[]): Promise<void>;
  savePosPages(storeId: string, pages: readonly PosPageConfig[]): Promise<void>;
  saveKdsStationAssignments(
    storeId: string,
    assignments: Readonly<Record<string, string[]>>
  ): Promise<void>;
  saveSharedStateBundle(bundle: PersistedSharedStateBundle): Promise<void>;
  saveShift(storeId: string, shift: ShiftRecord): Promise<void>;
  saveCashMovement(shiftId: string, movement: CashMovementRecord): Promise<void>;
  saveRefund(refund: RefundRecord, paymentMethodId: string): Promise<void>;
  wipeTransactionalData?(): Promise<void>;
  loadLocalConfig(key: string): Promise<string | null>;
  saveLocalConfig(key: string, valueJson: string): Promise<void>;
}
