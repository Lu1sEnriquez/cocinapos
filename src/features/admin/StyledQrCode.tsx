import { Image } from 'expo-image';
import QRCode from 'qrcode';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Rect } from 'react-native-svg';
import type {
  QrDotStyle,
  QrErrorCorrectionLevel,
  QrEyeStyle,
} from '@/domain/online-menu/onlineMenu';

export interface StyledQrCodeProps {
  value: string;
  size?: number;
  dotStyle?: QrDotStyle;
  eyeStyle?: QrEyeStyle;
  errorCorrectionLevel?: QrErrorCorrectionLevel;
  fgColor?: string;
  bgColor?: string;
  logoUrl?: string | null;
  quietZone?: number;
}

interface QrMatrixData {
  count: number;
  dataCells: { x: number; y: number }[];
  eyes: { x: number; y: number }[];
}

function isInsideFinderEye(x: number, y: number, count: number): boolean {
  const inTopLeft = x < 7 && y < 7;
  const inTopRight = x >= count - 7 && y < 7;
  const inBottomLeft = x < 7 && y >= count - 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isInsideLogoCutout(
  x: number,
  y: number,
  count: number,
  hasLogo: boolean
): boolean {
  if (!hasLogo) return false;
  const center = (count - 1) / 2;
  const radius = Math.max(2.6, count * 0.13);
  return Math.abs(x - center) <= radius && Math.abs(y - center) <= radius;
}

export function buildQrMatrixData(
  value: string,
  hasLogo: boolean,
  errorCorrectionLevel?: QrErrorCorrectionLevel
): QrMatrixData | null {
  const clean = value.trim();
  if (!clean) return null;
  const resolvedEcl: QrErrorCorrectionLevel =
    errorCorrectionLevel ?? (hasLogo ? 'Q' : 'M');
  try {
    const created = QRCode.create(clean, {
      errorCorrectionLevel: resolvedEcl,
    });
    const count = created.modules.size;
    const dataCells: { x: number; y: number }[] = [];
    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        if (isInsideFinderEye(x, y, count)) continue;
        if (isInsideLogoCutout(x, y, count, hasLogo)) continue;
        if (created.modules.get(x, y)) {
          dataCells.push({ x, y });
        }
      }
    }
    return {
      count,
      dataCells,
      eyes: [
        { x: 0, y: 0 },
        { x: count - 7, y: 0 },
        { x: 0, y: count - 7 },
      ],
    };
  } catch {
    return null;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates standalone crisp vector SVG markup for printing or downloading
 * styled table QR plaques on Web without browser-only DOM QR libraries.
 */
export function buildStyledQrSvgMarkup(params: {
  value: string;
  size?: number;
  dotStyle?: QrDotStyle;
  eyeStyle?: QrEyeStyle;
  errorCorrectionLevel?: QrErrorCorrectionLevel;
  fgColor?: string;
  bgColor?: string;
  logoUrl?: string | null;
  quietZone?: number;
}): string | null {
  const {
    value,
    size = 320,
    dotStyle = 'ROUNDED',
    eyeStyle = 'ROUNDED',
    errorCorrectionLevel,
    fgColor = '#0F4C5C',
    bgColor = '#FFFFFF',
    logoUrl = null,
    quietZone = 2,
  } = params;
  const hasLogo = Boolean(logoUrl && logoUrl.trim());
  const matrix = buildQrMatrixData(value, hasLogo, errorCorrectionLevel);
  if (!matrix) return null;

  const total = matrix.count + quietZone * 2;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}">`
  );
  parts.push(
    `<rect x="0" y="0" width="${total}" height="${total}" fill="${escapeXml(bgColor)}" />`
  );

  for (const cell of matrix.dataCells) {
    const cx = cell.x + quietZone;
    const cy = cell.y + quietZone;
    if (dotStyle === 'DOTS') {
      parts.push(
        `<circle cx="${cx + 0.5}" cy="${cy + 0.5}" r="0.44" fill="${escapeXml(fgColor)}" />`
      );
    } else if (dotStyle === 'ROUNDED') {
      parts.push(
        `<rect x="${cx + 0.06}" y="${cy + 0.06}" width="0.88" height="0.88" rx="0.28" ry="0.28" fill="${escapeXml(fgColor)}" />`
      );
    } else {
      parts.push(
        `<rect x="${cx}" y="${cy}" width="1" height="1" fill="${escapeXml(fgColor)}" />`
      );
    }
  }

  for (const eye of matrix.eyes) {
    const ex = eye.x + quietZone;
    const ey = eye.y + quietZone;
    const outerRx = eyeStyle === 'CIRCLE' ? 3.5 : eyeStyle === 'ROUNDED' ? 1.8 : 0;
    const midRx = eyeStyle === 'CIRCLE' ? 2.5 : eyeStyle === 'ROUNDED' ? 1.15 : 0;
    const innerRx = eyeStyle === 'CIRCLE' ? 1.5 : eyeStyle === 'ROUNDED' ? 0.85 : 0;

    parts.push(
      `<rect x="${ex}" y="${ey}" width="7" height="7" rx="${outerRx}" ry="${outerRx}" fill="${escapeXml(fgColor)}" />`
    );
    parts.push(
      `<rect x="${ex + 1}" y="${ey + 1}" width="5" height="5" rx="${midRx}" ry="${midRx}" fill="${escapeXml(bgColor)}" />`
    );
    parts.push(
      `<rect x="${ex + 2}" y="${ey + 2}" width="3" height="3" rx="${innerRx}" ry="${innerRx}" fill="${escapeXml(fgColor)}" />`
    );
  }

  if (hasLogo && logoUrl) {
    const boxSize = Math.max(5.2, matrix.count * 0.24);
    const boxPos = (total - boxSize) / 2;
    parts.push(
      `<rect x="${boxPos - 0.55}" y="${boxPos - 0.55}" width="${boxSize + 1.1}" height="${boxSize + 1.1}" rx="1.4" ry="1.4" fill="${escapeXml(bgColor)}" />`
    );
    parts.push(
      `<image href="${escapeXml(logoUrl.trim())}" x="${boxPos}" y="${boxPos}" width="${boxSize}" height="${boxSize}" preserveAspectRatio="xMidYMid meet" />`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

export function StyledQrCode({
  value,
  size = 220,
  dotStyle = 'ROUNDED',
  eyeStyle = 'ROUNDED',
  errorCorrectionLevel,
  fgColor = '#0F4C5C',
  bgColor = '#FFFFFF',
  logoUrl = null,
  quietZone = 2,
}: StyledQrCodeProps) {
  const hasLogo = Boolean(logoUrl && logoUrl.trim());
  const matrix = useMemo(
    () => buildQrMatrixData(value, hasLogo, errorCorrectionLevel),
    [value, hasLogo, errorCorrectionLevel]
  );

  if (!matrix) {
    return (
      <View style={[styles.fallback, { width: size, height: size }]}>
        <Text style={styles.fallbackText}>No se pudo generar el QR</Text>
      </View>
    );
  }

  const total = matrix.count + quietZone * 2;
  const logoPx = Math.round(size * 0.21);
  const logoPad = Math.max(4, Math.round(size * 0.025));

  const outerRx = eyeStyle === 'CIRCLE' ? 3.5 : eyeStyle === 'ROUNDED' ? 1.8 : 0;
  const midRx = eyeStyle === 'CIRCLE' ? 2.5 : eyeStyle === 'ROUNDED' ? 1.15 : 0;
  const innerRx = eyeStyle === 'CIRCLE' ? 1.5 : eyeStyle === 'ROUNDED' ? 0.85 : 0;

  return (
    <View style={[styles.wrap, { width: size, height: size, backgroundColor: bgColor }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Rect x={0} y={0} width={total} height={total} fill={bgColor} />

        {matrix.dataCells.map((cell) => {
          const cx = cell.x + quietZone;
          const cy = cell.y + quietZone;
          if (dotStyle === 'DOTS') {
            return (
              <Circle
                key={`${cell.x}-${cell.y}`}
                cx={cx + 0.5}
                cy={cy + 0.5}
                r={0.44}
                fill={fgColor}
              />
            );
          }
          if (dotStyle === 'ROUNDED') {
            return (
              <Rect
                key={`${cell.x}-${cell.y}`}
                x={cx + 0.06}
                y={cy + 0.06}
                width={0.88}
                height={0.88}
                rx={0.28}
                ry={0.28}
                fill={fgColor}
              />
            );
          }
          return (
            <Rect
              key={`${cell.x}-${cell.y}`}
              x={cx}
              y={cy}
              width={1}
              height={1}
              fill={fgColor}
            />
          );
        })}

        {matrix.eyes.map((eye, idx) => {
          const ex = eye.x + quietZone;
          const ey = eye.y + quietZone;
          return (
            <G key={`eye-${idx}`}>
              <Rect
                x={ex}
                y={ey}
                width={7}
                height={7}
                rx={outerRx}
                ry={outerRx}
                fill={fgColor}
              />
              <Rect
                x={ex + 1}
                y={ey + 1}
                width={5}
                height={5}
                rx={midRx}
                ry={midRx}
                fill={bgColor}
              />
              <Rect
                x={ex + 2}
                y={ey + 2}
                width={3}
                height={3}
                rx={innerRx}
                ry={innerRx}
                fill={fgColor}
              />
            </G>
          );
        })}
      </Svg>

      {hasLogo && logoUrl ? (
        <View
          pointerEvents="none"
          style={[
            styles.logoBadge,
            {
              width: logoPx + logoPad * 2,
              height: logoPx + logoPad * 2,
              borderRadius: Math.round((logoPx + logoPad * 2) * 0.24),
              backgroundColor: bgColor,
            },
          ]}>
          <Image
            source={{ uri: logoUrl }}
            style={{
              width: logoPx,
              height: logoPx,
              borderRadius: Math.round(logoPx * 0.2),
            }}
            contentFit="contain"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  logoBadge: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
  },
  fallbackText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
});
