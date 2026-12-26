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
import type { OnlineMenuConfig } from '@/domain/online-menu/onlineMenu';
import type { TaxChargeRule } from '@/domain/pricing/taxCharges';
import type { FloorRoom } from '@/domain/tables/floorMap';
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
  floorMapGrid?: { cols: number; rows: number };
  floorRooms?: FloorRoom[];
  onlineMenuConfig?: OnlineMenuConfig;
}

export interface LanSyncEnvelope {
  protocol: 'COCINA_LAN_V1';
  type:
    | 'HELLO'
    | 'PING'
    | 'PONG'
    | 'SNAPSHOT'
    | 'UPSERT_ORDER'
    | 'UPSERT_CATALOG'
    | 'REQUEST_SNAPSHOT';
  senderId: string;
  deviceCode?: string;
  deviceName?: string;
  deviceRole?: DeviceMode;
  deviceIp?: string | null;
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

/**
 * Formats a hub WebSocket/HTTP URL or bare address into a clean user-facing host string,
 * stripping protocol prefixes, paths, and the default port (e.g. `:8787`).
 */
export function formatHubDisplayAddress(
  rawUrlOrIp: string,
  defaultPort = 8787
): string {
  const trimmed = rawUrlOrIp.trim();
  if (!trimmed) return '';
  const withoutScheme = trimmed.replace(/^(?:wss?|https?):\/\//i, '');
  const hostAndPort = withoutScheme.replace(/\/.*$/, '').trim();
  if (!hostAndPort) return '';
  const defaultSuffix = `:${defaultPort}`;
  if (hostAndPort.endsWith(defaultSuffix)) {
    return hostAndPort.slice(0, -defaultSuffix.length);
  }
  return hostAndPort;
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

export const LAN_RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000] as const;

/**
 * Computes exponential backoff delay (1s -> 2s -> 4s -> 8s -> 15s cap) for LAN reconnect attempts.
 */
export function computeLanReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const idx = Math.min(safeAttempt, LAN_RECONNECT_DELAYS_MS.length - 1);
  return LAN_RECONNECT_DELAYS_MS[idx];
}

export interface LanOfflineOutbox {
  ordersById: Record<string, PersistedOrderRecord>;
  catalogOverlay: SharedCatalogOverlay | null;
}

export function createEmptyLanOutbox(): LanOfflineOutbox {
  return { ordersById: {}, catalogOverlay: null };
}

export function countOutboxEntries(outbox: LanOfflineOutbox): number {
  return (
    Object.keys(outbox.ordersById).length + (outbox.catalogOverlay ? 1 : 0)
  );
}

/**
 * Enqueues an order update into the offline outbox, coalescing multiple offline edits
 * to the same order via `mergeOrderRecord` so no intermediate stale state overwrites newer edits.
 */
export function enqueueOfflineOrder(
  outbox: LanOfflineOutbox,
  order: PersistedOrderRecord
): LanOfflineOutbox {
  const merged = mergeOrderRecord(outbox.ordersById[order.id], order);
  return {
    ...outbox,
    ordersById: {
      ...outbox.ordersById,
      [order.id]: merged,
    },
  };
}

/**
 * Enqueues a catalog overlay update, keeping only the newest timestamped snapshot.
 */
export function enqueueOfflineCatalog(
  outbox: LanOfflineOutbox,
  overlay: SharedCatalogOverlay
): LanOfflineOutbox {
  const existingAt = outbox.catalogOverlay?.updatedAt ?? null;
  if (!shouldAcceptCatalogOverlay(existingAt, overlay)) {
    return outbox;
  }
  return {
    ...outbox,
    catalogOverlay: overlay,
  };
}

/**
 * Removes delivered order/catalog entries from the outbox only if no newer mutation
 * arrived while delivery was in flight.
 */
export function removeDeliveredFromOutbox(
  outbox: LanOfflineOutbox,
  delivered: {
    orderId?: string;
    orderUpdatedAt?: string;
    catalogUpdatedAt?: string;
  }
): LanOfflineOutbox {
  let nextOrders = outbox.ordersById;
  if (delivered.orderId && outbox.ordersById[delivered.orderId]) {
    const queued = outbox.ordersById[delivered.orderId];
    if (!delivered.orderUpdatedAt || queued.updatedAt <= delivered.orderUpdatedAt) {
      const copy = { ...outbox.ordersById };
      delete copy[delivered.orderId];
      nextOrders = copy;
    }
  }

  let nextCatalog = outbox.catalogOverlay;
  if (
    delivered.catalogUpdatedAt &&
    nextCatalog &&
    nextCatalog.updatedAt <= delivered.catalogUpdatedAt
  ) {
    nextCatalog = null;
  }

  if (nextOrders === outbox.ordersById && nextCatalog === outbox.catalogOverlay) {
    return outbox;
  }
  return {
    ordersById: nextOrders,
    catalogOverlay: nextCatalog,
  };
}
