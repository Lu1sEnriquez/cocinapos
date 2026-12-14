import { describe, expect, it } from 'vitest';
import {
  computeShiftSummary,
  type CashMovementRecord,
  type ShiftPaymentEntry,
} from './shift';

const basePayment: Omit<
  ShiftPaymentEntry,
  'id' | 'methodType' | 'amountCents' | 'tipCents'
> = {
  shiftId: 'shift-1',
  orderId: 'order-1',
  paymentMethodId: 'pm-1',
  paymentMethodName: 'Efectivo',
  tenderedCents: 0,
  changeCents: 0,
  createdAt: '2026-12-07T18:00:00.000Z',
};

describe('computeShiftSummary', () => {
  it('calculates exact balanced drawer with opening cash, cash sales, pay-ins and pay-outs', () => {
    const movements: CashMovementRecord[] = [
      {
        id: 'm1',
        shiftId: 'shift-1',
        type: 'PAY_IN',
        amountCents: 20000, // +$200 morralla
        reason: 'Cambio / Morralla',
        actorName: 'Caja',
        createdAt: '2026-12-07T18:10:00.000Z',
      },
      {
        id: 'm2',
        shiftId: 'shift-1',
        type: 'PAY_OUT',
        amountCents: 15000, // -$150 hielo
        reason: 'Compra de hielo',
        actorName: 'Caja',
        createdAt: '2026-12-07T19:00:00.000Z',
      },
    ];

    const payments: ShiftPaymentEntry[] = [
      { ...basePayment, id: 'p1', methodType: 'CASH', amountCents: 35000, tipCents: 0 },
      { ...basePayment, id: 'p2', methodType: 'CASH', amountCents: 12000, tipCents: 1000 },
    ];

    // Expected = 100000 + 47000 + 20000 - 15000 = 152000 ($1,520.00)
    const summary = computeShiftSummary({
      openingCashCents: 100000,
      movements,
      payments,
      countedCashCents: 152000,
    });

    expect(summary.cashSalesCents).toBe(47000);
    expect(summary.totalSalesCents).toBe(47000);
    expect(summary.totalTipsCents).toBe(1000);
    expect(summary.payInCents).toBe(20000);
    expect(summary.payOutCents).toBe(15000);
    expect(summary.expectedCashCents).toBe(152000);
    expect(summary.differenceCents).toBe(0);
  });

  it('excludes card and transfer sales from expected cash drawer while including them in total sales', () => {
    const payments: ShiftPaymentEntry[] = [
      { ...basePayment, id: 'p1', methodType: 'CASH', amountCents: 10000, tipCents: 0 },
      { ...basePayment, id: 'p2', methodType: 'CARD', amountCents: 25000, tipCents: 2500 },
      { ...basePayment, id: 'p3', methodType: 'TRANSFER', amountCents: 15000, tipCents: 0 },
    ];

    const summary = computeShiftSummary({
      openingCashCents: 50000,
      movements: [],
      payments,
    });

    expect(summary.cashSalesCents).toBe(10000);
    expect(summary.cardSalesCents).toBe(25000);
    expect(summary.transferSalesCents).toBe(15000);
    expect(summary.totalSalesCents).toBe(50000);
    expect(summary.expectedCashCents).toBe(60000);
    expect(summary.countedCashCents).toBeNull();
    expect(summary.differenceCents).toBeNull();
  });

  it('reports negative difference on cash shortage and positive difference on cash overage', () => {
    const shortage = computeShiftSummary({
      openingCashCents: 50000,
      movements: [],
      payments: [
        { ...basePayment, id: 'p1', methodType: 'CASH', amountCents: 30000, tipCents: 0 },
      ],
      countedCashCents: 75000,
    });
    expect(shortage.expectedCashCents).toBe(80000);
    expect(shortage.differenceCents).toBe(-5000);

    const overage = computeShiftSummary({
      openingCashCents: 50000,
      movements: [],
      payments: [
        { ...basePayment, id: 'p1', methodType: 'CASH', amountCents: 30000, tipCents: 0 },
      ],
      countedCashCents: 82500,
    });
    expect(overage.differenceCents).toBe(2500);
  });

  it('handles an empty shift with zero sales and zero movements', () => {
    const summary = computeShiftSummary({
      openingCashCents: 100000,
      movements: [],
      payments: [],
      countedCashCents: 100000,
    });
    expect(summary.totalSalesCents).toBe(0);
    expect(summary.paymentsCount).toBe(0);
    expect(summary.expectedCashCents).toBe(100000);
    expect(summary.differenceCents).toBe(0);
  });
});
