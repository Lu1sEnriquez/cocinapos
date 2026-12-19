import { router } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Clock,
  Minus,
  Moon,
  Package,
  PieChart,
  Plus,
  ReceiptText,
  ShieldAlert,
  Sun,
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
  type SalesReportHourRange,
  type SalesReportRange,
} from '@/domain/reports/salesReport';
import {
  DonutChart,
  VerticalBarChart,
  type BarChartDatum,
  type DonutSlice,
} from '@/features/reports/ReportCharts';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, getLocalBusinessDate } from '@/utils/format';

const RANGE_OPTIONS: { id: SalesReportRange; label: string }[] = [
  { id: 'TODAY', label: 'Hoy' },
  { id: 'YESTERDAY', label: 'Ayer' },
  { id: 'LAST_7_DAYS', label: '7 días' },
  { id: 'THIS_MONTH', label: 'Este mes' },
  { id: 'PREV_MONTH', label: 'Mes anterior' },
  { id: 'ALL', label: 'Todo' },
];

type HourPresetId = 'ALL_DAY' | 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'CUSTOM';

const HOUR_PRESETS: {
  id: HourPresetId;
  label: string;
  range: SalesReportHourRange | null;
}[] = [
  { id: 'ALL_DAY', label: 'Todo el día', range: null },
  { id: 'MORNING', label: 'Mañana (7-14h)', range: { startHour: 7, endHour: 14 } },
  { id: 'AFTERNOON', label: 'Tarde (14-20h)', range: { startHour: 14, endHour: 20 } },
  { id: 'NIGHT', label: 'Noche (20-03h)', range: { startHour: 20, endHour: 3 } },
  { id: 'CUSTOM', label: 'Horario exacto', range: null },
];

const PAYMENT_COLORS: Record<PaymentMethodBucketType, string> = {
  CASH: '#16A34A',
  CARD: '#2563EB',
  TRANSFER: '#7C3AED',
  OTHER: '#64748B',
};

const CHANNEL_COLORS: Record<SalesChannelKey, string> = {
  DINE_IN: '#0F4C5C',
  TAKEOUT: '#EA580C',
  DELIVERY: '#2563EB',
};

const CUSTOM_CHANNEL_PALETTE = [
  '#0F4C5C',
  '#EA580C',
  '#2563EB',
  '#16A34A',
  '#7C3AED',
  '#D97706',
  '#DB2777',
] as const;

function formatCompactPesos(cents: number): string {
  const pesos = cents / 100;
  if (pesos >= 10000) {
    return `$${(pesos / 1000).toFixed(0)}k`;
  }
  if (pesos >= 1000) {
    return `$${(pesos / 1000).toFixed(1)}k`;
  }
  return `$${Math.round(pesos)}`;
}

function formatHour(hour: number): string {
  return `${String(((hour % 24) + 24) % 24).padStart(2, '0')}:00`;
}

export default function SalesReportsScreen() {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const {
    isReady,
    catalog,
    orders,
    refunds,
    shifts,
    paymentInfoByOrderId,
    setColorSchemeMode,
    storeProfile,
    bootstrap,
  } = usePosStore();

  const [range, setRange] = useState<SalesReportRange>('TODAY');
  const [hourPreset, setHourPreset] = useState<HourPresetId>('ALL_DAY');
  const [customStartHour, setCustomStartHour] = useState<number>(8);
  const [customEndHour, setCustomEndHour] = useState<number>(22);
  const [barModePref, setBarModePref] = useState<'AUTO' | 'HOUR' | 'DAY'>('AUTO');
  const [secondaryDonutTab, setSecondaryDonutTab] = useState<'CATEGORY' | 'CHANNEL'>(
    'CATEGORY'
  );

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const referenceBusinessDate = getLocalBusinessDate();

  const activeHourRange: SalesReportHourRange | null = useMemo(() => {
    if (hourPreset === 'ALL_DAY') return null;
    if (hourPreset === 'CUSTOM') {
      return { startHour: customStartHour, endHour: customEndHour };
    }
    return HOUR_PRESETS.find((p) => p.id === hourPreset)?.range ?? null;
  }, [hourPreset, customStartHour, customEndHour]);

  const report = useMemo(
    () =>
      buildSalesReport({
        orders,
        refunds,
        catalog,
        shifts,
        paymentInfoByOrderId,
        range,
        hourRange: activeHourRange,
        referenceBusinessDate,
      }),
    [
      orders,
      refunds,
      catalog,
      shifts,
      paymentInfoByOrderId,
      range,
      activeHourRange,
      referenceBusinessDate,
    ]
  );

  const effectiveBarMode: 'HOUR' | 'DAY' =
    barModePref === 'AUTO'
      ? range === 'TODAY' || range === 'YESTERDAY'
        ? 'HOUR'
        : 'DAY'
      : barModePref;

  const paymentSlices = useMemo<DonutSlice[]>(
    () =>
      report.byPaymentMethod.map((row) => ({
        key: row.methodType,
        label: row.label,
        value: row.amountCents,
        formattedValue: formatCurrencyCents(row.amountCents),
        sharePercent: row.sharePercent,
        color: PAYMENT_COLORS[row.methodType],
        sublabel: `${row.ordersCount} ${row.ordersCount === 1 ? 'ticket' : 'tickets'}`,
      })),
    [report.byPaymentMethod]
  );

  const categorySlices = useMemo<DonutSlice[]>(
    () =>
      report.byCategory.map((row) => ({
        key: row.categoryId,
        label: row.label,
        value: row.amountCents,
        formattedValue: formatCurrencyCents(row.amountCents),
        sharePercent: row.sharePercent,
        color: row.color,
        sublabel: `${row.quantitySold} ${row.quantitySold === 1 ? 'unidad' : 'unidades'}`,
      })),
    [report.byCategory]
  );

  const channelSlices = useMemo<DonutSlice[]>(() => {
    if (report.byDiningOption.length > 0) {
      return report.byDiningOption.map((row, idx) => ({
        key: row.diningOptionId,
        label: row.label,
        value: row.amountCents,
        formattedValue: formatCurrencyCents(row.amountCents),
        sharePercent: row.sharePercent,
        color:
          CUSTOM_CHANNEL_PALETTE[idx % CUSTOM_CHANNEL_PALETTE.length] ??
          CHANNEL_COLORS[row.code],
        sublabel:
          row.commissionCents > 0
            ? `${row.ordersCount} tkt · Com. -${formatCurrencyCents(row.commissionCents)}`
            : `${row.ordersCount} ${row.ordersCount === 1 ? 'ticket' : 'tickets'}`,
      }));
    }
    return report.byChannel.map((row) => ({
      key: row.channelKey,
      label: row.label,
      value: row.amountCents,
      formattedValue: formatCurrencyCents(row.amountCents),
      sharePercent: row.sharePercent,
      color: CHANNEL_COLORS[row.channelKey],
      sublabel: `${row.ordersCount} ${row.ordersCount === 1 ? 'ticket' : 'tickets'}`,
    }));
  }, [report.byDiningOption, report.byChannel]);

  const barChartData = useMemo<BarChartDatum[]>(() => {
    if (effectiveBarMode === 'HOUR') {
      return report.peakHours.map((b) => ({
        key: `h-${b.hour}`,
        label: `${String(b.hour).padStart(2, '0')}h`,
        value: b.salesCents,
        formattedShortValue: formatCompactPesos(b.salesCents),
        sublabel: `${b.ordersCount} tkt`,
      }));
    }
    return report.dailySales.map((d) => ({
      key: d.businessDate,
      label: d.label,
      value: d.salesCents,
      formattedShortValue: formatCompactPesos(d.salesCents),
      sublabel: `${d.ordersCount} tkt`,
    }));
  }, [effectiveBarMode, report.peakHours, report.dailySales]);

  const paymentDonutTotalCents = useMemo(
    () => report.byPaymentMethod.reduce((sum, r) => sum + r.amountCents, 0),
    [report.byPaymentMethod]
  );

  const categoryDonutTotalCents = useMemo(
    () => report.byCategory.reduce((sum, r) => sum + r.amountCents, 0),
    [report.byCategory]
  );

  const adjustCustomHour = (which: 'start' | 'end', delta: number) => {
    if (which === 'start') {
      setCustomStartHour((prev) => (prev + delta + 24) % 24);
    } else {
      setCustomEndHour((prev) => (prev + delta + 24) % 24);
    }
  };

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
        <View style={styles.topRight}>
          <Pressable
            onPress={() => router.push('/shift')}
            style={styles.topBtn}
            hitSlop={8}>
            <Clock size={16} color="#FFFFFF" />
            <Text style={styles.topBtnText}>Turnos</Text>
          </Pressable>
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
        {/* Period + Hour Range Filters */}
        <View
          style={[
            styles.filtersCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.filterHeaderRow}>
            <Text style={[styles.filterCaption, { color: colors.inkSecondary }]}>
              PERIODO
            </Text>
            <Text style={[styles.dateBadgeText, { color: colors.inkMuted }]}>
              {storeProfile.storeName} · {referenceBusinessDate}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterPillsRow}>
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setRange(opt.id);
                    setBarModePref('AUTO');
                  }}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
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
          </ScrollView>

          <View style={[styles.filterDivider, { backgroundColor: colors.border }]} />

          <View style={styles.filterHeaderRow}>
            <View style={styles.filterCaptionRow}>
              <Clock size={13} color={colors.inkSecondary} />
              <Text style={[styles.filterCaption, { color: colors.inkSecondary }]}>
                RANGO DE HORAS
              </Text>
            </View>
            {activeHourRange ? (
              <Text style={[styles.activeHourBadge, { color: colors.primary }]}>
                {formatHour(activeHourRange.startHour)} –{' '}
                {formatHour(activeHourRange.endHour)}
              </Text>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterPillsRow}>
            {HOUR_PRESETS.map((preset) => {
              const active = hourPreset === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setHourPreset(preset.id)}
                  style={[
                    styles.hourPill,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.surfaceSubtle,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.hourPillText,
                      { color: active ? colors.primary : colors.inkSecondary },
                    ]}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {hourPreset === 'CUSTOM' ? (
            <View
              style={[
                styles.customHourBar,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}>
              <View style={styles.hourStepperGroup}>
                <Text style={[styles.hourStepperLabel, { color: colors.inkSecondary }]}>
                  Desde
                </Text>
                <View style={styles.hourStepperControls}>
                  <Pressable
                    onPress={() => adjustCustomHour('start', -1)}
                    style={[
                      styles.hourStepBtn,
                      { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}>
                    <Minus size={14} color={colors.ink} />
                  </Pressable>
                  <Text style={[styles.hourStepValue, { color: colors.ink }]}>
                    {formatHour(customStartHour)}
                  </Text>
                  <Pressable
                    onPress={() => adjustCustomHour('start', 1)}
                    style={[
                      styles.hourStepBtn,
                      { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}>
                    <Plus size={14} color={colors.ink} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.hourStepperGroup}>
                <Text style={[styles.hourStepperLabel, { color: colors.inkSecondary }]}>
                  Hasta
                </Text>
                <View style={styles.hourStepperControls}>
                  <Pressable
                    onPress={() => adjustCustomHour('end', -1)}
                    style={[
                      styles.hourStepBtn,
                      { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}>
                    <Minus size={14} color={colors.ink} />
                  </Pressable>
                  <Text style={[styles.hourStepValue, { color: colors.ink }]}>
                    {formatHour(customEndHour)}
                  </Text>
                  <Pressable
                    onPress={() => adjustCustomHour('end', 1)}
                    style={[
                      styles.hourStepBtn,
                      { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}>
                    <Plus size={14} color={colors.ink} />
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {/* KPI Cards */}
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
              Propinas {formatCurrencyCents(report.tipsCents)}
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

          {report.estimatedPaymentFeesCents + report.estimatedChannelFeesCents > 0 ? (
            <View
              style={[
                styles.kpiCard,
                { backgroundColor: colors.surface, borderColor: colors.warningBorder },
              ]}>
              <Text style={[styles.kpiLabel, { color: colors.inkSecondary }]}>
                Neto tras comisiones
              </Text>
              <Text style={[styles.kpiValue, { color: colors.primary }]}>
                {formatCurrencyCents(report.netAfterCommissionsCents)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.warning }]}>
                Term. -{formatCurrencyCents(report.estimatedPaymentFeesCents)} · Apps -
                {formatCurrencyCents(report.estimatedChannelFeesCents)}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Sales Trend Vertical Bar Chart (Hourly / Daily) */}
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.panelHeaderRow}>
            <View style={styles.panelTitleRow}>
              <BarChart3 size={17} color={colors.primary} />
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                {effectiveBarMode === 'HOUR'
                  ? 'Ventas por hora'
                  : 'Ventas por día'}
              </Text>
            </View>
            <View
              style={[
                styles.segmentedWrap,
                { backgroundColor: colors.surfaceMuted },
              ]}>
              <Pressable
                onPress={() => setBarModePref('HOUR')}
                style={[
                  styles.segmentedBtn,
                  effectiveBarMode === 'HOUR' && {
                    backgroundColor: colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.segmentedText,
                    {
                      color:
                        effectiveBarMode === 'HOUR'
                          ? colors.primary
                          : colors.inkSecondary,
                    },
                  ]}>
                  Por hora
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setBarModePref('DAY')}
                style={[
                  styles.segmentedBtn,
                  effectiveBarMode === 'DAY' && {
                    backgroundColor: colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.segmentedText,
                    {
                      color:
                        effectiveBarMode === 'DAY'
                          ? colors.primary
                          : colors.inkSecondary,
                    },
                  ]}>
                  Por día
                </Text>
              </Pressable>
            </View>
          </View>

          <VerticalBarChart
            data={barChartData}
            emptyText={
              effectiveBarMode === 'HOUR'
                ? 'Sin ventas registradas en este rango de horas.'
                : 'Sin ventas registradas en los días seleccionados.'
            }
          />
        </View>

        {/* Donut Charts Row: Payment Methods + Categories/Channels */}
        <View style={[styles.panelsRow, isWide && styles.panelsRowWide]}>
          <View
            style={[
              styles.panel,
              isWide && styles.panelHalf,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.panelHeaderRow}>
              <View style={styles.panelTitleRow}>
                <PieChart size={17} color={colors.primary} />
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  Cobros por método de pago
                </Text>
              </View>
            </View>

            <DonutChart
              slices={paymentSlices}
              centerValue={formatCurrencyCents(paymentDonutTotalCents)}
              centerLabel="Cobrado"
              emptyText="Aún no hay cobros en este periodo."
            />
          </View>

          <View
            style={[
              styles.panel,
              isWide && styles.panelHalf,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.panelHeaderRow}>
              <View style={styles.panelTitleRow}>
                <PieChart size={17} color={colors.accent} />
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  {secondaryDonutTab === 'CATEGORY'
                    ? 'Ventas por categoría'
                    : 'Ventas por canal'}
                </Text>
              </View>
              <View
                style={[
                  styles.segmentedWrap,
                  { backgroundColor: colors.surfaceMuted },
                ]}>
                <Pressable
                  onPress={() => setSecondaryDonutTab('CATEGORY')}
                  style={[
                    styles.segmentedBtn,
                    secondaryDonutTab === 'CATEGORY' && {
                      backgroundColor: colors.surface,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.segmentedText,
                      {
                        color:
                          secondaryDonutTab === 'CATEGORY'
                            ? colors.primary
                            : colors.inkSecondary,
                      },
                    ]}>
                    Categorías
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSecondaryDonutTab('CHANNEL')}
                  style={[
                    styles.segmentedBtn,
                    secondaryDonutTab === 'CHANNEL' && {
                      backgroundColor: colors.surface,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.segmentedText,
                      {
                        color:
                          secondaryDonutTab === 'CHANNEL'
                            ? colors.primary
                            : colors.inkSecondary,
                      },
                    ]}>
                    Canales
                  </Text>
                </Pressable>
              </View>
            </View>

            {secondaryDonutTab === 'CATEGORY' ? (
              <DonutChart
                slices={categorySlices}
                centerValue={formatCurrencyCents(categoryDonutTotalCents)}
                centerLabel="Artículos"
                emptyText="Sin artículos vendidos en este periodo."
              />
            ) : (
              <DonutChart
                slices={channelSlices}
                centerValue={formatCurrencyCents(report.netSalesCents)}
                centerLabel="Venta neta"
                emptyText="Sin ventas por canal en este periodo."
              />
            )}
          </View>
        </View>

        {/* Bottom Row: Top Products + Loss-Prevention Audit */}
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
                        {prod.quantitySold}{' '}
                        {prod.quantitySold === 1 ? 'unidad' : 'unidades'}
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
              <View style={styles.panelTitleRow}>
                <ShieldAlert size={17} color={colors.warning} />
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  Control de pérdidas y auditoría
                </Text>
              </View>
            </View>

            <View style={styles.auditStatsGrid}>
              <View
                style={[
                  styles.auditStatBox,
                  {
                    backgroundColor:
                      report.auditSummary.voidedItemsCount > 0
                        ? colors.dangerSoft
                        : colors.surfaceSubtle,
                    borderColor:
                      report.auditSummary.voidedItemsCount > 0
                        ? colors.dangerBorder
                        : colors.border,
                  },
                ]}>
                <Text style={[styles.auditStatLabel, { color: colors.inkSecondary }]}>
                  Artículos cancelados
                </Text>
                <Text
                  style={[
                    styles.auditStatVal,
                    {
                      color:
                        report.auditSummary.voidedItemsCount > 0
                          ? colors.danger
                          : colors.ink,
                    },
                  ]}>
                  {report.auditSummary.voidedItemsCount}
                </Text>
                <Text style={[styles.auditStatSub, { color: colors.inkMuted }]}>
                  {formatCurrencyCents(report.auditSummary.voidedItemsValueCents)}
                </Text>
              </View>

              <View
                style={[
                  styles.auditStatBox,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.auditStatLabel, { color: colors.inkSecondary }]}>
                  Descuentos
                </Text>
                <Text
                  style={[
                    styles.auditStatVal,
                    {
                      color:
                        report.auditSummary.discountsCents > 0
                          ? colors.warning
                          : colors.ink,
                    },
                  ]}>
                  {formatCurrencyCents(report.auditSummary.discountsCents)}
                </Text>
                <Text style={[styles.auditStatSub, { color: colors.inkMuted }]}>
                  En tickets cobrados
                </Text>
              </View>

              <View
                style={[
                  styles.auditStatBox,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.auditStatLabel, { color: colors.inkSecondary }]}>
                  Reembolsos
                </Text>
                <Text
                  style={[
                    styles.auditStatVal,
                    {
                      color:
                        report.auditSummary.refundsCents > 0
                          ? colors.danger
                          : colors.ink,
                    },
                  ]}>
                  {formatCurrencyCents(report.auditSummary.refundsCents)}
                </Text>
                <Text style={[styles.auditStatSub, { color: colors.inkMuted }]}>
                  {report.auditSummary.refundsCount}{' '}
                  {report.auditSummary.refundsCount === 1 ? 'evento' : 'eventos'}
                </Text>
              </View>

              <View
                style={[
                  styles.auditStatBox,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.auditStatLabel, { color: colors.inkSecondary }]}>
                  Cuentas canceladas
                </Text>
                <Text style={[styles.auditStatVal, { color: colors.ink }]}>
                  {report.auditSummary.voidedOrdersCount}
                </Text>
                <Text style={[styles.auditStatSub, { color: colors.inkMuted }]}>
                  Tickets anulados
                </Text>
              </View>
            </View>

            {report.auditSummary.recentVoidedItems.length > 0 ? (
              <View style={styles.auditVoidList}>
                <Text style={[styles.auditListTitle, { color: colors.inkSecondary }]}>
                  Últimos artículos cancelados en cocina
                </Text>
                {report.auditSummary.recentVoidedItems.map((row, idx) => (
                  <View
                    key={`${row.orderId}-${idx}`}
                    style={[
                      styles.auditVoidRow,
                      { borderBottomColor: colors.border },
                    ]}>
                    <AlertTriangle size={14} color={colors.danger} />
                    <View style={styles.auditVoidInfo}>
                      <Text
                        numberOfLines={1}
                        style={[styles.auditVoidName, { color: colors.ink }]}>
                        {row.quantity}× {row.productName}{' '}
                        <Text style={{ color: colors.inkMuted, fontWeight: '600' }}>
                          ({row.orderName})
                        </Text>
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.auditVoidReason, { color: colors.inkSecondary }]}>
                        Motivo: {row.reason}
                      </Text>
                    </View>
                    <Text style={[styles.auditVoidAmount, { color: colors.danger }]}>
                      {formatCurrencyCents(row.amountCents)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.auditCleanNote, { color: colors.success }]}>
                Sin cancelaciones de cocina registradas en este filtro.
              </Text>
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
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    gap: 14,
    maxWidth: 1180,
    width: '100%',
    alignSelf: 'center',
  },
  filtersCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterCaptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  filterCaption: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  activeHourBadge: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 8,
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
  filterDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 2,
  },
  hourPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  hourPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  customHourBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'space-around',
  },
  hourStepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hourStepperLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  hourStepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hourStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourStepValue: {
    fontSize: 14,
    fontWeight: '800',
    minWidth: 48,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  dateBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    flexGrow: 1,
    flexBasis: 155,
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
    gap: 10,
    flexWrap: 'wrap',
  },
  panelTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  panelMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  segmentedWrap: {
    flexDirection: 'row',
    borderRadius: 9,
    padding: 3,
    gap: 2,
  },
  segmentedBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  segmentedText: {
    fontSize: 12,
    fontWeight: '700',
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
  auditStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  auditStatBox: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: 11,
    borderWidth: 1,
    padding: 11,
    gap: 2,
  },
  auditStatLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  auditStatVal: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  auditStatSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  auditVoidList: {
    gap: 6,
  },
  auditListTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  auditVoidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  auditVoidInfo: {
    flex: 1,
    gap: 2,
  },
  auditVoidName: {
    fontSize: 13,
    fontWeight: '700',
  },
  auditVoidReason: {
    fontSize: 11,
    fontWeight: '600',
  },
  auditVoidAmount: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  auditCleanNote: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 6,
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
