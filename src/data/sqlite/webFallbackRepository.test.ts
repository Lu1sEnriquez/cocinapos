import { describe, expect, it } from 'vitest';
import type { PrinterConfig } from '@/data/device-config/schemas';
import type { TaxChargeRule } from '@/domain/pricing/taxCharges';
import type { ShiftRecord } from '@/domain/shifts/shift';
import type { PersistedOrderRecord, RefundRecord } from '../repository';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '../seed/taqueriaSeed';
import {
  SQLITE_MIGRATION_V1_SENTINEL_KEY,
  UI_PREFS_STORAGE_KEY,
} from './legacyMigration';
import {
  WebFallbackPosRepository,
  type WebStorageLike,
} from './webFallbackRepository';

class MemoryStorage implements WebStorageLike {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function makeOrder(id: string, displayNumber: string, totalCents = 12000): PersistedOrderRecord {
  const now = '2026-12-18T18:00:00.000Z';
  return {
    id,
    storeId: TAQUERIA_IDS.store,
    deviceId: TAQUERIA_IDS.device,
    businessDate: '2026-12-18',
    displayNumber,
    source: 'POS',
    approvalStatus: 'APPROVED',
    status: 'PAID',
    diningOptionId: TAQUERIA_IDS.doDineIn,
    tableId: null,
    customerId: null,
    customerNameSnapshot: null,
    customerPhoneSnapshot: null,
    orderName: `Mostrador ${displayNumber}`,
    subtotalCents: totalCents,
    discountCents: 0,
    taxCents: 0,
    tipCents: 0,
    totalCents,
    paidCents: totalCents,
    notes: null,
    createdBy: TAQUERIA_IDS.userOwner,
    createdAt: now,
    updatedAt: now,
    closedAt: now,
    batches: [],
    items: [],
  };
}

describe('WebFallbackPosRepository', () => {
  it('round-trips catalog, store settings, floor, printers, tax rules, pages, staff, customers, shifts, payments, and refunds across restarts', async () => {
    const storage = new MemoryStorage();
    const repo = new WebFallbackPosRepository(storage);
    await repo.initialize();

    const catalog = await repo.loadCatalog();
    const customProductId = 'prod-custom-star';
    const customVariantId = 'var-custom-star';
    const updatedCatalog = {
      ...catalog,
      categories: [
        ...catalog.categories,
        {
          id: 'cat-postres',
          organizationId: catalog.organizationId,
          name: 'Postres',
          color: '#DB2777',
          sortOrder: 99,
          imageUrl: 'https://cdn.example.com/postres.jpg',
        },
      ],
      diningOptions: catalog.diningOptions.map((d) =>
        d.code === 'DELIVERY'
          ? { ...d, priceMarkupBps: 1500, commissionBps: 2500, fixedFeeCents: 1500 }
          : d
      ),
      paymentMethods: catalog.paymentMethods.map((m) =>
        m.methodType === 'CARD'
          ? { ...m, commissionBps: 360, surchargeBps: 350, passFeeToCustomer: true }
          : m
      ),
      products: [
        ...catalog.products,
        {
          product: {
            id: customProductId,
            organizationId: catalog.organizationId,
            categoryId: 'cat-postres',
            name: 'Flan Casero',
            productType: 'SINGLE' as const,
            prepMinutes: 2,
            sellStandalone: true,
          },
          tileColor: '#FCE7F3',
          tileForm: 'STAR' as const,
          imageUrl: 'https://cdn.example.com/flan.jpg',
        },
      ],
      variants: [
        ...catalog.variants,
        {
          id: customVariantId,
          productId: customProductId,
          sku: 'FLAN-01',
          option1Value: null,
          option2Value: null,
          pricingType: 'FIXED' as const,
          defaultPriceCents: 6500,
          costCents: 2000,
          isDefault: true,
        },
      ],
      modifiers: catalog.modifiers.map((m, idx) =>
        idx === 0 ? { ...m, iconName: 'flame', imageUrl: 'asset://chili' } : m
      ),
    };
    await repo.saveCatalogSnapshot(updatedCatalog);

    // Upsert availability for brand-new variant that had no override yet
    await repo.setVariantAvailability(catalog.storeId, customVariantId, false, 0);

    await repo.saveStoreSettings(catalog.storeId, catalog.organizationId, {
      storeProfile: {
        organizationName: 'Asadero Norteño',
        storeName: 'Sucursal Norte',
        logoUrl: null,
        phone: '662-555-0100',
        address: 'Blvd. Kino #100',
        receiptFooter: 'Vuelve pronto',
      },
      kdsMode: 'TWO_STEP',
      pinSecurity: {
        pinLockEnabled: false,
        lockDeviceMode: false,
        requirePinForVoidAndRefund: true,
      },
      autoPrintKitchenOnSend: true,
      catalogUpdatedAt: '2026-12-18T19:00:00.000Z',
      floorMapGrid: { cols: 14, rows: 12 },
      seedVersion: 2,
    });

    await repo.saveFloorRoomsAndTables(
      catalog.storeId,
      [
        {
          id: 'room-vip',
          name: 'Patio VIP',
          sortOrder: 1,
          cols: 14,
          rows: 12,
          elements: [
            {
              id: 'el-bar-1',
              roomId: 'room-vip',
              type: 'BAR',
              label: 'Barra Principal',
              x: 0,
              y: 0,
              spanW: 4,
              spanH: 2,
              rotationDeg: 0,
              color: '#334155',
            },
          ],
        },
      ],
      [
        {
          id: 'tbl-vip-1',
          storeId: catalog.storeId,
          roomId: 'room-vip',
          zone: 'Patio VIP',
          name: 'VIP 1',
          capacity: 8,
          sortOrder: 1,
          shape: 'OVAL',
          gridX: 4,
          gridY: 4,
          spanW: 4,
          spanH: 2,
          rotationDeg: 0,
        },
      ]
    );

    const printer: PrinterConfig = {
      id: 'prt-1',
      name: 'Cocina Plancha',
      connectionType: 'TCP_LAN',
      address: '192.168.1.50',
      port: 9100,
      paperWidthMm: 80,
      printsReceipts: false,
      printsKitchen: true,
      opensCashDrawer: false,
      stationIds: [TAQUERIA_IDS.stationPlancha],
      isEnabled: true,
    };
    await repo.savePrinters(catalog.storeId, [printer]);

    const taxRule: TaxChargeRule = {
      id: 'tax-iva',
      name: 'IVA 16%',
      rateBps: 1600,
      taxType: 'ADDED',
      isActive: true,
      scope: 'ALL_ITEMS',
      categoryIds: [],
      productIds: [],
      excludedCategoryIds: [],
      excludedProductIds: [],
      paymentMethodIds: [],
      diningOptionIds: [],
    };
    await repo.saveTaxChargeRules(catalog.storeId, [taxRule]);

    await repo.savePosPages(catalog.storeId, [
      { id: 'pg-custom', name: 'Especiales', columns: 4, rows: 4, slots: { 0: customProductId } },
    ]);
    await repo.saveKdsStationAssignments(catalog.storeId, {
      K1: [TAQUERIA_IDS.stationPlancha],
    });
    await repo.saveStaffMembers(catalog.storeId, catalog.organizationId, [
      {
        id: TAQUERIA_IDS.userOwner,
        name: 'Luis Owner',
        role: 'OWNER',
        pin: '9876',
        isActive: true,
        updatedAt: '2026-12-18T19:00:00.000Z',
      },
    ]);
    await repo.saveCustomers(catalog.organizationId, [
      {
        id: 'cust-1',
        organizationId: catalog.organizationId,
        name: 'Ana Ruiz',
        phone: '662-111-2222',
        defaultAddress: 'Calle 5',
        notes: 'Sin cebolla',
      },
    ]);

    const shift: ShiftRecord = {
      id: 'shift-1',
      storeId: catalog.storeId,
      openedByName: 'Luis Owner',
      closedByName: null,
      openingCashCents: 100000,
      status: 'OPEN',
      openedAt: '2026-12-18T14:00:00.000Z',
      closedAt: null,
      countedCashCents: null,
      closingNotes: null,
      movements: [],
      payments: [],
      closedSummary: null,
    };
    await repo.saveShift(catalog.storeId, shift);
    await repo.saveCashMovement(shift.id, {
      id: 'mv-1',
      shiftId: shift.id,
      type: 'PAY_OUT',
      amountCents: 25000,
      reason: 'Compra hielo',
      actorName: 'Luis Owner',
      createdAt: '2026-12-18T15:00:00.000Z',
    });

    const order = makeOrder('ord-1', 'A-001', 12000);
    await repo.recordPayment(
      {
        id: 'pay-1',
        orderId: order.id,
        shiftId: shift.id,
        paymentMethodId: TAQUERIA_IDS.pmCard,
        paymentMethodNameSnapshot: 'Tarjeta Terminal',
        methodTypeSnapshot: 'CARD',
        commissionBpsSnapshot: 360,
        idempotencyKey: 'idem-1',
        amountCents: 12000,
        tenderedCents: 12000,
        changeCents: 0,
        tipCents: 1500,
        createdBy: TAQUERIA_IDS.userOwner,
        createdAt: '2026-12-18T18:05:00.000Z',
      },
      order
    );

    const refund: RefundRecord = {
      id: 'ref-1',
      orderId: order.id,
      orderDisplayNumber: 'A-001',
      amountCents: 3000,
      reason: 'Bebida derramada',
      itemIds: ['item-1'],
      methodType: 'CASH',
      createdAt: '2026-12-18T18:20:00.000Z',
    };
    await repo.saveRefund(refund, TAQUERIA_IDS.pmCash);

    // Simulate cold app reload with a fresh repository instance on the same storage
    const reloaded = new WebFallbackPosRepository(storage);
    await reloaded.initialize();

    const loadedCatalog = await reloaded.loadCatalog();
    const loadedStoreState = await reloaded.loadStoreState();
    const loadedShifts = await reloaded.loadShifts();
    const loadedRefunds = await reloaded.loadRefunds();
    const loadedPaymentInfo = await reloaded.loadPaymentInfoByOrderId();

    expect(loadedCatalog.products.find((p) => p.product.id === customProductId)?.tileForm).toBe('STAR');
    expect(loadedCatalog.categories.find((c) => c.id === 'cat-postres')?.imageUrl).toBe(
      'https://cdn.example.com/postres.jpg'
    );
    expect(
      loadedCatalog.overrides.find((o) => o.variantId === customVariantId)?.isAvailable
    ).toBe(false);
    expect(loadedCatalog.modifiers[0]?.iconName).toBe('flame');
    expect(loadedCatalog.diningOptions.find((d) => d.code === 'DELIVERY')?.priceMarkupBps).toBe(1500);
    expect(loadedCatalog.paymentMethods.find((m) => m.methodType === 'CARD')?.passFeeToCustomer).toBe(true);

    expect(loadedStoreState.kdsMode).toBe('TWO_STEP');
    expect(loadedStoreState.storeProfile.organizationName).toBe('Asadero Norteño');
    expect(loadedStoreState.autoPrintKitchenOnSend).toBe(true);
    expect(loadedStoreState.floorRooms[0]?.elements[0]?.label).toBe('Barra Principal');
    expect(loadedStoreState.printers).toHaveLength(1);
    expect(loadedStoreState.taxChargeRules[0]?.name).toBe('IVA 16%');
    expect(loadedStoreState.posPages[0]?.id).toBe('pg-custom');
    expect(loadedStoreState.kdsStationAssignments).toEqual({
      K1: [TAQUERIA_IDS.stationPlancha],
    });
    expect(loadedStoreState.staffMembers[0]?.pin).toBe('9876');
    expect(loadedStoreState.customers[0]?.name).toBe('Ana Ruiz');

    expect(loadedShifts).toHaveLength(1);
    expect(loadedShifts[0]?.movements).toHaveLength(1);
    expect(loadedShifts[0]?.payments).toHaveLength(1);
    expect(loadedShifts[0]?.payments[0]?.paymentMethodName).toBe('Tarjeta Terminal');
    expect(loadedShifts[0]?.payments[0]?.commissionBpsSnapshot).toBe(360);

    expect(loadedRefunds).toEqual([refund]);
    expect(loadedPaymentInfo[order.id]).toEqual({
      methodName: 'Tarjeta Terminal',
      tenderedCents: 12000,
      changeCents: 0,
    });
  });

  it('migrates legacy cocina_pos_ui_prefs_v1 once without duplicating payments or losing orders', async () => {
    const storage = new MemoryStorage();
    const seed = buildTaqueriaSeedData();
    const existingOrder = makeOrder('ord-legacy-1', 'A-007', 15000);

    // Pre-existing web state from old app version (has order + payment without shiftId/snapshot)
    storage.setItem(
      'cocina_pos_v3_web_state',
      JSON.stringify({
        catalog: seed,
        orders: [existingOrder],
        payments: [
          {
            id: 'pay-legacy-1',
            orderId: existingOrder.id,
            paymentMethodId: TAQUERIA_IDS.pmCash,
            idempotencyKey: 'idem-legacy-1',
            amountCents: 15000,
            tenderedCents: 20000,
            changeCents: 5000,
            tipCents: 0,
            createdBy: TAQUERIA_IDS.userOwner,
            createdAt: '2026-12-17T12:00:00.000Z',
          },
        ],
        events: [],
        counters: { '2026-12-17': 7 },
      })
    );

    // Legacy monolithic ui_prefs blob referencing the SAME payment id inside shift.payments
    storage.setItem(
      UI_PREFS_STORAGE_KEY,
      JSON.stringify({
        seedVersion: 2,
        brandThemeId: 'GREEN',
        posViewMode: 'LIST',
        kdsMode: 'TWO_STEP',
        storeProfile: { organizationName: 'Tacos El Viejo', storeName: 'Centro' },
        posPages: [
          {
            id: 'p-old',
            name: 'Clásicos',
            columns: 4,
            rows: 4,
            productIds: [TAQUERIA_IDS.prodTaco],
          },
        ],
        shifts: [
          {
            id: 'shift-legacy-1',
            storeId: TAQUERIA_IDS.store,
            openedByName: 'Cajero 1',
            closedByName: null,
            openingCashCents: 50000,
            status: 'OPEN',
            openedAt: '2026-12-17T09:00:00.000Z',
            closedAt: null,
            countedCashCents: null,
            closingNotes: null,
            movements: [],
            payments: [
              {
                id: 'pay-legacy-1',
                shiftId: 'shift-legacy-1',
                orderId: existingOrder.id,
                paymentMethodId: TAQUERIA_IDS.pmCash,
                paymentMethodName: 'Efectivo MXN',
                methodType: 'CASH',
                amountCents: 15000,
                tenderedCents: 20000,
                changeCents: 5000,
                tipCents: 0,
                commissionBpsSnapshot: 0,
                createdAt: '2026-12-17T12:00:00.000Z',
              },
            ],
            closedSummary: null,
          },
        ],
        refunds: [
          {
            id: 'ref-legacy-1',
            orderId: existingOrder.id,
            orderDisplayNumber: 'A-007',
            amountCents: 5000,
            reason: 'Error de cobro',
            itemIds: ['item-legacy-1'],
            methodType: 'CASH',
            createdAt: '2026-12-17T12:15:00.000Z',
          },
        ],
      })
    );

    const repo = new WebFallbackPosRepository(storage);
    await repo.initialize();

    const orders = await repo.loadOrders();
    const shifts = await repo.loadShifts();
    const refunds = await repo.loadRefunds();
    const storeState = await repo.loadStoreState();
    const paymentInfo = await repo.loadPaymentInfoByOrderId();

    // Order preserved and paidCents NOT doubled!
    expect(orders).toHaveLength(1);
    expect(orders[0]?.paidCents).toBe(15000);

    // Shift payment attached without duplication
    expect(shifts).toHaveLength(1);
    expect(shifts[0]?.payments).toHaveLength(1);
    expect(shifts[0]?.payments[0]?.paymentMethodName).toBe('Efectivo MXN');

    expect(refunds).toHaveLength(1);
    expect(storeState.storeProfile.organizationName).toBe('Tacos El Viejo');
    expect(storeState.kdsMode).toBe('TWO_STEP');
    expect(storeState.posPages[0]?.slots).toEqual({ 0: TAQUERIA_IDS.prodTaco });
    expect(paymentInfo[existingOrder.id]?.methodName).toBe('Efectivo MXN');

    // Legacy prefs slimmed down to local-only keys & sentinel written
    const slimRaw = storage.getItem(UI_PREFS_STORAGE_KEY);
    expect(slimRaw).not.toBeNull();
    const slimParsed = JSON.parse(slimRaw!);
    expect(slimParsed).toEqual({ brandThemeId: 'GREEN', posViewMode: 'LIST' });
    expect(storage.getItem(SQLITE_MIGRATION_V1_SENTINEL_KEY)).not.toBeNull();

    // Re-initializing a second instance must be idempotent
    const repo2 = new WebFallbackPosRepository(storage);
    await repo2.initialize();
    const ordersAfterSecondInit = await repo2.loadOrders();
    expect(ordersAfterSecondInit[0]?.paidCents).toBe(15000);
  });
});
