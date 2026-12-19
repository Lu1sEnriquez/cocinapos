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
    'name' | 'capacity' | 'color' | 'shape' | 'zone' | 'spanW' | 'spanH' | 'rotationDeg'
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

function withAlpha(hex: string, alpha: number): string {
  const clean = hex.trim();
  const match = /^#([0-9a-fA-F]{6})$/.exec(clean);
  if (!match) return hex;
  const num = parseInt(match[1], 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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

  const minDim = Math.min(width, height);
  // Minimal 1.5px inset lets adjacent tables sit flush ("pegaditas") side-by-side
  const insetPad = showChairs
    ? Math.max(4, Math.min(16, minDim * 0.16))
    : 1.5;
  const rawTableW = Math.max(18, width - insetPad * 2);
  const rawTableH = Math.max(18, height - insetPad * 2);

  const rotationDeg = table.rotationDeg ?? 0;
  let tableWidth = rawTableW;
  let tableHeight = rawTableH;
  if ((shape === 'SQUARE' || shape === 'ROUND') && Math.abs(rawTableW - rawTableH) <= 6) {
    const squareSide = Math.min(rawTableW, rawTableH);
    const scaleFactor = rotationDeg === 45 && shape === 'SQUARE' ? 0.74 : 1;
    tableWidth = Math.round(squareSide * scaleFactor);
    tableHeight = Math.round(squareSide * scaleFactor);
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
          : withAlpha(accentColor, isDark ? 0.68 : 0.55);

  const strokeWidth = isSelected
    ? 2.8
    : isOccupied || hasReady
      ? 2.4
      : tableHeight < 48
        ? 1.5
        : 1.8;

  const tableFill = hasReady
    ? isDark
      ? '#064E3B'
      : '#ECFDF5'
    : hasHeld && isOccupied
      ? isDark
        ? '#451A03'
        : '#FFFBEB'
      : isOccupied
        ? isDark
          ? withAlpha(accentColor, 0.28)
          : withAlpha(accentColor, 0.1)
        : isDark
          ? withAlpha(accentColor, 0.16)
          : withAlpha(accentColor, 0.055);

  const chairFill = hasReady
    ? colors.success
    : isOccupied
      ? accentColor
      : withAlpha(accentColor, isDark ? 0.65 : 0.45);

  const isCompactHeight = tableHeight < 54;
  const isVeryCompactHeight = tableHeight < 44;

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

  const seatPillBg = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.06)';
  const seatPillFg = isDark ? '#E2E8F0' : '#475569';
  const cornerRadius = Math.max(5, Math.min(shape === 'SQUARE' ? 9 : 12, Math.min(tableWidth, tableHeight) * 0.2));

  const tableMinDim = Math.min(tableWidth, tableHeight);
  const nameLen = Math.max(1, table.name.trim().length);
  const lengthScale =
    nameLen > 12 ? 0.72 : nameLen > 8 ? 0.82 : nameLen > 5 ? 0.92 : 1;
  const nameFontSize = Math.max(
    8,
    Math.min(
      15,
      Math.round(Math.min(tableMinDim * 0.25, tableWidth * 0.19) * lengthScale)
    )
  );
  const nameLineHeight = Math.max(9, Math.round(nameFontSize * 1.12));

  const overlayPadH = Math.max(2, Math.min(6, Math.round(tableWidth * 0.07)));
  const isCircular = shape === 'ROUND' || shape === 'OVAL';
  const overlayW = Math.max(
    18,
    tableWidth - (isCircular ? overlayPadH * 2 + 4 : overlayPadH * 2)
  );
  const overlayMaxH = Math.max(18, tableHeight - (isVeryCompactHeight ? 4 : 8));
  const showCapacityPill = showZoneAndCapacity && tableHeight >= 54;
  const accentBarW = Math.max(10, Math.min(28, tableWidth * 0.42));
  const accentBarH = isVeryCompactHeight ? 2.5 : 3.5;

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
        <G
          transform={
            rotationDeg ? `rotate(${rotationDeg} ${cx} ${cy})` : undefined
          }>
          {chairs.map((chair, idx) => (
            <G
              key={idx}
              transform={
                chair.angleDeg
                  ? `rotate(${chair.angleDeg} ${chair.x} ${chair.y})`
                  : undefined
              }>
              <Rect
                x={chair.x - chair.width / 2}
                y={chair.y - chair.height / 2}
                width={chair.width}
                height={chair.height}
                rx={chair.height * 0.45}
                ry={chair.height * 0.45}
                fill={chairFill}
                opacity={isOccupied || hasReady ? 0.94 : 0.72}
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
              strokeWidth={strokeWidth}
            />
          ) : shape === 'OVAL' ? (
            <Ellipse
              cx={cx}
              cy={cy}
              rx={tableWidth / 2}
              ry={tableHeight / 2}
              fill={tableFill}
              stroke={strokeColor}
              strokeWidth={strokeWidth}
            />
          ) : (
            <Rect
              x={left}
              y={top}
              width={tableWidth}
              height={tableHeight}
              rx={cornerRadius}
              ry={cornerRadius}
              fill={tableFill}
              stroke={strokeColor}
              strokeWidth={strokeWidth}
            />
          )}

          {!isOccupied && !hasReady && tableHeight >= 34 ? (
            isCircular ? (
              <Circle
                cx={cx}
                cy={top + (isVeryCompactHeight ? 5.5 : 8)}
                r={isVeryCompactHeight ? 2.4 : 3.2}
                fill={accentColor}
              />
            ) : (
              <Rect
                x={cx - accentBarW / 2}
                y={top + (isVeryCompactHeight ? 3.5 : 5.5)}
                width={accentBarW}
                height={accentBarH}
                rx={accentBarH / 2}
                ry={accentBarH / 2}
                fill={accentColor}
              />
            )
          ) : null}
        </G>
      </Svg>

      <View
        pointerEvents="none"
        style={[
          styles.labelOverlay,
          {
            width: overlayW,
            maxHeight: overlayMaxH,
            paddingHorizontal: isVeryCompactHeight ? 1 : 2,
            paddingTop: !isOccupied && !hasReady && tableHeight >= 34 ? 2 : 0,
            gap: isVeryCompactHeight ? 0.5 : isCompactHeight ? 1 : 2,
          },
        ]}>
        {badgeText ? (
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: badgeBg,
                paddingHorizontal: isVeryCompactHeight ? 3.5 : isCompactHeight ? 4.5 : 6,
                paddingVertical: isVeryCompactHeight ? 0.5 : isCompactHeight ? 1 : 1.5,
                marginBottom: isCompactHeight ? 0 : 1,
              },
            ]}>
            <Text
              style={[
                styles.statusPillText,
                { fontSize: isVeryCompactHeight ? 7 : isCompactHeight ? 8 : 9 },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}>
              {badgeText}
            </Text>
          </View>
        ) : null}

        <Text
          style={[
            styles.tableName,
            {
              color: isDark ? '#F8FAFC' : '#0F172A',
              fontSize: nameFontSize,
              lineHeight: nameLineHeight,
            },
          ]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.55}>
          {table.name}
        </Text>

        {isOccupied && typeof status?.totalCents === 'number' ? (
          <Text
            style={[
              styles.totalText,
              {
                color: hasReady ? colors.success : accentColor,
                fontSize: isVeryCompactHeight ? 8 : isCompactHeight ? 9.5 : 12,
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}>
            {formatCurrencyCents(status.totalCents)}
          </Text>
        ) : showCapacityPill ? (
          <View
            style={[
              styles.seatChip,
              {
                backgroundColor: seatPillBg,
                paddingHorizontal: tableHeight < 68 ? 4.5 : 6,
                paddingVertical: tableHeight < 68 ? 0.5 : 1,
              },
            ]}>
            <Text
              style={[
                styles.seatChipText,
                {
                  color: seatPillFg,
                  fontSize: tableHeight < 68 ? 8.5 : 10,
                },
              ]}
              numberOfLines={1}>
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
          shadowRadius: 5,
          shadowOffset: { width: 0, height: 2 },
        }
      : {
          shadowColor: '#0F172A',
          shadowOpacity: 0.09,
          shadowRadius: 4,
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
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 999,
    marginBottom: 1,
  },
  statusPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.25,
  },
  tableName: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  tableNameLarge: {
    fontSize: 15,
  },
  totalText: {
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  seatChip: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  seatChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
