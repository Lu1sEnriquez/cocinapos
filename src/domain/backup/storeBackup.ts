import type { PrinterConfig } from '../../data/device-config/schemas';
import type {
  PersistedOrderRecord,
  RefundRecord,
  StoreProfile,
} from '../../data/repository';
import type {
  PosPageConfig,
  SeedCustomer,
  TaqueriaCatalogSnapshot,
} from '../../data/seed/taqueriaSeed';
import type { PinSecuritySettings, StaffMember } from '../auth/pinAuth';
import type { OnlineMenuConfig } from '../online-menu/onlineMenu';
import type { TaxChargeRule } from '../pricing/taxCharges';
import type { ThermalTicketPaymentInfo } from '../printing/escpos';
import type { ShiftRecord } from '../shifts/shift';
import type { FloorRoom } from '../tables/floorMap';
import type { KdsMode } from '../types';

export const STORE_BACKUP_PROTOCOL = 'COCINA_BACKUP_V1' as const;
export const STORE_BACKUP_APP_VERSION = '1.0.0' as const;

export interface StoreBackupPayload {
  protocol: typeof STORE_BACKUP_PROTOCOL;
  exportedAt: string;
  appVersion: string;
  storeProfile: StoreProfile;
  kdsMode: KdsMode;
  pinSecurity: PinSecuritySettings;
  autoPrintKitchenOnSend: boolean;
  onlineMenuConfig?: OnlineMenuConfig;
  catalog: TaqueriaCatalogSnapshot;
  floorRooms: FloorRoom[];
  printers: PrinterConfig[];
  taxChargeRules: TaxChargeRule[];
  posPages: PosPageConfig[];
  kdsStationAssignments: Record<string, string[]>;
  staffMembers: StaffMember[];
  customers: SeedCustomer[];
  orders: PersistedOrderRecord[];
  shifts: ShiftRecord[];
  refunds: RefundRecord[];
  paymentInfoByOrderId: Record<string, ThermalTicketPaymentInfo>;
}

export type StoreBackupInput = Omit<
  StoreBackupPayload,
  'protocol' | 'exportedAt' | 'appVersion'
> & {
  exportedAt?: string;
  appVersion?: string;
};

export interface SerializedStoreBackup {
  json: string;
  filename: string;
  ordersCount: number;
  productsCount: number;
  sizeKb: number;
}

export interface StoreBackupSummary {
  storeName: string;
  exportedAt: string;
  ordersCount: number;
  productsCount: number;
  categoriesCount: number;
  customersCount: number;
  staffCount: number;
  shiftsCount: number;
  refundsCount: number;
  printersCount: number;
}

export type ParseStoreBackupResult =
  | {
      ok: true;
      backup: StoreBackupPayload;
      summary: StoreBackupSummary;
    }
  | {
      ok: false;
      error: string;
    };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatBackupFilename(exportedAtIso: string): string {
  const match = exportedAtIso.match(/^(\d{4}-\d{2}-\d{2})/);
  const datePart = match ? match[1] : new Date().toISOString().slice(0, 10);
  return `cocinapos-respaldo-${datePart}.json`;
}

export function serializeStoreBackup(
  input: StoreBackupInput
): SerializedStoreBackup {
  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const payload: StoreBackupPayload = {
    protocol: STORE_BACKUP_PROTOCOL,
    exportedAt,
    appVersion: input.appVersion ?? STORE_BACKUP_APP_VERSION,
    storeProfile: input.storeProfile,
    kdsMode: input.kdsMode,
    pinSecurity: input.pinSecurity,
    autoPrintKitchenOnSend: input.autoPrintKitchenOnSend,
    ...(input.onlineMenuConfig ? { onlineMenuConfig: input.onlineMenuConfig } : {}),
    catalog: input.catalog,
    floorRooms: input.floorRooms,
    printers: input.printers,
    taxChargeRules: input.taxChargeRules,
    posPages: input.posPages,
    kdsStationAssignments: input.kdsStationAssignments,
    staffMembers: input.staffMembers,
    customers: input.customers,
    orders: input.orders,
    shifts: input.shifts,
    refunds: input.refunds,
    paymentInfoByOrderId: input.paymentInfoByOrderId,
  };

  const json = JSON.stringify(payload);
  const sizeKb = Math.max(1, Math.ceil(json.length / 1024));

  return {
    json,
    filename: formatBackupFilename(exportedAt),
    ordersCount: payload.orders.length,
    productsCount: payload.catalog.products.length,
    sizeKb,
  };
}

export function parseStoreBackupJson(rawJson: string): ParseStoreBackupResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'El contenido del respaldo está vacío. Pega o carga un archivo JSON.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'El archivo no contiene JSON válido. Verifica que copiaste el respaldo completo.',
    };
  }

  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      error: 'El respaldo debe ser un objeto JSON estructurado.',
    };
  }

  if (parsed.protocol !== STORE_BACKUP_PROTOCOL) {
    return {
      ok: false,
      error: `Protocolo de respaldo no compatible. Se esperaba "${STORE_BACKUP_PROTOCOL}".`,
    };
  }

  if (!isPlainRecord(parsed.storeProfile)) {
    return {
      ok: false,
      error: 'El respaldo no contiene información válida de la tienda (storeProfile).',
    };
  }
  const storeName =
    typeof parsed.storeProfile.storeName === 'string'
      ? parsed.storeProfile.storeName.trim()
      : '';
  const organizationName =
    typeof parsed.storeProfile.organizationName === 'string'
      ? parsed.storeProfile.organizationName.trim()
      : '';
  if (!storeName || !organizationName) {
    return {
      ok: false,
      error:
        'El perfil de tienda del respaldo está incompleto (falta nombre de negocio o sucursal).',
    };
  }

  if (!isPlainRecord(parsed.catalog)) {
    return {
      ok: false,
      error: 'El respaldo no contiene un catálogo válido.',
    };
  }
  const catalog = parsed.catalog;
  if (
    typeof catalog.storeId !== 'string' ||
    !catalog.storeId.trim() ||
    typeof catalog.organizationId !== 'string' ||
    !catalog.organizationId.trim()
  ) {
    return {
      ok: false,
      error: 'El catálogo del respaldo no incluye identificadores de tienda válidos.',
    };
  }

  const requiredCatalogArrays = [
    'stations',
    'categories',
    'diningOptions',
    'tables',
    'paymentMethods',
    'products',
    'variants',
    'overrides',
    'modifierGroups',
    'modifiers',
    'productModifierGroups',
    'comboSlots',
    'comboSlotOptions',
  ] as const;

  for (const field of requiredCatalogArrays) {
    if (!Array.isArray(catalog[field])) {
      return {
        ok: false,
        error: `El catálogo del respaldo está incompleto o dañado (falta "${field}").`,
      };
    }
  }

  const requiredTopArrays = [
    'floorRooms',
    'printers',
    'taxChargeRules',
    'posPages',
    'staffMembers',
    'customers',
    'orders',
    'shifts',
    'refunds',
  ] as const;

  for (const field of requiredTopArrays) {
    if (!Array.isArray(parsed[field])) {
      return {
        ok: false,
        error: `El respaldo está incompleto o dañado (falta lista "${field}").`,
      };
    }
  }

  if (parsed.kdsMode !== 'ONE_TAP' && parsed.kdsMode !== 'TWO_STEP') {
    return {
      ok: false,
      error: 'El modo KDS del respaldo no es válido.',
    };
  }

  if (!isPlainRecord(parsed.pinSecurity)) {
    return {
      ok: false,
      error: 'La configuración de seguridad PIN del respaldo no es válida.',
    };
  }

  if (
    parsed.kdsStationAssignments !== undefined &&
    !isPlainRecord(parsed.kdsStationAssignments)
  ) {
    return {
      ok: false,
      error: 'Las asignaciones de pantallas KDS del respaldo no son válidas.',
    };
  }

  if (
    parsed.paymentInfoByOrderId !== undefined &&
    !isPlainRecord(parsed.paymentInfoByOrderId)
  ) {
    return {
      ok: false,
      error: 'El mapa de pagos por pedido del respaldo no es válido.',
    };
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' && parsed.exportedAt.trim()
      ? parsed.exportedAt
      : new Date().toISOString();
  const appVersion =
    typeof parsed.appVersion === 'string' && parsed.appVersion.trim()
      ? parsed.appVersion
      : STORE_BACKUP_APP_VERSION;

  const backup: StoreBackupPayload = {
    protocol: STORE_BACKUP_PROTOCOL,
    exportedAt,
    appVersion,
    storeProfile: parsed.storeProfile as unknown as StoreProfile,
    kdsMode: parsed.kdsMode,
    pinSecurity: parsed.pinSecurity as unknown as PinSecuritySettings,
    autoPrintKitchenOnSend: Boolean(parsed.autoPrintKitchenOnSend),
    ...(isPlainRecord(parsed.onlineMenuConfig)
      ? { onlineMenuConfig: parsed.onlineMenuConfig as unknown as OnlineMenuConfig }
      : {}),
    catalog: parsed.catalog as unknown as TaqueriaCatalogSnapshot,
    floorRooms: parsed.floorRooms as FloorRoom[],
    printers: (parsed.printers as PrinterConfig[]).map((p) => {
      const printerScope = p.printerScope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED';
      return {
        ...p,
        printerScope,
        ownerDeviceCode:
          printerScope === 'LOCAL_ONLY'
            ? (p.ownerDeviceCode?.trim() || null)
            : null,
      };
    }),
    taxChargeRules: parsed.taxChargeRules as TaxChargeRule[],
    posPages: parsed.posPages as PosPageConfig[],
    kdsStationAssignments: (parsed.kdsStationAssignments ?? {}) as Record<
      string,
      string[]
    >,
    staffMembers: parsed.staffMembers as StaffMember[],
    customers: parsed.customers as SeedCustomer[],
    orders: parsed.orders as PersistedOrderRecord[],
    shifts: parsed.shifts as ShiftRecord[],
    refunds: parsed.refunds as RefundRecord[],
    paymentInfoByOrderId: (parsed.paymentInfoByOrderId ?? {}) as Record<
      string,
      ThermalTicketPaymentInfo
    >,
  };

  const summary: StoreBackupSummary = {
    storeName: `${organizationName} — ${storeName}`,
    exportedAt,
    ordersCount: backup.orders.length,
    productsCount: backup.catalog.products.length,
    categoriesCount: backup.catalog.categories.length,
    customersCount: backup.customers.length,
    staffCount: backup.staffMembers.length,
    shiftsCount: backup.shifts.length,
    refundsCount: backup.refunds.length,
    printersCount: backup.printers.length,
  };

  return { ok: true, backup, summary };
}
