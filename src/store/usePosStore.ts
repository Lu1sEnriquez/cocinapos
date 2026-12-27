import * as Network from 'expo-network';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { getPosRepository } from '@/data';
import {
  getNativeHostStatus,
  isNativeLanModuleAvailable,
  startNativeHostServer,
  stopNativeHostServer,
  type NativeBluetoothListResult,
} from '@/data/native/cocinaLanNative';
import {
  discoverLanPrintersViaHub,
  listPairedBluetoothPrinters,
  printViaBluetoothOrHost,
  printViaLanHub,
  type LanDiscoverResult,
} from '@/data/printing/thermalPrintService';
import {
  publishOnlineMenuSnapshot,
  uploadCatalogInlineMediaToCloud,
} from '@/data/online-menu/onlineMenuClient';
import { lanSyncClient } from '@/data/sync/lanSyncClient';
import type {
  DeviceMode,
  PosViewMode,
  PrinterConfig,
} from '@/data/device-config/schemas';
import {
  buildDefaultStaffMembers,
  DEFAULT_PIN_SECURITY_SETTINGS,
  hasDefaultDemoPins,
  isValidPinFormat,
  type PinSecuritySettings,
  type StaffMember,
  type StaffRole,
} from '@/domain/auth/pinAuth';
import {
  buildStarterStationsForPreset,
  getBusinessPreset,
  type BusinessPresetId,
} from '@/domain/onboarding/presets';
import {
  buildDefaultOnlineMenuConfig,
  buildOnlineMenuSnapshot,
  buildPublicMenuUrl,
  collectOnlineMenuInlineMedia,
  isLegacyPlaceholderMenuUrl,
  mergeOnlineMenuConfig,
  resolveDefaultOnlineMenuApiUrl,
  resolveDefaultOnlineMenuBaseUrl,
  resolveReceiptQrPayload,
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  type OnlineMenuConfig,
} from '@/domain/online-menu/onlineMenu';
import {
  evaluateDeviceJoinAlert,
  evaluateLanStatusTransitionAlert,
  type LanLiveAlert,
} from '@/domain/sync/lanAlerts';
import {
  mergeOrderLists,
  normalizeHubWsUrl,
  sanitizeDeviceCode,
  shouldAcceptCatalogOverlay,
  type LanDeviceConfig,
  type LanOfflineOutbox,
  type LanSyncConnectionState,
  type LanSyncEnvelope,
  type SharedCatalogOverlay,
} from '@/domain/sync/lanSync';
import {
  upsertConnectedDevice,
  type ConnectedLanDevice,
  type LanNetworkRole,
} from '@/domain/sync/localHost';
import type {
  ModifierControlStyle,
  PersistedOrderRecord,
  PersistedSharedStateBundle,
  PersistedStoreSettings,
  PosLayoutPrefs,
  PosOperationMode,
  RefundRecord,
  StoreProfile,
  TileBorderRadiusPreset,
  TileVisualStyle,
} from '@/data/repository';
import {
  buildTaqueriaSeedData,
  TAQUERIA_IDS,
  type PosPageConfig,
  type ProductTileForm,
  type SeedCategory,
  type SeedCustomer,
  type SeedDiningOption,
  type SeedDiningTable,
  type SeedPaymentMethod,
  type SeedProductMeta,
  type SeedStation,
  type TableShape,
  type TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import {
  buildDefaultStoreProfile,
  UI_PREFS_STORAGE_KEY,
  type LocalDeviceUiPrefs,
} from '@/data/sqlite/legacyMigration';
import type { BrandThemeId, ColorSchemeMode } from '@/ui/theme';
import {
  buildComboOrderItems,
  resolveEffectiveModifiers,
  wouldCreateModifierCycle,
  type ComboSlotSelection,
  type GroupModifierInput,
} from '@/domain/combos/builder';
import {
  buildValidatedComboCatalogEntries,
  type SaveComboProductInput,
} from '@/domain/combos/comboCatalog';
import {
  deriveOrderKitchenSummary,
  dispatchKitchenBatch,
  fireCourse,
  mergeOrAppendDraftItem,
  transitionPrepStatus,
} from '@/domain/kitchen/kds';
import {
  deriveOrderSemaphoreStage,
  getNextSemaphoreStage,
  transitionOrderItemsToSemaphoreStage,
  type OrderSemaphoreStage,
} from '@/domain/kitchen/orderSemaphore';
import { composeCustomerNotesWithMapsUrl } from '@/domain/online-menu/courierDispatch';
import {
  buildCancelledOpenOrder,
  buildSwappedTableOrders,
} from '@/domain/kitchen/orderTableOps';
import {
  calculateCashChange,
  calculateModifierLineCents,
  calculateOrderTotals,
  resolveVariantConfig,
} from '@/domain/pricing/calculator';
import {
  applyChannelPriceMarkupCents,
  formatBpsPercent,
  SYSTEM_DELIVERY_FEE_PRODUCT_ID,
  SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID,
} from '@/domain/pricing/channelFees';
import {
  buildOrderItemTaxesMap,
  SYSTEM_CHARGE_RULE_PRODUCT_PREFIX,
  type TaxChargeRule,
} from '@/domain/pricing/taxCharges';
import {
  buildDuplicateTableName,
  clampBackgroundOpacity,
  clampCanvasAspectRatio,
  clampFloorGridConfig,
  clampTableOverlayOpacity,
  DEFAULT_FLOOR_COLS,
  DEFAULT_FLOOR_ROWS,
  expandRoomCanvas,
  getDefaultElementSpan,
  getDefaultTableSpan,
  hasFreeCanvasCoords,
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
  MAX_TABLE_SPAN,
  MIN_TABLE_SPAN,
  moveElementOnFreeCanvas,
  moveTableOnFloorGrid,
  moveTableOnFreeCanvas,
  normalizeBackgroundFit,
  recalculateRoomBounds,
  reconcileFloorRoomsAndTables,
  resizeElementOnFreeCanvas,
  resizeTableOnFloorGrid,
  resizeTableOnFreeCanvas,
  rotateElementOnFreeCanvas,
  rotateTableOnFloorGrid,
  rotateTableOnFreeCanvas,
  setElementRotationOnFreeCanvas,
  setTableRotationOnFreeCanvas,
  type FloorBackgroundFit,
  type FloorCanvasExpandDirection,
  type FloorElement,
  type FloorElementType,
  type FloorRoom,
} from '@/domain/tables/floorMap';
import {
  buildEscPosPayload,
  buildThermalTicketLines,
  encodeEscPosPayloadBase64,
  findReceiptBoldLineIndices,
  type KitchenRoundPrintMode,
  type ThermalTicketKind,
  type ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import {
  buildPrintContentFingerprint,
  buildPrintJobKey,
  evaluatePrintGuard,
  recordCompletedPrint,
  type PrintGuardDecision,
  type PrintRecord,
} from '@/domain/printing/printGuard';
import {
  buildKitchenPrintJobs,
  buildTestTicketLines,
  isPrinterVisibleToDevice,
  mergeRemoteSharedPrinters,
  resolvePrintersForDevice,
  validatePrinterInput,
} from '@/domain/printing/printerRouter';
import {
  parseStoreBackupJson,
  serializeStoreBackup,
} from '@/domain/backup/storeBackup';
import {
  computeShiftSummary,
  type CashMovementRecord,
  type CashMovementType,
  type ShiftPaymentEntry,
  type ShiftRecord,
} from '@/domain/shifts/shift';
import type {
  KdsMode,
  KitchenEvent,
  Modifier,
  ModifierGroup,
  OrderItemDraft,
  PrepStatus,
  PricingType,
  ProductVariant,
  VariantStoreOverride,
} from '@/domain/types';
import { getLocalBusinessDate } from '@/utils/format';
import { createUuid } from '@/utils/id';

export type {
  ModifierControlStyle,
  PosLayoutPrefs,
  PosOperationMode,
  RefundRecord,
  StoreProfile,
  TileBorderRadiusPreset,
  TileVisualStyle,
};

export interface KitchenPrintDispatchSummary {
  attempted: boolean;
  okCount: number;
  printerNames: string[];
  failed: { printerName: string; error: string }[];
}

export const DEFAULT_POS_LAYOUT_PREFS: PosLayoutPrefs = {
  operationMode: 'RESTAURANT',
  mobileColumns: 3,
  tabletColumns: 4,
  tileStyle: 'MODERN_PHOTO',
  tileRadius: 'SOFT',
  tileBorderWidth: 1,
  modifierStyle: 'CARDS_WITH_INDICATORS',
  showPriceOnGrid: true,
  showTableZoneAndCapacity: false,
  enableSeatSelection: true,
  enableCourses: false,
  enableWaiterMode: true,
  allowWaiterCheckout: false,
  enableDeliveryBoard: false,
  enableOrderStatusSemaphore: false,
  enableCardTips: true,
  enableSounds: true,
  enableFloorMap: true,
  showFloorChairs: false,
  floorMapCols: DEFAULT_FLOOR_COLS,
  floorMapRows: DEFAULT_FLOOR_ROWS,
  thermalPaperWidth: 80,
  kitchenRoundPrintMode: 'NEW_ONLY',
};

interface AddSingleItemParams {
  productId: string;
  variantId: string;
  quantity?: number;
  customUnitPriceCents?: number;
  modifierInputs?: readonly GroupModifierInput[];
  notes?: string | null;
  seatNumber?: number;
  courseNumber?: number;
}

export interface ImportWhatsappOrderItemInput {
  productId: string;
  variantId: string;
  quantity: number;
  notes: string | null;
  isCombo: boolean;
  modifierInputs: GroupModifierInput[];
  comboSlotSelections: ComboSlotSelection[] | null;
}

export interface ImportWhatsappOrderParams {
  targetMode: 'NEW_ORDER' | 'APPEND_ACTIVE';
  orderRef: string | null;
  diningOptionId: string | null;
  tableId: string | null;
  customer: {
    name: string;
    phone: string | null;
    address: string | null;
    references: string | null;
  };
  paymentMethod: string | null;
  cashChangeFor?: string | null;
  scheduledTime?: string | null;
  deliveryZoneName?: string | null;
  deliveryFeeCents?: number;
  includeDeliveryLine?: boolean;
  deliveryLineLabel?: string | null;
  gpsUrl?: string | null;
  promoLabel?: string | null;
  verifiedCouponDiscountCents?: number;
  generalNotes: string | null;
  items: readonly ImportWhatsappOrderItemInput[];
}

interface AddComboItemParams {
  comboProductId: string;
  comboVariantId: string;
  slotSelections: readonly ComboSlotSelection[];
  quantity?: number;
  notes?: string | null;
  seatNumber?: number;
  courseNumber?: number;
}

interface PayOrderChargeLineInput {
  ruleId: string;
  name: string;
  rateBps: number;
  amountCents: number;
}

interface PayOrderParams {
  orderId: string;
  paymentMethodId: string;
  tenderedCents: number;
  tipCents?: number;
  surchargeCents?: number;
  chargeLines?: readonly PayOrderChargeLineInput[];
}

interface PosStoreState {
  isReady: boolean;
  isLoading: boolean;
  error: string | null;
  catalog: TaqueriaCatalogSnapshot | null;
  orders: PersistedOrderRecord[];
  activeOrderId: string | null;
  posViewMode: PosViewMode;
  kdsMode: KdsMode;
  brandThemeId: BrandThemeId;
  colorSchemeMode: ColorSchemeMode;
  showProductImages: boolean;
  storeProfile: StoreProfile;
  onlineMenuConfig: OnlineMenuConfig;
  posLayoutPrefs: PosLayoutPrefs;
  posPages: PosPageConfig[];
  activePageId: string;
  lastSyncedAt: string | null;
  catalogUpdatedAt: string | null;
  lanConfig: LanDeviceConfig;
  lanConnectionState: LanSyncConnectionState;
  lanLastError: string | null;
  lanPendingCount: number;
  nativeHostSupported: boolean;
  nativeHostRunning: boolean;
  nativeHostIp: string | null;
  nativeHostClientsCount: number;
  nativeHostError: string | null;
  connectedDevices: ConnectedLanDevice[];
  lanLiveAlert: LanLiveAlert | null;
  dismissLanLiveAlert: () => void;
  kdsStationAssignments: Record<string, string[]>;
  taxChargeRules: TaxChargeRule[];
  floorRooms: FloorRoom[];
  customers: SeedCustomer[];
  staffMembers: StaffMember[];
  activeStaffId: string | null;
  pinSecurity: PinSecuritySettings;
  lockedDeviceMode: DeviceMode | null;
  onboardingCompleted: boolean;
  posTourCompleted: boolean;
  printers: PrinterConfig[];
  autoPrintKitchenOnSend: boolean;
  printingJobKeys: Record<string, boolean>;
  printHistoryByKey: Record<string, PrintRecord>;
  shifts: ShiftRecord[];
  refunds: RefundRecord[];
  paymentInfoByOrderId: Record<string, ThermalTicketPaymentInfo>;
  shiftPromptDismissed: boolean;
  draftDiningOptionId: string | null;
  draftTableId: string | null;
  draftCustomerId: string | null;
  draftOrderName: string;
  draftNotes: string;
  activeSeatNumber: number;
  activeCourseNumber: number;
  draftSource: 'POS' | 'WAITER' | 'WEB_WHATSAPP';

  bootstrap: () => Promise<void>;
  setActiveSeatNumber: (seatNumber: number) => void;
  setActiveCourseNumber: (courseNumber: number) => void;
  setActiveStaff: (staffId: string | null) => void;
  setLockedDeviceMode: (mode: DeviceMode | null) => void;
  updatePinSecurity: (patch: Partial<PinSecuritySettings>) => void;
  updateLanConfig: (patch: Partial<LanDeviceConfig>) => void;
  setNetworkRole: (
    role: LanNetworkRole,
    options?: { hubUrl?: string; port?: number }
  ) => Promise<{ ok: boolean; error?: string }>;
  refreshLocalDeviceIp: () => Promise<string | null>;
  waitForLanConnection: (
    timeoutMs?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  setKdsStationAssignment: (deviceCode: string, stationIds: string[]) => void;
  reconnectLanHub: () => void;
  setAutoPrintKitchenOnSend: (enabled: boolean) => void;
  addPrinter: (input: Omit<PrinterConfig, 'id'>) => PrinterConfig;
  updatePrinter: (id: string, patch: Partial<PrinterConfig>) => void;
  deletePrinter: (id: string) => void;
  discoverLanPrinters: (port?: number) => Promise<LanDiscoverResult>;
  listBluetoothPrinters: () => Promise<NativeBluetoothListResult>;
  testPrinter: (printerId: string) => Promise<{ ok: boolean; error?: string }>;
  testPrinterDraft: (
    draft: Omit<PrinterConfig, 'id'>
  ) => Promise<{ ok: boolean; error?: string }>;
  addStation: (input: { name: string; color?: string }) => SeedStation;
  updateStation: (id: string, patch: { name?: string; color?: string }) => void;
  deleteStation: (id: string) => void;
  assignProductsToStation: (
    stationId: string,
    productIds: readonly string[],
    mode: 'REPLACE' | 'ADD'
  ) => void;
  resetCatalogToDefaultSeed: () => void;
  completeOnboarding: (input: {
    organizationName: string;
    storeName: string;
    businessPresetId?: BusinessPresetId;
    adminPin?: string;
    menuMode: 'DEMO' | 'BLANK';
  }) => void;
  markOnboardingCompletedOnly: () => void;
  markPosTourCompleted: () => void;
  resetPosTour: () => void;
  reopenOnboarding: () => void;
  checkOrderPrintStatus: (
    order: PersistedOrderRecord,
    kind: ThermalTicketKind
  ) => PrintGuardDecision;
  recordManualPrint: (
    order: PersistedOrderRecord,
    kind: ThermalTicketKind,
    printerName?: string | null
  ) => void;
  printOrderTicketLan: (params: {
    order: PersistedOrderRecord;
    kind: ThermalTicketKind;
    payment?: ThermalTicketPaymentInfo | null;
    printerId?: string;
    openCashDrawer?: boolean;
    forceReprint?: boolean;
  }) => Promise<{
    ok: boolean;
    printerName?: string;
    error?: string;
    blockedReason?: 'IN_FLIGHT' | 'ALREADY_PRINTED';
    previousRecord?: PrintRecord;
  }>;
  addStaffMember: (input: {
    name: string;
    role: StaffRole;
    pin: string;
  }) => StaffMember;
  updateStaffMember: (
    id: string,
    patch: {
      name?: string;
      role?: StaffRole;
      pin?: string;
      isActive?: boolean;
    }
  ) => void;
  openWaiterTable: (tableId: string | null) => void;
  setPosViewMode: (mode: PosViewMode) => void;
  setKdsMode: (mode: KdsMode) => void;
  setBrandTheme: (brandThemeId: BrandThemeId) => void;
  setColorSchemeMode: (colorSchemeMode: ColorSchemeMode) => void;
  setShowProductImages: (show: boolean) => void;
  updateStoreProfile: (patch: Partial<StoreProfile>) => void;
  updateOnlineMenuConfig: (patch: Partial<OnlineMenuConfig>) => void;
  publishOnlineMenu: () => Promise<{
    ok: boolean;
    publicUrl?: string;
    remainingToday?: number;
    error?: string;
    skippedLocalImages?: number;
  }>;
  updatePosLayoutPrefs: (patch: Partial<PosLayoutPrefs>) => void;
  applyOperationMode: (mode: PosOperationMode) => void;
  openShift: (openingCashCents: number, openedByName?: string) => ShiftRecord;
  addCashMovement: (input: {
    type: CashMovementType;
    amountCents: number;
    reason: string;
  }) => CashMovementRecord;
  closeShift: (input: {
    countedCashCents: number;
    notes?: string | null;
  }) => ShiftRecord;
  dismissShiftPrompt: () => void;
  refundOrder: (input: {
    orderId: string;
    amountCents: number;
    reason: string;
    itemIds?: string[];
    methodType?: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
  }) => RefundRecord;
  setActivePageId: (pageId: string) => void;
  addPosPage: (name: string) => void;
  renamePosPage: (pageId: string, name: string) => void;
  setPageSlot: (pageId: string, slotIndex: number, productId: string | null) => void;
  swapPageSlots: (pageId: string, fromSlotIndex: number, toSlotIndex: number) => void;
  deletePosPage: (pageId: string) => void;
  triggerManualSync: () => Promise<void>;
  exportStoreBackup: () => {
    json: string;
    filename: string;
    ordersCount: number;
    productsCount: number;
    sizeKb: number;
  } | null;
  importStoreBackup: (
    rawJson: string
  ) => Promise<{ ok: boolean; error?: string; summary?: string }>;
  unlinkAndWipeClientDevice: () => Promise<{ ok: boolean; error?: string }>;
  createCustomer: (input: {
    name: string;
    phone?: string;
    defaultAddress?: string;
    notes?: string;
  }) => SeedCustomer;
  updateCustomer: (
    customerId: string,
    patch: {
      name: string;
      phone?: string | null;
      defaultAddress?: string | null;
      notes?: string | null;
    }
  ) => SeedCustomer | null;
  deleteCustomer: (customerId: string) => void;
  assignCustomerToActiveOrder: (customerId: string | null) => Promise<void>;
  saveOpenTicketAndSend: (params: {
    tableId: string | null;
    orderName: string;
    notes: string | null;
    customerId: string | null;
    clearActiveAfterSave?: boolean;
    sendDraftsToKitchen?: boolean;
    onPrintResult?: (
      summary: KitchenPrintDispatchSummary,
      order: PersistedOrderRecord,
      batchId: string
    ) => void;
  }) => Promise<string>;
  startNewOrder: () => void;
  selectOpenOrder: (orderId: string) => void;
  setOrderDiningOption: (diningOptionId: string) => Promise<void>;
  selectTable: (tableId: string | null) => void;
  moveOrderToTable: (orderId: string, targetTableId: string | null) => Promise<void>;
  swapOrderTables: (orderIdA: string, orderIdB: string) => Promise<void>;
  mergeOpenOrders: (orderIds: readonly string[]) => Promise<string>;
  cancelOpenOrder: (orderId: string, reason?: string) => Promise<void>;
  setOrderName: (orderName: string) => Promise<void>;
  addSingleItem: (params: AddSingleItemParams) => Promise<void>;
  addComboItem: (params: AddComboItemParams) => Promise<void>;
  importWhatsappOrder: (params: ImportWhatsappOrderParams) => Promise<{
    addedCount: number;
    orderDisplayNumber: string;
    customerAction: 'CREATED' | 'UPDATED' | 'MATCHED' | 'NONE';
  }>;
  replaceDraftComboItem: (
    orderId: string,
    parentItemId: string,
    params: AddComboItemParams
  ) => Promise<void>;
  updateOrderItem: (
    orderId: string,
    itemId: string,
    patch: {
      quantity?: number;
      notes?: string | null;
      discountCents?: number;
      seatNumber?: number;
      courseNumber?: number;
      unitPriceCents?: number;
      variantId?: string;
      modifierInputs?: readonly GroupModifierInput[];
    }
  ) => Promise<void>;
  removeDraftItem: (itemId: string) => Promise<void>;
  clearDraftItems: () => Promise<void>;
  voidSentItem: (orderId: string, itemId: string, reason: string) => Promise<void>;
  addCategory: (name: string, color: string, imageUrl?: string | null) => void;
  updateCategory: (
    categoryId: string,
    name: string,
    color: string,
    imageUrl?: string | null
  ) => void;
  addProduct: (input: {
    name: string;
    priceCents: number;
    pricingType?: PricingType;
    categoryId: string | null;
    stationId: string | null;
    skipKitchen?: boolean;
    tileColor: string;
    tileForm?: ProductTileForm;
    imageUrl: string | null;
    galleryUrls?: string[];
    attachedModifierGroupIds?: string[];
  }) => void;
  saveComboProduct: (input: SaveComboProductInput) => string;
  deleteComboProduct: (comboProductId: string) => void;
  updateProductAppearance: (
    productId: string,
    patch: {
      name?: string;
      categoryId?: string | null;
      tileColor?: string;
      tileForm?: ProductTileForm;
      imageUrl?: string | null;
      galleryUrls?: string[];
      defaultPriceCents?: number;
      pricingType?: PricingType;
      stationId?: string | null;
      attachedModifierGroupIds?: string[];
    }
  ) => void;
  addVariant: (
    productId: string,
    input: { option1Value: string; priceCents: number }
  ) => void;
  updateVariant: (
    variantId: string,
    patch: { option1Value?: string | null; priceCents?: number }
  ) => void;
  deleteVariant: (variantId: string) => void;
  addModifierGroup: (input: {
    name: string;
    isRequired: boolean;
    minSelect?: number;
    maxSelect: number;
  }) => string;
  updateModifierGroup: (
    groupId: string,
    patch: {
      name?: string;
      isRequired?: boolean;
      minSelect?: number;
      maxSelect?: number;
    }
  ) => void;
  deleteModifierGroup: (groupId: string) => void;
  addModifier: (
    groupId: string,
    input: {
      name: string;
      priceDeltaCents: number;
      isDefault?: boolean;
      isAllergy?: boolean;
      iconName?: string | null;
      imageUrl?: string | null;
      triggersGroupId?: string | null;
    }
  ) => void;
  updateModifier: (
    modifierId: string,
    patch: {
      name?: string;
      priceDeltaCents?: number;
      isDefault?: boolean;
      isAllergy?: boolean;
      iconName?: string | null;
      imageUrl?: string | null;
      triggersGroupId?: string | null;
    }
  ) => void;
  deleteModifier: (modifierId: string) => void;
  setModifierGroupParentTriggers: (
    groupId: string,
    parentModifierIds: readonly string[]
  ) => void;
  addTable: (input: {
    name: string;
    zone?: string;
    roomId?: string;
    capacity?: number;
    color?: string;
    shape?: TableShape;
    gridX?: number;
    gridY?: number;
    spanW?: number;
    spanH?: number;
  }) => SeedDiningTable | null;
  updateTable: (
    tableId: string,
    patch: {
      name: string;
      zone?: string;
      roomId?: string;
      capacity?: number;
      color?: string;
      shape?: TableShape;
      gridX?: number;
      gridY?: number;
      spanW?: number;
      spanH?: number;
    }
  ) => void;
  moveTableOnFloor: (tableId: string, gridX: number, gridY: number) => void;
  resizeTableOnFloor: (tableId: string, spanW: number, spanH: number) => void;
  rotateTableOnFloor: (tableId: string) => void;
  moveTableOnCanvas: (
    tableId: string,
    canvasX: number,
    canvasY: number,
    options?: { snap?: boolean }
  ) => void;
  resizeTableOnCanvas: (
    tableId: string,
    canvasW: number,
    canvasH: number,
    options?: { snap?: boolean }
  ) => void;
  rotateTableOnCanvas: (tableId: string) => void;
  setTableRotation: (tableId: string, rotationDeg: number) => void;
  duplicateTableOnFloor: (tableId: string) => SeedDiningTable | null;
  setFloorMapDimensions: (cols: number, rows: number) => void;
  addFloorRoom: (name: string) => FloorRoom | null;
  renameFloorRoom: (roomId: string, name: string) => void;
  updateFloorRoomAppearance: (
    roomId: string,
    patch: {
      backgroundColor?: string | null;
      backgroundImageUri?: string | null;
      backgroundOpacity?: number;
      tableOverlayOpacity?: number;
      backgroundFit?: FloorBackgroundFit;
      canvasAspectRatio?: number;
    }
  ) => void;
  expandFloorRoomCanvas: (
    roomId: string,
    direction: FloorCanvasExpandDirection
  ) => boolean;
  deleteFloorRoom: (
    roomId: string,
    options?: { mode?: 'MOVE_TABLES' | 'DELETE_TABLES'; targetRoomId?: string }
  ) => void;
  addFloorElement: (
    roomId: string,
    type: FloorElementType,
    label?: string
  ) => FloorElement | null;
  duplicateFloorElement: (
    roomId: string,
    elementId: string
  ) => FloorElement | null;
  updateFloorElement: (
    roomId: string,
    elementId: string,
    patch: { label?: string; type?: FloorElementType; color?: string }
  ) => void;
  moveFloorElement: (roomId: string, elementId: string, x: number, y: number) => void;
  resizeFloorElement: (
    roomId: string,
    elementId: string,
    spanW: number,
    spanH: number
  ) => void;
  rotateFloorElement: (roomId: string, elementId: string) => void;
  moveFloorElementOnCanvas: (
    roomId: string,
    elementId: string,
    canvasX: number,
    canvasY: number,
    options?: { snap?: boolean }
  ) => void;
  resizeFloorElementOnCanvas: (
    roomId: string,
    elementId: string,
    canvasW: number,
    canvasH: number,
    options?: { snap?: boolean }
  ) => void;
  rotateFloorElementOnCanvas: (roomId: string, elementId: string) => void;
  setFloorElementRotation: (
    roomId: string,
    elementId: string,
    rotationDeg: number
  ) => void;
  deleteFloorElement: (roomId: string, elementId: string) => void;
  moveTableOrder: (tableId: string, direction: 'UP' | 'DOWN') => void;
  deleteTable: (tableId: string) => void;
  addDiningOption: (input: {
    name: string;
    code: 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';
    priceMarkupBps?: number;
    commissionBps?: number;
    fixedFeeCents?: number;
  }) => void;
  updateDiningOption: (
    diningOptionId: string,
    patch: Partial<
      Pick<
        SeedDiningOption,
        | 'name'
        | 'code'
        | 'isActive'
        | 'isDefault'
        | 'priceMarkupBps'
        | 'commissionBps'
        | 'fixedFeeCents'
      >
    >
  ) => void;
  deleteDiningOption: (diningOptionId: string) => void;
  addPaymentMethod: (input: {
    name: string;
    methodType: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
    opensCashDrawer?: boolean;
    commissionBps?: number;
    surchargeBps?: number;
    passFeeToCustomer?: boolean;
  }) => void;
  updatePaymentMethod: (
    paymentMethodId: string,
    patch: Partial<
      Pick<
        SeedPaymentMethod,
        | 'name'
        | 'methodType'
        | 'isActive'
        | 'opensCashDrawer'
        | 'commissionBps'
        | 'surchargeBps'
        | 'passFeeToCustomer'
      >
    >
  ) => void;
  deletePaymentMethod: (paymentMethodId: string) => void;
  addTaxChargeRule: (rule: Omit<TaxChargeRule, 'id'>) => TaxChargeRule;
  updateTaxChargeRule: (
    ruleId: string,
    patch: Partial<Omit<TaxChargeRule, 'id'>>
  ) => void;
  deleteTaxChargeRule: (ruleId: string) => void;
  sendActiveOrderToKitchen: () => Promise<void>;
  sendWaiterRoundToKitchen: (orderId: string) => Promise<{
    batchNumber: number;
    batchId: string;
    firedCount: number;
    heldCount: number;
    printSummary: KitchenPrintDispatchSummary;
  }>;
  printKitchenOrderNow: (
    orderId: string,
    params?: {
      batchId?: string | null;
      isReprint?: boolean;
      roundPrintModeOverride?: KitchenRoundPrintMode;
    }
  ) => Promise<KitchenPrintDispatchSummary>;
  fireOrderCourse: (orderId: string, courseNumber: number) => Promise<number>;
  markItemServed: (orderId: string, itemId: string) => Promise<void>;
  payOrder: (params: PayOrderParams) => Promise<{
    changeCents: number;
    closed: boolean;
    paidOrder: PersistedOrderRecord;
    paymentInfo: ThermalTicketPaymentInfo;
  }>;
  advanceKitchenItem: (
    orderId: string,
    itemId: string,
    nextStatus: PrepStatus
  ) => Promise<void>;
  completeKitchenTicket: (
    orderId: string,
    stationId: string | null
  ) => Promise<void>;
  recallKitchenItem: (orderId: string, itemId: string) => Promise<void>;
  recallKitchenTicket: (orderId: string, stationId: string | null) => Promise<void>;
  markOrderItemsServed: (orderId: string) => Promise<void>;
  setOrderSemaphoreStage: (
    orderId: string,
    targetStage: OrderSemaphoreStage
  ) => Promise<OrderSemaphoreStage | null>;
  advanceOrderSemaphore: (orderId: string) => Promise<OrderSemaphoreStage | null>;
  toggleVariantAvailability: (
    variantId: string,
    isAvailable: boolean
  ) => Promise<void>;
}

const LAN_DEVICE_CONFIG_KEY = 'cocina_pos_lan_device_v1';
const LAN_OUTBOX_STORAGE_KEY = 'cocina_lan_outbox_v1';

function buildDefaultLanConfig(): LanDeviceConfig {
  return {
    enabled: false,
    networkRole: 'STANDALONE',
    hostPort: 8787,
    hubUrl: '',
    deviceCode: 'A',
    deviceName: 'Terminal Principal',
  };
}

type StoredUiPrefs = LocalDeviceUiPrefs;

type SharedPersistScope =
  | 'SETTINGS_ONLY'
  | 'CATALOG'
  | 'FLOOR'
  | 'CUSTOMERS'
  | 'STAFF'
  | 'PRINTERS'
  | 'TAX_RULES'
  | 'KDS_ASSIGNMENTS'
  | 'BUNDLE';

function loadStoredUiPrefs(): StoredUiPrefs {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredUiPrefs) : {};
  } catch {
    return {};
  }
}

function saveStoredUiPrefs(prefs: StoredUiPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Best effort on web
  }
}

export const usePosStore = create<PosStoreState>((set, get) => {
  function buildProductCategoryMap(
    catalog: TaqueriaCatalogSnapshot | null
  ): Record<string, string | null> {
    if (!catalog) return {};
    const map: Record<string, string | null> = {};
    for (const meta of catalog.products) {
      map[meta.product.id] = meta.product.categoryId;
    }
    return map;
  }

  function recomputeOrderRecord(
    order: PersistedOrderRecord,
    items: OrderItemDraft[],
    tipCents: number = order.tipCents,
    paidCents: number = order.paidCents
  ): PersistedOrderRecord {
    const state = get();
    const itemTaxesByItemId = buildOrderItemTaxesMap({
      items,
      rules: state.taxChargeRules,
      productCategoryById: buildProductCategoryMap(state.catalog),
      diningOptionId: order.diningOptionId,
    });
    const totals = calculateOrderTotals({
      items,
      itemTaxesByItemId,
      tipCents,
      paidCents,
    });
    return {
      ...order,
      items,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      tipCents: totals.tipCents,
      totalCents: totals.totalCents,
      paidCents,
      updatedAt: new Date().toISOString(),
    };
  }
  async function ensureActiveOrder(): Promise<PersistedOrderRecord> {
    const state = get();
    const catalog = state.catalog;
    if (!catalog) {
      throw new Error('El catálogo aún no está inicializado.');
    }

    if (state.activeOrderId) {
      const existing = state.orders.find((o) => o.id === state.activeOrderId);
      if (existing && existing.status === 'OPEN') {
        return existing;
      }
    }

    const repo = getPosRepository();
    const businessDate = getLocalBusinessDate();
    const deviceCode = sanitizeDeviceCode(state.lanConfig.deviceCode || catalog.deviceCode);
    const displayNumber = await repo.nextOrderDisplayNumber(
      deviceCode,
      businessDate
    );
    const now = new Date().toISOString();
    const defaultDiningId =
      state.draftDiningOptionId ??
      catalog.diningOptions.find((d) => d.isDefault)?.id ??
      catalog.diningOptions[0]?.id ??
      null;

    const tableName = state.draftTableId
      ? catalog.tables.find((t) => t.id === state.draftTableId)?.name ?? null
      : null;
    const customer = state.draftCustomerId
      ? state.customers.find((c) => c.id === state.draftCustomerId) ?? null
      : null;

    const newOrder: PersistedOrderRecord = {
      id: createUuid(),
      storeId: catalog.storeId,
      deviceId: catalog.deviceId,
      businessDate,
      displayNumber,
      source: state.draftSource,
      approvalStatus: 'APPROVED',
      status: 'OPEN',
      diningOptionId: defaultDiningId,
      tableId: state.draftTableId,
      customerId: customer?.id ?? null,
      customerNameSnapshot: customer?.name ?? null,
      customerPhoneSnapshot: customer?.phone ?? null,
      orderName: state.draftOrderName.trim() || tableName || `Mostrador ${displayNumber}`,
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      tipCents: 0,
      totalCents: 0,
      paidCents: 0,
      notes: state.draftNotes.trim() || null,
      createdBy: catalog.defaultUserId,
      createdAt: now,
      updatedAt: now,
      closedAt: null,
      batches: [],
      items: [],
    };

    await repo.saveOrder(newOrder);
    set((prev) => ({
      orders: [newOrder, ...prev.orders],
      activeOrderId: newOrder.id,
    }));
    return newOrder;
  }

  async function persistUpdatedOrder(
    updatedOrder: PersistedOrderRecord,
    events: readonly KitchenEvent[] = []
  ): Promise<void> {
    const repo = getPosRepository();
    await repo.saveOrder(updatedOrder, events);
    set((prev) => ({
      orders: prev.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)),
    }));
    lanSyncClient.publishOrder(updatedOrder);
  }

  function buildCatalogOverlaySnapshot(
    state: PosStoreState
  ): SharedCatalogOverlay | null {
    if (!state.catalog) return null;
    return {
      updatedAt: state.catalogUpdatedAt ?? new Date().toISOString(),
      storeProfile: state.storeProfile,
      kdsMode: state.kdsMode,
      stations: state.catalog.stations,
      categories: state.catalog.categories,
      diningOptions: state.catalog.diningOptions,
      paymentMethods: state.catalog.paymentMethods,
      tables: state.catalog.tables,
      products: state.catalog.products,
      variants: state.catalog.variants,
      overrides: state.catalog.overrides,
      modifierGroups: state.catalog.modifierGroups,
      modifiers: state.catalog.modifiers,
      productModifierGroups: state.catalog.productModifierGroups,
      comboSlots: state.catalog.comboSlots,
      comboSlotOptions: state.catalog.comboSlotOptions,
      customers: state.customers,
      staffMembers: state.staffMembers,
      pinSecurity: state.pinSecurity,
      printers: state.printers.filter(
        (p) => (p.printerScope ?? 'SHARED') !== 'LOCAL_ONLY'
      ),
      autoPrintKitchenOnSend: state.autoPrintKitchenOnSend,
      kdsStationAssignments: state.kdsStationAssignments,
      taxChargeRules: state.taxChargeRules,
      floorMapGrid: {
        cols: state.posLayoutPrefs.floorMapCols,
        rows: state.posLayoutPrefs.floorMapRows,
      },
      floorRooms: state.floorRooms,
      onlineMenuConfig: state.onlineMenuConfig,
    };
  }

  function buildStoreSettings(state: PosStoreState): PersistedStoreSettings {
    return {
      storeProfile: state.storeProfile,
      kdsMode: state.kdsMode,
      pinSecurity: state.pinSecurity,
      autoPrintKitchenOnSend: state.autoPrintKitchenOnSend,
      catalogUpdatedAt: state.catalogUpdatedAt,
      floorMapGrid: {
        cols: state.posLayoutPrefs.floorMapCols,
        rows: state.posLayoutPrefs.floorMapRows,
      },
      onlineMenuConfig: state.onlineMenuConfig,
      seedVersion: 2,
    };
  }

  function buildSharedStateBundle(
    state: PosStoreState
  ): PersistedSharedStateBundle | null {
    if (!state.catalog) return null;
    return {
      catalog: state.catalog,
      settings: buildStoreSettings(state),
      floorRooms: state.floorRooms,
      printers: state.printers,
      taxChargeRules: state.taxChargeRules,
      posPages: state.posPages,
      kdsStationAssignments: state.kdsStationAssignments,
      staffMembers: state.staffMembers,
      customers: state.customers,
    };
  }

  function persistSharedDomainState(scope: SharedPersistScope): void {
    const state = get();
    const catalog = state.catalog;
    if (!catalog) return;
    const repo = getPosRepository();
    const settings = buildStoreSettings(state);

    const ignoreErr = () => {
      // Best-effort offline repository persistence
    };

    switch (scope) {
      case 'SETTINGS_ONLY':
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'CATALOG':
        void repo.saveCatalogSnapshot(catalog).catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'FLOOR':
        void repo
          .saveFloorRoomsAndTables(catalog.storeId, state.floorRooms, catalog.tables)
          .catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'CUSTOMERS':
        void repo.saveCustomers(catalog.organizationId, state.customers).catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'STAFF':
        void repo
          .saveStaffMembers(catalog.storeId, catalog.organizationId, state.staffMembers)
          .catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'PRINTERS':
        void repo.savePrinters(catalog.storeId, state.printers).catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'TAX_RULES':
        void repo.saveTaxChargeRules(catalog.storeId, state.taxChargeRules).catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'KDS_ASSIGNMENTS':
        void repo
          .saveKdsStationAssignments(catalog.storeId, state.kdsStationAssignments)
          .catch(ignoreErr);
        void repo
          .saveStoreSettings(catalog.storeId, catalog.organizationId, settings)
          .catch(ignoreErr);
        return;
      case 'BUNDLE': {
        const bundle = buildSharedStateBundle(state);
        if (bundle) {
          void repo.saveSharedStateBundle(bundle).catch(ignoreErr);
        }
        return;
      }
    }
  }

  function persistPosPagesAsync(): void {
    const { catalog, posPages } = get();
    if (!catalog) return;
    void getPosRepository()
      .savePosPages(catalog.storeId, posPages)
      .catch(() => {
        // Best-effort offline repository persistence
      });
  }

  function broadcastSharedCatalogUpdate(scope: SharedPersistScope = 'BUNDLE'): void {
    const updatedAt = new Date().toISOString();
    set({ catalogUpdatedAt: updatedAt });
    persistSharedDomainState(scope);
    const overlay = buildCatalogOverlaySnapshot(get());
    if (overlay) {
      lanSyncClient.publishCatalog(overlay);
    }
  }

  function applyRemoteSyncEnvelope(envelope: LanSyncEnvelope): void {
    if (
      envelope.senderId &&
      envelope.senderId !== 'hub' &&
      envelope.senderId !== 'mobile-host' &&
      (envelope.deviceCode || envelope.deviceName)
    ) {
      const incomingDevice: ConnectedLanDevice = {
        senderId: envelope.senderId,
        deviceCode: envelope.deviceCode ?? 'T1',
        deviceName: envelope.deviceName ?? 'Terminal POS',
        role: envelope.deviceRole ?? 'POS',
        stationIds: envelope.stationIds ?? [],
        lastSeenAt: envelope.sentAt || new Date().toISOString(),
        ipAddress: envelope.deviceIp ?? null,
      };
      const prevDevices = get().connectedDevices;
      const nextDevices = upsertConnectedDevice(prevDevices, incomingDevice);
      const joinAlert = evaluateDeviceJoinAlert({
        previousDevices: prevDevices,
        incomingDevice,
      });
      set({
        connectedDevices: nextDevices,
        ...(joinAlert ? { lanLiveAlert: joinAlert } : {}),
      });
    }

    const incomingOrders: PersistedOrderRecord[] = [
      ...(envelope.orders ?? []),
      ...(envelope.order ? [envelope.order] : []),
    ];

    if (incomingOrders.length > 0) {
      const { merged, changedOrders } = mergeOrderLists(
        get().orders,
        incomingOrders
      );
      if (changedOrders.length > 0) {
        const repo = getPosRepository();
        for (const ord of changedOrders) {
          void repo.saveOrder(ord).catch(() => {
            // Best-effort offline repository sync
          });
        }
        set({
          orders: merged,
          lastSyncedAt: new Date().toISOString(),
        });
      }
    }

    if (
      shouldAcceptCatalogOverlay(get().catalogUpdatedAt, envelope.catalogOverlay)
    ) {
      const overlay = envelope.catalogOverlay;
      const currentCatalog = get().catalog;
      if (currentCatalog) {
        const syncedLayout = overlay.floorMapGrid
          ? (() => {
              const clamped = clampFloorGridConfig(
                overlay.floorMapGrid.cols,
                overlay.floorMapGrid.rows
              );
              return {
                ...get().posLayoutPrefs,
                floorMapCols: clamped.cols,
                floorMapRows: clamped.rows,
              };
            })()
          : get().posLayoutPrefs;
        const reconciledSynced = reconcileFloorRoomsAndTables(
          overlay.tables,
          overlay.floorRooms ?? get().floorRooms,
          syncedLayout.floorMapCols,
          syncedLayout.floorMapRows
        );
        set({
          catalog: {
            ...currentCatalog,
            organizationName: overlay.storeProfile.organizationName,
            storeName: overlay.storeProfile.storeName,
            stations:
              overlay.stations && overlay.stations.length > 0
                ? overlay.stations
                : currentCatalog.stations,
            categories: overlay.categories,
            diningOptions:
              overlay.diningOptions && overlay.diningOptions.length > 0
                ? overlay.diningOptions
                : currentCatalog.diningOptions,
            paymentMethods:
              overlay.paymentMethods && overlay.paymentMethods.length > 0
                ? overlay.paymentMethods
                : currentCatalog.paymentMethods,
            tables: reconciledSynced.tables,
            products: overlay.products,
            variants: overlay.variants,
            overrides: overlay.overrides,
            modifierGroups: overlay.modifierGroups,
            modifiers: overlay.modifiers,
            productModifierGroups: overlay.productModifierGroups,
            comboSlots: overlay.comboSlots ?? currentCatalog.comboSlots,
            comboSlotOptions:
              overlay.comboSlotOptions ?? currentCatalog.comboSlotOptions,
          },
          storeProfile: overlay.storeProfile,
          onlineMenuConfig: overlay.onlineMenuConfig
            ? mergeOnlineMenuConfig(
                overlay.onlineMenuConfig,
                overlay.storeProfile.organizationName
              )
            : get().onlineMenuConfig,
          kdsMode: overlay.kdsMode,
          customers: overlay.customers,
          staffMembers: overlay.staffMembers,
          pinSecurity: overlay.pinSecurity,
          printers: overlay.printers
            ? mergeRemoteSharedPrinters(get().printers, overlay.printers)
            : get().printers,
          autoPrintKitchenOnSend:
            overlay.autoPrintKitchenOnSend ?? get().autoPrintKitchenOnSend,
          kdsStationAssignments:
            overlay.kdsStationAssignments ?? get().kdsStationAssignments,
          taxChargeRules: overlay.taxChargeRules ?? get().taxChargeRules,
          floorRooms: reconciledSynced.rooms,
          posLayoutPrefs: syncedLayout,
          catalogUpdatedAt: overlay.updatedAt,
          lastSyncedAt: new Date().toISOString(),
        });
        persistSharedDomainState('BUNDLE');
        persistUiPrefs();
      }
    }
  }

  function persistLanConfig(next: LanDeviceConfig): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(LAN_DEVICE_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // Best effort
      }
    }
    void getPosRepository()
      .saveLocalConfig(LAN_DEVICE_CONFIG_KEY, JSON.stringify(next))
      .catch(() => {
        // Best effort
      });
  }

  async function dispatchAutoKitchenPrints(
    order: PersistedOrderRecord,
    batchId: string | null,
    options?: {
      force?: boolean;
      isReprint?: boolean;
      roundPrintModeOverride?: KitchenRoundPrintMode;
    }
  ): Promise<KitchenPrintDispatchSummary> {
    const emptySummary: KitchenPrintDispatchSummary = {
      attempted: false,
      okCount: 0,
      printerNames: [],
      failed: [],
    };
    const {
      autoPrintKitchenOnSend,
      printers,
      catalog,
      storeProfile,
      lanConfig,
      posLayoutPrefs,
    } = get();
    if ((!autoPrintKitchenOnSend && !options?.force) || !catalog || printers.length === 0) {
      return emptySummary;
    }

    const diningOptionName = catalog.diningOptions.find(
      (d) => d.id === order.diningOptionId
    )?.name;
    const roundPrintMode: KitchenRoundPrintMode =
      options?.roundPrintModeOverride ??
      posLayoutPrefs.kitchenRoundPrintMode ??
      'NEW_ONLY';
    const jobs = buildKitchenPrintJobs({
      printers,
      order,
      stations: catalog.stations,
      store: storeProfile,
      diningOptionName,
      batchId,
      currentDeviceCode: lanConfig.deviceCode,
      roundPrintMode,
      isReprint: options?.isReprint ?? false,
    });
    if (jobs.length === 0) {
      return emptySummary;
    }

    const okPrinterNames = new Set<string>();
    const failed: { printerName: string; error: string }[] = [];
    let okCount = 0;

    for (const job of jobs) {
      const res =
        job.printer.connectionType === 'BLUETOOTH'
          ? await printViaBluetoothOrHost({
              address: job.printer.address,
              payloadBase64: job.payloadBase64,
              hubWsUrl: lanConfig.hubUrl,
              lanEnabled: lanConfig.enabled,
              preferHostRelay:
                (job.printer.printerScope ?? 'SHARED') === 'SHARED' &&
                lanConfig.networkRole === 'CLIENT',
            })
          : await printViaLanHub({
              hubWsUrl: lanConfig.hubUrl,
              host: job.printer.address,
              port: job.printer.port,
              payloadBase64: job.payloadBase64,
            });
      if (res.ok) {
        okCount += 1;
        okPrinterNames.add(job.printer.name);
      } else {
        failed.push({
          printerName: job.printer.name,
          error: res.error ?? 'No se pudo conectar con la impresora.',
        });
      }
    }

    return {
      attempted: true,
      okCount,
      printerNames: Array.from(okPrinterNames),
      failed,
    };
  }

  function persistUiPrefs(): void {
    const {
      brandThemeId,
      colorSchemeMode,
      showProductImages,
      posViewMode,
      lockedDeviceMode,
      onboardingCompleted,
      posTourCompleted,
      posLayoutPrefs,
    } = get();
    const payload: StoredUiPrefs = {
      brandThemeId,
      colorSchemeMode,
      showProductImages,
      posViewMode,
      lockedDeviceMode,
      onboardingCompleted,
      posTourCompleted,
      posLayoutPrefs,
    };
    saveStoredUiPrefs(payload);
    void getPosRepository()
      .saveLocalConfig(UI_PREFS_STORAGE_KEY, JSON.stringify(payload))
      .catch(() => {
        // Best-effort native SQLite persistence
      });
  }

  return {
    isReady: false,
    isLoading: false,
    error: null,
    catalog: null,
    orders: [],
    activeOrderId: null,
    posViewMode: 'GRID',
    kdsMode: 'ONE_TAP',
    brandThemeId: 'PETROL',
    colorSchemeMode: 'SYSTEM',
    showProductImages: true,
    storeProfile: buildDefaultStoreProfile(),
    onlineMenuConfig: buildDefaultOnlineMenuConfig(),
    posLayoutPrefs: DEFAULT_POS_LAYOUT_PREFS,
    posPages: [],
    activePageId: 'page-1',
    lastSyncedAt: null,
    catalogUpdatedAt: null,
    lanConfig: buildDefaultLanConfig(),
    lanConnectionState: 'OFF',
    lanLastError: null,
    lanPendingCount: 0,
    nativeHostSupported: isNativeLanModuleAvailable(),
    nativeHostRunning: false,
    nativeHostIp: null,
    nativeHostClientsCount: 0,
    nativeHostError: null,
    connectedDevices: [],
    lanLiveAlert: null,
    dismissLanLiveAlert: () => set({ lanLiveAlert: null }),
    kdsStationAssignments: {},
    taxChargeRules: [],
    floorRooms: [],
    customers: [],
    staffMembers: buildDefaultStaffMembers(),
    activeStaffId: null,
    pinSecurity: DEFAULT_PIN_SECURITY_SETTINGS,
    lockedDeviceMode: null,
    onboardingCompleted: true,
    posTourCompleted: true,
    printers: [],
    autoPrintKitchenOnSend: false,
    printingJobKeys: {},
    printHistoryByKey: {},
    shifts: [],
    refunds: [],
    paymentInfoByOrderId: {},
    shiftPromptDismissed: false,
    draftDiningOptionId: null,
    draftTableId: null,
    draftCustomerId: null,
    draftOrderName: '',
    draftNotes: '',
    activeSeatNumber: 1,
    activeCourseNumber: 1,
    draftSource: 'POS',

    setActiveSeatNumber: (activeSeatNumber) =>
      set({ activeSeatNumber: Math.max(0, Math.min(12, Math.trunc(activeSeatNumber))) }),

    setActiveCourseNumber: (courseNumber) =>
      set({ activeCourseNumber: Math.max(1, Math.min(3, Math.trunc(courseNumber))) }),

    openWaiterTable: (tableId) => {
      const { catalog, orders } = get();
      if (!catalog) return;

      if (tableId === null) {
        const takeoutDining =
          catalog.diningOptions.find((d) => d.code === 'TAKEOUT')?.id ??
          catalog.diningOptions[0]?.id ??
          null;
        set({
          activeOrderId: null,
          draftTableId: null,
          draftDiningOptionId: takeoutDining,
          draftCustomerId: null,
          draftOrderName: '',
          draftNotes: '',
          activeSeatNumber: 1,
          activeCourseNumber: 1,
          draftSource: 'WAITER',
        });
        return;
      }

      const existingTableOrder = orders.find(
        (o) => o.status === 'OPEN' && o.tableId === tableId
      );
      if (existingTableOrder) {
        set({
          activeOrderId: existingTableOrder.id,
          draftDiningOptionId: existingTableOrder.diningOptionId,
          draftTableId: existingTableOrder.tableId,
          draftCustomerId: existingTableOrder.customerId ?? null,
          draftOrderName: existingTableOrder.orderName ?? '',
          draftNotes: existingTableOrder.notes ?? '',
          activeSeatNumber: 1,
          activeCourseNumber: 1,
          draftSource: 'WAITER',
        });
        return;
      }

      const tableName =
        catalog.tables.find((t) => t.id === tableId)?.name ?? 'Mesa';
      const dineInOption =
        catalog.diningOptions.find((d) => d.code === 'DINE_IN')?.id ??
        catalog.diningOptions[0]?.id ??
        null;
      set({
        activeOrderId: null,
        draftTableId: tableId,
        draftDiningOptionId: dineInOption,
        draftCustomerId: null,
        draftOrderName: tableName,
        draftNotes: '',
        activeSeatNumber: 1,
        activeCourseNumber: 1,
        draftSource: 'WAITER',
      });
    },

    bootstrap: async () => {
      if (get().isReady || get().isLoading) {
        return;
      }
      set({ isLoading: true, error: null });
      try {
        const repo = getPosRepository();
        await repo.initialize();
        const [
          catalog,
          storeState,
          orders,
          shifts,
          refunds,
          paymentInfoByOrderId,
          storedConfigRaw,
          storedLanRaw,
        ] = await Promise.all([
          repo.loadCatalog(),
          repo.loadStoreState(),
          repo.loadOrders(),
          repo.loadShifts(),
          repo.loadRefunds(),
          repo.loadPaymentInfoByOrderId(),
          repo.loadLocalConfig(UI_PREFS_STORAGE_KEY),
          repo.loadLocalConfig(LAN_DEVICE_CONFIG_KEY),
        ]);
        const defaultDining =
          catalog.diningOptions.find((d) => d.isDefault)?.id ??
          catalog.diningOptions[0]?.id ??
          null;
        let prefs: StoredUiPrefs = {};
        if (storedConfigRaw) {
          try {
            prefs = JSON.parse(storedConfigRaw) as StoredUiPrefs;
          } catch {
            prefs = loadStoredUiPrefs();
          }
        } else {
          prefs = loadStoredUiPrefs();
        }

        let lanConfig = buildDefaultLanConfig();
        let lanRaw = storedLanRaw;
        if (!lanRaw && typeof window !== 'undefined' && window.localStorage) {
          try {
            lanRaw = window.localStorage.getItem(LAN_DEVICE_CONFIG_KEY);
          } catch {
            lanRaw = null;
          }
        }
        if (lanRaw) {
          try {
            const parsedLan = JSON.parse(lanRaw) as Partial<LanDeviceConfig>;
            const rawHubUrl = (parsedLan.hubUrl ?? '').trim();
            const isLegacyLocalhost =
              !rawHubUrl ||
              /^wss?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(
                rawHubUrl
              );
            const restoredRole: LanNetworkRole =
              parsedLan.networkRole === 'HOST' ||
              parsedLan.networkRole === 'CLIENT' ||
              parsedLan.networkRole === 'STANDALONE'
                ? parsedLan.networkRole
                : parsedLan.enabled && !isLegacyLocalhost
                  ? 'CLIENT'
                  : 'STANDALONE';
            const restoredEnabled =
              restoredRole === 'STANDALONE'
                ? false
                : (parsedLan.enabled ?? true);
            lanConfig = {
              enabled: restoredEnabled,
              networkRole: restoredRole,
              hostPort:
                typeof parsedLan.hostPort === 'number' &&
                parsedLan.hostPort >= 1024 &&
                parsedLan.hostPort <= 65535
                  ? parsedLan.hostPort
                  : 8787,
              hubUrl:
                restoredRole === 'STANDALONE'
                  ? ''
                  : rawHubUrl
                    ? normalizeHubWsUrl(rawHubUrl)
                    : '',
              deviceCode: sanitizeDeviceCode(
                parsedLan.deviceCode ?? lanConfig.deviceCode
              ),
              deviceName:
                parsedLan.deviceName?.trim() || lanConfig.deviceName,
            };
          } catch {
            // Keep default LAN config
          }
        }

        const clampedGrid = clampFloorGridConfig(
          storeState.floorMapGrid.cols,
          storeState.floorMapGrid.rows
        );
        const posLayoutPrefs: PosLayoutPrefs = {
          ...DEFAULT_POS_LAYOUT_PREFS,
          ...prefs.posLayoutPrefs,
          floorMapCols: clampedGrid.cols,
          floorMapRows: clampedGrid.rows,
        };

        const reconciledFloor = reconcileFloorRoomsAndTables(
          catalog.tables,
          storeState.floorRooms,
          posLayoutPrefs.floorMapCols,
          posLayoutPrefs.floorMapRows
        );

        const resolvedPages =
          storeState.posPages.length > 0
            ? storeState.posPages
            : catalog.defaultPages;

        const hydratedCatalog: TaqueriaCatalogSnapshot = {
          ...catalog,
          organizationName: storeState.storeProfile.organizationName,
          storeName: storeState.storeProfile.storeName,
          tables: reconciledFloor.tables,
          defaultPages: resolvedPages,
          customers: storeState.customers,
        };

        const hydratedStaff =
          storeState.staffMembers.length > 0
            ? storeState.staffMembers
            : buildDefaultStaffMembers();
        const hasExistingUsage =
          orders.length > 0 ||
          shifts.length > 0 ||
          Boolean(prefs.lockedDeviceMode) ||
          !hasDefaultDemoPins(hydratedStaff) ||
          storeState.storeProfile.organizationName !== 'Taquería El Buen Sabor';
        const onboardingCompleted =
          typeof prefs.onboardingCompleted === 'boolean'
            ? prefs.onboardingCompleted
            : hasExistingUsage;
        const posTourCompleted =
          typeof prefs.posTourCompleted === 'boolean'
            ? prefs.posTourCompleted
            : hasExistingUsage;

        // Always start on a clean Mostrador quick-sale canvas (open tickets live in "Tickets abiertos")
        set({
          catalog: hydratedCatalog,
          orders,
          customers: storeState.customers,
          staffMembers: hydratedStaff,
          onboardingCompleted,
          posTourCompleted,
          pinSecurity: storeState.pinSecurity,
          printers: storeState.printers,
          autoPrintKitchenOnSend: storeState.autoPrintKitchenOnSend,
          shifts,
          refunds,
          paymentInfoByOrderId,
          storeProfile: storeState.storeProfile,
          onlineMenuConfig: mergeOnlineMenuConfig(
            storeState.onlineMenuConfig,
            storeState.storeProfile.organizationName
          ),
          kdsMode: storeState.kdsMode,
          posLayoutPrefs,
          posViewMode: prefs.posViewMode ?? 'GRID',
          lockedDeviceMode: prefs.lockedDeviceMode ?? null,
          activeOrderId: null,
          draftDiningOptionId: defaultDining,
          draftTableId: null,
          draftCustomerId: null,
          draftOrderName: '',
          draftNotes: '',
          brandThemeId: prefs.brandThemeId ?? 'PETROL',
          colorSchemeMode: prefs.colorSchemeMode ?? 'SYSTEM',
          showProductImages: prefs.showProductImages ?? true,
          posPages: resolvedPages,
          activePageId: resolvedPages[0]?.id ?? 'ALL',
          lastSyncedAt: new Date().toISOString(),
          catalogUpdatedAt: storeState.catalogUpdatedAt,
          kdsStationAssignments: storeState.kdsStationAssignments,
          taxChargeRules: storeState.taxChargeRules,
          floorRooms: reconciledFloor.rooms,
          lanConfig,
          nativeHostSupported: isNativeLanModuleAvailable(),
          isReady: true,
          isLoading: false,
        });

        let effectiveLanConfig = lanConfig;
        if (lanConfig.networkRole === 'HOST' && isNativeLanModuleAvailable()) {
          const hostRes = await startNativeHostServer(lanConfig.hostPort ?? 8787);
          if (hostRes.running) {
            effectiveLanConfig = {
              ...lanConfig,
              enabled: true,
              hubUrl: `ws://127.0.0.1:${hostRes.port}`,
            };
            set({
              lanConfig: effectiveLanConfig,
              nativeHostRunning: true,
              nativeHostIp: hostRes.ipAddress,
              nativeHostClientsCount: hostRes.clientsCount,
              nativeHostError: null,
            });
          } else {
            set({
              nativeHostRunning: false,
              nativeHostIp: hostRes.ipAddress || null,
              nativeHostError: hostRes.error ?? null,
            });
          }
        }

        lanSyncClient.configure({
          config: effectiveLanConfig,
          onEnvelope: applyRemoteSyncEnvelope,
          onStatus: (lanConnectionState, lanLastError, lanPendingCount) => {
            const prev = get();
            const currentNetRole =
              prev.lanConfig.networkRole ??
              (prev.lanConfig.enabled ? 'CLIENT' : 'STANDALONE');
            const transitionAlert = evaluateLanStatusTransitionAlert({
              isClientMode: currentNetRole === 'CLIENT',
              prevState: prev.lanConnectionState,
              nextState: lanConnectionState,
              prevPending: prev.lanPendingCount,
              nextPending: lanPendingCount,
            });
            set({
              lanConnectionState,
              lanLastError,
              lanPendingCount,
              ...(transitionAlert ? { lanLiveAlert: transitionAlert } : {}),
            });
          },
          outboxPersistence: {
            load: async () => {
              try {
                const raw = await getPosRepository().loadLocalConfig(LAN_OUTBOX_STORAGE_KEY);
                if (raw) {
                  return JSON.parse(raw) as LanOfflineOutbox;
                }
              } catch {
                // Fall back to browser storage when SQLite is unavailable.
              }
              if (typeof localStorage !== 'undefined') {
                try {
                  const raw = localStorage.getItem(LAN_OUTBOX_STORAGE_KEY);
                  return raw ? (JSON.parse(raw) as LanOfflineOutbox) : null;
                } catch {
                  return null;
                }
              }
              return null;
            },
            save: (outbox) => {
              const serialized = JSON.stringify(outbox);
              if (typeof localStorage !== 'undefined') {
                try {
                  localStorage.setItem(LAN_OUTBOX_STORAGE_KEY, serialized);
                } catch {
                  // Ignore browser storage quota failures.
                }
              }
              void getPosRepository()
                .saveLocalConfig(LAN_OUTBOX_STORAGE_KEY, serialized)
                .catch(() => {
                  // In-memory outbox remains active if persistence fails.
                });
            },
          },
          snapshotProvider: {
            getOrders: () => get().orders,
            getCatalogOverlay: () => buildCatalogOverlaySnapshot(get()),
            getDeviceRole: () => get().lockedDeviceMode ?? 'POS',
            getDeviceIp: () => get().nativeHostIp ?? null,
            getAssignedStations: () => {
              const code = sanitizeDeviceCode(get().lanConfig.deviceCode);
              return get().kdsStationAssignments[code] ?? [];
            },
          },
        });

        void get().refreshLocalDeviceIp();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Error al iniciar la base de datos.';
        set({ error: message, isLoading: false });
      }
    },

    setPosViewMode: (posViewMode) => {
      set({ posViewMode });
      persistUiPrefs();
    },

    setKdsMode: (mode) => {
      set({ kdsMode: mode });
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');
    },

    setBrandTheme: (brandThemeId) => {
      set({ brandThemeId });
      persistUiPrefs();
    },

    setColorSchemeMode: (colorSchemeMode) => {
      set({ colorSchemeMode });
      persistUiPrefs();
    },

    setShowProductImages: (showProductImages) => {
      set({ showProductImages });
      persistUiPrefs();
    },

    updateStoreProfile: (patch) => {
      const nextProfile: StoreProfile = {
        ...get().storeProfile,
        ...patch,
      };
      const catalog = get().catalog;
      set({
        storeProfile: nextProfile,
        catalog: catalog
          ? {
              ...catalog,
              organizationName:
                nextProfile.organizationName.trim() || catalog.organizationName,
              storeName: nextProfile.storeName.trim() || catalog.storeName,
            }
          : null,
      });
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');
    },

    updateOnlineMenuConfig: (patch) => {
      const current = get().onlineMenuConfig;
      const next: OnlineMenuConfig = {
        ...current,
        ...patch,
        slug:
          patch.slug !== undefined
            ? sanitizeMenuSlug(patch.slug)
            : current.slug,
        whatsappPhone:
          patch.whatsappPhone !== undefined
            ? sanitizeWhatsappPhone(patch.whatsappPhone)
            : current.whatsappPhone,
      };
      set({ onlineMenuConfig: next });
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');
    },

    publishOnlineMenu: async () => {
      const { catalog, storeProfile, onlineMenuConfig } = get();
      if (!catalog) {
        return {
          ok: false,
          error: 'El catálogo aún no está listo para publicarse.',
        };
      }

      const effectivePublishEndpoint = isLegacyPlaceholderMenuUrl(
        onlineMenuConfig.publishEndpointUrl
      )
        ? resolveDefaultOnlineMenuApiUrl()
        : onlineMenuConfig.publishEndpointUrl;
      const effectivePublicBase = isLegacyPlaceholderMenuUrl(
        onlineMenuConfig.publicBaseUrl
      )
        ? resolveDefaultOnlineMenuBaseUrl()
        : onlineMenuConfig.publicBaseUrl;
      const cleanSlug =
        sanitizeMenuSlug(onlineMenuConfig.slug || storeProfile.organizationName) ||
        'mi-negocio';

      const inlineEntries = collectOnlineMenuInlineMedia({
        catalog,
        storeProfile,
        config: onlineMenuConfig,
      });

      let mediaUrlOverrides: Record<string, string> | undefined;
      if (
        inlineEntries.length > 0 &&
        onlineMenuConfig.licenseKey.trim().length > 0 &&
        cleanSlug.length > 0
      ) {
        const uploadSummary = await uploadCatalogInlineMediaToCloud({
          endpointBaseUrl: effectivePublishEndpoint,
          licenseKey: onlineMenuConfig.licenseKey,
          slug: cleanSlug,
          entries: inlineEntries,
        });
        if (Object.keys(uploadSummary.overrides).length > 0) {
          mediaUrlOverrides = uploadSummary.overrides;
        }
      }

      const built = buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config: onlineMenuConfig,
        mediaUrlOverrides,
      });
      if (!built.ok) {
        return {
          ok: false,
          error: built.error,
        };
      }

      const res = await publishOnlineMenuSnapshot({
        endpointBaseUrl: effectivePublishEndpoint,
        licenseKey: onlineMenuConfig.licenseKey,
        slug: built.snapshot.slug,
        snapshot: built.snapshot,
      });

      if (!res.ok) {
        return {
          ok: false,
          error: res.error,
          skippedLocalImages: built.skippedLocalImages,
        };
      }

      const resolvedPublicUrl =
        res.publicUrl || buildPublicMenuUrl(effectivePublicBase, res.slug);

      const updatedConfig: OnlineMenuConfig = {
        ...onlineMenuConfig,
        enabled: true,
        slug: res.slug,
        lastPublishedAt: res.publishedAt,
        lastPublishedUrl: resolvedPublicUrl,
      };

      set({ onlineMenuConfig: updatedConfig });
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');

      return {
        ok: true,
        publicUrl: resolvedPublicUrl,
        remainingToday: res.remainingToday,
        skippedLocalImages: built.skippedLocalImages,
      };
    },

    updatePosLayoutPrefs: (patch) => {
      set((prev) => ({
        posLayoutPrefs: { ...prev.posLayoutPrefs, ...patch },
      }));
      persistUiPrefs();
    },

    applyOperationMode: (mode) => {
      set((prev) => ({
        posLayoutPrefs: {
          ...prev.posLayoutPrefs,
          operationMode: mode,
          enableSeatSelection: mode === 'RESTAURANT',
        },
        activeSeatNumber: 1,
      }));
      persistUiPrefs();
    },

    setActiveStaff: (activeStaffId) => set({ activeStaffId }),

    setLockedDeviceMode: (lockedDeviceMode) => {
      set({ lockedDeviceMode });
      persistUiPrefs();
      lanSyncClient.announcePresence();
    },

    updatePinSecurity: (patch) => {
      set((prev) => ({
        pinSecurity: { ...prev.pinSecurity, ...patch },
      }));
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');
    },

    updateLanConfig: (patch) => {
      const prev = get().lanConfig;
      const next: LanDeviceConfig = {
        enabled: patch.enabled ?? prev.enabled,
        hubUrl:
          patch.hubUrl !== undefined
            ? normalizeHubWsUrl(patch.hubUrl)
            : prev.hubUrl,
        deviceCode:
          patch.deviceCode !== undefined
            ? sanitizeDeviceCode(patch.deviceCode)
            : prev.deviceCode,
        deviceName:
          patch.deviceName !== undefined
            ? patch.deviceName.trim() || prev.deviceName
            : prev.deviceName,
        networkRole: patch.networkRole ?? prev.networkRole ?? (prev.enabled ? 'CLIENT' : 'STANDALONE'),
        hostPort: patch.hostPort ?? prev.hostPort ?? 8787,
      };
      set({ lanConfig: next });
      persistLanConfig(next);
      lanSyncClient.updateConfig(next);
    },

    refreshLocalDeviceIp: async () => {
      const prevIp = get().nativeHostIp;
      try {
        if (isNativeLanModuleAvailable()) {
          const status = await getNativeHostStatus();
          const detected =
            status.ipAddress && status.ipAddress !== '127.0.0.1'
              ? status.ipAddress
              : null;
          set({
            nativeHostRunning: status.running,
            nativeHostClientsCount: status.clientsCount,
            nativeHostIp: detected ?? get().nativeHostIp,
          });
          if (detected) {
            if (detected !== prevIp && get().lanConnectionState === 'CONNECTED') {
              lanSyncClient.announcePresence();
            }
            return detected;
          }
        }
        if (Platform.OS !== 'web') {
          const ip = await Network.getIpAddressAsync();
          if (ip && ip !== '0.0.0.0' && ip !== '127.0.0.1') {
            set({ nativeHostIp: ip });
            if (ip !== prevIp && get().lanConnectionState === 'CONNECTED') {
              lanSyncClient.announcePresence();
            }
            return ip;
          }
        }
      } catch {
        // Best-effort local IP discovery
      }
      return get().nativeHostIp;
    },

    waitForLanConnection: (timeoutMs) => lanSyncClient.waitForConnection(timeoutMs),

    setNetworkRole: async (role, options) => {
      const prev = get().lanConfig;
      const port = options?.port ?? prev.hostPort ?? 8787;

      if (role === 'STANDALONE') {
        await stopNativeHostServer();
        const next: LanDeviceConfig = {
          ...prev,
          enabled: false,
          networkRole: 'STANDALONE',
          hostPort: port,
        };
        set({
          lanConfig: next,
          nativeHostRunning: false,
          nativeHostClientsCount: 0,
          nativeHostError: null,
        });
        persistLanConfig(next);
        lanSyncClient.updateConfig(next);
        return { ok: true };
      }

      if (role === 'HOST') {
        const ip = await get().refreshLocalDeviceIp();
        if (isNativeLanModuleAvailable()) {
          const res = await startNativeHostServer(port);
          if (!res.running) {
            const errMsg =
              res.error ?? 'No se pudo iniciar el servidor Anfitrión en este dispositivo.';
            set({
              nativeHostRunning: false,
              nativeHostError: errMsg,
              nativeHostIp: res.ipAddress || ip,
            });
            return { ok: false, error: errMsg };
          }
          const next: LanDeviceConfig = {
            ...prev,
            enabled: true,
            networkRole: 'HOST',
            hostPort: res.port,
            hubUrl: `ws://127.0.0.1:${res.port}`,
          };
          set({
            lanConfig: next,
            nativeHostRunning: true,
            nativeHostIp: res.ipAddress || ip,
            nativeHostClientsCount: res.clientsCount,
            nativeHostError: null,
          });
          persistLanConfig(next);
          lanSyncClient.updateConfig(next);
          return { ok: true };
        }

        // Running inside Expo Go or Web: keep role=HOST for QR sharing via external Hub URL
        const externalUrl = options?.hubUrl
          ? normalizeHubWsUrl(options.hubUrl)
          : prev.hubUrl;
        const next: LanDeviceConfig = {
          ...prev,
          enabled: true,
          networkRole: 'HOST',
          hostPort: port,
          hubUrl: externalUrl,
        };
        set({
          lanConfig: next,
          nativeHostRunning: false,
          nativeHostIp: ip,
          nativeHostError:
            'En Expo Go/Web usa un Hub externo o compila el APK nativo para modo Anfitrión sin PC.',
        });
        persistLanConfig(next);
        lanSyncClient.updateConfig(next);
        return {
          ok: true,
          error:
            'Modo Anfitrión en Expo Go usa el Hub LAN configurado; en el APK nativo corre directo en la tablet sin PC.',
        };
      }

      // CLIENT role
      await stopNativeHostServer();
      void get().refreshLocalDeviceIp();
      const targetUrl = options?.hubUrl
        ? normalizeHubWsUrl(options.hubUrl)
        : prev.hubUrl;
      const next: LanDeviceConfig = {
        ...prev,
        enabled: true,
        networkRole: 'CLIENT',
        hubUrl: targetUrl,
      };
      set({
        lanConfig: next,
        nativeHostRunning: false,
        nativeHostClientsCount: 0,
        nativeHostError: null,
      });
      persistLanConfig(next);
      lanSyncClient.updateConfig(next);
      return { ok: true };
    },

    setKdsStationAssignment: (deviceCode, stationIds) => {
      const cleanCode = sanitizeDeviceCode(deviceCode);
      set((prev) => ({
        kdsStationAssignments: {
          ...prev.kdsStationAssignments,
          [cleanCode]: [...new Set(stationIds)],
        },
      }));
      broadcastSharedCatalogUpdate('KDS_ASSIGNMENTS');
    },

    reconnectLanHub: () => {
      lanSyncClient.reconnect();
    },

    setAutoPrintKitchenOnSend: (autoPrintKitchenOnSend) => {
      set({ autoPrintKitchenOnSend });
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');
    },

    addPrinter: (input) => {
      const validated = validatePrinterInput(input);
      const scope = input.printerScope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED';
      const ownerDeviceCode =
        scope === 'LOCAL_ONLY'
          ? sanitizeDeviceCode(
              input.ownerDeviceCode?.trim() || get().lanConfig.deviceCode
            )
          : null;
      const printer: PrinterConfig = {
        ...input,
        id: createUuid(),
        name: validated.name,
        address: validated.address,
        port: validated.port,
        printerScope: scope,
        ownerDeviceCode,
      };
      set((prev) => ({ printers: [...prev.printers, printer] }));
      broadcastSharedCatalogUpdate('PRINTERS');
      return printer;
    },

    updatePrinter: (id, patch) => {
      const current = get().printers.find((p) => p.id === id);
      if (!current) return;
      const merged: PrinterConfig = { ...current, ...patch };
      const validated = validatePrinterInput(merged);
      const scope =
        merged.printerScope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED';
      const ownerDeviceCode =
        scope === 'LOCAL_ONLY'
          ? sanitizeDeviceCode(
              merged.ownerDeviceCode?.trim() || get().lanConfig.deviceCode
            )
          : null;
      const updated: PrinterConfig = {
        ...merged,
        name: validated.name,
        address: validated.address,
        port: validated.port,
        printerScope: scope,
        ownerDeviceCode,
      };
      set((prev) => ({
        printers: prev.printers.map((p) => (p.id === id ? updated : p)),
      }));
      broadcastSharedCatalogUpdate('PRINTERS');
    },

    deletePrinter: (id) => {
      set((prev) => ({
        printers: prev.printers.filter((p) => p.id !== id),
      }));
      broadcastSharedCatalogUpdate('PRINTERS');
    },

    discoverLanPrinters: async (port = 9100) => {
      const { lanConfig } = get();
      return discoverLanPrintersViaHub(lanConfig.hubUrl, port);
    },

    listBluetoothPrinters: async () => {
      return listPairedBluetoothPrinters();
    },

    testPrinter: async (printerId) => {
      const { printers, storeProfile, lanConfig } = get();
      const printer = printers.find((p) => p.id === printerId);
      if (!printer) {
        return { ok: false, error: 'Impresora no encontrada.' };
      }
      const lines = buildTestTicketLines(printer, storeProfile.organizationName);
      const payload = buildEscPosPayload(lines, {
        openCashDrawer: printer.opensCashDrawer,
        autoCut: printer.autoCut,
        feedLines: printer.feedLines,
      });
      const payloadBase64 = encodeEscPosPayloadBase64(payload);
      if (printer.connectionType === 'BLUETOOTH') {
        return printViaBluetoothOrHost({
          address: printer.address,
          payloadBase64,
          hubWsUrl: lanConfig.hubUrl,
          lanEnabled: lanConfig.enabled,
          preferHostRelay:
            (printer.printerScope ?? 'SHARED') === 'SHARED' &&
            lanConfig.networkRole === 'CLIENT',
        });
      }
      return printViaLanHub({
        hubWsUrl: lanConfig.hubUrl,
        host: printer.address,
        port: printer.port,
        payloadBase64,
      });
    },

    testPrinterDraft: async (draft) => {
      const { storeProfile, lanConfig } = get();
      let validated;
      try {
        validated = validatePrinterInput(draft);
      } catch (err: unknown) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Datos de impresora inválidos.',
        };
      }
      const tempPrinter: PrinterConfig = {
        ...draft,
        id: 'draft-test',
        name: validated.name,
        address: validated.address,
        port: validated.port,
      };
      const lines = buildTestTicketLines(tempPrinter, storeProfile.organizationName);
      const payload = buildEscPosPayload(lines, {
        openCashDrawer: tempPrinter.opensCashDrawer,
        autoCut: tempPrinter.autoCut,
        feedLines: tempPrinter.feedLines,
      });
      const payloadBase64 = encodeEscPosPayloadBase64(payload);
      if (tempPrinter.connectionType === 'BLUETOOTH') {
        return printViaBluetoothOrHost({
          address: tempPrinter.address,
          payloadBase64,
          hubWsUrl: lanConfig.hubUrl,
          lanEnabled: lanConfig.enabled,
          preferHostRelay:
            (tempPrinter.printerScope ?? 'SHARED') === 'SHARED' &&
            lanConfig.networkRole === 'CLIENT',
        });
      }
      return printViaLanHub({
        hubWsUrl: lanConfig.hubUrl,
        host: tempPrinter.address,
        port: tempPrinter.port,
        payloadBase64,
      });
    },

    addStation: ({ name, color }) => {
      const catalog = get().catalog;
      if (!catalog) {
        throw new Error('Catálogo no inicializado.');
      }
      const cleanName = name.trim();
      if (!cleanName) {
        throw new Error('Escribe un nombre para el grupo o estación.');
      }
      const nextSort =
        catalog.stations.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;
      const station: SeedStation = {
        id: `st-${createUuid().slice(0, 8)}`,
        storeId: catalog.storeId,
        name: cleanName,
        color: color?.trim() || '#0F4C5C',
        sortOrder: nextSort,
      };
      set({
        catalog: {
          ...catalog,
          stations: [...catalog.stations, station],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
      return station;
    },

    updateStation: (id, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const cleanName = patch.name !== undefined ? patch.name.trim() : undefined;
      if (cleanName !== undefined && !cleanName) {
        throw new Error('Escribe un nombre para el grupo o estación.');
      }
      set({
        catalog: {
          ...catalog,
          stations: catalog.stations.map((s) =>
            s.id === id
              ? {
                  ...s,
                  name: cleanName ?? s.name,
                  color: patch.color ?? s.color,
                }
              : s
          ),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    deleteStation: (id) => {
      const { catalog, printers, kdsStationAssignments } = get();
      if (!catalog) return;
      const nextAssignments: Record<string, string[]> = {};
      for (const [code, ids] of Object.entries(kdsStationAssignments)) {
        nextAssignments[code] = ids.filter((sid) => sid !== id);
      }
      set({
        catalog: {
          ...catalog,
          stations: catalog.stations.filter((s) => s.id !== id),
          overrides: catalog.overrides.map((o) =>
            o.stationId === id ? { ...o, stationId: null } : o
          ),
        },
        printers: printers.map((p) => ({
          ...p,
          stationIds: p.stationIds.filter((sid) => sid !== id),
        })),
        kdsStationAssignments: nextAssignments,
      });
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    assignProductsToStation: (stationId, productIds, mode) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const targetProductSet = new Set(productIds);
      const targetVariantIds = new Set(
        catalog.variants
          .filter((v) => targetProductSet.has(v.productId))
          .map((v) => v.id)
      );

      const seenVariantIds = new Set<string>();
      const nextOverrides = catalog.overrides.map((o) => {
        if (o.storeId !== catalog.storeId || o.diningOptionId !== null) {
          return o;
        }
        if (targetVariantIds.has(o.variantId)) {
          seenVariantIds.add(o.variantId);
          return { ...o, stationId };
        }
        if (mode === 'REPLACE' && o.stationId === stationId) {
          return { ...o, stationId: null };
        }
        return o;
      });

      for (const variantId of targetVariantIds) {
        if (!seenVariantIds.has(variantId)) {
          nextOverrides.push({
            id: `ov-${createUuid().slice(0, 8)}`,
            variantId,
            storeId: catalog.storeId,
            diningOptionId: null,
            stationId,
            priceCents: null,
            isAvailable: true,
            remainingQty: null,
          });
        }
      }

      set({
        catalog: {
          ...catalog,
          overrides: nextOverrides,
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    resetCatalogToDefaultSeed: () => {
      const current = get().catalog;
      if (!current) return;
      const fresh = buildTaqueriaSeedData();
      set({
        catalog: {
          ...current,
          stations: fresh.stations,
          categories: fresh.categories,
          products: fresh.products,
          variants: fresh.variants,
          overrides: fresh.overrides,
          modifierGroups: fresh.modifierGroups,
          modifiers: fresh.modifiers,
          productModifierGroups: fresh.productModifierGroups,
          comboSlots: fresh.comboSlots,
          comboSlotOptions: fresh.comboSlotOptions,
        },
        posPages: fresh.defaultPages,
        activePageId: fresh.defaultPages[0]?.id ?? 'ALL',
        kdsStationAssignments: {},
      });
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    completeOnboarding: ({
      organizationName,
      storeName,
      businessPresetId,
      adminPin,
      menuMode,
    }) => {
      const state = get();
      const current = state.catalog;
      const cleanOrg = organizationName.trim() || state.storeProfile.organizationName;
      const cleanStore = storeName.trim() || state.storeProfile.storeName;
      const nowIso = new Date().toISOString();
      const preset = businessPresetId ? getBusinessPreset(businessPresetId) : null;

      const nextProfile: StoreProfile = {
        ...state.storeProfile,
        organizationName: cleanOrg,
        storeName: cleanStore,
      };

      const nextLayoutPrefs: PosLayoutPrefs = preset
        ? { ...state.posLayoutPrefs, ...preset.layoutPatch }
        : state.posLayoutPrefs;

      const nextStaff =
        adminPin && isValidPinFormat(adminPin)
          ? state.staffMembers.map((m) =>
              m.role === 'OWNER'
                ? { ...m, pin: adminPin.trim(), updatedAt: nowIso }
                : m
            )
          : state.staffMembers;

      const emptyPage: PosPageConfig = {
        id: 'page-1',
        name: 'Menú principal',
        columns: 4,
        rows: 4,
        slots: {},
      };

      if (current && menuMode === 'BLANK') {
        const nextStations = preset
          ? buildStarterStationsForPreset(preset.id, current.storeId)
          : current.stations;
        set({
          storeProfile: nextProfile,
          posLayoutPrefs: nextLayoutPrefs,
          staffMembers: nextStaff,
          onboardingCompleted: true,
          posTourCompleted: false,
          catalog: {
            ...current,
            organizationName: cleanOrg,
            storeName: cleanStore,
            stations: nextStations,
            categories: [],
            products: [],
            variants: [],
            overrides: [],
            modifierGroups: [],
            modifiers: [],
            productModifierGroups: [],
            comboSlots: [],
            comboSlotOptions: [],
          },
          posPages: [emptyPage],
          activePageId: emptyPage.id,
          kdsStationAssignments: {},
        });
      } else {
        set({
          storeProfile: nextProfile,
          posLayoutPrefs: nextLayoutPrefs,
          staffMembers: nextStaff,
          onboardingCompleted: true,
          posTourCompleted: false,
          ...(current
            ? {
                catalog: {
                  ...current,
                  organizationName: cleanOrg,
                  storeName: cleanStore,
                },
              }
            : {}),
        });
      }
      persistUiPrefs();
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    markPosTourCompleted: () => {
      set({ posTourCompleted: true });
      persistUiPrefs();
    },

    markOnboardingCompletedOnly: () => {
      set({ onboardingCompleted: true, posTourCompleted: true });
      persistUiPrefs();
    },

    resetPosTour: () => {
      set({ posTourCompleted: false });
      persistUiPrefs();
    },

    reopenOnboarding: () => {
      set({ onboardingCompleted: false, lockedDeviceMode: null });
      persistUiPrefs();
    },

    checkOrderPrintStatus: (order, kind) => {
      const { printingJobKeys, printHistoryByKey } = get();
      const key = buildPrintJobKey(order.id, kind);
      const fingerprint = buildPrintContentFingerprint(order, kind);
      return evaluatePrintGuard({
        key,
        fingerprint,
        inFlightKeys: printingJobKeys,
        history: printHistoryByKey,
      });
    },

    recordManualPrint: (order, kind, printerName = null) => {
      const key = buildPrintJobKey(order.id, kind);
      const fingerprint = buildPrintContentFingerprint(order, kind);
      const nowIso = new Date().toISOString();
      set((prev) => ({
        printHistoryByKey: recordCompletedPrint(prev.printHistoryByKey, {
          key,
          fingerprint,
          nowIso,
          printerName,
        }),
      }));
    },

    printOrderTicketLan: async ({
      order,
      kind,
      payment = null,
      printerId,
      openCashDrawer,
      forceReprint = false,
    }) => {
      const {
        printers,
        catalog,
        storeProfile,
        lanConfig,
        printingJobKeys,
        printHistoryByKey,
      } = get();
      const key = buildPrintJobKey(order.id, kind);
      const fingerprint = buildPrintContentFingerprint(order, kind);
      const guard = evaluatePrintGuard({
        key,
        fingerprint,
        inFlightKeys: printingJobKeys,
        history: printHistoryByKey,
      });

      if (guard.status === 'IN_FLIGHT') {
        return {
          ok: false,
          blockedReason: 'IN_FLIGHT',
          error: guard.message,
        };
      }
      if (guard.status === 'ALREADY_PRINTED' && !forceReprint) {
        return {
          ok: false,
          blockedReason: 'ALREADY_PRINTED',
          previousRecord: guard.previousRecord,
          error: guard.message,
        };
      }

      const visibleEnabledPrinters = printers.filter(
        (p) => p.isEnabled && isPrinterVisibleToDevice(p, lanConfig.deviceCode)
      );
      const resolvedForKind = resolvePrintersForDevice(
        printers,
        lanConfig.deviceCode,
        kind
      );
      const target =
        (printerId
          ? visibleEnabledPrinters.find((p) => p.id === printerId)
          : undefined) ??
        resolvedForKind[0] ??
        visibleEnabledPrinters[0];

      if (!target) {
        return {
          ok: false,
          error:
            'No hay impresoras habilitadas. Configúrala en Administración > Impresoras y Pantallas.',
        };
      }

      set((prev) => ({
        printingJobKeys: { ...prev.printingJobKeys, [key]: true },
      }));

      try {
        const diningOptionName = catalog?.diningOptions.find(
          (d) => d.id === order.diningOptionId
        )?.name;
        const { staffMembers, activeStaffId } = get();
        const employeeName =
          staffMembers.find((s) => s.id === (order.createdBy || activeStaffId))?.name ??
          staffMembers.find((s) => s.id === activeStaffId)?.name ??
          null;
        const deviceName = lanConfig.deviceName?.trim() || null;
        const lines = buildThermalTicketLines({
          kind,
          paperWidth: target.paperWidthMm,
          order,
          store: storeProfile,
          diningOptionName,
          payment,
          employeeName,
          deviceName,
        });
        const tableName =
          order.tableId && catalog
            ? (catalog.tables.find((t) => t.id === order.tableId)?.name ?? null)
            : null;
        const receiptQr =
          kind !== 'KITCHEN'
            ? resolveReceiptQrPayload({
                store: storeProfile,
                onlineMenuConfig: get().onlineMenuConfig,
                tableName,
                orderDisplayNumber: order.displayNumber,
                orderTotalCents: order.totalCents,
              })
            : null;
        const payload = buildEscPosPayload(lines, {
          openCashDrawer:
            openCashDrawer ?? (kind === 'RECEIPT' && target.opensCashDrawer),
          autoCut: target.autoCut,
          feedLines: target.feedLines,
          boldLineIndices: findReceiptBoldLineIndices(lines, kind),
          logoRaster:
            kind !== 'KITCHEN' && storeProfile.receiptShowLogo !== false
              ? (storeProfile.thermalLogoRaster ?? null)
              : null,
          qrData: receiptQr?.url ?? null,
          qrLabel: receiptQr?.label ?? null,
          qrModuleSize: target.paperWidthMm === 58 ? 4 : 5,
        });
        const payloadBase64 = encodeEscPosPayloadBase64(payload);
        const res =
          target.connectionType === 'BLUETOOTH'
            ? await printViaBluetoothOrHost({
                address: target.address,
                payloadBase64,
                hubWsUrl: lanConfig.hubUrl,
                lanEnabled: lanConfig.enabled,
                preferHostRelay:
                  (target.printerScope ?? 'SHARED') === 'SHARED' &&
                  lanConfig.networkRole === 'CLIENT',
              })
            : await printViaLanHub({
                hubWsUrl: lanConfig.hubUrl,
                host: target.address,
                port: target.port,
                payloadBase64,
              });
        if (res.ok) {
          const nowIso = new Date().toISOString();
          set((prev) => ({
            printHistoryByKey: recordCompletedPrint(prev.printHistoryByKey, {
              key,
              fingerprint,
              nowIso,
              printerName: target.name,
            }),
          }));
        }
        return { ...res, printerName: target.name };
      } finally {
        set((prev) => {
          const next = { ...prev.printingJobKeys };
          delete next[key];
          return { printingJobKeys: next };
        });
      }
    },

    addStaffMember: ({ name, role, pin }) => {
      const trimmedName = name.trim();
      const cleanPin = pin.trim();
      if (!trimmedName) {
        throw new Error('Escribe el nombre del integrante.');
      }
      if (!isValidPinFormat(cleanPin)) {
        throw new Error('El PIN debe tener entre 4 y 6 dígitos numéricos.');
      }
      const existing = get().staffMembers;
      if (existing.some((m) => m.isActive && m.pin === cleanPin)) {
        throw new Error('Ese PIN ya está asignado a otro integrante activo.');
      }
      const member: StaffMember = {
        id: createUuid(),
        name: trimmedName,
        role,
        pin: cleanPin,
        isActive: true,
        updatedAt: new Date().toISOString(),
      };
      set({ staffMembers: [...existing, member] });
      broadcastSharedCatalogUpdate('STAFF');
      return member;
    },

    updateStaffMember: (id, patch) => {
      const staff = get().staffMembers;
      const target = staff.find((m) => m.id === id);
      if (!target) return;

      const nextName = patch.name !== undefined ? patch.name.trim() : target.name;
      if (!nextName) {
        throw new Error('El nombre no puede quedar vacío.');
      }
      const nextPin = patch.pin !== undefined ? patch.pin.trim() : target.pin;
      if (!isValidPinFormat(nextPin)) {
        throw new Error('El PIN debe tener entre 4 y 6 dígitos numéricos.');
      }
      const nextRole = patch.role !== undefined ? patch.role : target.role;
      const nextActive =
        patch.isActive !== undefined ? patch.isActive : target.isActive;

      if (
        nextActive &&
        staff.some((m) => m.id !== id && m.isActive && m.pin === nextPin)
      ) {
        throw new Error('Ese PIN ya pertenece a otro integrante activo.');
      }

      const activeOwnersAfter = staff.filter((m) => {
        if (m.id === id) {
          return nextActive && m.role === 'OWNER' && nextRole === 'OWNER';
        }
        return m.isActive && m.role === 'OWNER';
      });
      if (target.role === 'OWNER' && activeOwnersAfter.length === 0) {
        throw new Error('Debe permanecer al menos un Dueño / Admin activo.');
      }

      const nowIso = new Date().toISOString();
      set({
        staffMembers: staff.map((m) =>
          m.id === id
            ? {
                ...m,
                name: nextName,
                role: nextRole,
                pin: nextPin,
                isActive: nextActive,
                updatedAt: nowIso,
              }
            : m
        ),
      });
      broadcastSharedCatalogUpdate('STAFF');
    },

    openShift: (openingCashCents, openedByName) => {
      const { shifts, catalog, staffMembers, activeStaffId } = get();
      if (shifts.some((s) => s.status === 'OPEN')) {
        throw new Error('Ya existe un turno abierto.');
      }
      const activeOperatorName = staffMembers.find(
        (m) => m.id === activeStaffId
      )?.name;
      const safeOpening = Math.max(0, Math.round(openingCashCents));
      const newShift: ShiftRecord = {
        id: createUuid(),
        storeId: catalog?.storeId ?? TAQUERIA_IDS.store,
        openedByName:
          openedByName?.trim() ||
          activeOperatorName ||
          catalog?.defaultUserName ||
          'Caja Principal',
        closedByName: null,
        openingCashCents: safeOpening,
        status: 'OPEN',
        openedAt: new Date().toISOString(),
        closedAt: null,
        countedCashCents: null,
        closingNotes: null,
        movements: [],
        payments: [],
        closedSummary: null,
      };
      set({ shifts: [newShift, ...shifts] });
      void getPosRepository()
        .saveShift(newShift.storeId, newShift)
        .catch(() => {
          // Best-effort offline repository persistence
        });
      return newShift;
    },

    addCashMovement: ({ type, amountCents, reason }) => {
      const { shifts, catalog } = get();
      const activeShift = shifts.find((s) => s.status === 'OPEN');
      if (!activeShift) {
        throw new Error('Debes abrir un turno antes de registrar movimientos de caja.');
      }
      const safeAmount = Math.round(amountCents);
      if (safeAmount <= 0) {
        throw new Error('Ingresa un monto mayor a $0.00.');
      }
      const trimmedReason = reason.trim();
      if (!trimmedReason) {
        throw new Error('Escribe el motivo del movimiento.');
      }
      const movement: CashMovementRecord = {
        id: createUuid(),
        shiftId: activeShift.id,
        type,
        amountCents: safeAmount,
        reason: trimmedReason,
        actorName: catalog?.defaultUserName ?? 'Caja Principal',
        createdAt: new Date().toISOString(),
      };
      const nextShifts = shifts.map((s) =>
        s.id === activeShift.id
          ? { ...s, movements: [movement, ...s.movements] }
          : s
      );
      set({ shifts: nextShifts });
      void getPosRepository()
        .saveCashMovement(activeShift.id, movement)
        .catch(() => {
          // Best-effort offline repository persistence
        });
      return movement;
    },

    closeShift: ({ countedCashCents, notes = null }) => {
      const { shifts, catalog } = get();
      const activeShift = shifts.find((s) => s.status === 'OPEN');
      if (!activeShift) {
        throw new Error('No hay un turno abierto para cerrar.');
      }
      const safeCounted = Math.max(0, Math.round(countedCashCents));
      const summary = computeShiftSummary({
        openingCashCents: activeShift.openingCashCents,
        movements: activeShift.movements,
        payments: activeShift.payments,
        countedCashCents: safeCounted,
      });
      const closedShift: ShiftRecord = {
        ...activeShift,
        status: 'CLOSED',
        closedByName: catalog?.defaultUserName ?? 'Caja Principal',
        closedAt: new Date().toISOString(),
        countedCashCents: safeCounted,
        closingNotes: notes?.trim() || null,
        closedSummary: summary,
      };
      const nextShifts = shifts.map((s) =>
        s.id === activeShift.id ? closedShift : s
      );
      set({ shifts: nextShifts });
      void getPosRepository()
        .saveShift(closedShift.storeId, closedShift)
        .catch(() => {
          // Best-effort offline repository persistence
        });
      return closedShift;
    },

    dismissShiftPrompt: () => set({ shiftPromptDismissed: true }),

    refundOrder: ({
      orderId,
      amountCents,
      reason,
      itemIds = [],
      methodType = 'CASH',
    }) => {
      const { orders, refunds, shifts, catalog } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        throw new Error('Recibo no encontrado.');
      }
      const alreadyRefunded = refunds
        .filter((r) => r.orderId === orderId)
        .reduce((sum, r) => sum + r.amountCents, 0);
      const remainingRefundable = Math.max(0, order.totalCents - alreadyRefunded);
      const safeAmount = Math.min(remainingRefundable, Math.max(0, Math.round(amountCents)));
      if (safeAmount <= 0) {
        throw new Error('Este recibo ya no tiene saldo disponible para reembolsar.');
      }
      const trimmedReason = reason.trim() || 'Reembolso a cliente';
      const nowIso = new Date().toISOString();
      const refund: RefundRecord = {
        id: createUuid(),
        orderId,
        orderDisplayNumber: order.displayNumber,
        amountCents: safeAmount,
        reason: trimmedReason,
        itemIds,
        methodType,
        createdAt: nowIso,
      };

      // If cash refund during an open shift, automatically record a PAY_OUT in the cash drawer
      const openShift = shifts.find((s) => s.status === 'OPEN');
      let refundMovement: CashMovementRecord | null = null;
      const nextShifts =
        openShift && methodType === 'CASH'
          ? shifts.map((s) => {
              if (s.id !== openShift.id) return s;
              const mv: CashMovementRecord = {
                id: createUuid(),
                shiftId: s.id,
                type: 'PAY_OUT',
                amountCents: safeAmount,
                reason: `Reembolso #${order.displayNumber}: ${trimmedReason}`,
                actorName: catalog?.defaultUserName ?? 'Caja Principal',
                createdAt: nowIso,
              };
              refundMovement = mv;
              return { ...s, movements: [mv, ...s.movements] };
            })
          : shifts;

      set({
        refunds: [refund, ...refunds],
        shifts: nextShifts,
      });

      const resolvedPmId =
        catalog?.paymentMethods.find((m) => m.methodType === methodType)?.id ??
        catalog?.paymentMethods[0]?.id ??
        TAQUERIA_IDS.pmCash;
      const repo = getPosRepository();
      void repo.saveRefund(refund, resolvedPmId).catch(() => {
        // Best-effort offline repository persistence
      });
      if (openShift && refundMovement) {
        void repo.saveCashMovement(openShift.id, refundMovement).catch(() => {
          // Best-effort offline repository persistence
        });
      }
      return refund;
    },

    setActivePageId: (activePageId) => set({ activePageId }),

    addPosPage: (name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newPage: PosPageConfig = {
        id: `page-${createUuid().slice(0, 8)}`,
        name: trimmed,
        columns: 4,
        rows: 4,
        slots: {},
      };
      const nextPages = [...get().posPages, newPage];
      set({ posPages: nextPages, activePageId: newPage.id });
      persistPosPagesAsync();
    },

    renamePosPage: (pageId, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nextPages = get().posPages.map((p) =>
        p.id === pageId ? { ...p, name: trimmed } : p
      );
      set({ posPages: nextPages });
      persistPosPagesAsync();
    },

    setPageSlot: (pageId, slotIndex, productId) => {
      const nextPages = get().posPages.map((p) => {
        if (p.id !== pageId) return p;
        const nextSlots = { ...p.slots };
        if (productId === null) {
          delete nextSlots[slotIndex];
        } else {
          nextSlots[slotIndex] = productId;
        }
        return { ...p, slots: nextSlots };
      });
      set({ posPages: nextPages });
      persistPosPagesAsync();
    },

    swapPageSlots: (pageId, fromSlotIndex, toSlotIndex) => {
      if (fromSlotIndex === toSlotIndex) return;
      const nextPages = get().posPages.map((p) => {
        if (p.id !== pageId) return p;
        const nextSlots = { ...p.slots };
        const fromVal = nextSlots[fromSlotIndex];
        const toVal = nextSlots[toSlotIndex];

        if (toVal !== undefined) {
          nextSlots[fromSlotIndex] = toVal;
        } else {
          delete nextSlots[fromSlotIndex];
        }
        if (fromVal !== undefined) {
          nextSlots[toSlotIndex] = fromVal;
        } else {
          delete nextSlots[toSlotIndex];
        }
        return { ...p, slots: nextSlots };
      });
      set({ posPages: nextPages });
      persistPosPagesAsync();
    },

    deletePosPage: (pageId) => {
      const nextPages = get().posPages.filter((p) => p.id !== pageId);
      const nextActive =
        get().activePageId === pageId ? (nextPages[0]?.id ?? 'ALL') : get().activePageId;
      set({ posPages: nextPages, activePageId: nextActive });
      persistPosPagesAsync();
    },

    triggerManualSync: async () => {
      await lanSyncClient.syncNow(get().orders, buildCatalogOverlaySnapshot(get()));
      const repo = getPosRepository();
      const [repoCatalog, repoStoreState, repoOrders, repoShifts, repoRefunds, repoPaymentInfo] =
        await Promise.all([
          repo.loadCatalog(),
          repo.loadStoreState(),
          repo.loadOrders(),
          repo.loadShifts(),
          repo.loadRefunds(),
          repo.loadPaymentInfoByOrderId(),
        ]);
      const current = get();
      const { merged } = mergeOrderLists(repoOrders, current.orders);
      const clampedGrid = clampFloorGridConfig(
        repoStoreState.floorMapGrid.cols,
        repoStoreState.floorMapGrid.rows
      );
      const reconciledFloor = reconcileFloorRoomsAndTables(
        repoCatalog.tables,
        repoStoreState.floorRooms,
        clampedGrid.cols,
        clampedGrid.rows
      );
      const resolvedPages =
        repoStoreState.posPages.length > 0
          ? repoStoreState.posPages
          : repoCatalog.defaultPages;
      set({
        catalog: {
          ...repoCatalog,
          organizationName: repoStoreState.storeProfile.organizationName,
          storeName: repoStoreState.storeProfile.storeName,
          tables: reconciledFloor.tables,
          defaultPages: resolvedPages,
          customers: repoStoreState.customers,
        },
        storeProfile: repoStoreState.storeProfile,
        onlineMenuConfig: mergeOnlineMenuConfig(
          repoStoreState.onlineMenuConfig,
          repoStoreState.storeProfile.organizationName
        ),
        kdsMode: repoStoreState.kdsMode,
        pinSecurity: repoStoreState.pinSecurity,
        autoPrintKitchenOnSend: repoStoreState.autoPrintKitchenOnSend,
        catalogUpdatedAt: repoStoreState.catalogUpdatedAt,
        floorRooms: reconciledFloor.rooms,
        printers: repoStoreState.printers,
        taxChargeRules: repoStoreState.taxChargeRules,
        posPages: resolvedPages,
        kdsStationAssignments: repoStoreState.kdsStationAssignments,
        staffMembers: repoStoreState.staffMembers,
        customers: repoStoreState.customers,
        orders: merged,
        shifts: repoShifts,
        refunds: repoRefunds,
        paymentInfoByOrderId: repoPaymentInfo,
        posLayoutPrefs: {
          ...current.posLayoutPrefs,
          floorMapCols: clampedGrid.cols,
          floorMapRows: clampedGrid.rows,
        },
        lastSyncedAt: new Date().toISOString(),
      });
    },

    exportStoreBackup: () => {
      const state = get();
      if (!state.catalog) return null;
      return serializeStoreBackup({
        storeProfile: state.storeProfile,
        kdsMode: state.kdsMode,
        pinSecurity: state.pinSecurity,
        autoPrintKitchenOnSend: state.autoPrintKitchenOnSend,
        onlineMenuConfig: state.onlineMenuConfig,
        catalog: state.catalog,
        floorRooms: state.floorRooms,
        printers: state.printers,
        taxChargeRules: state.taxChargeRules,
        posPages: state.posPages,
        kdsStationAssignments: state.kdsStationAssignments,
        staffMembers: state.staffMembers,
        customers: state.customers,
        orders: state.orders,
        shifts: state.shifts,
        refunds: state.refunds,
        paymentInfoByOrderId: state.paymentInfoByOrderId,
      });
    },

    importStoreBackup: async (rawJson) => {
      const parsed = parseStoreBackupJson(rawJson);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }

      const { backup, summary } = parsed;
      const current = get();
      const repo = getPosRepository();
      const nowIso = new Date().toISOString();

      const reconciledFloor = reconcileFloorRoomsAndTables(
        backup.catalog.tables,
        backup.floorRooms,
        current.posLayoutPrefs.floorMapCols,
        current.posLayoutPrefs.floorMapRows
      );
      const resolvedPages =
        backup.posPages.length > 0 ? backup.posPages : backup.catalog.defaultPages;
      const nextCatalog: TaqueriaCatalogSnapshot = {
        ...backup.catalog,
        organizationName: backup.storeProfile.organizationName,
        storeName: backup.storeProfile.storeName,
        tables: reconciledFloor.tables,
        defaultPages: resolvedPages,
        customers: backup.customers,
      };
      const restoredOnlineMenuConfig = mergeOnlineMenuConfig(
        backup.onlineMenuConfig ?? current.onlineMenuConfig,
        backup.storeProfile.organizationName
      );
      const nextSettings: PersistedStoreSettings = {
        storeProfile: backup.storeProfile,
        kdsMode: backup.kdsMode,
        pinSecurity: backup.pinSecurity,
        autoPrintKitchenOnSend: backup.autoPrintKitchenOnSend,
        catalogUpdatedAt: nowIso,
        floorMapGrid: {
          cols: current.posLayoutPrefs.floorMapCols,
          rows: current.posLayoutPrefs.floorMapRows,
        },
        onlineMenuConfig: restoredOnlineMenuConfig,
        seedVersion: 2,
      };

      try {
        await repo.saveSharedStateBundle({
          catalog: nextCatalog,
          settings: nextSettings,
          floorRooms: reconciledFloor.rooms,
          printers: backup.printers,
          taxChargeRules: backup.taxChargeRules,
          posPages: resolvedPages,
          kdsStationAssignments: backup.kdsStationAssignments,
          staffMembers: backup.staffMembers,
          customers: backup.customers,
        });

        const ordersById = new Map<string, PersistedOrderRecord>();
        for (const order of backup.orders) {
          ordersById.set(order.id, order);
          await repo.saveOrder(order);
        }

        const fallbackPaymentMethodId =
          nextCatalog.paymentMethods[0]?.id ?? TAQUERIA_IDS.pmCash;

        for (const shift of backup.shifts) {
          await repo.saveShift(nextCatalog.storeId, shift);
          for (const movement of shift.movements) {
            await repo.saveCashMovement(shift.id, movement);
          }
          for (const payment of shift.payments) {
            const matchedOrder = ordersById.get(payment.orderId);
            if (!matchedOrder) continue;
            await repo.recordPayment(
              {
                id: payment.id,
                orderId: payment.orderId,
                shiftId: shift.id,
                paymentMethodId: payment.paymentMethodId || fallbackPaymentMethodId,
                paymentMethodNameSnapshot: payment.paymentMethodName,
                methodTypeSnapshot: payment.methodType,
                commissionBpsSnapshot: payment.commissionBpsSnapshot ?? 0,
                idempotencyKey: `backup-${payment.id}`,
                amountCents: payment.amountCents,
                tenderedCents: payment.tenderedCents,
                changeCents: payment.changeCents,
                tipCents: payment.tipCents,
                createdBy: nextCatalog.defaultUserId,
                createdAt: payment.createdAt,
              },
              matchedOrder
            );
          }
        }

        for (const refund of backup.refunds) {
          const matchedPm =
            nextCatalog.paymentMethods.find((m) => m.methodType === refund.methodType) ??
            nextCatalog.paymentMethods[0];
          await repo.saveRefund(refund, matchedPm?.id ?? fallbackPaymentMethodId);
        }

        const nextActivePageId = resolvedPages[0]?.id ?? 'ALL';
        set({
          catalog: nextCatalog,
          storeProfile: backup.storeProfile,
          onlineMenuConfig: restoredOnlineMenuConfig,
          kdsMode: backup.kdsMode,
          pinSecurity: backup.pinSecurity,
          autoPrintKitchenOnSend: backup.autoPrintKitchenOnSend,
          catalogUpdatedAt: nowIso,
          floorRooms: reconciledFloor.rooms,
          printers: backup.printers,
          taxChargeRules: backup.taxChargeRules,
          posPages: resolvedPages,
          activePageId: nextActivePageId,
          kdsStationAssignments: backup.kdsStationAssignments,
          staffMembers: backup.staffMembers,
          customers: backup.customers,
          orders: backup.orders,
          shifts: backup.shifts,
          refunds: backup.refunds,
          paymentInfoByOrderId: backup.paymentInfoByOrderId,
          activeOrderId: null,
          lastSyncedAt: nowIso,
        });

        broadcastSharedCatalogUpdate('BUNDLE');

        return {
          ok: true,
          summary: `Respaldo restaurado (${summary.productsCount} artículos, ${summary.ordersCount} pedidos, ${summary.shiftsCount} turnos).`,
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'No se pudo restaurar el respaldo en la base de datos local.',
        };
      }
    },

    unlinkAndWipeClientDevice: async () => {
      try {
        await get().setNetworkRole('STANDALONE', { hubUrl: '' });
        const repo = getPosRepository();
        if (repo.wipeTransactionalData) {
          await repo.wipeTransactionalData();
        }
        const freshCatalog = buildTaqueriaSeedData();
        const nowIso = new Date().toISOString();
        const freshProfile = buildDefaultStoreProfile('Mi Negocio', 'Sucursal Principal');
        const freshStaff = buildDefaultStaffMembers(nowIso);
        const freshOnlineMenu = buildDefaultOnlineMenuConfig(freshProfile.organizationName);
        const freshFloor = reconcileFloorRoomsAndTables(
          freshCatalog.tables,
          [],
          DEFAULT_POS_LAYOUT_PREFS.floorMapCols,
          DEFAULT_POS_LAYOUT_PREFS.floorMapRows
        );
        const freshCatalogClean: TaqueriaCatalogSnapshot = {
          ...freshCatalog,
          organizationName: freshProfile.organizationName,
          storeName: freshProfile.storeName,
          tables: freshFloor.tables,
          customers: [],
        };
        const freshSettings: PersistedStoreSettings = {
          storeProfile: freshProfile,
          kdsMode: 'ONE_TAP',
          pinSecurity: { ...DEFAULT_PIN_SECURITY_SETTINGS },
          autoPrintKitchenOnSend: true,
          catalogUpdatedAt: nowIso,
          floorMapGrid: {
            cols: DEFAULT_POS_LAYOUT_PREFS.floorMapCols,
            rows: DEFAULT_POS_LAYOUT_PREFS.floorMapRows,
          },
          onlineMenuConfig: freshOnlineMenu,
          seedVersion: 2,
        };
        await repo.saveSharedStateBundle({
          catalog: freshCatalogClean,
          settings: freshSettings,
          floorRooms: freshFloor.rooms,
          printers: [],
          taxChargeRules: [],
          posPages: freshCatalogClean.defaultPages,
          kdsStationAssignments: {},
          staffMembers: freshStaff,
          customers: [],
        });
        const prevLan = get().lanConfig;
        const cleanLan: LanDeviceConfig = {
          ...prevLan,
          enabled: false,
          networkRole: 'STANDALONE',
          hubUrl: '',
        };
        persistLanConfig(cleanLan);
        set({
          catalog: freshCatalogClean,
          storeProfile: freshProfile,
          onlineMenuConfig: freshOnlineMenu,
          kdsMode: 'ONE_TAP',
          pinSecurity: { ...DEFAULT_PIN_SECURITY_SETTINGS },
          autoPrintKitchenOnSend: true,
          catalogUpdatedAt: nowIso,
          floorRooms: freshFloor.rooms,
          printers: [],
          taxChargeRules: [],
          posPages: freshCatalogClean.defaultPages,
          activePageId: freshCatalogClean.defaultPages[0]?.id ?? 'ALL',
          kdsStationAssignments: {},
          staffMembers: freshStaff,
          activeStaffId: null,
          customers: [],
          orders: [],
          shifts: [],
          refunds: [],
          paymentInfoByOrderId: {},
          activeOrderId: null,
          lockedDeviceMode: null,
          lanConfig: cleanLan,
          connectedDevices: [],
          lanLiveAlert: null,
          lastSyncedAt: null,
        });
        persistUiPrefs();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'No se pudieron limpiar los datos locales del dispositivo.',
        };
      }
    },

    createCustomer: ({ name, phone, defaultAddress, notes }) => {
      const catalog = get().catalog;
      const trimmed = name.trim();
      if (!trimmed) {
        throw new Error('El nombre del cliente es obligatorio.');
      }
      const newCustomer: SeedCustomer = {
        id: createUuid(),
        organizationId: catalog?.organizationId ?? 'org-local',
        name: trimmed,
        phone: phone?.trim() || null,
        defaultAddress: defaultAddress?.trim() || null,
        notes: notes?.trim() || null,
      };
      const nextCustomers = [newCustomer, ...get().customers];
      set({ customers: nextCustomers });
      broadcastSharedCatalogUpdate('CUSTOMERS');
      return newCustomer;
    },

    updateCustomer: (customerId, patch) => {
      const existing = get().customers.find((c) => c.id === customerId);
      if (!existing) return null;
      const nextName = patch.name.trim() || existing.name;
      const updated: SeedCustomer = {
        ...existing,
        name: nextName,
        phone: patch.phone?.trim() || null,
        defaultAddress: patch.defaultAddress?.trim() || null,
        notes: patch.notes?.trim() || null,
      };
      const nextCustomers = get().customers.map((c) =>
        c.id === customerId ? updated : c
      );
      set({ customers: nextCustomers });
      broadcastSharedCatalogUpdate('CUSTOMERS');

      const activeId = get().activeOrderId;
      const activeOrder = activeId
        ? get().orders.find((o) => o.id === activeId && o.status === 'OPEN')
        : null;
      if (activeOrder && activeOrder.customerId === customerId) {
        void persistUpdatedOrder({
          ...activeOrder,
          customerNameSnapshot: updated.name,
          customerPhoneSnapshot: updated.phone,
          updatedAt: new Date().toISOString(),
        });
      }
      return updated;
    },

    deleteCustomer: (customerId) => {
      const nextCustomers = get().customers.filter((c) => c.id !== customerId);
      set({
        customers: nextCustomers,
        draftCustomerId:
          get().draftCustomerId === customerId ? null : get().draftCustomerId,
      });
      broadcastSharedCatalogUpdate('CUSTOMERS');
    },

    assignCustomerToActiveOrder: async (customerId) => {
      const customer = customerId
        ? get().customers.find((c) => c.id === customerId) ?? null
        : null;
      set({ draftCustomerId: customer?.id ?? null });

      const activeId = get().activeOrderId;
      if (!activeId) return;
      const order = get().orders.find((o) => o.id === activeId);
      if (!order || order.status !== 'OPEN') return;

      await persistUpdatedOrder({
        ...order,
        customerId: customer?.id ?? null,
        customerNameSnapshot: customer?.name ?? null,
        customerPhoneSnapshot: customer?.phone ?? null,
        updatedAt: new Date().toISOString(),
      });
    },

    saveOpenTicketAndSend: async ({
      tableId,
      orderName,
      notes,
      customerId,
      clearActiveAfterSave = true,
      sendDraftsToKitchen = true,
      onPrintResult,
    }) => {
      const { activeOrderId, catalog, kdsMode, posLayoutPrefs, orders, customers } = get();
      if (!catalog) {
        throw new Error('Catálogo no disponible.');
      }

      const tableName = tableId
        ? catalog.tables.find((t) => t.id === tableId)?.name ?? null
        : null;
      const customer = customerId
        ? customers.find((c) => c.id === customerId) ?? null
        : null;

      if (!activeOrderId) {
        const label =
          orderName.trim() ||
          (tableName && customer ? `${tableName} · ${customer.name}` : '') ||
          tableName ||
          customer?.name ||
          '';
        set({
          draftTableId: tableId,
          draftOrderName: label,
          draftNotes: notes?.trim() || '',
          draftCustomerId: customer?.id ?? null,
        });
        return label || 'Mostrador';
      }

      let order = orders.find((o) => o.id === activeOrderId);
      if (!order) {
        throw new Error('Pedido activo no encontrado.');
      }

      const diningOpt = catalog.diningOptions.find(
        (d) => d.id === order!.diningOptionId
      );
      const isTakeoutOrDelivery =
        diningOpt?.code === 'TAKEOUT' || diningOpt?.code === 'DELIVERY';
      const nowIso = new Date().toISOString();
      const clockLabel = new Date(nowIso).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });

      const autoName =
        tableName && customer
          ? `${tableName} · ${customer.name}`
          : tableName
            ? tableName
            : customer
              ? isTakeoutOrDelivery && diningOpt
                ? `${diningOpt.name} · ${customer.name}`
                : customer.name
              : isTakeoutOrDelivery && diningOpt
                ? `${diningOpt.name} · ${clockLabel}`
                : `Ticket · ${clockLabel}`;

      const finalName = orderName.trim() || autoName;
      let events: KitchenEvent[] = [];
      let dispatchedBatchId: string | null = null;

      order = {
        ...order,
        tableId,
        orderName: finalName,
        notes: notes?.trim() || null,
        customerId: customer?.id ?? null,
        customerNameSnapshot: customer?.name ?? null,
        customerPhoneSnapshot: customer?.phone ?? null,
        updatedAt: nowIso,
      };

      if (sendDraftsToKitchen && order.items.some((i) => i.prepStatus === 'DRAFT')) {
        const effectiveKdsMode: KdsMode = posLayoutPrefs.enableOrderStatusSemaphore
          ? 'TWO_STEP'
          : kdsMode;
        const dispatched = dispatchKitchenBatch({
          storeId: catalog.storeId,
          orderId: order.id,
          items: order.items,
          existingBatches: order.batches,
          kdsMode: effectiveKdsMode,
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });
        order = {
          ...recomputeOrderRecord(order, dispatched.updatedItems),
          batches: [...order.batches, dispatched.batch],
        };
        events = dispatched.events;
        dispatchedBatchId = dispatched.batch.id;
      }

      await persistUpdatedOrder(order, events);
      if (dispatchedBatchId) {
        const printSummary = await dispatchAutoKitchenPrints(order, dispatchedBatchId);
        onPrintResult?.(printSummary, order, dispatchedBatchId);
      }

      if (clearActiveAfterSave) {
        const defaultDining =
          catalog.diningOptions.find((d) => d.isDefault)?.id ??
          catalog.diningOptions[0]?.id ??
          null;
        set({
          activeOrderId: null,
          draftDiningOptionId: defaultDining,
          draftTableId: null,
          draftCustomerId: null,
          draftOrderName: '',
          draftNotes: '',
          activeSeatNumber: 1,
          activeCourseNumber: 1,
        });
      } else {
        set({
          draftTableId: order.tableId,
          draftCustomerId: order.customerId ?? null,
          draftOrderName: order.orderName ?? '',
          draftNotes: order.notes ?? '',
        });
      }

      return `${order.displayNumber} (${finalName})`;
    },

    startNewOrder: () => {
      const catalog = get().catalog;
      const defaultDining =
        catalog?.diningOptions.find((d) => d.isDefault)?.id ??
        catalog?.diningOptions[0]?.id ??
        null;
      set({
        activeOrderId: null,
        draftDiningOptionId: defaultDining,
        draftTableId: null,
        draftCustomerId: null,
        draftOrderName: '',
        draftNotes: '',
        activeSeatNumber: 1,
        activeCourseNumber: 1,
        draftSource: 'POS',
      });
    },

    selectOpenOrder: (orderId) => {
      const order = get().orders.find((o) => o.id === orderId);
      if (!order) return;
      set({
        activeOrderId: order.id,
        draftDiningOptionId: order.diningOptionId,
        draftTableId: order.tableId,
        draftCustomerId: order.customerId ?? null,
        draftOrderName: order.orderName ?? '',
        draftNotes: order.notes ?? '',
        activeSeatNumber: 1,
        activeCourseNumber: 1,
      });
    },

    setOrderDiningOption: async (diningOptionId) => {
      set({ draftDiningOptionId: diningOptionId });
      const activeId = get().activeOrderId;
      const catalog = get().catalog;
      if (!activeId || !catalog) return;
      const order = get().orders.find((o) => o.id === activeId);
      if (!order || order.status !== 'OPEN') return;

      const nextDiningOption = catalog.diningOptions.find(
        (d) => d.id === diningOptionId
      );
      const comboParentIds = new Set(
        order.items
          .map((i) => i.parentItemId)
          .filter((id): id is string => Boolean(id))
      );

      // Recompute DRAFT fixed-price standalone items to reflect the new channel markup/overrides
      const repricedItems = order.items.map((item) => {
        if (
          item.prepStatus !== 'DRAFT' ||
          item.parentItemId !== null ||
          comboParentIds.has(item.id) ||
          item.productId === SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID
        ) {
          return item;
        }
        const variant = catalog.variants.find((v) => v.id === item.variantId);
        if (!variant || variant.pricingType === 'VARIABLE') {
          return item;
        }
        const resolved = resolveVariantConfig(
          variant,
          catalog.overrides,
          catalog.storeId,
          diningOptionId
        );
        const nextUnitPrice = applyChannelPriceMarkupCents(
          resolved.priceCents,
          nextDiningOption?.priceMarkupBps
        );
        const modPriceSum = item.modifiers.reduce(
          (sum, m) => sum + m.totalPriceDeltaCents,
          0
        );
        const allocatedPriceCents = nextUnitPrice * item.quantity;
        return {
          ...item,
          unitPriceCents: nextUnitPrice,
          allocatedPriceCents,
          totalCents: Math.max(0, allocatedPriceCents + modPriceSum - item.discountCents),
        };
      });

      const updatedOrder = recomputeOrderRecord(
        { ...order, diningOptionId },
        repricedItems
      );
      await persistUpdatedOrder(updatedOrder);
    },

    selectTable: (tableId) => {
      const { catalog, orders } = get();
      if (!catalog) return;

      if (tableId === null) {
        const defaultDining =
          catalog.diningOptions.find((d) => d.isDefault)?.id ??
          catalog.diningOptions[0]?.id ??
          null;
        set({
          activeOrderId: null,
          draftTableId: null,
          draftDiningOptionId: defaultDining,
          draftCustomerId: null,
          draftOrderName: '',
          draftNotes: '',
          activeCourseNumber: 1,
        });
        return;
      }

      const existingTableOrder = orders.find(
        (o) => o.status === 'OPEN' && o.tableId === tableId
      );
      if (existingTableOrder) {
        set({
          activeOrderId: existingTableOrder.id,
          draftDiningOptionId: existingTableOrder.diningOptionId,
          draftTableId: existingTableOrder.tableId,
          draftCustomerId: existingTableOrder.customerId ?? null,
          draftOrderName: existingTableOrder.orderName ?? '',
          draftNotes: existingTableOrder.notes ?? '',
          activeCourseNumber: 1,
        });
        return;
      }

      const tableName =
        catalog.tables.find((t) => t.id === tableId)?.name ?? 'Mesa';
      const dineInOption =
        catalog.diningOptions.find((d) => d.code === 'DINE_IN')?.id ??
        catalog.diningOptions[0]?.id ??
        null;
      set({
        activeOrderId: null,
        draftTableId: tableId,
        draftDiningOptionId: dineInOption,
        draftCustomerId: null,
        draftOrderName: tableName,
        draftNotes: '',
        activeCourseNumber: 1,
      });
    },

    moveOrderToTable: async (orderId, targetTableId) => {
      const { catalog, orders } = get();
      if (!catalog) return;
      const order = orders.find((o) => o.id === orderId);
      if (!order || order.status !== 'OPEN') return;

      const targetName = targetTableId
        ? (catalog.tables.find((t) => t.id === targetTableId)?.name ?? order.orderName)
        : `Pedido ${order.displayNumber}`;

      const updated: PersistedOrderRecord = {
        ...order,
        tableId: targetTableId,
        orderName: targetName,
        updatedAt: new Date().toISOString(),
      };
      await persistUpdatedOrder(updated);
      if (get().activeOrderId === orderId) {
        set({ draftTableId: targetTableId, draftOrderName: targetName ?? '' });
      }
    },

    swapOrderTables: async (orderIdA, orderIdB) => {
      const { catalog, orders } = get();
      if (!catalog || orderIdA === orderIdB) return;
      const orderA = orders.find((o) => o.id === orderIdA && o.status === 'OPEN');
      const orderB = orders.find((o) => o.id === orderIdB && o.status === 'OPEN');
      if (!orderA || !orderB) return;

      const nowIso = new Date().toISOString();
      const { updatedA, updatedB } = buildSwappedTableOrders({
        orderA,
        orderB,
        tables: catalog.tables,
        nowIso,
      });

      const repo = getPosRepository();
      await repo.saveOrder(updatedA);
      await repo.saveOrder(updatedB);

      set((prev) => ({
        orders: prev.orders.map((o) => {
          if (o.id === updatedA.id) return updatedA;
          if (o.id === updatedB.id) return updatedB;
          return o;
        }),
        draftTableId:
          prev.activeOrderId === updatedA.id
            ? updatedA.tableId
            : prev.activeOrderId === updatedB.id
              ? updatedB.tableId
              : prev.draftTableId,
        draftOrderName:
          prev.activeOrderId === updatedA.id
            ? (updatedA.orderName ?? '')
            : prev.activeOrderId === updatedB.id
              ? (updatedB.orderName ?? '')
              : prev.draftOrderName,
      }));
      lanSyncClient.publishOrder(updatedA);
      lanSyncClient.publishOrder(updatedB);
    },

    mergeOpenOrders: async (orderIds) => {
      const uniqueIds = Array.from(new Set(orderIds));
      if (uniqueIds.length < 2) {
        throw new Error('Selecciona al menos 2 tickets para fusionar.');
      }
      const { orders } = get();
      const targets = uniqueIds
        .map((id) => orders.find((o) => o.id === id && o.status === 'OPEN'))
        .filter((o): o is PersistedOrderRecord => Boolean(o));

      if (targets.length < 2) {
        throw new Error('No se encontraron suficientes tickets abiertos para fusionar.');
      }

      const [primary, ...sources] = targets;
      const nowIso = new Date().toISOString();

      let mergedItems = [...primary.items];
      let mergedBatches = [...primary.batches];
      let mergedPaidCents = primary.paidCents;
      const mergedNotes = [primary.notes, ...sources.map((s) => s.notes)]
        .filter((n): n is string => Boolean(n && n.trim()))
        .join(' · ');

      for (const src of sources) {
        const batchOffset = mergedBatches.length;
        const remappedBatches = src.batches.map((b, idx) => ({
          ...b,
          orderId: primary.id,
          batchNumber: batchOffset + idx + 1,
        }));
        const remappedItems = src.items.map((item) => ({
          ...item,
          orderId: primary.id,
        }));
        mergedBatches = [...mergedBatches, ...remappedBatches];
        mergedItems = [...mergedItems, ...remappedItems];
        mergedPaidCents += src.paidCents;
      }

      const updatedPrimary: PersistedOrderRecord = {
        ...recomputeOrderRecord(primary, mergedItems, primary.tipCents, mergedPaidCents),
        batches: mergedBatches,
        notes: mergedNotes || null,
        updatedAt: nowIso,
      };

      const repo = getPosRepository();
      await repo.saveOrder(updatedPrimary);

      const mergedSourceIds = new Set(sources.map((s) => s.id));
      const updatedSources: PersistedOrderRecord[] = sources.map((src) => ({
        ...src,
        status: 'MERGED',
        items: [],
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
        closedAt: nowIso,
        updatedAt: nowIso,
      }));
      for (const closedSrc of updatedSources) {
        await repo.saveOrder(closedSrc);
      }

      const sourceMap = new Map(updatedSources.map((s) => [s.id, s]));
      set((prev) => ({
        orders: prev.orders.map((o) => {
          if (o.id === updatedPrimary.id) return updatedPrimary;
          return sourceMap.get(o.id) ?? o;
        }),
        activeOrderId:
          prev.activeOrderId && mergedSourceIds.has(prev.activeOrderId)
            ? updatedPrimary.id
            : prev.activeOrderId,
        draftTableId:
          prev.activeOrderId && mergedSourceIds.has(prev.activeOrderId)
            ? updatedPrimary.tableId
            : prev.draftTableId,
        draftOrderName:
          prev.activeOrderId && mergedSourceIds.has(prev.activeOrderId)
            ? (updatedPrimary.orderName ?? '')
            : prev.draftOrderName,
      }));
      lanSyncClient.publishOrder(updatedPrimary);
      for (const closedSrc of updatedSources) {
        lanSyncClient.publishOrder(closedSrc);
      }

      return updatedPrimary.orderName ?? updatedPrimary.displayNumber;
    },

    cancelOpenOrder: async (orderId, reason = 'Cuenta cancelada') => {
      const { catalog, orders } = get();
      const target = orders.find((o) => o.id === orderId && o.status === 'OPEN');
      if (!target) return;

      const nowIso = new Date().toISOString();
      const cancelled = buildCancelledOpenOrder({
        order: target,
        reason,
        actorUserId: catalog?.defaultUserId ?? null,
        nowIso,
      });

      const repo = getPosRepository();
      await repo.saveOrder(cancelled);

      set((prev) => {
        const wasActive = prev.activeOrderId === orderId;
        return {
          orders: prev.orders.map((o) => (o.id === orderId ? cancelled : o)),
          activeOrderId: wasActive ? null : prev.activeOrderId,
          draftTableId: wasActive ? null : prev.draftTableId,
          draftCustomerId: wasActive ? null : prev.draftCustomerId,
          draftOrderName: wasActive ? '' : prev.draftOrderName,
          draftNotes: wasActive ? '' : prev.draftNotes,
          activeSeatNumber: wasActive ? 1 : prev.activeSeatNumber,
          activeCourseNumber: wasActive ? 1 : prev.activeCourseNumber,
        };
      });
      lanSyncClient.publishOrder(cancelled);
    },

    setOrderName: async (orderName) => {
      set({ draftOrderName: orderName });
      const activeId = get().activeOrderId;
      if (!activeId) return;
      const order = get().orders.find((o) => o.id === activeId);
      if (!order || order.status !== 'OPEN') return;
      await persistUpdatedOrder({
        ...order,
        orderName: orderName.trim() || order.orderName,
        updatedAt: new Date().toISOString(),
      });
    },

    addSingleItem: async ({
      productId,
      variantId,
      quantity = 1,
      customUnitPriceCents,
      modifierInputs = [],
      notes = null,
      seatNumber,
      courseNumber,
    }) => {
      const catalog = get().catalog;
      if (!catalog) throw new Error('Catálogo no disponible.');
      const effectiveSeat = seatNumber ?? get().activeSeatNumber;
      const effectiveCourse = Math.max(
        1,
        Math.min(3, Math.trunc(courseNumber ?? get().activeCourseNumber))
      );

      const productMeta = catalog.products.find((p) => p.product.id === productId);
      const variant = catalog.variants.find((v) => v.id === variantId);
      if (!productMeta || !variant) {
        throw new Error('Producto o variante no encontrado.');
      }

      const order = await ensureActiveOrder();
      const activeDiningOption = catalog.diningOptions.find(
        (d) => d.id === order.diningOptionId
      );
      const resolved = resolveVariantConfig(
        variant,
        catalog.overrides,
        catalog.storeId,
        order.diningOptionId
      );
      if (
        !resolved.isAvailable ||
        (resolved.remainingQty !== null && resolved.remainingQty < quantity)
      ) {
        throw new Error(`"${productMeta.product.name}" está agotado (86).`);
      }

      const effectiveUnitPriceCents =
        variant.pricingType === 'VARIABLE' && customUnitPriceCents !== undefined
          ? Math.max(0, Math.round(customUnitPriceCents))
          : applyChannelPriceMarkupCents(
              resolved.priceCents,
              activeDiningOption?.priceMarkupBps
            );

      const itemId = createUuid();
      const attachedGroupIds = catalog.productModifierGroups
        .filter((link) => link.productId === productId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((link) => link.modifierGroupId);

      const resolvedModifiers = resolveEffectiveModifiers({
        orderItemId: itemId,
        itemQuantity: quantity,
        attachedGroupIds,
        modifierGroups: catalog.modifierGroups,
        modifiers: catalog.modifiers,
        groupInputs: modifierInputs,
        idGenerator: createUuid,
      });

      const modPriceSum = resolvedModifiers.reduce(
        (sum, m) => sum + m.totalPriceDeltaCents,
        0
      );
      const modCostSum = resolvedModifiers.reduce((sum, m) => sum + m.costDeltaCents, 0);
      const variantLabel = [variant.option1Value, variant.option2Value]
        .filter(Boolean)
        .join(' / ');

      const newItem: OrderItemDraft = {
        id: itemId,
        orderId: order.id,
        kitchenBatchId: null,
        parentItemId: null,
        comboSlotId: null,
        productId: productMeta.product.id,
        variantId: variant.id,
        stationId: resolved.stationId,
        productNameSnapshot: productMeta.product.name,
        variantNameSnapshot: variantLabel || null,
        seatNumber: effectiveSeat,
        courseNumber: effectiveCourse,
        quantity,
        unitPriceCents: effectiveUnitPriceCents,
        allocatedPriceCents: effectiveUnitPriceCents * quantity,
        unitCostCents: variant.costCents + Math.round(modCostSum / quantity),
        discountCents: 0,
        taxCents: 0,
        totalCents: effectiveUnitPriceCents * quantity + modPriceSum,
        prepMinutes: resolved.stationId === null ? 0 : productMeta.product.prepMinutes,
        prepStatus: 'DRAFT',
        fireAt: null,
        startedAt: null,
        readyAt: null,
        servedAt: null,
        notes,
        hasAllergy: resolvedModifiers.some((m) => m.isAllergy),
        voidReason: null,
        voidedBy: null,
        voidedAt: null,
        modifiers: resolvedModifiers,
      };

      const updatedOrder = recomputeOrderRecord(
        order,
        mergeOrAppendDraftItem(order.items, newItem)
      );
      await persistUpdatedOrder(updatedOrder);
    },

    importWhatsappOrder: async ({
      targetMode,
      orderRef,
      diningOptionId,
      tableId,
      customer,
      paymentMethod,
      cashChangeFor,
      scheduledTime,
      deliveryZoneName,
      deliveryFeeCents,
      includeDeliveryLine,
      deliveryLineLabel,
      gpsUrl,
      promoLabel,
      verifiedCouponDiscountCents,
      generalNotes,
      items,
    }) => {
      const catalog = get().catalog;
      if (!catalog) throw new Error('Catálogo no disponible.');
      if (items.length === 0) {
        throw new Error('No hay productos válidos para importar.');
      }

      // 1. Upsert customer locally by normalized phone (or create if new)
      const trimmedName = customer.name.trim();
      const phoneDigits = sanitizeWhatsappPhone(customer.phone ?? '');
      const normalizedPhone = phoneDigits.length >= 7 ? phoneDigits : null;
      const combinedAddress =
        customer.address && customer.references
          ? `${customer.address.trim()} (${customer.references.trim()})`
          : customer.address?.trim() || null;

      let resolvedCustomer: SeedCustomer | null = null;
      let customerAction: 'CREATED' | 'UPDATED' | 'MATCHED' | 'NONE' = 'NONE';

      if (normalizedPhone) {
        const existing = get().customers.find((c) => {
          const digits = sanitizeWhatsappPhone(c.phone ?? '');
          return (
            digits.length >= 7 &&
            (digits === normalizedPhone ||
              digits.endsWith(normalizedPhone.slice(-10)) ||
              normalizedPhone.endsWith(digits.slice(-10)))
          );
        });
        if (existing) {
          const nextName = trimmedName || existing.name;
          const nextAddr = combinedAddress || existing.defaultAddress;
          const nextNotes = gpsUrl
            ? composeCustomerNotesWithMapsUrl(existing.notes, gpsUrl)
            : existing.notes;
          const changed =
            nextName !== existing.name ||
            nextAddr !== existing.defaultAddress ||
            nextNotes !== existing.notes;
          if (changed) {
            const updatedCustomer: SeedCustomer = {
              ...existing,
              name: nextName,
              defaultAddress: nextAddr,
              notes: nextNotes,
            };
            set({
              customers: get().customers.map((c) =>
                c.id === existing.id ? updatedCustomer : c
              ),
            });
            broadcastSharedCatalogUpdate('CUSTOMERS');
            resolvedCustomer = updatedCustomer;
            customerAction = 'UPDATED';
          } else {
            resolvedCustomer = existing;
            customerAction = 'MATCHED';
          }
        }
      }

      if (!resolvedCustomer && (trimmedName || normalizedPhone)) {
        const created: SeedCustomer = {
          id: createUuid(),
          organizationId: catalog.organizationId,
          name: trimmedName || `Cliente ${normalizedPhone}`,
          phone: normalizedPhone,
          defaultAddress: combinedAddress,
          notes: gpsUrl ? composeCustomerNotesWithMapsUrl(null, gpsUrl) : null,
        };
        set({ customers: [created, ...get().customers] });
        broadcastSharedCatalogUpdate('CUSTOMERS');
        resolvedCustomer = created;
        customerAction = 'CREATED';
      }

      // 2. Compose structured notes with [WA #ref] tag for duplicate detection
      const noteParts: string[] = [];
      if (orderRef) noteParts.push(`[WA #${orderRef.toUpperCase()}]`);
      if (scheduledTime) noteParts.push(`AGENDADO ${scheduledTime}`);
      if (deliveryZoneName) {
        noteParts.push(
          `Col. ${deliveryZoneName}${deliveryFeeCents && deliveryFeeCents > 0 ? ` (Envío $${(deliveryFeeCents / 100).toFixed(2)})` : ' (Envío gratis)'}`
        );
      }
      if (combinedAddress) noteParts.push(`Dir: ${combinedAddress}`);
      if (gpsUrl) noteParts.push(`GPS: ${gpsUrl}`);
      if (promoLabel) noteParts.push(promoLabel);
      if (paymentMethod) {
        const payLabel =
          paymentMethod === 'tarjeta'
            ? 'Tarjeta'
            : paymentMethod === 'transferencia'
              ? 'Transferencia'
              : 'Efectivo';
        noteParts.push(
          `Pago: ${payLabel}${cashChangeFor ? ` (con ${cashChangeFor})` : ''}`
        );
      }
      if (generalNotes?.trim()) noteParts.push(generalNotes.trim());
      const composedNotes = noteParts.join(' · ');

      const composedOrderName =
        trimmedName || (orderRef ? `Web #${orderRef.toUpperCase()}` : 'Pedido WhatsApp');

      // 3. Prepare new order draft or keep active order
      if (targetMode === 'NEW_ORDER' || !get().activeOrderId) {
        const fallbackDining =
          diningOptionId ??
          catalog.diningOptions.find((d) => d.isDefault)?.id ??
          catalog.diningOptions[0]?.id ??
          null;
        set({
          activeOrderId: null,
          draftSource: 'WEB_WHATSAPP',
          draftDiningOptionId: fallbackDining,
          draftTableId: tableId,
          draftCustomerId: resolvedCustomer?.id ?? null,
          draftOrderName: composedOrderName,
          draftNotes: composedNotes,
          activeSeatNumber: 1,
          activeCourseNumber: 1,
        });
      } else {
        const currentOrder = get().orders.find((o) => o.id === get().activeOrderId);
        if (currentOrder && currentOrder.status === 'OPEN') {
          const mergedNotes = [currentOrder.notes, composedNotes]
            .filter((s): s is string => Boolean(s && s.trim()))
            .join(' | ');
          await persistUpdatedOrder({
            ...currentOrder,
            customerId: currentOrder.customerId ?? resolvedCustomer?.id ?? null,
            customerNameSnapshot:
              currentOrder.customerNameSnapshot ?? resolvedCustomer?.name ?? null,
            customerPhoneSnapshot:
              currentOrder.customerPhoneSnapshot ?? resolvedCustomer?.phone ?? null,
            notes: mergedNotes || null,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      const preExistingItemIds = new Set<string>(
        targetMode === 'APPEND_ACTIVE' && get().activeOrderId
          ? (get().orders.find((o) => o.id === get().activeOrderId)?.items.map((i) => i.id) ?? [])
          : []
      );

      // 4. Add all resolved items through standard TPV pricing/combo pipeline
      let addedCount = 0;
      for (const item of items) {
        if (item.isCombo && item.comboSlotSelections && item.comboSlotSelections.length > 0) {
          await get().addComboItem({
            comboProductId: item.productId,
            comboVariantId: item.variantId,
            slotSelections: item.comboSlotSelections,
            quantity: item.quantity,
            notes: item.notes,
          });
        } else {
          await get().addSingleItem({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            modifierInputs: item.modifierInputs,
            notes: item.notes,
          });
        }
        addedCount += item.quantity;
      }

      const safeDeliveryFeeCents =
        typeof deliveryFeeCents === 'number' && Number.isFinite(deliveryFeeCents) && deliveryFeeCents > 0
          ? Math.round(deliveryFeeCents)
          : 0;
      const safeVerifiedDiscountCents =
        typeof verifiedCouponDiscountCents === 'number' &&
        Number.isFinite(verifiedCouponDiscountCents) &&
        verifiedCouponDiscountCents > 0
          ? Math.round(verifiedCouponDiscountCents)
          : 0;

      // 5. Apply real non-kitchen delivery fee line item & verified store coupon discount
      let finalOrder = get().orders.find((o) => o.id === get().activeOrderId);
      if (finalOrder && (safeDeliveryFeeCents > 0 || includeDeliveryLine || safeVerifiedDiscountCents > 0)) {
        const nowIso = new Date().toISOString();
        let updatedItems = [...finalOrder.items];

        // Apply verified store coupon discount only across newly imported non-voided regular lines
        if (safeVerifiedDiscountCents > 0) {
          let remaining = safeVerifiedDiscountCents;
          updatedItems = updatedItems.map((it) => {
            if (
              remaining <= 0 ||
              preExistingItemIds.has(it.id) ||
              it.prepStatus === 'VOIDED' ||
              it.parentItemId !== null ||
              it.productId === SYSTEM_DELIVERY_FEE_PRODUCT_ID ||
              it.productId === SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID
            ) {
              return it;
            }
            const available = Math.max(0, it.totalCents);
            if (available <= 0) return it;
            const applyCents = Math.min(available, remaining);
            remaining -= applyCents;
            const nextDiscount = it.discountCents + applyCents;
            const nextTotal = Math.max(0, it.totalCents - applyCents);
            return {
              ...it,
              discountCents: nextDiscount,
              totalCents: nextTotal,
              allocatedPriceCents: nextTotal,
            };
          });
        }

        // Append or update non-kitchen delivery fee line (editable in EditOrderItemModal even when $0)
        if (safeDeliveryFeeCents > 0 || includeDeliveryLine) {
          const label =
            (deliveryLineLabel ?? '').trim() ||
            (deliveryZoneName
              ? `Envío a domicilio (${deliveryZoneName})`
              : safeDeliveryFeeCents > 0
                ? 'Envío a domicilio'
                : 'Envío a domicilio (Gratis)');
          const existingDeliveryIdx = updatedItems.findIndex(
            (it) =>
              it.prepStatus !== 'VOIDED' &&
              it.productId === SYSTEM_DELIVERY_FEE_PRODUCT_ID
          );
          if (existingDeliveryIdx >= 0) {
            const existingDelivery = updatedItems[existingDeliveryIdx];
            updatedItems[existingDeliveryIdx] = {
              ...existingDelivery,
              productNameSnapshot: label,
              unitPriceCents: safeDeliveryFeeCents,
              allocatedPriceCents: safeDeliveryFeeCents,
              totalCents: safeDeliveryFeeCents,
              notes: deliveryZoneName ? `Col. ${deliveryZoneName}` : existingDelivery.notes,
            };
          } else {
            const deliveryItem: OrderItemDraft = {
              id: createUuid(),
              orderId: finalOrder.id,
              kitchenBatchId: null,
              parentItemId: null,
              comboSlotId: null,
              productId: SYSTEM_DELIVERY_FEE_PRODUCT_ID,
              variantId: SYSTEM_DELIVERY_FEE_PRODUCT_ID,
              stationId: null,
              productNameSnapshot: label,
              variantNameSnapshot: null,
              seatNumber: 0,
              courseNumber: 1,
              quantity: 1,
              unitPriceCents: safeDeliveryFeeCents,
              allocatedPriceCents: safeDeliveryFeeCents,
              unitCostCents: 0,
              discountCents: 0,
              taxCents: 0,
              totalCents: safeDeliveryFeeCents,
              prepMinutes: 0,
              prepStatus: 'SERVED',
              fireAt: nowIso,
              startedAt: null,
              readyAt: nowIso,
              servedAt: nowIso,
              notes: deliveryZoneName ? `Col. ${deliveryZoneName}` : null,
              hasAllergy: false,
              voidReason: null,
              voidedBy: null,
              voidedAt: null,
              modifiers: [],
            };
            updatedItems = [...updatedItems, deliveryItem];
          }
        }

        finalOrder = recomputeOrderRecord(finalOrder, updatedItems);
        await persistUpdatedOrder(finalOrder);
      }

      return {
        addedCount,
        orderDisplayNumber: finalOrder?.displayNumber ?? '',
        customerAction,
      };
    },

    addComboItem: async ({
      comboProductId,
      comboVariantId,
      slotSelections,
      quantity = 1,
      notes = null,
      seatNumber,
      courseNumber,
    }) => {
      const catalog = get().catalog;
      if (!catalog) throw new Error('Catálogo no disponible.');
      const effectiveSeat = seatNumber ?? get().activeSeatNumber;
      const effectiveCourse = Math.max(
        1,
        Math.min(3, Math.trunc(courseNumber ?? get().activeCourseNumber))
      );
      const repeatCount = Math.max(1, Math.min(20, Math.trunc(quantity)));

      const comboMeta = catalog.products.find((p) => p.product.id === comboProductId);
      const comboVariant = catalog.variants.find((v) => v.id === comboVariantId);
      if (!comboMeta || !comboVariant) {
        throw new Error('Combo no encontrado.');
      }

      const order = await ensureActiveOrder();
      const activeDiningOption = catalog.diningOptions.find(
        (d) => d.id === order.diningOptionId
      );
      const markupBps = activeDiningOption?.priceMarkupBps ?? 0;
      const effectiveComboVariant =
        markupBps > 0
          ? {
              ...comboVariant,
              defaultPriceCents: applyChannelPriceMarkupCents(
                comboVariant.defaultPriceCents,
                markupBps
              ),
            }
          : comboVariant;
      const productsById = new Map(catalog.products.map((p) => [p.product.id, p.product]));
      const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));
      const modifierGroupIdsByProductId = new Map<string, string[]>();
      for (const link of [...catalog.productModifierGroups].sort(
        (a, b) => a.sortOrder - b.sortOrder
      )) {
        const list = modifierGroupIdsByProductId.get(link.productId) ?? [];
        list.push(link.modifierGroupId);
        modifierGroupIdsByProductId.set(link.productId, list);
      }

      const allAdded: OrderItemDraft[] = [];
      for (let i = 0; i < repeatCount; i += 1) {
        const built = buildComboOrderItems({
          orderId: order.id,
          storeId: catalog.storeId,
          diningOptionId: order.diningOptionId,
          comboProduct: comboMeta.product,
          comboVariant: effectiveComboVariant,
          notes,
          slots: catalog.comboSlots,
          slotOptions: catalog.comboSlotOptions,
          slotSelections,
          productsById,
          variantsById,
          overrides: catalog.overrides,
          modifierGroupIdsByProductId,
          modifierGroups: catalog.modifierGroups,
          modifiers: catalog.modifiers,
          idGenerator: createUuid,
        });
        for (const it of built.allItems) {
          allAdded.push({
            ...it,
            seatNumber: effectiveSeat,
            courseNumber: effectiveCourse,
          });
        }
      }

      const updatedOrder = recomputeOrderRecord(order, [
        ...order.items,
        ...allAdded,
      ]);
      await persistUpdatedOrder(updatedOrder);
    },

    replaceDraftComboItem: async (
      orderId,
      parentItemId,
      {
        comboProductId,
        comboVariantId,
        slotSelections,
        quantity = 1,
        notes = null,
        seatNumber,
        courseNumber,
      }
    ) => {
      const { catalog, orders } = get();
      if (!catalog) throw new Error('Catálogo no disponible.');
      const order = orders.find((o) => o.id === orderId);
      if (!order) throw new Error('Pedido no encontrado.');
      const existingParent = order.items.find((i) => i.id === parentItemId);
      if (!existingParent || existingParent.prepStatus !== 'DRAFT') {
        throw new Error('Solo se pueden modificar combos antes de enviarlos a cocina.');
      }

      const comboMeta = catalog.products.find((p) => p.product.id === comboProductId);
      const comboVariant = catalog.variants.find((v) => v.id === comboVariantId);
      if (!comboMeta || !comboVariant) {
        throw new Error('Combo no encontrado.');
      }

      const activeDiningOption = catalog.diningOptions.find(
        (d) => d.id === order.diningOptionId
      );
      const markupBps = activeDiningOption?.priceMarkupBps ?? 0;
      const effectiveComboVariant =
        markupBps > 0
          ? {
              ...comboVariant,
              defaultPriceCents: applyChannelPriceMarkupCents(
                comboVariant.defaultPriceCents,
                markupBps
              ),
            }
          : comboVariant;
      const productsById = new Map(catalog.products.map((p) => [p.product.id, p.product]));
      const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));
      const modifierGroupIdsByProductId = new Map<string, string[]>();
      for (const link of [...catalog.productModifierGroups].sort(
        (a, b) => a.sortOrder - b.sortOrder
      )) {
        const list = modifierGroupIdsByProductId.get(link.productId) ?? [];
        list.push(link.modifierGroupId);
        modifierGroupIdsByProductId.set(link.productId, list);
      }

      const built = buildComboOrderItems({
        orderId: order.id,
        storeId: catalog.storeId,
        diningOptionId: order.diningOptionId,
        comboProduct: comboMeta.product,
        comboVariant: effectiveComboVariant,
        notes,
        slots: catalog.comboSlots,
        slotOptions: catalog.comboSlotOptions,
        slotSelections,
        productsById,
        variantsById,
        overrides: catalog.overrides,
        modifierGroupIdsByProductId,
        modifierGroups: catalog.modifierGroups,
        modifiers: catalog.modifiers,
        idGenerator: createUuid,
      });

      const preservedSeat = seatNumber ?? existingParent.seatNumber;
      const preservedCourse = courseNumber ?? existingParent.courseNumber;
      const preservedDiscount = existingParent.discountCents;
      const repeatCount = Math.max(1, Math.min(20, Math.trunc(quantity)));
      const rebuiltItems: OrderItemDraft[] = [];

      const applyParentMeta = (items: OrderItemDraft[]) =>
        items.map((it) => {
          if (it.parentItemId === null) {
            const totalCents = Math.max(0, it.totalCents - Math.min(it.totalCents, preservedDiscount));
            return {
              ...it,
              seatNumber: preservedSeat,
              courseNumber: preservedCourse,
              discountCents: preservedDiscount,
              totalCents,
            };
          }
          return {
            ...it,
            seatNumber: preservedSeat,
            courseNumber: preservedCourse,
          };
        });

      rebuiltItems.push(...applyParentMeta(built.allItems));
      for (let i = 1; i < repeatCount; i += 1) {
        const extra = buildComboOrderItems({
          orderId: order.id,
          storeId: catalog.storeId,
          diningOptionId: order.diningOptionId,
          comboProduct: comboMeta.product,
          comboVariant: effectiveComboVariant,
          notes,
          slots: catalog.comboSlots,
          slotOptions: catalog.comboSlotOptions,
          slotSelections,
          productsById,
          variantsById,
          overrides: catalog.overrides,
          modifierGroupIdsByProductId,
          modifierGroups: catalog.modifierGroups,
          modifiers: catalog.modifiers,
          idGenerator: createUuid,
        });
        rebuiltItems.push(
          ...extra.allItems.map((it) => ({
            ...it,
            seatNumber: preservedSeat,
            courseNumber: preservedCourse,
          }))
        );
      }

      const firstParentIndex = order.items.findIndex((i) => i.id === parentItemId);
      const remaining = order.items.filter(
        (i) => i.id !== parentItemId && i.parentItemId !== parentItemId
      );
      const insertAt = Math.min(Math.max(0, firstParentIndex), remaining.length);
      const nextItems = [
        ...remaining.slice(0, insertAt),
        ...rebuiltItems,
        ...remaining.slice(insertAt),
      ];

      const updatedOrder = recomputeOrderRecord(order, nextItems);
      await persistUpdatedOrder(updatedOrder);
    },

    updateOrderItem: async (orderId, itemId, patch) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!order) return;

      const target = order.items.find((i) => i.id === itemId);
      if (!target) return;

      const isComboParent = order.items.some((i) => i.parentItemId === itemId);
      const nextItems = order.items.map((item) => {
        if (item.parentItemId === itemId) {
          const updatedChild: OrderItemDraft = { ...item };
          if (patch.seatNumber !== undefined) {
            updatedChild.seatNumber = Math.max(
              0,
              Math.min(12, Math.trunc(patch.seatNumber))
            );
          }
          if (patch.courseNumber !== undefined && target.prepStatus === 'DRAFT') {
            updatedChild.courseNumber = Math.max(
              1,
              Math.min(3, Math.trunc(patch.courseNumber))
            );
          }
          return updatedChild;
        }
        if (item.id !== itemId) return item;

        const canEditConfig = item.prepStatus === 'DRAFT' && !isComboParent;
        const nextQty =
          patch.quantity !== undefined && canEditConfig
            ? Math.max(1, Math.trunc(patch.quantity))
            : item.quantity;
        const nextNotes = patch.notes !== undefined ? patch.notes : item.notes;
        const nextDiscount =
          patch.discountCents !== undefined
            ? Math.max(0, Math.trunc(patch.discountCents))
            : item.discountCents;
        const nextSeat =
          patch.seatNumber !== undefined
            ? Math.max(0, Math.min(12, Math.trunc(patch.seatNumber)))
            : item.seatNumber;
        const nextCourse =
          patch.courseNumber !== undefined && item.prepStatus === 'DRAFT'
            ? Math.max(1, Math.min(3, Math.trunc(patch.courseNumber)))
            : item.courseNumber;

        let nextVariantId = item.variantId;
        let nextVariantName = item.variantNameSnapshot;
        let nextUnitPriceCents = item.unitPriceCents;
        let nextStationId = item.stationId;
        let nextUnitCostCents = item.unitCostCents;
        let nextModifiers = item.modifiers;

        const currentCatalogVariant = catalog?.variants.find(
          (v) => v.id === item.variantId
        );
        const canEditItemUnitPrice =
          item.prepStatus !== 'VOIDED' &&
          !isComboParent &&
          (item.productId === SYSTEM_DELIVERY_FEE_PRODUCT_ID ||
            currentCatalogVariant?.pricingType === 'VARIABLE');
        if (canEditItemUnitPrice && patch.unitPriceCents !== undefined) {
          nextUnitPriceCents = Math.max(0, Math.round(patch.unitPriceCents));
        }

        if (canEditConfig && catalog && patch.variantId && patch.variantId !== item.variantId) {
          const nextVariant = catalog.variants.find(
            (v) => v.id === patch.variantId && v.productId === item.productId
          );
          if (nextVariant) {
            const resolved = resolveVariantConfig(
              nextVariant,
              catalog.overrides,
              catalog.storeId,
              order.diningOptionId
            );
            const activeDiningOption = catalog.diningOptions.find(
              (d) => d.id === order.diningOptionId
            );
            nextVariantId = nextVariant.id;
            nextVariantName =
              [nextVariant.option1Value, nextVariant.option2Value]
                .filter(Boolean)
                .join(' / ') || null;
            nextStationId = resolved.stationId;
            if (nextVariant.pricingType !== 'VARIABLE') {
              nextUnitPriceCents = applyChannelPriceMarkupCents(
                resolved.priceCents,
                activeDiningOption?.priceMarkupBps
              );
            }
            nextUnitCostCents = nextVariant.costCents;
          }
        }

        if (canEditConfig && catalog && patch.modifierInputs !== undefined) {
          const attachedGroupIds = catalog.productModifierGroups
            .filter((link) => link.productId === item.productId)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((link) => link.modifierGroupId);
          nextModifiers = resolveEffectiveModifiers({
            orderItemId: item.id,
            itemQuantity: nextQty,
            attachedGroupIds,
            modifierGroups: catalog.modifierGroups,
            modifiers: catalog.modifiers,
            groupInputs: patch.modifierInputs,
            idGenerator: createUuid,
          });
          const modCostSum = nextModifiers.reduce((s, m) => s + m.costDeltaCents, 0);
          const baseVariant = catalog.variants.find((v) => v.id === nextVariantId);
          nextUnitCostCents =
            (baseVariant?.costCents ?? item.unitCostCents) +
            Math.round(modCostSum / nextQty);
        } else {
          nextModifiers = item.modifiers.map((m) => ({
            ...m,
            totalPriceDeltaCents: calculateModifierLineCents(
              m.unitPriceDeltaCents,
              m.quantity,
              nextQty
            ),
          }));
        }

        const modSum = nextModifiers.reduce(
          (s, m) => s + m.totalPriceDeltaCents,
          0
        );
        const gross = nextUnitPriceCents * nextQty + modSum;
        const totalCents = Math.max(0, gross - Math.min(gross, nextDiscount));

        return {
          ...item,
          variantId: nextVariantId,
          variantNameSnapshot: nextVariantName,
          stationId: nextStationId,
          unitPriceCents: nextUnitPriceCents,
          unitCostCents: nextUnitCostCents,
          quantity: nextQty,
          seatNumber: nextSeat,
          courseNumber: nextCourse,
          notes: nextNotes,
          discountCents: nextDiscount,
          totalCents,
          allocatedPriceCents: isComboParent ? item.allocatedPriceCents : totalCents,
          modifiers: nextModifiers,
          hasAllergy: nextModifiers.some((m) => m.isAllergy),
        };
      });

      const updatedOrder = recomputeOrderRecord(order, nextItems);
      await persistUpdatedOrder(updatedOrder);
    },

    removeDraftItem: async (itemId) => {
      const activeId = get().activeOrderId;
      if (!activeId) return;
      const order = get().orders.find((o) => o.id === activeId);
      if (!order) return;

      const target = order.items.find((i) => i.id === itemId);
      if (!target || target.prepStatus !== 'DRAFT') return;

      const remaining = order.items.filter(
        (i) => i.id !== itemId && i.parentItemId !== itemId
      );
      if (remaining.length === 0 && order.batches.length === 0 && !order.tableId) {
        const voidedOrder: PersistedOrderRecord = {
          ...recomputeOrderRecord(order, []),
          status: 'VOIDED',
          closedAt: new Date().toISOString(),
        };
        await persistUpdatedOrder(voidedOrder);
        set({ activeOrderId: null, draftOrderName: '', draftNotes: '' });
        return;
      }
      const updatedOrder = recomputeOrderRecord(order, remaining);
      await persistUpdatedOrder(updatedOrder);
    },

    clearDraftItems: async () => {
      const activeId = get().activeOrderId;
      if (!activeId) return;
      const order = get().orders.find((o) => o.id === activeId);
      if (!order) return;

      const sentItems = order.items.filter((i) => i.prepStatus !== 'DRAFT');
      if (sentItems.length === 0 && order.batches.length === 0 && !order.tableId) {
        const voidedOrder: PersistedOrderRecord = {
          ...recomputeOrderRecord(order, []),
          status: 'VOIDED',
          closedAt: new Date().toISOString(),
        };
        await persistUpdatedOrder(voidedOrder);
        set({ activeOrderId: null, draftOrderName: '', draftNotes: '' });
        return;
      }
      const updatedOrder = recomputeOrderRecord(order, sentItems);
      await persistUpdatedOrder(updatedOrder);
    },

    voidSentItem: async (orderId, itemId, reason) => {
      const catalog = get().catalog;
      const order = get().orders.find((o) => o.id === orderId);
      if (!catalog || !order) return;

      const nowIso = new Date().toISOString();
      const events: KitchenEvent[] = [];
      const nextItems = order.items.map((item) => {
        if (item.id !== itemId && item.parentItemId !== itemId) {
          return item;
        }
        if (item.prepStatus === 'VOIDED' || item.prepStatus === 'SERVED') {
          return item;
        }
        const transitioned = transitionPrepStatus({
          storeId: catalog.storeId,
          item,
          nextStatus: 'VOIDED',
          actorUserId: catalog.defaultUserId,
          nowIso,
          voidReason: reason,
          idGenerator: createUuid,
        });
        events.push(transitioned.event);
        return transitioned.updatedItem;
      });

      const updatedOrder = recomputeOrderRecord(order, nextItems);
      await persistUpdatedOrder(updatedOrder, events);
    },

    sendActiveOrderToKitchen: async () => {
      const { activeOrderId, catalog, kdsMode, posLayoutPrefs, orders } = get();
      if (!activeOrderId || !catalog) {
        throw new Error('No hay un pedido activo para enviar a cocina.');
      }
      const order = orders.find((o) => o.id === activeOrderId);
      if (!order) {
        throw new Error('Pedido activo no encontrado.');
      }

      const nowIso = new Date().toISOString();
      const effectiveKdsMode: KdsMode = posLayoutPrefs.enableOrderStatusSemaphore
        ? 'TWO_STEP'
        : kdsMode;
      const dispatched = dispatchKitchenBatch({
        storeId: catalog.storeId,
        orderId: order.id,
        items: order.items,
        existingBatches: order.batches,
        kdsMode: effectiveKdsMode,
        actorUserId: catalog.defaultUserId,
        nowIso,
        idGenerator: createUuid,
      });

      const updatedOrder: PersistedOrderRecord = {
        ...recomputeOrderRecord(order, dispatched.updatedItems),
        batches: [...order.batches, dispatched.batch],
      };

      await persistUpdatedOrder(updatedOrder, dispatched.events);
      await dispatchAutoKitchenPrints(updatedOrder, dispatched.batch.id);
    },

    sendWaiterRoundToKitchen: async (orderId) => {
      const { catalog, kdsMode, posLayoutPrefs, orders } = get();
      if (!catalog) {
        throw new Error('Catálogo no disponible.');
      }
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        throw new Error('Comanda no encontrada.');
      }

      const nowIso = new Date().toISOString();
      const effectiveKdsMode: KdsMode = posLayoutPrefs.enableOrderStatusSemaphore
        ? 'TWO_STEP'
        : kdsMode;
      const dispatched = dispatchKitchenBatch({
        storeId: catalog.storeId,
        orderId: order.id,
        items: order.items,
        existingBatches: order.batches,
        kdsMode: effectiveKdsMode,
        actorUserId: catalog.defaultUserId,
        activeCourseNumber: 1,
        nowIso,
        idGenerator: createUuid,
      });

      const tableName = order.tableId
        ? (catalog.tables.find((t) => t.id === order.tableId)?.name ?? null)
        : null;
      const ensuredOrderName =
        order.orderName && order.orderName.trim().length > 0
          ? order.orderName
          : (tableName ?? `Pedido ${order.displayNumber}`);

      const updatedOrder: PersistedOrderRecord = {
        ...recomputeOrderRecord(order, dispatched.updatedItems),
        orderName: ensuredOrderName,
        batches: [...order.batches, dispatched.batch],
      };

      await persistUpdatedOrder(updatedOrder, dispatched.events);
      const printSummary = await dispatchAutoKitchenPrints(
        updatedOrder,
        dispatched.batch.id
      );

      const comboParentIds = new Set(
        dispatched.updatedItems
          .map((i) => i.parentItemId)
          .filter((id): id is string => Boolean(id))
      );
      const firedCount = dispatched.events.filter((e) => e.eventType === 'FIRED').length;
      const heldCount = dispatched.updatedItems.filter(
        (i) =>
          i.kitchenBatchId === dispatched.batch.id &&
          !comboParentIds.has(i.id) &&
          i.prepStatus === 'HOLD'
      ).length;

      return {
        batchNumber: dispatched.batch.batchNumber,
        batchId: dispatched.batch.id,
        firedCount,
        heldCount,
        printSummary,
      };
    },

    printKitchenOrderNow: async (orderId, params) => {
      const order = get().orders.find((o) => o.id === orderId);
      if (!order) {
        return {
          attempted: true,
          okCount: 0,
          printerNames: [],
          failed: [{ printerName: 'Impresora', error: 'Pedido no encontrado.' }],
        };
      }
      return dispatchAutoKitchenPrints(order, params?.batchId ?? null, {
        force: true,
        isReprint: params?.isReprint ?? false,
        roundPrintModeOverride: params?.roundPrintModeOverride,
      });
    },

    fireOrderCourse: async (orderId, courseNumber) => {
      const { catalog, kdsMode, posLayoutPrefs, orders } = get();
      if (!catalog) {
        throw new Error('Catálogo no disponible.');
      }
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        throw new Error('Comanda no encontrada.');
      }

      const nowIso = new Date().toISOString();
      const effectiveKdsMode: KdsMode = posLayoutPrefs.enableOrderStatusSemaphore
        ? 'TWO_STEP'
        : kdsMode;
      const result = fireCourse({
        storeId: catalog.storeId,
        orderId: order.id,
        items: order.items,
        courseNumber,
        kdsMode: effectiveKdsMode,
        actorUserId: catalog.defaultUserId,
        nowIso,
        idGenerator: createUuid,
      });

      const updatedOrder = recomputeOrderRecord(order, result.updatedItems);
      await persistUpdatedOrder(updatedOrder, result.events);
      return result.events.length;
    },

    markItemServed: async (orderId, itemId) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return;

      const nowIso = new Date().toISOString();
      const events: KitchenEvent[] = [];
      const updatedItems = order.items.map((item) => {
        if (item.id !== itemId && item.parentItemId !== itemId) return item;
        if (item.prepStatus !== 'READY') return item;
        const { updatedItem, event } = transitionPrepStatus({
          storeId: catalog.storeId,
          item,
          nextStatus: 'SERVED',
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });
        events.push(event);
        return updatedItem;
      });

      if (events.length === 0) return;
      const updatedOrder = recomputeOrderRecord(order, updatedItems);
      await persistUpdatedOrder(updatedOrder, events);
    },

    payOrder: async ({
      orderId,
      paymentMethodId,
      tenderedCents,
      tipCents = 0,
      surchargeCents = 0,
      chargeLines = [],
    }) => {
      const { catalog, kdsMode, posLayoutPrefs, orders } = get();
      if (!catalog) throw new Error('Catálogo no disponible.');
      let order = orders.find((o) => o.id === orderId);
      if (!order) throw new Error('Pedido no encontrado.');

      const nowIso = new Date().toISOString();
      const pendingEvents: KitchenEvent[] = [];
      let dispatchedBatchId: string | null = null;
      const methodMeta = catalog.paymentMethods.find((m) => m.id === paymentMethodId);

      // Auto-send any remaining DRAFT items to kitchen on checkout so nothing is lost
      if (order.items.some((i) => i.prepStatus === 'DRAFT')) {
        const effectiveKdsMode: KdsMode = posLayoutPrefs.enableOrderStatusSemaphore
          ? 'TWO_STEP'
          : kdsMode;
        const dispatched = dispatchKitchenBatch({
          storeId: catalog.storeId,
          orderId: order.id,
          items: order.items,
          existingBatches: order.batches,
          kdsMode: effectiveKdsMode,
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });
        order = {
          ...order,
          batches: [...order.batches, dispatched.batch],
          items: dispatched.updatedItems,
        };
        pendingEvents.push(...dispatched.events);
        dispatchedBatchId = dispatched.batch.id;
      }

      // Optional payment method customer surcharge line (non-kitchen, shown on receipt)
      const safeSurchargeCents = Math.max(0, Math.round(surchargeCents));
      if (safeSurchargeCents > 0) {
        const surchargeLabel =
          methodMeta?.surchargeBps && methodMeta.surchargeBps > 0
            ? `Cargo ${methodMeta.name} (+${formatBpsPercent(methodMeta.surchargeBps)})`
            : `Cargo ${methodMeta?.name ?? 'método de pago'}`;
        const surchargeItem: OrderItemDraft = {
          id: createUuid(),
          orderId: order.id,
          kitchenBatchId: null,
          parentItemId: null,
          comboSlotId: null,
          productId: SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID,
          variantId: SYSTEM_PAYMENT_SURCHARGE_PRODUCT_ID,
          stationId: null,
          productNameSnapshot: surchargeLabel,
          variantNameSnapshot: null,
          seatNumber: 0,
          courseNumber: 1,
          quantity: 1,
          unitPriceCents: safeSurchargeCents,
          allocatedPriceCents: safeSurchargeCents,
          unitCostCents: 0,
          discountCents: 0,
          taxCents: 0,
          totalCents: safeSurchargeCents,
          prepMinutes: 0,
          prepStatus: 'SERVED',
          fireAt: nowIso,
          startedAt: null,
          readyAt: nowIso,
          servedAt: nowIso,
          notes: null,
          hasAllergy: false,
          voidReason: null,
          voidedBy: null,
          voidedAt: null,
          modifiers: [],
        };
        order = {
          ...order,
          items: [...order.items, surchargeItem],
        };
      }

      // Payment-triggered tax/charge rule lines (non-kitchen, shown on receipt with user-defined name)
      const validChargeLines = chargeLines.filter(
        (l) => Math.round(l.amountCents) > 0
      );
      if (validChargeLines.length > 0) {
        const addedRuleItems: OrderItemDraft[] = validChargeLines.map((line) => {
          const amt = Math.round(line.amountCents);
          const label =
            line.rateBps > 0
              ? `${line.name} (${formatBpsPercent(line.rateBps)})`
              : line.name;
          return {
            id: createUuid(),
            orderId,
            kitchenBatchId: null,
            parentItemId: null,
            comboSlotId: null,
            productId: `${SYSTEM_CHARGE_RULE_PRODUCT_PREFIX}${line.ruleId}`,
            variantId: `${SYSTEM_CHARGE_RULE_PRODUCT_PREFIX}${line.ruleId}`,
            stationId: null,
            productNameSnapshot: label,
            variantNameSnapshot: null,
            seatNumber: 0,
            courseNumber: 1,
            quantity: 1,
            unitPriceCents: amt,
            allocatedPriceCents: amt,
            unitCostCents: 0,
            discountCents: 0,
            taxCents: 0,
            totalCents: amt,
            prepMinutes: 0,
            prepStatus: 'SERVED',
            fireAt: nowIso,
            startedAt: null,
            readyAt: nowIso,
            servedAt: nowIso,
            notes: null,
            hasAllergy: false,
            voidReason: null,
            voidedBy: null,
            voidedAt: null,
            modifiers: [],
          };
        });
        order = {
          ...order,
          items: [...order.items, ...addedRuleItems],
        };
      }

      const additionalTipCents = Math.max(0, Math.round(tipCents));
      const cumulativeTipCents = order.tipCents + additionalTipCents;
      const itemTaxesByItemId = buildOrderItemTaxesMap({
        items: order.items,
        rules: get().taxChargeRules,
        productCategoryById: buildProductCategoryMap(catalog),
        diningOptionId: order.diningOptionId,
      });

      const totalsBeforePay = calculateOrderTotals({
        items: order.items,
        itemTaxesByItemId,
        tipCents: cumulativeTipCents,
        paidCents: order.paidCents,
      });
      const cashResult = calculateCashChange(
        totalsBeforePay.balanceDueCents,
        tenderedCents
      );
      const newPaidCents = order.paidCents + cashResult.appliedAmountCents;
      const closed = newPaidCents >= totalsBeforePay.totalCents;

      const updatedOrder: PersistedOrderRecord = {
        ...recomputeOrderRecord(order, order.items, cumulativeTipCents, newPaidCents),
        status: closed ? 'PAID' : 'OPEN',
        closedAt: closed ? nowIso : null,
      };

      const repo = getPosRepository();
      if (pendingEvents.length > 0) {
        await repo.saveOrder(updatedOrder, pendingEvents);
      }
      const openShiftAtPay = get().shifts.find((s) => s.status === 'OPEN') ?? null;
      const paymentId = createUuid();
      await repo.recordPayment(
        {
          id: paymentId,
          orderId: order.id,
          shiftId: openShiftAtPay?.id ?? null,
          paymentMethodId,
          paymentMethodNameSnapshot: methodMeta?.name ?? 'Pago',
          methodTypeSnapshot: methodMeta?.methodType ?? 'OTHER',
          commissionBpsSnapshot: methodMeta?.commissionBps ?? 0,
          idempotencyKey: createUuid(),
          amountCents: cashResult.appliedAmountCents,
          tenderedCents: cashResult.tenderedCents,
          changeCents: cashResult.changeCents,
          tipCents: additionalTipCents,
          createdBy: catalog.defaultUserId,
          createdAt: nowIso,
        },
        updatedOrder
      );

      const paymentInfo: ThermalTicketPaymentInfo = {
        methodName: methodMeta?.name ?? 'Pago',
        tenderedCents: cashResult.tenderedCents,
        changeCents: cashResult.changeCents,
      };

      set((prev) => {
        const shouldReset = closed && prev.activeOrderId === updatedOrder.id;
        const openShift = prev.shifts.find((s) => s.status === 'OPEN');
        const nextShifts = openShift
          ? prev.shifts.map((s) => {
              if (s.id !== openShift.id) return s;
              const entry: ShiftPaymentEntry = {
                id: paymentId,
                shiftId: s.id,
                orderId: order.id,
                paymentMethodId,
                paymentMethodName: methodMeta?.name ?? 'Pago',
                methodType: methodMeta?.methodType ?? 'OTHER',
                amountCents: cashResult.appliedAmountCents,
                tenderedCents: cashResult.tenderedCents,
                changeCents: cashResult.changeCents,
                tipCents: additionalTipCents,
                commissionBpsSnapshot: methodMeta?.commissionBps ?? 0,
                createdAt: nowIso,
              };
              return { ...s, payments: [entry, ...s.payments] };
            })
          : prev.shifts;

        return {
          orders: prev.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)),
          shifts: nextShifts,
          paymentInfoByOrderId: {
            ...prev.paymentInfoByOrderId,
            [order.id]: paymentInfo,
          },
          activeOrderId: shouldReset ? null : prev.activeOrderId,
          draftTableId: shouldReset ? null : prev.draftTableId,
          draftCustomerId: shouldReset ? null : prev.draftCustomerId,
          draftOrderName: shouldReset ? '' : prev.draftOrderName,
          draftNotes: shouldReset ? '' : prev.draftNotes,
          activeSeatNumber: shouldReset ? 1 : prev.activeSeatNumber,
          activeCourseNumber: shouldReset ? 1 : prev.activeCourseNumber,
        };
      });
      lanSyncClient.publishOrder(updatedOrder);
      if (dispatchedBatchId) {
        dispatchAutoKitchenPrints(updatedOrder, dispatchedBatchId);
      }

      return {
        changeCents: cashResult.changeCents,
        closed,
        paidOrder: updatedOrder,
        paymentInfo,
      };
    },

    advanceKitchenItem: async (orderId, itemId, nextStatus) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return;

      const target = order.items.find((i) => i.id === itemId);
      if (!target) return;

      const nowIso = new Date().toISOString();
      const { updatedItem, event } = transitionPrepStatus({
        storeId: catalog.storeId,
        item: target,
        nextStatus,
        actorUserId: catalog.defaultUserId,
        nowIso,
        idGenerator: createUuid,
      });

      const updatedItems = order.items.map((i) => (i.id === itemId ? updatedItem : i));
      const updatedOrder = recomputeOrderRecord(order, updatedItems);
      await persistUpdatedOrder(updatedOrder, [event]);
    },

    completeKitchenTicket: async (orderId, stationId) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return;

      const comboParentIds = new Set(
        order.items.map((i) => i.parentItemId).filter((id): id is string => Boolean(id))
      );
      const nowIso = new Date().toISOString();
      const events: KitchenEvent[] = [];

      const updatedItems = order.items.map((item) => {
        if (comboParentIds.has(item.id)) return item;
        if (stationId && item.stationId !== stationId) return item;
        if (item.prepStatus !== 'QUEUED' && item.prepStatus !== 'COOKING') return item;

        const { updatedItem, event } = transitionPrepStatus({
          storeId: catalog.storeId,
          item,
          nextStatus: 'READY',
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });
        events.push(event);
        return updatedItem;
      });

      if (events.length === 0) return;
      const updatedOrder = recomputeOrderRecord(order, updatedItems);
      await persistUpdatedOrder(updatedOrder, events);
    },

    recallKitchenItem: async (orderId, itemId) => {
      await get().advanceKitchenItem(orderId, itemId, 'COOKING');
    },

    recallKitchenTicket: async (orderId, stationId) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return;

      const comboParentIds = new Set(
        order.items.map((i) => i.parentItemId).filter((id): id is string => Boolean(id))
      );
      const nowIso = new Date().toISOString();
      const events: KitchenEvent[] = [];

      const updatedItems = order.items.map((item) => {
        if (comboParentIds.has(item.id)) return item;
        if (stationId && item.stationId !== stationId) return item;
        if (item.prepStatus !== 'READY') return item;

        const { updatedItem, event } = transitionPrepStatus({
          storeId: catalog.storeId,
          item,
          nextStatus: 'COOKING',
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });
        events.push(event);
        return updatedItem;
      });

      if (events.length === 0) return;
      const updatedBatches = order.batches.map((b, idx) =>
        idx === order.batches.length - 1
          ? { ...b, recallCount: b.recallCount + 1 }
          : b
      );
      const updatedOrder: PersistedOrderRecord = {
        ...recomputeOrderRecord(order, updatedItems),
        batches: updatedBatches,
      };
      await persistUpdatedOrder(updatedOrder, events);
    },

    markOrderItemsServed: async (orderId) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return;

      const nowIso = new Date().toISOString();
      const events: KitchenEvent[] = [];
      const updatedItems = order.items.map((item) => {
        if (item.prepStatus !== 'READY') return item;
        const { updatedItem, event } = transitionPrepStatus({
          storeId: catalog.storeId,
          item,
          nextStatus: 'SERVED',
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });
        events.push(event);
        return updatedItem;
      });

      if (events.length === 0) return;
      const updatedOrder = recomputeOrderRecord(order, updatedItems);
      await persistUpdatedOrder(updatedOrder, events);
    },

    setOrderSemaphoreStage: async (orderId, targetStage) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return null;

      const nowIso = new Date().toISOString();
      const { updatedItems, events, changedCount } =
        transitionOrderItemsToSemaphoreStage({
          storeId: catalog.storeId,
          items: order.items,
          targetStage,
          actorUserId: catalog.defaultUserId,
          nowIso,
          idGenerator: createUuid,
        });

      if (changedCount === 0 || events.length === 0) return null;
      const updatedOrder = recomputeOrderRecord(order, updatedItems);
      await persistUpdatedOrder(updatedOrder, events);
      return deriveOrderSemaphoreStage(deriveOrderKitchenSummary(updatedOrder.items));
    },

    advanceOrderSemaphore: async (orderId) => {
      const { catalog, orders } = get();
      const order = orders.find((o) => o.id === orderId);
      if (!catalog || !order) return null;

      const currentStage = deriveOrderSemaphoreStage(
        deriveOrderKitchenSummary(order.items)
      );
      if (!currentStage) return null;
      const nextStage = getNextSemaphoreStage(currentStage);
      if (!nextStage) return null;

      return get().setOrderSemaphoreStage(orderId, nextStage);
    },

    toggleVariantAvailability: async (variantId, isAvailable) => {
      const catalog = get().catalog;
      if (!catalog) return;

      const repo = getPosRepository();
      await repo.setVariantAvailability(catalog.storeId, variantId, isAvailable, null);
      set((prev) => {
        if (!prev.catalog) return prev;
        return {
          catalog: {
            ...prev.catalog,
            overrides: prev.catalog.overrides.map((ov) =>
              ov.storeId === prev.catalog!.storeId &&
              ov.variantId === variantId &&
              ov.diningOptionId === null
                ? { ...ov, isAvailable }
                : ov
            ),
          },
        };
      });
      broadcastSharedCatalogUpdate('SETTINGS_ONLY');
    },

    addCategory: (name, color, imageUrl = null) => {
      const trimmed = name.trim();
      const catalog = get().catalog;
      if (!trimmed || !catalog) return;
      const newCat: SeedCategory = {
        id: `cat-${createUuid().slice(0, 8)}`,
        organizationId: catalog.organizationId,
        name: trimmed,
        color,
        sortOrder: catalog.categories.length + 1,
        imageUrl: imageUrl?.trim() || null,
      };
      set({
        catalog: {
          ...catalog,
          categories: [...catalog.categories, newCat],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    updateCategory: (categoryId, name, color, imageUrl) => {
      const trimmed = name.trim();
      const catalog = get().catalog;
      if (!trimmed || !catalog) return;
      set({
        catalog: {
          ...catalog,
          categories: catalog.categories.map((c) =>
            c.id === categoryId
              ? {
                  ...c,
                  name: trimmed,
                  color,
                  imageUrl: imageUrl !== undefined ? imageUrl?.trim() || null : c.imageUrl,
                }
              : c
          ),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    addProduct: ({
      name,
      priceCents,
      pricingType = 'FIXED',
      categoryId,
      stationId,
      skipKitchen = false,
      tileColor,
      tileForm = 'SQUARE',
      imageUrl,
      galleryUrls = [],
      attachedModifierGroupIds = [],
    }) => {
      const trimmed = name.trim();
      const catalog = get().catalog;
      if (!trimmed || !catalog) return;

      const productId = createUuid();
      const variantId = createUuid();
      const overrideId = createUuid();
      const safePrice = Math.max(0, Math.round(priceCents));
      const resolvedStationId = skipKitchen
        ? null
        : (stationId ?? catalog.stations[0]?.id ?? null);

      const newProductMeta: SeedProductMeta = {
        product: {
          id: productId,
          organizationId: catalog.organizationId,
          categoryId,
          name: trimmed,
          productType: 'SINGLE',
          prepMinutes: skipKitchen ? 0 : 5,
          sellStandalone: true,
        },
        tileForm,
        tileColor,
        imageUrl: imageUrl?.trim() || null,
        ...(galleryUrls.length > 0
          ? { galleryUrls: galleryUrls.map((u) => u.trim()).filter(Boolean).slice(0, 5) }
          : {}),
      };

      const newVariant: ProductVariant = {
        id: variantId,
        productId,
        sku: `SKU-${productId.slice(0, 6).toUpperCase()}`,
        option1Value: null,
        option2Value: null,
        pricingType,
        defaultPriceCents: safePrice,
        costCents: pricingType === 'VARIABLE' ? 0 : Math.round(safePrice * 0.35),
        isDefault: true,
      };

      const newOverride: VariantStoreOverride = {
        id: overrideId,
        variantId,
        storeId: catalog.storeId,
        diningOptionId: null,
        stationId: resolvedStationId,
        priceCents: null,
        isAvailable: true,
        remainingQty: null,
      };

      const newLinks = attachedModifierGroupIds.map((modifierGroupId, idx) => ({
        id: createUuid(),
        productId,
        modifierGroupId,
        sortOrder: idx + 1,
      }));

      // Also place on the first free slot of Page 1 for instant POS visibility
      const nextPages = get().posPages.map((page, idx) => {
        if (idx !== 0) return page;
        const totalSlots = page.columns * page.rows;
        for (let slot = 0; slot < totalSlots; slot += 1) {
          if (!page.slots[slot]) {
            return { ...page, slots: { ...page.slots, [slot]: productId } };
          }
        }
        return page;
      });

      set({
        catalog: {
          ...catalog,
          products: [...catalog.products, newProductMeta],
          variants: [...catalog.variants, newVariant],
          overrides: [...catalog.overrides, newOverride],
          productModifierGroups: [...catalog.productModifierGroups, ...newLinks],
        },
        posPages: nextPages,
      });
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    saveComboProduct: (input) => {
      const catalog = get().catalog;
      if (!catalog) {
        throw new Error('Catálogo no disponible.');
      }
      const isNew = !input.productId;
      const updated = buildValidatedComboCatalogEntries({
        input,
        catalog,
        idGenerator: createUuid,
      });

      let nextPages = get().posPages;
      if (isNew) {
        const combosPageIndex = nextPages.findIndex(
          (p) => p.id === 'page-combos' || p.name.toLowerCase().includes('combo')
        );
        const targetIdx = combosPageIndex >= 0 ? combosPageIndex : 0;
        nextPages = nextPages.map((page, idx) => {
          if (idx !== targetIdx) return page;
          const totalSlots = page.columns * page.rows;
          for (let slot = 0; slot < totalSlots; slot += 1) {
            if (!page.slots[slot]) {
              return {
                ...page,
                slots: { ...page.slots, [slot]: updated.savedProductId },
              };
            }
          }
          return page;
        });
      }

      set({
        catalog: {
          ...catalog,
          products: updated.products,
          variants: updated.variants,
          overrides: updated.overrides,
          comboSlots: updated.comboSlots,
          comboSlotOptions: updated.comboSlotOptions,
        },
        posPages: nextPages,
      });
      broadcastSharedCatalogUpdate('BUNDLE');
      return updated.savedProductId;
    },

    deleteComboProduct: (comboProductId) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const targetMeta = catalog.products.find(
        (m) => m.product.id === comboProductId && m.product.productType === 'COMBO'
      );
      if (!targetMeta) return;

      const removedVariantIds = new Set(
        catalog.variants
          .filter((v) => v.productId === comboProductId)
          .map((v) => v.id)
      );
      const removedSlotIds = new Set(
        catalog.comboSlots
          .filter((s) => s.comboProductId === comboProductId)
          .map((s) => s.id)
      );

      const nextPages = get().posPages.map((page) => {
        const nextSlots: Record<number, string> = {};
        for (const [k, pid] of Object.entries(page.slots)) {
          if (pid !== comboProductId) {
            nextSlots[Number(k)] = pid;
          }
        }
        return { ...page, slots: nextSlots };
      });

      set({
        catalog: {
          ...catalog,
          products: catalog.products.filter(
            (m) => m.product.id !== comboProductId
          ),
          variants: catalog.variants.filter(
            (v) => v.productId !== comboProductId
          ),
          overrides: catalog.overrides.filter(
            (o) => !removedVariantIds.has(o.variantId)
          ),
          comboSlots: catalog.comboSlots.filter(
            (s) => s.comboProductId !== comboProductId
          ),
          comboSlotOptions: catalog.comboSlotOptions.filter(
            (o) => !removedSlotIds.has(o.slotId)
          ),
        },
        posPages: nextPages,
      });
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    updateProductAppearance: (productId, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;

      const nextLinks =
        patch.attachedModifierGroupIds !== undefined
          ? [
              ...catalog.productModifierGroups.filter((l) => l.productId !== productId),
              ...patch.attachedModifierGroupIds.map((modifierGroupId, idx) => ({
                id: createUuid(),
                productId,
                modifierGroupId,
                sortOrder: idx + 1,
              })),
            ]
          : catalog.productModifierGroups;

      const defaultVariantId = catalog.variants.find(
        (v) => v.productId === productId && v.isDefault
      )?.id;

      const nextOverrides =
        patch.stationId !== undefined && defaultVariantId
          ? catalog.overrides.map((o) =>
              o.variantId === defaultVariantId &&
              o.storeId === catalog.storeId &&
              o.diningOptionId === null
                ? { ...o, stationId: patch.stationId! }
                : o
            )
          : catalog.overrides;

      set({
        catalog: {
          ...catalog,
          products: catalog.products.map((meta) => {
            if (meta.product.id !== productId) return meta;
            return {
              ...meta,
              tileColor: patch.tileColor ?? meta.tileColor,
              tileForm: patch.tileForm ?? meta.tileForm,
              imageUrl: patch.imageUrl !== undefined ? patch.imageUrl : meta.imageUrl,
              galleryUrls:
                patch.galleryUrls !== undefined
                  ? patch.galleryUrls.map((u) => u.trim()).filter(Boolean).slice(0, 5)
                  : meta.galleryUrls,
              product: {
                ...meta.product,
                name: patch.name?.trim() || meta.product.name,
                categoryId:
                  patch.categoryId !== undefined
                    ? patch.categoryId
                    : meta.product.categoryId,
                prepMinutes:
                  patch.stationId === null
                    ? 0
                    : patch.stationId !== undefined && meta.product.prepMinutes === 0
                      ? 5
                      : meta.product.prepMinutes,
              },
            };
          }),
          variants:
            patch.defaultPriceCents !== undefined || patch.pricingType !== undefined
              ? catalog.variants.map((v) =>
                  v.productId === productId && v.isDefault
                    ? {
                        ...v,
                        defaultPriceCents:
                          patch.defaultPriceCents !== undefined
                            ? Math.max(0, patch.defaultPriceCents)
                            : v.defaultPriceCents,
                        pricingType: patch.pricingType ?? v.pricingType,
                      }
                    : v
                )
              : catalog.variants,
          overrides: nextOverrides,
          productModifierGroups: nextLinks,
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    addVariant: (productId, { option1Value, priceCents }) => {
      const catalog = get().catalog;
      const trimmed = option1Value.trim();
      if (!catalog || !trimmed) return;

      const existingVariants = catalog.variants.filter((v) => v.productId === productId);
      const firstOverride = existingVariants[0]
        ? catalog.overrides.find(
            (o) => o.variantId === existingVariants[0].id && o.diningOptionId === null
          )
        : null;
      const variantId = createUuid();
      const safePrice = Math.max(0, Math.round(priceCents));

      const newVariant: ProductVariant = {
        id: variantId,
        productId,
        sku: `VAR-${variantId.slice(0, 6).toUpperCase()}`,
        option1Value: trimmed,
        option2Value: null,
        pricingType: 'FIXED',
        defaultPriceCents: safePrice,
        costCents: Math.round(safePrice * 0.35),
        isDefault: existingVariants.length === 0,
      };
      const newOverride: VariantStoreOverride = {
        id: createUuid(),
        variantId,
        storeId: catalog.storeId,
        diningOptionId: null,
        stationId: firstOverride?.stationId ?? catalog.stations[0]?.id ?? null,
        priceCents: null,
        isAvailable: true,
        remainingQty: null,
      };

      set({
        catalog: {
          ...catalog,
          variants: [...catalog.variants, newVariant],
          overrides: [...catalog.overrides, newOverride],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    updateVariant: (variantId, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;
      set({
        catalog: {
          ...catalog,
          variants: catalog.variants.map((v) =>
            v.id === variantId
              ? {
                  ...v,
                  option1Value:
                    patch.option1Value !== undefined
                      ? patch.option1Value?.trim() || null
                      : v.option1Value,
                  defaultPriceCents:
                    patch.priceCents !== undefined
                      ? Math.max(0, Math.round(patch.priceCents))
                      : v.defaultPriceCents,
                }
              : v
          ),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    deleteVariant: (variantId) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const target = catalog.variants.find((v) => v.id === variantId);
      if (!target) return;
      const siblings = catalog.variants.filter((v) => v.productId === target.productId);
      if (siblings.length <= 1) {
        throw new Error('Cada artículo debe conservar al menos una variante.');
      }
      const remaining = catalog.variants.filter((v) => v.id !== variantId);
      // Ensure a default variant remains
      const stillHasDefault = remaining.some(
        (v) => v.productId === target.productId && v.isDefault
      );
      const normalizedVariants = stillHasDefault
        ? remaining
        : remaining.map((v) =>
            v.productId === target.productId && v.id === siblings.find((s) => s.id !== variantId)?.id
              ? { ...v, isDefault: true }
              : v
          );

      set({
        catalog: {
          ...catalog,
          variants: normalizedVariants,
          overrides: catalog.overrides.filter((o) => o.variantId !== variantId),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    addModifierGroup: ({ name, isRequired, minSelect, maxSelect }) => {
      const catalog = get().catalog;
      const trimmed = name.trim();
      if (!catalog || !trimmed) {
        throw new Error('Escribe el nombre del grupo de modificadores.');
      }
      const groupId = createUuid();
      // maxSelect === 0 means unlimited multi-select; 1 = single choice; >= 2 = capped multi-select
      const safeMax = Math.max(0, Math.round(maxSelect));
      let safeMin =
        minSelect !== undefined
          ? Math.max(0, Math.round(minSelect))
          : isRequired
            ? 1
            : 0;
      if (safeMax > 0) {
        safeMin = Math.min(safeMin, safeMax);
      }
      const safeRequired = minSelect !== undefined ? safeMin > 0 : isRequired;
      const newGroup: ModifierGroup = {
        id: groupId,
        organizationId: catalog.organizationId,
        name: trimmed,
        minSelect: safeMin,
        maxSelect: safeMax,
        isRequired: safeRequired,
        sortOrder: catalog.modifierGroups.length + 1,
      };
      set({
        catalog: {
          ...catalog,
          modifierGroups: [...catalog.modifierGroups, newGroup],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
      return groupId;
    },

    updateModifierGroup: (groupId, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;
      set({
        catalog: {
          ...catalog,
          modifierGroups: catalog.modifierGroups.map((g) => {
            if (g.id !== groupId) return g;
            const nextMax =
              patch.maxSelect !== undefined
                ? Math.max(0, Math.round(patch.maxSelect))
                : g.maxSelect;
            let nextMin =
              patch.minSelect !== undefined
                ? Math.max(0, Math.round(patch.minSelect))
                : patch.isRequired !== undefined
                  ? patch.isRequired
                    ? Math.max(1, g.minSelect)
                    : 0
                  : g.minSelect;
            if (nextMax > 0) {
              nextMin = Math.min(nextMin, nextMax);
            }
            const nextRequired =
              patch.minSelect !== undefined
                ? nextMin > 0
                : patch.isRequired !== undefined
                  ? patch.isRequired
                  : nextMin > 0;
            return {
              ...g,
              name: patch.name?.trim() || g.name,
              isRequired: nextRequired,
              minSelect: nextMin,
              maxSelect: nextMax,
            };
          }),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    deleteModifierGroup: (groupId) => {
      const catalog = get().catalog;
      if (!catalog) return;
      set({
        catalog: {
          ...catalog,
          modifierGroups: catalog.modifierGroups.filter((g) => g.id !== groupId),
          modifiers: catalog.modifiers
            .filter((m) => m.groupId !== groupId)
            .map((m) =>
              m.triggersGroupId === groupId ? { ...m, triggersGroupId: null } : m
            ),
          productModifierGroups: catalog.productModifierGroups.filter(
            (l) => l.modifierGroupId !== groupId
          ),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    addModifier: (
      groupId,
      {
        name,
        priceDeltaCents,
        isDefault = false,
        isAllergy = false,
        iconName = null,
        imageUrl = null,
        triggersGroupId = null,
      }
    ) => {
      const catalog = get().catalog;
      const trimmed = name.trim();
      if (!catalog || !trimmed) return;
      const groupMods = catalog.modifiers.filter((m) => m.groupId === groupId);
      const safeTriggersGroupId =
        triggersGroupId &&
        !wouldCreateModifierCycle(catalog.modifiers, groupId, triggersGroupId)
          ? triggersGroupId
          : null;
      const newMod: Modifier = {
        id: createUuid(),
        groupId,
        name: trimmed,
        priceDeltaCents: Math.max(0, Math.round(priceDeltaCents)),
        costDeltaCents: 0,
        isAllergy,
        isDefault,
        isAvailable: true,
        triggersGroupId: safeTriggersGroupId,
        sortOrder: groupMods.length + 1,
        iconName,
        imageUrl,
      };
      set({
        catalog: {
          ...catalog,
          modifiers: [...catalog.modifiers, newMod],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    updateModifier: (modifierId, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;
      set({
        catalog: {
          ...catalog,
          modifiers: catalog.modifiers.map((m) =>
            m.id === modifierId
              ? {
                  ...m,
                  name: patch.name?.trim() || m.name,
                  priceDeltaCents:
                    patch.priceDeltaCents !== undefined
                      ? Math.max(0, Math.round(patch.priceDeltaCents))
                      : m.priceDeltaCents,
                  isDefault:
                    patch.isDefault !== undefined ? patch.isDefault : m.isDefault,
                  isAllergy:
                    patch.isAllergy !== undefined ? patch.isAllergy : m.isAllergy,
                  iconName:
                    patch.iconName !== undefined ? patch.iconName : m.iconName,
                  imageUrl:
                    patch.imageUrl !== undefined ? patch.imageUrl : m.imageUrl,
                  triggersGroupId:
                    patch.triggersGroupId !== undefined
                      ? patch.triggersGroupId &&
                        !wouldCreateModifierCycle(
                          catalog.modifiers.filter((other) => other.id !== m.id),
                          m.groupId,
                          patch.triggersGroupId
                        )
                        ? patch.triggersGroupId
                        : null
                      : m.triggersGroupId,
                }
              : m
          ),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    deleteModifier: (modifierId) => {
      const catalog = get().catalog;
      if (!catalog) return;
      set({
        catalog: {
          ...catalog,
          modifiers: catalog.modifiers.filter((m) => m.id !== modifierId),
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    setModifierGroupParentTriggers: (groupId, parentModifierIds) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const selectedSet = new Set(parentModifierIds);
      const updatedModifiers = catalog.modifiers.map((m) => {
        if (m.groupId === groupId) {
          return m;
        }
        if (selectedSet.has(m.id)) {
          if (wouldCreateModifierCycle(catalog.modifiers, m.groupId, groupId)) {
            return m;
          }
          return m.triggersGroupId === groupId
            ? m
            : { ...m, triggersGroupId: groupId };
        }
        if (m.triggersGroupId === groupId) {
          return { ...m, triggersGroupId: null };
        }
        return m;
      });
      set({
        catalog: {
          ...catalog,
          modifiers: updatedModifiers,
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    addTable: ({
      name,
      zone = '',
      roomId,
      capacity = 4,
      color = '#0F4C5C',
      shape = 'SQUARE',
      gridX,
      gridY,
      spanW,
      spanH,
    }) => {
      const trimmed = name.trim();
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!trimmed || !catalog) return null;
      const targetRoom =
        (roomId ? floorRooms.find((r) => r.id === roomId) : undefined) ??
        floorRooms.find(
          (r) =>
            zone.trim().length > 0 &&
            r.name.trim().toLowerCase() === zone.trim().toLowerCase()
        );
      const effectiveZone =
        zone.trim() || targetRoom?.name || floorRooms[0]?.name || 'Salón';
      const defaults = getDefaultTableSpan(shape);
      const draftTable: SeedDiningTable = {
        id: createUuid(),
        storeId: catalog.storeId,
        roomId: targetRoom?.id,
        name: trimmed,
        zone: effectiveZone,
        capacity: Math.max(1, Math.min(24, Math.round(capacity) || 4)),
        sortOrder: catalog.tables.length + 1,
        color,
        shape,
        gridX,
        gridY,
        spanW: spanW ?? defaults.spanW,
        spanH: spanH ?? defaults.spanH,
      };
      const reconciled = reconcileFloorRoomsAndTables(
        [...catalog.tables, draftTable],
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const nextRooms = reconciled.rooms.map((r) =>
        recalculateRoomBounds(
          r,
          reconciled.tables.filter((t) => t.roomId === r.id)
        )
      );
      set({
        floorRooms: nextRooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables,
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
      return reconciled.tables.find((t) => t.id === draftTable.id) ?? draftTable;
    },

    updateTable: (
      tableId,
      { name, zone, roomId, capacity, color, shape, gridX, gridY, spanW, spanH }
    ) => {
      const trimmed = name.trim();
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!trimmed || !catalog) return;
      const updated = catalog.tables.map((t) => {
        if (t.id !== tableId) return t;
        const nextShape = shape ?? t.shape;
        const defaults = getDefaultTableSpan(nextShape);
        const nextZone = zone !== undefined ? zone.trim() : t.zone;
        const zoneChanged =
          zone !== undefined &&
          nextZone.toLowerCase() !== t.zone.trim().toLowerCase();
        const explicitRoom = roomId
          ? floorRooms.find((r) => r.id === roomId)
          : zoneChanged
            ? floorRooms.find(
                (r) => r.name.trim().toLowerCase() === nextZone.toLowerCase()
              )
            : undefined;
        return {
          ...t,
          name: trimmed,
          zone: explicitRoom ? explicitRoom.name : nextZone || 'Salón',
          roomId: explicitRoom ? explicitRoom.id : zoneChanged ? undefined : t.roomId,
          capacity:
            capacity !== undefined
              ? Math.max(1, Math.min(24, Math.round(capacity) || t.capacity))
              : t.capacity,
          color: color ?? t.color,
          shape: nextShape,
          gridX: gridX ?? t.gridX,
          gridY: gridY ?? t.gridY,
          spanW: spanW ?? (shape && shape !== t.shape ? defaults.spanW : t.spanW),
          spanH: spanH ?? (shape && shape !== t.shape ? defaults.spanH : t.spanH),
        };
      });
      const reconciled = reconcileFloorRoomsAndTables(
        updated,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const nextRooms = reconciled.rooms.map((r) =>
        recalculateRoomBounds(
          r,
          reconciled.tables.filter((t) => t.roomId === r.id)
        )
      );
      set({
        floorRooms: nextRooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables,
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    moveTableOnFloor: (tableId, gridX, gridY) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const moved = moveTableOnFloorGrid(roomTables, tableId, gridX, gridY, {
        cols: room.cols,
        rows: room.rows,
      });
      const movedById = new Map(moved.tables.map((t) => [t.id, t]));
      const nextRoom = recalculateRoomBounds(
        { ...room, cols: moved.cols, rows: moved.rows },
        moved.tables
      );
      set({
        floorRooms: reconciled.rooms.map((r) =>
          r.id === room.id ? nextRoom : r
        ),
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => movedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    resizeTableOnFloor: (tableId, spanW, spanH) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const resized = resizeTableOnFloorGrid(roomTables, tableId, spanW, spanH, {
        cols: room.cols,
        rows: room.rows,
      });
      const resizedById = new Map(resized.tables.map((t) => [t.id, t]));
      const nextRoom = recalculateRoomBounds(
        { ...room, cols: resized.cols, rows: resized.rows },
        resized.tables
      );
      set({
        floorRooms: reconciled.rooms.map((r) =>
          r.id === room.id ? nextRoom : r
        ),
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => resizedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    rotateTableOnFloor: (tableId) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const rotated = rotateTableOnFloorGrid(roomTables, tableId, {
        cols: room.cols,
        rows: room.rows,
      });
      const rotatedById = new Map(rotated.tables.map((t) => [t.id, t]));
      const nextRoom = recalculateRoomBounds(
        { ...room, cols: rotated.cols, rows: rotated.rows },
        rotated.tables
      );
      set({
        floorRooms: reconciled.rooms.map((r) =>
          r.id === room.id ? nextRoom : r
        ),
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => rotatedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    moveTableOnCanvas: (tableId, canvasX, canvasY, options) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const updatedRoomTables = moveTableOnFreeCanvas(
        roomTables,
        tableId,
        canvasX,
        canvasY,
        room,
        options
      );
      const updatedById = new Map(updatedRoomTables.map((t) => [t.id, t]));
      set({
        floorRooms: reconciled.rooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => updatedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    resizeTableOnCanvas: (tableId, canvasW, canvasH, options) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const updatedRoomTables = resizeTableOnFreeCanvas(
        roomTables,
        tableId,
        canvasW,
        canvasH,
        room,
        options
      );
      const updatedById = new Map(updatedRoomTables.map((t) => [t.id, t]));
      set({
        floorRooms: reconciled.rooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => updatedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    rotateTableOnCanvas: (tableId) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const updatedRoomTables = rotateTableOnFreeCanvas(
        roomTables,
        tableId,
        room
      );
      const updatedById = new Map(updatedRoomTables.map((t) => [t.id, t]));
      set({
        floorRooms: reconciled.rooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => updatedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    setTableRotation: (tableId, rotationDeg) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return;
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const targetTable = reconciled.tables.find((t) => t.id === tableId);
      if (!targetTable) return;
      const room =
        reconciled.rooms.find((r) => r.id === targetTable.roomId) ??
        reconciled.rooms[0];
      if (!room) return;
      const roomTables = reconciled.tables.filter((t) => t.roomId === room.id);
      const updatedRoomTables = setTableRotationOnFreeCanvas(
        roomTables,
        tableId,
        rotationDeg,
        room
      );
      const updatedById = new Map(updatedRoomTables.map((t) => [t.id, t]));
      set({
        floorRooms: reconciled.rooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables.map((t) => updatedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    duplicateTableOnFloor: (tableId) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!catalog) return null;
      const source = catalog.tables.find((t) => t.id === tableId);
      if (!source) return null;

      const nextName = buildDuplicateTableName(
        source.name,
        catalog.tables.map((t) => t.name)
      );
      const hasFree = hasFreeCanvasCoords(source);
      const nextCanvasX = hasFree
        ? Math.min(1 - source.canvasW!, source.canvasX! + 0.04)
        : undefined;
      const nextCanvasY = hasFree
        ? Math.min(1 - source.canvasH!, source.canvasY! + 0.04)
        : undefined;
      const clonedTable: SeedDiningTable = {
        ...source,
        id: createUuid(),
        name: nextName,
        sortOrder: catalog.tables.length + 1,
        gridX: undefined,
        gridY: undefined,
        canvasX: nextCanvasX,
        canvasY: nextCanvasY,
      };
      const reconciled = reconcileFloorRoomsAndTables(
        [...catalog.tables, clonedTable],
        floorRooms,
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const nextRooms = reconciled.rooms.map((r) =>
        recalculateRoomBounds(
          r,
          reconciled.tables.filter((t) => t.roomId === r.id)
        )
      );
      const placed =
        reconciled.tables.find((t) => t.id === clonedTable.id) ?? clonedTable;
      set({
        floorRooms: nextRooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables,
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
      return placed;
    },

    setFloorMapDimensions: (cols, rows) => {
      const { catalog, floorRooms, posLayoutPrefs } = get();
      const clamped = clampFloorGridConfig(cols, rows);
      const nextPrefs: PosLayoutPrefs = {
        ...posLayoutPrefs,
        floorMapCols: clamped.cols,
        floorMapRows: clamped.rows,
      };
      if (!catalog) {
        set({ posLayoutPrefs: nextPrefs });
        persistUiPrefs();
        return;
      }
      const nextRooms = floorRooms.map((r) => ({
        ...r,
        cols: clamped.cols,
        rows: clamped.rows,
      }));
      const reconciled = reconcileFloorRoomsAndTables(
        catalog.tables,
        nextRooms,
        clamped.cols,
        clamped.rows
      );
      set({
        posLayoutPrefs: nextPrefs,
        floorRooms: reconciled.rooms,
        catalog: {
          ...catalog,
          tables: reconciled.tables,
        },
      });
      persistUiPrefs();
      broadcastSharedCatalogUpdate('FLOOR');
    },

    addFloorRoom: (name) => {
      const trimmed = name.trim();
      const { catalog, floorRooms, posLayoutPrefs } = get();
      if (!trimmed || !catalog) return null;
      const existing = floorRooms.find(
        (r) => r.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) return existing;
      const clamped = clampFloorGridConfig(
        posLayoutPrefs.floorMapCols,
        posLayoutPrefs.floorMapRows
      );
      const newRoom: FloorRoom = {
        id: createUuid(),
        name: trimmed,
        sortOrder: floorRooms.length + 1,
        cols: clamped.cols,
        rows: clamped.rows,
        elements: [],
      };
      set({
        floorRooms: [...floorRooms, newRoom],
      });
      broadcastSharedCatalogUpdate('FLOOR');
      return newRoom;
    },

    renameFloorRoom: (roomId, name) => {
      const trimmed = name.trim();
      const { catalog, floorRooms } = get();
      if (!trimmed || !catalog) return;
      set({
        floorRooms: floorRooms.map((r) =>
          r.id === roomId ? { ...r, name: trimmed } : r
        ),
        catalog: {
          ...catalog,
          tables: catalog.tables.map((t) =>
            t.roomId === roomId ? { ...t, zone: trimmed } : t
          ),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    updateFloorRoomAppearance: (roomId, patch) => {
      const { floorRooms } = get();
      if (!floorRooms.some((r) => r.id === roomId)) return;
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          return {
            ...r,
            backgroundColor:
              patch.backgroundColor !== undefined
                ? patch.backgroundColor
                : r.backgroundColor,
            backgroundImageUri:
              patch.backgroundImageUri !== undefined
                ? patch.backgroundImageUri
                : r.backgroundImageUri,
            backgroundOpacity:
              patch.backgroundOpacity !== undefined
                ? clampBackgroundOpacity(patch.backgroundOpacity)
                : r.backgroundOpacity,
            tableOverlayOpacity:
              patch.tableOverlayOpacity !== undefined
                ? clampTableOverlayOpacity(patch.tableOverlayOpacity)
                : r.tableOverlayOpacity,
            backgroundFit:
              patch.backgroundFit !== undefined
                ? normalizeBackgroundFit(patch.backgroundFit)
                : r.backgroundFit,
            canvasAspectRatio:
              patch.canvasAspectRatio !== undefined
                ? clampCanvasAspectRatio(patch.canvasAspectRatio)
                : r.canvasAspectRatio,
          };
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    expandFloorRoomCanvas: (roomId, direction) => {
      const { catalog, floorRooms } = get();
      if (!catalog) return false;
      const room = floorRooms.find((r) => r.id === roomId);
      if (!room) return false;
      const roomTables = catalog.tables.filter((t) => t.roomId === roomId);
      const result = expandRoomCanvas(room, roomTables, direction, 1.2);
      if (!result.expanded) return false;
      const updatedById = new Map(result.tables.map((t) => [t.id, t]));
      set({
        floorRooms: floorRooms.map((r) =>
          r.id === roomId ? result.room : r
        ),
        catalog: {
          ...catalog,
          tables: catalog.tables.map((t) => updatedById.get(t.id) ?? t),
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
      return true;
    },

    deleteFloorRoom: (roomId, options) => {
      const { catalog, floorRooms, orders, posLayoutPrefs } = get();
      if (!catalog) return;
      if (floorRooms.length <= 1) {
        throw new Error('Debe existir al menos una sala en el croquis.');
      }

      const roomTables = catalog.tables.filter((t) => t.roomId === roomId);
      const remainingRooms = floorRooms
        .filter((r) => r.id !== roomId)
        .map((r, i) => ({ ...r, sortOrder: i + 1 }));

      if (roomTables.length > 0) {
        const roomTableIds = new Set(roomTables.map((t) => t.id));
        const hasOpenOrder = orders.some(
          (o) => o.status === 'OPEN' && roomTableIds.has(o.tableId ?? '')
        );
        if (hasOpenOrder) {
          throw new Error(
            'No puedes eliminar una sala que tiene mesas con ticket abierto.'
          );
        }

        const effectiveMode =
          options?.mode ?? (options?.targetRoomId ? 'MOVE_TABLES' : undefined);

        if (effectiveMode === 'DELETE_TABLES') {
          set({
            floorRooms: remainingRooms,
            catalog: {
              ...catalog,
              tables: catalog.tables.filter((t) => t.roomId !== roomId),
            },
          });
          broadcastSharedCatalogUpdate('FLOOR');
          return;
        }

        if (effectiveMode === 'MOVE_TABLES') {
          const targetRoom =
            remainingRooms.find((r) => r.id === options?.targetRoomId) ??
            remainingRooms[0];
          if (!targetRoom) {
            throw new Error('Debe existir al menos una sala en el croquis.');
          }
          const reassignedTables = catalog.tables.map((t) =>
            t.roomId === roomId
              ? {
                  ...t,
                  roomId: targetRoom.id,
                  zone: targetRoom.name,
                  gridX: undefined,
                  gridY: undefined,
                  canvasX: undefined,
                  canvasY: undefined,
                }
              : t
          );
          const reconciled = reconcileFloorRoomsAndTables(
            reassignedTables,
            remainingRooms,
            posLayoutPrefs.floorMapCols,
            posLayoutPrefs.floorMapRows
          );
          set({
            floorRooms: reconciled.rooms,
            catalog: {
              ...catalog,
              tables: reconciled.tables,
            },
          });
          broadcastSharedCatalogUpdate('FLOOR');
          return;
        }

        throw new Error(
          'Esta sala tiene mesas asignadas. Elige moverlas o eliminarlas.'
        );
      }

      set({
        floorRooms: remainingRooms,
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    addFloorElement: (roomId, type, label) => {
      const { catalog, floorRooms } = get();
      const room = floorRooms.find((r) => r.id === roomId);
      if (!room) return null;
      const defaults = getDefaultElementSpan(type);
      const element: FloorElement = {
        id: createUuid(),
        roomId,
        type,
        label: label !== undefined ? label.trim() : defaults.defaultLabel,
        x: 0,
        y: 0,
        spanW: defaults.spanW,
        spanH: defaults.spanH,
      };
      const roomTables = catalog
        ? catalog.tables.filter((t) => t.roomId === roomId)
        : [];
      set({
        floorRooms: floorRooms.map((r) =>
          r.id === roomId
            ? recalculateRoomBounds(
                { ...r, elements: [...r.elements, element] },
                roomTables
              )
            : r
        ),
      });
      broadcastSharedCatalogUpdate('FLOOR');
      return element;
    },

    duplicateFloorElement: (roomId, elementId) => {
      const { catalog, floorRooms } = get();
      const room = floorRooms.find((r) => r.id === roomId);
      if (!room) return null;
      const source = room.elements.find((el) => el.id === elementId);
      if (!source) return null;
      const sw = Math.max(
        MIN_TABLE_SPAN,
        Math.min(MAX_TABLE_SPAN, Math.round(source.spanW))
      );
      const sh = Math.max(
        MIN_TABLE_SPAN,
        Math.min(MAX_TABLE_SPAN, Math.round(source.spanH))
      );
      const hasFree = hasFreeCanvasCoords(source);
      const cloned: FloorElement = {
        ...source,
        id: createUuid(),
        roomId,
        x: Math.max(0, Math.min(MAX_FLOOR_COLS - sw, source.x + 1)),
        y: Math.max(0, Math.min(MAX_FLOOR_ROWS - sh, source.y + 1)),
        spanW: sw,
        spanH: sh,
        ...(hasFree
          ? {
              canvasX: Math.min(1 - source.canvasW!, source.canvasX! + 0.04),
              canvasY: Math.min(1 - source.canvasH!, source.canvasY! + 0.04),
            }
          : {}),
      };
      const roomTables = catalog
        ? catalog.tables.filter((t) => t.roomId === roomId)
        : [];
      set({
        floorRooms: floorRooms.map((r) =>
          r.id === roomId
            ? recalculateRoomBounds(
                { ...r, elements: [...r.elements, cloned] },
                roomTables
              )
            : r
        ),
      });
      broadcastSharedCatalogUpdate('FLOOR');
      return cloned;
    },

    updateFloorElement: (roomId, elementId, patch) => {
      const { floorRooms } = get();
      set({
        floorRooms: floorRooms.map((r) =>
          r.id === roomId
            ? {
                ...r,
                elements: r.elements.map((el) =>
                  el.id === elementId
                    ? {
                        ...el,
                        label:
                          patch.label !== undefined ? patch.label.trim() : el.label,
                        type: patch.type ?? el.type,
                        color: patch.color ?? el.color,
                      }
                    : el
                ),
              }
            : r
        ),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    moveFloorElement: (roomId, elementId, x, y) => {
      const { catalog, floorRooms } = get();
      const roomTables = catalog
        ? catalog.tables.filter((t) => t.roomId === roomId)
        : [];
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          const nextElements = r.elements.map((el) => {
            if (el.id !== elementId) return el;
            const nx = Math.max(0, Math.min(MAX_FLOOR_COLS - el.spanW, Math.round(x)));
            const ny = Math.max(0, Math.min(MAX_FLOOR_ROWS - el.spanH, Math.round(y)));
            return { ...el, x: nx, y: ny };
          });
          return recalculateRoomBounds({ ...r, elements: nextElements }, roomTables);
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    resizeFloorElement: (roomId, elementId, spanW, spanH) => {
      const { catalog, floorRooms } = get();
      const roomTables = catalog
        ? catalog.tables.filter((t) => t.roomId === roomId)
        : [];
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          const nextElements = r.elements.map((el) => {
            if (el.id !== elementId) return el;
            const sw = Math.max(
              MIN_TABLE_SPAN,
              Math.min(MAX_TABLE_SPAN, Math.round(spanW))
            );
            const sh = Math.max(
              MIN_TABLE_SPAN,
              Math.min(MAX_TABLE_SPAN, Math.round(spanH))
            );
            const nx = Math.max(0, Math.min(MAX_FLOOR_COLS - sw, el.x));
            const ny = Math.max(0, Math.min(MAX_FLOOR_ROWS - sh, el.y));
            return { ...el, x: nx, y: ny, spanW: sw, spanH: sh };
          });
          return recalculateRoomBounds({ ...r, elements: nextElements }, roomTables);
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    deleteFloorElement: (roomId, elementId) => {
      const { catalog, floorRooms } = get();
      const roomTables = catalog
        ? catalog.tables.filter((t) => t.roomId === roomId)
        : [];
      set({
        floorRooms: floorRooms.map((r) =>
          r.id === roomId
            ? recalculateRoomBounds(
                { ...r, elements: r.elements.filter((el) => el.id !== elementId) },
                roomTables
              )
            : r
        ),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    rotateFloorElement: (roomId, elementId) => {
      const { catalog, floorRooms } = get();
      const roomTables = catalog
        ? catalog.tables.filter((t) => t.roomId === roomId)
        : [];
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          const nextElements = r.elements.map((el) => {
            if (el.id !== elementId) return el;
            if (el.spanW !== el.spanH) {
              const sw = Math.max(
                MIN_TABLE_SPAN,
                Math.min(MAX_TABLE_SPAN, el.spanH)
              );
              const sh = Math.max(
                MIN_TABLE_SPAN,
                Math.min(MAX_TABLE_SPAN, el.spanW)
              );
              const nx = Math.max(0, Math.min(MAX_FLOOR_COLS - sw, el.x));
              const ny = Math.max(0, Math.min(MAX_FLOOR_ROWS - sh, el.y));
              return { ...el, x: nx, y: ny, spanW: sw, spanH: sh };
            }
            return { ...el, rotationDeg: el.rotationDeg === 45 ? 0 : 45 };
          });
          return recalculateRoomBounds({ ...r, elements: nextElements }, roomTables);
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    moveFloorElementOnCanvas: (roomId, elementId, canvasX, canvasY, options) => {
      const { floorRooms } = get();
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          return {
            ...r,
            elements: moveElementOnFreeCanvas(
              r.elements,
              elementId,
              canvasX,
              canvasY,
              r,
              options
            ),
          };
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    resizeFloorElementOnCanvas: (roomId, elementId, canvasW, canvasH, options) => {
      const { floorRooms } = get();
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          return {
            ...r,
            elements: resizeElementOnFreeCanvas(
              r.elements,
              elementId,
              canvasW,
              canvasH,
              r,
              options
            ),
          };
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    rotateFloorElementOnCanvas: (roomId, elementId) => {
      const { floorRooms } = get();
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          return {
            ...r,
            elements: rotateElementOnFreeCanvas(r.elements, elementId, r),
          };
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    setFloorElementRotation: (roomId, elementId, rotationDeg) => {
      const { floorRooms } = get();
      set({
        floorRooms: floorRooms.map((r) => {
          if (r.id !== roomId) return r;
          return {
            ...r,
            elements: setElementRotationOnFreeCanvas(
              r.elements,
              elementId,
              rotationDeg,
              r
            ),
          };
        }),
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    moveTableOrder: (tableId, direction) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const list = [...catalog.tables];
      const idx = list.findIndex((t) => t.id === tableId);
      if (idx === -1) return;
      const targetIdx = direction === 'UP' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= list.length) return;
      const [moved] = list.splice(idx, 1);
      list.splice(targetIdx, 0, moved);
      const reindexed = list.map((t, i) => ({ ...t, sortOrder: i + 1 }));
      set({
        catalog: {
          ...catalog,
          tables: reindexed,
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    deleteTable: (tableId) => {
      const { catalog, floorRooms, orders } = get();
      if (!catalog) return;
      const isOccupied = orders.some(
        (o) => o.status === 'OPEN' && o.tableId === tableId
      );
      if (isOccupied) {
        throw new Error('No puedes eliminar una mesa que tiene un ticket abierto.');
      }
      const deletedRoomId = catalog.tables.find((t) => t.id === tableId)?.roomId;
      const remainingTables = catalog.tables.filter((t) => t.id !== tableId);
      set({
        floorRooms: deletedRoomId
          ? floorRooms.map((r) =>
              r.id === deletedRoomId
                ? recalculateRoomBounds(
                    r,
                    remainingTables.filter((t) => t.roomId === r.id)
                  )
                : r
            )
          : floorRooms,
        catalog: {
          ...catalog,
          tables: remainingTables,
        },
      });
      broadcastSharedCatalogUpdate('FLOOR');
    },

    addDiningOption: ({
      name,
      code,
      priceMarkupBps = 0,
      commissionBps = 0,
      fixedFeeCents = 0,
    }) => {
      const trimmed = name.trim();
      const catalog = get().catalog;
      if (!trimmed || !catalog) return;
      const newOpt: SeedDiningOption = {
        id: createUuid(),
        storeId: catalog.storeId,
        name: trimmed,
        code,
        isDefault: false,
        sortOrder: catalog.diningOptions.length + 1,
        isActive: true,
        priceMarkupBps: Math.max(0, Math.min(10_000, Math.round(priceMarkupBps))),
        commissionBps: Math.max(0, Math.min(10_000, Math.round(commissionBps))),
        fixedFeeCents: Math.max(0, Math.round(fixedFeeCents)),
      };
      set({
        catalog: {
          ...catalog,
          diningOptions: [...catalog.diningOptions, newOpt],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    updateDiningOption: (diningOptionId, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const activeCount = catalog.diningOptions.filter(
        (d) => d.isActive !== false
      ).length;
      const target = catalog.diningOptions.find((d) => d.id === diningOptionId);
      if (!target) return;
      if (patch.isActive === false && target.isActive !== false && activeCount <= 1) {
        throw new Error('Debe quedar al menos un tipo de pedido activo.');
      }

      const nextOptions = catalog.diningOptions.map((d) => {
        if (d.id !== diningOptionId) {
          return patch.isDefault ? { ...d, isDefault: false } : d;
        }
        return {
          ...d,
          name: patch.name !== undefined ? patch.name.trim() || d.name : d.name,
          code: patch.code ?? d.code,
          isActive: patch.isActive !== undefined ? patch.isActive : d.isActive,
          isDefault: patch.isDefault !== undefined ? patch.isDefault : d.isDefault,
          priceMarkupBps:
            patch.priceMarkupBps !== undefined
              ? Math.max(0, Math.min(10_000, Math.round(patch.priceMarkupBps)))
              : d.priceMarkupBps,
          commissionBps:
            patch.commissionBps !== undefined
              ? Math.max(0, Math.min(10_000, Math.round(patch.commissionBps)))
              : d.commissionBps,
          fixedFeeCents:
            patch.fixedFeeCents !== undefined
              ? Math.max(0, Math.round(patch.fixedFeeCents))
              : d.fixedFeeCents,
        };
      });

      const activeDraft = get().draftDiningOptionId;
      const nextDefault =
        nextOptions.find((d) => d.isActive !== false && d.isDefault)?.id ??
        nextOptions.find((d) => d.isActive !== false)?.id ??
        nextOptions[0]?.id ??
        null;
      const currentDraftStillActive = nextOptions.some(
        (d) => d.id === activeDraft && d.isActive !== false
      );

      set({
        catalog: { ...catalog, diningOptions: nextOptions },
        draftDiningOptionId: currentDraftStillActive ? activeDraft : nextDefault,
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    deleteDiningOption: (diningOptionId) => {
      const { catalog, orders, taxChargeRules } = get();
      if (!catalog) return;
      const remaining = catalog.diningOptions.filter((d) => d.id !== diningOptionId);
      if (remaining.filter((d) => d.isActive !== false).length === 0) {
        throw new Error('Debe quedar al menos un tipo de pedido activo.');
      }
      const usedInOrders = orders.some((o) => o.diningOptionId === diningOptionId);
      if (usedInOrders) {
        throw new Error(
          'Este tipo de pedido ya tiene órdenes registradas. Desactívalo en lugar de eliminarlo para conservar el historial.'
        );
      }
      const nextDefault =
        remaining.find((d) => d.isActive !== false && d.isDefault)?.id ??
        remaining.find((d) => d.isActive !== false)?.id ??
        remaining[0]?.id ??
        null;
      const activeDraft = get().draftDiningOptionId;
      set({
        catalog: { ...catalog, diningOptions: remaining },
        draftDiningOptionId: activeDraft === diningOptionId ? nextDefault : activeDraft,
        taxChargeRules: taxChargeRules.map((rule) => ({
          ...rule,
          diningOptionIds: rule.diningOptionIds.filter((id) => id !== diningOptionId),
        })),
      });
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    addPaymentMethod: ({
      name,
      methodType,
      opensCashDrawer = methodType === 'CASH',
      commissionBps = 0,
      surchargeBps = 0,
      passFeeToCustomer = false,
    }) => {
      const trimmed = name.trim();
      const catalog = get().catalog;
      if (!trimmed || !catalog) return;
      const newMethod: SeedPaymentMethod = {
        id: createUuid(),
        storeId: catalog.storeId,
        name: trimmed,
        methodType,
        opensCashDrawer,
        sortOrder: catalog.paymentMethods.length + 1,
        isActive: true,
        commissionBps: Math.max(0, Math.min(10_000, Math.round(commissionBps))),
        surchargeBps: Math.max(0, Math.min(10_000, Math.round(surchargeBps))),
        passFeeToCustomer,
      };
      set({
        catalog: {
          ...catalog,
          paymentMethods: [...catalog.paymentMethods, newMethod],
        },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    updatePaymentMethod: (paymentMethodId, patch) => {
      const catalog = get().catalog;
      if (!catalog) return;
      const activeCount = catalog.paymentMethods.filter(
        (m) => m.isActive !== false
      ).length;
      const target = catalog.paymentMethods.find((m) => m.id === paymentMethodId);
      if (!target) return;
      if (patch.isActive === false && target.isActive !== false && activeCount <= 1) {
        throw new Error('Debe quedar al menos un método de pago activo.');
      }

      const nextMethods = catalog.paymentMethods.map((m) => {
        if (m.id !== paymentMethodId) return m;
        return {
          ...m,
          name: patch.name !== undefined ? patch.name.trim() || m.name : m.name,
          methodType: patch.methodType ?? m.methodType,
          isActive: patch.isActive !== undefined ? patch.isActive : m.isActive,
          opensCashDrawer:
            patch.opensCashDrawer !== undefined
              ? patch.opensCashDrawer
              : m.opensCashDrawer,
          commissionBps:
            patch.commissionBps !== undefined
              ? Math.max(0, Math.min(10_000, Math.round(patch.commissionBps)))
              : m.commissionBps,
          surchargeBps:
            patch.surchargeBps !== undefined
              ? Math.max(0, Math.min(10_000, Math.round(patch.surchargeBps)))
              : m.surchargeBps,
          passFeeToCustomer:
            patch.passFeeToCustomer !== undefined
              ? patch.passFeeToCustomer
              : m.passFeeToCustomer,
        };
      });

      set({
        catalog: { ...catalog, paymentMethods: nextMethods },
      });
      broadcastSharedCatalogUpdate('CATALOG');
    },

    deletePaymentMethod: (paymentMethodId) => {
      const { catalog, shifts, paymentInfoByOrderId, taxChargeRules } = get();
      if (!catalog) return;
      const target = catalog.paymentMethods.find((m) => m.id === paymentMethodId);
      const remaining = catalog.paymentMethods.filter((m) => m.id !== paymentMethodId);
      if (remaining.filter((m) => m.isActive !== false).length === 0) {
        throw new Error('Debe quedar al menos un método de pago activo.');
      }
      const usedInShifts = shifts.some((s) =>
        s.payments.some((p) => p.paymentMethodId === paymentMethodId)
      );
      const targetNameLower = target?.name.trim().toLowerCase();
      const usedInReceipts = targetNameLower
        ? Object.values(paymentInfoByOrderId).some(
            (info) => info.methodName?.trim().toLowerCase() === targetNameLower
          )
        : false;
      if (usedInShifts || usedInReceipts) {
        throw new Error(
          'Este método ya tiene cobros registrados. Desactívalo en lugar de eliminarlo para conservar tus reportes.'
        );
      }
      set({
        catalog: { ...catalog, paymentMethods: remaining },
        taxChargeRules: taxChargeRules.map((rule) => ({
          ...rule,
          paymentMethodIds: rule.paymentMethodIds.filter((id) => id !== paymentMethodId),
        })),
      });
      broadcastSharedCatalogUpdate('BUNDLE');
    },

    addTaxChargeRule: (input) => {
      const created: TaxChargeRule = {
        ...input,
        id: createUuid(),
        name: input.name.trim() || 'Cargo',
        rateBps: Math.max(0, Math.min(10_000, Math.round(input.rateBps))),
        categoryIds: [...new Set(input.categoryIds)],
        productIds: [...new Set(input.productIds)],
        excludedCategoryIds: [...new Set(input.excludedCategoryIds ?? [])],
        excludedProductIds: [...new Set(input.excludedProductIds)],
        paymentMethodIds: [...new Set(input.paymentMethodIds)],
        diningOptionIds: [...new Set(input.diningOptionIds)],
      };
      set((prev) => ({
        taxChargeRules: [...prev.taxChargeRules, created],
      }));
      const openOrders = get().orders.filter((o) => o.status === 'OPEN');
      if (openOrders.length > 0) {
        const updatedMap = new Map(
          openOrders.map((o) => [o.id, recomputeOrderRecord(o, o.items)])
        );
        set((prev) => ({
          orders: prev.orders.map((o) => updatedMap.get(o.id) ?? o),
        }));
        const repo = getPosRepository();
        for (const ord of updatedMap.values()) {
          void repo.saveOrder(ord).catch(() => {});
        }
      }
      broadcastSharedCatalogUpdate('TAX_RULES');
      return created;
    },

    updateTaxChargeRule: (ruleId, patch) => {
      set((prev) => ({
        taxChargeRules: prev.taxChargeRules.map((rule) => {
          if (rule.id !== ruleId) return rule;
          return {
            ...rule,
            ...patch,
            name:
              patch.name !== undefined ? patch.name.trim() || rule.name : rule.name,
            rateBps:
              patch.rateBps !== undefined
                ? Math.max(0, Math.min(10_000, Math.round(patch.rateBps)))
                : rule.rateBps,
            categoryIds: patch.categoryIds
              ? [...new Set(patch.categoryIds)]
              : rule.categoryIds,
            productIds: patch.productIds
              ? [...new Set(patch.productIds)]
              : rule.productIds,
            excludedCategoryIds: patch.excludedCategoryIds
              ? [...new Set(patch.excludedCategoryIds)]
              : (rule.excludedCategoryIds ?? []),
            excludedProductIds: patch.excludedProductIds
              ? [...new Set(patch.excludedProductIds)]
              : rule.excludedProductIds,
            paymentMethodIds: patch.paymentMethodIds
              ? [...new Set(patch.paymentMethodIds)]
              : rule.paymentMethodIds,
            diningOptionIds: patch.diningOptionIds
              ? [...new Set(patch.diningOptionIds)]
              : rule.diningOptionIds,
          };
        }),
      }));
      const openOrders = get().orders.filter((o) => o.status === 'OPEN');
      if (openOrders.length > 0) {
        const updatedMap = new Map(
          openOrders.map((o) => [o.id, recomputeOrderRecord(o, o.items)])
        );
        set((prev) => ({
          orders: prev.orders.map((o) => updatedMap.get(o.id) ?? o),
        }));
        const repo = getPosRepository();
        for (const ord of updatedMap.values()) {
          void repo.saveOrder(ord).catch(() => {});
        }
      }
      broadcastSharedCatalogUpdate('TAX_RULES');
    },

    deleteTaxChargeRule: (ruleId) => {
      set((prev) => ({
        taxChargeRules: prev.taxChargeRules.filter((r) => r.id !== ruleId),
      }));
      const openOrders = get().orders.filter((o) => o.status === 'OPEN');
      if (openOrders.length > 0) {
        const updatedMap = new Map(
          openOrders.map((o) => [o.id, recomputeOrderRecord(o, o.items)])
        );
        set((prev) => ({
          orders: prev.orders.map((o) => updatedMap.get(o.id) ?? o),
        }));
        const repo = getPosRepository();
        for (const ord of updatedMap.values()) {
          void repo.saveOrder(ord).catch(() => {});
        }
      }
      broadcastSharedCatalogUpdate('TAX_RULES');
    },
  };
});
