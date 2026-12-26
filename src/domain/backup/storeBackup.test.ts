import { describe, expect, it } from 'vitest';
import { buildTaqueriaSeedData } from '../../data/seed/taqueriaSeed';
import { buildDefaultStaffMembers, DEFAULT_PIN_SECURITY_SETTINGS } from '../auth/pinAuth';
import {
  parseStoreBackupJson,
  serializeStoreBackup,
  STORE_BACKUP_PROTOCOL,
  type StoreBackupInput,
} from './storeBackup';

function makeSampleBackupInput(): StoreBackupInput {
  const catalog = buildTaqueriaSeedData();
  const staff = buildDefaultStaffMembers('2026-12-26T08:00:00.000Z');
  return {
    exportedAt: '2026-12-26T09:30:00.000Z',
    storeProfile: {
      organizationName: catalog.organizationName,
      storeName: catalog.storeName,
      logoUrl: null,
      phone: '662-000-0000',
      address: 'Blvd. Kino 123',
      receiptFooter: '¡Gracias por su visita!',
    },
    kdsMode: 'ONE_TAP',
    pinSecurity: { ...DEFAULT_PIN_SECURITY_SETTINGS },
    autoPrintKitchenOnSend: true,
    catalog,
    floorRooms: [
      {
        id: 'room-1',
        name: 'Salón',
        sortOrder: 1,
        cols: 12,
        rows: 10,
        elements: [],
      },
    ],
    printers: [
      {
        id: 'pr-1',
        name: 'Caja Principal',
        connectionType: 'TCP_LAN',
        printerScope: 'SHARED',
        ownerDeviceCode: null,
        address: '192.168.1.200',
        port: 9100,
        paperWidthMm: 80,
        printsReceipts: true,
        printsKitchen: false,
        opensCashDrawer: true,
        stationIds: [],
        isEnabled: true,
      },
    ],
    taxChargeRules: [],
    posPages: catalog.defaultPages,
    kdsStationAssignments: { K1: [catalog.stations[0]?.id ?? 'st-1'] },
    staffMembers: staff,
    customers: catalog.customers,
    orders: [
      {
        id: 'ord-1',
        storeId: catalog.storeId,
        deviceId: catalog.deviceId,
        businessDate: '2026-12-26',
        displayNumber: 'A-001',
        source: 'POS',
        approvalStatus: 'APPROVED',
        status: 'PAID',
        diningOptionId: catalog.diningOptions[0]?.id ?? null,
        tableId: null,
        orderName: 'Mostrador A-001',
        subtotalCents: 12000,
        discountCents: 0,
        taxCents: 0,
        tipCents: 0,
        totalCents: 12000,
        paidCents: 12000,
        notes: null,
        createdBy: catalog.defaultUserId,
        createdAt: '2026-12-26T08:15:00.000Z',
        updatedAt: '2026-12-26T08:20:00.000Z',
        closedAt: '2026-12-26T08:20:00.000Z',
        batches: [],
        items: [],
      },
    ],
    shifts: [
      {
        id: 'shift-1',
        storeId: catalog.storeId,
        openedByName: 'Propietario',
        closedByName: null,
        openingCashCents: 50000,
        status: 'OPEN',
        openedAt: '2026-12-26T08:00:00.000Z',
        closedAt: null,
        countedCashCents: null,
        closingNotes: null,
        movements: [],
        payments: [],
        closedSummary: null,
      },
    ],
    refunds: [],
    paymentInfoByOrderId: {
      'ord-1': {
        methodName: 'Efectivo',
        tenderedCents: 15000,
        changeCents: 3000,
      },
    },
  };
}

describe('storeBackup serialize/parse', () => {
  it('round-trips a full backup payload with accurate summary counts and filename', () => {
    const sample = makeSampleBackupInput();
    const serialized = serializeStoreBackup(sample);

    expect(serialized.filename).toBe('cocinapos-respaldo-2026-12-26.json');
    expect(serialized.ordersCount).toBe(1);
    expect(serialized.productsCount).toBe(sample.catalog.products.length);
    expect(serialized.sizeKb).toBeGreaterThanOrEqual(1);

    const parsed = parseStoreBackupJson(serialized.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.backup.protocol).toBe(STORE_BACKUP_PROTOCOL);
    expect(parsed.backup.appVersion).toBe('1.0.0');
    expect(parsed.backup.orders).toHaveLength(1);
    expect(parsed.backup.printers).toHaveLength(1);
    expect(parsed.backup.shifts).toHaveLength(1);
    expect(parsed.backup.paymentInfoByOrderId['ord-1']?.changeCents).toBe(3000);

    expect(parsed.summary).toEqual({
      storeName: `${sample.storeProfile.organizationName} — ${sample.storeProfile.storeName}`,
      exportedAt: '2026-12-26T09:30:00.000Z',
      ordersCount: 1,
      productsCount: sample.catalog.products.length,
      categoriesCount: sample.catalog.categories.length,
      customersCount: sample.customers.length,
      staffCount: sample.staffMembers.length,
      shiftsCount: 1,
      refundsCount: 0,
      printersCount: 1,
    });
  });

  it('rejects empty input and invalid JSON with clear Spanish errors', () => {
    const emptyRes = parseStoreBackupJson('   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error).toMatch(/vacío/i);
    }

    const badJsonRes = parseStoreBackupJson('{not valid json');
    expect(badJsonRes.ok).toBe(false);
    if (!badJsonRes.ok) {
      expect(badJsonRes.error).toMatch(/JSON válido/i);
    }
  });

  it('rejects unsupported protocol versions and corrupted backup structures', () => {
    const wrongProto = parseStoreBackupJson(
      JSON.stringify({ protocol: 'OTHER_BACKUP_V9' })
    );
    expect(wrongProto.ok).toBe(false);
    if (!wrongProto.ok) {
      expect(wrongProto.error).toContain(STORE_BACKUP_PROTOCOL);
    }

    const missingCatalog = parseStoreBackupJson(
      JSON.stringify({
        protocol: STORE_BACKUP_PROTOCOL,
        storeProfile: { organizationName: 'Org', storeName: 'Sucursal' },
      })
    );
    expect(missingCatalog.ok).toBe(false);
    if (!missingCatalog.ok) {
      expect(missingCatalog.error).toMatch(/catálogo/i);
    }
  });
});
