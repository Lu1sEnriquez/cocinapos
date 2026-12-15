import { Check, CheckCircle2, Minus, Plus, Printer, Trash2, Users, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Modal,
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
import {
  buildEqualSplitAmountsCents,
  buildSeatBreakdown,
  buildSmartCashBillsCents,
  computeOptionalTipCents,
} from '@/domain/pricing/seatSplit';
import type { ThermalTicketPaymentInfo } from '@/domain/printing/escpos';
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
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [currentOrder, setCurrentOrder] = useState<PersistedOrderRecord>(order);
  const balanceDueCents = Math.max(
    0,
    currentOrder.totalCents - currentOrder.paidCents
  );

  const seatBreakdown = useMemo(
    () => buildSeatBreakdown(currentOrder.items),
    [currentOrder.items]
  );

  const [selectedSeat, setSelectedSeat] = useState<'FULL' | number>('FULL');
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    () => paymentMethods[0]?.id ?? ''
  );
  const [amountInput, setAmountInput] = useState<string>(() =>
    (balanceDueCents / 100).toFixed(2)
  );
  const [tipMode, setTipMode] = useState<TipSelectionMode>('NONE');
  const [customTipInput, setCustomTipInput] = useState<string>('');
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
    paymentMethods.find((m) => m.id === selectedMethodId) ?? paymentMethods[0];
  const isCash = activeMethod?.methodType === 'CASH';
  const showTipControls = enableCardTips && !isCash;
  const smartCashBills = useMemo(
    () => buildSmartCashBillsCents(balanceDueCents),
    [balanceDueCents]
  );

  const buildRowsForCount = (
    targetTotalCents: number,
    partsCount: number,
    existingPaidRows: SplitPaymentRow[] = []
  ): SplitPaymentRow[] => {
    const defaultMethodId = paymentMethods[0]?.id ?? '';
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
      const result = await onPay({
        orderId: currentOrder.id,
        paymentMethodId: row.methodId,
        tenderedCents: cents,
        tipCents: 0,
      });
      playPosSound('PAYMENT_SUCCESS', enableSounds);

      if (result.closed) {
        setCurrentOrder(result.paidOrder);
        setReceiptFeedback(result);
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
    balanceDueCents + effectiveTipCents,
    effectiveTenderedCents
  );

  const handleSelectSeat = (seat: 'FULL' | number, cents: number) => {
    setSelectedSeat(seat);
    setAmountInput((Math.max(0, cents) / 100).toFixed(2));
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
      const result = await onPay({
        orderId: currentOrder.id,
        paymentMethodId: activeMethod.id,
        tenderedCents: effectiveTenderedCents,
        tipCents: effectiveTipCents,
      });
      playPosSound('PAYMENT_SUCCESS', enableSounds);
      setReceiptFeedback(result);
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

  return (
    <View
      style={[
        styles.sheet,
        { backgroundColor: colors.surface },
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
        <View style={styles.successBox}>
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

          <View style={styles.successActions}>
            {!receiptFeedback.closed ? (
              <Pressable
                onPress={handleContinueNextPart}
                style={[styles.doneBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.doneBtnText}>Cobrar siguiente parte</Text>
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
                  {
                    borderColor: colors.primaryBorder,
                    backgroundColor: colors.primarySoft,
                  },
                ]}>
                <Printer size={17} color={colors.primary} />
                <Text style={[styles.printSecondaryText, { color: colors.primary }]}>
                  Ver / Imprimir ticket
                </Text>
              </Pressable>
            ) : null}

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

          {splitRows.map((row, idx) => {
            const isCharging = chargingRowId === row.id;
            const unpaidCount = splitRows.filter((r) => !r.paid).length;
            return (
              <View
                key={row.id}
                style={[
                  styles.splitRowCard,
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
                  {paymentMethods.map((pm) => {
                    const active = row.methodId === pm.id;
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

          {errorMsg ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {errorMsg}
            </Text>
          ) : null}
        </ScrollView>
      ) : (
        <>
          <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.body}>
            <View
              style={[
                styles.summaryRow,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}>
              <View>
                <Text style={[styles.summaryLabel, { color: colors.inkMuted }]}>
                  Total cuenta
                </Text>
                <Text style={[styles.summaryValue, { color: colors.ink }]}>
                  {formatCurrencyCents(currentOrder.totalCents)}
                </Text>
              </View>
              <View style={styles.rightAlign}>
                <Text style={[styles.summaryLabel, { color: colors.inkMuted }]}>
                  Por cobrar
                </Text>
                <Text style={[styles.balanceValue, { color: colors.primary }]}>
                  {formatCurrencyCents(balanceDueCents)}
                </Text>
              </View>
            </View>

            {/* Seat quick-split chips (shown ONLY when 2+ seats/plates exist) */}
            {seatBreakdown.length >= 2 && balanceDueCents > 0 ? (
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
                            borderColor: active
                              ? colors.primary
                              : colors.borderStrong,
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
            ) : null}

            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                Método de pago
              </Text>
              <View style={styles.rowWrap}>
                {paymentMethods.map((pm) => {
                  const active = pm.id === selectedMethodId;
                  return (
                    <Pressable
                      key={pm.id}
                      onPress={() => {
                        setSelectedMethodId(pm.id);
                        if (pm.methodType === 'CASH') {
                          setTipMode('NONE');
                          setCustomTipInput('');
                        }
                      }}
                      style={[
                        styles.methodChip,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.methodText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {pm.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                {isCash ? 'Efectivo recibido' : 'Monto a aplicar'}
              </Text>
              <TextInput
                value={amountInput}
                onChangeText={(txt) => {
                  setSelectedSeat('FULL');
                  setAmountInput(txt);
                }}
                keyboardType="decimal-pad"
                style={[
                  styles.amountInput,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />

              {isCash ? (
                <View style={styles.rowWrap}>
                  <Pressable
                    onPress={() => setAmountInput((balanceDueCents / 100).toFixed(2))}
                    style={[
                      styles.quickBill,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Text style={[styles.quickBillText, { color: colors.primary }]}>
                      Exacto
                    </Text>
                  </Pressable>
                  {smartCashBills.map((bill) => (
                    <Pressable
                      key={bill}
                      onPress={() => setAmountInput((bill / 100).toFixed(2))}
                      style={[
                        styles.quickBill,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <Text style={[styles.quickBillText, { color: colors.ink }]}>
                        {formatCurrencyCents(bill)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>

            {/* Optional quick tip ONLY for non-cash (Card / Transfer), pre-selected to NONE */}
            {showTipControls ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                  Propina opcional (solo {activeMethod?.name})
                </Text>
                <View style={styles.rowWrap}>
                  {(
                    [
                      { id: 'NONE', label: 'Sin propina' },
                      { id: 'PCT_10', label: '+10%' },
                      { id: 'PCT_15', label: '+15%' },
                      { id: 'CUSTOM', label: 'Monto' },
                    ] as const
                  ).map((opt) => {
                    const active = tipMode === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setTipMode(opt.id)}
                        style={[
                          styles.quickBill,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.quickBillText,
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
            ) : null}

            {isCash ? (
              <View
                style={[
                  styles.changePreview,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Text style={[styles.changeLabel, { color: colors.primary }]}>
                  Cambio al cliente
                </Text>
                <Text style={[styles.changeValue, { color: colors.primary }]}>
                  {formatCurrencyCents(previewChange.changeCents)}
                </Text>
              </View>
            ) : null}

            {errorMsg ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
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
      <View style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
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
      </View>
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
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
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
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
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
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  balanceValue: {
    fontSize: 22,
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
  methodChip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
  },
  methodText: {
    fontSize: 14,
    fontWeight: '700',
  },
  amountInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 24,
    fontWeight: '800',
  },
  quickBill: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 9,
    borderWidth: 1,
  },
  quickBillText: {
    fontSize: 13,
    fontWeight: '700',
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
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  changeLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  changeValue: {
    fontSize: 20,
    fontWeight: '800',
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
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
});
