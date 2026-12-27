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
  /** Enables translucent color-tinted overlay + high-contrast label pill over a floor photo. */
  overPhoto?: boolean;
  /** Controls the fill opacity of the table surface (0.1..1). */
  overlayOpacity?: number;
  /** Overrides table.rotationDeg during live interactive spin gestures. */
  rotationOverrideDeg?: number;
  /** When true, the parent container handles box rotation so SVG fills 100% and only the label counter-rotates. */
  parentRotated?: boolean;
  /** Unzoomed logical height used to keep detail visibility stable across zoom changes. */
  baseHeight?: number;
  /** Overrides theme darkness based on the actual room background color luminance. */
  isDarkSurface?: boolean;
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
  isSelected = false,
  isDragging = false,
  dimmed = false,
  overPhoto = false,
  overlayOpacity,
  rotationOverrideDeg,
  parentRotated = false,
  baseHeight,
  isDarkSurface,
}: TableShapeSvgProps) {
  const { colors, isDark } = useAppTheme();
  const effectiveDark = isDarkSurface ?? isDark;
  const shape = normalizeTableShape(table.shape);
  const accentColor = table.color ?? colors.primary;

  const isOccupied = status?.isOccupied ?? false;
  const hasReady = status?.hasReady ?? false;
  const hasHeld = status?.hasHeld ?? false;

  const minDim = Math.min(width, height);
  // Minimal 1.5px inset lets adjacent tables sit flush ("pegaditas") side-by-side
  const insetPad = showChairs
    ? Math.max(4, Math.min(16, minDim * 0.16))
    : 1;
  const rawTableW = Math.max(18, width - insetPad * 2);
  const rawTableH = Math.max(18, height - insetPad * 2);

  const rawRot = rotationOverrideDeg ?? table.rotationDeg ?? 0;
  const rotationDeg = ((rawRot % 360) + 360) % 360;
  let tableWidth = rawTableW;
  let tableHeight = rawTableH;
  if ((shape === 'SQUARE' || shape === 'ROUND') && Math.abs(rawTableW - rawTableH) <= 6) {
    const squareSide = Math.min(rawTableW, rawTableH);
    tableWidth = Math.round(squareSide);
    tableHeight = Math.round(squareSide);
  }
  if (!parentRotated && rotationDeg % 90 !== 0 && shape !== 'ROUND') {
    const rad = (rotationDeg * Math.PI) / 180;
    const cosA = Math.abs(Math.cos(rad));
    const sinA = Math.abs(Math.sin(rad));
    const rotBoundW = tableWidth * cosA + tableHeight * sinA;
    const rotBoundH = tableWidth * sinA + tableHeight * cosA;
    const fitScale = Math.min(
      1,
      rawTableW / Math.max(1, rotBoundW),
      rawTableH / Math.max(1, rotBoundH)
    );
    tableWidth = Math.max(16, Math.round(tableWidth * fitScale));
    tableHeight = Math.max(16, Math.round(tableHeight * fitScale));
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
          : overPhoto
            ? accentColor
            : withAlpha(accentColor, effectiveDark ? 0.72 : 0.6);

  const strokeWidth = isSelected
    ? 3
    : isOccupied || hasReady
      ? overPhoto
        ? 2.8
        : 2.4
      : overPhoto
        ? 2.4
        : tableHeight < 48
          ? 1.5
          : 1.8;

  const baseOverlayAlpha =
    typeof overlayOpacity === 'number'
      ? Math.max(0.1, Math.min(1, overlayOpacity))
      : overPhoto
        ? 0.4
        : effectiveDark
          ? 0.22
          : 0.12;
  const occupiedAlpha = Math.min(1, baseOverlayAlpha + 0.2);

  const tableFill = overPhoto
    ? hasReady
      ? `rgba(16, 185, 129, ${Math.min(0.95, baseOverlayAlpha + 0.28)})`
      : hasHeld && isOccupied
        ? `rgba(245, 158, 11, ${Math.min(0.92, baseOverlayAlpha + 0.24)})`
        : isOccupied
          ? withAlpha(accentColor, occupiedAlpha)
          : withAlpha(accentColor, baseOverlayAlpha)
    : hasReady
      ? effectiveDark
        ? '#064E3B'
        : '#ECFDF5'
      : hasHeld && isOccupied
        ? effectiveDark
          ? '#451A03'
          : '#FFFBEB'
        : isOccupied
          ? withAlpha(accentColor, occupiedAlpha)
          : withAlpha(accentColor, baseOverlayAlpha);

  const chairFill = hasReady
    ? colors.success
    : isOccupied
      ? accentColor
      : withAlpha(accentColor, overPhoto ? 0.85 : effectiveDark ? 0.65 : 0.45);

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

  const cornerRadius = Math.max(5, Math.min(shape === 'SQUARE' ? 9 : 12, Math.min(tableWidth, tableHeight) * 0.2));

  const tableMinDim = Math.min(tableWidth, tableHeight);
  const nameLen = Math.max(1, table.name.trim().length);
  const lengthScale =
    nameLen > 12 ? 0.72 : nameLen > 8 ? 0.82 : nameLen > 5 ? 0.92 : 1;
  const nameFontSize = Math.max(
    9,
    Math.min(
      15,
      Math.round(Math.min(tableMinDim * 0.27, tableWidth * 0.22) * lengthScale)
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
  const logicalHeight = baseHeight ?? tableHeight;
  const showTopAccent = !overPhoto && !isOccupied && !hasReady && logicalHeight >= 34;
  const accentBarW = Math.max(10, Math.min(28, tableWidth * 0.42));
  const accentBarH = isVeryCompactHeight ? 2.5 : 3.5;

  return (
    <View
      style={[
        styles.container,
        { width, height },
        (!effectiveDark || overPhoto) && styles.lightShadow,
        overPhoto && styles.photoOverlayShadow,
        dimmed && styles.dimmed,
        isDragging && styles.draggingShadow,
      ]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <G
          transform={
            !parentRotated && rotationDeg
              ? `rotate(${rotationDeg} ${cx} ${cy})`
              : undefined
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

          {showTopAccent ? (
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
            paddingTop: showTopAccent ? 2 : 0,
            gap: isVeryCompactHeight ? 0.5 : isCompactHeight ? 1 : 2,
          },
          parentRotated && rotationDeg
            ? { transform: [{ rotate: `${-rotationDeg}deg` }] }
            : undefined,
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

        <View
          style={
            overPhoto
              ? [
                  styles.photoLabelBadge,
                  {
                    paddingHorizontal: isVeryCompactHeight ? 4 : 6,
                    paddingVertical: isVeryCompactHeight ? 1 : 2,
                  },
                ]
              : undefined
          }>
          <Text
            style={[
              styles.tableName,
              {
                color: overPhoto
                  ? '#FFFFFF'
                  : effectiveDark
                    ? '#F8FAFC'
                    : '#0F172A',
                fontSize: nameFontSize,
                lineHeight: nameLineHeight,
              },
            ]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.55}>
            {table.name}
          </Text>
        </View>

        {isOccupied && typeof status?.totalCents === 'number' ? (
          <View style={overPhoto ? styles.photoTotalBadge : undefined}>
            <Text
              style={[
                styles.totalText,
                {
                  color: overPhoto
                    ? '#FFFFFF'
                    : hasReady
                      ? colors.success
                      : accentColor,
                  fontSize: isVeryCompactHeight ? 8 : isCompactHeight ? 9.5 : 12,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}>
              {formatCurrencyCents(status.totalCents)}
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
  photoOverlayShadow:
    Platform.OS === 'web'
      ? {
          shadowColor: '#000000',
          shadowOpacity: 0.24,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
        }
      : {
          shadowColor: '#000000',
          shadowOpacity: 0.26,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
          elevation: 5,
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
  photoLabelBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.84)',
    borderRadius: 6,
    maxWidth: '100%',
  },
  photoTotalBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 0.5,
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
});
