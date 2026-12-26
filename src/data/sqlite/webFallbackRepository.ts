import type { PrinterConfig } from '@/data/device-config/schemas';
import {
  buildDefaultStaffMembers,
  DEFAULT_PIN_SECURITY_SETTINGS,
  type StaffMember,
} from '@/domain/auth/pinAuth';
import { formatOfflineDisplayNumber } from '@/domain/kitchen/kds';
import {
  buildDefaultOnlineMenuConfig,
  mergeOnlineMenuConfig,
} from '@/domain/online-menu/onlineMenu';
import type { TaxChargeRule } from '@/domain/pricing/taxCharges';
import type { ThermalTicketPaymentInfo } from '@/domain/printing/escpos';
import type {
  CashMovementRecord,
  ShiftPaymentEntry,
  ShiftRecord,
} from '@/domain/shifts/shift';
import {
  DEFAULT_FLOOR_COLS,
  DEFAULT_FLOOR_ROWS,
  reconcileFloorRoomsAndTables,
  type FloorRoom,
} from '@/domain/tables/floorMap';
import type { KitchenEvent } from '@/domain/types';
import { createUuid } from '@/utils/id';
import type {
  PersistedOrderRecord,
  PersistedPaymentInput,
  PersistedSharedStateBundle,
  PersistedStoreSettings,
  PersistedStoreState,
  PosRepository,
  RefundRecord,
} from '../repository';
import {
  buildTaqueriaSeedData,
  TAQUERIA_IDS,
  type PosPageConfig,
  type SeedCustomer,
  type SeedDiningTable,
  type TaqueriaCatalogSnapshot,
} from '../seed/taqueriaSeed';
import {
  buildDefaultStoreProfile,
  parseLegacyUiPrefsForMigration,
  SQLITE_MIGRATION_V1_SENTINEL_KEY,
  UI_PREFS_STORAGE_KEY,
} from './legacyMigration';

const STORAGE_KEY = 'cocina_pos_v3_web_state';

export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

interface WebPersistedState {
  catalog: TaqueriaCatalogSnapshot;
  storeState: PersistedStoreState;
  orders: PersistedOrderRecord[];
  payments: PersistedPaymentInput[];
  shifts: ShiftRecord[];
  refunds: RefundRecord[];
  legacyPaymentInfoByOrderId: Record<string, ThermalTicketPaymentInfo>;
  events: KitchenEvent[];
  counters: Record<string, number>;
}

function buildDefaultWebState(): WebPersistedState {
  const seed = buildTaqueriaSeedData();
  const reconciled = reconcileFloorRoomsAndTables(
    seed.tables,
    [],
    DEFAULT_FLOOR_COLS,
    DEFAULT_FLOOR_ROWS
  );
  const catalog: TaqueriaCatalogSnapshot = {
    ...seed,
    tables: reconciled.tables,
  };
  const storeState: PersistedStoreState = {
    storeProfile: buildDefaultStoreProfile(seed.organizationName, seed.storeName),
    kdsMode: 'ONE_TAP',
    pinSecurity: { ...DEFAULT_PIN_SECURITY_SETTINGS },
    autoPrintKitchenOnSend: false,
    catalogUpdatedAt: null,
    floorMapGrid: { cols: DEFAULT_FLOOR_COLS, rows: DEFAULT_FLOOR_ROWS },
    onlineMenuConfig: buildDefaultOnlineMenuConfig(seed.organizationName),
    seedVersion: 2,
    floorRooms: reconciled.rooms,
    printers: [],
    taxChargeRules: [],
    posPages: seed.defaultPages,
    kdsStationAssignments: {},
    staffMembers: buildDefaultStaffMembers(),
    customers: seed.customers,
  };
  return {
    catalog,
    storeState,
    orders: [],
    payments: [],
    shifts: [],
    refunds: [],
    legacyPaymentInfoByOrderId: {},
    events: [],
    counters: {},
  };
}

function normalizeLoadedWebState(raw: Partial<WebPersistedState>): WebPersistedState {
  const defaults = buildDefaultWebState();
  const catalog = raw.catalog ?? defaults.catalog;
  const reconciled = reconcileFloorRoomsAndTables(
    catalog.tables,
    raw.storeState?.floorRooms ?? [],
    raw.storeState?.floorMapGrid?.cols ?? DEFAULT_FLOOR_COLS,
    raw.storeState?.floorMapGrid?.rows ?? DEFAULT_FLOOR_ROWS
  );
  const resolvedStoreProfile = {
    ...defaults.storeState.storeProfile,
    ...(raw.storeState?.storeProfile ?? {}),
  };
  const storeState: PersistedStoreState = {
    ...defaults.storeState,
    ...(raw.storeState ?? {}),
    storeProfile: resolvedStoreProfile,
    pinSecurity: {
      ...DEFAULT_PIN_SECURITY_SETTINGS,
      ...(raw.storeState?.pinSecurity ?? {}),
    },
    onlineMenuConfig: mergeOnlineMenuConfig(
      raw.storeState?.onlineMenuConfig,
      resolvedStoreProfile.organizationName
    ),
    floorRooms:
      raw.storeState?.floorRooms && raw.storeState.floorRooms.length > 0
        ? raw.storeState.floorRooms
        : reconciled.rooms,
    printers: Array.isArray(raw.storeState?.printers)
      ? raw.storeState.printers.map(normalizePrinterConfig)
      : [],
    taxChargeRules: Array.isArray(raw.storeState?.taxChargeRules)
      ? raw.storeState.taxChargeRules
      : [],
    posPages:
      Array.isArray(raw.storeState?.posPages) && raw.storeState.posPages.length > 0
        ? raw.storeState.posPages
        : catalog.defaultPages,
    kdsStationAssignments: raw.storeState?.kdsStationAssignments ?? {},
    staffMembers:
      Array.isArray(raw.storeState?.staffMembers) && raw.storeState.staffMembers.length > 0
        ? raw.storeState.staffMembers
        : buildDefaultStaffMembers(),
    customers: Array.isArray(raw.storeState?.customers)
      ? raw.storeState.customers
      : catalog.customers,
  };

  return {
    catalog: {
      ...catalog,
      tables: reconciled.tables,
    },
    storeState,
    orders: Array.isArray(raw.orders) ? raw.orders : [],
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    shifts: Array.isArray(raw.shifts) ? raw.shifts : [],
    refunds: Array.isArray(raw.refunds) ? raw.refunds : [],
    legacyPaymentInfoByOrderId: raw.legacyPaymentInfoByOrderId ?? {},
    events: Array.isArray(raw.events) ? raw.events : [],
    counters: raw.counters ?? {},
  };
}

function normalizePrinterConfig(printer: PrinterConfig): PrinterConfig {
  const printerScope =
    printer.printerScope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED';
  return {
    ...printer,
    printerScope,
    ownerDeviceCode:
      printerScope === 'LOCAL_ONLY'
        ? (printer.ownerDeviceCode?.trim() || null)
        : null,
  };
}

function normalizeMethodType(
  raw: string | null | undefined
): 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER' {
  if (raw === 'CASH' || raw === 'CARD' || raw === 'TRANSFER' || raw === 'OTHER') {
    return raw;
  }
  return 'OTHER';
}

/**
 * Web-safe localStorage fallback implementing PosRepository when expo-sqlite WASM
 * COOP/COEP headers are unavailable during browser testing.
 */
export class WebFallbackPosRepository implements PosRepository {
  private state: WebPersistedState | null = null;
  private initialized = false;
  private readonly memoryFallback = new Map<string, string>();

  constructor(private readonly customStorage?: WebStorageLike) {}

  private getStorage(): WebStorageLike | null {
    if (this.customStorage) {
      return this.customStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    return null;
  }

  private readStorageItem(key: string): string | null {
    const storage = this.getStorage();
    if (storage) {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    }
    return this.memoryFallback.get(key) ?? null;
  }

  private writeStorageItem(key: string, value: string): void {
    const storage = this.getStorage();
    if (storage) {
      try {
        storage.setItem(key, value);
        return;
      } catch {
        // Fall through to memory fallback on quota failures
      }
    }
    this.memoryFallback.set(key, value);
  }

  private loadState(): WebPersistedState {
    if (this.state) {
      return this.state;
    }

    const raw = this.readStorageItem(STORAGE_KEY);
    if (raw) {
      try {
        this.state = normalizeLoadedWebState(JSON.parse(raw) as Partial<WebPersistedState>);
        return this.state;
      } catch {
        // Ignore corrupted storage and re-seed cleanly
      }
    }

    this.state = buildDefaultWebState();
    this.persistState();
    return this.state;
  }

  private refreshFromStorage(): WebPersistedState {
    const raw = this.readStorageItem(STORAGE_KEY);
    if (raw) {
      try {
        this.state = normalizeLoadedWebState(JSON.parse(raw) as Partial<WebPersistedState>);
        return this.state;
      } catch {
        // Ignore corrupted storage and fall through
      }
    }
    return this.loadState();
  }

  private persistState(): void {
    if (!this.state) return;
    this.writeStorageItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  private runLegacyMigrationIfNeeded(): void {
    const sentinel = this.readStorageItem(SQLITE_MIGRATION_V1_SENTINEL_KEY);
    if (sentinel) {
      return;
    }

    const now = new Date().toISOString();
    const state = this.loadState();
    const legacyRaw = this.readStorageItem(UI_PREFS_STORAGE_KEY);

    if (!legacyRaw) {
      this.writeStorageItem(
        SQLITE_MIGRATION_V1_SENTINEL_KEY,
        JSON.stringify({ migratedAt: now, source: 'fresh' })
      );
      return;
    }

    const plan = parseLegacyUiPrefsForMigration(legacyRaw, state.catalog);
    if (!plan) {
      this.writeStorageItem(
        SQLITE_MIGRATION_V1_SENTINEL_KEY,
        JSON.stringify({ migratedAt: now, source: 'invalid_json_skipped' })
      );
      return;
    }

    state.catalog = plan.bundle.catalog;
    state.storeState = {
      ...plan.bundle.settings,
      onlineMenuConfig: mergeOnlineMenuConfig(
        plan.bundle.settings.onlineMenuConfig ?? state.storeState.onlineMenuConfig,
        plan.bundle.settings.storeProfile.organizationName
      ),
      floorRooms: plan.bundle.floorRooms,
      printers: plan.bundle.printers,
      taxChargeRules: plan.bundle.taxChargeRules,
      posPages: plan.bundle.posPages,
      kdsStationAssignments: plan.bundle.kdsStationAssignments,
      staffMembers: plan.bundle.staffMembers,
      customers: plan.bundle.customers,
    };

    const fallbackPmId =
      plan.bundle.catalog.paymentMethods[0]?.id ?? TAQUERIA_IDS.pmCash;

    // Migrate shifts and attach shiftId + snapshots to existing payments without duplicating
    const migratedShifts: ShiftRecord[] = [];
    for (const shift of plan.shifts) {
      migratedShifts.push({
        ...shift,
        movements: [...shift.movements],
        payments: [...shift.payments],
      });

      for (const pay of shift.payments) {
        const existingIdx = state.payments.findIndex((p) => p.id === pay.id);
        if (existingIdx >= 0) {
          const existing = state.payments[existingIdx];
          state.payments[existingIdx] = {
            ...existing,
            shiftId: shift.id,
            paymentMethodNameSnapshot:
              existing.paymentMethodNameSnapshot ?? pay.paymentMethodName,
            methodTypeSnapshot:
              existing.methodTypeSnapshot ?? normalizeMethodType(pay.methodType),
            commissionBpsSnapshot:
              existing.commissionBpsSnapshot || pay.commissionBpsSnapshot || 0,
          };
        } else {
          state.payments.push({
            id: pay.id,
            orderId: pay.orderId,
            shiftId: shift.id,
            paymentMethodId: pay.paymentMethodId || fallbackPmId,
            paymentMethodNameSnapshot: pay.paymentMethodName,
            methodTypeSnapshot: normalizeMethodType(pay.methodType),
            commissionBpsSnapshot: pay.commissionBpsSnapshot ?? 0,
            idempotencyKey: `migrated-${pay.id}`,
            amountCents: pay.amountCents,
            tenderedCents: pay.tenderedCents,
            changeCents: pay.changeCents,
            tipCents: pay.tipCents,
            createdBy: plan.bundle.catalog.defaultUserId,
            createdAt: pay.createdAt,
          });
        }
      }
    }
    state.shifts = migratedShifts;

    // Backfill payment method name snapshots for payments outside shifts
    for (const [orderId, info] of Object.entries(plan.paymentInfoByOrderId)) {
      if (!info?.methodName) continue;
      let matchedAny = false;
      state.payments = state.payments.map((p) => {
        if (p.orderId !== orderId) return p;
        matchedAny = true;
        return p.paymentMethodNameSnapshot
          ? p
          : { ...p, paymentMethodNameSnapshot: info.methodName };
      });
      if (!matchedAny) {
        state.legacyPaymentInfoByOrderId[orderId] = info;
      }
    }

    state.refunds = [...plan.refunds];
    this.persistState();

    // Rewrite cocina_pos_ui_prefs_v1 with ONLY slim local-device UI preferences
    this.writeStorageItem(UI_PREFS_STORAGE_KEY, JSON.stringify(plan.slimLocalPrefs));
    this.writeStorageItem(
      SQLITE_MIGRATION_V1_SENTINEL_KEY,
      JSON.stringify({ migratedAt: now, source: 'legacy_ui_prefs' })
    );
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.loadState();
    this.runLegacyMigrationIfNeeded();
    this.initialized = true;
  }

  async loadCatalog(): Promise<TaqueriaCatalogSnapshot> {
    await this.initialize();
    const state = this.refreshFromStorage();
    return {
      ...state.catalog,
      defaultPages: state.storeState.posPages,
      customers: state.storeState.customers,
    };
  }

  async loadStoreState(): Promise<PersistedStoreState> {
    await this.initialize();
    const state = this.refreshFromStorage();
    return {
      ...state.storeState,
      storeProfile: { ...state.storeState.storeProfile },
      pinSecurity: { ...state.storeState.pinSecurity },
      floorMapGrid: { ...state.storeState.floorMapGrid },
      onlineMenuConfig: mergeOnlineMenuConfig(
        state.storeState.onlineMenuConfig,
        state.storeState.storeProfile.organizationName
      ),
      floorRooms: state.storeState.floorRooms.map((r) => ({
        ...r,
        elements: [...r.elements],
      })),
      printers: state.storeState.printers.map(normalizePrinterConfig),
      taxChargeRules: [...state.storeState.taxChargeRules],
      posPages: [...state.storeState.posPages],
      kdsStationAssignments: { ...state.storeState.kdsStationAssignments },
      staffMembers: [...state.storeState.staffMembers],
      customers: [...state.storeState.customers],
    };
  }

  async loadOrders(): Promise<PersistedOrderRecord[]> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const paidByOrder = new Map<string, number>();
    for (const p of state.payments) {
      paidByOrder.set(p.orderId, (paidByOrder.get(p.orderId) ?? 0) + p.amountCents);
    }
    return state.orders.map((order) => ({
      ...order,
      paidCents: paidByOrder.has(order.id) ? paidByOrder.get(order.id)! : order.paidCents,
    }));
  }

  async loadShifts(): Promise<ShiftRecord[]> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const pmById = new Map(state.catalog.paymentMethods.map((m) => [m.id, m]));

    return state.shifts.map((shift) => {
      const fromPayments: ShiftPaymentEntry[] = state.payments
        .filter((p) => p.shiftId === shift.id)
        .map((p) => {
          const pm = pmById.get(p.paymentMethodId);
          return {
            id: p.id,
            shiftId: shift.id,
            orderId: p.orderId,
            paymentMethodId: p.paymentMethodId,
            paymentMethodName: p.paymentMethodNameSnapshot ?? pm?.name ?? 'Pago',
            methodType: normalizeMethodType(p.methodTypeSnapshot ?? pm?.methodType),
            amountCents: p.amountCents,
            tenderedCents: p.tenderedCents,
            changeCents: p.changeCents,
            tipCents: p.tipCents,
            commissionBpsSnapshot: p.commissionBpsSnapshot ?? pm?.commissionBps ?? 0,
            createdAt: p.createdAt,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return {
        ...shift,
        movements: [...shift.movements].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        ),
        payments: fromPayments.length > 0 ? fromPayments : [...shift.payments],
      };
    });
  }

  async loadRefunds(): Promise<RefundRecord[]> {
    await this.initialize();
    return [...this.refreshFromStorage().refunds];
  }

  async loadPaymentInfoByOrderId(): Promise<Record<string, ThermalTicketPaymentInfo>> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const pmById = new Map(state.catalog.paymentMethods.map((m) => [m.id, m]));
    const result: Record<string, ThermalTicketPaymentInfo> = {
      ...state.legacyPaymentInfoByOrderId,
    };
    const sorted = [...state.payments].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
    for (const p of sorted) {
      const pm = pmById.get(p.paymentMethodId);
      result[p.orderId] = {
        methodName: p.paymentMethodNameSnapshot ?? pm?.name ?? 'Pago',
        tenderedCents: p.tenderedCents,
        changeCents: p.changeCents,
      };
    }
    return result;
  }

  async nextOrderDisplayNumber(deviceCode: string, businessDate: string): Promise<string> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const next = (state.counters[businessDate] ?? 0) + 1;
    state.counters[businessDate] = next;
    this.persistState();
    return formatOfflineDisplayNumber(deviceCode, next);
  }

  async saveOrder(
    order: PersistedOrderRecord,
    events: readonly KitchenEvent[] = []
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const idx = state.orders.findIndex((o) => o.id === order.id);
    if (idx >= 0) {
      state.orders[idx] = order;
    } else {
      state.orders.unshift(order);
    }
    if (events.length > 0) {
      state.events.push(...events);
    }
    this.persistState();
  }

  async recordPayment(
    payment: PersistedPaymentInput,
    updatedOrder: PersistedOrderRecord
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const alreadyExists = state.payments.some(
      (p) => p.id === payment.id || p.idempotencyKey === payment.idempotencyKey
    );
    if (!alreadyExists) {
      state.payments.push(payment);
    }
    if (payment.shiftId) {
      const pm = state.catalog.paymentMethods.find((m) => m.id === payment.paymentMethodId);
      const entry: ShiftPaymentEntry = {
        id: payment.id,
        shiftId: payment.shiftId,
        orderId: payment.orderId,
        paymentMethodId: payment.paymentMethodId,
        paymentMethodName: payment.paymentMethodNameSnapshot ?? pm?.name ?? 'Pago',
        methodType: normalizeMethodType(payment.methodTypeSnapshot ?? pm?.methodType),
        amountCents: payment.amountCents,
        tenderedCents: payment.tenderedCents,
        changeCents: payment.changeCents,
        tipCents: payment.tipCents,
        commissionBpsSnapshot: payment.commissionBpsSnapshot ?? pm?.commissionBps ?? 0,
        createdAt: payment.createdAt,
      };
      state.shifts = state.shifts.map((s) =>
        s.id === payment.shiftId && !s.payments.some((ep) => ep.id === payment.id)
          ? { ...s, payments: [entry, ...s.payments] }
          : s
      );
    }

    const idx = state.orders.findIndex((o) => o.id === updatedOrder.id);
    if (idx >= 0) {
      state.orders[idx] = updatedOrder;
    } else {
      state.orders.unshift(updatedOrder);
    }
    this.persistState();
  }

  async setVariantAvailability(
    storeId: string,
    variantId: string,
    isAvailable: boolean,
    remainingQty: number | null = null
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    let updated = false;
    const nextOverrides = state.catalog.overrides.map((ov) => {
      if (ov.storeId === storeId && ov.variantId === variantId && ov.diningOptionId === null) {
        updated = true;
        return { ...ov, isAvailable, remainingQty };
      }
      return ov;
    });
    if (!updated) {
      nextOverrides.push({
        id: createUuid(),
        variantId,
        storeId,
        diningOptionId: null,
        stationId: null,
        priceCents: null,
        isAvailable,
        remainingQty,
      });
    }
    state.catalog = {
      ...state.catalog,
      overrides: nextOverrides,
    };
    this.persistState();
  }

  async saveCatalogSnapshot(catalog: TaqueriaCatalogSnapshot): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.catalog = { ...catalog };
    this.persistState();
  }

  async saveStoreSettings(
    _storeId: string,
    _organizationId: string,
    settings: PersistedStoreSettings
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      ...settings,
      onlineMenuConfig: mergeOnlineMenuConfig(
        settings.onlineMenuConfig ?? state.storeState.onlineMenuConfig,
        settings.storeProfile.organizationName
      ),
    };
    state.catalog = {
      ...state.catalog,
      organizationName: settings.storeProfile.organizationName,
      storeName: settings.storeProfile.storeName,
    };
    this.persistState();
  }

  async saveFloorRoomsAndTables(
    _storeId: string,
    rooms: readonly FloorRoom[],
    tables: readonly SeedDiningTable[]
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      floorRooms: rooms.map((r) => ({ ...r, elements: [...r.elements] })),
    };
    state.catalog = {
      ...state.catalog,
      tables: [...tables],
    };
    this.persistState();
  }

  async saveCustomers(
    _organizationId: string,
    customers: readonly SeedCustomer[]
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      customers: [...customers],
    };
    state.catalog = {
      ...state.catalog,
      customers: [...customers],
    };
    this.persistState();
  }

  async saveStaffMembers(
    _storeId: string,
    _organizationId: string,
    staff: readonly StaffMember[]
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      staffMembers: [...staff],
    };
    this.persistState();
  }

  async savePrinters(
    _storeId: string,
    printers: readonly PrinterConfig[]
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      printers: printers.map(normalizePrinterConfig),
    };
    this.persistState();
  }

  async saveTaxChargeRules(
    _storeId: string,
    rules: readonly TaxChargeRule[]
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      taxChargeRules: [...rules],
    };
    this.persistState();
  }

  async savePosPages(
    _storeId: string,
    pages: readonly PosPageConfig[]
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      posPages: [...pages],
    };
    state.catalog = {
      ...state.catalog,
      defaultPages: [...pages],
    };
    this.persistState();
  }

  async saveKdsStationAssignments(
    _storeId: string,
    assignments: Readonly<Record<string, string[]>>
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.storeState = {
      ...state.storeState,
      kdsStationAssignments: { ...assignments },
    };
    this.persistState();
  }

  async saveSharedStateBundle(bundle: PersistedSharedStateBundle): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.catalog = {
      ...bundle.catalog,
      defaultPages: [...bundle.posPages],
      customers: [...bundle.customers],
    };
    state.storeState = {
      ...bundle.settings,
      onlineMenuConfig: mergeOnlineMenuConfig(
        bundle.settings.onlineMenuConfig ?? state.storeState.onlineMenuConfig,
        bundle.settings.storeProfile.organizationName
      ),
      floorRooms: bundle.floorRooms.map((r) => ({ ...r, elements: [...r.elements] })),
      printers: bundle.printers.map(normalizePrinterConfig),
      taxChargeRules: [...bundle.taxChargeRules],
      posPages: [...bundle.posPages],
      kdsStationAssignments: { ...bundle.kdsStationAssignments },
      staffMembers: [...bundle.staffMembers],
      customers: [...bundle.customers],
    };
    this.persistState();
  }

  async saveShift(_storeId: string, shift: ShiftRecord): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const idx = state.shifts.findIndex((s) => s.id === shift.id);
    if (idx >= 0) {
      state.shifts[idx] = { ...shift };
    } else {
      state.shifts.unshift({ ...shift });
    }
    this.persistState();
  }

  async saveCashMovement(
    shiftId: string,
    movement: CashMovementRecord
  ): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.shifts = state.shifts.map((s) => {
      if (s.id !== shiftId) return s;
      if (s.movements.some((m) => m.id === movement.id)) return s;
      return { ...s, movements: [movement, ...s.movements] };
    });
    this.persistState();
  }

  async saveRefund(refund: RefundRecord, _paymentMethodId: string): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    const idx = state.refunds.findIndex((r) => r.id === refund.id);
    if (idx >= 0) {
      state.refunds[idx] = { ...refund };
    } else {
      state.refunds.unshift({ ...refund });
    }
    this.persistState();
  }

  async wipeTransactionalData(): Promise<void> {
    await this.initialize();
    const state = this.refreshFromStorage();
    state.orders = [];
    state.shifts = [];
    state.refunds = [];
    state.legacyPaymentInfoByOrderId = {};
    state.storeState = { ...state.storeState, customers: [] };
    state.catalog = { ...state.catalog, customers: [] };
    this.persistState();
  }

  async loadLocalConfig(key: string): Promise<string | null> {
    return this.readStorageItem(key);
  }

  async saveLocalConfig(key: string, valueJson: string): Promise<void> {
    this.writeStorageItem(key, valueJson);
  }
}
