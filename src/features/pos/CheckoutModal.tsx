import { CheckCircle2, Printer, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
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
import type { ThermalTicketPaymentInfo } from '@/domain/printing/escpos';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { playPosSound } from '@/utils/posSounds';

interface CheckoutModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  paymentMethods: readonly SeedPaymentMethod[];
  enableSounds?: boolean;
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

const QUICK_CASH_BILLS = [10000, 20000, 50000, 100000];

interface CheckoutModalContentProps {
  order: PersistedOrderRecord;
  paymentMethods: readonly SeedPaymentMethod[];
  enableSounds: boolean;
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
  onClose,
  onOpenTicketPreview,
  onPay,
}: CheckoutModalContentProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  const balanceDueCents = Math.max(0, order.totalCents - order.paidCents);

  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    () => paymentMethods[0]?.id ?? ''
  );
  const [amountInput, setAmountInput] = useState<string>(() =>
    (balanceDueCents / 100).toFixed(2)
  );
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
  const parsedPesos = Number.parseFloat(amountInput.replace(',', '.'));
  const tenderedCents =
    Number.isFinite(parsedPesos) && parsedPesos >= 0
      ? Math.round(parsedPesos * 100)
      : 0;

  const previewChange = calculateCashChange(balanceDueCents, tenderedCents);

  const handleConfirmPayment = async () => {
    if (!activeMethod) return;
    if (tenderedCents <= 0) {
      setErrorMsg('Ingresa un monto mayor a $0.00.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result = await onPay({
        orderId: order.id,
        paymentMethodId: activeMethod.id,
        tenderedCents,
        tipCents: 0,
      });
      playPosSound('PAYMENT_SUCCESS', enableSounds);
      setReceiptFeedback(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar el cobro.');
    } finally {
      setSubmitting(false);
    }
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
              : `Cobrar · ${getOrderDisplayTitle(order)}`}
          </Text>
        </View>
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
            {formatCurrencyCents(receiptFeedback.paidOrder.totalCents)}
          </Text>

          {receiptFeedback.changeCents > 0 ? (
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
              style={[styles.doneBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.doneBtnText}>Nueva venta</Text>
            </Pressable>
          </View>
        </View>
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
                  {formatCurrencyCents(order.totalCents)}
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
                      onPress={() => setSelectedMethodId(pm.id)}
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
                {activeMethod?.methodType === 'CASH'
                  ? 'Efectivo recibido'
                  : 'Monto a aplicar'}
              </Text>
              <TextInput
                value={amountInput}
                onChangeText={setAmountInput}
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

              {activeMethod?.methodType === 'CASH' ? (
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
                  {QUICK_CASH_BILLS.map((bill) => (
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

            {activeMethod?.methodType === 'CASH' ? (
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
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
