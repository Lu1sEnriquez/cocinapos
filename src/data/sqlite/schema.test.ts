import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SQLITE_ADDITIVE_COLUMN_MIGRATIONS,
  SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS,
  SQLITE_SYNCED_SCHEMA_STATEMENTS,
} from './schema';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const pgSchemaSql = fs.readFileSync(
  path.resolve(currentDir, '../../../db/schema.sql'),
  'utf8'
);
const sqliteSchemaSql = SQLITE_SYNCED_SCHEMA_STATEMENTS.join('\n');

function extractCreateTableBlock(sql: string, tableName: string): string {
  const regex = new RegExp(
    `CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${tableName}\\s*\\([\\s\\S]*?\\);`,
    'i'
  );
  const match = sql.match(regex);
  if (!match) {
    throw new Error(`CREATE TABLE block not found for "${tableName}"`);
  }
  return match[0];
}

describe('SQLite & PostgreSQL schema parity', () => {
  const newSyncedTables = [
    'floor_rooms',
    'floor_elements',
    'printers',
    'tax_charge_rules',
    'pos_pages',
    'kds_station_assignments',
  ] as const;

  it('includes all 6 new synced tables in both SQLite and PostgreSQL schemas', () => {
    for (const table of newSyncedTables) {
      expect(() => extractCreateTableBlock(sqliteSchemaSql, table)).not.toThrow();
      expect(() => extractCreateTableBlock(pgSchemaSql, table)).not.toThrow();
    }
  });

  it('defines floor_rooms before dining_tables so foreign keys resolve cleanly', () => {
    const sqliteFloorRoomsIdx = sqliteSchemaSql.indexOf('CREATE TABLE IF NOT EXISTS floor_rooms');
    const sqliteDiningTablesIdx = sqliteSchemaSql.indexOf('CREATE TABLE IF NOT EXISTS dining_tables');
    expect(sqliteFloorRoomsIdx).toBeGreaterThan(-1);
    expect(sqliteFloorRoomsIdx).toBeLessThan(sqliteDiningTablesIdx);

    const pgFloorRoomsIdx = pgSchemaSql.indexOf('CREATE TABLE floor_rooms');
    const pgDiningTablesIdx = pgSchemaSql.indexOf('CREATE TABLE dining_tables');
    expect(pgFloorRoomsIdx).toBeGreaterThan(-1);
    expect(pgFloorRoomsIdx).toBeLessThan(pgDiningTablesIdx);
  });

  it('supports STAR tile_form on products in both SQLite and PostgreSQL schemas', () => {
    const sqliteProducts = extractCreateTableBlock(sqliteSchemaSql, 'products');
    const pgProducts = extractCreateTableBlock(pgSchemaSql, 'products');

    expect(sqliteProducts).toContain("CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON','STAR'))");
    expect(pgProducts).toContain("CHECK (tile_form IN ('SQUARE','CIRCLE','HEXAGON','STAR'))");
  });

  it('has parity for every additive column across schema.ts, db/schema.sql, and SQLITE_ADDITIVE_COLUMN_MIGRATIONS', () => {
    const expectedColumnsByTable: Record<string, string[]> = {
      stores: ['slug'],
      categories: ['image_url'],
      dining_options: ['price_markup_bps', 'commission_bps', 'fixed_fee_cents'],
      payment_methods: ['commission_bps', 'surcharge_bps', 'pass_fee_to_customer'],
      floor_rooms: [
        'background_color',
        'background_image_uri',
        'background_opacity',
        'table_overlay_opacity',
        'background_fit',
        'canvas_aspect_ratio',
      ],
      floor_elements: ['canvas_x', 'canvas_y', 'canvas_w', 'canvas_h'],
      dining_tables: [
        'room_id',
        'color',
        'shape',
        'grid_x',
        'grid_y',
        'span_w',
        'span_h',
        'rotation_deg',
        'canvas_x',
        'canvas_y',
        'canvas_w',
        'canvas_h',
      ],
      modifiers: ['icon_name', 'image_url'],
      shifts: ['opened_by_name', 'closed_by_name', 'closing_notes', 'closed_summary_json'],
      cash_movements: ['actor_name'],
      payments: [
        'payment_method_name_snapshot',
        'method_type_snapshot',
        'commission_bps_snapshot',
      ],
      refunds: ['order_display_number', 'method_type'],
      printers: ['printer_scope', 'owner_device_code'],
    };

    const migrationKeys = new Set(
      SQLITE_ADDITIVE_COLUMN_MIGRATIONS.map((m) => `${m.table}.${m.column}`)
    );

    for (const [table, columns] of Object.entries(expectedColumnsByTable)) {
      const sqliteBlock = extractCreateTableBlock(sqliteSchemaSql, table);
      const pgBlock = extractCreateTableBlock(pgSchemaSql, table);

      for (const col of columns) {
        expect(sqliteBlock, `SQLite ${table}.${col}`).toMatch(new RegExp(`\\b${col}\\b`));
        expect(pgBlock, `PG ${table}.${col}`).toMatch(new RegExp(`\\b${col}\\b`));
        expect(migrationKeys.has(`${table}.${col}`), `Migration ${table}.${col}`).toBe(true);
      }
    }
  });

  it('includes required partial unique and performance indexes in both schemas', () => {
    const requiredIndexes = [
      'uq_stores_slug_active',
      'idx_floor_elements_room',
      'uq_kds_station_assignments_active',
    ];
    for (const indexName of requiredIndexes) {
      expect(sqliteSchemaSql).toContain(indexName);
      expect(pgSchemaSql).toContain(indexName);
    }
  });

  it('retains local-only SQLite tables', () => {
    const localSql = SQLITE_LOCAL_ONLY_SCHEMA_STATEMENTS.join('\n');
    expect(localSql).toContain('local_device_config');
    expect(localSql).toContain('local_order_counters');
    expect(localSql).toContain('local_print_jobs');
  });
});
