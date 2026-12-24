import type { DeviceMode, PosViewMode, PrinterConfig } from '@/data/device-config/schemas';
import {
  buildDefaultStaffMembers,
  DEFAULT_PIN_SECURITY_SETTINGS,
  type PinSecuritySettings,
  type StaffMember,
} from '@/domain/auth/pinAuth';
import type { TaxChargeRule } from '@/domain/pricing/taxCharges';
import type { ThermalTicketPaymentInfo } from '@/domain/printing/escpos';
import type { ShiftRecord } from '@/domain/shifts/shift';
import {
  clampFloorGridConfig,
  MIN_FLOOR_COLS,
  reconcileFloorRoomsAndTables,
  type FloorRoom,
} from '@/domain/tables/floorMap';
import type {
  ComboSlot,
  ComboSlotOption,
  KdsMode,
  Modifier,
  ModifierGroup,
  ProductVariant,
  VariantStoreOverride,
} from '@/domain/types';
import type { BrandThemeId, ColorSchemeMode } from '@/ui/theme';
import type {
  PersistedSharedStateBundle,
  PosLayoutPrefs,
  RefundRecord,
  StoreProfile,
} from '../repository';
import {
  buildTaqueriaSeedData,
  LEGACY_SEED_PRODUCT_IDS,
  type PosPageConfig,
  type SeedCategory,
  type SeedCustomer,
  type SeedDiningOption,
  type SeedDiningTable,
  type SeedPaymentMethod,
  type SeedProductMeta,
  type SeedStation,
  type TaqueriaCatalogSnapshot,
} from '../seed/taqueriaSeed';

export const UI_PREFS_STORAGE_KEY = 'cocina_pos_ui_prefs_v1';
export const SQLITE_MIGRATION_V1_SENTINEL_KEY = 'cocina_pos_sqlite_migration_v1';

/**
 * Slim local-only device UI preferences stored under `cocina_pos_ui_prefs_v1`.
 * All business domain state lives in normalized SQLite tables (or WebFallback state).
 */
export interface LocalDeviceUiPrefs {
  brandThemeId?: BrandThemeId;
  colorSchemeMode?: ColorSchemeMode;
  showProductImages?: boolean;
  posViewMode?: PosViewMode;
  lockedDeviceMode?: DeviceMode | null;
  onboardingCompleted?: boolean;
  posTourCompleted?: boolean;
  posLayoutPrefs?: Partial<PosLayoutPrefs>;
}

/**
 * Legacy monolithic `cocina_pos_ui_prefs_v1` payload shape from pre-migration installs.
 */
export interface LegacyStoredUiPrefs extends LocalDeviceUiPrefs {
  catalogUpdatedAt?: string | null;
  kdsMode?: KdsMode;
  storeProfile?: Partial<StoreProfile>;
  posPages?: (PosPageConfig & { productIds?: string[] })[];
  customers?: SeedCustomer[];
  staffMembers?: StaffMember[];
  pinSecurity?: Partial<PinSecuritySettings>;
  printers?: PrinterConfig[];
  autoPrintKitchenOnSend?: boolean;
  kdsStationAssignments?: Record<string, string[]>;
  taxChargeRules?: TaxChargeRule[];
  floorRooms?: FloorRoom[];
  shifts?: ShiftRecord[];
  refunds?: RefundRecord[];
  paymentInfoByOrderId?: Record<string, ThermalTicketPaymentInfo>;
  seedVersion?: number;
  stations?: SeedStation[];
  categories?: SeedCategory[];
  diningOptions?: SeedDiningOption[];
  paymentMethods?: SeedPaymentMethod[];
  tables?: SeedDiningTable[];
  products?: SeedProductMeta[];
  variants?: ProductVariant[];
  overrides?: VariantStoreOverride[];
  modifierGroups?: ModifierGroup[];
  modifiers?: Modifier[];
  productModifierGroups?: {
    id: string;
    productId: string;
    modifierGroupId: string;
    sortOrder: number;
  }[];
  comboSlots?: ComboSlot[];
  comboSlotOptions?: ComboSlotOption[];
}

export interface LegacyMigrationPlan {
  bundle: PersistedSharedStateBundle;
  shifts: ShiftRecord[];
  refunds: RefundRecord[];
  paymentInfoByOrderId: Record<string, ThermalTicketPaymentInfo>;
  slimLocalPrefs: LocalDeviceUiPrefs;
  isUntouchedLegacySeed: boolean;
  needsFineScaleMigration: boolean;
}

export function buildDefaultStoreProfile(
  organizationName: string = 'Taquería El Buen Sabor',
  storeName: string = 'Sucursal Centro'
): StoreProfile {
  return {
    organizationName,
    storeName,
    logoUrl: null,
    phone: '',
    address: '',
    receiptHeader: '',
    receiptFooter: '¡Gracias por su preferencia!',
    receiptShowLogo: true,
    receiptShowStoreName: true,
    receiptShowAddress: true,
    receiptShowPhone: true,
    receiptShowOrderNotes: false,
    thermalLogoSourceUrl: null,
    thermalLogoMode: 'THRESHOLD',
    thermalLogoThreshold: 145,
    thermalLogoInvert: false,
    thermalLogoSize: 'MD',
    thermalLogoPreviewUri: null,
    thermalLogoRaster: null,
  };
}

export function mergeStoreProfile(
  partial: Partial<StoreProfile> | null | undefined,
  fallbackOrgName: string,
  fallbackStoreName: string
): StoreProfile {
  const defaults = buildDefaultStoreProfile(fallbackOrgName, fallbackStoreName);
  if (!partial) return defaults;
  return {
    organizationName: partial.organizationName?.trim() || defaults.organizationName,
    storeName: partial.storeName?.trim() || defaults.storeName,
    logoUrl: partial.logoUrl ?? defaults.logoUrl,
    phone: partial.phone ?? defaults.phone,
    address: partial.address ?? defaults.address,
    receiptHeader: partial.receiptHeader ?? defaults.receiptHeader,
    receiptFooter: partial.receiptFooter ?? defaults.receiptFooter,
    receiptShowLogo: partial.receiptShowLogo ?? defaults.receiptShowLogo,
    receiptShowStoreName: partial.receiptShowStoreName ?? defaults.receiptShowStoreName,
    receiptShowAddress: partial.receiptShowAddress ?? defaults.receiptShowAddress,
    receiptShowPhone: partial.receiptShowPhone ?? defaults.receiptShowPhone,
    receiptShowOrderNotes: partial.receiptShowOrderNotes ?? defaults.receiptShowOrderNotes,
    thermalLogoSourceUrl: partial.thermalLogoSourceUrl ?? defaults.thermalLogoSourceUrl,
    thermalLogoMode: partial.thermalLogoMode ?? defaults.thermalLogoMode,
    thermalLogoThreshold: partial.thermalLogoThreshold ?? defaults.thermalLogoThreshold,
    thermalLogoInvert: partial.thermalLogoInvert ?? defaults.thermalLogoInvert,
    thermalLogoSize: partial.thermalLogoSize ?? defaults.thermalLogoSize,
    thermalLogoPreviewUri: partial.thermalLogoPreviewUri ?? defaults.thermalLogoPreviewUri,
    thermalLogoRaster: partial.thermalLogoRaster ?? defaults.thermalLogoRaster,
  };
}

export function normalizeLegacyPosPages(
  rawPages: readonly (PosPageConfig & { productIds?: string[] })[] | null | undefined
): PosPageConfig[] | null {
  if (!Array.isArray(rawPages)) return null;
  const normalized = rawPages
    .map((page) => {
      if (!page || typeof page !== 'object') return null;
      if (page.slots && typeof page.slots === 'object' && !Array.isArray(page.slots)) {
        const cleanSlots: Record<number, string> = {};
        for (const [k, v] of Object.entries(page.slots)) {
          const idx = Number(k);
          if (Number.isInteger(idx) && idx >= 0 && typeof v === 'string' && v.length > 0) {
            cleanSlots[idx] = v;
          }
        }
        return {
          id: page.id,
          name: page.name,
          columns: page.columns || 4,
          rows: page.rows || 4,
          slots: cleanSlots,
        };
      }
      if (Array.isArray(page.productIds)) {
        const slots: Record<number, string> = {};
        page.productIds.forEach((pid: unknown, idx: number) => {
          if (typeof pid === 'string' && pid.length > 0) {
            slots[idx] = pid;
          }
        });
        return {
          id: page.id,
          name: page.name,
          columns: page.columns || 4,
          rows: page.rows || 4,
          slots,
        };
      }
      return null;
    })
    .filter((p): p is PosPageConfig => p !== null);

  return normalized.length > 0 ? normalized : null;
}

export function extractSlimLocalUiPrefs(
  legacy: LegacyStoredUiPrefs,
  migratedFloorGrid?: { cols: number; rows: number }
): LocalDeviceUiPrefs {
  const slim: LocalDeviceUiPrefs = {};
  if (legacy.brandThemeId !== undefined) slim.brandThemeId = legacy.brandThemeId;
  if (legacy.colorSchemeMode !== undefined) slim.colorSchemeMode = legacy.colorSchemeMode;
  if (legacy.showProductImages !== undefined) slim.showProductImages = legacy.showProductImages;
  if (legacy.posViewMode !== undefined) slim.posViewMode = legacy.posViewMode;
  if (legacy.lockedDeviceMode !== undefined) slim.lockedDeviceMode = legacy.lockedDeviceMode;
  if (legacy.onboardingCompleted !== undefined) {
    slim.onboardingCompleted = legacy.onboardingCompleted;
  }
  if (legacy.posTourCompleted !== undefined) {
    slim.posTourCompleted = legacy.posTourCompleted;
  }
  if (legacy.posLayoutPrefs && typeof legacy.posLayoutPrefs === 'object') {
    slim.posLayoutPrefs = migratedFloorGrid
      ? {
          ...legacy.posLayoutPrefs,
          floorMapCols: migratedFloorGrid.cols,
          floorMapRows: migratedFloorGrid.rows,
        }
      : { ...legacy.posLayoutPrefs };
  }
  return slim;
}

export function isUntouchedLegacySeedPrefs(legacy: LegacyStoredUiPrefs): boolean {
  return (
    (legacy.seedVersion ?? 1) < 2 &&
    (!legacy.products ||
      (legacy.products.length === LEGACY_SEED_PRODUCT_IDS.length &&
        legacy.products.every(
          (p) =>
            LEGACY_SEED_PRODUCT_IDS.includes(p.product.id) &&
            (!p.imageUrl || p.imageUrl.includes('images.unsplash.com'))
        )))
  );
}

/**
 * Parses a legacy `cocina_pos_ui_prefs_v1` JSON string and normalizes all domain
 * entities, floor coordinates, legacy page formats, shifts, refunds, and slim local
 * device preferences for one-time migration into normalized storage.
 */
export function parseLegacyUiPrefsForMigration(
  rawJson: string,
  baseCatalog: TaqueriaCatalogSnapshot
): LegacyMigrationPlan | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const legacy = parsed as LegacyStoredUiPrefs;
  const freshSeed = buildTaqueriaSeedData();
  const storeProfile = mergeStoreProfile(
    legacy.storeProfile,
    baseCatalog.organizationName,
    baseCatalog.storeName
  );

  const rawFloorCols = legacy.posLayoutPrefs?.floorMapCols;
  const rawFloorRows = legacy.posLayoutPrefs?.floorMapRows;
  const needsFineScaleMigration =
    typeof rawFloorCols === 'number' && rawFloorCols < MIN_FLOOR_COLS;
  const migratedGrid = clampFloorGridConfig(
    needsFineScaleMigration ? rawFloorCols * 2 : rawFloorCols,
    needsFineScaleMigration && typeof rawFloorRows === 'number'
      ? rawFloorRows * 2
      : rawFloorRows
  );

  const rawSavedTables =
    Array.isArray(legacy.tables) && legacy.tables.length > 0 ? legacy.tables : null;
  const migratedTables = rawSavedTables
    ? needsFineScaleMigration
      ? rawSavedTables.map((t) => ({
          ...t,
          gridX: typeof t.gridX === 'number' ? t.gridX * 2 : t.gridX,
          gridY: typeof t.gridY === 'number' ? t.gridY * 2 : t.gridY,
          spanW: typeof t.spanW === 'number' ? t.spanW * 2 : t.spanW,
          spanH: typeof t.spanH === 'number' ? t.spanH * 2 : t.spanH,
        }))
      : rawSavedTables
    : baseCatalog.tables;

  const isUntouchedLegacySeed = isUntouchedLegacySeedPrefs(legacy);

  const reconciledFloor = reconcileFloorRoomsAndTables(
    migratedTables,
    Array.isArray(legacy.floorRooms) ? legacy.floorRooms : [],
    migratedGrid.cols,
    migratedGrid.rows
  );

  const normalizedStoredPages = normalizeLegacyPosPages(legacy.posPages);
  const resolvedPages = isUntouchedLegacySeed
    ? freshSeed.defaultPages
    : (normalizedStoredPages ?? baseCatalog.defaultPages);

  const customers =
    Array.isArray(legacy.customers) && legacy.customers.length > 0
      ? legacy.customers
      : baseCatalog.customers;

  const staffMembers =
    Array.isArray(legacy.staffMembers) && legacy.staffMembers.length > 0
      ? legacy.staffMembers
      : buildDefaultStaffMembers();

  const pinSecurity: PinSecuritySettings = {
    ...DEFAULT_PIN_SECURITY_SETTINGS,
    ...(legacy.pinSecurity ?? {}),
  };

  const catalog: TaqueriaCatalogSnapshot = {
    ...baseCatalog,
    organizationName: storeProfile.organizationName,
    storeName: storeProfile.storeName,
    stations:
      !isUntouchedLegacySeed && Array.isArray(legacy.stations) && legacy.stations.length > 0
        ? legacy.stations
        : freshSeed.stations,
    categories:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.categories) &&
      legacy.categories.length > 0
        ? legacy.categories
        : freshSeed.categories,
    diningOptions:
      Array.isArray(legacy.diningOptions) && legacy.diningOptions.length > 0
        ? legacy.diningOptions
        : baseCatalog.diningOptions,
    paymentMethods:
      Array.isArray(legacy.paymentMethods) && legacy.paymentMethods.length > 0
        ? legacy.paymentMethods
        : baseCatalog.paymentMethods,
    tables: reconciledFloor.tables,
    products:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.products) &&
      legacy.products.length > 0
        ? legacy.products
        : freshSeed.products,
    variants:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.variants) &&
      legacy.variants.length > 0
        ? legacy.variants
        : freshSeed.variants,
    overrides:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.overrides) &&
      legacy.overrides.length > 0
        ? legacy.overrides
        : freshSeed.overrides,
    modifierGroups:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.modifierGroups) &&
      legacy.modifierGroups.length > 0
        ? legacy.modifierGroups
        : freshSeed.modifierGroups,
    modifiers:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.modifiers) &&
      legacy.modifiers.length > 0
        ? legacy.modifiers
        : freshSeed.modifiers,
    productModifierGroups:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.productModifierGroups) &&
      legacy.productModifierGroups.length > 0
        ? legacy.productModifierGroups
        : freshSeed.productModifierGroups,
    comboSlots:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.comboSlots) &&
      legacy.comboSlots.length > 0
        ? legacy.comboSlots
        : freshSeed.comboSlots,
    comboSlotOptions:
      !isUntouchedLegacySeed &&
      Array.isArray(legacy.comboSlotOptions) &&
      legacy.comboSlotOptions.length > 0
        ? legacy.comboSlotOptions
        : freshSeed.comboSlotOptions,
    defaultPages: resolvedPages,
    customers,
  };

  const printers = Array.isArray(legacy.printers) ? legacy.printers : [];
  const taxChargeRules = Array.isArray(legacy.taxChargeRules) ? legacy.taxChargeRules : [];
  const kdsStationAssignments =
    legacy.kdsStationAssignments && typeof legacy.kdsStationAssignments === 'object'
      ? legacy.kdsStationAssignments
      : {};
  const kdsMode: KdsMode = legacy.kdsMode === 'TWO_STEP' ? 'TWO_STEP' : 'ONE_TAP';

  const bundle: PersistedSharedStateBundle = {
    catalog,
    settings: {
      storeProfile,
      kdsMode,
      pinSecurity,
      autoPrintKitchenOnSend: legacy.autoPrintKitchenOnSend ?? false,
      catalogUpdatedAt: legacy.catalogUpdatedAt ?? null,
      floorMapGrid: migratedGrid,
      seedVersion: 2,
    },
    floorRooms: reconciledFloor.rooms,
    printers,
    taxChargeRules,
    posPages: resolvedPages,
    kdsStationAssignments,
    staffMembers,
    customers,
  };

  const shifts = Array.isArray(legacy.shifts) ? legacy.shifts : [];
  const refunds = Array.isArray(legacy.refunds) ? legacy.refunds : [];
  const paymentInfoByOrderId =
    legacy.paymentInfoByOrderId && typeof legacy.paymentInfoByOrderId === 'object'
      ? legacy.paymentInfoByOrderId
      : {};

  return {
    bundle,
    shifts,
    refunds,
    paymentInfoByOrderId,
    slimLocalPrefs: extractSlimLocalUiPrefs(legacy, migratedGrid),
    isUntouchedLegacySeed,
    needsFineScaleMigration,
  };
}
