import { describe, expect, it, vi } from 'vitest';
import { TAQUERIA_IDS } from '../seed/taqueriaSeed';
import {
  SQLITE_MIGRATION_V1_SENTINEL_KEY,
  UI_PREFS_STORAGE_KEY,
} from './legacyMigration';
import {
  SqlitePosRepository,
  type SqliteDatabaseAdapter,
  type SqliteRunResultLike,
} from './sqliteRepository';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

interface MockDbOptions {
  tableInfoByTable?: Record<string, string[]>;
  productsCreateSql?: string | null;
  orgCount?: number;
  localConfig?: Record<string, string>;
  paymentUpdateChanges?: number;
  variantUpdateChanges?: number;
  transactionDelayMs?: number;
}

function createMockDb(options: MockDbOptions = {}) {
  const executedSql: string[] = [];
  const runCalls: { sql: string; params: unknown[] }[] = [];
  const localConfig = new Map<string, string>(Object.entries(options.localConfig ?? {}));
  let activeTransactions = 0;
  let maxConcurrentTransactions = 0;

  const adapter: SqliteDatabaseAdapter = {
    async execAsync(source: string): Promise<void> {
      executedSql.push(source.trim());
    },

    async runAsync(source: string, ...params: unknown[]): Promise<SqliteRunResultLike> {
      runCalls.push({ sql: source.trim(), params });
      if (/INSERT OR REPLACE INTO local_device_config/i.test(source)) {
        localConfig.set(String(params[0]), String(params[1]));
        return { changes: 1, lastInsertRowId: 1 };
      }
      if (/UPDATE payments\s+SET shift_id/i.test(source)) {
        return { changes: options.paymentUpdateChanges ?? 1, lastInsertRowId: 0 };
      }
      if (/UPDATE variant_store_overrides/i.test(source)) {
        return { changes: options.variantUpdateChanges ?? 0, lastInsertRowId: 0 };
      }
      return { changes: 1, lastInsertRowId: 1 };
    },

    async getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null> {
      if (/SELECT sql FROM sqlite_master/i.test(source)) {
        return {
          sql:
            options.productsCreateSql !== undefined
              ? options.productsCreateSql
              : "CREATE TABLE products (tile_form TEXT CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON','STAR')))",
        } as T;
      }
      if (/SELECT COUNT\(\*\) as count FROM organizations/i.test(source)) {
        return { count: options.orgCount ?? 1 } as T;
      }
      if (/SELECT value_json FROM local_device_config WHERE key = \?/i.test(source)) {
        const key = String(params[0]);
        const value = localConfig.get(key);
        return value !== undefined ? ({ value_json: value } as T) : null;
      }
      return null;
    },

    async getAllAsync<T>(source: string): Promise<T[]> {
      const pragmaMatch = source.match(/PRAGMA table_info\((\w+)\)/i);
      if (pragmaMatch) {
        const table = pragmaMatch[1];
        const cols = options.tableInfoByTable?.[table] ?? [];
        return cols.map((name) => ({ name })) as T[];
      }
      return [];
    },

    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      activeTransactions += 1;
      maxConcurrentTransactions = Math.max(maxConcurrentTransactions, activeTransactions);
      try {
        if (options.transactionDelayMs) {
          await new Promise((resolve) => setTimeout(resolve, options.transactionDelayMs));
        }
        await task();
      } finally {
        activeTransactions -= 1;
      }
    },
  };

  return {
    adapter,
    executedSql,
    runCalls,
    localConfig,
    getMaxConcurrentTransactions: () => maxConcurrentTransactions,
  };
}

describe('SqlitePosRepository migrations, sentinel & write serialization', () => {
  it('runs additive ALTER TABLE migrations before creating dependent indexes', async () => {
    const mock = createMockDb({
      orgCount: 1,
      localConfig: {
        [SQLITE_MIGRATION_V1_SENTINEL_KEY]: JSON.stringify({ migratedAt: '2026-01-01' }),
      },
      tableInfoByTable: {
        stores: ['id', 'organization_id', 'name'], // missing slug
        categories: ['id', 'organization_id', 'name'], // missing image_url
        dining_options: ['id', 'store_id', 'name'], // missing markup/commission/fixed_fee
        payment_methods: ['id', 'store_id', 'name'], // missing commission/surcharge/pass_fee
        dining_tables: ['id', 'store_id', 'zone', 'name'], // missing room_id..rotation_deg
        modifiers: ['id', 'group_id', 'name'], // missing icon_name, image_url
        shifts: ['id', 'store_id', 'opened_by'], // missing opened_by_name..closed_summary_json
        cash_movements: ['id', 'shift_id', 'type'], // missing actor_name
        payments: ['id', 'order_id', 'payment_method_id'], // missing snapshot columns
        refunds: ['id', 'order_id', 'payment_method_id'], // missing order_display_number, method_type
      },
    });

    const repo = new SqlitePosRepository(mock.adapter);
    await repo.initialize();

    const alterSlugIdx = mock.executedSql.findIndex((s) =>
      s.includes('ALTER TABLE stores ADD COLUMN slug TEXT')
    );
    const slugIndexIdx = mock.executedSql.findIndex((s) =>
      s.includes('uq_stores_slug_active')
    );

    expect(alterSlugIdx).toBeGreaterThan(-1);
    expect(slugIndexIdx).toBeGreaterThan(alterSlugIdx);
    expect(
      mock.executedSql.some((s) =>
        s.includes('ALTER TABLE categories ADD COLUMN image_url TEXT')
      )
    ).toBe(true);
    expect(
      mock.executedSql.some((s) =>
        s.includes('ALTER TABLE dining_tables ADD COLUMN room_id TEXT REFERENCES floor_rooms(id)')
      )
    ).toBe(true);
    expect(
      mock.executedSql.some((s) =>
        s.includes('ALTER TABLE payments ADD COLUMN payment_method_name_snapshot TEXT')
      )
    ).toBe(true);
  });

  it('rebuilds products table when tile_form CHECK constraint lacks STAR, and skips when already present', async () => {
    const legacyMock = createMockDb({
      orgCount: 1,
      productsCreateSql:
        "CREATE TABLE products (id TEXT PRIMARY KEY, tile_form TEXT NOT NULL DEFAULT 'SQUARE' CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON')))",
      localConfig: {
        [SQLITE_MIGRATION_V1_SENTINEL_KEY]: JSON.stringify({ migratedAt: '2026-01-01' }),
      },
    });

    const legacyRepo = new SqlitePosRepository(legacyMock.adapter);
    await legacyRepo.initialize();

    expect(
      legacyMock.executedSql.some((s) => s.startsWith('CREATE TABLE products_rebuild'))
    ).toBe(true);
    expect(
      legacyMock.executedSql.some((s) =>
        s.startsWith('INSERT INTO products_rebuild (')
      )
    ).toBe(true);
    expect(legacyMock.executedSql).toContain('DROP TABLE products;');
    expect(legacyMock.executedSql).toContain('ALTER TABLE products_rebuild RENAME TO products;');

    const modernMock = createMockDb({
      orgCount: 1,
      productsCreateSql:
        "CREATE TABLE products (id TEXT PRIMARY KEY, tile_form TEXT NOT NULL DEFAULT 'SQUARE' CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON','STAR')))",
      localConfig: {
        [SQLITE_MIGRATION_V1_SENTINEL_KEY]: JSON.stringify({ migratedAt: '2026-01-01' }),
      },
    });
    const modernRepo = new SqlitePosRepository(modernMock.adapter);
    await modernRepo.initialize();

    expect(
      modernMock.executedSql.some((s) => s.startsWith('CREATE TABLE products_rebuild'))
    ).toBe(false);
  });

  it('migrates legacy ui_prefs once, updates existing payments without duplicating, slims prefs, and respects sentinel', async () => {
    const mock = createMockDb({
      orgCount: 1,
      paymentUpdateChanges: 1, // simulates existing payment row in SQLite
      localConfig: {
        [UI_PREFS_STORAGE_KEY]: JSON.stringify({
          seedVersion: 2,
          brandThemeId: 'BLUE',
          kdsMode: 'TWO_STEP',
          storeProfile: { organizationName: 'Migrated Org', storeName: 'Migrated Store' },
          shifts: [
            {
              id: 'sh-1',
              storeId: TAQUERIA_IDS.store,
              openedByName: 'Admin',
              closedByName: null,
              openingCashCents: 10000,
              status: 'OPEN',
              openedAt: '2026-12-18T10:00:00.000Z',
              closedAt: null,
              countedCashCents: null,
              closingNotes: null,
              movements: [],
              payments: [
                {
                  id: 'pay-existing-1',
                  shiftId: 'sh-1',
                  orderId: 'ord-1',
                  paymentMethodId: TAQUERIA_IDS.pmCash,
                  paymentMethodName: 'Efectivo',
                  methodType: 'CASH',
                  amountCents: 5000,
                  tenderedCents: 5000,
                  changeCents: 0,
                  tipCents: 0,
                  commissionBpsSnapshot: 0,
                  createdAt: '2026-12-18T11:00:00.000Z',
                },
              ],
              closedSummary: null,
            },
          ],
          refunds: [
            {
              id: 'ref-1',
              orderId: 'ord-1',
              orderDisplayNumber: 'A-001',
              amountCents: 1000,
              reason: 'Ajuste',
              itemIds: ['item-1'],
              methodType: 'CASH',
              createdAt: '2026-12-18T11:30:00.000Z',
            },
          ],
        }),
      },
    });

    const repo = new SqlitePosRepository(mock.adapter);
    await repo.initialize();

    // Must UPDATE existing payment and NOT INSERT OR IGNORE a duplicate!
    const updatePaymentCalls = mock.runCalls.filter((c) =>
      /UPDATE payments\s+SET shift_id/i.test(c.sql)
    );
    const insertPaymentCalls = mock.runCalls.filter((c) =>
      /INSERT OR IGNORE INTO payments/i.test(c.sql)
    );
    expect(updatePaymentCalls).toHaveLength(1);
    expect(insertPaymentCalls).toHaveLength(0);

    // Must NEVER touch orders/order_items/kitchen_batches during legacy migration
    expect(
      mock.runCalls.some((c) => /\bINTO\s+orders\b|\bFROM\s+orders\b/i.test(c.sql))
    ).toBe(false);

    // Slim prefs rewritten and sentinel persisted
    expect(JSON.parse(mock.localConfig.get(UI_PREFS_STORAGE_KEY)!)).toEqual({
      brandThemeId: 'BLUE',
    });
    expect(mock.localConfig.has(SQLITE_MIGRATION_V1_SENTINEL_KEY)).toBe(true);

    // A second repository instance with sentinel present must skip legacy migration completely
    const callCountBefore = mock.runCalls.length;
    const repo2 = new SqlitePosRepository(mock.adapter);
    await repo2.initialize();
    const migrationCallsOnSecondInit = mock.runCalls
      .slice(callCountBefore)
      .filter((c) => /INSERT OR REPLACE INTO shifts|UPDATE payments/i.test(c.sql));
    expect(migrationCallsOnSecondInit).toHaveLength(0);
  });

  it('serializes concurrent write transactions via enqueueWrite so transactions never overlap', async () => {
    const mock = createMockDb({
      orgCount: 1,
      transactionDelayMs: 15,
      localConfig: {
        [SQLITE_MIGRATION_V1_SENTINEL_KEY]: JSON.stringify({ migratedAt: '2026-01-01' }),
      },
    });

    const repo = new SqlitePosRepository(mock.adapter);
    await repo.initialize();

    await Promise.all([
      repo.savePrinters(TAQUERIA_IDS.store, []),
      repo.savePosPages(TAQUERIA_IDS.store, []),
      repo.saveTaxChargeRules(TAQUERIA_IDS.store, []),
      repo.saveKdsStationAssignments(TAQUERIA_IDS.store, { K1: [TAQUERIA_IDS.stationPlancha] }),
    ]);

    expect(mock.getMaxConcurrentTransactions()).toBe(1);
  });

  it('upserts variant availability when UPDATE affects 0 rows', async () => {
    const mock = createMockDb({
      orgCount: 1,
      variantUpdateChanges: 0,
      localConfig: {
        [SQLITE_MIGRATION_V1_SENTINEL_KEY]: JSON.stringify({ migratedAt: '2026-01-01' }),
      },
    });

    const repo = new SqlitePosRepository(mock.adapter);
    await repo.initialize();

    await repo.setVariantAvailability(TAQUERIA_IDS.store, 'var-new-1', false, 0);

    expect(
      mock.runCalls.some((c) => /UPDATE variant_store_overrides/i.test(c.sql))
    ).toBe(true);
    expect(
      mock.runCalls.some((c) => /INSERT INTO variant_store_overrides/i.test(c.sql))
    ).toBe(true);
  });
});
