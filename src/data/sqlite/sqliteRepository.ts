import * as SQLite from 'expo-sqlite';
import type { PrinterConfig } from '@/data/device-config/schemas';
import {
  buildDefaultStaffMembers,
  DEFAULT_PIN_SECURITY_SETTINGS,
  type PinSecuritySettings,
  type StaffMember,
  type StaffRole,
} from '@/domain/auth/pinAuth';
import { formatOfflineDisplayNumber } from '@/domain/kitchen/kds';
import {
  mergeOnlineMenuConfig,
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  type OnlineMenuConfig,
} from '@/domain/online-menu/onlineMenu';
import type { TaxChargeRule, TaxChargeScope } from '@/domain/pricing/taxCharges';
import type { ThermalTicketPaymentInfo } from '@/domain/printing/escpos';
import {
  computeShiftSummary,
  type CashMovementRecord,
  type CashMovementType,
  type ShiftComputedSummary,
  type ShiftPaymentEntry,
  type ShiftRecord,
} from '@/domain/shifts/shift';
import {
  clampFloorGridConfig,
  DEFAULT_FLOOR_COLS,
  DEFAULT_FLOOR_ROWS,
  normalizeTableShape,
  reconcileFloorRoomsAndTables,
  type FloorElement,
  type FloorElementType,
  type FloorRoom,
} from '@/domain/tables/floorMap';
import type {
  ComboSlot,
  ComboSlotOption,
  KdsMode,
  KitchenBatchDraft,
  KitchenEvent,
  Modifier,
  ModifierGroup,
  OrderItemDraft,
  OrderItemModifierDraft,
  PricingType,
  ProductType,
  ProductVariant,
  TaxType,
  VariantStoreOverride,
} from '@/domain/types';
import { createUuid } from '@/utils/id';
import type {
  PersistedOrderRecord,
  PersistedPaymentInput,
  PersistedSharedStateBundle,
  PersistedStoreSettings,
  PersistedStoreState,
  PosRepository,
  RefundRecord,
  StoreProfile,
} from '../repository';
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
  type TaqueriaCatalogSnapshot,
} from '../seed/taqueriaSeed';
import {
  buildDefaultStoreProfile,
  mergeStoreProfile,
  parseLegacyUiPrefsForMigration,
  SQLITE_MIGRATION_V1_SENTINEL_KEY,
  UI_PREFS_STORAGE_KEY,
} from './legacyMigration';
import {
  SQLITE_ADDITIVE_COLUMN_MIGRATIONS,
  SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS,
  SQLITE_PRODUCTS_TABLE_BODY,
  SQLITE_PRODUCTS_TABLE_COLUMNS,
  SQLITE_SYNCED_SCHEMA_STATEMENTS,
} from './schema';

const DB_NAME = 'cocina_pos_v3.db';

export interface SqliteRunResultLike {
  changes: number;
  lastInsertRowId: number;
}

export interface SqliteDatabaseAdapter {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: SQLite.SQLiteBindValue[]): Promise<SqliteRunResultLike>;
  getFirstAsync<T>(source: string, ...params: SQLite.SQLiteBindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: SQLite.SQLiteBindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

interface StoredSettingsJson {
  kdsMode?: KdsMode;
  slaWarnMin?: number;
  slaDangerMin?: number;
  storeProfile?: Partial<StoreProfile>;
  pinSecurity?: Partial<PinSecuritySettings>;
  autoPrintKitchenOnSend?: boolean;
  catalogUpdatedAt?: string | null;
  floorMapGrid?: { cols: number; rows: number };
  onlineMenuConfig?: Partial<OnlineMenuConfig>;
  seedVersion?: number;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizePinFromStorage(pinHash: string): string {
  const trimmed = pinHash.trim();
  return trimmed.startsWith('pin-') ? trimmed.slice(4) : trimmed;
}

function normalizeTileForm(raw: string | null | undefined): ProductTileForm {
  if (raw === 'CIRCLE' || raw === 'HEXAGON' || raw === 'STAR') {
    return raw;
  }
  return 'SQUARE';
}

function normalizeMethodType(
  raw: string | null | undefined
): 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER' {
  if (raw === 'CASH' || raw === 'CARD' || raw === 'TRANSFER' || raw === 'OTHER') {
    return raw;
  }
  return 'OTHER';
}

function isIndexStatement(stmt: string): boolean {
  return /^\s*CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(stmt);
}

export class SqlitePosRepository implements PosRepository {
  private db: SqliteDatabaseAdapter | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly customDb?: SqliteDatabaseAdapter) {}

  private async getDb(): Promise<SqliteDatabaseAdapter> {
    if (this.customDb) {
      return this.customDb;
    }
    if (!this.db) {
      this.db = await SQLite.openDatabaseAsync(DB_NAME);
    }
    return this.db;
  }

  private enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    if (!this.initPromise) {
      this.initPromise = this.performInitialize().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  private async performInitialize(): Promise<void> {
    const db = await this.getDb();
    // Allow synthetic payment surcharge / charge-rule order items, INSERT OR REPLACE
    // order writes, and out-of-order LAN sync payloads without strict FK rejection.
    await db.execAsync('PRAGMA foreign_keys = OFF;');

    const tableStatements = SQLITE_SYNCED_SCHEMA_STATEMENTS.filter(
      (stmt) => !isIndexStatement(stmt)
    );
    const indexStatements = SQLITE_SYNCED_SCHEMA_STATEMENTS.filter((stmt) =>
      isIndexStatement(stmt)
    );

    for (const stmt of tableStatements) {
      await db.execAsync(stmt);
    }
    for (const stmt of SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS) {
      await db.execAsync(stmt);
    }

    await this.applyAdditiveSchemaMigrations(db);
    await this.ensureProductsStarConstraint(db);

    for (const stmt of indexStatements) {
      await db.execAsync(stmt);
    }

    await this.seedIfEmpty(db);
    await this.migrateLegacyUiPrefsIfNeeded(db);
    this.initialized = true;
  }

  private async applyAdditiveSchemaMigrations(db: SqliteDatabaseAdapter): Promise<void> {
    const byTable = new Map<string, { column: string; definition: string }[]>();
    for (const mig of SQLITE_ADDITIVE_COLUMN_MIGRATIONS) {
      const list = byTable.get(mig.table) ?? [];
      list.push({ column: mig.column, definition: mig.definition });
      byTable.set(mig.table, list);
    }

    for (const [table, migrations] of byTable.entries()) {
      const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
      if (columns.length === 0) continue;
      const existing = new Set(columns.map((c) => c.name));
      for (const mig of migrations) {
        if (!existing.has(mig.column)) {
          await db.execAsync(
            `ALTER TABLE ${table} ADD COLUMN ${mig.column} ${mig.definition};`
          );
        }
      }
    }
  }

  private async ensureProductsStarConstraint(db: SqliteDatabaseAdapter): Promise<void> {
    const row = await db.getFirstAsync<{ sql: string | null }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'"
    );
    if (!row?.sql || row.sql.includes("'STAR'")) {
      return;
    }

    const colList = SQLITE_PRODUCTS_TABLE_COLUMNS.join(', ');
    await db.withTransactionAsync(async () => {
      await db.execAsync(`CREATE TABLE products_rebuild ${SQLITE_PRODUCTS_TABLE_BODY};`);
      await db.execAsync(
        `INSERT INTO products_rebuild (${colList}) SELECT ${colList} FROM products;`
      );
      await db.execAsync('DROP TABLE products;');
      await db.execAsync('ALTER TABLE products_rebuild RENAME TO products;');
    });
  }

  private async seedIfEmpty(db: SqliteDatabaseAdapter): Promise<void> {
    const existing = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM organizations WHERE deleted_at IS NULL'
    );
    if (existing && existing.count > 0) {
      return;
    }

    const seed = buildTaqueriaSeedData();
    const now = new Date().toISOString();
    const defaultProfile = buildDefaultStoreProfile(seed.organizationName, seed.storeName);
    const defaultStaff = buildDefaultStaffMembers(now);
    const reconciledFloor = reconcileFloorRoomsAndTables(
      seed.tables,
      [],
      DEFAULT_FLOOR_COLS,
      DEFAULT_FLOOR_ROWS
    );
    const seededCatalog: TaqueriaCatalogSnapshot = {
      ...seed,
      tables: reconciledFloor.tables,
    };

    const settingsPayload: StoredSettingsJson = {
      kdsMode: 'ONE_TAP',
      slaWarnMin: 8,
      slaDangerMin: 15,
      storeProfile: defaultProfile,
      pinSecurity: DEFAULT_PIN_SECURITY_SETTINGS,
      autoPrintKitchenOnSend: false,
      catalogUpdatedAt: null,
      floorMapGrid: { cols: DEFAULT_FLOOR_COLS, rows: DEFAULT_FLOOR_ROWS },
      seedVersion: 2,
    };

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'INSERT INTO organizations (id, name, default_currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        seed.organizationId,
        seed.organizationName,
        'MXN',
        now,
        now
      );

      await db.runAsync(
        'INSERT INTO stores (id, organization_id, slug, name, address, phone, settings_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        seed.storeId,
        seed.organizationId,
        null,
        seed.storeName,
        defaultProfile.address || null,
        defaultProfile.phone || null,
        JSON.stringify(settingsPayload),
        now,
        now
      );

      await db.runAsync(
        'INSERT INTO devices (id, store_id, name, device_code, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        seed.deviceId,
        seed.storeId,
        'Tablet Caja 1',
        seed.deviceCode,
        now,
        now
      );

      await this.writeStaffMembersInternal(db, seed.storeId, seed.organizationId, defaultStaff, now);
      await this.writeFloorRoomsAndTablesInternal(
        db,
        seed.storeId,
        reconciledFloor.rooms,
        reconciledFloor.tables,
        now
      );
      await this.writeCatalogInternal(db, seededCatalog, now);
      await this.writeCustomersInternal(db, seed.organizationId, seed.customers, now);
      await this.writePosPagesInternal(db, seed.storeId, seed.defaultPages, now);
    });
  }

  private async migrateLegacyUiPrefsIfNeeded(db: SqliteDatabaseAdapter): Promise<void> {
    const sentinel = await db.getFirstAsync<{ value_json: string }>(
      'SELECT value_json FROM local_device_config WHERE key = ?',
      SQLITE_MIGRATION_V1_SENTINEL_KEY
    );
    if (sentinel) {
      return;
    }

    const now = new Date().toISOString();
    const legacyRow = await db.getFirstAsync<{ value_json: string }>(
      'SELECT value_json FROM local_device_config WHERE key = ?',
      UI_PREFS_STORAGE_KEY
    );

    if (!legacyRow?.value_json) {
      await db.runAsync(
        'INSERT OR REPLACE INTO local_device_config (key, value_json, updated_at) VALUES (?, ?, ?)',
        SQLITE_MIGRATION_V1_SENTINEL_KEY,
        JSON.stringify({ migratedAt: now, source: 'fresh' }),
        now
      );
      return;
    }

    const baseCatalog = await this.readCatalogInternal(db);
    const plan = parseLegacyUiPrefsForMigration(legacyRow.value_json, baseCatalog);
    if (!plan) {
      await db.runAsync(
        'INSERT OR REPLACE INTO local_device_config (key, value_json, updated_at) VALUES (?, ?, ?)',
        SQLITE_MIGRATION_V1_SENTINEL_KEY,
        JSON.stringify({ migratedAt: now, source: 'invalid_json_skipped' }),
        now
      );
      return;
    }

    await db.withTransactionAsync(async () => {
      await this.writeSharedStateBundleInternal(db, plan.bundle, now);

      const fallbackPaymentMethodId =
        plan.bundle.catalog.paymentMethods[0]?.id ?? TAQUERIA_IDS.pmCash;

      // Migrate shifts, cash movements, and attach shift_id + snapshots to existing payments
      for (const shift of plan.shifts) {
        const shiftStoreId = shift.storeId || plan.bundle.catalog.storeId;
        await this.writeShiftInternal(db, shiftStoreId, shift, now);

        for (const mv of shift.movements) {
          await this.writeCashMovementInternal(db, shift.id, mv, now);
        }

        for (const pay of shift.payments) {
          const updateRes = await db.runAsync(
            `UPDATE payments
             SET shift_id = ?,
                 payment_method_name_snapshot = COALESCE(payment_method_name_snapshot, ?),
                 method_type_snapshot = COALESCE(method_type_snapshot, ?),
                 commission_bps_snapshot = CASE
                   WHEN commission_bps_snapshot = 0 THEN ?
                   ELSE commission_bps_snapshot
                 END,
                 updated_at = ?
             WHERE id = ?`,
            shift.id,
            pay.paymentMethodName,
            normalizeMethodType(pay.methodType),
            pay.commissionBpsSnapshot ?? 0,
            now,
            pay.id
          );

          if (updateRes.changes === 0) {
            await db.runAsync(
              `INSERT OR IGNORE INTO payments (
                id, order_id, shift_id, payment_method_id,
                payment_method_name_snapshot, method_type_snapshot, commission_bps_snapshot,
                idempotency_key, amount_cents, tendered_cents, change_cents, tip_cents,
                created_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              pay.id,
              pay.orderId,
              shift.id,
              pay.paymentMethodId || fallbackPaymentMethodId,
              pay.paymentMethodName,
              normalizeMethodType(pay.methodType),
              pay.commissionBpsSnapshot ?? 0,
              `migrated-${pay.id}`,
              pay.amountCents,
              pay.tenderedCents,
              pay.changeCents,
              pay.tipCents,
              plan.bundle.catalog.defaultUserId,
              pay.createdAt,
              pay.createdAt
            );
          }
        }
      }

      // Backfill method name snapshot for orders paid outside a shift without duplicating rows
      for (const [orderId, info] of Object.entries(plan.paymentInfoByOrderId)) {
        if (!info?.methodName) continue;
        await db.runAsync(
          `UPDATE payments
           SET payment_method_name_snapshot = ?, updated_at = ?
           WHERE order_id = ? AND payment_method_name_snapshot IS NULL AND deleted_at IS NULL`,
          info.methodName,
          now,
          orderId
        );
      }

      // Migrate refunds + refund_items
      for (const refund of plan.refunds) {
        const matchedPm =
          plan.bundle.catalog.paymentMethods.find((m) => m.methodType === refund.methodType) ??
          plan.bundle.catalog.paymentMethods[0];
        await this.writeRefundInternal(
          db,
          refund,
          matchedPm?.id ?? fallbackPaymentMethodId,
          now
        );
      }

      // Slim local_device_config['cocina_pos_ui_prefs_v1'] down to local-only UI preferences
      await db.runAsync(
        'INSERT OR REPLACE INTO local_device_config (key, value_json, updated_at) VALUES (?, ?, ?)',
        UI_PREFS_STORAGE_KEY,
        JSON.stringify(plan.slimLocalPrefs),
        now
      );

      await db.runAsync(
        'INSERT OR REPLACE INTO local_device_config (key, value_json, updated_at) VALUES (?, ?, ?)',
        SQLITE_MIGRATION_V1_SENTINEL_KEY,
        JSON.stringify({ migratedAt: now, source: 'legacy_ui_prefs' }),
        now
      );
    });
  }

  private async softDeleteMissingIds(
    db: SqliteDatabaseAdapter,
    table: string,
    scopeWhere: string,
    scopeParams: SQLite.SQLiteBindValue[],
    keepIds: ReadonlySet<string>,
    now: string
  ): Promise<void> {
    const existingRows = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM ${table} WHERE ${scopeWhere} AND deleted_at IS NULL`,
      ...scopeParams
    );
    for (const row of existingRows) {
      if (!keepIds.has(row.id)) {
        await db.runAsync(
          `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`,
          now,
          now,
          row.id
        );
      }
    }
  }

  private async writeStoreSettingsInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    organizationId: string,
    settings: PersistedStoreSettings,
    now: string
  ): Promise<void> {
    const existingStore = await db.getFirstAsync<{ settings_json: string }>(
      'SELECT settings_json FROM stores WHERE id = ?',
      storeId
    );
    const existingParsed = safeParseJson<StoredSettingsJson>(
      existingStore?.settings_json,
      {}
    );

    const nextOnlineMenuConfig = settings.onlineMenuConfig
      ? mergeOnlineMenuConfig(
          settings.onlineMenuConfig,
          settings.storeProfile.organizationName
        )
      : existingParsed.onlineMenuConfig
        ? mergeOnlineMenuConfig(
            existingParsed.onlineMenuConfig,
            settings.storeProfile.organizationName
          )
        : undefined;

    const nextSettingsJson: StoredSettingsJson = {
      ...existingParsed,
      kdsMode: settings.kdsMode,
      slaWarnMin: existingParsed.slaWarnMin ?? 8,
      slaDangerMin: existingParsed.slaDangerMin ?? 15,
      storeProfile: settings.storeProfile,
      pinSecurity: settings.pinSecurity,
      autoPrintKitchenOnSend: settings.autoPrintKitchenOnSend,
      catalogUpdatedAt: settings.catalogUpdatedAt,
      floorMapGrid: settings.floorMapGrid,
      ...(nextOnlineMenuConfig ? { onlineMenuConfig: nextOnlineMenuConfig } : {}),
      seedVersion: settings.seedVersion ?? 2,
    };

    const persistedSlug = nextOnlineMenuConfig?.slug
      ? sanitizeMenuSlug(nextOnlineMenuConfig.slug) || null
      : null;
    const persistedWhatsappPhone = nextOnlineMenuConfig?.whatsappPhone
      ? sanitizeWhatsappPhone(nextOnlineMenuConfig.whatsappPhone) || null
      : null;

    await db.runAsync(
      'UPDATE organizations SET name = ?, updated_at = ? WHERE id = ?',
      settings.storeProfile.organizationName,
      now,
      organizationId
    );

    await db.runAsync(
      `UPDATE stores
       SET name = ?, address = ?, phone = ?, slug = ?, whatsapp_phone = ?, settings_json = ?, updated_at = ?
       WHERE id = ?`,
      settings.storeProfile.storeName,
      settings.storeProfile.address || null,
      settings.storeProfile.phone || null,
      persistedSlug,
      persistedWhatsappPhone,
      JSON.stringify(nextSettingsJson),
      now,
      storeId
    );
  }

  private async writeFloorRoomsAndTablesInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    rooms: readonly FloorRoom[],
    tables: readonly SeedDiningTable[],
    now: string
  ): Promise<void> {
    const roomIds = new Set(rooms.map((r) => r.id));
    await this.softDeleteMissingIds(db, 'floor_rooms', 'store_id = ?', [storeId], roomIds, now);

    const activeElementIds = new Set<string>();
    for (const room of rooms) {
      await db.runAsync(
        `INSERT OR REPLACE INTO floor_rooms (
          id, store_id, name, sort_order, cols, rows,
          background_color, background_image_uri, background_opacity,
          table_overlay_opacity, background_fit, canvas_aspect_ratio,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        room.id,
        storeId,
        room.name,
        room.sortOrder,
        room.cols,
        room.rows,
        room.backgroundColor ?? null,
        room.backgroundImageUri ?? null,
        room.backgroundOpacity ?? null,
        room.tableOverlayOpacity ?? null,
        room.backgroundFit ?? null,
        room.canvasAspectRatio ?? null,
        now,
        now
      );

      for (const el of room.elements) {
        activeElementIds.add(el.id);
        await db.runAsync(
          `INSERT OR REPLACE INTO floor_elements (
            id, room_id, element_type, label, x, y, span_w, span_h,
            rotation_deg, color, canvas_x, canvas_y, canvas_w, canvas_h,
            created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
          el.id,
          room.id,
          el.type,
          el.label ?? null,
          el.x,
          el.y,
          el.spanW,
          el.spanH,
          el.rotationDeg ?? 0,
          el.color ?? null,
          el.canvasX ?? null,
          el.canvasY ?? null,
          el.canvasW ?? null,
          el.canvasH ?? null,
          now,
          now
        );
      }
    }

    const existingElements = await db.getAllAsync<{ id: string }>(
      `SELECT fe.id
       FROM floor_elements fe
       INNER JOIN floor_rooms fr ON fr.id = fe.room_id
       WHERE fr.store_id = ? AND fe.deleted_at IS NULL`,
      storeId
    );
    for (const row of existingElements) {
      if (!activeElementIds.has(row.id)) {
        await db.runAsync(
          'UPDATE floor_elements SET deleted_at = ?, updated_at = ? WHERE id = ?',
          now,
          now,
          row.id
        );
      }
    }

    const tableIds = new Set(tables.map((t) => t.id));
    await this.softDeleteMissingIds(db, 'dining_tables', 'store_id = ?', [storeId], tableIds, now);

    for (const tbl of tables) {
      await db.runAsync(
        `INSERT OR REPLACE INTO dining_tables (
          id, store_id, room_id, zone, name, capacity, sort_order,
          color, shape, grid_x, grid_y, span_w, span_h, rotation_deg,
          canvas_x, canvas_y, canvas_w, canvas_h,
          is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
        tbl.id,
        tbl.storeId || storeId,
        tbl.roomId ?? null,
        tbl.zone,
        tbl.name,
        tbl.capacity,
        tbl.sortOrder,
        tbl.color ?? null,
        normalizeTableShape(tbl.shape),
        tbl.gridX ?? null,
        tbl.gridY ?? null,
        tbl.spanW ?? null,
        tbl.spanH ?? null,
        tbl.rotationDeg ?? 0,
        tbl.canvasX ?? null,
        tbl.canvasY ?? null,
        tbl.canvasW ?? null,
        tbl.canvasH ?? null,
        now,
        now
      );
    }
  }

  private async writeCatalogInternal(
    db: SqliteDatabaseAdapter,
    catalog: TaqueriaCatalogSnapshot,
    now: string
  ): Promise<void> {
    await db.runAsync(
      'UPDATE organizations SET name = ?, updated_at = ? WHERE id = ?',
      catalog.organizationName,
      now,
      catalog.organizationId
    );
    await db.runAsync(
      'UPDATE stores SET name = ?, updated_at = ? WHERE id = ?',
      catalog.storeName,
      now,
      catalog.storeId
    );

    // Stations
    await this.softDeleteMissingIds(
      db,
      'stations',
      'store_id = ?',
      [catalog.storeId],
      new Set(catalog.stations.map((s) => s.id)),
      now
    );
    for (const st of catalog.stations) {
      await db.runAsync(
        `INSERT OR REPLACE INTO stations (
          id, store_id, name, color, sort_order, is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
        st.id,
        st.storeId || catalog.storeId,
        st.name,
        st.color,
        st.sortOrder,
        now,
        now
      );
    }

    // Categories
    await this.softDeleteMissingIds(
      db,
      'categories',
      'organization_id = ?',
      [catalog.organizationId],
      new Set(catalog.categories.map((c) => c.id)),
      now
    );
    for (const cat of catalog.categories) {
      await db.runAsync(
        `INSERT OR REPLACE INTO categories (
          id, organization_id, name, color, image_url, sort_order, is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
        cat.id,
        cat.organizationId || catalog.organizationId,
        cat.name,
        cat.color,
        cat.imageUrl ?? null,
        cat.sortOrder,
        now,
        now
      );
    }

    // Dining options
    await this.softDeleteMissingIds(
      db,
      'dining_options',
      'store_id = ?',
      [catalog.storeId],
      new Set(catalog.diningOptions.map((d) => d.id)),
      now
    );
    for (const opt of catalog.diningOptions) {
      await db.runAsync(
        `INSERT OR REPLACE INTO dining_options (
          id, store_id, name, code, is_default, sort_order, is_active,
          price_markup_bps, commission_bps, fixed_fee_cents, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        opt.id,
        opt.storeId || catalog.storeId,
        opt.name,
        opt.code,
        opt.isDefault ? 1 : 0,
        opt.sortOrder,
        opt.isActive === false ? 0 : 1,
        opt.priceMarkupBps ?? 0,
        opt.commissionBps ?? 0,
        opt.fixedFeeCents ?? 0,
        now,
        now
      );
    }

    // Payment methods
    await this.softDeleteMissingIds(
      db,
      'payment_methods',
      'store_id = ?',
      [catalog.storeId],
      new Set(catalog.paymentMethods.map((m) => m.id)),
      now
    );
    for (const pm of catalog.paymentMethods) {
      await db.runAsync(
        `INSERT OR REPLACE INTO payment_methods (
          id, store_id, name, method_type, opens_cash_drawer,
          commission_bps, surcharge_bps, pass_fee_to_customer,
          sort_order, is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        pm.id,
        pm.storeId || catalog.storeId,
        pm.name,
        pm.methodType,
        pm.opensCashDrawer ? 1 : 0,
        pm.commissionBps ?? 0,
        pm.surchargeBps ?? 0,
        pm.passFeeToCustomer ? 1 : 0,
        pm.sortOrder,
        pm.isActive === false ? 0 : 1,
        now,
        now
      );
    }

    // Dining tables
    await this.softDeleteMissingIds(
      db,
      'dining_tables',
      'store_id = ?',
      [catalog.storeId],
      new Set(catalog.tables.map((t) => t.id)),
      now
    );
    for (const tbl of catalog.tables) {
      await db.runAsync(
        `INSERT OR REPLACE INTO dining_tables (
          id, store_id, room_id, zone, name, capacity, sort_order,
          color, shape, grid_x, grid_y, span_w, span_h, rotation_deg,
          canvas_x, canvas_y, canvas_w, canvas_h,
          is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
        tbl.id,
        tbl.storeId || catalog.storeId,
        tbl.roomId ?? null,
        tbl.zone,
        tbl.name,
        tbl.capacity,
        tbl.sortOrder,
        tbl.color ?? null,
        normalizeTableShape(tbl.shape),
        tbl.gridX ?? null,
        tbl.gridY ?? null,
        tbl.spanW ?? null,
        tbl.spanH ?? null,
        tbl.rotationDeg ?? 0,
        tbl.canvasX ?? null,
        tbl.canvasY ?? null,
        tbl.canvasW ?? null,
        tbl.canvasH ?? null,
        now,
        now
      );
    }

    // Products
    await this.softDeleteMissingIds(
      db,
      'products',
      'organization_id = ?',
      [catalog.organizationId],
      new Set(catalog.products.map((m) => m.product.id)),
      now
    );
    for (const meta of catalog.products) {
      const p = meta.product;
      const cleanGallery = Array.isArray(meta.galleryUrls)
        ? meta.galleryUrls.map((u) => u.trim()).filter(Boolean).slice(0, 5)
        : [];
      await db.runAsync(
        `INSERT OR REPLACE INTO products (
          id, organization_id, category_id, name, product_type, prep_minutes,
          sell_standalone, tile_form, tile_color, image_url, gallery_urls_json, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        p.id,
        p.organizationId || catalog.organizationId,
        p.categoryId,
        p.name,
        p.productType,
        p.prepMinutes,
        p.sellStandalone ? 1 : 0,
        normalizeTileForm(meta.tileForm),
        meta.tileColor,
        meta.imageUrl ?? null,
        cleanGallery.length > 0 ? JSON.stringify(cleanGallery) : null,
        now,
        now
      );
    }

    // Variants
    await this.softDeleteMissingIds(
      db,
      'product_variants',
      '1 = 1',
      [],
      new Set(catalog.variants.map((v) => v.id)),
      now
    );
    for (const v of catalog.variants) {
      await db.runAsync(
        `INSERT OR REPLACE INTO product_variants (
          id, product_id, sku, option1_value, option2_value, pricing_type,
          default_price_cents, cost_cents, is_default, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        v.id,
        v.productId,
        v.sku,
        v.option1Value,
        v.option2Value,
        v.pricingType,
        v.defaultPriceCents,
        v.costCents,
        v.isDefault ? 1 : 0,
        now,
        now
      );
    }

    // Variant store overrides
    await this.softDeleteMissingIds(
      db,
      'variant_store_overrides',
      'store_id = ?',
      [catalog.storeId],
      new Set(catalog.overrides.map((o) => o.id)),
      now
    );
    for (const ov of catalog.overrides) {
      await db.runAsync(
        `INSERT OR REPLACE INTO variant_store_overrides (
          id, variant_id, store_id, dining_option_id, station_id, price_cents,
          is_available, remaining_qty, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        ov.id,
        ov.variantId,
        ov.storeId || catalog.storeId,
        ov.diningOptionId,
        ov.stationId,
        ov.priceCents,
        ov.isAvailable ? 1 : 0,
        ov.remainingQty,
        now,
        now
      );
    }

    // Modifier groups
    await this.softDeleteMissingIds(
      db,
      'modifier_groups',
      'organization_id = ?',
      [catalog.organizationId],
      new Set(catalog.modifierGroups.map((g) => g.id)),
      now
    );
    for (const grp of catalog.modifierGroups) {
      await db.runAsync(
        `INSERT OR REPLACE INTO modifier_groups (
          id, organization_id, name, min_select, max_select, is_required,
          sort_order, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        grp.id,
        grp.organizationId || catalog.organizationId,
        grp.name,
        grp.minSelect,
        grp.maxSelect,
        grp.isRequired ? 1 : 0,
        grp.sortOrder,
        now,
        now
      );
    }

    // Modifiers
    await this.softDeleteMissingIds(
      db,
      'modifiers',
      '1 = 1',
      [],
      new Set(catalog.modifiers.map((m) => m.id)),
      now
    );
    for (const m of catalog.modifiers) {
      await db.runAsync(
        `INSERT OR REPLACE INTO modifiers (
          id, group_id, name, price_delta_cents, cost_delta_cents,
          is_allergy, is_default, is_available, triggers_group_id,
          icon_name, image_url, sort_order, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        m.id,
        m.groupId,
        m.name,
        m.priceDeltaCents,
        m.costDeltaCents,
        m.isAllergy ? 1 : 0,
        m.isDefault ? 1 : 0,
        m.isAvailable ? 1 : 0,
        m.triggersGroupId,
        m.iconName ?? null,
        m.imageUrl ?? null,
        m.sortOrder,
        now,
        now
      );
    }

    // Product modifier groups (replace cleanly so regenerated link IDs never hit unique index)
    await db.runAsync('DELETE FROM product_modifier_groups');
    for (const link of catalog.productModifierGroups) {
      await db.runAsync(
        `INSERT OR REPLACE INTO product_modifier_groups (
          id, product_id, modifier_group_id, sort_order, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        link.id,
        link.productId,
        link.modifierGroupId,
        link.sortOrder,
        now,
        now
      );
    }

    // Combo slots
    await this.softDeleteMissingIds(
      db,
      'combo_slots',
      '1 = 1',
      [],
      new Set(catalog.comboSlots.map((s) => s.id)),
      now
    );
    for (const slot of catalog.comboSlots) {
      await db.runAsync(
        `INSERT OR REPLACE INTO combo_slots (
          id, combo_product_id, name, required_qty, allow_group_identical,
          sort_order, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        slot.id,
        slot.comboProductId,
        slot.name,
        slot.requiredQty,
        slot.allowGroupIdentical ? 1 : 0,
        slot.sortOrder,
        now,
        now
      );
    }

    // Combo slot options
    await this.softDeleteMissingIds(
      db,
      'combo_slot_options',
      '1 = 1',
      [],
      new Set(catalog.comboSlotOptions.map((o) => o.id)),
      now
    );
    for (const opt of catalog.comboSlotOptions) {
      await db.runAsync(
        `INSERT OR REPLACE INTO combo_slot_options (
          id, slot_id, variant_id, price_delta_cents, is_default,
          sort_order, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        opt.id,
        opt.slotId,
        opt.variantId,
        opt.priceDeltaCents,
        opt.isDefault ? 1 : 0,
        opt.sortOrder,
        now,
        now
      );
    }
  }

  private async writeCustomersInternal(
    db: SqliteDatabaseAdapter,
    organizationId: string,
    customers: readonly SeedCustomer[],
    now: string
  ): Promise<void> {
    await this.softDeleteMissingIds(
      db,
      'customers',
      'organization_id = ?',
      [organizationId],
      new Set(customers.map((c) => c.id)),
      now
    );
    for (const cust of customers) {
      await db.runAsync(
        `INSERT OR REPLACE INTO customers (
          id, organization_id, name, phone, default_address, notes, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        cust.id,
        cust.organizationId || organizationId,
        cust.name,
        cust.phone,
        cust.defaultAddress,
        cust.notes,
        now,
        now
      );
    }
  }

  private async writeStaffMembersInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    organizationId: string,
    staff: readonly StaffMember[],
    now: string
  ): Promise<void> {
    await this.softDeleteMissingIds(
      db,
      'users',
      'organization_id = ?',
      [organizationId],
      new Set(staff.map((m) => m.id)),
      now
    );

    // Replace store memberships cleanly to avoid active unique index collisions
    await db.runAsync('DELETE FROM user_store_memberships WHERE store_id = ?', storeId);

    for (const member of staff) {
      const updatedAt = member.updatedAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO users (
          id, organization_id, name, pin_hash, is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
        member.id,
        organizationId,
        member.name,
        member.pin,
        member.isActive ? 1 : 0,
        updatedAt,
        updatedAt
      );

      await db.runAsync(
        `INSERT OR REPLACE INTO user_store_memberships (
          id, user_id, store_id, role, permissions_json, is_active, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, '{}', ?, ?, ?, NULL)`,
        `mem-${storeId}-${member.id}`,
        member.id,
        storeId,
        member.role,
        member.isActive ? 1 : 0,
        updatedAt,
        updatedAt
      );
    }
  }

  private async writePrintersInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    printers: readonly PrinterConfig[],
    now: string
  ): Promise<void> {
    await this.softDeleteMissingIds(
      db,
      'printers',
      'store_id = ?',
      [storeId],
      new Set(printers.map((p) => p.id)),
      now
    );
    for (const p of printers) {
      const scope = p.printerScope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED';
      const ownerDeviceCode =
        scope === 'LOCAL_ONLY' ? (p.ownerDeviceCode?.trim() || null) : null;
      await db.runAsync(
        `INSERT OR REPLACE INTO printers (
          id, store_id, name, model_id, model_name, driver_protocol, connection_type,
          printer_scope, owner_device_code,
          address, port, paper_width_mm, auto_cut, feed_lines, prints_receipts,
          prints_kitchen, auto_print_receipts, print_single_item_per_ticket,
          group_identical_kitchen_items, opens_cash_drawer, station_ids_json,
          is_enabled, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        p.id,
        storeId,
        p.name,
        p.modelId ?? null,
        p.modelName ?? null,
        p.driverProtocol ?? 'ESC_POS',
        p.connectionType,
        scope,
        ownerDeviceCode,
        p.address,
        p.port,
        p.paperWidthMm,
        p.autoCut === false ? 0 : 1,
        p.feedLines ?? 3,
        p.printsReceipts ? 1 : 0,
        p.printsKitchen ? 1 : 0,
        p.autoPrintReceipts ? 1 : 0,
        p.printSingleItemPerTicket ? 1 : 0,
        p.groupIdenticalKitchenItems === false ? 0 : 1,
        p.opensCashDrawer ? 1 : 0,
        JSON.stringify(p.stationIds ?? []),
        p.isEnabled ? 1 : 0,
        now,
        now
      );
    }
  }

  private async writeTaxChargeRulesInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    rules: readonly TaxChargeRule[],
    now: string
  ): Promise<void> {
    await this.softDeleteMissingIds(
      db,
      'tax_charge_rules',
      'store_id = ?',
      [storeId],
      new Set(rules.map((r) => r.id)),
      now
    );
    for (let idx = 0; idx < rules.length; idx += 1) {
      const r = rules[idx];
      await db.runAsync(
        `INSERT OR REPLACE INTO tax_charge_rules (
          id, store_id, name, rate_bps, tax_type, is_active, scope,
          category_ids_json, product_ids_json, excluded_category_ids_json,
          excluded_product_ids_json, payment_method_ids_json, dining_option_ids_json,
          sort_order, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        r.id,
        storeId,
        r.name,
        r.rateBps,
        r.taxType,
        r.isActive ? 1 : 0,
        r.scope,
        JSON.stringify(r.categoryIds ?? []),
        JSON.stringify(r.productIds ?? []),
        JSON.stringify(r.excludedCategoryIds ?? []),
        JSON.stringify(r.excludedProductIds ?? []),
        JSON.stringify(r.paymentMethodIds ?? []),
        JSON.stringify(r.diningOptionIds ?? []),
        idx + 1,
        now,
        now
      );
    }
  }

  private async writePosPagesInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    pages: readonly PosPageConfig[],
    now: string
  ): Promise<void> {
    await this.softDeleteMissingIds(
      db,
      'pos_pages',
      'store_id = ?',
      [storeId],
      new Set(pages.map((p) => p.id)),
      now
    );
    for (let idx = 0; idx < pages.length; idx += 1) {
      const page = pages[idx];
      await db.runAsync(
        `INSERT OR REPLACE INTO pos_pages (
          id, store_id, name, columns, rows, sort_order, slots_json, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        page.id,
        storeId,
        page.name,
        page.columns,
        page.rows,
        idx + 1,
        JSON.stringify(page.slots ?? {}),
        now,
        now
      );
    }
  }

  private async writeKdsStationAssignmentsInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    assignments: Readonly<Record<string, string[]>>,
    now: string
  ): Promise<void> {
    await db.runAsync('DELETE FROM kds_station_assignments WHERE store_id = ?', storeId);
    for (const [deviceCode, stationIds] of Object.entries(assignments)) {
      const cleanCode = deviceCode.trim();
      if (!cleanCode) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO kds_station_assignments (
          id, store_id, device_code, station_ids_json, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        `kds-${storeId}-${cleanCode}`,
        storeId,
        cleanCode,
        JSON.stringify([...new Set(stationIds)]),
        now,
        now
      );
    }
  }

  private async writeSharedStateBundleInternal(
    db: SqliteDatabaseAdapter,
    bundle: PersistedSharedStateBundle,
    now: string
  ): Promise<void> {
    const { storeId, organizationId } = bundle.catalog;
    await this.writeStoreSettingsInternal(db, storeId, organizationId, bundle.settings, now);
    await this.writeFloorRoomsAndTablesInternal(
      db,
      storeId,
      bundle.floorRooms,
      bundle.catalog.tables,
      now
    );
    await this.writeCatalogInternal(db, bundle.catalog, now);
    await this.writeCustomersInternal(db, organizationId, bundle.customers, now);
    await this.writeStaffMembersInternal(db, storeId, organizationId, bundle.staffMembers, now);
    await this.writePrintersInternal(db, storeId, bundle.printers, now);
    await this.writeTaxChargeRulesInternal(db, storeId, bundle.taxChargeRules, now);
    await this.writePosPagesInternal(db, storeId, bundle.posPages, now);
    await this.writeKdsStationAssignmentsInternal(db, storeId, bundle.kdsStationAssignments, now);
  }

  private async writeShiftInternal(
    db: SqliteDatabaseAdapter,
    storeId: string,
    shift: ShiftRecord,
    now: string
  ): Promise<void> {
    const summary =
      shift.closedSummary ??
      computeShiftSummary({
        openingCashCents: shift.openingCashCents,
        movements: shift.movements,
        payments: shift.payments,
        countedCashCents: shift.countedCashCents,
      });

    const openedUser = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM users WHERE name = ? AND deleted_at IS NULL',
      shift.openedByName
    );
    const closedUser = shift.closedByName
      ? await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM users WHERE name = ? AND deleted_at IS NULL',
          shift.closedByName
        )
      : null;

    await db.runAsync(
      `INSERT OR REPLACE INTO shifts (
        id, store_id, device_id, opened_by, opened_by_name, closed_by, closed_by_name,
        opening_cash_cents, cash_payments_cents, cash_refunds_cents,
        paid_in_cents, paid_out_cents, expected_cash_cents, counted_cash_cents,
        gross_sales_cents, discounts_cents, refunds_cents, net_sales_cents, tips_cents,
        status, closing_notes, closed_summary_json, opened_at, closed_at,
        created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      shift.id,
      storeId || shift.storeId || TAQUERIA_IDS.store,
      TAQUERIA_IDS.device,
      openedUser?.id ?? TAQUERIA_IDS.userOwner,
      shift.openedByName,
      closedUser?.id ?? null,
      shift.closedByName,
      shift.openingCashCents,
      summary.cashSalesCents,
      0,
      summary.payInCents,
      summary.payOutCents,
      summary.expectedCashCents,
      shift.countedCashCents,
      summary.totalSalesCents,
      0,
      0,
      summary.totalSalesCents,
      summary.totalTipsCents,
      shift.status,
      shift.closingNotes,
      shift.closedSummary ? JSON.stringify(shift.closedSummary) : null,
      shift.openedAt,
      shift.closedAt,
      shift.openedAt,
      now
    );
  }

  private async writeCashMovementInternal(
    db: SqliteDatabaseAdapter,
    shiftId: string,
    movement: CashMovementRecord,
    now: string
  ): Promise<void> {
    await db.runAsync(
      `INSERT OR REPLACE INTO cash_movements (
        id, shift_id, type, amount_cents, reason, actor_name, created_by, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      movement.id,
      shiftId,
      movement.type,
      movement.amountCents,
      movement.reason,
      movement.actorName,
      TAQUERIA_IDS.userOwner,
      movement.createdAt,
      now
    );
  }

  private async writeRefundInternal(
    db: SqliteDatabaseAdapter,
    refund: RefundRecord,
    paymentMethodId: string,
    now: string
  ): Promise<void> {
    await db.runAsync(
      `INSERT OR REPLACE INTO refunds (
        id, order_id, shift_id, original_payment_id, payment_method_id,
        order_display_number, method_type, total_refund_cents, reason,
        restock_inventory, created_by, created_at, updated_at, deleted_at
      ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL)`,
      refund.id,
      refund.orderId,
      paymentMethodId || TAQUERIA_IDS.pmCash,
      refund.orderDisplayNumber,
      normalizeMethodType(refund.methodType),
      refund.amountCents,
      refund.reason,
      TAQUERIA_IDS.userOwner,
      refund.createdAt,
      now
    );

    await db.runAsync('DELETE FROM refund_items WHERE refund_id = ?', refund.id);
    for (const itemId of refund.itemIds) {
      await db.runAsync(
        `INSERT OR REPLACE INTO refund_items (
          id, refund_id, order_item_id, quantity, refund_amount_cents, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, 1, 0, ?, ?, NULL)`,
        `${refund.id}:${itemId}`,
        refund.id,
        itemId,
        refund.createdAt,
        now
      );
    }
  }

  private async writeOrderInternal(
    db: SqliteDatabaseAdapter,
    order: PersistedOrderRecord,
    events: readonly KitchenEvent[],
    now: string
  ): Promise<void> {
    if (order.customerId && order.customerNameSnapshot) {
      const orgRow = await db.getFirstAsync<{ organization_id: string }>(
        'SELECT organization_id FROM stores WHERE id = ?',
        order.storeId
      );
      if (orgRow) {
        await db.runAsync(
          `INSERT OR IGNORE INTO customers (id, organization_id, name, phone, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          order.customerId,
          orgRow.organization_id,
          order.customerNameSnapshot,
          order.customerPhoneSnapshot ?? null,
          now,
          now
        );
      }
    }

    await db.runAsync(
      `INSERT OR REPLACE INTO orders (
        id, store_id, device_id, business_date, display_number, source, approval_status,
        status, dining_option_id, table_id, customer_id, customer_phone_snapshot,
        order_name, subtotal_cents, discount_cents,
        tax_cents, tip_cents, total_cents, notes, created_by, closed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      order.id,
      order.storeId,
      order.deviceId,
      order.businessDate,
      order.displayNumber,
      order.source,
      order.approvalStatus,
      order.status,
      order.diningOptionId,
      order.tableId,
      order.customerId ?? null,
      order.customerPhoneSnapshot ?? null,
      order.orderName,
      order.subtotalCents,
      order.discountCents,
      order.taxCents,
      order.tipCents,
      order.totalCents,
      order.notes,
      order.createdBy,
      order.closedAt,
      order.createdAt,
      order.updatedAt
    );

    for (const batch of order.batches) {
      await db.runAsync(
        `INSERT OR REPLACE INTO kitchen_batches (
          id, order_id, batch_number, sent_by, sent_at, recall_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        batch.id,
        batch.orderId,
        batch.batchNumber,
        batch.sentBy || null,
        batch.sentAt,
        batch.recallCount,
        batch.sentAt,
        now
      );
    }

    // Replace order items cleanly so removed draft items do not reappear after restart
    await db.runAsync(
      `DELETE FROM order_item_modifiers
       WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
      order.id
    );
    await db.runAsync('DELETE FROM order_items WHERE order_id = ?', order.id);

    const sortedItems = [...order.items].sort((a, b) => {
      if (a.parentItemId === null && b.parentItemId !== null) return -1;
      if (a.parentItemId !== null && b.parentItemId === null) return 1;
      return 0;
    });

    for (const item of sortedItems) {
      await db.runAsync(
        `INSERT OR REPLACE INTO order_items (
          id, order_id, kitchen_batch_id, parent_item_id, combo_slot_id, product_id, variant_id,
          station_id, product_name_snapshot, variant_name_snapshot, seat_number, course_number,
          quantity, unit_price_cents, allocated_price_cents, unit_cost_cents, discount_cents,
          tax_cents, total_cents, prep_status, fire_at, started_at, ready_at, served_at, notes,
          has_allergy, void_reason, voided_by, voided_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id,
        item.orderId,
        item.kitchenBatchId,
        item.parentItemId,
        item.comboSlotId,
        item.productId,
        item.variantId,
        item.stationId,
        item.productNameSnapshot,
        item.variantNameSnapshot,
        item.seatNumber,
        item.courseNumber,
        item.quantity,
        item.unitPriceCents,
        item.allocatedPriceCents,
        item.unitCostCents,
        item.discountCents,
        item.taxCents,
        item.totalCents,
        item.prepStatus,
        item.fireAt,
        item.startedAt,
        item.readyAt,
        item.servedAt,
        item.notes,
        item.hasAllergy ? 1 : 0,
        item.voidReason,
        item.voidedBy,
        item.voidedAt,
        now,
        now
      );

      const sortedMods = [...item.modifiers].sort((a, b) => {
        if (a.parentItemModifierId === null && b.parentItemModifierId !== null) return -1;
        if (a.parentItemModifierId !== null && b.parentItemModifierId === null) return 1;
        return 0;
      });

      for (const mod of sortedMods) {
        await db.runAsync(
          `INSERT OR REPLACE INTO order_item_modifiers (
            id, order_item_id, parent_item_modifier_id, modifier_id, group_name_snapshot,
            modifier_name_snapshot, quantity, unit_price_delta_cents, total_price_delta_cents,
            cost_delta_cents, is_allergy, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          mod.id,
          mod.orderItemId,
          mod.parentItemModifierId,
          mod.modifierId || null,
          mod.groupNameSnapshot,
          mod.modifierNameSnapshot,
          mod.quantity,
          mod.unitPriceDeltaCents,
          mod.totalPriceDeltaCents,
          mod.costDeltaCents,
          mod.isAllergy ? 1 : 0,
          now,
          now
        );
      }
    }

    for (const evt of events) {
      await db.runAsync(
        `INSERT OR IGNORE INTO kitchen_events (
          id, store_id, order_id, order_item_id, kitchen_batch_id, station_id,
          event_type, actor_user_id, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        evt.id,
        evt.storeId,
        evt.orderId,
        evt.orderItemId,
        evt.kitchenBatchId,
        evt.stationId,
        evt.eventType,
        evt.actorUserId,
        evt.metadataJson,
        evt.createdAt
      );
    }
  }

  private async readCatalogInternal(db: SqliteDatabaseAdapter): Promise<TaqueriaCatalogSnapshot> {
    const seedFallback = buildTaqueriaSeedData();

    const orgRow = await db.getFirstAsync<{ id: string; name: string }>(
      'SELECT id, name FROM organizations WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1'
    );
    const storeRow = await db.getFirstAsync<{ id: string; organization_id: string; name: string }>(
      'SELECT id, organization_id, name FROM stores WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1'
    );
    const deviceRow = await db.getFirstAsync<{ id: string; device_code: string }>(
      'SELECT id, device_code FROM devices WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1'
    );
    const defaultUserRow = await db.getFirstAsync<{ id: string; name: string }>(
      `SELECT u.id, u.name
       FROM users u
       LEFT JOIN user_store_memberships m ON m.user_id = u.id AND m.deleted_at IS NULL
       WHERE u.deleted_at IS NULL AND u.is_active = 1
       ORDER BY CASE WHEN m.role = 'OWNER' THEN 0 ELSE 1 END, u.created_at ASC
       LIMIT 1`
    );

    const organizationId = orgRow?.id ?? seedFallback.organizationId;
    const organizationName = orgRow?.name ?? seedFallback.organizationName;
    const storeId = storeRow?.id ?? seedFallback.storeId;
    const storeName = storeRow?.name ?? seedFallback.storeName;
    const deviceId = deviceRow?.id ?? seedFallback.deviceId;
    const deviceCode = deviceRow?.device_code ?? seedFallback.deviceCode;
    const defaultUserId = defaultUserRow?.id ?? seedFallback.defaultUserId;
    const defaultUserName = defaultUserRow?.name ?? seedFallback.defaultUserName;

    const stationRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      name: string;
      color: string;
      sort_order: number;
    }>(
      'SELECT id, store_id, name, color, sort_order FROM stations WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );

    const categoryRows = await db.getAllAsync<{
      id: string;
      organization_id: string;
      name: string;
      color: string;
      image_url: string | null;
      sort_order: number;
    }>(
      'SELECT id, organization_id, name, color, image_url, sort_order FROM categories WHERE organization_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      organizationId
    );

    const diningOptionRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      name: string;
      code: 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';
      is_default: number;
      sort_order: number;
      is_active: number;
      price_markup_bps: number;
      commission_bps: number;
      fixed_fee_cents: number;
    }>(
      'SELECT * FROM dining_options WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );

    const paymentMethodRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      name: string;
      method_type: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
      opens_cash_drawer: number;
      commission_bps: number;
      surcharge_bps: number;
      pass_fee_to_customer: number;
      sort_order: number;
      is_active: number;
    }>(
      'SELECT * FROM payment_methods WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );

    const tableRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      room_id: string | null;
      zone: string;
      name: string;
      capacity: number;
      sort_order: number;
      color: string | null;
      shape: string | null;
      grid_x: number | null;
      grid_y: number | null;
      span_w: number | null;
      span_h: number | null;
      rotation_deg: number | null;
      canvas_x: number | null;
      canvas_y: number | null;
      canvas_w: number | null;
      canvas_h: number | null;
    }>(
      'SELECT * FROM dining_tables WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );

    const productRows = await db.getAllAsync<{
      id: string;
      organization_id: string;
      category_id: string | null;
      name: string;
      product_type: ProductType;
      prep_minutes: number;
      sell_standalone: number;
      tile_form: string;
      tile_color: string;
      image_url: string | null;
      gallery_urls_json: string | null;
    }>(
      'SELECT id, organization_id, category_id, name, product_type, prep_minutes, sell_standalone, tile_form, tile_color, image_url, gallery_urls_json FROM products WHERE organization_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
      organizationId
    );

    const variantRows = await db.getAllAsync<{
      id: string;
      product_id: string;
      sku: string | null;
      option1_value: string | null;
      option2_value: string | null;
      pricing_type: PricingType;
      default_price_cents: number;
      cost_cents: number;
      is_default: number;
    }>('SELECT * FROM product_variants WHERE deleted_at IS NULL ORDER BY created_at ASC');

    const overrideRows = await db.getAllAsync<{
      id: string;
      variant_id: string;
      store_id: string;
      dining_option_id: string | null;
      station_id: string | null;
      price_cents: number | null;
      is_available: number;
      remaining_qty: number | null;
    }>(
      'SELECT * FROM variant_store_overrides WHERE store_id = ? AND deleted_at IS NULL',
      storeId
    );

    const modGroupRows = await db.getAllAsync<{
      id: string;
      organization_id: string;
      name: string;
      min_select: number;
      max_select: number;
      is_required: number;
      sort_order: number;
    }>(
      'SELECT * FROM modifier_groups WHERE organization_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      organizationId
    );

    const modRows = await db.getAllAsync<{
      id: string;
      group_id: string;
      name: string;
      price_delta_cents: number;
      cost_delta_cents: number;
      is_allergy: number;
      is_default: number;
      is_available: number;
      triggers_group_id: string | null;
      icon_name: string | null;
      image_url: string | null;
      sort_order: number;
    }>('SELECT * FROM modifiers WHERE deleted_at IS NULL ORDER BY sort_order ASC');

    const pmgRows = await db.getAllAsync<{
      id: string;
      product_id: string;
      modifier_group_id: string;
      sort_order: number;
    }>(
      'SELECT id, product_id, modifier_group_id, sort_order FROM product_modifier_groups WHERE deleted_at IS NULL ORDER BY sort_order ASC'
    );

    const comboSlotRows = await db.getAllAsync<{
      id: string;
      combo_product_id: string;
      name: string;
      required_qty: number;
      allow_group_identical: number;
      sort_order: number;
    }>('SELECT * FROM combo_slots WHERE deleted_at IS NULL ORDER BY sort_order ASC');

    const comboSlotOptionRows = await db.getAllAsync<{
      id: string;
      slot_id: string;
      variant_id: string;
      price_delta_cents: number;
      is_default: number;
      sort_order: number;
    }>('SELECT * FROM combo_slot_options WHERE deleted_at IS NULL ORDER BY sort_order ASC');

    const pageRows = await db.getAllAsync<{
      id: string;
      name: string;
      columns: number;
      rows: number;
      slots_json: string;
    }>(
      'SELECT id, name, columns, rows, slots_json FROM pos_pages WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );

    const customerRows = await db.getAllAsync<{
      id: string;
      organization_id: string;
      name: string;
      phone: string | null;
      default_address: string | null;
      notes: string | null;
    }>(
      'SELECT id, organization_id, name, phone, default_address, notes FROM customers WHERE organization_id = ? AND deleted_at IS NULL ORDER BY created_at DESC',
      organizationId
    );

    const stations: SeedStation[] = stationRows.map((row) => ({
      id: row.id,
      storeId: row.store_id,
      name: row.name,
      color: row.color,
      sortOrder: row.sort_order,
    }));

    const categories: SeedCategory[] = categoryRows.map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      name: row.name,
      color: row.color,
      sortOrder: row.sort_order,
      imageUrl: row.image_url,
    }));

    const diningOptions: SeedDiningOption[] = diningOptionRows.map((row) => ({
      id: row.id,
      storeId: row.store_id,
      name: row.name,
      code: row.code,
      isDefault: row.is_default === 1,
      sortOrder: row.sort_order,
      isActive: row.is_active === 1,
      priceMarkupBps: row.price_markup_bps ?? 0,
      commissionBps: row.commission_bps ?? 0,
      fixedFeeCents: row.fixed_fee_cents ?? 0,
    }));

    const paymentMethods: SeedPaymentMethod[] = paymentMethodRows.map((row) => ({
      id: row.id,
      storeId: row.store_id,
      name: row.name,
      methodType: row.method_type,
      opensCashDrawer: row.opens_cash_drawer === 1,
      sortOrder: row.sort_order,
      isActive: row.is_active === 1,
      commissionBps: row.commission_bps ?? 0,
      surchargeBps: row.surcharge_bps ?? 0,
      passFeeToCustomer: row.pass_fee_to_customer === 1,
    }));

    const tables: SeedDiningTable[] = tableRows.map((row) => ({
      id: row.id,
      storeId: row.store_id,
      roomId: row.room_id ?? undefined,
      zone: row.zone,
      name: row.name,
      capacity: row.capacity,
      sortOrder: row.sort_order,
      color: row.color ?? undefined,
      shape: normalizeTableShape(row.shape),
      gridX: row.grid_x ?? undefined,
      gridY: row.grid_y ?? undefined,
      spanW: row.span_w ?? undefined,
      spanH: row.span_h ?? undefined,
      rotationDeg: row.rotation_deg ?? 0,
      canvasX: row.canvas_x ?? undefined,
      canvasY: row.canvas_y ?? undefined,
      canvasW: row.canvas_w ?? undefined,
      canvasH: row.canvas_h ?? undefined,
    }));

    const products: SeedProductMeta[] = productRows.map((row) => {
      let galleryUrls: string[] | undefined;
      if (row.gallery_urls_json) {
        try {
          const parsed = JSON.parse(row.gallery_urls_json);
          if (Array.isArray(parsed)) {
            const cleaned = parsed
              .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
              .slice(0, 5);
            if (cleaned.length > 0) galleryUrls = cleaned;
          }
        } catch {
          // Ignore malformed gallery JSON
        }
      }
      return {
        product: {
          id: row.id,
          organizationId: row.organization_id,
          categoryId: row.category_id,
          name: row.name,
          productType: row.product_type,
          prepMinutes: row.prep_minutes,
          sellStandalone: row.sell_standalone === 1,
        },
        tileColor: row.tile_color,
        tileForm: normalizeTileForm(row.tile_form),
        imageUrl: row.image_url,
        ...(galleryUrls ? { galleryUrls } : {}),
      };
    });

    const variants: ProductVariant[] = variantRows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      sku: row.sku,
      option1Value: row.option1_value,
      option2Value: row.option2_value,
      pricingType: row.pricing_type,
      defaultPriceCents: row.default_price_cents,
      costCents: row.cost_cents,
      isDefault: row.is_default === 1,
    }));

    const overrides: VariantStoreOverride[] = overrideRows.map((row) => ({
      id: row.id,
      variantId: row.variant_id,
      storeId: row.store_id,
      diningOptionId: row.dining_option_id,
      stationId: row.station_id,
      priceCents: row.price_cents,
      isAvailable: row.is_available === 1,
      remainingQty: row.remaining_qty,
    }));

    const modifierGroups: ModifierGroup[] = modGroupRows.map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      name: row.name,
      minSelect: row.min_select,
      maxSelect: row.max_select,
      isRequired: row.is_required === 1,
      sortOrder: row.sort_order,
    }));

    const modifiers: Modifier[] = modRows.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      name: row.name,
      priceDeltaCents: row.price_delta_cents,
      costDeltaCents: row.cost_delta_cents,
      isAllergy: row.is_allergy === 1,
      isDefault: row.is_default === 1,
      isAvailable: row.is_available === 1,
      triggersGroupId: row.triggers_group_id,
      sortOrder: row.sort_order,
      iconName: row.icon_name,
      imageUrl: row.image_url,
    }));

    const productModifierGroups = pmgRows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      modifierGroupId: row.modifier_group_id,
      sortOrder: row.sort_order,
    }));

    const comboSlots: ComboSlot[] = comboSlotRows.map((row) => ({
      id: row.id,
      comboProductId: row.combo_product_id,
      name: row.name,
      requiredQty: row.required_qty,
      allowGroupIdentical: row.allow_group_identical === 1,
      sortOrder: row.sort_order,
    }));

    const comboSlotOptions: ComboSlotOption[] = comboSlotOptionRows.map((row) => ({
      id: row.id,
      slotId: row.slot_id,
      variantId: row.variant_id,
      priceDeltaCents: row.price_delta_cents,
      isDefault: row.is_default === 1,
      sortOrder: row.sort_order,
    }));

    const defaultPages: PosPageConfig[] =
      pageRows.length > 0
        ? pageRows.map((row) => ({
            id: row.id,
            name: row.name,
            columns: row.columns || 4,
            rows: row.rows || 4,
            slots: safeParseJson<Record<number, string>>(row.slots_json, {}),
          }))
        : seedFallback.defaultPages;

    const customers: SeedCustomer[] = customerRows.map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      name: row.name,
      phone: row.phone,
      defaultAddress: row.default_address,
      notes: row.notes,
    }));

    return {
      organizationId,
      organizationName,
      storeId,
      storeName,
      deviceId,
      deviceCode,
      defaultUserId,
      defaultUserName,
      stations,
      categories,
      diningOptions,
      tables,
      paymentMethods,
      products,
      variants,
      overrides,
      modifierGroups,
      modifiers,
      productModifierGroups,
      comboSlots,
      comboSlotOptions,
      defaultPages,
      customers,
    };
  }

  async loadCatalog(): Promise<TaqueriaCatalogSnapshot> {
    await this.initialize();
    const db = await this.getDb();
    return this.readCatalogInternal(db);
  }

  async loadStoreState(): Promise<PersistedStoreState> {
    await this.initialize();
    const db = await this.getDb();
    const seedFallback = buildTaqueriaSeedData();

    const orgRow = await db.getFirstAsync<{ id: string; name: string }>(
      'SELECT id, name FROM organizations WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1'
    );
    const storeRow = await db.getFirstAsync<{
      id: string;
      organization_id: string;
      slug: string | null;
      name: string;
      address: string | null;
      phone: string | null;
      whatsapp_phone: string | null;
      settings_json: string;
    }>(
      'SELECT id, organization_id, slug, name, address, phone, whatsapp_phone, settings_json FROM stores WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1'
    );

    const organizationId = orgRow?.id ?? seedFallback.organizationId;
    const organizationName = orgRow?.name ?? seedFallback.organizationName;
    const storeId = storeRow?.id ?? seedFallback.storeId;
    const storeName = storeRow?.name ?? seedFallback.storeName;

    const parsedSettings = safeParseJson<StoredSettingsJson>(storeRow?.settings_json, {});
    const storeProfile = mergeStoreProfile(
      {
        ...parsedSettings.storeProfile,
        organizationName:
          parsedSettings.storeProfile?.organizationName?.trim() || organizationName,
        storeName: parsedSettings.storeProfile?.storeName?.trim() || storeName,
        phone: parsedSettings.storeProfile?.phone ?? storeRow?.phone ?? '',
        address: parsedSettings.storeProfile?.address ?? storeRow?.address ?? '',
      },
      organizationName,
      storeName
    );

    const kdsMode: KdsMode = parsedSettings.kdsMode === 'TWO_STEP' ? 'TWO_STEP' : 'ONE_TAP';
    const pinSecurity: PinSecuritySettings = {
      ...DEFAULT_PIN_SECURITY_SETTINGS,
      ...(parsedSettings.pinSecurity ?? {}),
    };
    const autoPrintKitchenOnSend = Boolean(parsedSettings.autoPrintKitchenOnSend);
    const catalogUpdatedAt = parsedSettings.catalogUpdatedAt ?? null;
    const floorMapGrid = clampFloorGridConfig(
      parsedSettings.floorMapGrid?.cols,
      parsedSettings.floorMapGrid?.rows
    );
    const onlineMenuConfig = mergeOnlineMenuConfig(
      {
        ...parsedSettings.onlineMenuConfig,
        slug:
          parsedSettings.onlineMenuConfig?.slug ?? storeRow?.slug ?? undefined,
        whatsappPhone:
          parsedSettings.onlineMenuConfig?.whatsappPhone ??
          storeRow?.whatsapp_phone ??
          undefined,
      },
      storeProfile.organizationName
    );

    // Floor rooms & elements
    const roomRows = await db.getAllAsync<{
      id: string;
      name: string;
      sort_order: number;
      cols: number;
      rows: number;
      background_color: string | null;
      background_image_uri: string | null;
      background_opacity: number | null;
      table_overlay_opacity: number | null;
      background_fit: string | null;
      canvas_aspect_ratio: number | null;
    }>(
      'SELECT id, name, sort_order, cols, rows, background_color, background_image_uri, background_opacity, table_overlay_opacity, background_fit, canvas_aspect_ratio FROM floor_rooms WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );
    const elementRows = await db.getAllAsync<{
      id: string;
      room_id: string;
      element_type: FloorElementType;
      label: string | null;
      x: number;
      y: number;
      span_w: number;
      span_h: number;
      rotation_deg: number;
      color: string | null;
      canvas_x: number | null;
      canvas_y: number | null;
      canvas_w: number | null;
      canvas_h: number | null;
    }>('SELECT * FROM floor_elements WHERE deleted_at IS NULL');

    const elementsByRoomId = new Map<string, FloorElement[]>();
    for (const el of elementRows) {
      const list = elementsByRoomId.get(el.room_id) ?? [];
      list.push({
        id: el.id,
        roomId: el.room_id,
        type: el.element_type,
        label: el.label ?? undefined,
        x: el.x,
        y: el.y,
        spanW: el.span_w,
        spanH: el.span_h,
        rotationDeg: el.rotation_deg ?? 0,
        color: el.color ?? undefined,
        canvasX: el.canvas_x ?? undefined,
        canvasY: el.canvas_y ?? undefined,
        canvasW: el.canvas_w ?? undefined,
        canvasH: el.canvas_h ?? undefined,
      });
      elementsByRoomId.set(el.room_id, list);
    }

    let floorRooms: FloorRoom[] = roomRows.map((r) => ({
      id: r.id,
      name: r.name,
      sortOrder: r.sort_order,
      cols: r.cols,
      rows: r.rows,
      elements: elementsByRoomId.get(r.id) ?? [],
      backgroundColor: r.background_color ?? undefined,
      backgroundImageUri: r.background_image_uri ?? undefined,
      backgroundOpacity:
        typeof r.background_opacity === 'number' ? r.background_opacity : undefined,
      tableOverlayOpacity:
        typeof r.table_overlay_opacity === 'number'
          ? r.table_overlay_opacity
          : undefined,
      backgroundFit:
        r.background_fit === 'COVER' || r.background_fit === 'CONTAIN'
          ? r.background_fit
          : undefined,
      canvasAspectRatio:
        typeof r.canvas_aspect_ratio === 'number'
          ? r.canvas_aspect_ratio
          : undefined,
    }));

    if (floorRooms.length === 0) {
      const tableRows = await db.getAllAsync<{
        id: string;
        store_id: string;
        room_id: string | null;
        zone: string;
        name: string;
        capacity: number;
        sort_order: number;
        color: string | null;
        shape: string | null;
        grid_x: number | null;
        grid_y: number | null;
        span_w: number | null;
        span_h: number | null;
        rotation_deg: number | null;
      }>(
        'SELECT * FROM dining_tables WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
        storeId
      );
      const tables: SeedDiningTable[] = tableRows.map((row) => ({
        id: row.id,
        storeId: row.store_id,
        roomId: row.room_id ?? undefined,
        zone: row.zone,
        name: row.name,
        capacity: row.capacity,
        sortOrder: row.sort_order,
        color: row.color ?? undefined,
        shape: normalizeTableShape(row.shape),
        gridX: row.grid_x ?? undefined,
        gridY: row.grid_y ?? undefined,
        spanW: row.span_w ?? undefined,
        spanH: row.span_h ?? undefined,
        rotationDeg: row.rotation_deg ?? 0,
      }));
      floorRooms = reconcileFloorRoomsAndTables(
        tables,
        [],
        floorMapGrid.cols,
        floorMapGrid.rows
      ).rooms;
    }

    // Printers
    const printerRows = await db.getAllAsync<{
      id: string;
      name: string;
      model_id: string | null;
      model_name: string | null;
      driver_protocol: 'ESC_POS' | 'STAR_PRNT';
      connection_type: 'TCP_LAN' | 'BLUETOOTH';
      printer_scope: string | null;
      owner_device_code: string | null;
      address: string;
      port: number;
      paper_width_mm: number;
      auto_cut: number;
      feed_lines: number;
      prints_receipts: number;
      prints_kitchen: number;
      auto_print_receipts: number;
      print_single_item_per_ticket: number;
      group_identical_kitchen_items: number;
      opens_cash_drawer: number;
      station_ids_json: string;
      is_enabled: number;
    }>(
      'SELECT * FROM printers WHERE store_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
      storeId
    );
    const printers: PrinterConfig[] = printerRows.map((p) => {
      const printerScope = p.printer_scope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED';
      return {
        id: p.id,
        name: p.name,
        modelId: p.model_id ?? undefined,
        modelName: p.model_name ?? undefined,
        driverProtocol: p.driver_protocol,
        connectionType: p.connection_type,
        printerScope,
        ownerDeviceCode: printerScope === 'LOCAL_ONLY' ? (p.owner_device_code ?? null) : null,
        address: p.address,
        port: p.port,
        paperWidthMm: p.paper_width_mm === 58 ? 58 : 80,
        autoCut: p.auto_cut === 1,
        feedLines: p.feed_lines,
        printsReceipts: p.prints_receipts === 1,
        printsKitchen: p.prints_kitchen === 1,
        autoPrintReceipts: p.auto_print_receipts === 1,
        printSingleItemPerTicket: p.print_single_item_per_ticket === 1,
        groupIdenticalKitchenItems: p.group_identical_kitchen_items === 1,
        opensCashDrawer: p.opens_cash_drawer === 1,
        stationIds: safeParseJson<string[]>(p.station_ids_json, []),
        isEnabled: p.is_enabled === 1,
      };
    });

    // Tax / charge rules
    const taxRows = await db.getAllAsync<{
      id: string;
      name: string;
      rate_bps: number;
      tax_type: TaxType;
      is_active: number;
      scope: TaxChargeScope;
      category_ids_json: string;
      product_ids_json: string;
      excluded_category_ids_json: string;
      excluded_product_ids_json: string;
      payment_method_ids_json: string;
      dining_option_ids_json: string;
    }>(
      'SELECT * FROM tax_charge_rules WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );
    const taxChargeRules: TaxChargeRule[] = taxRows.map((r) => ({
      id: r.id,
      name: r.name,
      rateBps: r.rate_bps,
      taxType: r.tax_type,
      isActive: r.is_active === 1,
      scope: r.scope,
      categoryIds: safeParseJson<string[]>(r.category_ids_json, []),
      productIds: safeParseJson<string[]>(r.product_ids_json, []),
      excludedCategoryIds: safeParseJson<string[]>(r.excluded_category_ids_json, []),
      excludedProductIds: safeParseJson<string[]>(r.excluded_product_ids_json, []),
      paymentMethodIds: safeParseJson<string[]>(r.payment_method_ids_json, []),
      diningOptionIds: safeParseJson<string[]>(r.dining_option_ids_json, []),
    }));

    // POS Pages
    const pageRows = await db.getAllAsync<{
      id: string;
      name: string;
      columns: number;
      rows: number;
      slots_json: string;
    }>(
      'SELECT id, name, columns, rows, slots_json FROM pos_pages WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
      storeId
    );
    const posPages: PosPageConfig[] =
      pageRows.length > 0
        ? pageRows.map((p) => ({
            id: p.id,
            name: p.name,
            columns: p.columns || 4,
            rows: p.rows || 4,
            slots: safeParseJson<Record<number, string>>(p.slots_json, {}),
          }))
        : seedFallback.defaultPages;

    // KDS Station Assignments
    const kdsRows = await db.getAllAsync<{
      device_code: string;
      station_ids_json: string;
    }>(
      'SELECT device_code, station_ids_json FROM kds_station_assignments WHERE store_id = ? AND deleted_at IS NULL',
      storeId
    );
    const kdsStationAssignments: Record<string, string[]> = {};
    for (const row of kdsRows) {
      kdsStationAssignments[row.device_code] = safeParseJson<string[]>(
        row.station_ids_json,
        []
      );
    }

    // Staff members
    const staffRows = await db.getAllAsync<{
      id: string;
      name: string;
      pin_hash: string;
      is_active: number;
      updated_at: string;
      role: StaffRole | null;
    }>(
      `SELECT u.id, u.name, u.pin_hash, u.is_active, u.updated_at, m.role
       FROM users u
       LEFT JOIN user_store_memberships m
         ON m.user_id = u.id AND m.store_id = ? AND m.deleted_at IS NULL
       WHERE u.organization_id = ? AND u.deleted_at IS NULL
       ORDER BY u.created_at ASC`,
      storeId,
      organizationId
    );
    const staffMembers: StaffMember[] =
      staffRows.length > 0
        ? staffRows.map((u) => ({
            id: u.id,
            name: u.name,
            role: u.role ?? 'CASHIER',
            pin: normalizePinFromStorage(u.pin_hash),
            isActive: u.is_active === 1,
            updatedAt: u.updated_at,
          }))
        : buildDefaultStaffMembers();

    // Customers
    const customerRows = await db.getAllAsync<{
      id: string;
      organization_id: string;
      name: string;
      phone: string | null;
      default_address: string | null;
      notes: string | null;
    }>(
      'SELECT id, organization_id, name, phone, default_address, notes FROM customers WHERE organization_id = ? AND deleted_at IS NULL ORDER BY created_at DESC',
      organizationId
    );
    const customers: SeedCustomer[] = customerRows.map((c) => ({
      id: c.id,
      organizationId: c.organization_id,
      name: c.name,
      phone: c.phone,
      defaultAddress: c.default_address,
      notes: c.notes,
    }));

    return {
      storeProfile,
      kdsMode,
      pinSecurity,
      autoPrintKitchenOnSend,
      catalogUpdatedAt,
      floorMapGrid,
      onlineMenuConfig,
      seedVersion: parsedSettings.seedVersion ?? 2,
      floorRooms,
      printers,
      taxChargeRules,
      posPages,
      kdsStationAssignments,
      staffMembers,
      customers,
    };
  }

  async loadOrders(): Promise<PersistedOrderRecord[]> {
    await this.initialize();
    const db = await this.getDb();

    const orderRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      device_id: string | null;
      business_date: string;
      display_number: string;
      source: 'POS' | 'WAITER' | 'WEB_WHATSAPP';
      approval_status: 'APPROVED' | 'PENDING_REVIEW' | 'REJECTED';
      status: 'OPEN' | 'PAID' | 'VOIDED' | 'MERGED';
      dining_option_id: string | null;
      table_id: string | null;
      customer_id: string | null;
      customer_name: string | null;
      customer_phone_snapshot: string | null;
      order_name: string | null;
      subtotal_cents: number;
      discount_cents: number;
      tax_cents: number;
      tip_cents: number;
      total_cents: number;
      notes: string | null;
      created_by: string | null;
      created_at: string;
      updated_at: string;
      closed_at: string | null;
    }>(
      `SELECT o.*, c.name as customer_name
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.deleted_at IS NULL
       ORDER BY o.created_at DESC`
    );

    const batchRows = await db.getAllAsync<{
      id: string;
      order_id: string;
      batch_number: number;
      sent_by: string | null;
      sent_at: string;
      recall_count: number;
    }>('SELECT * FROM kitchen_batches WHERE deleted_at IS NULL ORDER BY batch_number ASC');

    const itemRows = await db.getAllAsync<{
      id: string;
      order_id: string;
      kitchen_batch_id: string | null;
      parent_item_id: string | null;
      combo_slot_id: string | null;
      product_id: string;
      variant_id: string;
      station_id: string | null;
      product_name_snapshot: string;
      variant_name_snapshot: string | null;
      seat_number: number;
      course_number: number;
      quantity: number;
      unit_price_cents: number;
      allocated_price_cents: number;
      unit_cost_cents: number;
      discount_cents: number;
      tax_cents: number;
      total_cents: number;
      prep_status: OrderItemDraft['prepStatus'];
      fire_at: string | null;
      started_at: string | null;
      ready_at: string | null;
      served_at: string | null;
      notes: string | null;
      has_allergy: number;
      void_reason: string | null;
      voided_by: string | null;
      voided_at: string | null;
    }>('SELECT * FROM order_items WHERE deleted_at IS NULL ORDER BY created_at ASC');

    const modRows = await db.getAllAsync<{
      id: string;
      order_item_id: string;
      parent_item_modifier_id: string | null;
      modifier_id: string | null;
      group_name_snapshot: string;
      modifier_name_snapshot: string;
      quantity: number;
      unit_price_delta_cents: number;
      total_price_delta_cents: number;
      cost_delta_cents: number;
      is_allergy: number;
    }>('SELECT * FROM order_item_modifiers WHERE deleted_at IS NULL');

    const payRows = await db.getAllAsync<{ order_id: string; paid: number }>(
      'SELECT order_id, COALESCE(SUM(amount_cents), 0) as paid FROM payments WHERE deleted_at IS NULL GROUP BY order_id'
    );
    const paidByOrderId = new Map(payRows.map((r) => [r.order_id, r.paid]));

    const modsByItemId = new Map<string, OrderItemModifierDraft[]>();
    for (const m of modRows) {
      const list = modsByItemId.get(m.order_item_id) ?? [];
      list.push({
        id: m.id,
        orderItemId: m.order_item_id,
        parentItemModifierId: m.parent_item_modifier_id,
        modifierId: m.modifier_id ?? '',
        groupNameSnapshot: m.group_name_snapshot,
        modifierNameSnapshot: m.modifier_name_snapshot,
        quantity: m.quantity,
        unitPriceDeltaCents: m.unit_price_delta_cents,
        totalPriceDeltaCents: m.total_price_delta_cents,
        costDeltaCents: m.cost_delta_cents,
        isAllergy: m.is_allergy === 1,
      });
      modsByItemId.set(m.order_item_id, list);
    }

    const batchesByOrderId = new Map<string, KitchenBatchDraft[]>();
    for (const b of batchRows) {
      const list = batchesByOrderId.get(b.order_id) ?? [];
      list.push({
        id: b.id,
        orderId: b.order_id,
        batchNumber: b.batch_number,
        sentBy: b.sent_by ?? '',
        sentAt: b.sent_at,
        recallCount: b.recall_count,
      });
      batchesByOrderId.set(b.order_id, list);
    }

    const itemsByOrderId = new Map<string, OrderItemDraft[]>();
    for (const i of itemRows) {
      const list = itemsByOrderId.get(i.order_id) ?? [];
      list.push({
        id: i.id,
        orderId: i.order_id,
        kitchenBatchId: i.kitchen_batch_id,
        parentItemId: i.parent_item_id,
        comboSlotId: i.combo_slot_id,
        productId: i.product_id,
        variantId: i.variant_id,
        stationId: i.station_id,
        productNameSnapshot: i.product_name_snapshot,
        variantNameSnapshot: i.variant_name_snapshot,
        seatNumber: i.seat_number,
        courseNumber: i.course_number,
        quantity: i.quantity,
        unitPriceCents: i.unit_price_cents,
        allocatedPriceCents: i.allocated_price_cents,
        unitCostCents: i.unit_cost_cents,
        discountCents: i.discount_cents,
        taxCents: i.tax_cents,
        totalCents: i.total_cents,
        prepMinutes: 5,
        prepStatus: i.prep_status,
        fireAt: i.fire_at,
        startedAt: i.started_at,
        readyAt: i.ready_at,
        servedAt: i.served_at,
        notes: i.notes,
        hasAllergy: i.has_allergy === 1,
        voidReason: i.void_reason,
        voidedBy: i.voided_by,
        voidedAt: i.voided_at,
        modifiers: modsByItemId.get(i.id) ?? [],
      });
      itemsByOrderId.set(i.order_id, list);
    }

    return orderRows.map((o) => ({
      id: o.id,
      storeId: o.store_id,
      deviceId: o.device_id,
      businessDate: o.business_date,
      displayNumber: o.display_number,
      source: o.source,
      approvalStatus: o.approval_status,
      status: o.status,
      diningOptionId: o.dining_option_id,
      tableId: o.table_id,
      customerId: o.customer_id,
      customerNameSnapshot: o.customer_name,
      customerPhoneSnapshot: o.customer_phone_snapshot,
      orderName: o.order_name,
      subtotalCents: o.subtotal_cents,
      discountCents: o.discount_cents,
      taxCents: o.tax_cents,
      tipCents: o.tip_cents,
      totalCents: o.total_cents,
      paidCents: paidByOrderId.get(o.id) ?? 0,
      notes: o.notes,
      createdBy: o.created_by,
      createdAt: o.created_at,
      updatedAt: o.updated_at,
      closedAt: o.closed_at,
      batches: batchesByOrderId.get(o.id) ?? [],
      items: itemsByOrderId.get(o.id) ?? [],
    }));
  }

  async loadShifts(): Promise<ShiftRecord[]> {
    await this.initialize();
    const db = await this.getDb();

    const shiftRows = await db.getAllAsync<{
      id: string;
      store_id: string;
      opened_by_name: string | null;
      closed_by_name: string | null;
      opening_cash_cents: number;
      status: 'OPEN' | 'CLOSED';
      opened_at: string;
      closed_at: string | null;
      counted_cash_cents: number | null;
      closing_notes: string | null;
      closed_summary_json: string | null;
    }>('SELECT * FROM shifts WHERE deleted_at IS NULL ORDER BY opened_at DESC');

    const movementRows = await db.getAllAsync<{
      id: string;
      shift_id: string;
      type: CashMovementType;
      amount_cents: number;
      reason: string;
      actor_name: string | null;
      created_at: string;
    }>('SELECT * FROM cash_movements WHERE deleted_at IS NULL ORDER BY created_at DESC');

    const paymentRows = await db.getAllAsync<{
      id: string;
      shift_id: string;
      order_id: string;
      payment_method_id: string;
      payment_method_name_snapshot: string | null;
      method_type_snapshot: string | null;
      pm_name: string | null;
      pm_method_type: string | null;
      commission_bps_snapshot: number | null;
      amount_cents: number;
      tendered_cents: number;
      change_cents: number;
      tip_cents: number;
      created_at: string;
    }>(
      `SELECT p.*, pm.name as pm_name, pm.method_type as pm_method_type
       FROM payments p
       LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
       WHERE p.shift_id IS NOT NULL AND p.deleted_at IS NULL
       ORDER BY p.created_at DESC`
    );

    const movementsByShiftId = new Map<string, CashMovementRecord[]>();
    for (const mv of movementRows) {
      const list = movementsByShiftId.get(mv.shift_id) ?? [];
      list.push({
        id: mv.id,
        shiftId: mv.shift_id,
        type: mv.type,
        amountCents: mv.amount_cents,
        reason: mv.reason,
        actorName: mv.actor_name ?? 'Caja Principal',
        createdAt: mv.created_at,
      });
      movementsByShiftId.set(mv.shift_id, list);
    }

    const paymentsByShiftId = new Map<string, ShiftPaymentEntry[]>();
    for (const pay of paymentRows) {
      const list = paymentsByShiftId.get(pay.shift_id) ?? [];
      list.push({
        id: pay.id,
        shiftId: pay.shift_id,
        orderId: pay.order_id,
        paymentMethodId: pay.payment_method_id,
        paymentMethodName: pay.payment_method_name_snapshot ?? pay.pm_name ?? 'Pago',
        methodType: normalizeMethodType(pay.method_type_snapshot ?? pay.pm_method_type),
        amountCents: pay.amount_cents,
        tenderedCents: pay.tendered_cents,
        changeCents: pay.change_cents,
        tipCents: pay.tip_cents,
        commissionBpsSnapshot: pay.commission_bps_snapshot ?? 0,
        createdAt: pay.created_at,
      });
      paymentsByShiftId.set(pay.shift_id, list);
    }

    return shiftRows.map((s) => {
      const movements = movementsByShiftId.get(s.id) ?? [];
      const payments = paymentsByShiftId.get(s.id) ?? [];
      const parsedSummary = safeParseJson<ShiftComputedSummary | null>(
        s.closed_summary_json,
        null
      );
      const closedSummary =
        s.status === 'CLOSED'
          ? (parsedSummary ??
            computeShiftSummary({
              openingCashCents: s.opening_cash_cents,
              movements,
              payments,
              countedCashCents: s.counted_cash_cents,
            }))
          : null;

      return {
        id: s.id,
        storeId: s.store_id,
        openedByName: s.opened_by_name ?? 'Caja Principal',
        closedByName: s.closed_by_name,
        openingCashCents: s.opening_cash_cents,
        status: s.status,
        openedAt: s.opened_at,
        closedAt: s.closed_at,
        countedCashCents: s.counted_cash_cents,
        closingNotes: s.closing_notes,
        movements,
        payments,
        closedSummary,
      };
    });
  }

  async loadRefunds(): Promise<RefundRecord[]> {
    await this.initialize();
    const db = await this.getDb();

    const refundRows = await db.getAllAsync<{
      id: string;
      order_id: string;
      order_display_number: string | null;
      order_fallback_number: string | null;
      method_type: string | null;
      total_refund_cents: number;
      reason: string;
      created_at: string;
    }>(
      `SELECT r.*, o.display_number as order_fallback_number
       FROM refunds r
       LEFT JOIN orders o ON o.id = r.order_id
       WHERE r.deleted_at IS NULL
       ORDER BY r.created_at DESC`
    );

    const itemRows = await db.getAllAsync<{
      refund_id: string;
      order_item_id: string;
    }>('SELECT refund_id, order_item_id FROM refund_items WHERE deleted_at IS NULL');

    const itemsByRefundId = new Map<string, string[]>();
    for (const row of itemRows) {
      const list = itemsByRefundId.get(row.refund_id) ?? [];
      list.push(row.order_item_id);
      itemsByRefundId.set(row.refund_id, list);
    }

    return refundRows.map((r) => ({
      id: r.id,
      orderId: r.order_id,
      orderDisplayNumber: r.order_display_number ?? r.order_fallback_number ?? '',
      amountCents: r.total_refund_cents,
      reason: r.reason,
      itemIds: itemsByRefundId.get(r.id) ?? [],
      methodType: normalizeMethodType(r.method_type ?? 'CASH'),
      createdAt: r.created_at,
    }));
  }

  async loadPaymentInfoByOrderId(): Promise<Record<string, ThermalTicketPaymentInfo>> {
    await this.initialize();
    const db = await this.getDb();

    const rows = await db.getAllAsync<{
      order_id: string;
      method_name: string;
      tendered_cents: number;
      change_cents: number;
    }>(
      `SELECT
         p.order_id,
         COALESCE(p.payment_method_name_snapshot, pm.name, 'Pago') AS method_name,
         p.tendered_cents,
         p.change_cents
       FROM payments p
       LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
       WHERE p.deleted_at IS NULL
       ORDER BY p.created_at ASC`
    );

    const result: Record<string, ThermalTicketPaymentInfo> = {};
    for (const row of rows) {
      result[row.order_id] = {
        methodName: row.method_name,
        tenderedCents: row.tendered_cents,
        changeCents: row.change_cents,
      };
    }
    return result;
  }

  async nextOrderDisplayNumber(deviceCode: string, businessDate: string): Promise<string> {
    await this.initialize();
    return this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      let nextSeq = 1;

      await db.withTransactionAsync(async () => {
        const row = await db.getFirstAsync<{ last_seq: number }>(
          'SELECT last_seq FROM local_order_counters WHERE business_date = ?',
          businessDate
        );
        if (row) {
          nextSeq = row.last_seq + 1;
          await db.runAsync(
            'UPDATE local_order_counters SET last_seq = ?, updated_at = ? WHERE business_date = ?',
            nextSeq,
            now,
            businessDate
          );
        } else {
          await db.runAsync(
            'INSERT INTO local_order_counters (business_date, last_seq, updated_at) VALUES (?, ?, ?)',
            businessDate,
            1,
            now
          );
        }
      });

      return formatOfflineDisplayNumber(deviceCode, nextSeq);
    });
  }

  async saveOrder(
    order: PersistedOrderRecord,
    events: readonly KitchenEvent[] = []
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeOrderInternal(db, order, events, now);
      });
    });
  }

  async recordPayment(
    payment: PersistedPaymentInput,
    updatedOrder: PersistedOrderRecord
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeOrderInternal(db, updatedOrder, [], now);
        await db.runAsync(
          `INSERT OR IGNORE INTO payments (
            id, order_id, shift_id, payment_method_id,
            payment_method_name_snapshot, method_type_snapshot, commission_bps_snapshot,
            idempotency_key, amount_cents, tendered_cents, change_cents, tip_cents,
            created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          payment.id,
          payment.orderId,
          payment.shiftId ?? null,
          payment.paymentMethodId,
          payment.paymentMethodNameSnapshot ?? null,
          payment.methodTypeSnapshot ?? null,
          payment.commissionBpsSnapshot ?? 0,
          payment.idempotencyKey,
          payment.amountCents,
          payment.tenderedCents,
          payment.changeCents,
          payment.tipCents,
          payment.createdBy,
          payment.createdAt,
          payment.createdAt
        );
      });
    });
  }

  async setVariantAvailability(
    storeId: string,
    variantId: string,
    isAvailable: boolean,
    remainingQty: number | null = null
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();

      const res = await db.runAsync(
        `UPDATE variant_store_overrides
         SET is_available = ?, remaining_qty = ?, updated_at = ?
         WHERE store_id = ? AND variant_id = ? AND dining_option_id IS NULL AND deleted_at IS NULL`,
        isAvailable ? 1 : 0,
        remainingQty,
        now,
        storeId,
        variantId
      );

      if (res.changes === 0) {
        await db.runAsync(
          `INSERT INTO variant_store_overrides (
            id, variant_id, store_id, dining_option_id, station_id, price_cents,
            is_available, remaining_qty, created_at, updated_at
          ) VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?)`,
          createUuid(),
          variantId,
          storeId,
          isAvailable ? 1 : 0,
          remainingQty,
          now,
          now
        );
      }
    });
  }

  async saveCatalogSnapshot(catalog: TaqueriaCatalogSnapshot): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeCatalogInternal(db, catalog, now);
      });
    });
  }

  async saveStoreSettings(
    storeId: string,
    organizationId: string,
    settings: PersistedStoreSettings
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeStoreSettingsInternal(db, storeId, organizationId, settings, now);
      });
    });
  }

  async saveFloorRoomsAndTables(
    storeId: string,
    rooms: readonly FloorRoom[],
    tables: readonly SeedDiningTable[]
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeFloorRoomsAndTablesInternal(db, storeId, rooms, tables, now);
      });
    });
  }

  async saveCustomers(
    organizationId: string,
    customers: readonly SeedCustomer[]
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeCustomersInternal(db, organizationId, customers, now);
      });
    });
  }

  async saveStaffMembers(
    storeId: string,
    organizationId: string,
    staff: readonly StaffMember[]
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeStaffMembersInternal(db, storeId, organizationId, staff, now);
      });
    });
  }

  async savePrinters(storeId: string, printers: readonly PrinterConfig[]): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writePrintersInternal(db, storeId, printers, now);
      });
    });
  }

  async saveTaxChargeRules(
    storeId: string,
    rules: readonly TaxChargeRule[]
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeTaxChargeRulesInternal(db, storeId, rules, now);
      });
    });
  }

  async savePosPages(storeId: string, pages: readonly PosPageConfig[]): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writePosPagesInternal(db, storeId, pages, now);
      });
    });
  }

  async saveKdsStationAssignments(
    storeId: string,
    assignments: Readonly<Record<string, string[]>>
  ): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeKdsStationAssignmentsInternal(db, storeId, assignments, now);
      });
    });
  }

  async saveSharedStateBundle(bundle: PersistedSharedStateBundle): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeSharedStateBundleInternal(db, bundle, now);
      });
    });
  }

  async saveShift(storeId: string, shift: ShiftRecord): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeShiftInternal(db, storeId, shift, now);
      });
    });
  }

  async saveCashMovement(shiftId: string, movement: CashMovementRecord): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeCashMovementInternal(db, shiftId, movement, now);
      });
    });
  }

  async saveRefund(refund: RefundRecord, paymentMethodId: string): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        await this.writeRefundInternal(db, refund, paymentMethodId, now);
      });
    });
  }

  async wipeTransactionalData(): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM refund_items');
        await db.runAsync('DELETE FROM refunds');
        await db.runAsync('DELETE FROM cash_movements');
        await db.runAsync('DELETE FROM payments');
        await db.runAsync('DELETE FROM shifts');
        await db.runAsync('DELETE FROM kitchen_events');
        await db.runAsync('DELETE FROM order_item_modifiers');
        await db.runAsync('DELETE FROM order_items');
        await db.runAsync('DELETE FROM kitchen_batches');
        await db.runAsync('DELETE FROM orders');
        await db.runAsync('DELETE FROM local_order_counters');
        await db.runAsync('DELETE FROM local_print_jobs');
        await db.runAsync('DELETE FROM audit_logs');
        await db.runAsync('DELETE FROM customers');
      });
    });
  }

  async loadLocalConfig(key: string): Promise<string | null> {
    await this.initialize();
    const db = await this.getDb();
    const row = await db.getFirstAsync<{ value_json: string }>(
      'SELECT value_json FROM local_device_config WHERE key = ?',
      key
    );
    return row?.value_json ?? null;
  }

  async saveLocalConfig(key: string, valueJson: string): Promise<void> {
    await this.initialize();
    await this.enqueueWrite(async () => {
      const db = await this.getDb();
      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT OR REPLACE INTO local_device_config (key, value_json, updated_at)
         VALUES (?, ?, ?)`,
        key,
        valueJson,
        now
      );
    });
  }
}
