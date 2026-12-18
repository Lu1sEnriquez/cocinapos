import type { DeviceMode, PrinterConfig } from '@/data/device-config/schemas';
import type { PersistedOrderRecord } from '@/data/repository';
import type {
  SeedCategory,
  SeedCustomer,
  SeedDiningOption,
  SeedDiningTable,
  SeedPaymentMethod,
  SeedProductMeta,
  SeedStation,
} from '@/data/seed/taqueriaSeed';
import type { PinSecuritySettings, StaffMember } from '@/domain/auth/pinAuth';
import type { TaxChargeRule } from '@/domain/pricing/taxCharges';
import type {
  ComboSlot,
  ComboSlotOption,
  KdsMode,
  Modifier,
  ModifierGroup,
  ProductVariant,
  VariantStoreOverride,
} from '@/domain/types';
import type { StoreProfile } from '@/store/usePosStore';

export type LanSyncConnectionState =
  | 'OFF'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'ERROR';

export interface LanDeviceConfig {
  enabled: boolean;
  hubUrl: string;
  deviceCode: string;
  deviceName: string;
  /** 'STANDALONE' = single device; 'HOST' = this device shares LAN hub; 'CLIENT' = joins host */
  networkRole?: 'STANDALONE' | 'HOST' | 'CLIENT';
  hostPort?: number;
}

export interface SharedCatalogOverlay {
  updatedAt: string;
  storeProfile: StoreProfile;
  kdsMode: KdsMode;
  stations?: SeedStation[];
  categories: SeedCategory[];
  diningOptions?: SeedDiningOption[];
  paymentMethods?: SeedPaymentMethod[];
  tables: SeedDiningTable[];
  products: SeedProductMeta[];
  variants: ProductVariant[];
  overrides: VariantStoreOverride[];
  modifierGroups: ModifierGroup[];
  modifiers: Modifier[];
  productModifierGroups: {
    id: string;
    productId: string;
    modifierGroupId: string;
    sortOrder: number;
  }[];
  comboSlots?: ComboSlot[];
  comboSlotOptions?: ComboSlotOption[];
  customers: SeedCustomer[];
  staffMembers: StaffMember[];
  pinSecurity: PinSecuritySettings;
  printers?: PrinterConfig[];
  autoPrintKitchenOnSend?: boolean;
  /** Maps KDS deviceCode (e.g. "K1") -> assigned stationIds (empty = all stations) */
  kdsStationAssignments?: Record<string, string[]>;
  taxChargeRules?: TaxChargeRule[];
}

export interface LanSyncEnvelope {
  protocol: 'COCINA_LAN_V1';
  type:
    | 'HELLO'
    | 'SNAPSHOT'
    | 'UPSERT_ORDER'
    | 'UPSERT_CATALOG'
    | 'REQUEST_SNAPSHOT';
  senderId: string;
  deviceCode?: string;
  deviceName?: string;
  deviceRole?: DeviceMode;
  stationIds?: string[];
  sentAt: string;
  orders?: PersistedOrderRecord[];
  order?: PersistedOrderRecord;
  catalogOverlay?: SharedCatalogOverlay | null;
}

export function normalizeHubWsUrl(
  rawInput: string,
  fallbackHost: string = 'localhost'
): string {
  const trimmed = rawInput.trim();
  const hostFallback = fallbackHost.trim() || 'localhost';
  if (!trimmed) {
    return `ws://${hostFallback}:8787`;
  }

  let normalized = trimmed;
  if (normalized.startsWith('http://')) {
    normalized = `ws://${normalized.slice('http://'.length)}`;
  } else if (normalized.startsWith('https://')) {
    normalized = `wss://${normalized.slice('https://'.length)}`;
  } else if (!normalized.startsWith('ws://') && !normalized.startsWith('wss://')) {
    normalized = `ws://${normalized}`;
  }

  // Strip trailing path/slashes cleanly while keeping scheme + host + optional port
  const match = normalized.match(/^(wss?:\/\/[^/]+)(?:\/.*)?$/i);
  const base = match ? match[1] : normalized;
  const hostPart = base.replace(/^wss?:\/\//i, '');
  if (!hostPart.includes(':')) {
    return `${base}:8787`;
  }
  return base;
}

export function hubWsUrlToHttpUrl(wsUrl: string): string {
  const normalized = normalizeHubWsUrl(wsUrl);
  if (normalized.startsWith('wss://')) {
    return `https://${normalized.slice('wss://'.length)}`;
  }
  return `http://${normalized.slice('ws://'.length)}`;
}

export function sanitizeDeviceCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return cleaned || 'A';
}

export function mergeOrderRecord(
  local: PersistedOrderRecord | undefined,
  incoming: PersistedOrderRecord
): PersistedOrderRecord {
  if (!local) {
    return incoming;
  }

  const primary = incoming.updatedAt >= local.updatedAt ? incoming : local;
  const secondary = primary === incoming ? local : incoming;

  // Preserve terminal PAID status when a concurrent KDS update arrives slightly later
  if (primary.status === 'OPEN' && secondary.status === 'PAID') {
    return {
      ...primary,
      status: 'PAID',
      paidCents: Math.max(primary.paidCents, secondary.paidCents),
      tipCents: Math.max(primary.tipCents, secondary.tipCents),
      closedAt: secondary.closedAt ?? primary.closedAt,
    };
  }

  return primary;
}

export function mergeOrderLists(
  localOrders: readonly PersistedOrderRecord[],
  incomingOrders: readonly PersistedOrderRecord[]
): {
  merged: PersistedOrderRecord[];
  changedOrders: PersistedOrderRecord[];
} {
  const localById = new Map(localOrders.map((o) => [o.id, o]));
  const mergedById = new Map(localOrders.map((o) => [o.id, o]));
  const changedOrders: PersistedOrderRecord[] = [];
  const changedIds = new Set<string>();

  for (const incoming of incomingOrders) {
    const existing = mergedById.get(incoming.id);
    const next = mergeOrderRecord(existing, incoming);
    mergedById.set(incoming.id, next);

    const orig = localById.get(incoming.id);
    const isDifferent =
      !orig ||
      orig.updatedAt !== next.updatedAt ||
      orig.status !== next.status ||
      orig.paidCents !== next.paidCents ||
      orig.items.length !== next.items.length ||
      JSON.stringify(orig) !== JSON.stringify(next);

    if (isDifferent && !changedIds.has(next.id)) {
      changedIds.add(next.id);
      changedOrders.push(next);
    }
  }

  const merged = [...mergedById.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  return { merged, changedOrders };
}

export function shouldAcceptCatalogOverlay(
  localUpdatedAt: string | null,
  incoming: SharedCatalogOverlay | null | undefined
): incoming is SharedCatalogOverlay {
  if (!incoming) return false;
  if (!localUpdatedAt) return true;
  return incoming.updatedAt > localUpdatedAt;
}
