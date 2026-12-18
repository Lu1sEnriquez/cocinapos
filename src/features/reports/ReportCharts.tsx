import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Rect } from 'react-native-svg';
import { useAppTheme } from '@/ui/useAppTheme';

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  formattedValue: string;
  sharePercent: number;
  color: string;
  sublabel?: string;
}

interface DonutChartProps {
  slices: readonly DonutSlice[];
  centerValue: string;
  centerLabel: string;
  emptyText?: string;
  size?: number;
  strokeWidth?: number;
}

export function DonutChart({
  slices,
  centerValue,
  centerLabel,
  emptyText = 'Sin datos en este periodo.',
  size = 152,
  strokeWidth = 22,
}: DonutChartProps) {
  const { colors } = useAppTheme();
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;

  const positiveSlices = slices.filter((s) => s.value > 0);
  const totalValue = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  const segments = positiveSlices.reduce<
    { slice: DonutSlice; length: number; offset: number }[]
  >((acc, slice) => {
    const prevOffset =
      acc.length > 0 ? acc[acc.length - 1].offset + acc[acc.length - 1].length : 0;
    const rawLength = totalValue > 0 ? (slice.value / totalValue) * circumference : 0;
    // Leave a tiny crisp gap between segments when there are multiple slices
    const gap = positiveSlices.length > 1 ? Math.min(2.5, rawLength * 0.12) : 0;
    const length = Math.max(0, rawLength - gap);
    acc.push({ slice, length, offset: prevOffset });
    return acc;
  }, []);

  if (totalValue <= 0) {
    return (
      <View style={styles.emptyWrap}>
        <View style={[styles.donutBox, { width: size, height: size }]}>
          <Svg width={size} height={size}>
            <Circle
              cx={cx}
              cy={cy}
              r={radius}
              stroke={colors.surfaceMuted}
              strokeWidth={strokeWidth}
              fill="none"
            />
          </Svg>
          <View style={styles.donutCenter}>
            <Text style={[styles.donutCenterValue, { color: colors.inkMuted }]}>
              $0
            </Text>
            <Text style={[styles.donutCenterLabel, { color: colors.inkMuted }]}>
              {centerLabel}
            </Text>
          </View>
        </View>
        <Text style={[styles.emptyLabel, { color: colors.inkMuted }]}>
          {emptyText}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.donutLayout}>
      <View style={[styles.donutBox, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={cx}
            cy={cy}
            r={radius}
            stroke={colors.surfaceMuted}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <G rotation={-90} originX={cx} originY={cy}>
            {segments.map(({ slice, length, offset }) => (
              <Circle
                key={slice.key}
                cx={cx}
                cy={cy}
                r={radius}
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${length} ${circumference}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                fill="none"
              />
            ))}
          </G>
        </Svg>
        <View style={styles.donutCenter}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.donutCenterValue, { color: colors.ink }]}>
            {centerValue}
          </Text>
          <Text numberOfLines={1} style={[styles.donutCenterLabel, { color: colors.inkMuted }]}>
            {centerLabel}
          </Text>
        </View>
      </View>

      <View style={styles.legendList}>
        {slices.map((slice) => (
          <View key={slice.key} style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: slice.color }]} />
            <View style={styles.legendLabelCol}>
              <Text numberOfLines={1} style={[styles.legendLabel, { color: colors.ink }]}>
                {slice.label}
              </Text>
              {slice.sublabel ? (
                <Text numberOfLines={1} style={[styles.legendSublabel, { color: colors.inkMuted }]}>
                  {slice.sublabel}
                </Text>
              ) : null}
            </View>
            <View style={styles.legendValueCol}>
              <Text style={[styles.legendAmount, { color: colors.ink }]}>
                {slice.formattedValue}
              </Text>
              <Text style={[styles.legendShare, { color: colors.inkSecondary }]}>
                {slice.sharePercent}%
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface BarChartDatum {
  key: string;
  label: string;
  value: number;
  formattedShortValue: string;
  sublabel?: string;
}

interface VerticalBarChartProps {
  data: readonly BarChartDatum[];
  barColor?: string;
  peakColor?: string;
  emptyText?: string;
  height?: number;
}

export function VerticalBarChart({
  data,
  barColor,
  peakColor,
  emptyText = 'Sin actividad registrada en este periodo.',
  height = 144,
}: VerticalBarChartProps) {
  const { colors } = useAppTheme();
  const resolvedBarColor = barColor ?? colors.accent;
  const resolvedPeakColor = peakColor ?? colors.primary;

  const maxValue = data.reduce((max, item) => Math.max(max, item.value), 0);

  if (data.length === 0 || maxValue <= 0) {
    return (
      <View style={styles.barEmptyWrap}>
        <Text style={[styles.emptyLabel, { color: colors.inkMuted }]}>
          {emptyText}
        </Text>
      </View>
    );
  }

  const slotWidth = data.length <= 6 ? 62 : 52;
  const barWidth = Math.min(28, slotWidth - 18);
  const svgWidth = Math.max(240, data.length * slotWidth);
  const topPad = 8;
  const bottomPad = 4;
  const usableHeight = Math.max(40, height - topPad - bottomPad);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.barScrollContent}>
      <View style={{ width: svgWidth }}>
        {/* Top values aligned over each column */}
        <View style={styles.barTopValuesRow}>
          {data.map((item) => {
            const isPeak = item.value === maxValue && item.value > 0;
            return (
              <View key={item.key} style={[styles.barColHeader, { width: slotWidth }]}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.barTopValueText,
                    { color: isPeak ? resolvedPeakColor : colors.inkSecondary },
                  ]}>
                  {item.formattedShortValue}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Crisp SVG gridlines + vertical bars */}
        <Svg width={svgWidth} height={height}>
          <Line
            x1={0}
            y1={topPad}
            x2={svgWidth}
            y2={topPad}
            stroke={colors.border}
            strokeDasharray="3 4"
            strokeWidth={1}
          />
          <Line
            x1={0}
            y1={topPad + usableHeight / 2}
            x2={svgWidth}
            y2={topPad + usableHeight / 2}
            stroke={colors.border}
            strokeDasharray="3 4"
            strokeWidth={1}
          />
          <Line
            x1={0}
            y1={topPad + usableHeight}
            x2={svgWidth}
            y2={topPad + usableHeight}
            stroke={colors.borderStrong}
            strokeWidth={1.25}
          />

          {data.map((item, idx) => {
            const ratio = maxValue > 0 ? item.value / maxValue : 0;
            const barH = item.value > 0 ? Math.max(6, Math.round(ratio * usableHeight)) : 0;
            const x = idx * slotWidth + (slotWidth - barWidth) / 2;
            const y = topPad + usableHeight - barH;
            const isPeak = item.value === maxValue && item.value > 0;
            return (
              <Rect
                key={item.key}
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={6}
                ry={6}
                fill={isPeak ? resolvedPeakColor : resolvedBarColor}
                opacity={isPeak ? 1 : 0.78}
              />
            );
          })}
        </Svg>

        {/* Bottom labels */}
        <View style={styles.barBottomLabelsRow}>
          {data.map((item) => {
            const isPeak = item.value === maxValue && item.value > 0;
            return (
              <View key={item.key} style={[styles.barColFooter, { width: slotWidth }]}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.barBottomLabel,
                    { color: isPeak ? resolvedPeakColor : colors.ink },
                  ]}>
                  {item.label}
                </Text>
                {item.sublabel ? (
                  <Text
                    numberOfLines={1}
                    style={[styles.barBottomSub, { color: colors.inkMuted }]}>
                    {item.sublabel}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  emptyLabel: {
    fontSize: 13,
    textAlign: 'center',
  },
  donutLayout: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  donutBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  donutCenterValue: {
    fontSize: 16,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  donutCenterLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
    textAlign: 'center',
  },
  legendList: {
    flex: 1,
    minWidth: 180,
    gap: 10,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  legendDot: {
    width: 11,
    height: 11,
    borderRadius: 999,
  },
  legendLabelCol: {
    flex: 1,
    minWidth: 0,
  },
  legendLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  legendSublabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  legendValueCol: {
    alignItems: 'flex-end',
  },
  legendAmount: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  legendShare: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  barEmptyWrap: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barScrollContent: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  barTopValuesRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  barColHeader: {
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  barTopValueText: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  barBottomLabelsRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  barColFooter: {
    alignItems: 'center',
    paddingHorizontal: 2,
    gap: 1,
  },
  barBottomLabel: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  barBottomSub: {
    fontSize: 10,
    fontWeight: '600',
  },
});
