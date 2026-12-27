import { Ban, Minus, Pencil, Plus, Trash2, Users, X } from 'lucide-react-native';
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
import {
  applyChannelPriceMarkupCents,
  SYSTEM_DELIVERY_FEE_PRODUCT_ID,
} from '@/domain/pricing/channelFees';
import type { OrderItemDraft } from '@/domain/types';
import type { ModifierControlStyle } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import {
  computeSelectedModifiersDeltaCents,
  mapSelectionsToGroupInputs,
  ModifierSelectorPanel,
  type SelectedModifiersMap,
} from './ModifierSelectorPanel';

interface EditOrderItemModalProps {
  visible: boolean;
  item: OrderItemDraft | null;
  childrenItems: readonly OrderItemDraft[];
  catalog?: TaqueriaCatalogSnapshot | null;
  diningOptionId?: string | null;
  modifierControlStyle?: ModifierControlStyle;
  enableCourses?: boolean;
  onClose: () => void;
  onSave: (patch: {
    quantity: number;
    notes: string | null;
    discountCents: number;
    seatNumber: number;
    courseNumber?: number;
    unitPriceCents?: number;
    variantId?: string;
    modifierInputs?: GroupModifierInput[];
  }) => Promise<void>;
  onRemoveDraft: () => Promise<void>;
  onVoidSent: (reason: string) => Promise<void>;
  onEditCombo?: () => void;
}

function buildSelectedModifiersFromItem(
  item: OrderItemDraft,
  catalog: TaqueriaCatalogSnapshot
): SelectedModifiersMap {
  const modsById = new Map(catalog.modifiers.map((m) => [m.id, m]));
  const result: SelectedModifiersMap = {};
  for (const existing of item.modifiers) {
    const mod = modsById.get(existing.modifierId);
    if (!mod) continue;
    const list = result[mod.groupId] ?? [];
    if (!list.includes(mod.id)) {
      result[mod.groupId] = [...list, mod.id];
    }
  }
  return result;
}

function EditOrderItemContent({
  item,
  childrenItems,
  catalog = null,
  diningOptionId = null,
  modifierControlStyle = 'CARDS_WITH_INDICATORS',
  enableCourses = false,
  onClose,
  onSave,
  onRemoveDraft,
  onVoidSent,
  onEditCombo,
}: Omit<EditOrderItemModalProps, 'visible' | 'item'> & { item: OrderItemDraft }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  const isDraft = item.prepStatus === 'DRAFT';
  const isCombo = childrenItems.length > 0;
  const isVoided = item.prepStatus === 'VOIDED';
  const isServed = item.prepStatus === 'SERVED';

  const productVariants = useMemo(
    () =>
      catalog
        ? catalog.variants.filter((v) => v.productId === item.productId)
        : [],
    [catalog, item.productId]
  );
  const attachedGroupIds = useMemo(
    () =>
      catalog
        ? catalog.productModifierGroups
            .filter((l) => l.productId === item.productId)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((l) => l.modifierGroupId)
        : [],
    [catalog, item.productId]
  );
  const canEditConfig = isDraft && !isCombo && Boolean(catalog);

  const [selectedVariantId, setSelectedVariantId] = useState(item.variantId);
  const [selections, setSelections] = useState<SelectedModifiersMap>(() =>
    catalog && isDraft && !isCombo
      ? buildSelectedModifiersFromItem(item, catalog)
      : {}
  );
  const [quantity, setQuantity] = useState(item.quantity);
  const [seatNumber, setSeatNumber] = useState(item.seatNumber);
  const [courseNumber, setCourseNumber] = useState(item.courseNumber ?? 1);
  const [notes, setNotes] = useState(item.notes ?? '');
  const [discountPesos, setDiscountPesos] = useState(
    item.discountCents > 0 ? (item.discountCents / 100).toFixed(2) : ''
  );
  const [unitPricePesos, setUnitPricePesos] = useState(
    item.unitPriceCents > 0 ? (item.unitPriceCents / 100).toFixed(2) : '0'
  );
  const [showVoidBox, setShowVoidBox] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedDiscount = Number.parseFloat(discountPesos.replace(',', '.'));
  const discountCents =
    Number.isFinite(parsedDiscount) && parsedDiscount > 0
      ? Math.round(parsedDiscount * 100)
      : 0;

  const activeVariant =
    productVariants.find((v) => v.id === selectedVariantId) ?? null;
  const canEditUnitPrice =
    !isVoided &&
    !isCombo &&
    (item.productId === SYSTEM_DELIVERY_FEE_PRODUCT_ID ||
      activeVariant?.pricingType === 'VARIABLE');
  const trimmedUnitPrice = unitPricePesos.trim();
  const parsedUnitPricePesos =
    trimmedUnitPrice === ''
      ? 0
      : Number.parseFloat(trimmedUnitPrice.replace(',', '.'));
  const editedUnitPriceCents =
    Number.isFinite(parsedUnitPricePesos) && parsedUnitPricePesos >= 0
      ? Math.round(parsedUnitPricePesos * 100)
      : item.unitPriceCents;
  const activeDiningOption = catalog?.diningOptions.find(
    (d) => d.id === diningOptionId
  );
  const previewUnitPriceCents = canEditUnitPrice
    ? editedUnitPriceCents
    : canEditConfig && catalog && activeVariant && activeVariant.pricingType !== 'VARIABLE'
      ? applyChannelPriceMarkupCents(
          resolveVariantConfig(
            activeVariant,
            catalog.overrides,
            catalog.storeId,
            diningOptionId
          ).priceCents,
          activeDiningOption?.priceMarkupBps
        )
      : item.unitPriceCents;
  const previewModsDeltaCents =
    canEditConfig && catalog && attachedGroupIds.length > 0
      ? computeSelectedModifiersDeltaCents(
          attachedGroupIds,
          selections,
          catalog.modifiers
        )
      : item.modifiers.reduce((s, m) => s + m.unitPriceDeltaCents * m.quantity, 0);
  const previewTotalCents = Math.max(
    0,
    (previewUnitPriceCents + previewModsDeltaCents) * quantity - discountCents
  );

  const handleSave = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const modifierInputs =
        canEditConfig && catalog && attachedGroupIds.length > 0
          ? mapSelectionsToGroupInputs(
              attachedGroupIds,
              selections,
              catalog.modifiers
            )
          : undefined;
      await onSave({
        quantity,
        notes: notes.trim() || null,
        discountCents,
        seatNumber,
        courseNumber,
        unitPriceCents: canEditUnitPrice ? editedUnitPriceCents : undefined,
        variantId:
          canEditConfig && selectedVariantId !== item.variantId
            ? selectedVariantId
            : undefined,
        modifierInputs,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoid = async () => {
    if (!voidReason.trim()) {
      setErrorMsg('Escribe un motivo para anular el artículo en cocina.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onVoidSent(voidReason.trim());
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo anular.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View
      style={[
        styles.sheet,
        { backgroundColor: colors.surface },
        isFullScreen && styles.sheetFullScreen,
      ]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}>
        <Pressable
          onPress={onClose}
          style={[styles.closeIconBtn, { backgroundColor: colors.surfaceSubtle }]}
          hitSlop={8}>
          <X size={18} color={colors.ink} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
            {item.productNameSnapshot}
          </Text>
        </View>
      </View>

      <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.body}>
        {!isVoided ? (
          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Users size={14} color={colors.primary} />
              <Text style={[styles.label, { color: colors.ink }]}>
                Plato / Persona
              </Text>
            </View>
            <View style={styles.seatRow}>
              {[1, 2, 3, 4, 5, 6, 0].map((seat) => {
                const active = seatNumber === seat;
                return (
                  <Pressable
                    key={seat}
                    onPress={() => setSeatNumber(seat)}
                    style={[
                      styles.seatChip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.seatChipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {seat === 0 ? 'Centro' : `P${seat}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {isDraft && (enableCourses || item.courseNumber > 1) ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Tiempo de cocina
            </Text>
            <View style={styles.seatRow}>
              {(
                [
                  { id: 1, label: 'T1 · Inmediato' },
                  { id: 2, label: 'T2 · 2º Tiempo' },
                  { id: 3, label: 'T3 · 3er Tiempo' },
                ] as const
              ).map((course) => {
                const active = courseNumber === course.id;
                return (
                  <Pressable
                    key={course.id}
                    onPress={() => setCourseNumber(course.id)}
                    style={[
                      styles.seatChip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.seatChipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {course.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {canEditUnitPrice ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Precio / Monto ($ MXN · permite $0)
            </Text>
            <TextInput
              value={unitPricePesos}
              onChangeText={setUnitPricePesos}
              keyboardType="decimal-pad"
              placeholder="0.00"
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
            <View style={styles.seatRow}>
              {[0, 25, 35, 45, 60].map((pesos) => {
                const active = editedUnitPriceCents === pesos * 100;
                return (
                  <Pressable
                    key={pesos}
                    onPress={() => setUnitPricePesos(pesos === 0 ? '0' : pesos.toFixed(2))}
                    style={[
                      styles.seatChip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.seatChipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {pesos === 0 ? '$0 (Gratis)' : `$${pesos}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {isDraft && !isCombo ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.ink }]}>Cantidad</Text>
            <View style={styles.stepperRow}>
              <Pressable
                onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                style={[styles.stepBtn, { backgroundColor: colors.surfaceMuted }]}>
                <Minus size={18} color={colors.ink} />
              </Pressable>
              <Text style={[styles.qtyText, { color: colors.ink }]}>{quantity}</Text>
              <Pressable
                onPress={() => setQuantity((q) => q + 1)}
                style={[styles.stepBtn, { backgroundColor: colors.surfaceMuted }]}>
                <Plus size={18} color={colors.ink} />
              </Pressable>
            </View>
          </View>
        ) : null}

        {canEditConfig && catalog && productVariants.length > 1 ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.ink }]}>Variante / tamaño</Text>
            <View style={styles.seatRow}>
              {productVariants.map((variant) => {
                const active = variant.id === selectedVariantId;
                const variantLabel =
                  [variant.option1Value, variant.option2Value]
                    .filter(Boolean)
                    .join(' / ') || 'Normal';
                const varResolved = resolveVariantConfig(
                  variant,
                  catalog.overrides,
                  catalog.storeId,
                  diningOptionId
                );
                const varPrice = applyChannelPriceMarkupCents(
                  varResolved.priceCents,
                  activeDiningOption?.priceMarkupBps
                );
                return (
                  <Pressable
                    key={variant.id}
                    onPress={() => setSelectedVariantId(variant.id)}
                    style={[
                      styles.seatChip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.seatChipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {variantLabel}
                      {variant.pricingType !== 'VARIABLE'
                        ? ` · ${formatCurrencyCents(varPrice)}`
                        : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {isCombo ? (
          <View
            style={[
              styles.comboSummary,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.comboHeaderRow}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Componentes del combo
              </Text>
              {isDraft && onEditCombo ? (
                <Pressable
                  onPress={onEditCombo}
                  style={[
                    styles.editComboBtn,
                    {
                      borderColor: colors.primaryBorder,
                      backgroundColor: colors.primarySoft,
                    },
                  ]}>
                  <Pencil size={13} color={colors.primary} />
                  <Text style={[styles.editComboText, { color: colors.primary }]}>
                    Editar opciones
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {childrenItems.map((child) => (
              <View key={child.id} style={styles.childRow}>
                <Text style={[styles.childName, { color: colors.ink }]}>
                  {child.quantity}× {child.productNameSnapshot}
                  {child.variantNameSnapshot ? ` (${child.variantNameSnapshot})` : ''}
                </Text>
                {child.modifiers.length > 0 ? (
                  <Text style={[styles.childMods, { color: colors.inkSecondary }]}>
                    {child.modifiers.map((m) => m.modifierNameSnapshot).join(', ')}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : canEditConfig && catalog && attachedGroupIds.length > 0 ? (
          <View style={styles.section}>
            <ModifierSelectorPanel
              attachedGroupIds={attachedGroupIds}
              modifierGroups={catalog.modifierGroups}
              modifiers={catalog.modifiers}
              selections={selections}
              controlStyle={modifierControlStyle}
              onChange={setSelections}
            />
          </View>
        ) : item.modifiers.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.ink }]}>Modificadores</Text>
            <Text style={[styles.modsReadonly, { color: colors.inkSecondary }]}>
              {item.modifiers.map((m) => m.modifierNameSnapshot).join(' · ')}
            </Text>
          </View>
        ) : null}

        {!isVoided ? (
          <>
            <View style={styles.section}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Descuento al artículo ($ MXN)
              </Text>
              <TextInput
                value={discountPesos}
                onChangeText={setDiscountPesos}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  { borderColor: colors.borderStrong, color: colors.ink },
                ]}
              />
              {discountCents > 0 ? (
                <Text style={[styles.hint, { color: colors.success }]}>
                  Se descontarán {formatCurrencyCents(discountCents)} de esta línea.
                </Text>
              ) : null}
            </View>

            <View style={styles.section}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Nota para cocina
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Ej. Sin picante, entregar al final..."
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  { borderColor: colors.borderStrong, color: colors.ink },
                ]}
              />
            </View>
          </>
        ) : null}

        {!isDraft && !isVoided && !isServed ? (
          <View
            style={[
              styles.voidBox,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
              },
            ]}>
            {!showVoidBox ? (
              <Pressable
                onPress={() => setShowVoidBox(true)}
                style={styles.voidToggleRow}>
                <Ban size={16} color={colors.danger} />
                <Text style={[styles.voidToggleText, { color: colors.danger }]}>
                  Anular artículo ya enviado a cocina
                </Text>
              </Pressable>
            ) : (
              <View style={styles.voidForm}>
                <Text style={[styles.voidLabel, { color: colors.danger }]}>
                  Motivo de cancelación (se avisa a cocina):
                </Text>
                <TextInput
                  value={voidReason}
                  onChangeText={setVoidReason}
                  placeholder="Ej. Cliente cambió de opinión / Error de captura"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.dangerBorder,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
                <Pressable
                  disabled={submitting}
                  onPress={() => void handleVoid()}
                  style={[styles.voidConfirmBtn, { backgroundColor: colors.danger }]}>
                  <Text style={styles.voidConfirmText}>Confirmar anulación</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        {errorMsg ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { borderTopColor: colors.border, backgroundColor: colors.surfaceSubtle },
        ]}>
        {isDraft ? (
          <Pressable
            disabled={submitting}
            onPress={() => {
              void onRemoveDraft().then(onClose);
            }}
            style={[
              styles.removeBtn,
              { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
            ]}>
            <Trash2 size={16} color={colors.danger} />
            <Text style={[styles.removeText, { color: colors.danger }]}>Quitar</Text>
          </Pressable>
        ) : (
          <View />
        )}

        {!isVoided ? (
          <Pressable
            disabled={submitting}
            onPress={() => void handleSave()}
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
            <Text style={styles.saveText}>
              {canEditConfig
                ? `Guardar · ${formatCurrencyCents(previewTotalCents)}`
                : 'Guardar cambios'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function EditOrderItemModal(props: EditOrderItemModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!props.visible || !props.item) return null;

  return (
    <Modal
      visible
      transparent
      animationType={isFullScreen ? 'slide' : 'fade'}
      onRequestClose={props.onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        avoidKeyboard
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <EditOrderItemContent
          key={`${props.item.id}:${props.item.variantId}:${props.item.quantity}:${props.item.discountCents}:${props.item.seatNumber}:${props.item.modifiers.map((m) => m.modifierId).join(',')}`}
          item={props.item}
          childrenItems={props.childrenItems}
          catalog={props.catalog}
          diningOptionId={props.diningOptionId}
          modifierControlStyle={props.modifierControlStyle}
          enableCourses={props.enableCourses}
          onClose={props.onClose}
          onSave={props.onSave}
          onRemoveDraft={props.onRemoveDraft}
          onVoidSent={props.onVoidSent}
          onEditCombo={props.onEditCombo}
        />
      </ModalSafeBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    height: '84%',
    borderRadius: 18,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  scrollFlex: {
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  seatChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  seatChipText: {
    fontSize: 13,
    fontWeight: '800',
  },
  body: {
    padding: 18,
    gap: 16,
  },
  section: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 20,
    fontWeight: '800',
    minWidth: 28,
    textAlign: 'center',
  },
  comboSummary: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  childRow: {
    gap: 2,
  },
  childName: {
    fontSize: 14,
    fontWeight: '600',
  },
  childMods: {
    fontSize: 12,
  },
  modsReadonly: {
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  hint: {
    fontSize: 12,
    fontWeight: '600',
  },
  voidBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  voidToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  voidToggleText: {
    fontSize: 14,
    fontWeight: '700',
  },
  voidForm: {
    gap: 8,
  },
  voidLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  voidConfirmBtn: {
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  voidConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderTopWidth: 1,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  removeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  comboHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  editComboBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  editComboText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
