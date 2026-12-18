import { StyleSheet, Text, View } from 'react-native';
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
  table: Pick<SeedDiningTable, 'name' | 'capacity' | 'color' | 'shape' | 'zone'>;
  width: number;
  height: number;
  status?: FloorTableVisualStatus;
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

  const insetPad = Math.max(12, Math.min(20, Math.min(width, height) * 0.17));
  const rawTableW = Math.max(36, width - insetPad * 2);
  const rawTableH = Math.max(36, height - insetPad * 2);
  const side = Math.min(rawTableW, rawTableH);

  // Keep SQUARE/ROUND geometrically proportional even if the parent cell stretches slightly
  const tableWidth =
    shape === 'SQUARE' || shape === 'ROUND' ? side : rawTableW;
  const tableHeight =
    shape === 'SQUARE' || shape === 'ROUND' ? side : rawTableH;

  const cx = width / 2;
  const cy = height / 2;
  const left = cx - tableWidth / 2;
  const top = cy - tableHeight / 2;

  const chairs = computeChairPositions({
    shape,
    capacity: table.capacity,
    viewWidth: width,
    viewHeight: height,
    tableWidth,
    tableHeight,
  });

  const strokeColor = isSelected
    ? colors.primary
    : hasReady
      ? colors.success
      : hasHeld && isOccupied
        ? colors.warning
        : isOccupied
          ? accentColor
          : colors.borderStrong;

  const tableFill = hasReady
    ? colors.successSoft
    : isOccupied
      ? isDark
        ? '#1E293B'
        : '#FFFFFF'
      : colors.surface;

  const chairFill = hasReady
    ? colors.success
    : isOccupied
      ? accentColor
      : isDark
        ? '#475569'
        : '#CBD5E1';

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

  return (
    <View
      style={[
        styles.container,
        { width, height },
        dimmed && styles.dimmed,
        isDragging && styles.draggingShadow,
      ]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {/* Chairs rendered behind tabletop */}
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

        {/* Tabletop */}
        {shape === 'ROUND' ? (
          <Circle
            cx={cx}
            cy={cy}
            r={Math.min(tableWidth, tableHeight) / 2}
            fill={tableFill}
            stroke={strokeColor}
            strokeWidth={isOccupied || isSelected || hasReady ? 2.6 : 1.8}
          />
        ) : shape === 'OVAL' ? (
          <Ellipse
            cx={cx}
            cy={cy}
            rx={tableWidth / 2}
            ry={tableHeight / 2}
            fill={tableFill}
            stroke={strokeColor}
            strokeWidth={isOccupied || isSelected || hasReady ? 2.6 : 1.8}
          />
        ) : (
          <Rect
            x={left}
            y={top}
            width={tableWidth}
            height={tableHeight}
            rx={shape === 'SQUARE' ? 12 : 14}
            ry={shape === 'SQUARE' ? 12 : 14}
            fill={tableFill}
            stroke={strokeColor}
            strokeWidth={isOccupied || isSelected || hasReady ? 2.6 : 1.8}
          />
        )}

        {/* Inner accent stripe when occupied or free color cue */}
        {!isOccupied && !hasReady ? (
          <Circle
            cx={cx}
            cy={top + 9}
            r={3.2}
            fill={accentColor}
          />
        ) : null}
      </Svg>

      {/* Crisp native text overlay centered inside tabletop */}
      <View
        pointerEvents="none"
        style={[
          styles.labelOverlay,
          {
            width: Math.max(32, tableWidth - 10),
            maxHeight: Math.max(28, tableHeight - 8),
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
          style={[styles.tableName, { color: colors.ink }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}>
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
            minimumFontScale={0.72}>
            {formatCurrencyCents(status.totalCents)}
          </Text>
        ) : showZoneAndCapacity ? (
          <Text
            style={[styles.capacityText, { color: colors.inkMuted }]}
            numberOfLines={1}>
            {table.capacity} pers.
          </Text>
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
  dimmed: {
    opacity: 0.28,
  },
  draggingShadow: {
    opacity: 0.94,
    elevation: 8,
  },
  labelOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 999,
    marginBottom: 1,
  },
  statusPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  tableName: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  totalText: {
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
  },
  capacityText: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
});
