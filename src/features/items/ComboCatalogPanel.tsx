import { Image } from 'expo-image';
import { resolveProductImageSource } from '@/utils/productImage';
import {
  Check,
  ImagePlus,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import type {
  ComboSlotDraftInput,
  SaveComboProductInput,
} from '@/domain/combos/comboCatalog';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { NumericKeyboardAccessory } from '@/ui/NumericKeyboardAccessory';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { pickImageAsDataUri } from '@/utils/imagePicker';

const COMBO_PRICE_ACCESSORY_ID = 'cocina-combo-price-kb-done';

interface ComboCatalogPanelProps {
  catalog: TaqueriaCatalogSnapshot;
  tileSwatches: readonly string[];
  onSaveCombo: (input: SaveComboProductInput) => string;
  onDeleteCombo: (comboProductId: string) => void;
  onToast: (message: string) => void;
}

interface EditableOptionState {
  variantId: string;
  priceDeltaPesos: string;
  isDefault: boolean;
}

interface EditableSlotState {
  id?: string;
  name: string;
  requiredQty: number;
  allowGroupIdentical: boolean;
  options: EditableOptionState[];
}

export function ComboCatalogPanel({
  catalog,
  tileSwatches,
  onSaveCombo,
  onDeleteCombo,
  onToast,
}: ComboCatalogPanelProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const comboProducts = useMemo(
    () => catalog.products.filter((m) => m.product.productType === 'COMBO'),
    [catalog.products]
  );

  const singleVariants = useMemo(() => {
    const singleProductsById = new Map(
      catalog.products
        .filter((m) => m.product.productType === 'SINGLE')
        .map((m) => [m.product.id, m.product])
    );
    return catalog.variants
      .filter((v) => singleProductsById.has(v.productId))
      .map((v) => {
        const prod = singleProductsById.get(v.productId)!;
        const varLabel = [v.option1Value, v.option2Value].filter(Boolean).join(' / ');
        return {
          variant: v,
          label: varLabel ? `${prod.name} (${varLabel})` : prod.name,
        };
      });
  }, [catalog.products, catalog.variants]);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | undefined>(
    undefined
  );
  const [nameInput, setNameInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(
    () =>
      catalog.categories.find((c) => c.name.toLowerCase().includes('combo'))?.id ??
      catalog.categories[0]?.id ??
      null
  );
  const [tileColor, setTileColor] = useState<string>(tileSwatches[0] ?? '#0F4C5C');
  const [imageUrl, setImageUrl] = useState('');
  const [slots, setSlots] = useState<EditableSlotState[]>([]);

  const openNewComboForm = () => {
    const firstVarId = singleVariants[0]?.variant.id;
    setEditingProductId(undefined);
    setNameInput('');
    setPriceInput('');
    setCategoryId(
      catalog.categories.find((c) => c.name.toLowerCase().includes('combo'))?.id ??
        catalog.categories[0]?.id ??
        null
    );
    setTileColor(tileSwatches[0] ?? '#0F4C5C');
    setImageUrl('');
    setSlots([
      {
        name: 'Paso 1',
        requiredQty: 1,
        allowGroupIdentical: true,
        options: firstVarId
          ? [{ variantId: firstVarId, priceDeltaPesos: '0', isDefault: true }]
          : [],
      },
    ]);
    setIsFormOpen(true);
  };

  const openEditComboForm = (comboProductId: string) => {
    const meta = catalog.products.find((m) => m.product.id === comboProductId);
    if (!meta) return;
    const defaultVar = catalog.variants.find(
      (v) => v.productId === comboProductId && v.isDefault
    );
    const existingSlots = catalog.comboSlots
      .filter((s) => s.comboProductId === comboProductId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const mappedSlots: EditableSlotState[] = existingSlots.map((slot) => {
      const slotOpts = catalog.comboSlotOptions
        .filter((o) => o.slotId === slot.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((o) => ({
          variantId: o.variantId,
          priceDeltaPesos:
            o.priceDeltaCents > 0 ? (o.priceDeltaCents / 100).toFixed(2) : '0',
          isDefault: o.isDefault,
        }));
      return {
        id: slot.id,
        name: slot.name,
        requiredQty: slot.requiredQty,
        allowGroupIdentical: slot.allowGroupIdentical,
        options: slotOpts,
      };
    });

    setEditingProductId(comboProductId);
    setNameInput(meta.product.name);
    setPriceInput(((defaultVar?.defaultPriceCents ?? 0) / 100).toFixed(2));
    setCategoryId(meta.product.categoryId);
    setTileColor(meta.tileColor);
    setImageUrl(meta.imageUrl ?? '');
    setSlots(mappedSlots);
    setIsFormOpen(true);
  };

  const handleUploadPhoto = async () => {
    try {
      const uri = await pickImageAsDataUri([1, 1]);
      if (uri) {
        setImageUrl(uri);
        onToast('Fotografía cargada');
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'No se pudo cargar la fotografía.'
      );
    }
  };

  const handleAddSlot = () => {
    const firstVarId = singleVariants[0]?.variant.id;
    setSlots((prev) => [
      ...prev,
      {
        name: `Paso ${prev.length + 1}`,
        requiredQty: 1,
        allowGroupIdentical: true,
        options: firstVarId
          ? [{ variantId: firstVarId, priceDeltaPesos: '0', isDefault: true }]
          : [],
      },
    ]);
  };

  const handleRemoveSlot = (slotIdx: number) => {
    setSlots((prev) => prev.filter((_, idx) => idx !== slotIdx));
  };

  const updateSlot = (slotIdx: number, patch: Partial<EditableSlotState>) => {
    setSlots((prev) =>
      prev.map((s, idx) => (idx === slotIdx ? { ...s, ...patch } : s))
    );
  };

  const toggleVariantInSlot = (slotIdx: number, variantId: string) => {
    setSlots((prev) =>
      prev.map((slot, idx) => {
        if (idx !== slotIdx) return slot;
        const exists = slot.options.some((o) => o.variantId === variantId);
        if (exists) {
          const remaining = slot.options.filter((o) => o.variantId !== variantId);
          if (remaining.length > 0 && !remaining.some((o) => o.isDefault)) {
            remaining[0] = { ...remaining[0], isDefault: true };
          }
          return { ...slot, options: remaining };
        }
        return {
          ...slot,
          options: [
            ...slot.options,
            {
              variantId,
              priceDeltaPesos: '0',
              isDefault: slot.options.length === 0,
            },
          ],
        };
      })
    );
  };

  const setSlotDefaultVariant = (slotIdx: number, variantId: string) => {
    setSlots((prev) =>
      prev.map((slot, idx) => {
        if (idx !== slotIdx) return slot;
        return {
          ...slot,
          options: slot.options.map((o) => ({
            ...o,
            isDefault: o.variantId === variantId,
          })),
        };
      })
    );
  };

  const setOptionDeltaPesos = (
    slotIdx: number,
    variantId: string,
    priceDeltaPesos: string
  ) => {
    setSlots((prev) =>
      prev.map((slot, idx) => {
        if (idx !== slotIdx) return slot;
        return {
          ...slot,
          options: slot.options.map((o) =>
            o.variantId === variantId ? { ...o, priceDeltaPesos } : o
          ),
        };
      })
    );
  };

  const handleSave = () => {
    const parsedPrice = Number.parseFloat(priceInput.replace(',', '.'));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      onToast('Ingresa un precio base válido ($0.00 o mayor).');
      return;
    }

    const mappedSlots: ComboSlotDraftInput[] = slots.map((s) => ({
      id: s.id,
      name: s.name,
      requiredQty: s.requiredQty,
      allowGroupIdentical: s.allowGroupIdentical,
      options: s.options.map((o) => {
        const parsedDelta = Number.parseFloat(
          o.priceDeltaPesos.replace(',', '.')
        );
        return {
          variantId: o.variantId,
          priceDeltaCents:
            Number.isFinite(parsedDelta) && parsedDelta > 0
              ? Math.round(parsedDelta * 100)
              : 0,
          isDefault: o.isDefault,
        };
      }),
    }));

    try {
      onSaveCombo({
        productId: editingProductId,
        name: nameInput,
        basePriceCents: Math.round(parsedPrice * 100),
        categoryId,
        tileColor,
        imageUrl: imageUrl.trim() || null,
        slots: mappedSlots,
      });
      setIsFormOpen(false);
      onToast(editingProductId ? 'Combo actualizado' : 'Combo creado');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo guardar el combo.');
    }
  };

  return (
    <View style={styles.stack}>
      <View style={styles.headerRow}>
        <Text style={[styles.sectionCount, { color: colors.inkSecondary }]}>
          {comboProducts.length}{' '}
          {comboProducts.length === 1 ? 'combo configurado' : 'combos configurados'}
        </Text>
        <Pressable
          onPress={openNewComboForm}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Nuevo combo</Text>
        </Pressable>
      </View>

      <Modal
        visible={isFormOpen}
        animationType={isFullScreen ? 'slide' : 'fade'}
        transparent={!isFullScreen}
        presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
        onRequestClose={() => setIsFormOpen(false)}>
        <ModalSafeAreaView
          edges={isFullScreen ? ['top', 'bottom', 'left', 'right'] : []}
          style={[
            styles.modalRoot,
            { backgroundColor: isFullScreen ? colors.surface : 'rgba(15, 23, 42, 0.56)' },
          ]}>
          <KeyboardAvoidingView
            style={[styles.modalRoot, !isFullScreen && styles.modalBackdropCenter]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View
            style={[
              styles.modalSheet,
              isFullScreen
                ? [styles.modalSheetFull, { backgroundColor: colors.canvas }]
                : [
                    styles.modalSheetCard,
                    { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                  ],
            ]}>
            <View
              style={[
                styles.modalHeader,
                { backgroundColor: colors.surface, borderBottomColor: colors.border },
              ]}>
              <View style={styles.titleRow}>
                <Sparkles size={18} color={colors.primary} />
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  {editingProductId ? 'Editar combo' : 'Nuevo combo por pasos'}
                </Text>
              </View>
              <Pressable
                onPress={() => setIsFormOpen(false)}
                hitSlop={8}
                style={[styles.modalCloseBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={18} color={colors.ink} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag">
              <View
                style={[
                  styles.panel,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>

          <View style={styles.rowGap}>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Nombre (ej. Combo 3 Tacos + Agua)"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                styles.flex2,
                { borderColor: colors.borderStrong, color: colors.ink },
              ]}
            />
            <TextInput
              value={priceInput}
              onChangeText={setPriceInput}
              placeholder="Precio ($)"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              inputAccessoryViewID={COMBO_PRICE_ACCESSORY_ID}
              style={[
                styles.input,
                styles.flex1,
                { borderColor: colors.borderStrong, color: colors.ink },
              ]}
            />
          </View>

          <Text style={[styles.fieldLabel, { color: colors.ink }]}>Categoría</Text>
          <View style={styles.chipsWrap}>
            {catalog.categories.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.primary : colors.ink },
                    ]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.photoRow}>
            <Pressable
              onPress={() => void handleUploadPhoto()}
              style={[
                styles.uploadBtn,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <ImagePlus size={15} color={colors.primary} />
              <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                Subir foto
              </Text>
            </Pressable>
            <TextInput
              value={imageUrl}
              onChangeText={setImageUrl}
              placeholder="O pega URL de imagen (opcional)"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                styles.flex1,
                { borderColor: colors.borderStrong, color: colors.ink },
              ]}
            />
          </View>

          <View style={styles.swatchRow}>
            {tileSwatches.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setTileColor(hex)}
                style={[
                  styles.colorDot,
                  { backgroundColor: hex },
                  tileColor === hex && styles.colorDotSelected,
                ]}
              />
            ))}
          </View>

          <View style={[styles.hairline, { backgroundColor: colors.border }]} />

          {/* Slots builder */}
          <View style={styles.slotsHeaderRow}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              Pasos del combo ({slots.length})
            </Text>
            <Pressable
              onPress={handleAddSlot}
              style={[
                styles.addSlotBtn,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <Plus size={14} color={colors.primary} />
              <Text style={[styles.addSlotText, { color: colors.primary }]}>
                Agregar paso
              </Text>
            </Pressable>
          </View>

          {slots.map((slot, slotIdx) => (
            <View
              key={slot.id ?? `slot-${slotIdx}`}
              style={[
                styles.slotCard,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <View style={styles.slotTopRow}>
                <TextInput
                  value={slot.name}
                  onChangeText={(txt) => updateSlot(slotIdx, { name: txt })}
                  placeholder={`Nombre paso ${slotIdx + 1}`}
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    styles.flex1,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />

                <View style={styles.qtyStepper}>
                  <Pressable
                    onPress={() =>
                      updateSlot(slotIdx, {
                        requiredQty: Math.max(1, slot.requiredQty - 1),
                      })
                    }
                    style={[
                      styles.stepBtn,
                      { backgroundColor: colors.surfaceMuted },
                    ]}>
                    <Text style={[styles.stepBtnText, { color: colors.ink }]}>
                      -
                    </Text>
                  </Pressable>
                  <Text style={[styles.qtyLabel, { color: colors.ink }]}>
                    {slot.requiredQty} pzas
                  </Text>
                  <Pressable
                    onPress={() =>
                      updateSlot(slotIdx, {
                        requiredQty: Math.min(20, slot.requiredQty + 1),
                      })
                    }
                    style={[
                      styles.stepBtn,
                      { backgroundColor: colors.surfaceMuted },
                    ]}>
                    <Text style={[styles.stepBtnText, { color: colors.ink }]}>
                      +
                    </Text>
                  </Pressable>
                </View>

                {slots.length > 1 ? (
                  <Pressable
                    onPress={() => handleRemoveSlot(slotIdx)}
                    style={[
                      styles.trashBtn,
                      { backgroundColor: colors.dangerSoft },
                    ]}>
                    <Trash2 size={14} color={colors.danger} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colors.inkSecondary }]}>
                  Permitir elegir todas iguales en 1 toque
                </Text>
                <Switch
                  value={slot.allowGroupIdentical}
                  onValueChange={(v) =>
                    updateSlot(slotIdx, { allowGroupIdentical: v })
                  }
                  color={colors.primary}
                />
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Productos elegibles en este paso:
              </Text>
              <View style={styles.chipsWrap}>
                {singleVariants.map(({ variant, label }) => {
                  const selected = slot.options.some(
                    (o) => o.variantId === variant.id
                  );
                  return (
                    <Pressable
                      key={variant.id}
                      onPress={() => toggleVariantInSlot(slotIdx, variant.id)}
                      style={[
                        styles.chip,
                        {
                          borderColor: selected
                            ? colors.primary
                            : colors.borderStrong,
                          backgroundColor: selected
                            ? colors.primary
                            : colors.surface,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? '#FFFFFF' : colors.ink },
                        ]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {slot.options.length > 0 ? (
                <View style={styles.selectedOptionsList}>
                  {slot.options.map((opt) => {
                    const label =
                      singleVariants.find((sv) => sv.variant.id === opt.variantId)
                        ?.label ?? 'Opción';
                    return (
                      <View
                        key={opt.variantId}
                        style={[
                          styles.selectedOptRow,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                          },
                        ]}>
                        <Text
                          style={[styles.selectedOptLabel, { color: colors.ink }]}
                          numberOfLines={1}>
                          {label}
                        </Text>
                        <TextInput
                          value={opt.priceDeltaPesos}
                          onChangeText={(txt) =>
                            setOptionDeltaPesos(slotIdx, opt.variantId, txt)
                          }
                          placeholder="+$0"
                          placeholderTextColor={colors.inkMuted}
                          keyboardType="decimal-pad"
                          inputAccessoryViewID={COMBO_PRICE_ACCESSORY_ID}
                          style={[
                            styles.deltaInput,
                            { borderColor: colors.borderStrong, color: colors.ink },
                          ]}
                        />
                        <Pressable
                          onPress={() =>
                            setSlotDefaultVariant(slotIdx, opt.variantId)
                          }
                          style={[
                            styles.defaultPill,
                            {
                              borderColor: opt.isDefault
                                ? colors.success
                                : colors.borderStrong,
                              backgroundColor: opt.isDefault
                                ? colors.successSoft
                                : colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.defaultPillText,
                              {
                                color: opt.isDefault
                                  ? colors.success
                                  : colors.inkSecondary,
                              },
                            ]}>
                            {opt.isDefault ? 'Default' : 'Hacer default'}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ))}
              </View>
            </ScrollView>

            <View
              style={[
                styles.modalFooter,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}>
              <Pressable
                onPress={() => setIsFormOpen(false)}
                style={[
                  styles.cancelBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Text style={{ color: colors.inkSecondary, fontWeight: '700' }}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {editingProductId ? 'Guardar combo' : 'Crear combo'}
                </Text>
              </Pressable>
            </View>
          </View>
          </KeyboardAvoidingView>
          <NumericKeyboardAccessory nativeID={COMBO_PRICE_ACCESSORY_ID} />
        </ModalSafeAreaView>
      </Modal>

      {/* Combo Cards List */}
      <View style={styles.listStack}>
        {comboProducts.length === 0 ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
              Aún no hay combos configurados. Crea uno con el botón “Nuevo combo”.
            </Text>
          </View>
        ) : (
          comboProducts.map((meta) => {
            const p = meta.product;
            const defaultVar = catalog.variants.find(
              (v) => v.productId === p.id && v.isDefault
            );
            const slotsForCombo = catalog.comboSlots
              .filter((s) => s.comboProductId === p.id)
              .sort((a, b) => a.sortOrder - b.sortOrder);
            const stepsSummary = slotsForCombo
              .map((s) => `${s.requiredQty}× ${s.name}`)
              .join(' · ');

            return (
              <View
                key={p.id}
                style={[
                  styles.comboCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}>
                <View
                  style={[
                    styles.thumb,
                    { backgroundColor: meta.imageUrl ? '#FFFFFF' : meta.tileColor },
                  ]}>
                  {meta.imageUrl ? (
                    <Image
                      source={resolveProductImageSource(meta.imageUrl)}
                      style={styles.fillImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Layers size={18} color="#FFFFFF" />
                  )}
                </View>

                <View style={styles.comboInfo}>
                  <Text style={[styles.comboName, { color: colors.ink }]}>
                    {p.name}
                  </Text>
                  <Text style={[styles.comboMeta, { color: colors.inkSecondary }]}>
                    {formatCurrencyCents(defaultVar?.defaultPriceCents ?? 0)}
                    {stepsSummary ? ` · ${stepsSummary}` : ''}
                  </Text>
                </View>

                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => openEditComboForm(p.id)}
                    style={[
                      styles.iconActionBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Pencil size={14} color={colors.ink} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      onDeleteCombo(p.id);
                      onToast(`Combo "${p.name}" eliminado`);
                    }}
                    style={[
                      styles.iconActionBtn,
                      {
                        borderColor: colors.dangerBorder,
                        backgroundColor: colors.dangerSoft,
                      },
                    ]}>
                    <Trash2 size={14} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionCount: {
    fontSize: 13,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
  },
  flex1: {
    flex: 1,
  },
  flex2: {
    flex: 1.7,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  uploadBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: 999,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#181B1F',
  },
  hairline: {
    height: 1,
  },
  slotsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  addSlotText: {
    fontSize: 12,
    fontWeight: '800',
  },
  slotCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  slotTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 16,
    fontWeight: '800',
  },
  qtyLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  trashBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  switchLabel: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  selectedOptionsList: {
    gap: 6,
  },
  selectedOptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  selectedOptLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  deltaInput: {
    width: 72,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  defaultPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  defaultPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  formFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  listStack: {
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  comboCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  comboInfo: {
    flex: 1,
    gap: 3,
  },
  comboName: {
    fontSize: 15,
    fontWeight: '800',
  },
  comboMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalRoot: {
    flex: 1,
  },
  modalBackdropCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    overflow: 'hidden',
  },
  modalSheetFull: {
    flex: 1,
  },
  modalSheetCard: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '90%',
    borderRadius: 18,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 12,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
});
