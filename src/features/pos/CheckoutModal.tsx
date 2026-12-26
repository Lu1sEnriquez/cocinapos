import { router, type Href } from 'expo-router';
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Eye,
  Landmark,
  Minus,
  Plus,
  Printer,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedPaymentMethod } from '@/data/seed/taqueriaSeed';
import { calculateCashChange } from '@/domain/pricing/calculator';
import { formatBpsPercent } from '@/domain/pricing/channelFees';
import {
  buildEqualSplitAmountsCents,
  buildSeatBreakdown,
  buildSmartCashBillsCents,
  computeOptionalTipCents,
} from '@/domain/pricing/seatSplit';
import {
  evaluatePaymentTriggeredRules,
  type TaxChargeRule,
} from '@/domain/pricing/taxCharges';
import type { ThermalTicketPaymentInfo } from '@/domain/printing/escpos';
import { resolvePrintersForDevice } from '@/domain/printing/printerRouter';
import { PrintFailureSheet } from '@/features/printing/PrintFailureSheet';
import { usePosStore } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { playPosSound } from '@/utils/posSounds';

interface CheckoutModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  paymentMethods: readonly SeedPaymentMethod[];
  enableSounds?: boolean;
  enableCardTips?: boolean;
  onClose: () => void;
  onOpenTicketPreview?: (
    order: PersistedOrderRecord,
    paymentInfo: ThermalTicketPaymentInfo
  ) => void;
  onPay: (params: {
    orderId: string;
    paymentMethodId: string;
    tenderedCents: number;
    tipCents: number;
    surchargeCents?: number;
    chargeLines?: readonly {
      ruleId: string;
      name: string;
      rateBps: number;
      amountCents: number;
    }[];
  }) => Promise<{
    changeCents: number;
    closed: boolean;
    paidOrder: PersistedOrderRecord;
    paymentInfo: ThermalTicketPaymentInfo;
  }>;
}

type TipSelectionMode = 'NONE' | 'PCT_10' | 'PCT_15' | 'CUSTOM';

interface SplitPaymentRow {
  id: string;
  label?: string;
  methodId: string;
  amountInput: string;
  paid: boolean;
  paidAmountCents?: number;
}

interface CheckoutModalContentProps {
  order: PersistedOrderRecord;
  paymentMethods: readonly SeedPaymentMethod[];
  enableSounds: boolean;
  enableCardTips: boolean;
  onClose: () => void;
  onOpenTicketPreview?: CheckoutModalProps['onOpenTicketPreview'];
  onPay: CheckoutModalProps['onPay'];
}

function getPaymentMethodIcon(methodType: SeedPaymentMethod['methodType']) {
  switch (methodType) {
    case 'CASH':
      return Banknote;
    case 'CARD':
      return CreditCard;
    case 'TRANSFER':
      return Landmark;
    default:
      return Wallet;
  }
}

function getOrderDisplayTitle(order: PersistedOrderRecord): string {
  const raw = order.orderName?.trim() ?? '';
  if (
    !raw ||
    raw === `Mostrador ${order.displayNumber}` ||
    raw === `Ticket ${order.displayNumber}`
  ) {
    return `Mostrador · #${order.displayNumber}`;
  }
  return `${raw} · #${order.displayNumber}`;
}

function CheckoutModalContent({
  order,
  paymentMethods,
  enableSounds,
  enableCardTips,
  onClose,
  onOpenTicketPreview,
  onPay,
}: CheckoutModalContentProps) {
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const isFullScreen = width < 780;
  const isTabletWide = !isFullScreen;
  const tabletSheetHeight = Math.min(Math.round(height * 0.86), 660);
  const taxChargeRules: readonly TaxChargeRule[] = usePosStore(
    (s) => s.taxChargeRules
  );
  const catalogProducts = usePosStore((s) => s.catalog?.products);
  const printers = usePosStore((s) => s.printers);
  const lanDeviceCode = usePosStore((s) => s.lanConfig.deviceCode);
  const printOrderTicketLan = usePosStore((s) => s.printOrderTicketLan);
  const receiptPrinters = useMemo(
    () => resolvePrintersForDevice(printers, lanDeviceCode, 'RECEIPT'),
    [printers, lanDeviceCode]
  );
  const hasReceiptPrinter = receiptPrinters.length > 0 && Platform.OS !== 'web';
  const autoPrintPrinter = useMemo(
    () => receiptPrinters.find((p) => p.autoPrintReceipts === true) ?? null,
    [receiptPrinters]
  );
  const productCategoryById = useMemo(() => {
    const map: Record<string, string | null> = {};
    if (catalogProducts) {
      for (const meta of catalogProducts) {
        map[meta.product.id] = meta.product.categoryId;
      }
    }
    return map;
  }, [catalogProducts]);

  const [currentOrder, setCurrentOrder] = useState<PersistedOrderRecord>(order);
  const balanceDueCents = Math.max(
    0,
    currentOrder.totalCents - currentOrder.paidCents
  );

  const seatBreakdown = useMemo(
    () => buildSeatBreakdown(currentOrder.items),
    [currentOrder.items]
  );

  const visiblePaymentMethods = useMemo(() => {
    const active = paymentMethods.filter((m) => m.isActive !== false);
    return active.length > 0 ? active : paymentMethods;
  }, [paymentMethods]);

  const [selectedSeat, setSelectedSeat] = useState<'FULL' | number>('FULL');
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    () => visiblePaymentMethods[0]?.id ?? ''
  );
  const [amountInput, setAmountInput] = useState<string>(() => {
    const first = visiblePaymentMethods[0];
    const initialCharges = evaluatePaymentTriggeredRules({
      items: order.items,
      rules: taxChargeRules,
      productCategoryById,
      diningOptionId: order.diningOptionId,
      paymentMethodId: first?.id,
    });
    return ((balanceDueCents + initialCharges.totalAddedCents) / 100).toFixed(2);
  });
  const [tipMode, setTipMode] = useState<TipSelectionMode>('NONE');
  const [customTipInput, setCustomTipInput] = useState<string>('');
  const [omittedRuleIds, setOmittedRuleIds] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitPaymentRow[]>([]);
  const [chargingRowId, setChargingRowId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptFeedback, setReceiptFeedback] = useState<{
    changeCents: number;
    closed: boolean;
    paidOrder: PersistedOrderRecord;
    paymentInfo: ThermalTicketPaymentInfo;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [printStatus, setPrintStatus] = useState<
    | { kind: 'IDLE' }
    | { kind: 'PRINTING'; printerName: string }
    | { kind: 'SUCCESS'; printerName: string }
    | { kind: 'ERROR'; printerName: string; message: string }
  >({ kind: 'IDLE' });
  const [errorSheetOpen, setErrorSheetOpen] = useState(false);

  const triggerDirectReceiptPrint = async (
    paidOrder: PersistedOrderRecord,
    paymentInfo: ThermalTicketPaymentInfo,
    forceReprint = false,
    preferredPrinterId?: string
  ) => {
    const target =
      (preferredPrinterId
        ? receiptPrinters.find((p) => p.id === preferredPrinterId)
        : undefined) ?? receiptPrinters[0];
    if (!target || Platform.OS === 'web') {
      if (onOpenTicketPreview) {
        onClose();
        onOpenTicketPreview(paidOrder, paymentInfo);
      }
      return;
    }
    setPrintStatus({ kind: 'PRINTING', printerName: target.name });
    try {
      const res = await printOrderTicketLan({
        order: paidOrder,
        kind: 'RECEIPT',
        payment: paymentInfo,
        printerId: target.id,
        forceReprint,
      });
      if (res.ok) {
        setErrorSheetOpen(false);
        setPrintStatus({
          kind: 'SUCCESS',
          printerName: res.printerName ?? target.name,
        });
      } else {
        setPrintStatus({
          kind: 'ERROR',
          printerName: target.name,
          message: res.error ?? 'No se pudo imprimir el ticket en la tiquetera.',
        });
        setErrorSheetOpen(true);
      }
    } catch (err: unknown) {
      setPrintStatus({
        kind: 'ERROR',
        printerName: target.name,
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo imprimir el ticket en la tiquetera.',
      });
      setErrorSheetOpen(true);
    }
  };

  const [checkScale] = useState(() => new Animated.Value(0.4));
  const [checkOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!receiptFeedback) return;
    checkScale.setValue(0.4);
    checkOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: false,
      }),
      Animated.timing(checkOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: false,
      }),
    ]).start();
  }, [receiptFeedback, checkScale, checkOpacity]);

  const activeMethod =
    visiblePaymentMethods.find((m) => m.id === selectedMethodId) ??
    visiblePaymentMethods[0];
  const isCash = activeMethod?.methodType === 'CASH';
  const showTipControls = enableCardTips && !isCash;
  const effectiveTaxChargeRules = useMemo(
    () =>
      omittedRuleIds.length === 0
        ? taxChargeRules
        : taxChargeRules.filter((r) => !omittedRuleIds.includes(r.id)),
    [taxChargeRules, omittedRuleIds]
  );
  const rawActivePaymentCharges = useMemo(
    () =>
      evaluatePaymentTriggeredRules({
        items: currentOrder.items,
        rules: taxChargeRules,
        productCategoryById,
        diningOptionId: currentOrder.diningOptionId,
        paymentMethodId: activeMethod?.id,
      }),
    [
      currentOrder.items,
      currentOrder.diningOptionId,
      taxChargeRules,
      productCategoryById,
      activeMethod?.id,
    ]
  );
  const rawActiveAddedChargeLines = useMemo(
    () =>
      rawActivePaymentCharges.lines.filter(
        (l) => l.taxType === 'ADDED' && l.amountCents > 0
      ),
    [rawActivePaymentCharges.lines]
  );
  const activePaymentCharges = useMemo(
    () =>
      evaluatePaymentTriggeredRules({
        items: currentOrder.items,
        rules: effectiveTaxChargeRules,
        productCategoryById,
        diningOptionId: currentOrder.diningOptionId,
        paymentMethodId: activeMethod?.id,
      }),
    [
      currentOrder.items,
      currentOrder.diningOptionId,
      effectiveTaxChargeRules,
      productCategoryById,
      activeMethod?.id,
    ]
  );
  const activeAddedChargeLines = useMemo(
    () =>
      activePaymentCharges.lines.filter(
        (l) => l.taxType === 'ADDED' && l.amountCents > 0
      ),
    [activePaymentCharges.lines]
  );
  const activeSurchargeCents = activePaymentCharges.totalAddedCents;
  const payableBalanceCents = balanceDueCents + activeSurchargeCents;

  const handleToggleOmittedRule = (ruleId: string) => {
    const nextOmitted = omittedRuleIds.includes(ruleId)
      ? omittedRuleIds.filter((id) => id !== ruleId)
      : [...omittedRuleIds, ruleId];
    setOmittedRuleIds(nextOmitted);
    const nextRules = taxChargeRules.filter((r) => !nextOmitted.includes(r.id));
    const targetItems =
      selectedSeat === 'FULL'
        ? currentOrder.items
        : currentOrder.items.filter((i) => i.seatNumber === selectedSeat);
    const seatBaseCents =
      selectedSeat === 'FULL'
        ? balanceDueCents
        : Math.min(
            balanceDueCents,
            seatBreakdown.find((s) => s.seatNumber === selectedSeat)?.subtotalCents ??
              balanceDueCents
          );
    const nextCharges = evaluatePaymentTriggeredRules({
      items: targetItems,
      rules: nextRules,
      productCategoryById,
      diningOptionId: currentOrder.diningOptionId,
      paymentMethodId: activeMethod?.id,
    });
    setAmountInput(((seatBaseCents + nextCharges.totalAddedCents) / 100).toFixed(2));
  };
  const smartCashBills = useMemo(
    () => buildSmartCashBillsCents(payableBalanceCents),
    [payableBalanceCents]
  );

  const buildRowsForCount = (
    targetTotalCents: number,
    partsCount: number,
    existingPaidRows: SplitPaymentRow[] = []
  ): SplitPaymentRow[] => {
    const defaultMethodId = visiblePaymentMethods[0]?.id ?? '';
    const shares = buildEqualSplitAmountsCents(targetTotalCents, partsCount);
    const unpaidRows: SplitPaymentRow[] = shares.map((cents, idx) => ({
      id: `split-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      methodId: defaultMethodId,
      amountInput: (cents / 100).toFixed(2),
      paid: false,
    }));
    return [...existingPaidRows, ...unpaidRows];
  };

  const handleEnterSplitMode = () => {
    setErrorMsg(null);
    setSplitMode(true);
    setSplitRows(buildRowsForCount(balanceDueCents, 2));
  };

  const handleLoadSplitBySeats = () => {
    const defaultMethodId = paymentMethods[0]?.id ?? '';
    const paidRows = splitRows.filter((r) => r.paid);
    let remaining = balanceDueCents;
    const seatRows: SplitPaymentRow[] = seatBreakdown
      .map((seat, idx) => {
        const share = Math.min(seat.subtotalCents, remaining);
        remaining = Math.max(0, remaining - share);
        return {
          id: `seat-${seat.seatNumber}-${idx}-${Date.now()}`,
          label: seat.label,
          methodId: defaultMethodId,
          amountInput: (share / 100).toFixed(2),
          paid: false,
        };
      })
      .filter((r) => Number.parseFloat(r.amountInput) > 0);
    if (seatRows.length > 0) {
      setSplitRows([...paidRows, ...seatRows]);
      setErrorMsg(null);
    }
  };

  const handleAdjustSplitCount = (delta: number) => {
    const paidRows = splitRows.filter((r) => r.paid);
    const unpaidRows = splitRows.filter((r) => !r.paid);
    const nextUnpaidCount = Math.max(1, Math.min(10, unpaidRows.length + delta));
    setSplitRows(buildRowsForCount(balanceDueCents, nextUnpaidCount, paidRows));
    setErrorMsg(null);
  };

  const handleRemoveSplitRow = (rowId: string) => {
    const paidRows = splitRows.filter((r) => r.paid);
    const unpaidRemaining = splitRows.filter((r) => !r.paid && r.id !== rowId);
    if (unpaidRemaining.length === 0) return;
    setSplitRows(buildRowsForCount(balanceDueCents, unpaidRemaining.length, paidRows));
  };

  const handlePaySplitRow = async (row: SplitPaymentRow) => {
    if (submitting || chargingRowId || row.paid) return;
    const parsed = Number.parseFloat(row.amountInput.replace(',', '.'));
    const cents = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : 0;
    if (cents <= 0) {
      setErrorMsg('Ingresa un monto mayor a $0.00 en ese pago.');
      return;
    }
    setErrorMsg(null);
    setChargingRowId(row.id);
    try {
      const fullRowCharges = evaluatePaymentTriggeredRules({
        items: currentOrder.items,
        rules: effectiveTaxChargeRules,
        productCategoryById,
        diningOptionId: currentOrder.diningOptionId,
        paymentMethodId: row.methodId,
      });
      const ratio =
        balanceDueCents > 0 ? Math.min(1, cents / balanceDueCents) : 0;
      const rowChargeLines = fullRowCharges.lines
        .filter((l) => l.taxType === 'ADDED')
        .map((l) => ({
          ruleId: l.ruleId,
          name: l.name,
          rateBps: l.rateBps,
          amountCents: Math.round(l.amountCents * ratio),
        }))
        .filter((l) => l.amountCents > 0);
      const rowAddedCents = rowChargeLines.reduce((sum, l) => sum + l.amountCents, 0);
      const result = await onPay({
        orderId: currentOrder.id,
        paymentMethodId: row.methodId,
        tenderedCents: cents + rowAddedCents,
        tipCents: 0,
        chargeLines: rowChargeLines,
      });
      playPosSound('PAYMENT_SUCCESS', enableSounds);

      if (result.closed) {
        setCurrentOrder(result.paidOrder);
        setReceiptFeedback(result);
        setPrintStatus({ kind: 'IDLE' });
        if (autoPrintPrinter && Platform.OS !== 'web') {
          void triggerDirectReceiptPrint(
            result.paidOrder,
            result.paymentInfo,
            false,
            autoPrintPrinter.id
          );
        }
        return;
      }

      const nextOrder = result.paidOrder;
      const nextBalance = Math.max(0, nextOrder.totalCents - nextOrder.paidCents);
      setCurrentOrder(nextOrder);
      setAmountInput((nextBalance / 100).toFixed(2));
      setSplitRows((prev) => {
        const updated = prev.map((r) =>
          r.id === row.id ? { ...r, paid: true, paidAmountCents: cents } : r
        );
        const stillUnpaid = updated.filter((r) => !r.paid);
        if (stillUnpaid.length === 0 && nextBalance > 0) {
          return [
            ...updated,
            {
              id: `split-rem-${Date.now()}`,
              methodId: paymentMethods[0]?.id ?? '',
              amountInput: (nextBalance / 100).toFixed(2),
              paid: false,
            },
          ];
        }
        if (stillUnpaid.length > 0) {
          const shares = buildEqualSplitAmountsCents(nextBalance, stillUnpaid.length);
          let shareIdx = 0;
          return updated.map((r) => {
            if (r.paid) return r;
            const nextAmt = shares[shareIdx] ?? 0;
            shareIdx += 1;
            return { ...r, amountInput: (nextAmt / 100).toFixed(2) };
          });
        }
        return updated;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar el pago.');
    } finally {
      setChargingRowId(null);
    }
  };

  const parsedPesos = Number.parseFloat(amountInput.replace(',', '.'));
  const baseTenderedCents =
    Number.isFinite(parsedPesos) && parsedPesos >= 0
      ? Math.round(parsedPesos * 100)
      : 0;

  const parsedCustomTipPesos = Number.parseFloat(customTipInput.replace(',', '.'));
  const customTipCents =
    Number.isFinite(parsedCustomTipPesos) && parsedCustomTipPesos >= 0
      ? Math.round(parsedCustomTipPesos * 100)
      : 0;

  const tipBaseCents = Math.min(balanceDueCents, baseTenderedCents);
  const effectiveTipCents = showTipControls
    ? tipMode === 'PCT_10'
      ? computeOptionalTipCents(tipBaseCents, 1000, 0)
      : tipMode === 'PCT_15'
        ? computeOptionalTipCents(tipBaseCents, 1500, 0)
        : tipMode === 'CUSTOM'
          ? computeOptionalTipCents(tipBaseCents, null, customTipCents)
          : 0
    : 0;

  const effectiveTenderedCents = isCash
    ? baseTenderedCents
    : baseTenderedCents + effectiveTipCents;

  const previewChange = calculateCashChange(
    payableBalanceCents + effectiveTipCents,
    effectiveTenderedCents
  );
  const remainingAfterPaymentCents = Math.max(
    0,
    payableBalanceCents + effectiveTipCents - previewChange.appliedAmountCents
  );

  const handleSelectSeat = (seat: 'FULL' | number, cents: number) => {
    setSelectedSeat(seat);
    const targetItems =
      seat === 'FULL'
        ? currentOrder.items
        : currentOrder.items.filter((i) => i.seatNumber === seat);
    const seatCharges = evaluatePaymentTriggeredRules({
      items: targetItems,
      rules: effectiveTaxChargeRules,
      productCategoryById,
      diningOptionId: currentOrder.diningOptionId,
      paymentMethodId: activeMethod?.id,
    });
    setAmountInput(
      ((Math.max(0, cents) + seatCharges.totalAddedCents) / 100).toFixed(2)
    );
  };

  const handleConfirmPayment = async () => {
    if (!activeMethod) return;
    if (baseTenderedCents <= 0) {
      setErrorMsg('Ingresa un monto mayor a $0.00.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const targetItems =
        selectedSeat === 'FULL'
          ? currentOrder.items
          : currentOrder.items.filter((i) => i.seatNumber === selectedSeat);
      const evaluatedCharges = evaluatePaymentTriggeredRules({
        items: targetItems,
        rules: effectiveTaxChargeRules,
        productCategoryById,
        diningOptionId: currentOrder.diningOptionId,
        paymentMethodId: activeMethod.id,
      });
      const chargeLines = evaluatedCharges.lines
        .filter((l) => l.taxType === 'ADDED' && l.amountCents > 0)
        .map((l) => ({
          ruleId: l.ruleId,
          name: l.name,
          rateBps: l.rateBps,
          amountCents: l.amountCents,
        }));
      const result = await onPay({
        orderId: currentOrder.id,
        paymentMethodId: activeMethod.id,
        tenderedCents: effectiveTenderedCents,
        tipCents: effectiveTipCents,
        chargeLines,
      });
      playPosSound('PAYMENT_SUCCESS', enableSounds);
      setReceiptFeedback(result);
      setPrintStatus({ kind: 'IDLE' });
      if (result.closed && autoPrintPrinter && Platform.OS !== 'web') {
        void triggerDirectReceiptPrint(
          result.paidOrder,
          result.paymentInfo,
          false,
          autoPrintPrinter.id
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar el cobro.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueNextPart = () => {
    if (!receiptFeedback) return;
    const nextOrder = receiptFeedback.paidOrder;
    const nextBalance = Math.max(0, nextOrder.totalCents - nextOrder.paidCents);
    setCurrentOrder(nextOrder);
    setReceiptFeedback(null);
    setSelectedSeat('FULL');
    setTipMode('NONE');
    setCustomTipInput('');
    setAmountInput((nextBalance / 100).toFixed(2));
    setErrorMsg(null);
  };

  const heroBalanceCardEl = (
    <View
      style={[
        styles.heroBalanceCard,
        {
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.border,
        },
      ]}>
      <Text style={[styles.heroBalanceLabel, { color: colors.inkSecondary }]}>
        POR COBRAR
      </Text>
      <Text style={[styles.heroBalanceValue, { color: colors.primary }]}>
        {formatCurrencyCents(payableBalanceCents)}
      </Text>
      {currentOrder.paidCents > 0 || activeAddedChargeLines.length > 0 ? (
        <View style={styles.heroMetaRow}>
          <Text style={[styles.heroMetaText, { color: colors.inkMuted }]}>
            Cuenta {formatCurrencyCents(balanceDueCents)}
          </Text>
          {activeAddedChargeLines.map((line) => (
            <Text
              key={line.ruleId}
              style={[styles.heroMetaText, { color: colors.warning }]}>
              • {line.name} ({formatBpsPercent(line.rateBps)}): +
              {formatCurrencyCents(line.amountCents)}
            </Text>
          ))}
          {currentOrder.paidCents > 0 ? (
            <Text style={[styles.heroMetaText, { color: colors.success }]}>
              • Pagado {formatCurrencyCents(currentOrder.paidCents)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const seatSelectorSectionEl =
    seatBreakdown.length >= 2 && balanceDueCents > 0 ? (
      <View style={styles.section}>
        <View style={styles.sectionTitleRow}>
          <Users size={14} color={colors.primary} />
          <Text style={[styles.sectionLabel, { color: colors.ink }]}>
            Cobrar por plato o cuenta completa
          </Text>
        </View>
        <View style={styles.rowWrap}>
          <Pressable
            onPress={() => handleSelectSeat('FULL', balanceDueCents)}
            style={[
              styles.seatChip,
              {
                borderColor:
                  selectedSeat === 'FULL'
                    ? colors.primary
                    : colors.borderStrong,
                backgroundColor:
                  selectedSeat === 'FULL'
                    ? colors.primary
                    : colors.surfaceSubtle,
              },
            ]}>
            <Text
              style={[
                styles.seatChipText,
                { color: selectedSeat === 'FULL' ? '#FFFFFF' : colors.ink },
              ]}>
              Restante completo · {formatCurrencyCents(balanceDueCents)}
            </Text>
          </Pressable>

          {seatBreakdown.map((seat) => {
            const seatAmount = Math.min(seat.subtotalCents, balanceDueCents);
            const active = selectedSeat === seat.seatNumber;
            return (
              <Pressable
                key={seat.seatNumber}
                onPress={() => handleSelectSeat(seat.seatNumber, seatAmount)}
                style={[
                  styles.seatChip,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active
                      ? colors.primary
                      : colors.surfaceSubtle,
                  },
                ]}>
                <Text
                  style={[
                    styles.seatChipText,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {seat.label} · {formatCurrencyCents(seatAmount)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    ) : null;

  const chargeToggleEl =
    rawActiveAddedChargeLines.length > 0 ? (
      <View style={styles.chargeToggleWrap}>
        <Text style={[styles.chargeToggleHint, { color: colors.inkSecondary }]}>
          Cargos aplicados (toca para omitir):
        </Text>
        <View style={styles.chargeToggleRow}>
          {rawActiveAddedChargeLines.map((line) => {
            const isOmitted = omittedRuleIds.includes(line.ruleId);
            return (
              <Pressable
                key={line.ruleId}
                onPress={() => handleToggleOmittedRule(line.ruleId)}
                style={({ pressed }) => [
                  styles.chargeToggleChip,
                  {
                    borderColor: isOmitted
                      ? colors.borderStrong
                      : colors.warning,
                    backgroundColor: isOmitted
                      ? colors.surfaceSubtle
                      : colors.warningSoft,
                  },
                  pressed && { opacity: 0.8 },
                ]}>
                {isOmitted ? (
                  <X size={12} color={colors.inkMuted} />
                ) : (
                  <Check size={12} color={colors.warning} strokeWidth={3} />
                )}
                <Text
                  style={[
                    styles.chargeToggleText,
                    {
                      color: isOmitted ? colors.inkMuted : colors.warning,
                      textDecorationLine: isOmitted ? 'line-through' : 'none',
                    },
                  ]}>
                  {line.name} ({formatBpsPercent(line.rateBps)}) · +
                  {formatCurrencyCents(line.amountCents)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    ) : null;

  const paymentMethodsSectionEl = (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: colors.ink }]}>
        Método de pago
      </Text>
      <View style={styles.methodGrid}>
        {visiblePaymentMethods.map((pm) => {
          const active = pm.id === selectedMethodId;
          const MethodIcon = getPaymentMethodIcon(pm.methodType);
          const methodCharges = evaluatePaymentTriggeredRules({
            items: currentOrder.items,
            rules: effectiveTaxChargeRules,
            productCategoryById,
            diningOptionId: currentOrder.diningOptionId,
            paymentMethodId: pm.id,
          });
          const methodRateBpsSum = methodCharges.lines
            .filter((l) => l.taxType === 'ADDED')
            .reduce((sum, l) => sum + l.rateBps, 0);
          return (
            <Pressable
              key={pm.id}
              onPress={() => {
                setSelectedMethodId(pm.id);
                if (selectedSeat === 'FULL') {
                  setAmountInput(
                    (
                      (balanceDueCents + methodCharges.totalAddedCents) /
                      100
                    ).toFixed(2)
                  );
                }
                if (pm.methodType === 'CASH') {
                  setTipMode('NONE');
                  setCustomTipInput('');
                }
              }}
              style={({ pressed }) => [
                styles.methodCard,
                {
                  flexBasis:
                    isTabletWide && visiblePaymentMethods.length >= 3
                      ? '30%'
                      : visiblePaymentMethods.length <= 3
                        ? '30%'
                        : '46%',
                  borderColor: active ? colors.primary : colors.borderStrong,
                  backgroundColor: active
                    ? colors.primary
                    : colors.surfaceSubtle,
                },
                pressed && { opacity: 0.88 },
              ]}>
              <MethodIcon size={22} color={active ? '#FFFFFF' : colors.primary} />
              <Text
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.76}
                style={[
                  styles.methodCardText,
                  { color: active ? '#FFFFFF' : colors.ink },
                ]}>
                {pm.name}
              </Text>
              {methodCharges.totalAddedCents > 0 ? (
                <Text
                  style={[
                    styles.methodFeeTag,
                    {
                      color: active
                        ? 'rgba(255,255,255,0.86)'
                        : colors.warning,
                    },
                  ]}>
                  +{formatBpsPercent(methodRateBpsSum)}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {!isTabletWide ? chargeToggleEl : null}
    </View>
  );

  const amountInputSectionEl = (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: colors.ink }]}>
        {isCash ? 'Efectivo recibido' : 'Monto a aplicar'}
      </Text>
      <View
        style={[
          styles.amountInputWrap,
          {
            borderColor: colors.borderStrong,
            backgroundColor: colors.surfaceSubtle,
          },
        ]}>
        <Text style={[styles.amountPrefix, { color: colors.inkMuted }]}>$</Text>
        <TextInput
          value={amountInput}
          onChangeText={(txt) => {
            setSelectedSeat('FULL');
            setAmountInput(txt);
          }}
          keyboardType="decimal-pad"
          style={[styles.amountInputField, { color: colors.ink }]}
        />
      </View>

      {isCash ? (
        <View style={styles.quickBillsGrid}>
          {(() => {
            const exactActive = baseTenderedCents === payableBalanceCents;
            return (
              <Pressable
                onPress={() =>
                  setAmountInput((payableBalanceCents / 100).toFixed(2))
                }
                style={[
                  styles.quickBillBtn,
                  {
                    borderColor: exactActive
                      ? colors.primary
                      : colors.primaryBorder,
                    backgroundColor: exactActive
                      ? colors.primary
                      : colors.primarySoft,
                  },
                ]}>
                <Text
                  style={[
                    styles.quickBillText,
                    { color: exactActive ? '#FFFFFF' : colors.primary },
                  ]}>
                  Exacto
                </Text>
              </Pressable>
            );
          })()}
          {smartCashBills.map((bill) => {
            const billActive = baseTenderedCents === bill;
            return (
              <Pressable
                key={bill}
                onPress={() => setAmountInput((bill / 100).toFixed(2))}
                style={[
                  styles.quickBillBtn,
                  {
                    borderColor: billActive
                      ? colors.primary
                      : colors.borderStrong,
                    backgroundColor: billActive
                      ? colors.primarySoft
                      : colors.surfaceSubtle,
                  },
                ]}>
                <Text
                  style={[
                    styles.quickBillText,
                    { color: billActive ? colors.primary : colors.ink },
                  ]}>
                  {formatCurrencyCents(bill)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  const tipSectionEl = showTipControls ? (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: colors.ink }]}>
        Propina opcional (solo {activeMethod?.name})
      </Text>
      <View style={styles.tipOptionsGrid}>
        {(
          [
            { id: 'NONE', label: 'Sin propina' },
            { id: 'PCT_10', label: '+10%' },
            { id: 'PCT_15', label: '+15%' },
            { id: 'CUSTOM', label: 'Otro' },
          ] as const
        ).map((opt) => {
          const active = tipMode === opt.id;
          return (
            <Pressable
              key={opt.id}
              onPress={() => setTipMode(opt.id)}
              style={[
                styles.tipOptionBtn,
                opt.id === 'NONE' && styles.tipOptionBtnWide,
                {
                  borderColor: active ? colors.primary : colors.borderStrong,
                  backgroundColor: active
                    ? colors.primarySoft
                    : colors.surfaceSubtle,
                },
              ]}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.tipOptionText,
                  { color: active ? colors.primary : colors.ink },
                ]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tipMode === 'CUSTOM' ? (
        <TextInput
          value={customTipInput}
          onChangeText={setCustomTipInput}
          placeholder="Propina ($ MXN)"
          placeholderTextColor={colors.inkMuted}
          keyboardType="decimal-pad"
          style={[
            styles.customTipInput,
            {
              borderColor: colors.borderStrong,
              backgroundColor: colors.surfaceSubtle,
              color: colors.ink,
            },
          ]}
        />
      ) : null}

      {effectiveTipCents > 0 ? (
        <Text style={[styles.tipSummaryHint, { color: colors.success }]}>
          Incluye propina de {formatCurrencyCents(effectiveTipCents)}
        </Text>
      ) : null}
    </View>
  ) : null;

  const liveChangeOrRemainingEl = isCash ? (
    <View
      style={[
        styles.changePreview,
        {
          backgroundColor:
            previewChange.changeCents > 0
              ? colors.successSoft
              : remainingAfterPaymentCents > 0
                ? colors.warningSoft
                : colors.primarySoft,
          borderColor:
            previewChange.changeCents > 0
              ? colors.successBorder
              : remainingAfterPaymentCents > 0
                ? colors.warningBorder
                : colors.primaryBorder,
        },
      ]}>
      <View style={styles.changeTextCol}>
        <Text
          style={[
            styles.changeLabel,
            {
              color:
                previewChange.changeCents > 0
                  ? colors.success
                  : remainingAfterPaymentCents > 0
                    ? colors.warning
                    : colors.primary,
            },
          ]}>
          {remainingAfterPaymentCents > 0
            ? 'Saldo restante'
            : 'Cambio al cliente'}
        </Text>
        <Text style={[styles.changeSubLabel, { color: colors.inkSecondary }]}>
          {previewChange.changeCents > 0
            ? 'Entrega este cambio al finalizar'
            : remainingAfterPaymentCents > 0
              ? 'Pago parcial · quedará saldo pendiente'
              : 'Pago exacto sin cambio'}
        </Text>
      </View>
      <Text
        style={[
          styles.changeValue,
          {
            color:
              previewChange.changeCents > 0
                ? colors.success
                : remainingAfterPaymentCents > 0
                  ? colors.warning
                  : colors.primary,
          },
        ]}>
        {formatCurrencyCents(
          remainingAfterPaymentCents > 0
            ? remainingAfterPaymentCents
            : previewChange.changeCents
        )}
      </Text>
    </View>
  ) : isTabletWide && remainingAfterPaymentCents > 0 ? (
    <View
      style={[
        styles.changePreview,
        {
          backgroundColor: colors.warningSoft,
          borderColor: colors.warningBorder,
        },
      ]}>
      <View style={styles.changeTextCol}>
        <Text style={[styles.changeLabel, { color: colors.warning }]}>
          Saldo restante
        </Text>
        <Text style={[styles.changeSubLabel, { color: colors.inkSecondary }]}>
          Pago parcial · quedará pendiente
        </Text>
      </View>
      <Text style={[styles.changeValue, { color: colors.warning }]}>
        {formatCurrencyCents(remainingAfterPaymentCents)}
      </Text>
    </View>
  ) : null;

  const payButtonEl = (
    <Pressable
      disabled={submitting}
      onPress={handleConfirmPayment}
      style={({ pressed }) => [
        styles.payBtn,
        { backgroundColor: colors.primary },
        pressed && { backgroundColor: colors.primaryPressed },
        submitting && styles.disabled,
      ]}>
      <Text style={styles.payBtnText}>
        Cobrar {formatCurrencyCents(previewChange.appliedAmountCents)}
      </Text>
    </Pressable>
  );

  return (
    <View
      style={[
        styles.sheet,
        { backgroundColor: colors.surface },
        isTabletWide && [styles.sheetTabletWide, { height: tabletSheetHeight }],
        isFullScreen && styles.sheetFullScreen,
      ]}>
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <Pressable onPress={onClose} style={styles.closeIconBtn} hitSlop={8}>
          <X size={20} color="#FFFFFF" />
        </Pressable>
        <View style={styles.headerTextCol}>
          <Text style={styles.title} numberOfLines={1}>
            {receiptFeedback
              ? 'Pago completado'
              : splitMode
                ? `Restante ${formatCurrencyCents(balanceDueCents)}`
                : `Cobrar · ${getOrderDisplayTitle(currentOrder)}`}
          </Text>
        </View>
        {!receiptFeedback && balanceDueCents > 0 ? (
          <Pressable
            onPress={() => {
              if (splitMode) {
                setSplitMode(false);
                setErrorMsg(null);
              } else {
                handleEnterSplitMode();
              }
            }}
            style={styles.headerSplitBtn}
            hitSlop={6}>
            <Text style={styles.headerSplitBtnText}>
              {splitMode ? 'Normal' : 'Dividir'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {receiptFeedback ? (
        <ScrollView
          style={styles.scrollFlex}
          contentContainerStyle={[
            styles.successBox,
            isTabletWide && styles.successBoxTablet,
          ]}>
          <View
            style={[
              styles.successInner,
              isTabletWide && styles.successInnerTablet,
            ]}>
            <Animated.View
              style={[
                styles.checkCircleWrap,
                {
                  backgroundColor: colors.successSoft,
                  opacity: checkOpacity,
                  transform: [{ scale: checkScale }],
                },
              ]}>
              <CheckCircle2 size={54} color={colors.success} strokeWidth={2.2} />
            </Animated.View>

            <Text style={[styles.successTitle, { color: colors.ink }]}>
              {receiptFeedback.closed ? '¡Pago recibido!' : 'Pago parcial registrado'}
            </Text>

            <Text style={[styles.paidMeta, { color: colors.inkSecondary }]}>
              {receiptFeedback.paymentInfo.methodName} ·{' '}
              {formatCurrencyCents(receiptFeedback.paymentInfo.tenderedCents)}
            </Text>

            {!receiptFeedback.closed ? (
              <View
                style={[
                  styles.changeBanner,
                  {
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warningBorder,
                  },
                ]}>
                <Text style={[styles.changeBannerLabel, { color: colors.warning }]}>
                  Saldo restante en cuenta
                </Text>
                <Text style={[styles.changeBig, { color: colors.warning }]}>
                  {formatCurrencyCents(
                    Math.max(
                      0,
                      receiptFeedback.paidOrder.totalCents -
                        receiptFeedback.paidOrder.paidCents
                    )
                  )}
                </Text>
              </View>
            ) : receiptFeedback.changeCents > 0 ? (
              <View
                style={[
                  styles.changeBanner,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Text style={[styles.changeBannerLabel, { color: colors.primary }]}>
                  Cambio al cliente
                </Text>
                <Text style={[styles.changeBig, { color: colors.primary }]}>
                  {formatCurrencyCents(receiptFeedback.changeCents)}
                </Text>
              </View>
            ) : (
              <Text style={[styles.successSubtitle, { color: colors.inkMuted }]}>
                Pago exacto · sin cambio pendiente
              </Text>
            )}

            {printStatus.kind === 'PRINTING' ? (
              <View
                style={[
                  styles.printBanner,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.printBannerText, { color: colors.primary }]}>
                  Imprimiendo en {printStatus.printerName}...
                </Text>
              </View>
            ) : printStatus.kind === 'SUCCESS' ? (
              <View
                style={[
                  styles.printBanner,
                  {
                    backgroundColor: colors.successSoft,
                    borderColor: colors.successBorder,
                  },
                ]}>
                <CheckCircle2 size={16} color={colors.success} />
                <Text style={[styles.printBannerText, { color: colors.success }]}>
                  Ticket impreso en {printStatus.printerName}
                </Text>
              </View>
            ) : printStatus.kind === 'ERROR' ? (
              <Pressable
                onPress={() => setErrorSheetOpen(true)}
                style={({ pressed }) => [
                  styles.printBanner,
                  {
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warningBorder,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <AlertTriangle size={15} color={colors.warning} />
                <Text style={[styles.printBannerText, { color: colors.warning }]}>
                  Ticket sin imprimir · Tocar para revisar
                </Text>
                <ChevronRight size={15} color={colors.warning} />
              </Pressable>
            ) : null}

            <PrintFailureSheet
              visible={errorSheetOpen && printStatus.kind === 'ERROR'}
              printerName={
                printStatus.kind === 'ERROR' ? printStatus.printerName : null
              }
              rawError={printStatus.kind === 'ERROR' ? printStatus.message : null}
              paymentSaved
              retrying={printStatus.kind === 'PRINTING'}
              onRetry={() => {
                setErrorSheetOpen(false);
                void triggerDirectReceiptPrint(
                  receiptFeedback.paidOrder,
                  receiptFeedback.paymentInfo,
                  true
                );
              }}
              onOpenPrinters={() => {
                setErrorSheetOpen(false);
                onClose();
                router.push('/admin?tab=PRINTERS' as Href);
              }}
              onClose={() => setErrorSheetOpen(false)}
            />

            <View style={styles.successActions}>
              {!receiptFeedback.closed ? (
                <Pressable
                  onPress={handleContinueNextPart}
                  style={[styles.doneBtn, { backgroundColor: colors.primary }]}>
                  <Text style={styles.doneBtnText}>Cobrar siguiente parte</Text>
                </Pressable>
              ) : null}

              <View
                style={
                  isTabletWide && hasReceiptPrinter && onOpenTicketPreview
                    ? styles.successSecondaryRowTablet
                    : styles.successSecondaryStack
                }>
                {hasReceiptPrinter ? (
                  <Pressable
                    disabled={printStatus.kind === 'PRINTING'}
                    onPress={() =>
                      void triggerDirectReceiptPrint(
                        receiptFeedback.paidOrder,
                        receiptFeedback.paymentInfo,
                        printStatus.kind === 'SUCCESS'
                      )
                    }
                    style={[
                      styles.printSecondaryBtn,
                      isTabletWide && styles.successActionFlex,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                        opacity: printStatus.kind === 'PRINTING' ? 0.6 : 1,
                      },
                    ]}>
                    {printStatus.kind === 'PRINTING' ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Printer size={17} color={colors.primary} />
                    )}
                    <Text style={[styles.printSecondaryText, { color: colors.primary }]}>
                      {printStatus.kind === 'PRINTING'
                        ? 'Imprimiendo...'
                        : printStatus.kind === 'SUCCESS'
                          ? 'Reimprimir ticket'
                          : 'Imprimir ticket'}
                    </Text>
                  </Pressable>
                ) : null}

                {onOpenTicketPreview ? (
                  <Pressable
                    onPress={() => {
                      const snap = receiptFeedback;
                      onClose();
                      onOpenTicketPreview(snap.paidOrder, snap.paymentInfo);
                    }}
                    style={[
                      styles.printSecondaryBtn,
                      isTabletWide && styles.successActionFlex,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    {hasReceiptPrinter ? (
                      <Eye size={16} color={colors.inkSecondary} />
                    ) : (
                      <Printer size={17} color={colors.primary} />
                    )}
                    <Text
                      style={[
                        styles.printSecondaryText,
                        { color: hasReceiptPrinter ? colors.inkSecondary : colors.primary },
                      ]}>
                      {hasReceiptPrinter ? 'Ver vista previa' : 'Imprimir ticket'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                onPress={onClose}
                style={[
                  receiptFeedback.closed ? styles.doneBtn : styles.printSecondaryBtn,
                  receiptFeedback.closed
                    ? { backgroundColor: colors.primary }
                    : {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surface,
                      },
                ]}>
                <Text
                  style={
                    receiptFeedback.closed
                      ? styles.doneBtnText
                      : [styles.printSecondaryText, { color: colors.inkSecondary }]
                  }>
                  {receiptFeedback.closed ? 'Nueva venta' : 'Cerrar'}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      ) : splitMode ? (
        <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.body}>
          {/* Loyverse-style - N Pagos + stepper */}
          <View
            style={[
              styles.splitStepperCard,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.splitStepperRow}>
              <Pressable
                disabled={splitRows.filter((r) => !r.paid).length <= 1}
                onPress={() => handleAdjustSplitCount(-1)}
                style={[
                  styles.splitCircleBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surface,
                  },
                  splitRows.filter((r) => !r.paid).length <= 1 && styles.disabled,
                ]}>
                <Minus size={20} color={colors.ink} />
              </Pressable>

              <View style={styles.splitCountCenter}>
                <Text style={[styles.splitCountNum, { color: colors.ink }]}>
                  {splitRows.filter((r) => !r.paid).length}
                </Text>
                <Text style={[styles.splitCountLabel, { color: colors.inkSecondary }]}>
                  {splitRows.filter((r) => !r.paid).length === 1
                    ? 'Pago pendiente'
                    : 'Pagos'}
                </Text>
              </View>

              <Pressable
                disabled={splitRows.filter((r) => !r.paid).length >= 10}
                onPress={() => handleAdjustSplitCount(1)}
                style={[
                  styles.splitCircleBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surface,
                  },
                  splitRows.filter((r) => !r.paid).length >= 10 && styles.disabled,
                ]}>
                <Plus size={20} color={colors.ink} />
              </Pressable>
            </View>

            {seatBreakdown.length >= 2 ? (
              <Pressable
                onPress={handleLoadSplitBySeats}
                style={[
                  styles.loadSeatsBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Users size={14} color={colors.primary} />
                <Text style={[styles.loadSeatsText, { color: colors.primary }]}>
                  Cargar montos por plato ({seatBreakdown.length})
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View
            style={
              isTabletWide ? styles.splitRowsGridTablet : styles.splitRowsStack
            }>
            {splitRows.map((row, idx) => {
              const isCharging = chargingRowId === row.id;
              const unpaidCount = splitRows.filter((r) => !r.paid).length;
              return (
                <View
                  key={row.id}
                  style={[
                    styles.splitRowCard,
                    isTabletWide &&
                      splitRows.length > 1 &&
                      styles.splitRowCardTablet,
                    {
                      backgroundColor: row.paid
                        ? colors.successSoft
                        : colors.surface,
                      borderColor: row.paid ? colors.successBorder : colors.border,
                    },
                  ]}>
                  <View style={styles.splitRowTop}>
                    <Text style={[styles.splitRowTitle, { color: colors.ink }]}>
                      {row.label ? row.label : `Pago ${idx + 1}`}
                    </Text>
                    {row.paid ? (
                      <View style={styles.splitPaidBadge}>
                        <Check size={13} color={colors.success} />
                        <Text
                          style={[styles.splitPaidText, { color: colors.success }]}>
                          Pagado
                        </Text>
                      </View>
                    ) : unpaidCount > 1 ? (
                      <Pressable
                        onPress={() => handleRemoveSplitRow(row.id)}
                        hitSlop={8}
                        style={styles.splitTrashBtn}>
                        <Trash2 size={16} color={colors.inkMuted} />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.rowWrap}>
                    {visiblePaymentMethods.map((pm) => {
                      const active = row.methodId === pm.id;
                      const MethodIcon = getPaymentMethodIcon(pm.methodType);
                      return (
                        <Pressable
                          key={pm.id}
                          disabled={row.paid}
                          onPress={() =>
                            setSplitRows((prev) =>
                              prev.map((item) =>
                                item.id === row.id
                                  ? { ...item, methodId: pm.id }
                                  : item
                              )
                            )
                          }
                          style={[
                            styles.splitMethodChip,
                            {
                              borderColor: active
                                ? colors.primary
                                : colors.borderStrong,
                              backgroundColor: active
                                ? colors.primarySoft
                                : colors.surfaceSubtle,
                            },
                            row.paid && { opacity: 0.7 },
                          ]}>
                          <MethodIcon
                            size={14}
                            color={active ? colors.primary : colors.inkSecondary}
                          />
                          <Text
                            style={[
                              styles.splitMethodText,
                              { color: active ? colors.primary : colors.ink },
                            ]}>
                            {pm.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.splitAmountActionRow}>
                    <TextInput
                      editable={!row.paid}
                      value={row.amountInput}
                      onChangeText={(txt) =>
                        setSplitRows((prev) =>
                          prev.map((item) =>
                            item.id === row.id
                              ? { ...item, amountInput: txt }
                              : item
                          )
                        )
                      }
                      keyboardType="decimal-pad"
                      style={[
                        styles.splitAmountInput,
                        {
                          borderBottomColor: row.paid
                            ? colors.successBorder
                            : colors.borderStrong,
                          color: colors.ink,
                        },
                      ]}
                    />

                    <Pressable
                      disabled={row.paid || Boolean(chargingRowId)}
                      onPress={() => void handlePaySplitRow(row)}
                      style={[
                        styles.splitChargeBtn,
                        {
                          backgroundColor: row.paid
                            ? colors.success
                            : colors.primary,
                        },
                        isCharging && { opacity: 0.6 },
                      ]}>
                      <Text style={styles.splitChargeBtnText}>
                        {row.paid
                          ? 'COBRADO'
                          : isCharging
                            ? '...'
                            : 'COBRAR'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>

          {errorMsg ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {errorMsg}
            </Text>
          ) : null}
        </ScrollView>
      ) : isTabletWide ? (
        <View style={styles.tabletSplitBody}>
          {/* Left Column: Payment methods, seats, amount & cash bills */}
          <ScrollView
            style={[styles.tabletLeftCol, { borderRightColor: colors.border }]}
            contentContainerStyle={styles.tabletColScrollContent}>
            {paymentMethodsSectionEl}
            {seatSelectorSectionEl}
            {amountInputSectionEl}
          </ScrollView>

          {/* Right Column: Hero total, charges, tips, live change/remaining & fixed CTA */}
          <View style={styles.tabletRightCol}>
            <ScrollView
              style={styles.scrollFlex}
              contentContainerStyle={styles.tabletRightScrollContent}>
              {heroBalanceCardEl}
              {chargeToggleEl}
              {tipSectionEl}
              {liveChangeOrRemainingEl}
              {errorMsg ? (
                <Text style={[styles.errorText, { color: colors.danger }]}>
                  {errorMsg}
                </Text>
              ) : null}
            </ScrollView>
            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              {payButtonEl}
            </View>
          </View>
        </View>
      ) : (
        <>
          <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.body}>
            {heroBalanceCardEl}
            {seatSelectorSectionEl}
            {paymentMethodsSectionEl}
            {amountInputSectionEl}
            {tipSectionEl}
            {liveChangeOrRemainingEl}
            {errorMsg ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            {payButtonEl}
          </View>
        </>
      )}
    </View>
  );
}

export function CheckoutModal({
  visible,
  order,
  paymentMethods,
  enableSounds = true,
  enableCardTips = true,
  onClose,
  onOpenTicketPreview,
  onPay,
}: CheckoutModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  if (!visible || !order) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <CheckoutModalContent
          key={`${order.id}:${order.totalCents}:${order.paidCents}`}
          order={order}
          paymentMethods={paymentMethods}
          enableSounds={enableSounds}
          enableCardTips={enableCardTips}
          onClose={onClose}
          onOpenTicketPreview={onOpenTicketPreview}
          onPay={onPay}
        />
      </ModalSafeBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 500,
    height: '82%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetTabletWide: {
    width: '92%',
    maxWidth: 920,
    maxHeight: '88%',
  },
  sheetFullScreen: {
    width: '100%',
    maxWidth: '100%',
    maxHeight: '100%',
    height: '100%',
    borderRadius: 0,
  },
  tabletSplitBody: {
    flex: 1,
    flexDirection: 'row',
  },
  tabletLeftCol: {
    flex: 1.15,
    borderRightWidth: 1,
  },
  tabletRightCol: {
    flex: 0.85,
    justifyContent: 'space-between',
  },
  tabletColScrollContent: {
    padding: 20,
    gap: 18,
  },
  tabletRightScrollContent: {
    padding: 20,
    gap: 14,
  },
  splitRowsStack: {
    gap: 14,
  },
  splitRowsGridTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  splitRowCardTablet: {
    flexBasis: '48%',
    flexGrow: 1,
    maxWidth: '49.2%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerSplitBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  headerSplitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  splitStepperCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    alignItems: 'center',
  },
  splitStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  splitCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitCountCenter: {
    alignItems: 'center',
    minWidth: 72,
  },
  splitCountNum: {
    fontSize: 28,
    fontWeight: '900',
  },
  splitCountLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  loadSeatsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  loadSeatsText: {
    fontSize: 12,
    fontWeight: '800',
  },
  splitRowCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  splitRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitRowTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  splitPaidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  splitPaidText: {
    fontSize: 12,
    fontWeight: '800',
  },
  splitTrashBtn: {
    padding: 4,
  },
  splitMethodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  splitMethodText: {
    fontSize: 12,
    fontWeight: '700',
  },
  splitAmountActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  splitAmountInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    paddingVertical: 6,
    borderBottomWidth: 1.5,
  },
  splitChargeBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 9,
    minWidth: 96,
    alignItems: 'center',
  },
  splitChargeBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  scrollFlex: {
    flex: 1,
  },
  body: {
    padding: 18,
    gap: 16,
  },
  heroBalanceCard: {
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  heroBalanceLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroBalanceValue: {
    fontSize: 34,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  heroMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 2,
  },
  heroMetaText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heroMetaDot: {
    fontSize: 12,
    fontWeight: '800',
  },
  section: {
    gap: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  seatChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  seatChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  methodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  methodCard: {
    flexGrow: 1,
    minHeight: 74,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  methodCardText: {
    fontSize: 12,
    lineHeight: 14.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  methodFeeTag: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: -4,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 58,
    gap: 6,
  },
  amountPrefix: {
    fontSize: 24,
    fontWeight: '800',
  },
  amountInputField: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 28,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  quickBillsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  quickBillBtn: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 74,
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  quickBillText: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tipOptionsGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  tipOptionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tipOptionBtnWide: {
    flex: 1.45,
  },
  tipOptionText: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  customTipInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '700',
  },
  tipSummaryHint: {
    fontSize: 13,
    fontWeight: '700',
  },
  changePreview: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 12,
  },
  changeTextCol: {
    flex: 1,
  },
  changeLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  changeSubLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  changeValue: {
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
  },
  payBtn: {
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  payBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  successBox: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  successBoxTablet: {
    paddingVertical: 28,
    paddingHorizontal: 32,
  },
  successInner: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  successInnerTablet: {
    maxWidth: 480,
    alignSelf: 'center',
  },
  successSecondaryStack: {
    width: '100%',
    gap: 10,
  },
  successSecondaryRowTablet: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  successActionFlex: {
    flex: 1,
  },
  checkCircleWrap: {
    width: 92,
    height: 92,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  successTitle: {
    fontSize: 23,
    fontWeight: '800',
  },
  paidMeta: {
    fontSize: 14,
    fontWeight: '600',
  },
  successSubtitle: {
    fontSize: 13,
  },
  changeBanner: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 4,
  },
  changeBannerLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  changeBig: {
    fontSize: 30,
    fontWeight: '800',
  },
  successActions: {
    width: '100%',
    gap: 10,
    marginTop: 14,
  },
  printSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  printSecondaryText: {
    fontSize: 14,
    fontWeight: '800',
  },
  doneBtn: {
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  printBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    marginBottom: 10,
  },
  printBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
  },
  chargeToggleWrap: {
    marginTop: 10,
    gap: 6,
  },
  chargeToggleHint: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  chargeToggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chargeToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chargeToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
