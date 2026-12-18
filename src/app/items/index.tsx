import { Image } from 'expo-image';
import { resolveProductImageSource } from '@/utils/productImage';
import { router } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ImagePlus,
  Layers,
  Package,
  Plus,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ProductTileForm } from '@/data/seed/taqueriaSeed';
import { formatBpsPercent } from '@/domain/pricing/channelFees';
import {
  buildProductTaxRuleTogglePatch,
  getProductTaxRuleStatus,
} from '@/domain/pricing/taxCharges';
import { ComboCatalogPanel } from '@/features/items/ComboCatalogPanel';
import { MODIFIER_ICON_OPTIONS } from '@/features/pos/ModifierSelectorPanel';
import { TileShapeGraphic } from '@/features/pos/TileShapeGraphic';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { pickImageAsDataUri } from '@/utils/imagePicker';

type ItemsTab = 'PRODUCTS' | 'COMBOS' | 'CATEGORIES' | 'MODIFIERS';

const CATEGORY_SWATCHES = [
  '#0F4C5C',
  '#256D43',
  '#1E4B8F',
  '#A84323',
  '#B45309',
  '#475569',
  '#7C3AED',
];

const TILE_SWATCHES = [
  '#C62828',
  '#E65100',
  '#1565C0',
  '#6A1B9A',
  '#2E7D32',
  '#0F4C5C',
  '#E7F2F5',
  '#F6ECE4',
];

const TILE_FORM_OPTIONS: { id: ProductTileForm; label: string }[] = [
  { id: 'SQUARE', label: 'Cuadrado' },
  { id: 'CIRCLE', label: 'Círculo' },
  { id: 'HEXAGON', label: 'Hexágono' },
  { id: 'STAR', label: 'Estrella' },
];

export default function ItemsCatalogScreen() {
  const { colors } = useAppTheme();
  const {
    isReady,
    catalog,
    bootstrap,
    addCategory,
    updateCategory,
    addProduct,
    updateProductAppearance,
    saveComboProduct,
    deleteComboProduct,
    addVariant,
    updateVariant,
    deleteVariant,
    addModifierGroup,
    updateModifierGroup,
    deleteModifierGroup,
    addModifier,
    updateModifier,
    deleteModifier,
    taxChargeRules,
    updateTaxChargeRule,
  } = usePosStore();

  const [activeTab, setActiveTab] = useState<ItemsTab>('PRODUCTS');
  const [toast, setToast] = useState<string | null>(null);

  // Create product form
  const [showNewProdForm, setShowNewProdForm] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdVariablePrice, setNewProdVariablePrice] = useState(false);
  const [newProdSkipKitchen, setNewProdSkipKitchen] = useState(false);
  const [newProdCatId, setNewProdCatId] = useState<string | null>(null);
  const [newProdStationId, setNewProdStationId] = useState<string | null>(null);
  const [newProdImageUrl, setNewProdImageUrl] = useState('');
  const [newProdTileColor, setNewProdTileColor] = useState(TILE_SWATCHES[0]);
  const [newProdTileForm, setNewProdTileForm] = useState<ProductTileForm>('SQUARE');
  const [newProdModGroupIds, setNewProdModGroupIds] = useState<string[]>([]);

  // Edit product form
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodNameInput, setProdNameInput] = useState('');
  const [prodPriceInput, setProdPriceInput] = useState('');
  const [prodVariablePrice, setProdVariablePrice] = useState(false);
  const [prodStationId, setProdStationId] = useState<string | null>(null);
  const [prodCatId, setProdCatId] = useState<string | null>(null);
  const [prodTileColor, setProdTileColor] = useState(TILE_SWATCHES[0]);
  const [prodTileForm, setProdTileForm] = useState<ProductTileForm>('SQUARE');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodModGroupIds, setProdModGroupIds] = useState<string[]>([]);
  const [newVariantLabel, setNewVariantLabel] = useState('');
  const [newVariantPrice, setNewVariantPrice] = useState('');

  // Categories state
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_SWATCHES[0]);
  const [newCatImageUrl, setNewCatImageUrl] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatColor, setEditingCatColor] = useState(CATEGORY_SWATCHES[0]);
  const [editingCatImageUrl, setEditingCatImageUrl] = useState('');

  // Modifier groups state
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupRequired, setNewGroupRequired] = useState(false);
  const [newGroupMulti, setNewGroupMulti] = useState(true);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [newModName, setNewModName] = useState('');
  const [newModPrice, setNewModPrice] = useState('');
  const [newModDefault, setNewModDefault] = useState(false);
  const [newModAllergy, setNewModAllergy] = useState(false);
  const [newModIcon, setNewModIcon] = useState<string>('auto');
  const [newModImageUrl, setNewModImageUrl] = useState('');
  const [newModTriggersGroupId, setNewModTriggersGroupId] = useState<string | null>(null);
  const [editingTriggerModId, setEditingTriggerModId] = useState<string | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const handleGoBack = () => {
    router.replace('/pos');
  };

  const handleUploadPhoto = async (onSuccess: (uri: string) => void) => {
    try {
      const uri = await pickImageAsDataUri([1, 1]);
      if (uri) {
        onSuccess(uri);
        setToast('Fotografía cargada');
      }
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'No se pudo cargar la fotografía.'
      );
    }
  };

  const startEditProduct = (productId: string) => {
    const meta = catalog.products.find((p) => p.product.id === productId);
    const defaultVar = catalog.variants.find(
      (v) => v.productId === productId && v.isDefault
    );
    const defaultOverride = defaultVar
      ? catalog.overrides.find(
          (o) => o.variantId === defaultVar.id && o.diningOptionId === null
        )
      : undefined;
    if (!meta) return;
    setEditingProdId(productId);
    setProdNameInput(meta.product.name);
    setProdPriceInput(((defaultVar?.defaultPriceCents ?? 0) / 100).toFixed(2));
    setProdVariablePrice(defaultVar?.pricingType === 'VARIABLE');
    setProdStationId(defaultOverride?.stationId ?? null);
    setProdCatId(meta.product.categoryId);
    setProdTileColor(meta.tileColor);
    setProdTileForm(meta.tileForm ?? 'SQUARE');
    setProdImageUrl(meta.imageUrl ?? '');
    setProdModGroupIds(
      catalog.productModifierGroups
        .filter((l) => l.productId === productId)
        .map((l) => l.modifierGroupId)
    );
    setNewVariantLabel('');
    setNewVariantPrice('');
  };

  const saveEditProduct = () => {
    if (!editingProdId) return;
    const parsedPrice = Number.parseFloat(prodPriceInput.replace(',', '.'));
    const priceCents =
      Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Math.round(parsedPrice * 100)
        : 0;

    updateProductAppearance(editingProdId, {
      name: prodNameInput,
      categoryId: prodCatId,
      tileColor: prodTileColor,
      tileForm: prodTileForm,
      imageUrl: prodImageUrl.trim() || null,
      defaultPriceCents: priceCents,
      pricingType: prodVariablePrice ? 'VARIABLE' : 'FIXED',
      stationId: prodStationId,
      attachedModifierGroupIds: prodModGroupIds,
    });
    setEditingProdId(null);
    setToast('Artículo actualizado');
  };

  const toggleGroupSelection = (
    list: string[],
    setList: (next: string[]) => void,
    groupId: string
  ) => {
    setList(
      list.includes(groupId)
        ? list.filter((id) => id !== groupId)
        : [...list, groupId]
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable onPress={handleGoBack} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={19} color="#FFFFFF" />
          <Text style={styles.backText}>Ventas</Text>
        </Pressable>
        <Text style={styles.topTitle}>Artículos y catálogo</Text>
        <Pressable
          onPress={() => router.push('/admin')}
          style={styles.backBtn}
          hitSlop={8}>
          <Text style={styles.backText}>Tienda</Text>
        </Pressable>
      </View>

      {/* Equal-width non-truncating tabs */}
      <View
        style={[
          styles.tabBar,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        {(
          [
            { id: 'PRODUCTS', label: 'Productos', icon: Package },
            { id: 'COMBOS', label: 'Combos', icon: Layers },
            { id: 'CATEGORIES', label: 'Categorías', icon: Tag },
            { id: 'MODIFIERS', label: 'Modificadores', icon: SlidersHorizontal },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[
                styles.tabBtn,
                active && { borderBottomColor: colors.primary },
              ]}>
              <Icon
                size={15}
                color={active ? colors.primary : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.tabText,
                  { color: active ? colors.primary : colors.inkSecondary },
                ]}
                numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {activeTab === 'PRODUCTS' ? (
          <View style={styles.sectionStack}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={[styles.sectionHeading, { color: colors.ink }]}>
                  Productos y variantes ({catalog.products.length})
                </Text>
                <Text style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Sube fotografía real, configura variantes y vincula modificadores
                </Text>
              </View>
              <Pressable
                onPress={() => setShowNewProdForm((v) => !v)}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                {showNewProdForm ? (
                  <X size={16} color="#FFFFFF" />
                ) : (
                  <Plus size={16} color="#FFFFFF" />
                )}
                <Text style={styles.primaryBtnText}>
                  {showNewProdForm ? 'Cerrar' : 'Nuevo producto'}
                </Text>
              </Pressable>
            </View>

            {!catalog.products.some((p) =>
              p.product.name.trim().toLowerCase().includes('envío') ||
              p.product.name.trim().toLowerCase().includes('envio')
            ) ? (
              <Pressable
                onPress={() => {
                  addProduct({
                    name: 'Envío a domicilio',
                    priceCents: 0,
                    pricingType: 'VARIABLE',
                    categoryId: catalog.categories[0]?.id ?? null,
                    stationId: null,
                    skipKitchen: true,
                    tileColor: '#0F4C5C',
                    imageUrl: null,
                  });
                  setToast('"Envío a domicilio" (precio variable, sin cocina) creado');
                }}
                style={[
                  styles.uploadBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                    alignSelf: 'flex-start',
                  },
                ]}>
                <Plus size={15} color={colors.primary} />
                <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                  {'Crear rápido: "Envío a domicilio" (precio variable, sin cocina)'}
                </Text>
              </Pressable>
            ) : null}

            {showNewProdForm ? (
              <View
                style={[
                  styles.panel,
                  { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
                ]}>
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  Crear nuevo producto
                </Text>

                {/* Photo upload row */}
                <View style={styles.photoUploadRow}>
                  <View
                    style={[
                      styles.photoPreviewBox,
                      {
                        backgroundColor: newProdTileColor,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    {newProdImageUrl ? (
                      <Image
                        source={resolveProductImageSource(newProdImageUrl)}
                        style={styles.fillImg}
                        contentFit="cover"
                      />
                    ) : (
                      <ImagePlus size={24} color={colors.inkMuted} />
                    )}
                  </View>

                  <View style={styles.photoUploadActions}>
                    <Pressable
                      onPress={() => void handleUploadPhoto(setNewProdImageUrl)}
                      style={[
                        styles.uploadBtn,
                        {
                          backgroundColor: colors.primarySoft,
                          borderColor: colors.primaryBorder,
                        },
                      ]}>
                      <ImagePlus size={15} color={colors.primary} />
                      <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                        Subir fotografía
                      </Text>
                    </Pressable>
                    {newProdImageUrl ? (
                      <Pressable
                        onPress={() => setNewProdImageUrl('')}
                        style={[
                          styles.outlineBtn,
                          { borderColor: colors.borderStrong },
                        ]}>
                        <Text style={[styles.outlineBtnText, { color: colors.danger }]}>
                          Quitar foto
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                <View style={styles.inlineForm}>
                  <TextInput
                    value={newProdName}
                    onChangeText={setNewProdName}
                    placeholder="Nombre del producto (ej. Quesabirria)"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      styles.flexInput,
                      { borderColor: colors.borderStrong, color: colors.ink },
                    ]}
                  />
                  <TextInput
                    value={newProdPrice}
                    onChangeText={setNewProdPrice}
                    placeholder={newProdVariablePrice ? 'Sugerido ($)' : 'Precio ($)'}
                    placeholderTextColor={colors.inkMuted}
                    keyboardType="decimal-pad"
                    style={[
                      styles.input,
                      styles.priceInput,
                      { borderColor: colors.borderStrong, color: colors.ink },
                    ]}
                  />
                </View>

                <View style={styles.switchRowInline}>
                  <View style={styles.flexInput}>
                    <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                      Precio variable (capturar al cobrar)
                    </Text>
                    <Text style={[styles.sectionSub, { color: colors.inkMuted }]}>
                      Ideal para envío a domicilio, carne por kilo o cargos manuales
                    </Text>
                  </View>
                  <Switch
                    value={newProdVariablePrice}
                    onValueChange={setNewProdVariablePrice}
                    color={colors.primary}
                  />
                </View>

                <TextInput
                  value={newProdImageUrl}
                  onChangeText={setNewProdImageUrl}
                  placeholder="O pega URL de imagen (opcional)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />

                <Text style={[styles.fieldLabel, { color: colors.ink }]}>Categoría</Text>
                <View style={styles.chipsWrap}>
                  {catalog.categories.map((c) => {
                    const active = (newProdCatId ?? catalog.categories[0]?.id) === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setNewProdCatId(c.id)}
                        style={[
                          styles.miniChip,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active ? colors.primarySoft : colors.surface,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.miniChipText,
                            { color: active ? colors.primary : colors.inkSecondary },
                          ]}>
                          {c.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Estación de cocina
                </Text>
                <View style={styles.chipsWrap}>
                  {catalog.stations.map((st) => {
                    const active =
                      !newProdSkipKitchen &&
                      (newProdStationId ?? catalog.stations[0]?.id) === st.id;
                    return (
                      <Pressable
                        key={st.id}
                        onPress={() => {
                          setNewProdSkipKitchen(false);
                          setNewProdStationId(st.id);
                        }}
                        style={[
                          styles.miniChip,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active ? colors.primarySoft : colors.surface,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.miniChipText,
                            { color: active ? colors.primary : colors.inkSecondary },
                          ]}>
                          {st.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => {
                      setNewProdSkipKitchen(true);
                      setNewProdStationId(null);
                    }}
                    style={[
                      styles.miniChip,
                      {
                        borderColor: newProdSkipKitchen
                          ? colors.primary
                          : colors.borderStrong,
                        backgroundColor: newProdSkipKitchen
                          ? colors.primarySoft
                          : colors.surface,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.miniChipText,
                        {
                          color: newProdSkipKitchen
                            ? colors.primary
                            : colors.inkSecondary,
                        },
                      ]}>
                      Sin cocina (no sale en KDS)
                    </Text>
                  </Pressable>
                </View>

                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Modificadores aplicados (opcional)
                </Text>
                <View style={styles.chipsWrap}>
                  {catalog.modifierGroups.map((g) => {
                    const checked = newProdModGroupIds.includes(g.id);
                    return (
                      <Pressable
                        key={g.id}
                        onPress={() =>
                          toggleGroupSelection(
                            newProdModGroupIds,
                            setNewProdModGroupIds,
                            g.id
                          )
                        }
                        style={[
                          styles.checkChip,
                          {
                            borderColor: checked ? colors.primary : colors.borderStrong,
                            backgroundColor: checked
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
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
                            styles.miniChipText,
                            { color: checked ? colors.primary : colors.ink },
                          ]}>
                          {g.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Color de tarjeta sin foto
                </Text>
                <View style={styles.swatchRow}>
                  {TILE_SWATCHES.map((hex) => (
                    <Pressable
                      key={hex}
                      onPress={() => setNewProdTileColor(hex)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: hex, borderColor: colors.borderStrong },
                        newProdTileColor === hex && styles.colorDotSelected,
                      ]}
                    />
                  ))}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Figura de tarjeta sin foto
                </Text>
                <View style={styles.shapeRow}>
                  {TILE_FORM_OPTIONS.map((opt) => {
                    const active = newProdTileForm === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setNewProdTileForm(opt.id)}
                        style={[
                          styles.shapeBtn,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <TileShapeGraphic
                          form={opt.id}
                          color={newProdTileColor}
                          size={22}
                        />
                        <Text
                          style={[
                            styles.shapeBtnText,
                            { color: active ? colors.primary : colors.inkSecondary },
                          ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.editActions}>
                  <Pressable
                    onPress={() => setShowNewProdForm(false)}
                    style={styles.cancelSmallBtn}>
                    <Text style={{ color: colors.inkSecondary, fontWeight: '700' }}>
                      Cancelar
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const trimmed = newProdName.trim();
                      const parsed = Number.parseFloat(newProdPrice.replace(',', '.'));
                      if (!trimmed) {
                        setToast('Escribe el nombre del producto');
                        return;
                      }
                      if (
                        !newProdVariablePrice &&
                        (!Number.isFinite(parsed) || parsed < 0)
                      ) {
                        setToast('Escribe un precio válido');
                        return;
                      }
                      const safePriceCents =
                        Number.isFinite(parsed) && parsed > 0
                          ? Math.round(parsed * 100)
                          : 0;
                      addProduct({
                        name: trimmed,
                        priceCents: safePriceCents,
                        pricingType: newProdVariablePrice ? 'VARIABLE' : 'FIXED',
                        categoryId: newProdCatId ?? catalog.categories[0]?.id ?? null,
                        stationId: newProdSkipKitchen
                          ? null
                          : (newProdStationId ?? catalog.stations[0]?.id ?? null),
                        skipKitchen: newProdSkipKitchen,
                        tileColor: newProdTileColor,
                        tileForm: newProdTileForm,
                        imageUrl: newProdImageUrl.trim() || null,
                        attachedModifierGroupIds: newProdModGroupIds,
                      });
                      setNewProdName('');
                      setNewProdPrice('');
                      setNewProdVariablePrice(false);
                      setNewProdSkipKitchen(false);
                      setNewProdImageUrl('');
                      setNewProdModGroupIds([]);
                      setShowNewProdForm(false);
                      setToast(`"${trimmed}" agregado al catálogo`);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Guardar producto</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              {catalog.products.map((meta) => {
                const p = meta.product;
                const prodVariants = catalog.variants.filter((v) => v.productId === p.id);
                const defaultVar =
                  prodVariants.find((v) => v.isDefault) ?? prodVariants[0];
                const catName =
                  catalog.categories.find((c) => c.id === p.categoryId)?.name ??
                  'Sin categoría';
                const linkedModsCount = catalog.productModifierGroups.filter(
                  (l) => l.productId === p.id
                ).length;
                const isEditing = editingProdId === p.id;

                return (
                  <View
                    key={p.id}
                    style={[
                      styles.prodCard,
                      {
                        borderColor: isEditing ? colors.primary : colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    {isEditing ? (
                      <View style={styles.prodEditForm}>
                        <View style={styles.photoUploadRow}>
                          <View
                            style={[
                              styles.photoPreviewBox,
                              {
                                backgroundColor: prodTileColor,
                                borderColor: colors.borderStrong,
                              },
                            ]}>
                            {prodImageUrl ? (
                              <Image
                                source={resolveProductImageSource(prodImageUrl)}
                                style={styles.fillImg}
                                contentFit="cover"
                              />
                            ) : (
                              <ImagePlus size={22} color={colors.inkMuted} />
                            )}
                          </View>
                          <View style={styles.photoUploadActions}>
                            <Pressable
                              onPress={() => void handleUploadPhoto(setProdImageUrl)}
                              style={[
                                styles.uploadBtn,
                                {
                                  backgroundColor: colors.primarySoft,
                                  borderColor: colors.primaryBorder,
                                },
                              ]}>
                              <ImagePlus size={15} color={colors.primary} />
                              <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                                Subir fotografía
                              </Text>
                            </Pressable>
                            {prodImageUrl ? (
                              <Pressable
                                onPress={() => setProdImageUrl('')}
                                style={[
                                  styles.outlineBtn,
                                  { borderColor: colors.borderStrong },
                                ]}>
                                <Text
                                  style={[styles.outlineBtnText, { color: colors.danger }]}>
                                  Quitar foto
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.inlineForm}>
                          <TextInput
                            value={prodNameInput}
                            onChangeText={setProdNameInput}
                            placeholder="Nombre"
                            placeholderTextColor={colors.inkMuted}
                            style={[
                              styles.input,
                              styles.flexInput,
                              { borderColor: colors.borderStrong, color: colors.ink },
                            ]}
                          />
                          <TextInput
                            value={prodPriceInput}
                            onChangeText={setProdPriceInput}
                            placeholder={prodVariablePrice ? 'Sugerido' : 'Precio'}
                            keyboardType="decimal-pad"
                            style={[
                              styles.input,
                              styles.priceInput,
                              { borderColor: colors.borderStrong, color: colors.ink },
                            ]}
                          />
                        </View>

                        {p.productType !== 'COMBO' ? (
                          <>
                            <View style={styles.switchRowInline}>
                              <View style={styles.flexInput}>
                                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                                  Precio variable (capturar al cobrar)
                                </Text>
                              </View>
                              <Switch
                                value={prodVariablePrice}
                                onValueChange={setProdVariablePrice}
                                color={colors.primary}
                              />
                            </View>

                            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                              Estación de cocina
                            </Text>
                            <View style={styles.chipsWrap}>
                              {catalog.stations.map((st) => {
                                const active = prodStationId === st.id;
                                return (
                                  <Pressable
                                    key={st.id}
                                    onPress={() => setProdStationId(st.id)}
                                    style={[
                                      styles.miniChip,
                                      {
                                        borderColor: active
                                          ? colors.primary
                                          : colors.borderStrong,
                                        backgroundColor: active
                                          ? colors.primarySoft
                                          : colors.surface,
                                      },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.miniChipText,
                                        {
                                          color: active
                                            ? colors.primary
                                            : colors.inkSecondary,
                                        },
                                      ]}>
                                      {st.name}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                              <Pressable
                                onPress={() => setProdStationId(null)}
                                style={[
                                  styles.miniChip,
                                  {
                                    borderColor:
                                      prodStationId === null
                                        ? colors.primary
                                        : colors.borderStrong,
                                    backgroundColor:
                                      prodStationId === null
                                        ? colors.primarySoft
                                        : colors.surface,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    {
                                      color:
                                        prodStationId === null
                                          ? colors.primary
                                          : colors.inkSecondary,
                                    },
                                  ]}>
                                  Sin cocina (no sale en KDS)
                                </Text>
                              </Pressable>
                            </View>
                          </>
                        ) : null}

                        <TextInput
                          value={prodImageUrl}
                          onChangeText={setProdImageUrl}
                          placeholder="URL de fotografía (opcional)"
                          placeholderTextColor={colors.inkMuted}
                          style={[
                            styles.input,
                            { borderColor: colors.borderStrong, color: colors.ink },
                          ]}
                        />

                        <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                          Categoría
                        </Text>
                        <View style={styles.chipsWrap}>
                          {catalog.categories.map((c) => {
                            const active = prodCatId === c.id;
                            return (
                              <Pressable
                                key={c.id}
                                onPress={() => setProdCatId(c.id)}
                                style={[
                                  styles.miniChip,
                                  {
                                    borderColor: active
                                      ? colors.primary
                                      : colors.borderStrong,
                                    backgroundColor: active
                                      ? colors.primarySoft
                                      : colors.surface,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    {
                                      color: active
                                        ? colors.primary
                                        : colors.inkSecondary,
                                    },
                                  ]}>
                                  {c.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        {/* Variants section */}
                        {p.productType !== 'COMBO' ? (
                          <View
                            style={[
                              styles.subBox,
                              {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                              },
                            ]}>
                            <View style={styles.subBoxHeader}>
                              <Layers size={14} color={colors.primary} />
                              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                                Variantes / Tamaños ({prodVariants.length})
                              </Text>
                            </View>

                            {prodVariants.map((v) => (
                              <View key={v.id} style={styles.variantItemRow}>
                                <Text
                                  style={[styles.variantItemLabel, { color: colors.ink }]}>
                                  {v.option1Value ?? 'Estándar'}
                                  {v.isDefault ? ' (Base)' : ''}
                                </Text>
                                <TextInput
                                  defaultValue={(v.defaultPriceCents / 100).toFixed(2)}
                                  onEndEditing={(e) => {
                                    const parsed = Number.parseFloat(
                                      e.nativeEvent.text.replace(',', '.')
                                    );
                                    if (Number.isFinite(parsed) && parsed >= 0) {
                                      updateVariant(v.id, {
                                        priceCents: Math.round(parsed * 100),
                                      });
                                    }
                                  }}
                                  keyboardType="decimal-pad"
                                  style={[
                                    styles.variantPriceInput,
                                    { borderColor: colors.borderStrong, color: colors.ink },
                                  ]}
                                />
                                {prodVariants.length > 1 ? (
                                  <Pressable
                                    onPress={() => {
                                      try {
                                        deleteVariant(v.id);
                                        setToast('Variante eliminada');
                                      } catch (err) {
                                        setToast(
                                          err instanceof Error ? err.message : 'Error'
                                        );
                                      }
                                    }}
                                    style={[
                                      styles.deleteIconBtn,
                                      { backgroundColor: colors.dangerSoft },
                                    ]}>
                                    <Trash2 size={14} color={colors.danger} />
                                  </Pressable>
                                ) : null}
                              </View>
                            ))}

                            <View style={styles.inlineForm}>
                              <TextInput
                                value={newVariantLabel}
                                onChangeText={setNewVariantLabel}
                                placeholder="Nueva variante (ej. Grande)"
                                placeholderTextColor={colors.inkMuted}
                                style={[
                                  styles.input,
                                  styles.flexInput,
                                  { borderColor: colors.borderStrong, color: colors.ink },
                                ]}
                              />
                              <TextInput
                                value={newVariantPrice}
                                onChangeText={setNewVariantPrice}
                                placeholder="$ Precio"
                                placeholderTextColor={colors.inkMuted}
                                keyboardType="decimal-pad"
                                style={[
                                  styles.input,
                                  styles.smallPriceInput,
                                  { borderColor: colors.borderStrong, color: colors.ink },
                                ]}
                              />
                              <Pressable
                                onPress={() => {
                                  const parsed = Number.parseFloat(
                                    newVariantPrice.replace(',', '.')
                                  );
                                  if (!newVariantLabel.trim() || !Number.isFinite(parsed)) {
                                    setToast('Completa nombre y precio de la variante');
                                    return;
                                  }
                                  addVariant(p.id, {
                                    option1Value: newVariantLabel.trim(),
                                    priceCents: Math.round(parsed * 100),
                                  });
                                  setNewVariantLabel('');
                                  setNewVariantPrice('');
                                  setToast('Variante agregada');
                                }}
                                style={[
                                  styles.smallAddBtn,
                                  { backgroundColor: colors.primary },
                                ]}>
                                <Plus size={15} color="#FFFFFF" />
                              </Pressable>
                            </View>
                          </View>
                        ) : null}

                        {/* Attached Modifiers */}
                        {p.productType !== 'COMBO' ? (
                          <>
                            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                              Modificadores asignados
                            </Text>
                            <View style={styles.chipsWrap}>
                              {catalog.modifierGroups.map((g) => {
                                const checked = prodModGroupIds.includes(g.id);
                                return (
                                  <Pressable
                                    key={g.id}
                                    onPress={() =>
                                      toggleGroupSelection(
                                        prodModGroupIds,
                                        setProdModGroupIds,
                                        g.id
                                      )
                                    }
                                    style={[
                                      styles.checkChip,
                                      {
                                        borderColor: checked
                                          ? colors.primary
                                          : colors.borderStrong,
                                        backgroundColor: checked
                                          ? colors.primarySoft
                                          : colors.surface,
                                      },
                                    ]}>
                                    <View
                                      style={[
                                        styles.tinyCheck,
                                        {
                                          borderColor: checked
                                            ? colors.primary
                                            : colors.borderStrong,
                                          backgroundColor: checked
                                            ? colors.primary
                                            : colors.surface,
                                        },
                                      ]}>
                                      {checked ? (
                                        <Check size={10} color="#FFFFFF" strokeWidth={3} />
                                      ) : null}
                                    </View>
                                    <Text
                                      style={[
                                        styles.miniChipText,
                                        { color: checked ? colors.primary : colors.ink },
                                      ]}>
                                      {g.name}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </>
                        ) : null}

                        {/* Taxes & Commissions per product */}
                        {taxChargeRules.length > 0 ? (
                          <View
                            style={[
                              styles.subBox,
                              {
                                backgroundColor: colors.surfaceSubtle,
                                borderColor: colors.border,
                              },
                            ]}>
                            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                              Impuestos y comisiones
                            </Text>
                            {taxChargeRules.map((rule) => {
                              const status = getProductTaxRuleStatus(
                                rule,
                                p.id,
                                prodCatId
                              );
                              return (
                                <View
                                  key={rule.id}
                                  style={[
                                    styles.switchRow,
                                    !status.canToggle && { opacity: 0.55 },
                                  ]}>
                                  <View style={styles.taxRuleSwitchInfo}>
                                    <Text
                                      style={[styles.switchLabel, { color: colors.ink }]}>
                                      {rule.name} ({formatBpsPercent(rule.rateBps)})
                                    </Text>
                                    <Text
                                      style={[
                                        styles.prodMeta,
                                        { color: colors.inkSecondary },
                                      ]}>
                                      {status.reason}
                                    </Text>
                                  </View>
                                  <Switch
                                    value={status.enabled}
                                    disabled={!status.canToggle}
                                    onValueChange={(nextEnabled) => {
                                      updateTaxChargeRule(
                                        rule.id,
                                        buildProductTaxRuleTogglePatch(
                                          rule,
                                          p.id,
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

                        <View style={styles.swatchRow}>
                          {TILE_SWATCHES.map((hex) => (
                            <Pressable
                              key={hex}
                              onPress={() => setProdTileColor(hex)}
                              style={[
                                styles.colorDot,
                                { backgroundColor: hex, borderColor: colors.borderStrong },
                                prodTileColor === hex && styles.colorDotSelected,
                              ]}
                            />
                          ))}
                        </View>

                        <View style={styles.shapeRow}>
                          {TILE_FORM_OPTIONS.map((opt) => {
                            const active = prodTileForm === opt.id;
                            return (
                              <Pressable
                                key={opt.id}
                                onPress={() => setProdTileForm(opt.id)}
                                style={[
                                  styles.shapeBtn,
                                  {
                                    borderColor: active
                                      ? colors.primary
                                      : colors.borderStrong,
                                    backgroundColor: active
                                      ? colors.primarySoft
                                      : colors.surfaceSubtle,
                                  },
                                ]}>
                                <TileShapeGraphic
                                  form={opt.id}
                                  color={prodTileColor}
                                  size={22}
                                />
                                <Text
                                  style={[
                                    styles.shapeBtnText,
                                    {
                                      color: active
                                        ? colors.primary
                                        : colors.inkSecondary,
                                    },
                                  ]}>
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <View style={styles.editActions}>
                          <Pressable
                            onPress={() => setEditingProdId(null)}
                            style={styles.cancelSmallBtn}>
                            <Text style={{ color: colors.inkSecondary, fontWeight: '700' }}>
                              Cancelar
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={saveEditProduct}
                            style={[
                              styles.saveSmallBtn,
                              { backgroundColor: colors.primary },
                            ]}>
                            <Text style={styles.saveSmallText}>Guardar cambios</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.prodRow}>
                        <View
                          style={[
                            styles.prodThumb,
                            { backgroundColor: meta.imageUrl ? '#FFFFFF' : meta.tileColor },
                          ]}>
                          {meta.imageUrl ? (
                            <Image
                              source={resolveProductImageSource(meta.imageUrl)}
                              style={styles.fillImg}
                              contentFit="cover"
                            />
                          ) : null}
                        </View>
                        <View style={styles.prodInfo}>
                          <Text style={[styles.prodName, { color: colors.ink }]}>
                            {p.name}
                          </Text>
                          <Text style={[styles.prodMeta, { color: colors.inkSecondary }]}>
                            {catName} ·{' '}
                            {defaultVar?.pricingType === 'VARIABLE'
                              ? 'Precio variable'
                              : formatCurrencyCents(defaultVar?.defaultPriceCents ?? 0)}
                            {(() => {
                              const ov = defaultVar
                                ? catalog.overrides.find(
                                    (o) =>
                                      o.variantId === defaultVar.id &&
                                      o.diningOptionId === null
                                  )
                                : undefined;
                              return p.productType !== 'COMBO' && ov?.stationId === null
                                ? ' · Sin cocina'
                                : '';
                            })()}
                            {prodVariants.length > 1
                              ? ` · ${prodVariants.length} variantes`
                              : ''}
                            {linkedModsCount > 0
                              ? ` · ${linkedModsCount} mod.`
                              : ''}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => startEditProduct(p.id)}
                          style={[
                            styles.outlineBtn,
                            { borderColor: colors.borderStrong },
                          ]}>
                          <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                            Editar
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {activeTab === 'COMBOS' ? (
          <ComboCatalogPanel
            catalog={catalog}
            tileSwatches={TILE_SWATCHES}
            onSaveCombo={saveComboProduct}
            onDeleteCombo={deleteComboProduct}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'CATEGORIES' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Nueva categoría
              </Text>
              <View style={styles.inlineForm}>
                <TextInput
                  value={newCatName}
                  onChangeText={setNewCatName}
                  placeholder="Ej. Postres, Extras, Desayunos..."
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    styles.flexInput,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
                <Pressable
                  onPress={() => {
                    if (!newCatName.trim()) return;
                    addCategory(newCatName, newCatColor, newCatImageUrl.trim() || null);
                    setNewCatName('');
                    setNewCatImageUrl('');
                    setToast('Categoría creada');
                  }}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Crear</Text>
                </Pressable>
              </View>

              <View style={styles.swatchRow}>
                {CATEGORY_SWATCHES.map((hex) => (
                  <Pressable
                    key={hex}
                    onPress={() => setNewCatColor(hex)}
                    style={[
                      styles.colorDot,
                      { backgroundColor: hex },
                      newCatColor === hex && styles.colorDotSelected,
                    ]}
                  />
                ))}
              </View>

              <View style={styles.catPhotoRow}>
                <View
                  style={[
                    styles.catThumbPreview,
                    {
                      backgroundColor: newCatImageUrl ? '#FFFFFF' : newCatColor,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  {newCatImageUrl ? (
                    <Image
                      source={resolveProductImageSource(newCatImageUrl)}
                      style={styles.fillImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Tag size={18} color="#FFFFFF" />
                  )}
                </View>
                <Pressable
                  onPress={async () => {
                    try {
                      const uri = await pickImageAsDataUri([1, 1]);
                      if (uri) setNewCatImageUrl(uri);
                    } catch (err) {
                      setToast(
                        err instanceof Error ? err.message : 'No se pudo cargar la foto.'
                      );
                    }
                  }}
                  style={[
                    styles.outlineBtn,
                    { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
                  ]}>
                  <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
                    {newCatImageUrl ? 'Cambiar foto' : 'Subir foto (opcional)'}
                  </Text>
                </Pressable>
                {newCatImageUrl ? (
                  <Pressable
                    onPress={() => setNewCatImageUrl('')}
                    style={[styles.outlineBtn, { borderColor: colors.borderStrong }]}>
                    <Text style={[styles.outlineBtnText, { color: colors.danger }]}>
                      Quitar
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Categorías ({catalog.categories.length})
              </Text>
              {catalog.categories.map((cat) => {
                const isEditing = editingCatId === cat.id;
                return (
                  <View
                    key={cat.id}
                    style={[
                      styles.rowCard,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    {isEditing ? (
                      <View style={styles.catEditBox}>
                        <TextInput
                          value={editingCatName}
                          onChangeText={setEditingCatName}
                          style={[
                            styles.input,
                            { borderColor: colors.borderStrong, color: colors.ink },
                          ]}
                        />
                        <View style={styles.swatchRow}>
                          {CATEGORY_SWATCHES.map((hex) => (
                            <Pressable
                              key={hex}
                              onPress={() => setEditingCatColor(hex)}
                              style={[
                                styles.colorDot,
                                { backgroundColor: hex },
                                editingCatColor === hex && styles.colorDotSelected,
                              ]}
                            />
                          ))}
                        </View>
                        <View style={styles.catPhotoRow}>
                          <View
                            style={[
                              styles.catThumbPreview,
                              {
                                backgroundColor: editingCatImageUrl
                                  ? '#FFFFFF'
                                  : editingCatColor,
                                borderColor: colors.borderStrong,
                              },
                            ]}>
                            {editingCatImageUrl ? (
                              <Image
                                source={resolveProductImageSource(editingCatImageUrl)}
                                style={styles.fillImg}
                                contentFit="cover"
                              />
                            ) : (
                              <Tag size={18} color="#FFFFFF" />
                            )}
                          </View>
                          <Pressable
                            onPress={async () => {
                              try {
                                const uri = await pickImageAsDataUri([1, 1]);
                                if (uri) setEditingCatImageUrl(uri);
                              } catch (err) {
                                setToast(
                                  err instanceof Error
                                    ? err.message
                                    : 'No se pudo cargar la foto.'
                                );
                              }
                            }}
                            style={[
                              styles.outlineBtn,
                              {
                                borderColor: colors.primaryBorder,
                                backgroundColor: colors.primarySoft,
                              },
                            ]}>
                            <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
                              {editingCatImageUrl ? 'Cambiar foto' : 'Subir foto'}
                            </Text>
                          </Pressable>
                          {editingCatImageUrl ? (
                            <Pressable
                              onPress={() => setEditingCatImageUrl('')}
                              style={[
                                styles.outlineBtn,
                                { borderColor: colors.borderStrong },
                              ]}>
                              <Text
                                style={[styles.outlineBtnText, { color: colors.danger }]}>
                                Quitar
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                        <View style={styles.editActions}>
                          <Pressable
                            onPress={() => setEditingCatId(null)}
                            style={styles.cancelSmallBtn}>
                            <Text style={{ color: colors.inkSecondary, fontWeight: '700' }}>
                              Cancelar
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              updateCategory(
                                cat.id,
                                editingCatName,
                                editingCatColor,
                                editingCatImageUrl.trim() || null
                              );
                              setEditingCatId(null);
                              setToast('Categoría actualizada');
                            }}
                            style={[
                              styles.saveSmallBtn,
                              { backgroundColor: colors.primary },
                            ]}>
                            <Text style={styles.saveSmallText}>Guardar</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <View style={styles.catLeft}>
                          {cat.imageUrl ? (
                            <View
                              style={[
                                styles.catListThumb,
                                { borderColor: colors.border },
                              ]}>
                              <Image
                                source={resolveProductImageSource(cat.imageUrl)}
                                style={styles.fillImg}
                                contentFit="cover"
                              />
                            </View>
                          ) : (
                            <View
                              style={[styles.catBadgeDot, { backgroundColor: cat.color }]}
                            />
                          )}
                          <Text style={[styles.catName, { color: colors.ink }]}>
                            {cat.name}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                            setEditingCatColor(cat.color);
                            setEditingCatImageUrl(cat.imageUrl ?? '');
                          }}
                          style={[
                            styles.outlineBtn,
                            { borderColor: colors.borderStrong },
                          ]}>
                          <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                            Editar
                          </Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {activeTab === 'MODIFIERS' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Nuevo grupo de modificadores
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Define si es selección única (radio) o múltiple (checkbox) y agrega opciones
                con precio extra, alerta de alergia, ícono o fotografía.
              </Text>

              <TextInput
                value={newGroupName}
                onChangeText={setNewGroupName}
                placeholder="Ej. Tipo de queso, Guarnición, Extras..."
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  { borderColor: colors.borderStrong, color: colors.ink },
                ]}
              />

              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>
                  Obligatorio elegir al menos una opción
                </Text>
                <Switch
                  value={newGroupRequired}
                  onValueChange={setNewGroupRequired}
                  color={colors.primary}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>
                  Permitir varias opciones (Checkbox vs Radio)
                </Text>
                <Switch
                  value={newGroupMulti}
                  onValueChange={setNewGroupMulti}
                  color={colors.primary}
                />
              </View>

              <Pressable
                onPress={() => {
                  if (!newGroupName.trim()) {
                    setToast('Escribe el nombre del grupo');
                    return;
                  }
                  const createdId = addModifierGroup({
                    name: newGroupName.trim(),
                    isRequired: newGroupRequired,
                    maxSelect: newGroupMulti ? 8 : 1,
                  });
                  setNewGroupName('');
                  setExpandedGroupId(createdId);
                  setToast('Grupo de modificadores creado');
                }}
                style={[
                  styles.primaryBtn,
                  styles.selfStartBtn,
                  { backgroundColor: colors.primary },
                ]}>
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Crear grupo</Text>
              </Pressable>
            </View>

            {catalog.modifierGroups.map((group) => {
              const mods = catalog.modifiers
                .filter((m) => m.groupId === group.id)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              const isExpanded = expandedGroupId === group.id;

              return (
                <View
                  key={group.id}
                  style={[
                    styles.panel,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <View style={styles.modGroupHeader}>
                    <Pressable
                      onPress={() =>
                        setExpandedGroupId(isExpanded ? null : group.id)
                      }
                      style={styles.modGroupHeaderLeft}>
                      <Text style={[styles.panelTitle, { color: colors.ink }]}>
                        {group.name}
                      </Text>
                      <Text style={[styles.prodMeta, { color: colors.inkSecondary }]}>
                        {group.maxSelect === 1 ? 'Radio (Elige 1)' : 'Check (Múltiple)'} ·{' '}
                        {group.isRequired ? 'Obligatorio' : 'Opcional'} · {mods.length}{' '}
                        opciones
                      </Text>
                    </Pressable>

                    <View style={styles.modGroupActions}>
                      <Pressable
                        onPress={() =>
                          updateModifierGroup(group.id, {
                            maxSelect: group.maxSelect === 1 ? 8 : 1,
                          })
                        }
                        style={[
                          styles.outlineBtn,
                          { borderColor: colors.borderStrong },
                        ]}>
                        <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
                          {group.maxSelect === 1 ? 'Cambiar a Check' : 'Cambiar a Radio'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setExpandedGroupId(isExpanded ? null : group.id);
                        }}
                        style={[
                          styles.outlineBtn,
                          { borderColor: colors.borderStrong },
                        ]}>
                        <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                          {isExpanded ? 'Ocultar' : 'Opciones'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          deleteModifierGroup(group.id);
                          setToast('Grupo eliminado');
                        }}
                        style={[
                          styles.deleteIconBtn,
                          { backgroundColor: colors.dangerSoft },
                        ]}>
                        <Trash2 size={14} color={colors.danger} />
                      </Pressable>
                    </View>
                  </View>

                  {isExpanded ? (
                    <View style={styles.modOptionsStack}>
                      {mods.map((mod) => {
                        const triggeredGroup = mod.triggersGroupId
                          ? catalog.modifierGroups.find((g) => g.id === mod.triggersGroupId)
                          : null;
                        const otherGroups = catalog.modifierGroups.filter(
                          (g) => g.id !== group.id
                        );
                        const isPickingTrigger = editingTriggerModId === mod.id;
                        return (
                          <View
                            key={mod.id}
                            style={[
                              styles.modOptionCard,
                              {
                                borderColor: colors.border,
                                backgroundColor: colors.surfaceSubtle,
                              },
                            ]}>
                            <View style={styles.modOptionRowInner}>
                              {mod.imageUrl ? (
                                <Image
                                  source={resolveProductImageSource(mod.imageUrl)}
                                  style={styles.modMiniThumb}
                                  contentFit="cover"
                                />
                              ) : null}
                              <View style={styles.modOptionInfo}>
                                <View style={styles.modOptionTitleRow}>
                                  <Text style={[styles.prodName, { color: colors.ink }]}>
                                    {mod.name}
                                  </Text>
                                  {mod.isDefault ? (
                                    <Text
                                      style={[
                                        styles.miniTag,
                                        {
                                          backgroundColor: colors.primarySoft,
                                          color: colors.primary,
                                        },
                                      ]}>
                                      Default
                                    </Text>
                                  ) : null}
                                  {mod.isAllergy ? (
                                    <View
                                      style={[
                                        styles.allergyMini,
                                        { backgroundColor: colors.dangerSoft },
                                      ]}>
                                      <AlertTriangle size={10} color={colors.danger} />
                                      <Text
                                        style={{
                                          fontSize: 10,
                                          fontWeight: '800',
                                          color: colors.danger,
                                        }}>
                                        ALERGIA
                                      </Text>
                                    </View>
                                  ) : null}
                                  {triggeredGroup ? (
                                    <Text
                                      style={[
                                        styles.miniTag,
                                        {
                                          backgroundColor: colors.warningSoft,
                                          color: colors.warning,
                                        },
                                      ]}>
                                      → {triggeredGroup.name}
                                    </Text>
                                  ) : null}
                                </View>
                                <Text
                                  style={[
                                    styles.prodMeta,
                                    { color: colors.inkSecondary },
                                  ]}>
                                  {mod.priceDeltaCents > 0
                                    ? `+${formatCurrencyCents(mod.priceDeltaCents)}`
                                    : 'Sin costo extra'}
                                </Text>
                              </View>

                              {otherGroups.length > 0 ? (
                                <Pressable
                                  onPress={() =>
                                    setEditingTriggerModId(
                                      isPickingTrigger ? null : mod.id
                                    )
                                  }
                                  style={[
                                    styles.outlineBtn,
                                    {
                                      borderColor:
                                        isPickingTrigger || triggeredGroup
                                          ? colors.primary
                                          : colors.borderStrong,
                                      backgroundColor: isPickingTrigger
                                        ? colors.primarySoft
                                        : colors.surface,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.outlineBtnText,
                                      {
                                        color:
                                          isPickingTrigger || triggeredGroup
                                            ? colors.primary
                                            : colors.inkSecondary,
                                      },
                                    ]}>
                                    Subgrupo
                                  </Text>
                                </Pressable>
                              ) : null}

                              <Pressable
                                onPress={() => {
                                  if (isPickingTrigger) setEditingTriggerModId(null);
                                  deleteModifier(mod.id);
                                  setToast('Opción eliminada');
                                }}
                                style={[
                                  styles.deleteIconBtn,
                                  { backgroundColor: colors.dangerSoft },
                                ]}>
                                <Trash2 size={14} color={colors.danger} />
                              </Pressable>
                            </View>

                            {isPickingTrigger ? (
                              <View
                                style={[
                                  styles.triggerPickerBox,
                                  { borderTopColor: colors.border },
                                ]}>
                                <Text
                                  style={[
                                    styles.prodMeta,
                                    { color: colors.inkSecondary },
                                  ]}>
                                  Al elegir {mod.name}, abrir subgrupo:
                                </Text>
                                <View style={styles.chipsWrap}>
                                  <Pressable
                                    onPress={() => {
                                      updateModifier(mod.id, { triggersGroupId: null });
                                      setEditingTriggerModId(null);
                                      setToast('Subgrupo desvinculado');
                                    }}
                                    style={[
                                      styles.miniChip,
                                      {
                                        borderColor: !mod.triggersGroupId
                                          ? colors.primary
                                          : colors.borderStrong,
                                        backgroundColor: !mod.triggersGroupId
                                          ? colors.primarySoft
                                          : colors.surface,
                                      },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.miniChipText,
                                        {
                                          color: !mod.triggersGroupId
                                            ? colors.primary
                                            : colors.inkSecondary,
                                        },
                                      ]}>
                                      Ninguno
                                    </Text>
                                  </Pressable>
                                  {otherGroups.map((og) => {
                                    const active = mod.triggersGroupId === og.id;
                                    return (
                                      <Pressable
                                        key={og.id}
                                        onPress={() => {
                                          updateModifier(mod.id, {
                                            triggersGroupId: og.id,
                                          });
                                          setEditingTriggerModId(null);
                                          setToast(`Abre "${og.name}"`);
                                        }}
                                        style={[
                                          styles.miniChip,
                                          {
                                            borderColor: active
                                              ? colors.primary
                                              : colors.borderStrong,
                                            backgroundColor: active
                                              ? colors.primarySoft
                                              : colors.surface,
                                          },
                                        ]}>
                                        <Text
                                          style={[
                                            styles.miniChipText,
                                            {
                                              color: active
                                                ? colors.primary
                                                : colors.inkSecondary,
                                            },
                                          ]}>
                                          {og.name}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}

                      {/* Add modifier option form */}
                      <View
                        style={[
                          styles.subBox,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                        ]}>
                        <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                          Agregar opción a {group.name}
                        </Text>

                        <View style={styles.inlineForm}>
                          <TextInput
                            value={newModName}
                            onChangeText={setNewModName}
                            placeholder="Nombre (ej. Aguacate, Queso extra)"
                            placeholderTextColor={colors.inkMuted}
                            style={[
                              styles.input,
                              styles.flexInput,
                              { borderColor: colors.borderStrong, color: colors.ink },
                            ]}
                          />
                          <TextInput
                            value={newModPrice}
                            onChangeText={setNewModPrice}
                            placeholder="+$0.00"
                            placeholderTextColor={colors.inkMuted}
                            keyboardType="decimal-pad"
                            style={[
                              styles.input,
                              styles.smallPriceInput,
                              { borderColor: colors.borderStrong, color: colors.ink },
                            ]}
                          />
                        </View>

                        <View style={styles.chipsWrap}>
                          {MODIFIER_ICON_OPTIONS.map((ic) => {
                            const active = newModIcon === ic.id;
                            return (
                              <Pressable
                                key={ic.id}
                                onPress={() => setNewModIcon(ic.id)}
                                style={[
                                  styles.miniChip,
                                  {
                                    borderColor: active
                                      ? colors.primary
                                      : colors.borderStrong,
                                    backgroundColor: active
                                      ? colors.primarySoft
                                      : colors.surface,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    {
                                      color: active
                                        ? colors.primary
                                        : colors.inkSecondary,
                                    },
                                  ]}>
                                  {ic.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <View style={styles.modExtraToggles}>
                          <Pressable
                            onPress={() => setNewModDefault((v) => !v)}
                            style={[
                              styles.checkChip,
                              {
                                borderColor: newModDefault
                                  ? colors.primary
                                  : colors.borderStrong,
                                backgroundColor: newModDefault
                                  ? colors.primarySoft
                                  : colors.surface,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.miniChipText,
                                { color: newModDefault ? colors.primary : colors.ink },
                              ]}>
                              Marcado por defecto
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => setNewModAllergy((v) => !v)}
                            style={[
                              styles.checkChip,
                              {
                                borderColor: newModAllergy
                                  ? colors.danger
                                  : colors.borderStrong,
                                backgroundColor: newModAllergy
                                  ? colors.dangerSoft
                                  : colors.surface,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.miniChipText,
                                { color: newModAllergy ? colors.danger : colors.ink },
                              ]}>
                              Es alergia
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => void handleUploadPhoto(setNewModImageUrl)}
                            style={[
                              styles.uploadBtn,
                              {
                                backgroundColor: colors.surface,
                                borderColor: colors.borderStrong,
                              },
                            ]}>
                            <ImagePlus size={14} color={colors.primary} />
                            <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                              {newModImageUrl ? 'Foto lista' : 'Foto opcional'}
                            </Text>
                          </Pressable>
                        </View>

                        {catalog.modifierGroups.length > 1 ? (
                          <View style={styles.triggerPickerNew}>
                            <Text style={[styles.prodMeta, { color: colors.inkSecondary }]}>
                              Abre subgrupo al elegir (opcional):
                            </Text>
                            <View style={styles.chipsWrap}>
                              <Pressable
                                onPress={() => setNewModTriggersGroupId(null)}
                                style={[
                                  styles.miniChip,
                                  {
                                    borderColor: !newModTriggersGroupId
                                      ? colors.primary
                                      : colors.borderStrong,
                                    backgroundColor: !newModTriggersGroupId
                                      ? colors.primarySoft
                                      : colors.surface,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    {
                                      color: !newModTriggersGroupId
                                        ? colors.primary
                                        : colors.inkSecondary,
                                    },
                                  ]}>
                                  Ninguno
                                </Text>
                              </Pressable>
                              {catalog.modifierGroups
                                .filter((og) => og.id !== group.id)
                                .map((og) => {
                                  const active = newModTriggersGroupId === og.id;
                                  return (
                                    <Pressable
                                      key={og.id}
                                      onPress={() => setNewModTriggersGroupId(og.id)}
                                      style={[
                                        styles.miniChip,
                                        {
                                          borderColor: active
                                            ? colors.primary
                                            : colors.borderStrong,
                                          backgroundColor: active
                                            ? colors.primarySoft
                                            : colors.surface,
                                        },
                                      ]}>
                                      <Text
                                        style={[
                                          styles.miniChipText,
                                          {
                                            color: active
                                              ? colors.primary
                                              : colors.inkSecondary,
                                          },
                                        ]}>
                                        {og.name}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                            </View>
                          </View>
                        ) : null}

                        <Pressable
                          onPress={() => {
                            if (!newModName.trim()) {
                              setToast('Escribe el nombre de la opción');
                              return;
                            }
                            const parsed = Number.parseFloat(
                              (newModPrice || '0').replace(',', '.')
                            );
                            addModifier(group.id, {
                              name: newModName.trim(),
                              priceDeltaCents:
                                Number.isFinite(parsed) && parsed > 0
                                  ? Math.round(parsed * 100)
                                  : 0,
                              isDefault: newModDefault,
                              isAllergy: newModAllergy,
                              iconName: newModIcon,
                              imageUrl: newModImageUrl || null,
                              triggersGroupId:
                                newModTriggersGroupId &&
                                newModTriggersGroupId !== group.id
                                  ? newModTriggersGroupId
                                  : null,
                            });
                            setNewModName('');
                            setNewModPrice('');
                            setNewModDefault(false);
                            setNewModAllergy(false);
                            setNewModIcon('auto');
                            setNewModImageUrl('');
                            setNewModTriggersGroupId(null);
                            setToast('Opción agregada');
                          }}
                          style={[
                            styles.primaryBtn,
                            styles.selfStartBtn,
                            { backgroundColor: colors.primary },
                          ]}>
                          <Plus size={15} color="#FFFFFF" />
                          <Text style={styles.primaryBtnText}>Agregar opción</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      {toast ? (
        <View pointerEvents="none" style={styles.toastAnchor}>
          <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
            <Text style={[styles.toastText, { color: colors.canvas }]}>{toast}</Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: 6,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    maxWidth: 880,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  sectionStack: {
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12,
    marginTop: 2,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  photoUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  photoPreviewBox: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoUploadActions: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  uploadBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  inlineForm: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  flexInput: {
    flex: 1,
  },
  priceInput: {
    width: 110,
  },
  smallPriceInput: {
    width: 92,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: 'transparent',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  selfStartBtn: {
    alignSelf: 'flex-start',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  smallAddBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  checkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  tinyCheck: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#181B1F',
  },
  prodCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  prodThumb: {
    width: 50,
    height: 50,
    borderRadius: 9,
    overflow: 'hidden',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  prodInfo: {
    flex: 1,
    gap: 2,
  },
  prodName: {
    fontSize: 15,
    fontWeight: '700',
  },
  prodMeta: {
    fontSize: 12,
  },
  prodEditForm: {
    gap: 10,
  },
  subBox: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 12,
    gap: 10,
  },
  subBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  variantItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  variantItemLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  variantPriceInput: {
    width: 86,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    backgroundColor: 'transparent',
    textAlign: 'right',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catBadgeDot: {
    width: 14,
    height: 14,
    borderRadius: 999,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
  },
  catEditBox: {
    flex: 1,
    gap: 10,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  cancelSmallBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  saveSmallBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 9,
  },
  saveSmallText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  outlineBtn: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  deleteIconBtn: {
    padding: 8,
    borderRadius: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  modGroupHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  modGroupHeaderLeft: {
    flex: 1,
    minWidth: 160,
    gap: 2,
  },
  modGroupActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modOptionsStack: {
    gap: 8,
  },
  modOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  modMiniThumb: {
    width: 34,
    height: 34,
    borderRadius: 7,
  },
  modOptionInfo: {
    flex: 1,
    gap: 2,
  },
  modOptionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniTag: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  allergyMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  modExtraToggles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  switchRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
  },
  toastAnchor: {
    position: 'absolute',
    top: 66,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  shapeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  shapeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  shapeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  catPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  catThumbPreview: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  catListThumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    overflow: 'hidden',
  },
  taxRuleSwitchInfo: {
    flex: 1,
    paddingRight: 10,
    gap: 1,
  },
  modOptionCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  modOptionRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  triggerPickerBox: {
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 6,
  },
  triggerPickerNew: {
    gap: 6,
  },
});
