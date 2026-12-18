import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '../../data/repository';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '../../data/seed/taqueriaSeed';
import type { ShiftRecord } from '../shifts/shift';
import type { OrderItemDraft } from '../types';
import { buildSalesReport, isHourInRange } from './salesReport';

function makeOrderItem(overrides: Partial<OrderItemDraft>): OrderItemDraft {
  return {
    id: overrides.id ?? 'item-1',
    orderId: overrides.orderId ?? 'ord-1',
    kitchenBatchId: overrides.kitchenBatchId ?? null,
    parentItemId: overrides.parentItemId ?? null,
    comboSlotId: overrides.comboSlotId ?? null,
    productId: overrides.productId ?? TAQUERIA_IDS.prodTaco,
    variantId: overrides.variantId ?? 'var-taco',
    stationId: overrides.stationId ?? TAQUERIA_IDS.stationPlancha,
    productNameSnapshot: overrides.productNameSnapshot ?? 'Taco al Pastor',
    variantNameSnapshot: overrides.variantNameSnapshot ?? null,
    seatNumber: overrides.seatNumber ?? 1,
    courseNumber: overrides.courseNumber ?? 1,
    quantity: overrides.quantity ?? 1,
    unitPriceCents: overrides.unitPriceCents ?? 2500,
    allocatedPriceCents: overrides.allocatedPriceCents ?? 2500,
    unitCostCents: overrides.unitCostCents ?? 0,
    discountCents: overrides.discountCents ?? 0,
    taxCents: overrides.taxCents ?? 0,
    totalCents: overrides.totalCents ?? 2500,
    prepMinutes: overrides.prepMinutes ?? 3,
    prepStatus: overrides.prepStatus ?? 'SERVED',
    fireAt: overrides.fireAt ?? null,
    startedAt: overrides.startedAt ?? null,
    readyAt: overrides.readyAt ?? null,
    servedAt: overrides.servedAt ?? null,
    notes: overrides.notes ?? null,
    hasAllergy: overrides.hasAllergy ?? false,
    voidReason: overrides.voidReason ?? null,
    voidedBy: overrides.voidedBy ?? null,
    voidedAt: overrides.voidedAt ?? null,
    modifiers: overrides.modifiers ?? [],
  };
}

function makeOrder(overrides: Partial<PersistedOrderRecord>): PersistedOrderRecord {
  return {
    id: overrides.id ?? 'ord-1',
    storeId: TAQUERIA_IDS.store,
    deviceId: TAQUERIA_IDS.device,
    businessDate: overrides.businessDate ?? '2026-12-14',
    displayNumber: overrides.displayNumber ?? 'A001',
    source: overrides.source ?? 'POS',
    approvalStatus: 'APPROVED',
    status: overrides.status ?? 'PAID',
    diningOptionId: overrides.diningOptionId ?? TAQUERIA_IDS.doDineIn,
    tableId: overrides.tableId !== undefined ? overrides.tableId : 'table-1',
    orderName: overrides.orderName ?? 'Mesa 1',
    subtotalCents: overrides.subtotalCents ?? 10000,
    discountCents: overrides.discountCents ?? 0,
    taxCents: 0,
    tipCents: overrides.tipCents ?? 0,
    totalCents: overrides.totalCents ?? 10000,
    paidCents: overrides.paidCents ?? 10000,
    notes: null,
    createdBy: null,
    createdAt: overrides.createdAt ?? '2026-12-14T14:15:00.000',
    updatedAt: overrides.updatedAt ?? '2026-12-14T14:20:00.000',
    closedAt: overrides.closedAt !== undefined ? overrides.closedAt : '2026-12-14T14:25:00.000',
    batches: [],
    items: overrides.items ?? [],
  };
}

describe('buildSalesReport', () => {
  const catalog = buildTaqueriaSeedData();

  it('filters orders accurately across TODAY, LAST_7_DAYS, and ALL', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({ id: 'o-today', businessDate: '2026-12-14', subtotalCents: 5000, totalCents: 5000, paidCents: 5000 }),
      makeOrder({ id: 'o-6days', businessDate: '2026-12-08', subtotalCents: 7000, totalCents: 7000, paidCents: 7000 }),
      makeOrder({ id: 'o-7days', businessDate: '2026-12-07', subtotalCents: 9000, totalCents: 9000, paidCents: 9000 }),
    ];

    const today = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });
    expect(today.paidOrdersCount).toBe(1);
    expect(today.netSalesCents).toBe(5000);

    const week = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'LAST_7_DAYS',
      referenceBusinessDate: '2026-12-14',
    });
    expect(week.paidOrdersCount).toBe(2);
    expect(week.netSalesCents).toBe(12000);

    const all = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'ALL',
      referenceBusinessDate: '2026-12-14',
    });
    expect(all.paidOrdersCount).toBe(3);
    expect(all.netSalesCents).toBe(21000);
  });

  it('computes net sales, discounts, refunds, tips, average ticket, and voided count', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-1',
        subtotalCents: 20000,
        discountCents: 2000,
        tipCents: 1800,
        totalCents: 19800,
        paidCents: 19800,
      }),
      makeOrder({
        id: 'o-2',
        subtotalCents: 10000,
        discountCents: 0,
        tipCents: 0,
        totalCents: 10000,
        paidCents: 10000,
      }),
      makeOrder({
        id: 'o-void',
        status: 'VOIDED',
        closedAt: null,
        subtotalCents: 8000,
        totalCents: 8000,
        paidCents: 0,
      }),
    ];

    const report = buildSalesReport({
      orders,
      refunds: [
        {
          id: 'ref-1',
          orderId: 'o-2',
          orderDisplayNumber: 'A002',
          amountCents: 3000,
          reason: 'Error de cobro',
          itemIds: [],
          methodType: 'CASH',
          createdAt: '2026-12-14T15:00:00.000',
        },
      ],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });

    expect(report.grossSalesCents).toBe(30000);
    expect(report.discountsCents).toBe(2000);
    expect(report.refundsCents).toBe(3000);
    expect(report.netSalesCents).toBe(25000);
    expect(report.tipsCents).toBe(1800);
    expect(report.totalCollectedCents).toBe(26800);
    expect(report.paidOrdersCount).toBe(2);
    expect(report.voidedOrdersCount).toBe(1);
    expect(report.averageTicketCents).toBe(12500);
  });

  it('aggregates combo revenue with child upgrades without double-counting combo children', () => {
    const comboOrder = makeOrder({
      id: 'o-combo',
      subtotalCents: 13500,
      totalCents: 13500,
      paidCents: 13500,
      items: [
        makeOrderItem({
          id: 'combo-root',
          orderId: 'o-combo',
          parentItemId: null,
          productId: TAQUERIA_IDS.prodCombo3Tacos,
          productNameSnapshot: 'Combo 3 Tacos + Bebida',
          quantity: 1,
          unitPriceCents: 11000,
          totalCents: 11000,
        }),
        makeOrderItem({
          id: 'combo-child-1',
          orderId: 'o-combo',
          parentItemId: 'combo-root',
          comboSlotId: 'slot-tacos',
          productId: TAQUERIA_IDS.prodTaco,
          productNameSnapshot: 'Taco de Arrachera',
          quantity: 3,
          unitPriceCents: 0,
          totalCents: 1500,
        }),
        makeOrderItem({
          id: 'combo-child-voided',
          orderId: 'o-combo',
          parentItemId: 'combo-root',
          comboSlotId: 'slot-bebida',
          productId: TAQUERIA_IDS.prodAgua,
          productNameSnapshot: 'Agua',
          quantity: 1,
          unitPriceCents: 0,
          totalCents: 1000,
          prepStatus: 'VOIDED',
        }),
        makeOrderItem({
          id: 'single-taco',
          orderId: 'o-combo',
          parentItemId: null,
          productId: TAQUERIA_IDS.prodTaco,
          productNameSnapshot: 'Taco al Pastor',
          quantity: 2,
          unitPriceCents: 2500,
          totalCents: 5000,
        }),
      ],
    });

    const report = buildSalesReport({
      orders: [comboOrder],
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });

    expect(report.topProducts).toHaveLength(2);
    const standaloneTaco = report.topProducts.find(
      (p) => p.productId === TAQUERIA_IDS.prodTaco
    );
    const combo = report.topProducts.find(
      (p) => p.productId === TAQUERIA_IDS.prodCombo3Tacos
    );

    expect(standaloneTaco?.quantitySold).toBe(2);
    expect(standaloneTaco?.revenueCents).toBe(5000);
    expect(standaloneTaco?.isCombo).toBe(false);

    expect(combo?.quantitySold).toBe(1);
    expect(combo?.revenueCents).toBe(12500);
    expect(combo?.isCombo).toBe(true);
  });

  it('resolves payment methods from shift entries and paymentInfoByOrderId fallback', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({ id: 'o-shift', subtotalCents: 10000, totalCents: 11000, paidCents: 11000, tipCents: 1000 }),
      makeOrder({ id: 'o-fallback-card', subtotalCents: 5000, totalCents: 5500, paidCents: 5500, tipCents: 500 }),
      makeOrder({ id: 'o-fallback-cash', subtotalCents: 3500, totalCents: 3500, paidCents: 3500 }),
    ];

    const shifts: ShiftRecord[] = [
      {
        id: 'shift-1',
        storeId: TAQUERIA_IDS.store,
        openedByName: 'Caja',
        closedByName: null,
        openingCashCents: 100000,
        status: 'OPEN',
        openedAt: '2026-12-14T09:00:00.000',
        closedAt: null,
        countedCashCents: null,
        closingNotes: null,
        movements: [],
        closedSummary: null,
        payments: [
          {
            id: 'pay-1',
            shiftId: 'shift-1',
            orderId: 'o-shift',
            paymentMethodId: TAQUERIA_IDS.pmTransfer,
            paymentMethodName: 'Transferencia',
            methodType: 'TRANSFER',
            amountCents: 11000,
            tenderedCents: 11000,
            changeCents: 0,
            tipCents: 1000,
            createdAt: '2026-12-14T12:00:00.000',
          },
        ],
      },
    ];

    const report = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts,
      paymentInfoByOrderId: {
        'o-fallback-card': {
          methodName: 'Tarjeta',
          tenderedCents: 5500,
          changeCents: 0,
        },
      },
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });

    const cash = report.byPaymentMethod.find((m) => m.methodType === 'CASH');
    const card = report.byPaymentMethod.find((m) => m.methodType === 'CARD');
    const transfer = report.byPaymentMethod.find((m) => m.methodType === 'TRANSFER');

    expect(cash?.amountCents).toBe(3500);
    expect(cash?.ordersCount).toBe(1);
    expect(card?.amountCents).toBe(5500);
    expect(card?.ordersCount).toBe(1);
    expect(transfer?.amountCents).toBe(11000);
    expect(transfer?.ordersCount).toBe(1);
    expect(cash?.sharePercent).toBe(18);
    expect(card?.sharePercent).toBe(28);
    expect(transfer?.sharePercent).toBe(55);
  });

  it('classifies dining channels accurately and stays safe on empty datasets', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-dine',
        diningOptionId: TAQUERIA_IDS.doDineIn,
        tableId: 't-1',
        subtotalCents: 10000,
      }),
      makeOrder({
        id: 'o-takeout',
        diningOptionId: TAQUERIA_IDS.doTakeout,
        tableId: null,
        subtotalCents: 6000,
      }),
      makeOrder({
        id: 'o-delivery',
        diningOptionId: TAQUERIA_IDS.doDelivery,
        tableId: null,
        subtotalCents: 4000,
      }),
    ];

    const report = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });

    expect(report.byChannel.find((c) => c.channelKey === 'DINE_IN')?.amountCents).toBe(10000);
    expect(report.byChannel.find((c) => c.channelKey === 'TAKEOUT')?.amountCents).toBe(6000);
    expect(report.byChannel.find((c) => c.channelKey === 'DELIVERY')?.amountCents).toBe(4000);

    const empty = buildSalesReport({
      orders: [],
      refunds: [],
      catalog: null,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });
    expect(empty.paidOrdersCount).toBe(0);
    expect(empty.netSalesCents).toBe(0);
    expect(empty.averageTicketCents).toBe(0);
    expect(empty.topProducts).toEqual([]);
    expect(empty.peakHours).toEqual([]);
    expect(empty.dailySales).toEqual([]);
    expect(empty.byCategory).toEqual([]);
    expect(empty.auditSummary.voidedItemsCount).toBe(0);
  });

  it('filters YESTERDAY, THIS_MONTH, and PREV_MONTH including January year rollover', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({ id: 'o-today', businessDate: '2026-01-15', subtotalCents: 4000, totalCents: 4000, paidCents: 4000 }),
      makeOrder({ id: 'o-yesterday', businessDate: '2026-01-14', subtotalCents: 6000, totalCents: 6000, paidCents: 6000 }),
      makeOrder({ id: 'o-early-jan', businessDate: '2026-01-02', subtotalCents: 3000, totalCents: 3000, paidCents: 3000 }),
      makeOrder({ id: 'o-prev-dec', businessDate: '2025-12-28', subtotalCents: 9000, totalCents: 9000, paidCents: 9000 }),
      makeOrder({ id: 'o-older-nov', businessDate: '2025-11-30', subtotalCents: 5000, totalCents: 5000, paidCents: 5000 }),
    ];

    const yesterday = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'YESTERDAY',
      referenceBusinessDate: '2026-01-15',
    });
    expect(yesterday.paidOrdersCount).toBe(1);
    expect(yesterday.netSalesCents).toBe(6000);

    const thisMonth = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'THIS_MONTH',
      referenceBusinessDate: '2026-01-15',
    });
    expect(thisMonth.paidOrdersCount).toBe(3);
    expect(thisMonth.netSalesCents).toBe(13000);
    expect(thisMonth.dailySales.map((d) => d.businessDate)).toEqual([
      '2026-01-02',
      '2026-01-14',
      '2026-01-15',
    ]);

    const prevMonth = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'PREV_MONTH',
      referenceBusinessDate: '2026-01-15',
    });
    expect(prevMonth.paidOrdersCount).toBe(1);
    expect(prevMonth.netSalesCents).toBe(9000);
    expect(prevMonth.dailySales[0]?.label).toBe('28 dic');
  });

  it('filters daytime and overnight hour ranges accurately', () => {
    expect(isHourInRange(10, { startHour: 7, endHour: 14 })).toBe(true);
    expect(isHourInRange(15, { startHour: 7, endHour: 14 })).toBe(false);
    expect(isHourInRange(22, { startHour: 20, endHour: 3 })).toBe(true);
    expect(isHourInRange(1, { startHour: 20, endHour: 3 })).toBe(true);
    expect(isHourInRange(14, { startHour: 20, endHour: 3 })).toBe(false);

    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-morning',
        subtotalCents: 4500,
        totalCents: 4500,
        paidCents: 4500,
        closedAt: '2026-12-14T09:30:00.000',
      }),
      makeOrder({
        id: 'o-evening',
        subtotalCents: 8000,
        totalCents: 8000,
        paidCents: 8000,
        closedAt: '2026-12-14T21:45:00.000',
      }),
      makeOrder({
        id: 'o-late-night',
        subtotalCents: 3500,
        totalCents: 3500,
        paidCents: 3500,
        closedAt: '2026-12-14T01:15:00.000',
      }),
    ];

    const morning = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      hourRange: { startHour: 7, endHour: 14 },
      referenceBusinessDate: '2026-12-14',
    });
    expect(morning.paidOrdersCount).toBe(1);
    expect(morning.netSalesCents).toBe(4500);

    const night = buildSalesReport({
      orders,
      refunds: [],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      hourRange: { startHour: 20, endHour: 3 },
      referenceBusinessDate: '2026-12-14',
    });
    expect(night.paidOrdersCount).toBe(2);
    expect(night.netSalesCents).toBe(11500);
  });

  it('aggregates category shares and loss-prevention audit metrics', () => {
    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-cat-1',
        displayNumber: 'A010',
        orderName: 'Mesa 4',
        subtotalCents: 11000,
        discountCents: 1000,
        totalCents: 10000,
        paidCents: 10000,
        items: [
          makeOrderItem({
            id: 'i-tacos',
            orderId: 'o-cat-1',
            productId: TAQUERIA_IDS.prodTaco,
            productNameSnapshot: 'Taco',
            quantity: 3,
            totalCents: 7500,
          }),
          makeOrderItem({
            id: 'i-agua',
            orderId: 'o-cat-1',
            productId: TAQUERIA_IDS.prodAgua,
            productNameSnapshot: 'Agua Fresca',
            quantity: 1,
            totalCents: 3500,
          }),
          makeOrderItem({
            id: 'i-voided',
            orderId: 'o-cat-1',
            productId: TAQUERIA_IDS.prodQuesadilla,
            productNameSnapshot: 'Quesadilla',
            quantity: 2,
            totalCents: 9000,
            prepStatus: 'VOIDED',
            voidReason: 'Cliente cambió de opinión',
            voidedAt: '2026-12-14T14:22:00.000',
          }),
        ],
      }),
    ];

    const report = buildSalesReport({
      orders,
      refunds: [
        {
          id: 'r-1',
          orderId: 'o-cat-1',
          orderDisplayNumber: 'A010',
          amountCents: 2000,
          reason: 'Corte parcial',
          itemIds: [],
          methodType: 'CASH',
          createdAt: '2026-12-14T15:00:00.000',
        },
      ],
      catalog,
      shifts: [],
      paymentInfoByOrderId: {},
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });

    expect(report.byCategory.length).toBe(2);
    expect(report.byCategory[0]?.label).toBe('Tacos y Plancha');
    expect(report.byCategory[0]?.amountCents).toBe(7500);
    expect(report.byCategory[0]?.sharePercent).toBe(68);
    expect(report.byCategory[1]?.label).toBe('Bebidas');
    expect(report.byCategory[1]?.amountCents).toBe(3500);

    expect(report.auditSummary.voidedItemsCount).toBe(2);
    expect(report.auditSummary.voidedItemsValueCents).toBe(9000);
    expect(report.auditSummary.discountsCents).toBe(1000);
    expect(report.auditSummary.refundsCount).toBe(1);
    expect(report.auditSummary.refundsCents).toBe(2000);
    expect(report.auditSummary.recentVoidedItems).toHaveLength(1);
    expect(report.auditSummary.recentVoidedItems[0]?.reason).toBe('Cliente cambió de opinión');
  });

  it('calculates payment and custom channel commissions and ignores surcharge rows in topProducts', () => {
    const customCatalog = {
      ...catalog,
      diningOptions: [
        ...catalog.diningOptions,
        {
          id: 'do-didi',
          storeId: TAQUERIA_IDS.store,
          name: 'DiDi Food',
          code: 'DELIVERY' as const,
          isDefault: false,
          sortOrder: 4,
          isActive: true,
          priceMarkupBps: 2500,
          commissionBps: 2800,
          fixedFeeCents: 0,
        },
      ],
    };

    const orders: PersistedOrderRecord[] = [
      makeOrder({
        id: 'o-didi',
        diningOptionId: 'do-didi',
        tableId: null,
        subtotalCents: 10000,
        totalCents: 10000,
        paidCents: 10000,
        items: [
          makeOrderItem({
            id: 'i-1',
            orderId: 'o-didi',
            productId: TAQUERIA_IDS.prodTaco,
            productNameSnapshot: 'Taco',
            quantity: 2,
            totalCents: 9640,
          }),
          makeOrderItem({
            id: 'i-surcharge',
            orderId: 'o-didi',
            productId: 'sys-payment-surcharge',
            productNameSnapshot: 'Cargo Tarjeta (+3.6%)',
            quantity: 1,
            totalCents: 360,
          }),
        ],
      }),
    ];

    const report = buildSalesReport({
      orders,
      refunds: [],
      catalog: customCatalog,
      shifts: [],
      paymentInfoByOrderId: {
        'o-didi': {
          methodName: 'Tarjeta',
          tenderedCents: 10000,
          changeCents: 0,
        },
      },
      range: 'TODAY',
      referenceBusinessDate: '2026-12-14',
    });

    expect(report.estimatedChannelFeesCents).toBe(2800); // 28% DiDi
    expect(report.estimatedPaymentFeesCents).toBe(360); // 3.6% Card
    expect(report.netAfterCommissionsCents).toBe(6840);
    expect(report.byDiningOption).toHaveLength(1);
    expect(report.byDiningOption[0]?.label).toBe('DiDi Food');
    expect(report.byDiningOption[0]?.commissionCents).toBe(2800);
    expect(report.topProducts.map((p) => p.productId)).toEqual([TAQUERIA_IDS.prodTaco]);
  });
});
