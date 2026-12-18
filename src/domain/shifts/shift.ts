export type CashMovementType = 'PAY_IN' | 'PAY_OUT';

export interface CashMovementRecord {
  id: string;
  shiftId: string;
  type: CashMovementType;
  amountCents: number;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface ShiftPaymentEntry {
  id: string;
  shiftId: string;
  orderId: string;
  paymentMethodId: string;
  paymentMethodName: string;
  methodType: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
  amountCents: number;
  tenderedCents: number;
  changeCents: number;
  tipCents: number;
  /** Snapshot of internal payment method fee (bps) at checkout so edits/deletes never alter past reports. */
  commissionBpsSnapshot?: number;
  createdAt: string;
}

export interface ShiftComputedSummary {
  openingCashCents: number;
  cashSalesCents: number;
  cardSalesCents: number;
  transferSalesCents: number;
  otherSalesCents: number;
  totalSalesCents: number;
  totalTipsCents: number;
  paymentsCount: number;
  payInCents: number;
  payOutCents: number;
  expectedCashCents: number;
  countedCashCents: number | null;
  /** Positive = overage (sobrante), negative = shortage (faltante), 0 = exact match */
  differenceCents: number | null;
}

export interface ShiftRecord {
  id: string;
  storeId: string;
  openedByName: string;
  closedByName: string | null;
  openingCashCents: number;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt: string | null;
  countedCashCents: number | null;
  closingNotes: string | null;
  movements: CashMovementRecord[];
  payments: ShiftPaymentEntry[];
  closedSummary: ShiftComputedSummary | null;
}

export function computeShiftSummary(params: {
  openingCashCents: number;
  movements: readonly CashMovementRecord[];
  payments: readonly ShiftPaymentEntry[];
  countedCashCents?: number | null;
}): ShiftComputedSummary {
  const openingCashCents = Math.max(0, Math.trunc(params.openingCashCents));

  let cashSalesCents = 0;
  let cardSalesCents = 0;
  let transferSalesCents = 0;
  let otherSalesCents = 0;
  let totalTipsCents = 0;

  for (const pay of params.payments) {
    const amount = Math.max(0, Math.trunc(pay.amountCents));
    const tip = Math.max(0, Math.trunc(pay.tipCents));
    totalTipsCents += tip;
    if (pay.methodType === 'CASH') {
      cashSalesCents += amount;
    } else if (pay.methodType === 'CARD') {
      cardSalesCents += amount;
    } else if (pay.methodType === 'TRANSFER') {
      transferSalesCents += amount;
    } else {
      otherSalesCents += amount;
    }
  }

  let payInCents = 0;
  let payOutCents = 0;
  for (const mv of params.movements) {
    const amount = Math.max(0, Math.trunc(mv.amountCents));
    if (mv.type === 'PAY_IN') {
      payInCents += amount;
    } else {
      payOutCents += amount;
    }
  }

  const totalSalesCents =
    cashSalesCents + cardSalesCents + transferSalesCents + otherSalesCents;
  const expectedCashCents =
    openingCashCents + cashSalesCents + payInCents - payOutCents;

  const countedCashCents =
    params.countedCashCents !== undefined && params.countedCashCents !== null
      ? Math.max(0, Math.trunc(params.countedCashCents))
      : null;

  const differenceCents =
    countedCashCents !== null ? countedCashCents - expectedCashCents : null;

  return {
    openingCashCents,
    cashSalesCents,
    cardSalesCents,
    transferSalesCents,
    otherSalesCents,
    totalSalesCents,
    totalTipsCents,
    paymentsCount: params.payments.length,
    payInCents,
    payOutCents,
    expectedCashCents,
    countedCashCents,
    differenceCents,
  };
}
