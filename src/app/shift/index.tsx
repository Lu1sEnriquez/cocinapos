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
  Landmark,
  Lock,
  Moon,
  Plus,
  Sun,
  Wallet,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeShiftSummary,
  type CashMovementType,
} from '@/domain/shifts/shift';
import { CashMovementModal } from '@/features/shift/CashMovementModal';
import { CloseShiftModal } from '@/features/shift/CloseShiftModal';
import { OpenShiftModal } from '@/features/shift/OpenShiftModal';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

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
  const { colors, isDark } = useAppTheme();
  const {
    isReady,
    catalog,
    shifts,
    bootstrap,
    setColorSchemeMode,
    openShift,
    addCashMovement,
    closeShift,
  } = usePosStore();

  const [openModalVisible, setOpenModalVisible] = useState(false);
  const [movementModalType, setMovementModalType] = useState<CashMovementType | null>(null);
  const [closeModalVisible, setCloseModalVisible] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'OPEN') ?? null,
    [shifts]
  );

  const closedShifts = useMemo(
    () => shifts.filter((s) => s.status === 'CLOSED'),
    [shifts]
  );

  const liveSummary = useMemo(() => {
    if (!activeShift) return null;
    return computeShiftSummary({
      openingCashCents: activeShift.openingCashCents,
      movements: activeShift.movements,
      payments: activeShift.payments,
      countedCashCents: null,
    });
  }, [activeShift]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const handleOpenShift = (openingCashCents: number) => {
    try {
      openShift(openingCashCents);
      setOpenModalVisible(false);
      setToast('Turno de caja abierto');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo abrir el turno.');
    }
  };

  const handleAddMovement = (input: {
    type: CashMovementType;
    amountCents: number;
    reason: string;
  }) => {
    try {
      addCashMovement(input);
      setMovementModalType(null);
      setToast(
        input.type === 'PAY_IN'
          ? 'Entrada de efectivo registrada'
          : 'Salida de efectivo registrada'
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo registrar.');
    }
  };

  const handleCloseShift = (input: {
    countedCashCents: number;
    notes: string | null;
  }) => {
    try {
      closeShift(input);
      setCloseModalVisible(false);
      setToast('Corte de caja cerrado y guardado');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo cerrar el turno.');
    }
  };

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
        <View style={styles.topRight}>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Tema claro' : 'Tema oscuro'}
            onPress={() => setColorSchemeMode(isDark ? 'LIGHT' : 'DARK')}
            style={styles.themeIconBtn}
            hitSlop={8}>
            {isDark ? (
              <Sun size={16} color="#FFFFFF" />
            ) : (
              <Moon size={16} color="#FFFFFF" />
            )}
          </Pressable>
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
                  Turno de caja cerrado
                </Text>
                <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                  Abre un turno e indica el fondo inicial en efectivo para registrar
                  ventas, salidas y arqueo.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => setOpenModalVisible(true)}
              style={({ pressed }) => [
                styles.primaryBigBtn,
                { backgroundColor: colors.primary },
                pressed && { backgroundColor: colors.primaryPressed },
              ]}>
              <CheckCircle2 size={18} color="#FFFFFF" />
              <Text style={styles.primaryBigBtnText}>Abrir turno de caja</Text>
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

            {/* Quick Shift Actions Bar */}
            <View style={styles.actionGrid}>
              <Pressable
                onPress={() => setMovementModalType('PAY_IN')}
                style={[
                  styles.actionCardBtn,
                  {
                    backgroundColor: colors.successSoft,
                    borderColor: colors.successBorder,
                  },
                ]}>
                <ArrowUpCircle size={18} color={colors.success} />
                <Text style={[styles.actionCardText, { color: colors.success }]}>
                  Entrada
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setMovementModalType('PAY_OUT')}
                style={[
                  styles.actionCardBtn,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}>
                <ArrowDownCircle size={18} color={colors.danger} />
                <Text style={[styles.actionCardText, { color: colors.danger }]}>
                  Salida / Gasto
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setCloseModalVisible(true)}
                style={({ pressed }) => [
                  styles.actionCardBtn,
                  styles.actionCloseBtn,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
                  pressed && { backgroundColor: colors.primaryPressed },
                ]}>
                <Lock size={16} color="#FFFFFF" />
                <Text style={[styles.actionCardText, styles.actionCloseText]}>
                  Hacer corte Z
                </Text>
              </Pressable>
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

            {/* Cash Movements Log (modal trigger in header) */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.panelHeaderRow}>
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  Movimientos de efectivo ({activeShift.movements.length})
                </Text>
                <Pressable
                  onPress={() => setMovementModalType('PAY_OUT')}
                  style={[
                    styles.headerActionPill,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primaryBorder,
                    },
                  ]}>
                  <Plus size={14} color={colors.primary} />
                  <Text style={[styles.headerActionText, { color: colors.primary }]}>
                    Registrar
                  </Text>
                </Pressable>
              </View>

              {activeShift.movements.length === 0 ? (
                <Text style={[styles.panelSub, { color: colors.inkMuted }]}>
                  Sin entradas ni salidas registradas en este turno.
                </Text>
              ) : (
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
              )}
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

      <OpenShiftModal
        visible={openModalVisible}
        onClose={() => setOpenModalVisible(false)}
        onSubmit={handleOpenShift}
        onToast={setToast}
      />

      <CashMovementModal
        visible={movementModalType !== null}
        initialType={movementModalType ?? 'PAY_OUT'}
        onClose={() => setMovementModalType(null)}
        onSubmit={handleAddMovement}
        onToast={setToast}
      />

      {liveSummary ? (
        <CloseShiftModal
          visible={closeModalVisible}
          expectedCashCents={liveSummary.expectedCashCents}
          totalSalesCents={liveSummary.totalSalesCents}
          paymentsCount={liveSummary.paymentsCount}
          onClose={() => setCloseModalVisible(false)}
          onSubmit={handleCloseShift}
          onToast={setToast}
        />
      ) : null}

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
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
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
    gap: 14,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  headerActionText: {
    fontSize: 12,
    fontWeight: '800',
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
    gap: 3,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  primaryBigBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 11,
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
    flexGrow: 1,
    flexBasis: 260,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  kpiValueBig: {
    fontSize: 28,
    fontWeight: '900',
  },
  kpiMeta: {
    fontSize: 12,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionCardBtn: {
    flexGrow: 1,
    flexBasis: 140,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionCloseBtn: {
    flexBasis: 170,
  },
  actionCardText: {
    fontSize: 13,
    fontWeight: '800',
  },
  actionCloseText: {
    color: '#FFFFFF',
  },
  breakdownList: {
    gap: 10,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    flexShrink: 1,
  },
  breakdownAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  hairline: {
    height: 1,
    marginVertical: 2,
  },
  movementsList: {
    gap: 8,
  },
  movementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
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
    gap: 2,
  },
  movementReasonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  movementTime: {
    fontSize: 11,
  },
  movementAmtText: {
    fontSize: 14,
    fontWeight: '800',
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
