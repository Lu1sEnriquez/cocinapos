import { Image } from 'expo-image';
import { router } from 'expo-router';
import {
  ArrowLeft,
  GitBranch,
  Layers,
  Moon,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SeedCategory } from '@/data/seed/taqueriaSeed';
import type { ModifierGroup } from '@/domain/types';
import { CategoryEditorModal } from '@/features/items/CategoryEditorModal';
import { ComboCatalogPanel } from '@/features/items/ComboCatalogPanel';
import { ModifierGroupEditorModal } from '@/features/items/ModifierGroupEditorModal';
import { ProductEditorModal } from '@/features/items/ProductEditorModal';
import { TileShapeGraphic } from '@/features/pos/TileShapeGraphic';
import { usePosStore } from '@/store/usePosStore';
import { showAppAlert } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { resolveProductImageSource } from '@/utils/productImage';

type ItemsTab = 'PRODUCTS' | 'COMBOS' | 'CATEGORIES' | 'MODIFIERS';

const CATEGORY_SWATCHES = [
  '#0F4C5C',
  '#256D43',
  '#1E4B8F',
  '#A84323',
  '#B45309',
  '#7C3AED',
  '#475569',
];

const TILE_SWATCHES = [
  '#0F4C5C',
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#16A34A',
  '#2563EB',
  '#7C3AED',
  '#334155',
  '#E7F2F5',
  '#F5ECE0',
];

function formatModifierGroupRule(group: ModifierGroup): string {
  if (group.maxSelect === 1) {
    return group.minSelect >= 1
      ? 'Única (Radio) · Obligatoria'
      : 'Única (Radio) · Opcional';
  }
  const minTxt = group.minSelect > 0 ? `Mín ${group.minSelect}` : 'Opcional';
  const maxTxt = group.maxSelect === 0 ? 'Sin límite' : `Máx ${group.maxSelect}`;
  return `Múltiple (Check) · ${minTxt} · ${maxTxt}`;
}

export default function ItemsCatalogScreen() {
  const { colors, isDark } = useAppTheme();
  const {
    isReady,
    catalog,
    bootstrap,
    setColorSchemeMode,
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
    setModifierGroupParentTriggers,
    taxChargeRules,
    updateTaxChargeRule,
  } = usePosStore();

  const [activeTab, setActiveTab] = useState<ItemsTab>('PRODUCTS');
  const [toast, setToast] = useState<string | null>(null);
  const [productQuery, setProductQuery] = useState('');

  // Modal editor states
  const [productModalState, setProductModalState] = useState<{
    visible: boolean;
    productId: string | null;
  }>({ visible: false, productId: null });

  const [categoryModalState, setCategoryModalState] = useState<{
    visible: boolean;
    category: SeedCategory | null;
  }>({ visible: false, category: null });

  const [modGroupModalState, setModGroupModalState] = useState<{
    visible: boolean;
    groupId: string | null;
  }>({ visible: false, groupId: null });

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const filteredProducts = useMemo(() => {
    if (!catalog) return [];
    const q = productQuery.trim().toLowerCase();
    if (!q) return catalog.products;
    const catNameById = new Map(catalog.categories.map((c) => [c.id, c.name.toLowerCase()]));
    return catalog.products.filter((meta) => {
      const catName = meta.product.categoryId
        ? (catNameById.get(meta.product.categoryId) ?? '')
        : '';
      return (
        meta.product.name.toLowerCase().includes(q) || catName.includes(q)
      );
    });
  }, [catalog, productQuery]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/pos');
    }
  };

  const hasDeliveryFeeProduct = catalog.products.some(
    (p) =>
      p.product.name.trim().toLowerCase().includes('envío') ||
      p.product.name.trim().toLowerCase().includes('envio')
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable onPress={handleGoBack} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={19} color="#FFFFFF" />
          <Text style={styles.backText}>Ventas</Text>
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>
          Artículos y catálogo
        </Text>
        <View style={styles.topRight}>
          <Pressable
            onPress={() => router.push('/admin')}
            style={styles.backBtn}
            hitSlop={8}>
            <Text style={styles.backText}>Tienda</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Tema claro' : 'Tema oscuro'}
            onPress={() => setColorSchemeMode(isDark ? 'LIGHT' : 'DARK')}
            style={styles.themeIconBtn}
            hitSlop={8}>
            {isDark ? (
              <Sun size={16} color="#FFFFFF" />
            ) : (
              <Moon size={16} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </View>

      {/* Scrollable non-truncating tabs */}
      <View
        style={[
          styles.tabBarWrap,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarContent}>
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
                  ]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* PRODUCTS TAB */}
        {activeTab === 'PRODUCTS' ? (
          <View style={styles.sectionStack}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeaderCopy}>
                <Text style={[styles.sectionHeading, { color: colors.ink }]}>
                  Productos ({catalog.products.length})
                </Text>
                <Text style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Toca cualquier artículo para editar fotos, variantes y reglas
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  setProductModalState({ visible: true, productId: null })
                }
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Nuevo</Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.searchBar,
                { backgroundColor: colors.surface, borderColor: colors.borderStrong },
              ]}>
              <Search size={16} color={colors.inkMuted} />
              <TextInput
                value={productQuery}
                onChangeText={setProductQuery}
                placeholder="Buscar producto o categoría..."
                placeholderTextColor={colors.inkMuted}
                style={[styles.searchInput, { color: colors.ink }]}
              />
              {productQuery ? (
                <Pressable onPress={() => setProductQuery('')} hitSlop={8}>
                  <X size={16} color={colors.inkMuted} />
                </Pressable>
              ) : null}
            </View>

            {!hasDeliveryFeeProduct ? (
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
                  styles.quickActionPill,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Plus size={14} color={colors.primary} />
                <Text style={[styles.quickActionText, { color: colors.primary }]}>
                  {'Crear rápido: "Envío a domicilio" (precio variable, sin cocina)'}
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.listStack}>
              {filteredProducts.map((meta) => {
                const p = meta.product;
                const prodVariants = catalog.variants.filter(
                  (v) => v.productId === p.id
                );
                const defaultVar =
                  prodVariants.find((v) => v.isDefault) ?? prodVariants[0];
                const cat = catalog.categories.find((c) => c.id === p.categoryId);
                const linkedModsCount = catalog.productModifierGroups.filter(
                  (l) => l.productId === p.id
                ).length;
                const ov = defaultVar
                  ? catalog.overrides.find(
                      (o) =>
                        o.variantId === defaultVar.id && o.diningOptionId === null
                    )
                  : undefined;

                return (
                  <Pressable
                    key={p.id}
                    onPress={() =>
                      setProductModalState({ visible: true, productId: p.id })
                    }
                    style={({ pressed }) => [
                      styles.itemCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      pressed && { opacity: 0.85 },
                    ]}>
                    <View
                      style={[
                        styles.thumbBox,
                        {
                          backgroundColor: meta.imageUrl ? '#FFFFFF' : meta.tileColor,
                          borderColor: colors.border,
                        },
                      ]}>
                      {meta.imageUrl ? (
                        <Image
                          source={resolveProductImageSource(meta.imageUrl)}
                          style={styles.fillImg}
                          contentFit="cover"
                        />
                      ) : (
                        <TileShapeGraphic
                          form={meta.tileForm ?? 'SQUARE'}
                          color={cat?.color ?? colors.primary}
                          size={24}
                        />
                      )}
                    </View>
                    <View style={styles.itemInfo}>
                      <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={[styles.itemMeta, { color: colors.inkSecondary }]} numberOfLines={1}>
                        {cat?.name ?? 'Sin categoría'} ·{' '}
                        {defaultVar?.pricingType === 'VARIABLE'
                          ? 'Precio variable'
                          : defaultVar
                            ? formatCurrencyCents(defaultVar.defaultPriceCents)
                            : '$0.00'}
                        {p.productType !== 'COMBO' && ov?.stationId === null
                          ? ' · Sin cocina'
                          : ''}
                        {prodVariants.length > 1
                          ? ` · ${prodVariants.length} var.`
                          : ''}
                        {linkedModsCount > 0 ? ` · ${linkedModsCount} mod.` : ''}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.editBadgeBtn,
                        { borderColor: colors.borderStrong },
                      ]}>
                      <Pencil size={14} color={colors.inkSecondary} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* COMBOS TAB */}
        {activeTab === 'COMBOS' ? (
          <ComboCatalogPanel
            catalog={catalog}
            tileSwatches={TILE_SWATCHES}
            onSaveCombo={saveComboProduct}
            onDeleteCombo={deleteComboProduct}
            onToast={setToast}
          />
        ) : null}

        {/* CATEGORIES TAB */}
        {activeTab === 'CATEGORIES' ? (
          <View style={styles.sectionStack}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeaderCopy}>
                <Text style={[styles.sectionHeading, { color: colors.ink }]}>
                  Categorías ({catalog.categories.length})
                </Text>
                <Text style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Asigna color y foto para tus páginas del TPV
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  setCategoryModalState({ visible: true, category: null })
                }
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Nueva</Text>
              </Pressable>
            </View>

            <View style={styles.listStack}>
              {catalog.categories.map((cat) => {
                const count = catalog.products.filter(
                  (p) => p.product.categoryId === cat.id
                ).length;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() =>
                      setCategoryModalState({ visible: true, category: cat })
                    }
                    style={({ pressed }) => [
                      styles.itemCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      pressed && { opacity: 0.85 },
                    ]}>
                    {cat.imageUrl ? (
                      <View
                        style={[
                          styles.thumbBox,
                          { backgroundColor: '#FFFFFF', borderColor: colors.border },
                        ]}>
                        <Image
                          source={resolveProductImageSource(cat.imageUrl)}
                          style={styles.fillImg}
                          contentFit="cover"
                        />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.thumbBox,
                          { backgroundColor: cat.color, borderColor: colors.border },
                        ]}>
                        <Tag size={18} color="#FFFFFF" />
                      </View>
                    )}
                    <View style={styles.itemInfo}>
                      <Text style={[styles.itemName, { color: colors.ink }]}>
                        {cat.name}
                      </Text>
                      <Text style={[styles.itemMeta, { color: colors.inkSecondary }]}>
                        {count} {count === 1 ? 'producto' : 'productos'}
                        {cat.imageUrl ? ' · Con foto' : ' · Solo color'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.editBadgeBtn,
                        { borderColor: colors.borderStrong },
                      ]}>
                      <Pencil size={14} color={colors.inkSecondary} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* MODIFIERS TAB */}
        {activeTab === 'MODIFIERS' ? (
          <View style={styles.sectionStack}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeaderCopy}>
                <Text style={[styles.sectionHeading, { color: colors.ink }]}>
                  Modificadores ({catalog.modifierGroups.length})
                </Text>
                <Text style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Configura mínimos, máximos, precios extra y subgrupos condicionales
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  setModGroupModalState({ visible: true, groupId: null })
                }
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Nuevo grupo</Text>
              </Pressable>
            </View>

            <View style={styles.listStack}>
              {catalog.modifierGroups.map((group) => {
                const mods = catalog.modifiers
                  .filter((m) => m.groupId === group.id)
                  .sort((a, b) => a.sortOrder - b.sortOrder);
                const parentTriggers = catalog.modifiers
                  .filter((m) => m.triggersGroupId === group.id)
                  .map((m) => {
                    const pGroup = catalog.modifierGroups.find(
                      (g) => g.id === m.groupId
                    );
                    return pGroup ? `${pGroup.name} → ${m.name}` : m.name;
                  });
                const linkedProductsCount = catalog.productModifierGroups.filter(
                  (l) => l.modifierGroupId === group.id
                ).length;
                const optionsPreview = mods
                  .map((m) => {
                    const sub = m.triggersGroupId
                      ? catalog.modifierGroups.find((g) => g.id === m.triggersGroupId)
                      : null;
                    return sub ? `${m.name} (→ ${sub.name})` : m.name;
                  })
                  .join(', ');

                return (
                  <Pressable
                    key={group.id}
                    onPress={() =>
                      setModGroupModalState({ visible: true, groupId: group.id })
                    }
                    style={({ pressed }) => [
                      styles.modGroupCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      pressed && { opacity: 0.88 },
                    ]}>
                    <View style={styles.modGroupTop}>
                      <View style={styles.modGroupInfo}>
                        <Text style={[styles.itemName, { color: colors.ink }]}>
                          {group.name}
                        </Text>
                        <Text style={[styles.itemMeta, { color: colors.inkSecondary }]}>
                          {formatModifierGroupRule(group)} · {mods.length}{' '}
                          {mods.length === 1 ? 'opción' : 'opciones'}
                        </Text>
                      </View>
                      <View style={styles.modGroupBtns}>
                        <Pressable
                          onPress={() =>
                            setModGroupModalState({ visible: true, groupId: group.id })
                          }
                          style={[
                            styles.editBadgeBtn,
                            { borderColor: colors.borderStrong },
                          ]}>
                          <Pencil size={14} color={colors.ink} />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            showAppAlert({
                              title: `¿Eliminar "${group.name}"?`,
                              message:
                                parentTriggers.length > 0 || linkedProductsCount > 0
                                  ? 'Se desvinculará de sus productos u opciones padre y se eliminarán sus opciones.'
                                  : 'Se eliminarán el grupo y todas sus opciones.',
                              buttons: [
                                { text: 'Cancelar', style: 'cancel' },
                                {
                                  text: 'Eliminar',
                                  style: 'destructive',
                                  onPress: () => {
                                    deleteModifierGroup(group.id);
                                    setToast('Grupo eliminado');
                                  },
                                },
                              ],
                            });
                          }}
                          style={[
                            styles.deleteBadgeBtn,
                            { backgroundColor: colors.dangerSoft },
                          ]}>
                          <Trash2 size={14} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>

                    {(parentTriggers.length > 0 || linkedProductsCount > 0) ? (
                      <View style={styles.depChipsRow}>
                        {parentTriggers.length > 0 ? (
                          <View
                            style={[
                              styles.depPill,
                              { backgroundColor: colors.warningSoft },
                            ]}>
                            <GitBranch size={11} color={colors.warning} />
                            <Text style={[styles.depPillText, { color: colors.warning }]}>
                              Subgrupo de: {parentTriggers.join(', ')}
                            </Text>
                          </View>
                        ) : null}
                        {linkedProductsCount > 0 ? (
                          <View
                            style={[
                              styles.depPill,
                              { backgroundColor: colors.primarySoft },
                            ]}>
                            <Text style={[styles.depPillText, { color: colors.primary }]}>
                              En {linkedProductsCount}{' '}
                              {linkedProductsCount === 1 ? 'producto' : 'productos'}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    {optionsPreview ? (
                      <Text
                        style={[styles.optionsPreview, { color: colors.inkMuted }]}
                        numberOfLines={2}>
                        {optionsPreview}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Responsive Modal Editors */}
      <ProductEditorModal
        visible={productModalState.visible}
        productId={productModalState.productId}
        catalog={catalog}
        tileSwatches={TILE_SWATCHES}
        taxChargeRules={taxChargeRules}
        onClose={() => setProductModalState({ visible: false, productId: null })}
        onAddProduct={addProduct}
        onUpdateProduct={updateProductAppearance}
        onAddVariant={addVariant}
        onUpdateVariant={updateVariant}
        onDeleteVariant={deleteVariant}
        onUpdateTaxChargeRule={updateTaxChargeRule}
        onToast={setToast}
      />

      <CategoryEditorModal
        visible={categoryModalState.visible}
        category={categoryModalState.category}
        swatches={CATEGORY_SWATCHES}
        onClose={() => setCategoryModalState({ visible: false, category: null })}
        onSave={({ categoryId, name, color, imageUrl }) => {
          if (categoryId) {
            updateCategory(categoryId, name, color, imageUrl);
            setToast('Categoría actualizada');
          } else {
            addCategory(name, color, imageUrl);
            setToast('Categoría creada');
          }
        }}
        onToast={setToast}
      />

      <ModifierGroupEditorModal
        visible={modGroupModalState.visible}
        groupId={modGroupModalState.groupId}
        catalog={catalog}
        onClose={() => setModGroupModalState({ visible: false, groupId: null })}
        onAddGroup={addModifierGroup}
        onUpdateGroup={updateModifierGroup}
        onAddModifier={addModifier}
        onUpdateModifier={updateModifier}
        onDeleteModifier={deleteModifier}
        onSetGroupParentTriggers={setModifierGroupParentTriggers}
        onToast={setToast}
      />

      {toast ? (
        <View style={styles.toastWrap} pointerEvents="none">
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  tabBarWrap: {
    borderBottomWidth: 1,
  },
  tabBarContent: {
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    paddingBottom: 42,
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
  },
  sectionStack: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionHeaderCopy: {
    flex: 1,
    gap: 2,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12.5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  quickActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  quickActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  listStack: {
    gap: 8,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
  },
  thumbBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '800',
  },
  itemMeta: {
    fontSize: 12.5,
  },
  editBadgeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBadgeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modGroupCard: {
    borderRadius: 13,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  modGroupTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modGroupInfo: {
    flex: 1,
    gap: 2,
  },
  modGroupBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  depChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  depPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  depPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  optionsPreview: {
    fontSize: 12,
    lineHeight: 17,
  },
  toastWrap: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
