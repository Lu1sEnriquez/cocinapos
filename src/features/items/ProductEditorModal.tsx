import { Image } from 'expo-image';
import {
  Beef,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CupSoda,
  Droplets,
  Eye,
  Flame,
  ImagePlus,
  Leaf,
  Package,
  Palette,
  Plus,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Tag,
  Trash2,
  Wheat,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Keyboard,
  Modal,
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
  SeedProductMeta,
  TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import { formatBpsPercent } from '@/domain/pricing/channelFees';
import {
  buildProductTaxRuleTogglePatch,
  getProductTaxRuleStatus,
  type TaxChargeRule,
} from '@/domain/pricing/taxCharges';
import type { Modifier, ModifierGroup, PricingType } from '@/domain/types';
import { ProductTile } from '@/features/pos/ProductTile';
import { TileShapeGraphic } from '@/features/pos/TileShapeGraphic';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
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

const CUSTOM_EXTENDED_SWATCHES = [
  '#DC2626',
  '#E11D48',
  '#EA580C',
  '#D97706',
  '#CA8A04',
  '#65A30D',
  '#16A34A',
  '#059669',
  '#0D9488',
  '#0891B2',
  '#0284C7',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#9333EA',
  '#C026D3',
  '#475569',
  '#1E293B',
  '#F5ECE0',
  '#E7F2F5',
];

function normalizeHexColor(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase()}`;
  }
  return null;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.65;
}

function getGroupVisual(groupId: string, modifiers: readonly Modifier[]) {
  const groupMods = modifiers
    .filter((m) => m.groupId === groupId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const firstWithPhoto = groupMods.find((m) => Boolean(m.imageUrl));
  const iconKey =
    groupMods.find((m) => m.iconName && m.iconName !== 'auto')?.iconName ?? null;
  return {
    imageUrl: firstWithPhoto?.imageUrl ?? null,
    iconKey,
    optionsCount: groupMods.length,
    previewText: groupMods
      .slice(0, 4)
      .map((m) => m.name)
      .join(', '),
  };
}

function renderGroupIcon(iconKey: string | null) {
  switch (iconKey) {
    case 'beef':
      return Beef;
    case 'flame':
      return Flame;
    case 'wheat':
      return Wheat;
    case 'leaf':
      return Leaf;
    case 'cup':
      return CupSoda;
    case 'snowflake':
      return Snowflake;
    case 'droplets':
      return Droplets;
    case 'sparkles':
      return Sparkles;
    default:
      return SlidersHorizontal;
  }
}

function formatGroupMeta(group: ModifierGroup, count: number): string {
  const kind =
    group.maxSelect === 1
      ? group.minSelect >= 1
        ? 'Única · Oblig.'
        : 'Única · Opc.'
      : `Múltiple (${group.minSelect}-${group.maxSelect === 0 ? '∞' : group.maxSelect})`;
  return `${kind} · ${count} ${count === 1 ? 'opción' : 'opciones'}`;
}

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
    galleryUrls?: string[];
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
      galleryUrls?: string[];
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
    () =>
      productId ? catalog.products.find((p) => p.product.id === productId) ?? null : null,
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
      return initialOverride
        ? initialOverride.stationId
        : catalog.stations[0]?.id ?? null;
    }
    return catalog.stations[0]?.id ?? null;
  });
  const [tileColor, setTileColor] = useState(
    () => existingMeta?.tileColor ?? tileSwatches[0] ?? '#0F4C5C'
  );
  const [tileForm, setTileForm] = useState<ProductTileForm>(
    () => existingMeta?.tileForm ?? 'SQUARE'
  );
  const [imageUrl, setImageUrl] = useState(existingMeta?.imageUrl ?? '');
  const [galleryUrls, setGalleryUrls] = useState<string[]>(() =>
    Array.isArray(existingMeta?.galleryUrls) ? [...existingMeta.galleryUrls].slice(0, 5) : []
  );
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

  // Level-2 sub-sheets / dialogs
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');

  const [modSheetOpen, setModSheetOpen] = useState(false);
  const [modSearch, setModSearch] = useState('');
  const [draftModGroupIds, setDraftModGroupIds] = useState<string[]>([]);
  const [showConditionalGroupsInPicker, setShowConditionalGroupsInPicker] =
    useState(false);

  const [customColorSheetOpen, setCustomColorSheetOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(tileColor);

  const [previewSheetOpen, setPreviewSheetOpen] = useState(false);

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

  const selectedCategory = useMemo(
    () => catalog.categories.find((c) => c.id === categoryId) ?? null,
    [catalog.categories, categoryId]
  );

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return catalog.categories;
    return catalog.categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [catalog.categories, categorySearch]);

  const attachedGroups = useMemo(
    () =>
      modGroupIds
        .map((id) => catalog.modifierGroups.find((g) => g.id === id))
        .filter((g): g is ModifierGroup => Boolean(g)),
    [catalog.modifierGroups, modGroupIds]
  );

  const filteredModifierGroups = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    const matches = catalog.modifierGroups.filter((g) => {
      if (!q) return true;
      if (g.name.toLowerCase().includes(q)) return true;
      return catalog.modifiers.some(
        (m) => m.groupId === g.id && m.name.toLowerCase().includes(q)
      );
    });
    return {
      direct: matches.filter((g) => !triggeredGroupIds.has(g.id)),
      conditional: matches.filter((g) => triggeredGroupIds.has(g.id)),
    };
  }, [catalog.modifierGroups, catalog.modifiers, modSearch, triggeredGroupIds]);

  const parsedPriceCents = useMemo(() => {
    const parsed = Number.parseFloat(priceInput.replace(',', '.'));
    return !variablePrice && Number.isFinite(parsed) && parsed >= 0
      ? Math.round(parsed * 100)
      : 0;
  }, [priceInput, variablePrice]);

  const previewMeta: SeedProductMeta = useMemo(
    () => ({
      product: {
        id: existingProduct?.id ?? 'preview-product',
        organizationId: catalog.organizationId,
        categoryId,
        name: name.trim() || 'Nombre del producto',
        productType: existingProduct?.productType ?? 'SINGLE',
        prepMinutes: existingProduct?.prepMinutes ?? 5,
        sellStandalone: true,
      },
      tileColor,
      tileForm,
      imageUrl: imageUrl.trim() || null,
    }),
    [
      catalog.organizationId,
      categoryId,
      existingProduct?.id,
      existingProduct?.prepMinutes,
      existingProduct?.productType,
      imageUrl,
      name,
      tileColor,
      tileForm,
    ]
  );

  const handlePickPhoto = async () => {
    try {
      const dataUri = await pickImageAsDataUri([1, 1], { quality: 0.72 });
      if (dataUri) {
        setImageUrl(dataUri);
        onToast('Foto principal cargada');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleAddGalleryPhoto = async () => {
    if (galleryUrls.length >= 5) {
      onToast('Máximo 5 fotos adicionales en la galería');
      return;
    }
    try {
      const dataUri = await pickImageAsDataUri([4, 3], { quality: 0.72 });
      if (dataUri) {
        if (!imageUrl.trim()) {
          setImageUrl(dataUri);
          onToast('Foto principal cargada');
        } else {
          setGalleryUrls((prev) => [...prev, dataUri].slice(0, 5));
          onToast('Foto agregada a la galería');
        }
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handlePromoteGalleryPhoto = (idx: number) => {
    const chosen = galleryUrls[idx];
    if (!chosen) return;
    const prevCover = imageUrl.trim();
    const nextGallery = galleryUrls.filter((_, i) => i !== idx);
    if (prevCover) {
      nextGallery.unshift(prevCover);
    }
    setImageUrl(chosen);
    setGalleryUrls(nextGallery.slice(0, 5));
    onToast('Foto fijada como portada principal');
  };

  const openCategorySheet = () => {
    Keyboard.dismiss();
    setCategorySearch('');
    setCategorySheetOpen(true);
  };

  const openModifierSheet = () => {
    Keyboard.dismiss();
    setDraftModGroupIds([...modGroupIds]);
    setModSearch('');
    setShowConditionalGroupsInPicker(false);
    setModSheetOpen(true);
  };

  const toggleDraftModGroup = (gid: string) => {
    setDraftModGroupIds((prev) =>
      prev.includes(gid) ? prev.filter((id) => id !== gid) : [...prev, gid]
    );
  };

  const openCustomColorSheet = () => {
    Keyboard.dismiss();
    setHexDraft(tileColor);
    setCustomColorSheetOpen(true);
  };

  const normalizedCustomHex = normalizeHexColor(hexDraft);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onToast('Escribe el nombre del producto');
      return;
    }
    const parsed = Number.parseFloat(priceInput.replace(',', '.'));
    const priceCents = variablePrice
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
        galleryUrls: galleryUrls.map((u) => u.trim()).filter(Boolean).slice(0, 5),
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
      galleryUrls: galleryUrls.map((u) => u.trim()).filter(Boolean).slice(0, 5),
      attachedModifierGroupIds: modGroupIds,
    });
    onToast('Producto creado');
    onClose();
  };

  const isCustomColorActive = !tileSwatches.some(
    (s) => s.toUpperCase() === tileColor.toUpperCase()
  );

  const renderGroupVisualBadge = (groupId: string) => {
    const vis = getGroupVisual(groupId, catalog.modifiers);
    if (vis.imageUrl) {
      return (
        <Image
          source={resolveProductImageSource(vis.imageUrl)}
          style={styles.modThumbImg}
          contentFit="cover"
        />
      );
    }
    const IconComp = renderGroupIcon(vis.iconKey);
    return (
      <View
        style={[
          styles.modIconBadge,
          { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
        ]}>
        <IconComp size={16} color={colors.primary} />
      </View>
    );
  };

  const renderModifierPickerRow = (g: ModifierGroup, isConditional: boolean) => {
    const checked = draftModGroupIds.includes(g.id);
    const vis = getGroupVisual(g.id, catalog.modifiers);
    return (
      <Pressable
        key={g.id}
        onPress={() => toggleDraftModGroup(g.id)}
        style={[
          styles.pickerRow,
          {
            borderColor: checked ? colors.primary : colors.border,
            backgroundColor: checked ? colors.primarySoft : colors.surfaceSubtle,
          },
        ]}>
        {renderGroupVisualBadge(g.id)}
        <View style={styles.pickerRowInfo}>
          <View style={styles.pickerTitleLine}>
            <Text style={[styles.pickerTitle, { color: colors.ink }]} numberOfLines={1}>
              {g.name}
            </Text>
            {isConditional ? (
              <Text
                style={[
                  styles.miniTag,
                  { backgroundColor: colors.warningSoft, color: colors.warning },
                ]}>
                Subgrupo
              </Text>
            ) : null}
          </View>
          <Text style={[styles.subText, { color: colors.inkSecondary }]} numberOfLines={1}>
            {formatGroupMeta(g, vis.optionsCount)}
          </Text>
          {vis.previewText ? (
            <Text style={[styles.subText, { color: colors.inkMuted }]} numberOfLines={1}>
              {vis.previewText}
            </Text>
          ) : null}
        </View>
        <View
          style={[
            styles.pickerCheck,
            {
              borderColor: checked ? colors.primary : colors.borderStrong,
              backgroundColor: checked ? colors.primary : colors.surface,
            },
          ]}>
          {checked ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
        </View>
      </Pressable>
    );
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
        style={styles.bodyScroll}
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
                  backgroundColor: imageUrl
                    ? '#FFFFFF'
                    : tileForm === 'SQUARE'
                      ? tileColor
                      : colors.surfaceSubtle,
                  borderColor: colors.borderStrong,
                },
              ]}>
              {imageUrl ? (
                <Image
                  source={resolveProductImageSource(imageUrl)}
                  style={styles.fillImg}
                  contentFit="cover"
                />
              ) : tileForm === 'SQUARE' ? (
                <Package
                  size={24}
                  color={isLightHex(tileColor) ? '#181B1F' : '#FFFFFF'}
                />
              ) : (
                <TileShapeGraphic form={tileForm} color={tileColor} size={42} />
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

          {/* Extra Product Gallery (up to 5 additional photos for web menu lightbox) */}
          <View
            style={[
              styles.galleryBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <View style={styles.galleryHeaderRow}>
              <Text style={[styles.galleryTitle, { color: colors.ink }]}>
                Galería adicional del menú web ({galleryUrls.length}/5)
              </Text>
              {galleryUrls.length < 5 ? (
                <Pressable
                  onPress={() => void handleAddGalleryPhoto()}
                  style={[
                    styles.galleryAddBtn,
                    { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
                  ]}>
                  <ImagePlus size={13} color={colors.primary} />
                  <Text style={[styles.galleryAddText, { color: colors.primary }]}>
                    Agregar foto
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {galleryUrls.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.galleryStrip}>
                {galleryUrls.map((gUrl, idx) => (
                  <View
                    key={`gal-${idx}`}
                    style={[
                      styles.galleryThumbWrap,
                      { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                    ]}>
                    <Pressable
                      onPress={() => handlePromoteGalleryPhoto(idx)}
                      style={styles.galleryThumbPress}>
                      <Image
                        source={resolveProductImageSource(gUrl)}
                        style={styles.fillImg}
                        contentFit="cover"
                      />
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        setGalleryUrls((prev) => prev.filter((_, i) => i !== idx))
                      }
                      hitSlop={6}
                      style={[styles.galleryRemoveBtn, { backgroundColor: colors.danger }]}>
                      <X size={11} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text style={[styles.subText, { color: colors.inkMuted }]}>
                Sube ángulos extra o fotos servidas; tus clientes podrán verlas en grande y
                deslizarlas en el menú web.
              </Text>
            )}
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

          {/* Clean Category Selector Button */}
          <Text style={[styles.label, { color: colors.ink }]}>Categoría</Text>
          <Pressable
            onPress={openCategorySheet}
            style={({ pressed }) => [
              styles.selectorRow,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
              },
              pressed && { opacity: 0.85 },
            ]}>
            {selectedCategory?.imageUrl ? (
              <Image
                source={resolveProductImageSource(selectedCategory.imageUrl)}
                style={styles.selectorThumb}
                contentFit="cover"
              />
            ) : (
              <View
                style={[
                  styles.selectorColorBox,
                  { backgroundColor: selectedCategory?.color ?? colors.primary },
                ]}>
                <Tag size={15} color="#FFFFFF" />
              </View>
            )}
            <View style={styles.selectorInfo}>
              <Text style={[styles.selectorTitle, { color: colors.ink }]}>
                {selectedCategory?.name ?? 'Seleccionar categoría'}
              </Text>
              <Text style={[styles.subText, { color: colors.inkSecondary }]}>
                Toca para elegir categoría
              </Text>
            </View>
            <ChevronRight size={18} color={colors.inkMuted} />
          </Pressable>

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
                      borderColor:
                        stationId === null ? colors.primary : colors.borderStrong,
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

        {/* Clean Attached Modifiers Section */}
        {existingProduct?.productType !== 'COMBO' && catalog.modifierGroups.length > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.sectionHeaderInline}>
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                Modificadores ({attachedGroups.length})
              </Text>
              <Pressable
                onPress={openModifierSheet}
                style={[
                  styles.headerPillBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Search size={13} color={colors.primary} />
                <Text style={[styles.headerPillText, { color: colors.primary }]}>
                  Elegir / buscar
                </Text>
              </Pressable>
            </View>

            {attachedGroups.length === 0 ? (
              <Text style={[styles.subText, { color: colors.inkMuted }]}>
                Sin modificadores asignados. Toca “Elegir / buscar” para agregar grupos.
              </Text>
            ) : (
              <View style={styles.attachedList}>
                {attachedGroups.map((g) => {
                  const vis = getGroupVisual(g.id, catalog.modifiers);
                  return (
                    <View
                      key={g.id}
                      style={[
                        styles.attachedModRow,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      {renderGroupVisualBadge(g.id)}
                      <View style={styles.attachedModInfo}>
                        <Text
                          style={[styles.variantName, { color: colors.ink }]}
                          numberOfLines={1}>
                          {g.name}
                        </Text>
                        <Text
                          style={[styles.subText, { color: colors.inkSecondary }]}
                          numberOfLines={1}>
                          {formatGroupMeta(g, vis.optionsCount)}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() =>
                          setModGroupIds((prev) => prev.filter((id) => id !== g.id))
                        }
                        hitSlop={6}
                        style={[
                          styles.removeIconBtn,
                          { backgroundColor: colors.dangerSoft },
                        ]}>
                        <X size={14} color={colors.danger} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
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

        {/* Appearance in POS (Rich Swatches + Custom Color + Shape + Live Preview button) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.sectionHeaderInline}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Apariencia en el TPV
            </Text>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setPreviewSheetOpen(true);
              }}
              style={[
                styles.headerPillBtn,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <Eye size={13} color={colors.primary} />
              <Text style={[styles.headerPillText, { color: colors.primary }]}>
                Vista previa
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.label, { color: colors.ink }]}>Color de tarjeta</Text>
          <View style={styles.swatchRow}>
            {tileSwatches.map((hex) => {
              const selected = tileColor.toUpperCase() === hex.toUpperCase();
              return (
                <Pressable
                  key={hex}
                  onPress={() => setTileColor(hex)}
                  style={[
                    styles.colorDot,
                    {
                      backgroundColor: hex,
                      borderColor: selected ? colors.primary : colors.borderStrong,
                    },
                    selected && styles.colorDotSelected,
                  ]}>
                  {selected ? (
                    <Check
                      size={14}
                      color={isLightHex(hex) ? '#181B1F' : '#FFFFFF'}
                      strokeWidth={3}
                    />
                  ) : null}
                </Pressable>
              );
            })}
            <Pressable
              onPress={openCustomColorSheet}
              style={[
                styles.customColorBtn,
                {
                  borderColor: isCustomColorActive ? colors.primary : colors.borderStrong,
                  backgroundColor: isCustomColorActive
                    ? tileColor
                    : colors.surfaceSubtle,
                },
              ]}>
              <Palette
                size={14}
                color={
                  isCustomColorActive
                    ? isLightHex(tileColor)
                      ? '#181B1F'
                      : '#FFFFFF'
                    : colors.primary
                }
              />
              <Text
                style={[
                  styles.customColorText,
                  {
                    color: isCustomColorActive
                      ? isLightHex(tileColor)
                        ? '#181B1F'
                        : '#FFFFFF'
                      : colors.ink,
                  },
                ]}>
                {isCustomColorActive ? tileColor : 'Personalizado'}
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.label, { color: colors.ink }]}>Figura (sin foto)</Text>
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
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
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

      {/* Level-2 Category Picker Sheet / Dialog */}
      {categorySheetOpen ? (
        <View
          style={[
            styles.subOverlay,
            !isFullScreen && styles.subOverlayCentered,
          ]}>
          <Pressable
            style={styles.subDismiss}
            onPress={() => setCategorySheetOpen(false)}
          />
          <View
            style={[
              styles.subCard,
              !isFullScreen && styles.subCardWide,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}>
            <View style={[styles.subHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.subTitle, { color: colors.ink }]}>
                Seleccionar categoría
              </Text>
              <Pressable
                onPress={() => setCategorySheetOpen(false)}
                hitSlop={8}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={17} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.subSearchWrap}>
              <View
                style={[
                  styles.subSearchBar,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.borderStrong,
                  },
                ]}>
                <Search size={15} color={colors.inkMuted} />
                <TextInput
                  value={categorySearch}
                  onChangeText={setCategorySearch}
                  placeholder="Buscar categoría..."
                  placeholderTextColor={colors.inkMuted}
                  returnKeyType="done"
                  style={[styles.subSearchInput, { color: colors.ink }]}
                />
                {categorySearch ? (
                  <Pressable onPress={() => setCategorySearch('')} hitSlop={8}>
                    <X size={15} color={colors.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            <ScrollView
              style={styles.subList}
              contentContainerStyle={styles.subListContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag">
              {filteredCategories.map((cat) => {
                const active = cat.id === categoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      setCategoryId(cat.id);
                      setCategorySheetOpen(false);
                    }}
                    style={[
                      styles.pickerRow,
                      {
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    {cat.imageUrl ? (
                      <Image
                        source={resolveProductImageSource(cat.imageUrl)}
                        style={styles.selectorThumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.selectorColorBox,
                          { backgroundColor: cat.color },
                        ]}>
                        <Tag size={15} color="#FFFFFF" />
                      </View>
                    )}
                    <View style={styles.pickerRowInfo}>
                      <Text
                        style={[
                          styles.pickerTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {cat.name}
                      </Text>
                    </View>
                    {active ? <Check size={17} color={colors.primary} strokeWidth={3} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      ) : null}

      {/* Level-2 Modifier Group Picker Sheet / Dialog */}
      {modSheetOpen ? (
        <View
          style={[
            styles.subOverlay,
            !isFullScreen && styles.subOverlayCentered,
          ]}>
          <Pressable style={styles.subDismiss} onPress={() => setModSheetOpen(false)} />
          <View
            style={[
              styles.subCard,
              !isFullScreen && styles.subCardWide,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}>
            <View style={[styles.subHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.subTitle, { color: colors.ink }]}>
                Elegir modificadores
              </Text>
              <Pressable
                onPress={() => setModSheetOpen(false)}
                hitSlop={8}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={17} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.subSearchWrap}>
              <View
                style={[
                  styles.subSearchBar,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.borderStrong,
                  },
                ]}>
                <Search size={15} color={colors.inkMuted} />
                <TextInput
                  value={modSearch}
                  onChangeText={setModSearch}
                  placeholder="Buscar grupo u opción (ej. Carne, Mixta, Queso)..."
                  placeholderTextColor={colors.inkMuted}
                  returnKeyType="done"
                  style={[styles.subSearchInput, { color: colors.ink }]}
                />
                {modSearch ? (
                  <Pressable onPress={() => setModSearch('')} hitSlop={8}>
                    <X size={15} color={colors.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            <ScrollView
              style={styles.subList}
              contentContainerStyle={styles.subListContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag">
              {filteredModifierGroups.direct.map((g) =>
                renderModifierPickerRow(g, false)
              )}

              {filteredModifierGroups.conditional.length > 0 ? (
                <View style={styles.conditionalSection}>
                  <Pressable
                    onPress={() => setShowConditionalGroupsInPicker((v) => !v)}
                    style={styles.conditionalHeaderBtn}>
                    <Text style={[styles.subText, { color: colors.inkSecondary, fontWeight: '700' }]}>
                      Subgrupos condicionales ({filteredModifierGroups.conditional.length})
                    </Text>
                    {showConditionalGroupsInPicker ? (
                      <ChevronUp size={15} color={colors.inkSecondary} />
                    ) : (
                      <ChevronDown size={15} color={colors.inkSecondary} />
                    )}
                  </Pressable>
                  {showConditionalGroupsInPicker || modSearch.trim().length > 0
                    ? filteredModifierGroups.conditional.map((g) =>
                        renderModifierPickerRow(g, true)
                      )
                    : null}
                </View>
              ) : null}

              {filteredModifierGroups.direct.length === 0 &&
              filteredModifierGroups.conditional.length === 0 ? (
                <Text style={[styles.subText, { color: colors.inkMuted }]}>
                  No se encontraron modificadores con ese filtro.
                </Text>
              ) : null}
            </ScrollView>
            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              <Pressable
                onPress={() => setModSheetOpen(false)}
                style={[
                  styles.cancelBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setModGroupIds(draftModGroupIds);
                  setModSheetOpen(false);
                }}
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.saveText}>
                  Aplicar ({draftModGroupIds.length})
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* Level-2 Custom Color Picker Sheet / Dialog */}
      {customColorSheetOpen ? (
        <View
          style={[
            styles.subOverlay,
            !isFullScreen && styles.subOverlayCentered,
          ]}>
          <Pressable
            style={styles.subDismiss}
            onPress={() => setCustomColorSheetOpen(false)}
          />
          <View
            style={[
              styles.subCard,
              !isFullScreen && styles.subCardWide,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}>
            <View style={[styles.subHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.subTitle, { color: colors.ink }]}>
                Color personalizado
              </Text>
              <Pressable
                onPress={() => setCustomColorSheetOpen(false)}
                hitSlop={8}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={17} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView
              style={styles.subList}
              contentContainerStyle={styles.subListContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag">
              <View style={styles.hexInputRow}>
                <View
                  style={[
                    styles.hexPreviewDot,
                    {
                      backgroundColor: normalizedCustomHex ?? tileColor,
                      borderColor: colors.borderStrong,
                    },
                  ]}
                />
                <TextInput
                  value={hexDraft}
                  onChangeText={setHexDraft}
                  placeholder="#FF5722"
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="characters"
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
              </View>
              <View style={styles.extendedSwatchesGrid}>
                {CUSTOM_EXTENDED_SWATCHES.map((hex) => {
                  const selected =
                    (normalizedCustomHex ?? '').toUpperCase() === hex.toUpperCase();
                  return (
                    <Pressable
                      key={hex}
                      onPress={() => setHexDraft(hex)}
                      style={[
                        styles.colorDot,
                        {
                          backgroundColor: hex,
                          borderColor: selected ? colors.primary : colors.borderStrong,
                        },
                        selected && styles.colorDotSelected,
                      ]}>
                      {selected ? (
                        <Check
                          size={14}
                          color={
                            hex === '#F5ECE0' || hex === '#E7F2F5' ? '#181B1F' : '#FFFFFF'
                          }
                          strokeWidth={3}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              <Pressable
                onPress={() => setCustomColorSheetOpen(false)}
                style={[
                  styles.cancelBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!normalizedCustomHex) {
                    onToast('Escribe un color HEX válido (ej. #EA580C)');
                    return;
                  }
                  setTileColor(normalizedCustomHex);
                  setCustomColorSheetOpen(false);
                }}
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.saveText}>Usar color</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* Level-2 Live POS Tile Preview Sheet / Dialog */}
      {previewSheetOpen ? (
        <View
          style={[
            styles.subOverlay,
            !isFullScreen && styles.subOverlayCentered,
          ]}>
          <Pressable
            style={styles.subDismiss}
            onPress={() => setPreviewSheetOpen(false)}
          />
          <View
            style={[
              styles.subCard,
              !isFullScreen && styles.subCardWide,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}>
            <View style={[styles.subHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.subTitle, { color: colors.ink }]}>
                Vista previa en el TPV
              </Text>
              <Pressable
                onPress={() => setPreviewSheetOpen(false)}
                hitSlop={8}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={17} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.previewBody}>
              <View style={styles.previewCol}>
                <Text style={[styles.subText, { color: colors.inkSecondary, fontWeight: '700' }]}>
                  {imageUrl ? 'Con foto (Moderno)' : 'Sin foto (Moderno)'}
                </Text>
                <ProductTile
                  meta={previewMeta}
                  priceCents={parsedPriceCents}
                  isVariablePrice={variablePrice}
                  isAvailable
                  showImage={Boolean(imageUrl)}
                  showPrice
                  viewMode="GRID"
                  tileStyle="MODERN_PHOTO"
                  tileWidth={144}
                  onPress={() => {}}
                />
              </View>
              <View style={styles.previewCol}>
                <Text style={[styles.subText, { color: colors.inkSecondary, fontWeight: '700' }]}>
                  Sin foto (Color y figura)
                </Text>
                <ProductTile
                  meta={{ ...previewMeta, imageUrl: null }}
                  priceCents={parsedPriceCents}
                  isVariablePrice={variablePrice}
                  isAvailable
                  showImage={false}
                  showPrice
                  viewMode="GRID"
                  tileStyle="MODERN_PHOTO"
                  tileWidth={144}
                  onPress={() => {}}
                />
              </View>
            </View>
            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              <Pressable
                onPress={() => setPreviewSheetOpen(false)}
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.saveText}>Listo</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );

  if (isFullScreen) {
    return (
      <ModalSafeAreaView
        avoidKeyboard
        style={[styles.fullRoot, { backgroundColor: colors.surface }]}>
        {content}
        <NumericKeyboardAccessory nativeID={PRODUCT_PRICE_ACCESSORY_ID} />
      </ModalSafeAreaView>
    );
  }

  return (
    <ModalSafeBackdrop isFullScreen={false} avoidKeyboard style={styles.backdrop}>
      {content}
      <NumericKeyboardAccessory nativeID={PRODUCT_PRICE_ACCESSORY_ID} />
    </ModalSafeBackdrop>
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
  bodyScroll: {
    flex: 1,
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
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  headerPillText: {
    fontSize: 12,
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
  galleryBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  galleryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  galleryTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    flex: 1,
  },
  galleryAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  galleryAddText: {
    fontSize: 12,
    fontWeight: '800',
  },
  galleryStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  galleryThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  galleryThumbPress: {
    width: '100%',
    height: '100%',
  },
  galleryRemoveBtn: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectorThumb: {
    width: 38,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
  },
  selectorColorBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorInfo: {
    flex: 1,
    gap: 1,
  },
  selectorTitle: {
    fontSize: 14,
    fontWeight: '800',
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
  attachedList: {
    gap: 7,
  },
  attachedModRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  attachedModInfo: {
    flex: 1,
    gap: 1,
  },
  modThumbImg: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  modIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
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
    alignItems: 'center',
    gap: 9,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDotSelected: {
    borderWidth: 3,
  },
  customColorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  customColorText: {
    fontSize: 12,
    fontWeight: '800',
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
  subOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  subOverlayCentered: {
    justifyContent: 'center',
    padding: 20,
  },
  subDismiss: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  subCard: {
    width: '100%',
    maxHeight: '84%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  subCardWide: {
    maxWidth: 480,
    borderRadius: 18,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  subTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  subSearchWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  subSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  subSearchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 2,
  },
  subList: {
    maxHeight: 370,
    flexShrink: 1,
  },
  subListContent: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 9,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
  pickerRowInfo: {
    flex: 1,
    gap: 2,
  },
  pickerTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickerTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  miniTag: {
    fontSize: 10.5,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pickerCheck: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conditionalSection: {
    marginTop: 6,
    gap: 8,
  },
  conditionalHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  hexInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hexPreviewDot: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  extendedSwatchesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 4,
  },
  previewBody: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'flex-start',
    paddingVertical: 20,
    paddingHorizontal: 14,
    gap: 12,
  },
  previewCol: {
    alignItems: 'center',
    gap: 8,
  },
});
