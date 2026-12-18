import { Image } from 'expo-image';
import { Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import type { SeedProductMeta } from '@/data/seed/taqueriaSeed';
import { TileShapeGraphic } from '@/features/pos/TileShapeGraphic';
import type {
  TileBorderRadiusPreset,
  TileVisualStyle,
} from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { resolveProductImageSource } from '@/utils/productImage';

interface ProductTileProps {
  meta: SeedProductMeta;
  priceCents: number;
  isVariablePrice?: boolean;
  isAvailable: boolean;
  showImage: boolean;
  showPrice?: boolean;
  viewMode: 'GRID' | 'LIST';
  tileStyle?: TileVisualStyle;
  tileRadius?: TileBorderRadiusPreset;
  tileBorderWidth?: 0 | 1 | 2;
  tileWidth?: number;
  cartQty?: number;
  onPress: (event?: GestureResponderEvent) => void;
  onLongPress?: () => void;
}

function resolveTileRadius(preset: TileBorderRadiusPreset): number {
  if (preset === 'SQUARE') return 4;
  if (preset === 'ROUNDED') return 16;
  return 10;
}

function isLightColorHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

export function ProductTile({
  meta,
  priceCents,
  isVariablePrice = false,
  isAvailable,
  showImage,
  showPrice = true,
  viewMode,
  tileStyle = 'MODERN_PHOTO',
  tileRadius = 'SOFT',
  tileBorderWidth = 1,
  tileWidth,
  cartQty = 0,
  onPress,
  onLongPress,
}: ProductTileProps) {
  const { colors } = useAppTheme();
  const [imageFailed, setImageFailed] = useState(false);

  const p = meta.product;
  const isCombo = p.productType === 'COMBO';
  const imageSource = resolveProductImageSource(meta.imageUrl);
  const canRenderPhoto = Boolean(showImage && imageSource && !imageFailed);
  const priceLabel =
    isVariablePrice && priceCents === 0
      ? 'Variable'
      : formatCurrencyCents(priceCents);

  if (viewMode === 'LIST') {
    return (
      <Pressable
        disabled={!isAvailable}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={360}
        style={({ pressed }) => [
          styles.listRow,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          pressed && { backgroundColor: colors.surfaceSubtle },
          !isAvailable && styles.disabled,
        ]}>
        <View
          style={[
            styles.listThumb,
            { backgroundColor: canRenderPhoto ? '#FFFFFF' : colors.surfaceSubtle },
          ]}>
          {canRenderPhoto ? (
            <Image
              source={imageSource}
              style={styles.fillImage}
              contentFit="cover"
              transition={150}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <TileShapeGraphic form={meta.tileForm} color={meta.tileColor} size={30} />
          )}
        </View>

        <View style={styles.listBody}>
          <View style={styles.listTitleRow}>
            <Text style={[styles.listName, { color: colors.ink }]} numberOfLines={1}>
              {p.name}
            </Text>
            {isCombo ? (
              <View
                style={[
                  styles.comboChip,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Sparkles size={11} color={colors.primary} />
                <Text style={[styles.comboChipText, { color: colors.primary }]}>
                  Combo
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.listMeta, { color: colors.inkMuted }]}>
            {isCombo
              ? 'Preparación grupal o pieza por pieza'
              : `Prep. aprox. ${p.prepMinutes} min`}
          </Text>
        </View>

        {!isAvailable ? (
          <View style={[styles.soldOutPill, { backgroundColor: colors.danger }]}>
            <Text style={styles.soldOutText}>AGOTADO 86</Text>
          </View>
        ) : (
          <View style={styles.listRightCol}>
            {cartQty > 0 ? (
              <View
                style={[
                  styles.listQtyBadge,
                  { backgroundColor: colors.primary },
                ]}>
                <Text style={styles.cartQtyBadgeText}>{cartQty}×</Text>
              </View>
            ) : null}
            <Text style={[styles.listPrice, { color: colors.ink }]}>
              {priceLabel}
            </Text>
          </View>
        )}
      </Pressable>
    );
  }

  const sizeStyle = tileWidth
    ? { width: tileWidth, height: Math.round(tileWidth * 0.92) }
    : styles.defaultTileSize;
  const radiusPx = resolveTileRadius(tileRadius);
  const resolvedBorderWidth = isCombo
    ? Math.max(1.5, tileBorderWidth)
    : tileBorderWidth;

  if (tileStyle === 'LOYVERSE_CLASSIC') {
    return (
      <Pressable
        disabled={!isAvailable}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={360}
        style={({ pressed }) => [
          styles.tile,
          styles.classicTile,
          sizeStyle,
          {
            borderRadius: radiusPx,
            backgroundColor: colors.surface,
            borderColor: isCombo ? colors.primary : colors.borderStrong,
            borderWidth: Math.max(1, resolvedBorderWidth),
          },
          pressed && styles.tilePressed,
          !isAvailable && styles.disabled,
        ]}>
        <View
          style={[
            styles.classicMedia,
            {
              backgroundColor: canRenderPhoto
                ? '#FFFFFF'
                : meta.tileForm === 'SQUARE'
                  ? meta.tileColor
                  : colors.surfaceSubtle,
            },
          ]}>
          {canRenderPhoto ? (
            <Image
              source={imageSource}
              style={styles.fillImage}
              contentFit="cover"
              transition={180}
              onError={() => setImageFailed(true)}
            />
          ) : meta.tileForm === 'SQUARE' ? null : (
            <TileShapeGraphic form={meta.tileForm} color={meta.tileColor} size={58} />
          )}

          {isCombo || cartQty > 0 ? (
            <View style={styles.topLeftBadgesRow}>
              {cartQty > 0 ? (
                <View
                  style={[
                    styles.cartQtyBadge,
                    { backgroundColor: colors.success },
                  ]}>
                  <Text style={styles.cartQtyBadgeText}>{cartQty}×</Text>
                </View>
              ) : null}
              {isCombo ? (
                <View
                  style={[
                    styles.topBadgeInline,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Sparkles size={10} color="#FFFFFF" />
                  <Text style={styles.topBadgeText}>COMBO</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        <View
          style={[
            styles.classicFooter,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
            },
          ]}>
          <Text style={[styles.classicName, { color: colors.ink }]} numberOfLines={2}>
            {p.name}
          </Text>
          {showPrice ? (
            <Text style={[styles.classicPrice, { color: colors.primary }]}>
              {priceLabel}
            </Text>
          ) : null}
        </View>

        {!isAvailable ? (
          <View style={styles.soldOutOverlay}>
            <View style={[styles.soldOutPill, { backgroundColor: colors.danger }]}>
              <Text style={styles.soldOutText}>AGOTADO 86</Text>
            </View>
          </View>
        ) : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      disabled={!isAvailable}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={360}
      style={({ pressed }) => [
        styles.tile,
        sizeStyle,
        {
          borderRadius: radiusPx,
          backgroundColor: canRenderPhoto
            ? '#FFFFFF'
            : meta.tileForm === 'SQUARE'
              ? meta.tileColor
              : colors.surface,
          borderColor: isCombo ? colors.primary : colors.borderStrong,
          borderWidth: resolvedBorderWidth,
        },
        pressed && styles.tilePressed,
        !isAvailable && styles.disabled,
      ]}>
      {canRenderPhoto ? (
        <>
          <Image
            source={imageSource}
            style={styles.fillImage}
            contentFit="cover"
            transition={180}
            onError={() => setImageFailed(true)}
          />

          {isCombo || cartQty > 0 ? (
            <View style={styles.topLeftBadgesRow}>
              {cartQty > 0 ? (
                <View
                  style={[
                    styles.cartQtyBadge,
                    { backgroundColor: colors.success },
                  ]}>
                  <Text style={styles.cartQtyBadgeText}>{cartQty}×</Text>
                </View>
              ) : null}
              {isCombo ? (
                <View
                  style={[
                    styles.topBadgeInline,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Sparkles size={10} color="#FFFFFF" />
                  <Text style={styles.topBadgeText}>COMBO</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {showPrice ? (
            <View style={styles.priceCornerBadge}>
              <Text style={styles.priceCornerText}>
                {priceLabel}
              </Text>
            </View>
          ) : null}

          <View style={[styles.overlayLabelBar, styles.overlayDark]}>
            <Text style={styles.overlayName} numberOfLines={2}>
              {p.name}
            </Text>
          </View>
        </>
      ) : (
        <View style={styles.solidTileContent}>
          {meta.tileForm !== 'SQUARE' ? (
            <View pointerEvents="none" style={styles.shapeBgWrap}>
              <TileShapeGraphic form={meta.tileForm} color={meta.tileColor} size={96} />
            </View>
          ) : null}
          {isCombo || cartQty > 0 ? (
            <View style={styles.topLeftBadgesRow}>
              {cartQty > 0 ? (
                <View
                  style={[
                    styles.cartQtyBadge,
                    { backgroundColor: colors.success },
                  ]}>
                  <Text style={styles.cartQtyBadgeText}>{cartQty}×</Text>
                </View>
              ) : null}
              {isCombo ? (
                <View
                  style={[
                    styles.topBadgeInline,
                    { backgroundColor: 'rgba(0,0,0,0.34)' },
                  ]}>
                  <Sparkles size={10} color="#FFFFFF" />
                  <Text style={styles.topBadgeText}>COMBO</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Text
            style={[
              styles.solidTileName,
              {
                color: isLightColorHex(meta.tileColor) ? '#181B1F' : '#FFFFFF',
              },
              !isLightColorHex(meta.tileColor) &&
                meta.tileForm !== 'SQUARE' &&
                styles.shapeDarkTextShadow,
            ]}
            numberOfLines={3}>
            {p.name}
          </Text>
          {showPrice ? (
            <Text
              style={[
                styles.solidTilePrice,
                {
                  color: isLightColorHex(meta.tileColor)
                    ? '#475569'
                    : 'rgba(255,255,255,0.92)',
                },
                !isLightColorHex(meta.tileColor) &&
                  meta.tileForm !== 'SQUARE' &&
                  styles.shapeDarkTextShadow,
              ]}>
              {priceLabel}
            </Text>
          ) : null}
        </View>
      )}

      {!isAvailable ? (
        <View style={styles.soldOutOverlay}>
          <View style={[styles.soldOutPill, { backgroundColor: colors.danger }]}>
            <Text style={styles.soldOutText}>AGOTADO 86</Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    flex: 1,
    aspectRatio: 1.06,
  },
  classicTile: {
    aspectRatio: 0.94,
  },
  classicMedia: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  classicFooter: {
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderTopWidth: 1,
    gap: 2,
  },
  classicName: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 15,
  },
  classicPrice: {
    fontSize: 12,
    fontWeight: '800',
  },
  defaultTileSize: {},
  tilePressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.92,
  },
  disabled: {
    opacity: 0.48,
  },
  fillImage: {
    width: '100%',
    height: '100%',
  },
  fallbackCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 34,
  },
  fallbackShape: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackCircle: {
    borderRadius: 999,
  },
  topLeftBadgesRow: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  topBadgeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cartQtyBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  cartQtyBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  listRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  listQtyBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  topBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  topBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  overlayLabelBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 2,
  },
  overlayDark: {
    backgroundColor: 'rgba(15, 22, 28, 0.68)',
  },
  overlayName: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 16,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  priceCornerBadge: {
    position: 'absolute',
    top: 7,
    right: 7,
    backgroundColor: 'rgba(15, 22, 28, 0.72)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  priceCornerText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  solidTileContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 5,
  },
  solidTileName: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 18,
    textAlign: 'center',
  },
  solidTilePrice: {
    fontSize: 12,
    fontWeight: '700',
  },
  soldOutOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 22, 28, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soldOutPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  soldOutText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  listThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listBody: {
    flex: 1,
    gap: 2,
  },
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  listName: {
    fontSize: 15,
    fontWeight: '700',
  },
  listMeta: {
    fontSize: 12,
  },
  listPrice: {
    fontSize: 15,
    fontWeight: '800',
  },
  comboChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  comboChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
  shapeBgWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shapeDarkTextShadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
