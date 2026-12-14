import { router } from 'expo-router';
import {
  ArrowLeft,
  Banknote,
  Clock,
  CreditCard,
  History,
  Landmark,
  Package,
  ReceiptText,
  ShoppingBag,
  Utensils,
  Wallet,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  buildSalesReport,
  type PaymentMethodBucketType,
  type SalesChannelKey,
  type SalesReportRange,
} from '@/domain/reports/salesReport';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, getLocalBusinessDate } from '@/utils/format';

const RANGE_OPTIONS: { id: SalesReportRange; label: string }[] = [
  { id: 'TODAY', label: 'Hoy' },
  { id: 'LAST_7_DAYS', label: 'Últimos 7 días' },
  { id: 'ALL', label: 'Todo el historial' },
];

const PAYMENT_ICONS: Record<PaymentMethodBucketType, typeof Banknote> = {
  CASH: Banknote,
  CARD: CreditCard,
  TRANSFER: Landmark,
  OTHER: Wallet,
};

const CHANNEL_ICONS: Record<SalesChannelKey, typeof Utensils> = {
  DINE_IN: Utensils,
  TAKEOUT: ShoppingBag,
  DELIVERY: Package,
};

export default function SalesReportsScreen() {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const {
    isReady,
    catalog,
    orders,
    refunds,
    shifts,
    paymentInfoByOrderId,
    storeProfile,
    bootstrap,
  } = usePosStore();

  const [range, setRange] = useState<SalesReportRange>('TODAY');

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const referenceBusinessDate = getLocalBusinessDate();

  const report = useMemo(
    () =>
      buildSalesReport({
        orders,
        refunds,
        catalog,
        shifts,
        paymentInfoByOrderId,
        range,
        referenceBusinessDate,
      }),
    [
      orders,
      refunds,
      catalog,
      shifts,
      paymentInfoByOrderId,
      range,
      referenceBusinessDate,
    ]
  );

  const maxHourlySalesCents = useMemo(
    () =>
      report.peakHours.reduce((max, b) => Math.max(max, b.salesCents), 0),
    [report.peakHours]
  );

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable
          onPress={() => router.replace('/pos')}
          style={styles.topBtn}
          hitSlop={8}>
          <ArrowLeft size={19} color="#FFFFFF" />
          <Text style={styles.topBtnText}>Ventas</Text>
        </Pressable>
        <Text style={styles.topTitle}>Reportes de ventas</Text>
        <Pressable
          onPress={() => router.push('/shift')}
          style={styles.topBtn}
          hitSlop={8}>
          <Clock size={16} color="#FFFFFF" />
          <Text style={styles.topBtnText}>Turnos</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.filterHeaderRow}>
          <View style={styles.filterPillsRow}>
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setRange(opt.id)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.filterPillText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.dateBadgeText, { color: colors.inkSecondary }]}>
            {storeProfile.storeName} · {referenceBusinessDate}
          </Text>
        </View>

        <View style={styles.kpiGrid}>
          <View
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
              Ventas netas
            </Text>
            <Text style={[styles.kpiValuePrimary, { color: colors.primary }]}>
              {formatCurrencyCents(report.netSalesCents)}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.inkMuted }]}>
              Bruto {formatCurrencyCents(report.grossSalesCents)}
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
              Total cobrado
            </Text>
            <Text style={[styles.kpiValue, { color: colors.success }]}>
              {formatCurrencyCents(report.totalCollectedCents)}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.inkMuted }]}>
              Incluye propinas
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
              Tickets cobrados
            </Text>
            <Text style={[styles.kpiValue, { color: colors.ink }]}>
              {report.paidOrdersCount}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.inkMuted }]}>
              Cancelados: {report.voidedOrdersCount}
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
              Ticket promedio
            </Text>
            <Text style={[styles.kpiValue, { color: colors.ink }]}>
              {formatCurrencyCents(report.averageTicketCents)}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.inkMuted }]}>
              Sobre venta neta
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
              Propinas
            </Text>
            <Text style={[styles.kpiValue, { color: colors.ink }]}>
              {formatCurrencyCents(report.tipsCents)}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.inkMuted }]}>
              Tarjeta / Transferencia
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
              Descuentos y reembolsos
            </Text>
            <Text
              style={[
                styles.kpiValue,
                {
                  color:
                    report.discountsCents + report.refundsCents > 0
                      ? colors.danger
                      : colors.ink,
                },
              ]}>
              {formatCurrencyCents(report.discountsCents + report.refundsCents)}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.inkMuted }]}>
              Desc. {formatCurrencyCents(report.discountsCents)} · Reemb.{' '}
              {formatCurrencyCents(report.refundsCents)}
            </Text>
          </View>
        </View>

        <View style={[styles.panelsRow, isWide && styles.panelsRowWide]}>
          <View
            style={[
              styles.panel,
              isWide && styles.panelHalf,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              Cobros por método de pago
            </Text>
            <View style={styles.breakdownList}>
              {report.byPaymentMethod.map((row) => {
                const Icon = PAYMENT_ICONS[row.methodType];
                return (
                  <View key={row.methodType} style={styles.breakdownItem}>
                    <View style={styles.breakdownHeader}>
                      <View style={styles.breakdownLabelRow}>
                        <Icon size={16} color={colors.primary} />
                        <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                          {row.label}
                        </Text>
                        <Text
                          style={[
                            styles.breakdownCount,
                            { color: colors.inkMuted },
                          ]}>
                          {row.ordersCount} {row.ordersCount === 1 ? 'ticket' : 'tickets'}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownAmount, { color: colors.ink }]}>
                        {formatCurrencyCents(row.amountCents)}{' '}
                        <Text style={[styles.shareText, { color: colors.inkMuted }]}>
                          ({row.sharePercent}%)
                        </Text>
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        { backgroundColor: colors.surfaceMuted },
                      ]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            backgroundColor: colors.primary,
                            width: `${row.sharePercent}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.panel,
              isWide && styles.panelHalf,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              Ventas netas por canal
            </Text>
            <View style={styles.breakdownList}>
              {report.byChannel.map((row) => {
                const Icon = CHANNEL_ICONS[row.channelKey];
                return (
                  <View key={row.channelKey} style={styles.breakdownItem}>
                    <View style={styles.breakdownHeader}>
                      <View style={styles.breakdownLabelRow}>
                        <Icon size={16} color={colors.accent} />
                        <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                          {row.label}
                        </Text>
                        <Text
                          style={[
                            styles.breakdownCount,
                            { color: colors.inkMuted },
                          ]}>
                          {row.ordersCount} {row.ordersCount === 1 ? 'ticket' : 'tickets'}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownAmount, { color: colors.ink }]}>
                        {formatCurrencyCents(row.amountCents)}{' '}
                        <Text style={[styles.shareText, { color: colors.inkMuted }]}>
                          ({row.sharePercent}%)
                        </Text>
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        { backgroundColor: colors.surfaceMuted },
                      ]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            backgroundColor: colors.accent,
                            width: `${row.sharePercent}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        <View style={[styles.panelsRow, isWide && styles.panelsRowWide]}>
          <View
            style={[
              styles.panel,
              isWide && styles.panelHalf,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.panelHeaderRow}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Productos y combos más vendidos
              </Text>
              <Text style={[styles.panelMeta, { color: colors.inkMuted }]}>
                Top {report.topProducts.length}
              </Text>
            </View>

            {report.topProducts.length === 0 ? (
              <View style={styles.emptyBox}>
                <Package size={22} color={colors.inkMuted} />
                <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
                  Aún no hay ventas cobradas en este periodo.
                </Text>
              </View>
            ) : (
              <View style={styles.rankList}>
                {report.topProducts.map((prod, idx) => (
                  <View
                    key={prod.productId}
                    style={[
                      styles.rankRow,
                      { borderBottomColor: colors.border },
                    ]}>
                    <View
                      style={[
                        styles.rankBadge,
                        {
                          backgroundColor:
                            idx === 0 ? colors.primarySoft : colors.surfaceMuted,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.rankBadgeText,
                          {
                            color: idx === 0 ? colors.primary : colors.inkSecondary,
                          },
                        ]}>
                        #{idx + 1}
                      </Text>
                    </View>
                    <View style={styles.rankInfo}>
                      <View style={styles.rankNameRow}>
                        <Text
                          style={[styles.rankName, { color: colors.ink }]}
                          numberOfLines={1}>
                          {prod.productName}
                        </Text>
                        {prod.isCombo ? (
                          <View
                            style={[
                              styles.comboTag,
                              { backgroundColor: colors.primarySoft },
                            ]}>
                            <Text
                              style={[
                                styles.comboTagText,
                                { color: colors.primary },
                              ]}>
                              COMBO
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.rankQty, { color: colors.inkMuted }]}>
                        {prod.quantitySold} {prod.quantitySold === 1 ? 'unidad' : 'unidades'}
                      </Text>
                    </View>
                    <Text style={[styles.rankRevenue, { color: colors.ink }]}>
                      {formatCurrencyCents(prod.revenueCents)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View
            style={[
              styles.panel,
              isWide && styles.panelHalf,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.panelHeaderRow}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Ventas por horario
              </Text>
              <History size={16} color={colors.inkMuted} />
            </View>

            {report.peakHours.length === 0 ? (
              <View style={styles.emptyBox}>
                <Clock size={22} color={colors.inkMuted} />
                <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
                  Sin actividad registrada por hora en este periodo.
                </Text>
              </View>
            ) : (
              <View style={styles.breakdownList}>
                {report.peakHours.map((bucket) => {
                  const pct =
                    maxHourlySalesCents > 0
                      ? Math.round((bucket.salesCents / maxHourlySalesCents) * 100)
                      : 0;
                  return (
                    <View key={bucket.hour} style={styles.breakdownItem}>
                      <View style={styles.breakdownHeader}>
                        <View style={styles.breakdownLabelRow}>
                          <Text style={[styles.breakdownLabel, { color: colors.ink }]}>
                            {bucket.label}
                          </Text>
                          <Text
                            style={[
                              styles.breakdownCount,
                              { color: colors.inkMuted },
                            ]}>
                            {bucket.ordersCount}{' '}
                            {bucket.ordersCount === 1 ? 'ticket' : 'tickets'}
                          </Text>
                        </View>
                        <Text style={[styles.breakdownAmount, { color: colors.ink }]}>
                          {formatCurrencyCents(bucket.salesCents)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.barTrack,
                          { backgroundColor: colors.surfaceMuted },
                        ]}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              backgroundColor: colors.success,
                              width: `${pct}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <Pressable
              onPress={() => router.push('/receipts')}
              style={[
                styles.receiptsShortcutBtn,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <ReceiptText size={16} color={colors.primary} />
              <Text style={[styles.receiptsShortcutText, { color: colors.primary }]}>
                Ver recibos detallados
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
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
  },
  topBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  topBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    gap: 16,
    maxWidth: 1180,
    width: '100%',
    alignSelf: 'center',
  },
  filterHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterPill: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dateBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    flexGrow: 1,
    flexBasis: 170,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  kpiValuePrimary: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  kpiSub: {
    fontSize: 11,
  },
  panelsRow: {
    gap: 14,
  },
  panelsRowWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  panel: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 14,
  },
  panelHalf: {
    flex: 1,
  },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  panelMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  breakdownList: {
    gap: 12,
  },
  breakdownItem: {
    gap: 6,
  },
  breakdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  breakdownLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 1,
  },
  breakdownLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  breakdownCount: {
    fontSize: 11,
  },
  breakdownAmount: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  shareText: {
    fontWeight: '600',
    fontSize: 12,
  },
  barTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  emptyBox: {
    paddingVertical: 22,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  rankList: {
    gap: 4,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  rankInfo: {
    flex: 1,
    gap: 2,
  },
  rankNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rankName: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  comboTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  comboTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  rankQty: {
    fontSize: 11,
  },
  rankRevenue: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  receiptsShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 4,
  },
  receiptsShortcutText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
