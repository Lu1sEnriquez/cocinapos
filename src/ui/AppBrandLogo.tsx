import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

export const APP_BRAND_NAME = 'ComandaPOS';
export const APP_BRAND_SUBTITLE = 'PUNTO DE VENTA';

interface AppBrandMarkProps {
  size?: number;
  color?: string;
  accentColor?: string;
}

/**
 * Clean geometric ComandaPOS emblem: order-ticket silhouette with a stylized
 * check/flame mark representing unified POS + Kitchen (KDS) flow.
 */
export function AppBrandMark({
  size = 44,
  color = '#22C55E',
  accentColor = '#22C55E',
}: AppBrandMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      {/* Outer rounded ticket frame */}
      <Rect
        x={5}
        y={5}
        width={38}
        height={38}
        rx={11}
        stroke={color}
        strokeWidth={3.4}
      />
      {/* Top kitchen-rail notch bar */}
      <Path
        d="M14 15.5H34"
        stroke={color}
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      {/* Mid order line */}
      <Path
        d="M14 23.5H25"
        stroke={color}
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      {/* Crisp check / ready mark */}
      <Path
        d="M15 32.5L21 37L34.5 23.5"
        stroke={accentColor}
        strokeWidth={3.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface AppBrandLogoProps {
  variant?: 'dark' | 'light';
  accentColor?: string;
  compact?: boolean;
}

export function AppBrandLogo({
  variant = 'dark',
  accentColor,
  compact = false,
}: AppBrandLogoProps) {
  const isDark = variant === 'dark';
  const resolvedBrandColor = accentColor ?? (isDark ? '#4ADE80' : '#0F4C5C');
  const subtitleColor = isDark
    ? 'rgba(255,255,255,0.58)'
    : 'rgba(24,27,31,0.55)';

  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <AppBrandMark
        size={compact ? 34 : 46}
        color={resolvedBrandColor}
        accentColor={resolvedBrandColor}
      />
      <View style={styles.textCol}>
        <Text
          style={[
            styles.wordmark,
            compact && styles.wordmarkCompact,
            { color: resolvedBrandColor },
          ]}>
          COMANDA
          <Text style={{ color: isDark ? '#FFFFFF' : '#181B1F' }}>POS</Text>
        </Text>
        <Text
          style={[
            styles.subtitle,
            compact && styles.subtitleCompact,
            { color: subtitleColor },
          ]}>
          {APP_BRAND_SUBTITLE}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowCompact: {
    gap: 9,
  },
  textCol: {
    justifyContent: 'center',
  },
  wordmark: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 1.2,
    lineHeight: 27,
  },
  wordmarkCompact: {
    fontSize: 18,
    lineHeight: 21,
  },
  subtitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 3.4,
    marginTop: 2,
  },
  subtitleCompact: {
    fontSize: 9,
    letterSpacing: 2.6,
  },
});
