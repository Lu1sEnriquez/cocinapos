import { Image } from 'expo-image';
import { Minus, Plus, Users, UtensilsCrossed, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import type { GroupModifierInput } from '@/domain/combos/builder';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import type { ModifierControlStyle } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import {
  buildInitialModifierSelection,
  computeSelectedModifiersDeltaCents,
  mapSelectionsToGroupInputs,
  ModifierSelectorPanel,
  type SelectedModifiersMap,
} from './ModifierSelectorPanel';

interface SingleItemModalProps {
  visible: boolean;
  productId: string | null;
  diningOptionId: string | null;
  catalog: TaqueriaCatalogSnapshot;
  modifierControlStyle?: ModifierControlStyle;
  enableSeatSelection?: boolean;
  defaultSeatNumber?: number;
  onChangeActiveSeat?: (seatNumber: number) => void;
  onClose: () => void;
  onConfirm: (params: {
    productId: string;
    variantId: string;
    quantity: number;
    modifierInputs: GroupModifierInput[];
    notes: string | null;
    seatNumber?: number;
  }) => Promise<void>;
}

interface SingleItemModalContentProps {
  productId: string;
  diningOptionId: string | null;
  catalog: TaqueriaCatalogSnapshot;
  modifierControlStyle: ModifierControlStyle;
  enableSeatSelection: boolean;
  defaultSeatNumber: number;
  onChangeActiveSeat?: (seatNumber: number) => void;
  onClose: () => void;
  onConfirm: SingleItemModalProps['onConfirm'];
}

function SingleItemModalContent({
  productId,
  diningOptionId,
  catalog,
  modifierControlStyle,
  enableSeatSelection,
  defaultSeatNumber,
  onChangeActiveSeat,
  onClose,
  onConfirm,
}: SingleItemModalContentProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const productMeta = catalog.products.find((p) => p.product.id === productId);
  const variants = useMemo(
    () => catalog.variants.filter((v) => v.productId === productId),
    [catalog.variants, productId]
  );
  const attachedGroupIds = useMemo(
    () =>
      catalog.productModifierGroups
        .filter((l) => l.productId === productId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((l) => l.modifierGroupId),
    [catalog.productModifierGroups, productId]
  );

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    () => (variants.find((v) => v.isDefault) ?? variants[0])?.id ?? ''
  );
  const [quantity, setQuantity] = useState(1);
  const [seatNumber, setSeatNumber] = useState(defaultSeatNumber);
  const [visibleSeats, setVisibleSeats] = useState(() =>
    Math.max(4, defaultSeatNumber)
  );
  const [selections, setSelections] = useState<SelectedModifiersMap>(() =>
    buildInitialModifierSelection(
      attachedGroupIds,
      catalog.modifierGroups,
      catalog.modifiers
    )
  );
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!productMeta) return null;

  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[0];
  const resolvedConfig = activeVariant
    ? resolveVariantConfig(
        activeVariant,
        catalog.overrides,
        catalog.storeId,
        diningOptionId
      )
    : null;

  const modsDeltaCents = computeSelectedModifiersDeltaCents(
    attachedGroupIds,
    selections,
    catalog.modifiers
  );
  const totalCents = ((resolvedConfig?.priceCents ?? 0) + modsDeltaCents) * quantity;

  const handleConfirm = async () => {
    if (!activeVariant) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const modifierInputs = mapSelectionsToGroupInputs(
        attachedGroupIds,
        selections,
        catalog.modifiers
      );
      await onConfirm({
        productId: productMeta.product.id,
        variantId: activeVariant.id,
        quantity,
        modifierInputs,
        notes: notes.trim() || null,
        seatNumber: enableSeatSelection ? seatNumber : 1,
      });
      if (enableSeatSelection && onChangeActiveSeat) {
        onChangeActiveSeat(seatNumber);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo agregar el artículo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View
      style={[
        styles.sheet,
        { backgroundColor: colors.canvas },
        isFullScreen && styles.sheetFullScreen,
      ]}>
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <View style={styles.headerLeft}>
          <View style={[styles.productThumb, { backgroundColor: productMeta.tileColor }]}>
            {productMeta.imageUrl ? (
              <Image
                source={{ uri: productMeta.imageUrl }}
                style={styles.thumbImg}
                contentFit="cover"
              />
            ) : (
              <UtensilsCrossed size={18} color={colors.inkSecondary} />
            )}
          </View>
          <View style={styles.headerTextCol}>
            <Text style={styles.title} numberOfLines={1}>
              {productMeta.product.name}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Personaliza tamaño, ingredientes o nota para cocina
            </Text>
          </View>
        </View>
        <Pressable onPress={onClose} style={styles.closeIconBtn} hitSlop={8}>
          <X size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {enableSeatSelection ? (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.sectionHeader}>
              <View style={styles.seatLabelRow}>
                <Users size={15} color={colors.primary} />
                <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                  ¿Para qué plato / persona?
                </Text>
              </View>
              <Text style={[styles.seatHint, { color: colors.inkMuted }]}>
                Opcional
              </Text>
            </View>
            <View style={styles.seatsWrap}>
              {Array.from({ length: visibleSeats }, (_, i) => i + 1).map((s) => {
                const active = seatNumber === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => setSeatNumber(s)}
                    style={[
                      styles.seatBtn,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.seatBtnText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      Plato {s}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setSeatNumber(0)}
                style={[
                  styles.seatBtn,
                  {
                    borderColor: seatNumber === 0 ? colors.primary : colors.borderStrong,
                    backgroundColor:
                      seatNumber === 0 ? colors.primary : colors.surfaceSubtle,
                  },
                ]}>
                <Text
                  style={[
                    styles.seatBtnText,
                    { color: seatNumber === 0 ? '#FFFFFF' : colors.ink },
                  ]}>
                  Centro
                </Text>
              </Pressable>
              {visibleSeats < 10 ? (
                <Pressable
                  onPress={() => {
                    const next = visibleSeats + 1;
                    setVisibleSeats(next);
                    setSeatNumber(next);
                  }}
                  style={[
                    styles.seatPlusBtn,
                    { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                  ]}>
                  <Plus size={14} color={colors.inkSecondary} />
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {variants.length > 1 ? (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                Tamaño / Variante
              </Text>
              <View style={[styles.reqBadge, { backgroundColor: colors.primarySoft }]}>
                <Text style={[styles.reqBadgeText, { color: colors.primary }]}>
                  Elige 1
                </Text>
              </View>
            </View>
            <View style={styles.variantsGrid}>
              {variants.map((v) => {
                const cfg = resolveVariantConfig(
                  v,
                  catalog.overrides,
                  catalog.storeId,
                  diningOptionId
                );
                const active = v.id === selectedVariantId;
                return (
                  <Pressable
                    key={v.id}
                    disabled={!cfg.isAvailable}
                    onPress={() => setSelectedVariantId(v.id)}
                    style={[
                      styles.variantCard,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primarySoft : colors.surfaceSubtle,
                      },
                      !cfg.isAvailable && styles.disabledChip,
                    ]}>
                    <View
                      style={[
                        styles.radioOuter,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      {active ? (
                        <View
                          style={[styles.radioInner, { backgroundColor: colors.primary }]}
                        />
                      ) : null}
                    </View>
                    <View style={styles.variantBody}>
                      <Text
                        style={[
                          styles.variantText,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {v.option1Value ?? 'Estándar'}
                        {!cfg.isAvailable ? ' (Agotado)' : ''}
                      </Text>
                      <Text
                        style={[
                          styles.variantPrice,
                          { color: active ? colors.primary : colors.inkSecondary },
                        ]}>
                        {formatCurrencyCents(cfg.priceCents)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {attachedGroupIds.length > 0 ? (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <ModifierSelectorPanel
              attachedGroupIds={attachedGroupIds}
              modifierGroups={catalog.modifierGroups}
              modifiers={catalog.modifiers}
              selections={selections}
              controlStyle={modifierControlStyle}
              onChange={setSelections}
            />
          </View>
        ) : null}

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.sectionLabel, { color: colors.ink }]}>
            Nota para cocina (opcional)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Ej. Bien dorado, salsa aparte..."
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />
        </View>

        {errorMsg ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <View
          style={[
            styles.stepper,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderStrong },
          ]}>
          <Pressable
            onPress={() => setQuantity((q) => Math.max(1, q - 1))}
            style={[styles.stepBtn, { backgroundColor: colors.surface }]}>
            <Minus size={18} color={colors.ink} />
          </Pressable>
          <Text style={[styles.qtyText, { color: colors.ink }]}>{quantity}</Text>
          <Pressable
            onPress={() => setQuantity((q) => q + 1)}
            style={[styles.stepBtn, { backgroundColor: colors.surface }]}>
            <Plus size={18} color={colors.primary} />
          </Pressable>
        </View>

        <Pressable
          disabled={submitting || !resolvedConfig?.isAvailable}
          onPress={handleConfirm}
          style={({ pressed }) => [
            styles.confirmBtn,
            { backgroundColor: colors.primary },
            pressed && { backgroundColor: colors.primaryPressed },
            (submitting || !resolvedConfig?.isAvailable) && styles.disabledChip,
          ]}>
          <Text style={styles.confirmBtnText}>
            Agregar · {formatCurrencyCents(totalCents)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function SingleItemModal({
  visible,
  productId,
  diningOptionId,
  catalog,
  modifierControlStyle = 'CARDS_WITH_INDICATORS',
  enableSeatSelection = true,
  defaultSeatNumber = 1,
  onChangeActiveSeat,
  onClose,
  onConfirm,
}: SingleItemModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  if (!visible || !productId) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <SingleItemModalContent
          key={`${productId}:${defaultSeatNumber}`}
          productId={productId}
          diningOptionId={diningOptionId}
          catalog={catalog}
          modifierControlStyle={modifierControlStyle}
          enableSeatSelection={enableSeatSelection}
          defaultSeatNumber={defaultSeatNumber}
          onChangeActiveSeat={onChangeActiveSeat}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 680,
    height: '88%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  productThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 1,
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
  },
  seatLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seatHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  seatsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  seatBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  seatBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  seatPlusBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  reqBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  variantsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  variantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1.5,
    minWidth: 160,
    flexGrow: 1,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  variantBody: {
    flex: 1,
    gap: 1,
  },
  variantText: {
    fontSize: 14,
    fontWeight: '700',
  },
  variantPrice: {
    fontSize: 12,
    fontWeight: '700',
  },
  disabledChip: {
    opacity: 0.45,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderTopWidth: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    padding: 4,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '800',
    minWidth: 24,
    textAlign: 'center',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
