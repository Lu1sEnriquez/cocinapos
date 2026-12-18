import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Rect } from 'react-native-svg';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  computeChairPositions,
  normalizeTableShape,
} from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

export interface FloorTableVisualStatus {
  isOccupied: boolean;
  hasReady: boolean;
  hasHeld: boolean;
  folio?: string;
  totalCents?: number;
  roundCount?: number;
  elapsedLabel?: string;
}

interface TableShapeSvgProps {
  table: Pick<
    SeedDiningTable,
    'name' | 'capacity' | 'color' | 'shape' | 'zone' | 'spanW' | 'spanH'
  >;
  width: number;
  height: number;
  status?: FloorTableVisualStatus;
  showChairs?: boolean;
  showZoneAndCapacity?: boolean;
  isSelected?: boolean;
  isDragging?: boolean;
  dimmed?: boolean;
}

export function TableShapeSvg({
  table,
  width,
  height,
  status,
  showChairs = false,
  showZoneAndCapacity = true,
  isSelected = false,
  isDragging = false,
  dimmed = false,
}: TableShapeSvgProps) {
  const { colors, isDark } = useAppTheme();
  const shape = normalizeTableShape(table.shape);
  const accentColor = table.color ?? colors.primary;

  const isOccupied = status?.isOccupied ?? false;
  const hasReady = status?.hasReady ?? false;
  const hasHeld = status?.hasHeld ?? false;

  // Give the tabletop maximum breathing space when external chairs are hidden
  const insetPad = showChairs
    ? Math.max(11, Math.min(18, Math.min(width, height) * 0.15))
    : 4;
  const rawTableW = Math.max(44, width - insetPad * 2);
  const rawTableH = Math.max(44, height - insetPad * 2);
  const squareSide = Math.min(rawTableW, rawTableH);

  let tableWidth = rawTableW;
  let tableHeight = rawTableH;
  if (shape === 'SQUARE' || shape === 'ROUND') {
    tableWidth = squareSide;
    tableHeight = squareSide;
  } else if (Math.abs(rawTableW - rawTableH) < 10) {
    // Distinguish RECTANGLE / OVAL even when placed in a 1x1 cell
    tableHeight = Math.max(44, Math.round(rawTableH * 0.72));
  }

  const cx = width / 2;
  const cy = height / 2;
  const left = cx - tableWidth / 2;
  const top = cy - tableHeight / 2;

  const chairs = showChairs
    ? computeChairPositions({
        shape,
        capacity: table.capacity,
        viewWidth: width,
        viewHeight: height,
        tableWidth,
        tableHeight,
      })
    : [];

  const strokeColor = isSelected
    ? colors.primary
    : hasReady
      ? colors.success
      : hasHeld && isOccupied
        ? colors.warning
        : isOccupied
          ? accentColor
          : isDark
            ? '#475569'
            : '#CBD5E1';

  const tableFill = hasReady
    ? isDark
      ? '#064E3B'
      : '#ECFDF5'
    : hasHeld && isOccupied
      ? isDark
        ? '#451A03'
        : '#FFFBEB'
      : isDark
        ? '#1E293B'
        : '#FFFFFF';

  const chairFill = hasReady
    ? colors.success
    : isOccupied
      ? accentColor
      : isDark
        ? '#64748B'
        : '#94A3B8';

  const badgeText = hasReady
    ? 'LISTO'
    : isOccupied
      ? status?.elapsedLabel || (status?.roundCount ? `R${status.roundCount}` : 'OCUPADA')
      : null;

  const badgeBg = hasReady
    ? colors.success
    : hasHeld
      ? colors.warning
      : accentColor;

  const seatPillBg = isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9';
  const seatPillFg = isDark ? '#CBD5E1' : '#475569';

  return (
    <View
      style={[
        styles.container,
        { width, height },
        !isDark && styles.lightShadow,
        dimmed && styles.dimmed,
        isDragging && styles.draggingShadow,
      ]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {chairs.map((chair, idx) => (
          <G
            key={idx}
            rotation={chair.angleDeg}
            origin={`${chair.x}, ${chair.y}`}>
            <Rect
              x={chair.x - chair.width / 2}
              y={chair.y - chair.height / 2}
              width={chair.width}
              height={chair.height}
              rx={chair.height * 0.45}
              ry={chair.height * 0.45}
              fill={chairFill}
              opacity={isOccupied || hasReady ? 0.92 : 0.72}
            />
          </G>
        ))}

        {shape === 'ROUND' ? (
          <Circle
            cx={cx}
            cy={cy}
            r={Math.min(tableWidth, tableHeight) / 2}
            fill={tableFill}
            stroke={strokeColor}
            strokeWidth={isSelected ? 3 : isOccupied || hasReady ? 2.5 : 1.6}
          />
        ) : shape === 'OVAL' ? (
          <Ellipse
            cx={cx}
            cy={cy}
            rx={tableWidth / 2}
            ry={tableHeight / 2}
            fill={tableFill}
            stroke={strokeColor}
            strokeWidth={isSelected ? 3 : isOccupied || hasReady ? 2.5 : 1.6}
          />
        ) : (
          <Rect
            x={left}
            y={top}
            width={tableWidth}
            height={tableHeight}
            rx={16}
            ry={16}
            fill={tableFill}
            stroke={strokeColor}
            strokeWidth={isSelected ? 3 : isOccupied || hasReady ? 2.5 : 1.6}
          />
        )}

        {/* Small color cue dot when free */}
        {!isOccupied && !hasReady ? (
          <Circle cx={cx} cy={top + 10} r={3.5} fill={accentColor} />
        ) : null}
      </Svg>

      <View
        pointerEvents="none"
        style={[
          styles.labelOverlay,
          {
            width: Math.max(40, tableWidth - 14),
            maxHeight: Math.max(36, tableHeight - 12),
          },
        ]}>
        {badgeText ? (
          <View style={[styles.statusPill, { backgroundColor: badgeBg }]}>
            <Text style={styles.statusPillText} numberOfLines={1}>
              {badgeText}
            </Text>
          </View>
        ) : null}

        <Text
          style={[
            styles.tableName,
            { color: isDark ? '#F8FAFC' : '#0F172A' },
            tableWidth >= 140 && styles.tableNameLarge,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}>
          {table.name}
        </Text>

        {isOccupied && typeof status?.totalCents === 'number' ? (
          <Text
            style={[
              styles.totalText,
              { color: hasReady ? colors.success : accentColor },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}>
            {formatCurrencyCents(status.totalCents)}
          </Text>
        ) : showZoneAndCapacity ? (
          <View style={[styles.seatChip, { backgroundColor: seatPillBg }]}>
            <Text style={[styles.seatChipText, { color: seatPillFg }]} numberOfLines={1}>
              {table.capacity}p
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightShadow:
    Platform.OS === 'web'
      ? {
          shadowColor: '#0F172A',
          shadowOpacity: 0.08,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
        }
      : {
          shadowColor: '#0F172A',
          shadowOpacity: 0.1,
          shadowRadius: 5,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        },
  dimmed: {
    opacity: 0.24,
  },
  draggingShadow: {
    opacity: 0.96,
    elevation: 10,
  },
  labelOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingTop: 2,
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    marginBottom: 1,
  },
  statusPillText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  tableName: {
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  tableNameLarge: {
    fontSize: 15,
  },
  totalText: {
    fontSize: 12.5,
    fontWeight: '900',
    textAlign: 'center',
  },
  seatChip: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 999,
    marginTop: 1,
  },
  seatChipText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
});
