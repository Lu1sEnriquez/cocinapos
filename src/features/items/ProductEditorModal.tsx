import { Image } from 'expo-image';
import { Check, ImagePlus, Package, Plus, Trash2, X } from 'lucide-react-native';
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
import type {
  ProductTileForm,
  TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import { formatBpsPercent } from '@/domain/pricing/channelFees';
import {
  buildProductTaxRuleTogglePatch,
  getProductTaxRuleStatus,
  type TaxChargeRule,
} from '@/domain/pricing/taxCharges';
import type { PricingType } from '@/domain/types';
import { TileShapeGraphic } from '@/features/pos/TileShapeGraphic';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { NumericKeyboardAccessory } from '@/ui/NumericKeyboardAccessory';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { pickImageAsDataUri } from '@/utils/imagePicker';
import { resolveProductImageSource } from '@/utils/productImage';

const PRODUCT_PRICE_ACCESSORY_ID = 'cocina-product-price-kb-done';

const TILE_FORM_OPTIONS: { id: ProductTileForm; label: string }[] = [
  { id: 'SQUARE', label: 'Cuadrado' },
  { id: 'CIRCLE', label: 'Círculo' },
  { id: 'HEXAGON', label: 'Hexágono' },
  { id: 'STAR', label: 'Estrella' },
];

interface ProductEditorModalProps {
  visible: boolean;
  productId: string | null;
  catalog: TaqueriaCatalogSnapshot;
  tileSwatches: readonly string[];
  taxChargeRules: readonly TaxChargeRule[];
  onClose: () => void;
  onAddProduct: (input: {
    name: string;
    priceCents: number;
    pricingType?: PricingType;
    categoryId: string | null;
    stationId: string | null;
    skipKitchen?: boolean;
    tileColor: string;
    tileForm?: ProductTileForm;
    imageUrl: string | null;
    attachedModifierGroupIds?: string[];
  }) => void;
  onUpdateProduct: (
    productId: string,
    patch: {
      name?: string;
      categoryId?: string | null;
      tileColor?: string;
      tileForm?: ProductTileForm;
      imageUrl?: string | null;
      defaultPriceCents?: number;
      pricingType?: PricingType;
      stationId?: string | null;
      attachedModifierGroupIds?: string[];
    }
  ) => void;
  onAddVariant: (
    productId: string,
    input: { option1Value: string; priceCents: number }
  ) => void;
  onUpdateVariant: (
    variantId: string,
    patch: { option1Value?: string | null; priceCents?: number }
  ) => void;
  onDeleteVariant: (variantId: string) => void;
  onUpdateTaxChargeRule: (
    ruleId: string,
    patch: Partial<Omit<TaxChargeRule, 'id'>>
  ) => void;
  onToast: (message: string) => void;
}

function ProductEditorForm({
  productId,
  catalog,
  tileSwatches,
  taxChargeRules,
  onClose,
  onAddProduct,
  onUpdateProduct,
  onAddVariant,
  onUpdateVariant,
  onDeleteVariant,
  onUpdateTaxChargeRule,
  onToast,
}: Omit<ProductEditorModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const existingMeta = useMemo(
    () => (productId ? catalog.products.find((p) => p.product.id === productId) ?? null : null),
    [catalog.products, productId]
  );
  const existingProduct = existingMeta?.product ?? null;
  const prodVariants = useMemo(
    () =>
      existingProduct
        ? catalog.variants.filter((v) => v.productId === existingProduct.id)
        : [],
    [catalog.variants, existingProduct]
  );
  const defaultVar = useMemo(
    () => prodVariants.find((v) => v.isDefault) ?? prodVariants[0] ?? null,
    [prodVariants]
  );
  const initialOverride = useMemo(
    () =>
      defaultVar
        ? catalog.overrides.find(
            (o) => o.variantId === defaultVar.id && o.diningOptionId === null
          ) ?? null
        : null,
    [catalog.overrides, defaultVar]
  );

  const [name, setName] = useState(existingProduct?.name ?? '');
  const [priceInput, setPriceInput] = useState(() =>
    defaultVar ? (defaultVar.defaultPriceCents / 100).toFixed(2) : ''
  );
  const [variablePrice, setVariablePrice] = useState(
    () => defaultVar?.pricingType === 'VARIABLE'
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    () => existingProduct?.categoryId ?? catalog.categories[0]?.id ?? null
  );
  const [stationId, setStationId] = useState<string | null>(() => {
    if (existingProduct) {
      return initialOverride ? initialOverride.stationId : catalog.stations[0]?.id ?? null;
    }
    return catalog.stations[0]?.id ?? null;
  });
  const [tileColor, setTileColor] = useState(
    () => existingMeta?.tileColor ?? tileSwatches[0] ?? '#E7F2F5'
  );
  const [tileForm, setTileForm] = useState<ProductTileForm>(
    () => existingMeta?.tileForm ?? 'SQUARE'
  );
  const [imageUrl, setImageUrl] = useState(existingMeta?.imageUrl ?? '');
  const [modGroupIds, setModGroupIds] = useState<string[]>(() =>
    existingProduct
      ? catalog.productModifierGroups
          .filter((l) => l.productId === existingProduct.id)
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((l) => l.modifierGroupId)
      : []
  );

  const [newVarLabel, setNewVarLabel] = useState('');
  const [newVarPrice, setNewVarPrice] = useState('');

  // Identify groups that are purely conditional sub-groups (triggered by another modifier)
  const triggeredGroupIds = useMemo(
    () =>
      new Set(
        catalog.modifiers
          .map((m) => m.triggersGroupId)
          .filter((id): id is string => Boolean(id))
      ),
    [catalog.modifiers]
  );

  const handlePickPhoto = async () => {
    try {
      const dataUri = await pickImageAsDataUri([1, 1], { quality: 0.72 });
      if (dataUri) {
        setImageUrl(dataUri);
        onToast('Foto cargada');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const toggleModGroup = (gid: string) => {
    setModGroupIds((prev) =>
      prev.includes(gid) ? prev.filter((id) => id !== gid) : [...prev, gid]
    );
  };

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onToast('Escribe el nombre del producto');
      return;
    }
    const parsed = Number.parseFloat(priceInput.replace(',', '.'));
    const priceCents =
      variablePrice
        ? 0
        : Number.isFinite(parsed) && parsed >= 0
          ? Math.round(parsed * 100)
          : 0;
    if (!variablePrice && (!Number.isFinite(parsed) || parsed < 0)) {
      onToast('Ingresa un precio válido');
      return;
    }

    if (existingProduct) {
      onUpdateProduct(existingProduct.id, {
        name: trimmed,
        categoryId,
        tileColor,
        tileForm,
        imageUrl: imageUrl.trim() || null,
        defaultPriceCents: priceCents,
        pricingType: variablePrice ? 'VARIABLE' : 'FIXED',
        stationId: existingProduct.productType === 'COMBO' ? null : stationId,
        attachedModifierGroupIds: modGroupIds,
      });
      onToast('Producto actualizado');
      onClose();
      return;
    }

    onAddProduct({
      name: trimmed,
      priceCents,
      pricingType: variablePrice ? 'VARIABLE' : 'FIXED',
      categoryId,
      stationId,
      skipKitchen: stationId === null,
      tileColor,
      tileForm,
      imageUrl: imageUrl.trim() || null,
      attachedModifierGroupIds: modGroupIds,
    });
    onToast('Producto creado');
    onClose();
  };

  const content = (
    <View
      style={[
        styles.sheet,
        isFullScreen
          ? [styles.sheetFull, { backgroundColor: colors.canvas }]
          : [
              styles.sheetCard,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ],
      ]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.headerTitleRow}>
          <Package size={18} color={colors.primary} />
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            {existingProduct ? 'Editar producto' : 'Nuevo producto'}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
          <X size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {/* Basic Info + Photo */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.photoRow}>
            <View
              style={[
                styles.photoPreview,
                {
                  backgroundColor: imageUrl ? '#FFFFFF' : tileColor,
                  borderColor: colors.borderStrong,
                },
              ]}>
              {imageUrl ? (
                <Image
                  source={resolveProductImageSource(imageUrl)}
                  style={styles.fillImg}
                  contentFit="cover"
                />
              ) : (
                <TileShapeGraphic form={tileForm} color={colors.primary} size={34} />
              )}
            </View>
            <View style={styles.photoActions}>
              <Pressable
                onPress={() => void handlePickPhoto()}
                style={[
                  styles.actionChip,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <ImagePlus size={15} color={colors.primary} />
                <Text style={[styles.actionChipText, { color: colors.primary }]}>
                  {imageUrl ? 'Cambiar foto' : 'Subir fotografía'}
                </Text>
              </Pressable>
              {imageUrl ? (
                <Pressable
                  onPress={() => setImageUrl('')}
                  style={[
                    styles.actionChip,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.actionChipText, { color: colors.danger }]}>
                    Quitar foto
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <Text style={[styles.label, { color: colors.ink }]}>Nombre del producto</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Ej. Burro Tradicional, Agua de Horchata..."
            placeholderTextColor={colors.inkMuted}
            returnKeyType="done"
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchInfo}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Precio variable (pedir al vender)
              </Text>
              <Text style={[styles.subText, { color: colors.inkSecondary }]}>
                Ideal para envío a domicilio o ventas por peso
              </Text>
            </View>
            <Switch
              value={variablePrice}
              onValueChange={setVariablePrice}
              color={colors.primary}
            />
          </View>

          {!variablePrice ? (
            <>
              <Text style={[styles.label, { color: colors.ink }]}>Precio base ($)</Text>
              <TextInput
                value={priceInput}
                onChangeText={setPriceInput}
                placeholder="0.00"
                placeholderTextColor={colors.inkMuted}
                keyboardType="decimal-pad"
                inputAccessoryViewID={PRODUCT_PRICE_ACCESSORY_ID}
                style={[
                  styles.input,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
            </>
          ) : null}

          <Text style={[styles.label, { color: colors.ink }]}>Categoría</Text>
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
                      backgroundColor: active ? colors.primarySoft : colors.surfaceSubtle,
                    },
                  ]}>
                  <View style={[styles.catDot, { backgroundColor: cat.color }]} />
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

          {existingProduct?.productType !== 'COMBO' ? (
            <>
              <Text style={[styles.label, { color: colors.ink }]}>
                Estación / grupo de cocina
              </Text>
              <View style={styles.chipsWrap}>
                <Pressable
                  onPress={() => setStationId(null)}
                  style={[
                    styles.chip,
                    {
                      borderColor: stationId === null ? colors.primary : colors.borderStrong,
                      backgroundColor:
                        stationId === null ? colors.primarySoft : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: stationId === null ? colors.primary : colors.ink },
                    ]}>
                    Sin cocina
                  </Text>
                </Pressable>
                {catalog.stations.map((st) => {
                  const active = stationId === st.id;
                  return (
                    <Pressable
                      key={st.id}
                      onPress={() => setStationId(st.id)}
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
                        {st.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>

        {/* Variants (when editing single product) */}
        {existingProduct && existingProduct.productType !== 'COMBO' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Variantes / tamaños ({prodVariants.length})
            </Text>
            {prodVariants.map((v) => (
              <View
                key={v.id}
                style={[
                  styles.variantRow,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <View style={styles.variantInfo}>
                  <Text style={[styles.variantName, { color: colors.ink }]}>
                    {v.option1Value ?? 'Base / Estándar'}
                    {v.isDefault ? ' (Principal)' : ''}
                  </Text>
                  <Text style={[styles.subText, { color: colors.inkSecondary }]}>
                    {v.pricingType === 'VARIABLE'
                      ? 'Precio variable'
                      : formatCurrencyCents(v.defaultPriceCents)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    onUpdateVariant(v.id, {
                      priceCents: v.defaultPriceCents + 500,
                    });
                    onToast('+$5.00 aplicado');
                  }}
                  style={[
                    styles.tinyBtn,
                    { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                  ]}>
                  <Text style={[styles.chipText, { color: colors.primary }]}>+$5</Text>
                </Pressable>
                {prodVariants.length > 1 ? (
                  <Pressable
                    onPress={() => {
                      onDeleteVariant(v.id);
                      onToast('Variante eliminada');
                    }}
                    style={[
                      styles.iconDeleteBtn,
                      { backgroundColor: colors.dangerSoft },
                    ]}>
                    <Trash2 size={14} color={colors.danger} />
                  </Pressable>
                ) : null}
              </View>
            ))}

            <View style={styles.inlineRow}>
              <TextInput
                value={newVarLabel}
                onChangeText={setNewVarLabel}
                placeholder="Ej. Litro 1L, Sazonadas..."
                placeholderTextColor={colors.inkMuted}
                returnKeyType="done"
                style={[
                  styles.input,
                  styles.flexInput,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
              <TextInput
                value={newVarPrice}
                onChangeText={setNewVarPrice}
                placeholder="$0.00"
                placeholderTextColor={colors.inkMuted}
                keyboardType="decimal-pad"
                inputAccessoryViewID={PRODUCT_PRICE_ACCESSORY_ID}
                style={[
                  styles.input,
                  styles.priceInput,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
              <Pressable
                onPress={() => {
                  const parsed = Number.parseFloat(newVarPrice.replace(',', '.'));
                  if (!newVarLabel.trim() || !Number.isFinite(parsed) || parsed < 0) {
                    onToast('Escribe nombre y precio de la variante');
                    return;
                  }
                  onAddVariant(existingProduct.id, {
                    option1Value: newVarLabel.trim(),
                    priceCents: Math.round(parsed * 100),
                  });
                  setNewVarLabel('');
                  setNewVarPrice('');
                  onToast('Variante agregada');
                }}
                style={[styles.addVarBtn, { backgroundColor: colors.primary }]}>
                <Plus size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Attached Modifiers */}
        {existingProduct?.productType !== 'COMBO' && catalog.modifierGroups.length > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Modificadores asignados
            </Text>
            <View style={styles.chipsWrap}>
              {catalog.modifierGroups.map((g) => {
                const checked = modGroupIds.includes(g.id);
                const isSubGroup = triggeredGroupIds.has(g.id);
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => toggleModGroup(g.id)}
                    style={[
                      styles.chip,
                      {
                        borderColor: checked ? colors.primary : colors.borderStrong,
                        backgroundColor: checked ? colors.primarySoft : colors.surfaceSubtle,
                      },
                    ]}>
                    <View
                      style={[
                        styles.tinyCheck,
                        {
                          borderColor: checked ? colors.primary : colors.borderStrong,
                          backgroundColor: checked ? colors.primary : colors.surface,
                        },
                      ]}>
                      {checked ? <Check size={10} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                    <Text
                      style={[
                        styles.chipText,
                        { color: checked ? colors.primary : colors.ink },
                      ]}>
                      {g.name}
                      {isSubGroup ? ' (Subgrupo)' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Taxes & Commissions per product */}
        {existingProduct && taxChargeRules.length > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Impuestos y comisiones
            </Text>
            {taxChargeRules.map((rule) => {
              const status = getProductTaxRuleStatus(
                rule,
                existingProduct.id,
                categoryId
              );
              return (
                <View
                  key={rule.id}
                  style={[styles.switchRow, !status.canToggle && { opacity: 0.55 }]}>
                  <View style={styles.switchInfo}>
                    <Text style={[styles.label, { color: colors.ink }]}>
                      {rule.name} ({formatBpsPercent(rule.rateBps)})
                    </Text>
                    <Text style={[styles.subText, { color: colors.inkSecondary }]}>
                      {status.reason}
                    </Text>
                  </View>
                  <Switch
                    value={status.enabled}
                    disabled={!status.canToggle}
                    onValueChange={(nextEnabled) => {
                      onUpdateTaxChargeRule(
                        rule.id,
                        buildProductTaxRuleTogglePatch(
                          rule,
                          existingProduct.id,
                          nextEnabled
                        )
                      );
                    }}
                    color={colors.primary}
                  />
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Appearance without photo */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Apariencia sin foto (color y figura)
          </Text>
          <View style={styles.swatchRow}>
            {tileSwatches.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setTileColor(hex)}
                style={[
                  styles.colorDot,
                  { backgroundColor: hex, borderColor: colors.borderStrong },
                  tileColor === hex && {
                    borderWidth: 3,
                    borderColor: colors.primary,
                  },
                ]}
              />
            ))}
          </View>
          <View style={styles.chipsWrap}>
            {TILE_FORM_OPTIONS.map((opt) => {
              const active = tileForm === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setTileForm(opt.id)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active ? colors.primarySoft : colors.surfaceSubtle,
                    },
                  ]}>
                  <TileShapeGraphic
                    form={opt.id}
                    color={active ? colors.primary : colors.inkSecondary}
                    size={16}
                  />
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.primary : colors.ink },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <Pressable
          onPress={onClose}
          style={[
            styles.cancelBtn,
            { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={handleSubmit}
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
          <Check size={16} color="#FFFFFF" />
          <Text style={styles.saveText}>
            {existingProduct ? 'Guardar cambios' : 'Crear producto'}
          </Text>
        </Pressable>
      </View>
    </View>
  );

  if (isFullScreen) {
    return (
      <ModalSafeAreaView style={[styles.fullRoot, { backgroundColor: colors.surface }]}>
        <KeyboardAvoidingView
          style={styles.fullRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {content}
        </KeyboardAvoidingView>
        <NumericKeyboardAccessory nativeID={PRODUCT_PRICE_ACCESSORY_ID} />
      </ModalSafeAreaView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {content}
      <NumericKeyboardAccessory nativeID={PRODUCT_PRICE_ACCESSORY_ID} />
    </KeyboardAvoidingView>
  );
}

export function ProductEditorModal(props: ProductEditorModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!props.visible) return null;
  return (
    <Modal
      visible={props.visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={props.onClose}>
      <ProductEditorForm
        key={props.productId ?? 'new-product'}
        productId={props.productId}
        catalog={props.catalog}
        tileSwatches={props.tileSwatches}
        taxChargeRules={props.taxChargeRules}
        onClose={props.onClose}
        onAddProduct={props.onAddProduct}
        onUpdateProduct={props.onUpdateProduct}
        onAddVariant={props.onAddVariant}
        onUpdateVariant={props.onUpdateVariant}
        onDeleteVariant={props.onDeleteVariant}
        onUpdateTaxChargeRule={props.onUpdateTaxChargeRule}
        onToast={props.onToast}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: { overflow: 'hidden' },
  sheetFull: { flex: 1 },
  sheetCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '90%',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 11,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  subText: {
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  photoPreview: {
    width: 72,
    height: 72,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  photoActions: {
    flex: 1,
    gap: 8,
    alignItems: 'flex-start',
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  tinyCheck: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  variantInfo: {
    flex: 1,
    gap: 2,
  },
  variantName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  tinyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  iconDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  priceInput: {
    width: 92,
  },
  addVarBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
