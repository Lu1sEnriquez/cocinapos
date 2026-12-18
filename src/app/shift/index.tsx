import { router } from 'expo-router';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  History,
  Lock,
  Landmark,
  Wallet,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeShiftSummary,
  type CashMovementType,
} from '@/domain/shifts/shift';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

const QUICK_OPENING_AMOUNTS = [50000, 100000, 150000, 200000];
const QUICK_PAY_OUT_REASONS = [
  'Pago a proveedor',
  'Compra de hielo / insumos',
  'Retiro parcial de caja',
];
const QUICK_PAY_IN_REASONS = [
  'Cambio / Morralla',
  'Aporte a fondo de caja',
];

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString([], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ShiftCashCutScreen() {
  const { colors } = useAppTheme();
  const {
    isReady,
    catalog,
    shifts,
    bootstrap,
    openShift,
    addCashMovement,
    closeShift,
  } = usePosStore();

  const [openingInput, setOpeningInput] = useState('1000.00');
  const [movementType, setMovementType] = useState<CashMovementType>('PAY_OUT');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [showCloseSection, setShowCloseSection] = useState(false);
  const [countedInput, setCountedInput] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'OPEN') ?? null,
    [shifts]
  );

  const closedShifts = useMemo(
    () => shifts.filter((s) => s.status === 'CLOSED'),
    [shifts]
  );

  const parsedCountedPesos = Number.parseFloat(countedInput.replace(',', '.'));
  const countedCashCents =
    countedInput.trim().length > 0 &&
    Number.isFinite(parsedCountedPesos) &&
    parsedCountedPesos >= 0
      ? Math.round(parsedCountedPesos * 100)
      : null;

  const liveSummary = useMemo(() => {
    if (!activeShift) return null;
    return computeShiftSummary({
      openingCashCents: activeShift.openingCashCents,
      movements: activeShift.movements,
      payments: activeShift.payments,
      countedCashCents,
    });
  }, [activeShift, countedCashCents]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const handleOpenShift = () => {
    const parsed = Number.parseFloat((openingInput || '0').replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setToast('Ingresa un fondo inicial válido.');
      return;
    }
    try {
      openShift(Math.round(parsed * 100));
      setShowCloseSection(false);
      setCountedInput('');
      setClosingNotes('');
      setToast('Turno de caja abierto');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo abrir el turno.');
    }
  };

  const handleAddMovement = () => {
    const parsed = Number.parseFloat(movementAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setToast('Ingresa un monto mayor a $0.00');
      return;
    }
    if (!movementReason.trim()) {
      setToast('Escribe el motivo del movimiento');
      return;
    }
    try {
      addCashMovement({
        type: movementType,
        amountCents: Math.round(parsed * 100),
        reason: movementReason.trim(),
      });
      setMovementAmount('');
      setMovementReason('');
      setToast(
        movementType === 'PAY_IN'
          ? 'Entrada de efectivo registrada'
          : 'Salida de efectivo registrada'
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo registrar.');
    }
  };

  const handleCloseShift = () => {
    if (countedCashCents === null) {
      setToast('Ingresa el efectivo contado físicamente en caja.');
      return;
    }
    try {
      closeShift({
        countedCashCents,
        notes: closingNotes.trim() || null,
      });
      setShowCloseSection(false);
      setCountedInput('');
      setClosingNotes('');
      setToast('Corte de caja cerrado y guardado');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo cerrar el turno.');
    }
  };

  const quickReasons =
    movementType === 'PAY_IN' ? QUICK_PAY_IN_REASONS : QUICK_PAY_OUT_REASONS;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable
          onPress={() => router.replace('/pos')}
          style={styles.backBtn}
          hitSlop={8}>
          <ArrowLeft size={19} color="#FFFFFF" />
          <Text style={styles.backText}>Ventas</Text>
        </Pressable>
        <Text style={styles.topTitle}>Turno y corte de caja</Text>
        <View style={styles.statusChipTop}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: activeShift ? '#4ADE80' : '#CBD5E1' },
            ]}
          />
          <Text style={styles.statusChipText}>
            {activeShift ? 'Abierto' : 'Cerrado'}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!activeShift ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.heroHeader}>
              <View
                style={[styles.heroIconWrap, { backgroundColor: colors.primarySoft }]}>
                <Wallet size={24} color={colors.primary} />
              </View>
              <View style={styles.heroTextCol}>
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  Abrir turno de caja
                </Text>
                <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                  Indica con cuánto efectivo en caja inicias el turno para llevar el
                  arqueo exacto.
                </Text>
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Fondo inicial en efectivo ($ MXN)
              </Text>
              <TextInput
                value={openingInput}
                onChangeText={setOpeningInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.amountInput,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            <View style={styles.quickRow}>
              {QUICK_OPENING_AMOUNTS.map((cents) => (
                <Pressable
                  key={cents}
                  onPress={() => setOpeningInput((cents / 100).toFixed(2))}
                  style={[
                    styles.quickChip,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Text style={[styles.quickChipText, { color: colors.ink }]}>
                    {formatCurrencyCents(cents)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={handleOpenShift}
              style={({ pressed }) => [
                styles.primaryBigBtn,
                { backgroundColor: colors.primary },
                pressed && { backgroundColor: colors.primaryPressed },
              ]}>
              <CheckCircle2 size={18} color="#FFFFFF" />
              <Text style={styles.primaryBigBtnText}>Abrir turno</Text>
            </Pressable>
          </View>
        ) : liveSummary ? (
          <>
            {/* Live Drawer Hero + Sales Summary */}
            <View style={styles.kpiGrid}>
              <View
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Text style={[styles.kpiLabel, { color: colors.primary }]}>
                  Efectivo esperado en caja
                </Text>
                <Text style={[styles.kpiValueBig, { color: colors.primary }]}>
                  {formatCurrencyCents(liveSummary.expectedCashCents)}
                </Text>
                <Text style={[styles.kpiMeta, { color: colors.inkSecondary }]}>
                  Abierto: {formatDateTime(activeShift.openedAt)}
                </Text>
              </View>

              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
                  Ventas totales del turno
                </Text>
                <Text style={[styles.kpiValueBig, { color: colors.ink }]}>
                  {formatCurrencyCents(liveSummary.totalSalesCents)}
                </Text>
                <Text style={[styles.kpiMeta, { color: colors.inkMuted }]}>
                  {liveSummary.paymentsCount} cobro(s) registrado(s)
                </Text>
              </View>
            </View>

            {/* Detailed Cash & Payment Breakdown (Corte X) */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Resumen en vivo (Corte X)
              </Text>

              <View style={styles.breakdownList}>
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <Wallet size={15} color={colors.inkSecondary} />
                    <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                      Fondo inicial
                    </Text>
                  </View>
                  <Text style={[styles.breakdownAmount, { color: colors.ink }]}>
                    {formatCurrencyCents(liveSummary.openingCashCents)}
                  </Text>
                </View>

                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <Banknote size={15} color={colors.success} />
                    <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                      Ventas en efectivo
                    </Text>
                  </View>
                  <Text style={[styles.breakdownAmount, { color: colors.success }]}>
                    +{formatCurrencyCents(liveSummary.cashSalesCents)}
                  </Text>
                </View>

                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <ArrowUpCircle size={15} color={colors.success} />
                    <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                      Entradas de efectivo
                    </Text>
                  </View>
                  <Text style={[styles.breakdownAmount, { color: colors.success }]}>
                    +{formatCurrencyCents(liveSummary.payInCents)}
                  </Text>
                </View>

                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <ArrowDownCircle size={15} color={colors.danger} />
                    <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                      Salidas / gastos de caja
                    </Text>
                  </View>
                  <Text style={[styles.breakdownAmount, { color: colors.danger }]}>
                    -{formatCurrencyCents(liveSummary.payOutCents)}
                  </Text>
                </View>

                <View style={[styles.hairline, { backgroundColor: colors.border }]} />

                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <CreditCard size={15} color={colors.primary} />
                    <Text style={[styles.breakdownLabel, { color: colors.inkSecondary }]}>
                      Ventas con tarjeta (no entra a cajón)
                    </Text>
                  </View>
                  <Text style={[styles.breakdownAmount, { color: colors.ink }]}>
                    {formatCurrencyCents(liveSummary.cardSalesCents)}
                  </Text>
                </View>

                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <Landmark size={15} color={colors.primary} />
                    <Text style={[styles.breakdownLabel, { color: colors.inkSecondary }]}>
                      Transferencias (no entra a cajón)
                    </Text>
                  </View>
                  <Text style={[styles.breakdownAmount, { color: colors.ink }]}>
                    {formatCurrencyCents(liveSummary.transferSalesCents)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Cash Movements (Pay In / Pay Out) */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Entradas y salidas de efectivo
              </Text>

              <View style={styles.movementToggleRow}>
                <Pressable
                  onPress={() => setMovementType('PAY_OUT')}
                  style={[
                    styles.movementToggleBtn,
                    {
                      borderColor:
                        movementType === 'PAY_OUT'
                          ? colors.danger
                          : colors.borderStrong,
                      backgroundColor:
                        movementType === 'PAY_OUT'
                          ? colors.dangerSoft
                          : colors.surfaceSubtle,
                    },
                  ]}>
                  <ArrowDownCircle
                    size={16}
                    color={
                      movementType === 'PAY_OUT' ? colors.danger : colors.inkSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.movementToggleText,
                      {
                        color:
                          movementType === 'PAY_OUT' ? colors.danger : colors.ink,
                      },
                    ]}>
                    Salida / Gasto
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setMovementType('PAY_IN')}
                  style={[
                    styles.movementToggleBtn,
                    {
                      borderColor:
                        movementType === 'PAY_IN'
                          ? colors.success
                          : colors.borderStrong,
                      backgroundColor:
                        movementType === 'PAY_IN'
                          ? colors.successSoft
                          : colors.surfaceSubtle,
                    },
                  ]}>
                  <ArrowUpCircle
                    size={16}
                    color={
                      movementType === 'PAY_IN' ? colors.success : colors.inkSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.movementToggleText,
                      {
                        color:
                          movementType === 'PAY_IN' ? colors.success : colors.ink,
                      },
                    ]}>
                    Entrada de efectivo
                  </Text>
                </Pressable>
              </View>

              <View style={styles.quickRow}>
                {quickReasons.map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setMovementReason(r)}
                    style={[
                      styles.quickChip,
                      {
                        borderColor:
                          movementReason === r ? colors.primary : colors.border,
                        backgroundColor:
                          movementReason === r
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.quickChipText,
                        {
                          color:
                            movementReason === r ? colors.primary : colors.inkSecondary,
                        },
                      ]}>
                      {r}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.inlineForm}>
                <TextInput
                  value={movementAmount}
                  onChangeText={setMovementAmount}
                  placeholder="$ Monto"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="decimal-pad"
                  style={[
                    styles.input,
                    styles.amountSmallInput,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
                <TextInput
                  value={movementReason}
                  onChangeText={setMovementReason}
                  placeholder="Motivo (ej. Compra de tortillas, morralla...)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    styles.flexInput,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <Pressable
                onPress={handleAddMovement}
                style={[
                  styles.primaryBtn,
                  styles.selfStartBtn,
                  {
                    backgroundColor:
                      movementType === 'PAY_IN' ? colors.success : colors.danger,
                  },
                ]}>
                <Text style={styles.primaryBtnText}>
                  {movementType === 'PAY_IN'
                    ? 'Registrar entrada'
                    : 'Registrar salida'}
                </Text>
              </Pressable>

              {activeShift.movements.length > 0 ? (
                <View style={styles.movementsList}>
                  {activeShift.movements.map((mv) => (
                    <View
                      key={mv.id}
                      style={[
                        styles.movementRow,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <View style={styles.movementRowLeft}>
                        {mv.type === 'PAY_IN' ? (
                          <ArrowUpCircle size={16} color={colors.success} />
                        ) : (
                          <ArrowDownCircle size={16} color={colors.danger} />
                        )}
                        <View style={styles.movementTextCol}>
                          <Text style={[styles.movementReasonText, { color: colors.ink }]}>
                            {mv.reason}
                          </Text>
                          <Text style={[styles.movementTime, { color: colors.inkMuted }]}>
                            {formatDateTime(mv.createdAt)} · {mv.actorName}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.movementAmtText,
                          {
                            color:
                              mv.type === 'PAY_IN' ? colors.success : colors.danger,
                          },
                        ]}>
                        {mv.type === 'PAY_IN' ? '+' : '-'}
                        {formatCurrencyCents(mv.amountCents)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {/* Close Shift (Corte Z / Arqueo) */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.closeHeaderRow}>
                <View>
                  <Text style={[styles.panelTitle, { color: colors.ink }]}>
                    Cerrar turno (Corte Z)
                  </Text>
                  <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                    Cuenta el efectivo real en caja para cerrar el turno y guardar el
                    corte.
                  </Text>
                </View>
                {!showCloseSection ? (
                  <Pressable
                    onPress={() => {
                      setCountedInput(
                        (liveSummary.expectedCashCents / 100).toFixed(2)
                      );
                      setShowCloseSection(true);
                    }}
                    style={[
                      styles.outlineDangerBtn,
                      {
                        borderColor: colors.dangerBorder,
                        backgroundColor: colors.dangerSoft,
                      },
                    ]}>
                    <Lock size={15} color={colors.danger} />
                    <Text style={[styles.outlineDangerText, { color: colors.danger }]}>
                      Hacer corte
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {showCloseSection ? (
                <View style={styles.closeForm}>
                  <View style={styles.field}>
                    <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                      Efectivo contado físicamente ($ MXN)
                    </Text>
                    <TextInput
                      value={countedInput}
                      onChangeText={setCountedInput}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor={colors.inkMuted}
                      style={[
                        styles.amountInput,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                          color: colors.ink,
                        },
                      ]}
                    />
                  </View>

                  {liveSummary.differenceCents !== null ? (
                    <View
                      style={[
                        styles.diffBanner,
                        {
                          backgroundColor:
                            liveSummary.differenceCents === 0
                              ? colors.successSoft
                              : liveSummary.differenceCents < 0
                                ? colors.dangerSoft
                                : colors.warningSoft,
                          borderColor:
                            liveSummary.differenceCents === 0
                              ? colors.successBorder
                              : liveSummary.differenceCents < 0
                                ? colors.dangerBorder
                                : colors.warningBorder,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.diffLabel,
                          {
                            color:
                              liveSummary.differenceCents === 0
                                ? colors.success
                                : liveSummary.differenceCents < 0
                                  ? colors.danger
                                  : colors.warning,
                          },
                        ]}>
                        {liveSummary.differenceCents === 0
                          ? 'Caja cuadrada exactamente'
                          : liveSummary.differenceCents < 0
                            ? 'Faltante en caja'
                            : 'Sobrante en caja'}
                      </Text>
                      <Text
                        style={[
                          styles.diffValue,
                          {
                            color:
                              liveSummary.differenceCents === 0
                                ? colors.success
                                : liveSummary.differenceCents < 0
                                  ? colors.danger
                                  : colors.warning,
                          },
                        ]}>
                        {liveSummary.differenceCents > 0 ? '+' : ''}
                        {formatCurrencyCents(liveSummary.differenceCents)}
                      </Text>
                    </View>
                  ) : null}

                  <TextInput
                    value={closingNotes}
                    onChangeText={setClosingNotes}
                    placeholder="Nota de cierre (opcional)"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      { borderColor: colors.borderStrong, color: colors.ink },
                    ]}
                  />

                  <View style={styles.closeActionsRow}>
                    <Pressable
                      onPress={() => setShowCloseSection(false)}
                      style={[
                        styles.secondaryBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                        Cancelar
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleCloseShift}
                      style={[styles.primaryBigBtn, styles.flexBtn, { backgroundColor: colors.primary }]}>
                      <Lock size={16} color="#FFFFFF" />
                      <Text style={styles.primaryBigBtnText}>
                        Confirmar cierre de turno
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          </>
        ) : null}

        {/* Shift History */}
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.historyHeader}>
            <History size={17} color={colors.primary} />
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              Historial de cortes ({closedShifts.length})
            </Text>
          </View>

          {closedShifts.length === 0 ? (
            <Text style={[styles.panelSub, { color: colors.inkMuted }]}>
              Aún no hay turnos cerrados registrados.
            </Text>
          ) : (
            closedShifts.map((sh) => {
              const summary =
                sh.closedSummary ??
                computeShiftSummary({
                  openingCashCents: sh.openingCashCents,
                  movements: sh.movements,
                  payments: sh.payments,
                  countedCashCents: sh.countedCashCents,
                });
              const diff = summary.differenceCents ?? 0;
              const isExpanded = expandedHistoryId === sh.id;

              return (
                <View
                  key={sh.id}
                  style={[
                    styles.historyCard,
                    {
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Pressable
                    onPress={() =>
                      setExpandedHistoryId(isExpanded ? null : sh.id)
                    }
                    style={styles.historyTop}>
                    <View style={styles.historyLeft}>
                      <View style={styles.historyTimeRow}>
                        <Clock size={13} color={colors.inkMuted} />
                        <Text style={[styles.historyDate, { color: colors.ink }]}>
                          {formatDateTime(sh.openedAt)} →{' '}
                          {sh.closedAt ? formatDateTime(sh.closedAt) : ''}
                        </Text>
                      </View>
                      <Text style={[styles.historyMeta, { color: colors.inkSecondary }]}>
                        Ventas {formatCurrencyCents(summary.totalSalesCents)} · Contado{' '}
                        {formatCurrencyCents(summary.countedCashCents ?? 0)}
                      </Text>
                    </View>

                    <View style={styles.historyRight}>
                      <View
                        style={[
                          styles.diffTag,
                          {
                            backgroundColor:
                              diff === 0
                                ? colors.successSoft
                                : diff < 0
                                  ? colors.dangerSoft
                                  : colors.warningSoft,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.diffTagText,
                            {
                              color:
                                diff === 0
                                  ? colors.success
                                  : diff < 0
                                    ? colors.danger
                                    : colors.warning,
                            },
                          ]}>
                          {diff === 0
                            ? 'Cuadrado'
                            : `${diff > 0 ? '+' : ''}${formatCurrencyCents(diff)}`}
                        </Text>
                      </View>
                      {isExpanded ? (
                        <ChevronUp size={16} color={colors.inkMuted} />
                      ) : (
                        <ChevronDown size={16} color={colors.inkMuted} />
                      )}
                    </View>
                  </Pressable>

                  {isExpanded ? (
                    <View
                      style={[
                        styles.historyDetail,
                        { borderTopColor: colors.border },
                      ]}>
                      <Text style={[styles.historyDetailLine, { color: colors.inkSecondary }]}>
                        Fondo: {formatCurrencyCents(summary.openingCashCents)} · Efectivo:{' '}
                        {formatCurrencyCents(summary.cashSalesCents)} · Tarjeta:{' '}
                        {formatCurrencyCents(summary.cardSalesCents)} · Transferencia:{' '}
                        {formatCurrencyCents(summary.transferSalesCents)}
                      </Text>
                      <Text style={[styles.historyDetailLine, { color: colors.inkSecondary }]}>
                        Entradas: +{formatCurrencyCents(summary.payInCents)} · Salidas: -
                        {formatCurrencyCents(summary.payOutCents)} · Esperado:{' '}
                        {formatCurrencyCents(summary.expectedCashCents)}
                      </Text>
                      {sh.closingNotes ? (
                        <Text style={[styles.historyNote, { color: colors.inkMuted }]}>
                          Nota: {sh.closingNotes}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {toast ? (
        <View pointerEvents="none" style={styles.toastAnchor}>
          <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
            <Text style={[styles.toastText, { color: colors.canvas }]}>{toast}</Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  statusChipTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  statusChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  content: {
    padding: 16,
    maxWidth: 840,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  panelTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
    gap: 2,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  amountInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '800',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryBigBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  flexBtn: {
    flex: 1,
  },
  primaryBigBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    minWidth: 220,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 16,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  kpiValueBig: {
    fontSize: 28,
    fontWeight: '800',
  },
  kpiMeta: {
    fontSize: 12,
  },
  breakdownList: {
    gap: 10,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  breakdownLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  breakdownAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  hairline: {
    height: 1,
    marginVertical: 4,
  },
  movementToggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  movementToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  movementToggleText: {
    fontSize: 13,
    fontWeight: '800',
  },
  inlineForm: {
    flexDirection: 'row',
    gap: 8,
  },
  amountSmallInput: {
    width: 112,
  },
  flexInput: {
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: 'transparent',
  },
  primaryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selfStartBtn: {
    alignSelf: 'flex-start',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  movementsList: {
    gap: 8,
    marginTop: 4,
  },
  movementRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  movementRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  movementTextCol: {
    flex: 1,
  },
  movementReasonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  movementTime: {
    fontSize: 11,
  },
  movementAmtText: {
    fontSize: 15,
    fontWeight: '800',
  },
  closeHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  outlineDangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  outlineDangerText: {
    fontSize: 13,
    fontWeight: '800',
  },
  closeForm: {
    gap: 12,
    marginTop: 4,
  },
  diffBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 13,
    borderRadius: 11,
    borderWidth: 1,
  },
  diffLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  diffValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  closeActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyCard: {
    borderRadius: 11,
    borderWidth: 1,
    overflow: 'hidden',
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    gap: 10,
  },
  historyLeft: {
    flex: 1,
    gap: 3,
  },
  historyTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  historyDate: {
    fontSize: 13,
    fontWeight: '700',
  },
  historyMeta: {
    fontSize: 12,
  },
  historyRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  diffTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  diffTagText: {
    fontSize: 11,
    fontWeight: '800',
  },
  historyDetail: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 4,
  },
  historyDetailLine: {
    fontSize: 12,
    lineHeight: 17,
  },
  historyNote: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  toastAnchor: {
    position: 'absolute',
    top: 66,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
