import { Image } from 'expo-image';
import {
  Check,
  Search,
  Tag,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import type {
  SeedCategory,
  SeedProductMeta,
} from '@/data/seed/taqueriaSeed';
import type { ProductVariant } from '@/domain/types';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { resolveProductImageSource } from '@/utils/productImage';

export interface CatalogSelectionModalProps {
  visible: boolean;
  mode: 'PRODUCTS' | 'CATEGORIES';
  title: string;
  subtitle?: string;
  tone?: 'primary' | 'danger';
  confirmLabel?: string;
  selectedIds: readonly string[];
  categories: readonly SeedCategory[];
  products?: readonly SeedProductMeta[];
  variants?: readonly ProductVariant[];
  onClose: () => void;
  onApply: (nextSelectedIds: string[]) => void;
}

function CatalogSelectionModalContent({
  mode,
  title,
  subtitle,
  tone = 'primary',
  confirmLabel = 'Aplicar',
  selectedIds,
  categories,
  products = [],
  variants = [],
  onClose,
  onApply,
}: Omit<CatalogSelectionModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const [draftIds, setDraftIds] = useState<string[]>(() => [...selectedIds]);
  const [query, setQuery] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('ALL');

  const accentColor = tone === 'danger' ? colors.danger : colors.primary;
  const accentSoft = tone === 'danger' ? colors.dangerSoft : colors.primarySoft;
  const accentBorder = tone === 'danger' ? colors.dangerBorder : colors.primaryBorder;
  const selectedSet = useMemo(() => new Set(draftIds), [draftIds]);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const defaultVariantByProductId = useMemo(() => {
    const map = new Map<string, ProductVariant>();
    for (const v of variants) {
      if (v.isDefault || !map.has(v.productId)) {
        map.set(v.productId, v);
      }
    }
    return map;
  }, [variants]);

  const productCountByCategoryId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (!p.product.categoryId) continue;
      map.set(p.product.categoryId, (map.get(p.product.categoryId) ?? 0) + 1);
    }
    return map;
  }, [products]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    return products.filter((meta) => {
      if (
        activeCategoryFilter !== 'ALL' &&
        meta.product.categoryId !== activeCategoryFilter
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const catName = meta.product.categoryId
        ? (categoryById.get(meta.product.categoryId)?.name ?? '')
        : '';
      return (
        meta.product.name.toLowerCase().includes(normalizedQuery) ||
        catName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [products, activeCategoryFilter, normalizedQuery, categoryById]);

  const filteredCategories = useMemo(() => {
    if (!normalizedQuery) return categories;
    return categories.filter((c) =>
      c.name.toLowerCase().includes(normalizedQuery)
    );
  }, [categories, normalizedQuery]);

  const toggleId = (id: string) => {
    setDraftIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllVisible = () => {
    const visibleIds =
      mode === 'PRODUCTS'
        ? filteredProducts.map((p) => p.product.id)
        : filteredCategories.map((c) => c.id);
    setDraftIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const handleClearAll = () => {
    setDraftIds([]);
  };

  const countWord =
    tone === 'danger'
      ? draftIds.length === 1
        ? 'excluido'
        : 'excluidos'
      : draftIds.length === 1
        ? 'seleccionado'
        : 'seleccionados';

  return (
    <ModalSafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      {/* Top Bar */}
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
          <X size={20} color="#FFFFFF" />
        </Pressable>
        <View style={styles.headerTextCol}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={styles.headerCountPill}>
          <Text style={styles.headerCountText}>{draftIds.length}</Text>
        </View>
      </View>

      {/* Search + Bulk Actions */}
      <View
        style={[
          styles.toolbar,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.borderStrong,
            },
          ]}>
          <Search size={17} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={
              mode === 'PRODUCTS'
                ? 'Buscar artículo por nombre o categoría...'
                : 'Buscar categoría...'
            }
            placeholderTextColor={colors.inkMuted}
            style={[styles.searchInput, { color: colors.ink }]}
            autoCorrect={false}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={16} color={colors.inkMuted} />
            </Pressable>
          ) : null}
        </View>

        {mode === 'PRODUCTS' && categories.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catFilterRow}>
            <Pressable
              onPress={() => setActiveCategoryFilter('ALL')}
              style={[
                styles.catFilterChip,
                {
                  borderColor:
                    activeCategoryFilter === 'ALL'
                      ? colors.primary
                      : colors.borderStrong,
                  backgroundColor:
                    activeCategoryFilter === 'ALL'
                      ? colors.primary
                      : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.catFilterText,
                  {
                    color:
                      activeCategoryFilter === 'ALL' ? '#FFFFFF' : colors.inkSecondary,
                  },
                ]}>
                Todas
              </Text>
            </Pressable>
            {categories.map((cat) => {
              const active = activeCategoryFilter === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setActiveCategoryFilter(cat.id)}
                  style={[
                    styles.catFilterChip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                  <Text
                    style={[
                      styles.catFilterText,
                      { color: active ? '#FFFFFF' : colors.inkSecondary },
                    ]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <View style={styles.bulkRow}>
          <Text style={[styles.bulkCount, { color: colors.inkSecondary }]}>
            {mode === 'PRODUCTS'
              ? `${filteredProducts.length} artículos`
              : `${filteredCategories.length} categorías`}
          </Text>
          <View style={styles.bulkActions}>
            <Pressable onPress={handleSelectAllVisible} hitSlop={6}>
              <Text style={[styles.bulkLink, { color: colors.primary }]}>
                Seleccionar todo
              </Text>
            </Pressable>
            <Text style={{ color: colors.borderStrong }}>·</Text>
            <Pressable onPress={handleClearAll} hitSlop={6}>
              <Text style={[styles.bulkLink, { color: colors.danger }]}>Limpiar</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Scrollable Rich List */}
      {mode === 'PRODUCTS' ? (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.product.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <UtensilsCrossed size={28} color={colors.inkMuted} />
              <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
                No se encontraron artículos con ese filtro.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const p = item.product;
            const selected = selectedSet.has(p.id);
            const cat = p.categoryId ? categoryById.get(p.categoryId) : undefined;
            const defVar = defaultVariantByProductId.get(p.id);
            const priceText =
              defVar?.pricingType === 'VARIABLE'
                ? 'Precio variable'
                : defVar
                  ? formatCurrencyCents(defVar.defaultPriceCents)
                  : '';

            return (
              <Pressable
                onPress={() => toggleId(p.id)}
                style={({ pressed }) => [
                  styles.itemRow,
                  {
                    backgroundColor: selected ? accentSoft : colors.surface,
                    borderColor: selected ? accentBorder : colors.border,
                  },
                  pressed && { opacity: 0.86 },
                ]}>
                <View
                  style={[
                    styles.thumbBox,
                    { backgroundColor: item.imageUrl ? '#FFFFFF' : item.tileColor },
                  ]}>
                  {item.imageUrl ? (
                    <Image
                      source={resolveProductImageSource(item.imageUrl)}
                      style={styles.thumbImg}
                      contentFit="cover"
                      transition={120}
                    />
                  ) : (
                    <UtensilsCrossed size={22} color="#FFFFFF" />
                  )}
                </View>

                <View style={styles.itemInfo}>
                  <Text
                    style={[styles.itemName, { color: colors.ink }]}
                    numberOfLines={1}>
                    {p.name}
                  </Text>
                  <View style={styles.itemMetaRow}>
                    {cat ? (
                      <View style={styles.catInline}>
                        <View
                          style={[styles.catDotSmall, { backgroundColor: cat.color }]}
                        />
                        <Text
                          style={[styles.itemMeta, { color: colors.inkSecondary }]}
                          numberOfLines={1}>
                          {cat.name}
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.itemMeta, { color: colors.inkMuted }]}>
                        Sin categoría
                      </Text>
                    )}
                    {priceText ? (
                      <Text style={[styles.itemPrice, { color: colors.inkSecondary }]}>
                        · {priceText}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View
                  style={[
                    styles.checkCircle,
                    {
                      borderColor: selected ? accentColor : colors.borderStrong,
                      backgroundColor: selected ? accentColor : colors.surface,
                    },
                  ]}>
                  {selected ? (
                    tone === 'danger' ? (
                      <X size={15} color="#FFFFFF" strokeWidth={3} />
                    ) : (
                      <Check size={15} color="#FFFFFF" strokeWidth={3} />
                    )
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={filteredCategories}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Tag size={28} color={colors.inkMuted} />
              <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
                No se encontraron categorías.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const selected = selectedSet.has(item.id);
            const count = productCountByCategoryId.get(item.id) ?? 0;

            return (
              <Pressable
                onPress={() => toggleId(item.id)}
                style={({ pressed }) => [
                  styles.itemRow,
                  {
                    backgroundColor: selected ? accentSoft : colors.surface,
                    borderColor: selected ? accentBorder : colors.border,
                  },
                  pressed && { opacity: 0.86 },
                ]}>
                <View
                  style={[
                    styles.catSwatch,
                    {
                      backgroundColor: item.imageUrl ? '#FFFFFF' : item.color,
                      overflow: 'hidden',
                    },
                  ]}>
                  {item.imageUrl ? (
                    <Image
                      source={resolveProductImageSource(item.imageUrl)}
                      style={styles.thumbImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Tag size={20} color="#FFFFFF" />
                  )}
                </View>

                <View style={styles.itemInfo}>
                  <Text
                    style={[styles.itemName, { color: colors.ink }]}
                    numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.itemMeta, { color: colors.inkSecondary }]}>
                    {count} {count === 1 ? 'artículo' : 'artículos'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.checkCircle,
                    {
                      borderColor: selected ? accentColor : colors.borderStrong,
                      backgroundColor: selected ? accentColor : colors.surface,
                    },
                  ]}>
                  {selected ? (
                    tone === 'danger' ? (
                      <X size={15} color="#FFFFFF" strokeWidth={3} />
                    ) : (
                      <Check size={15} color="#FFFFFF" strokeWidth={3} />
                    )
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* Sticky Footer */}
      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <View style={styles.footerInfo}>
          <Text style={[styles.footerCount, { color: colors.ink }]}>
            {draftIds.length} {countWord}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            onApply(draftIds);
            onClose();
          }}
          style={[styles.applyBtn, { backgroundColor: accentColor }]}>
          <Check size={17} color="#FFFFFF" strokeWidth={2.6} />
          <Text style={styles.applyBtnText}>{confirmLabel}</Text>
        </Pressable>
      </View>
    </ModalSafeAreaView>
  );
}

export function CatalogSelectionModal({
  visible,
  ...rest
}: CatalogSelectionModalProps) {
  if (!visible) return null;
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={rest.onClose}>
      <CatalogSelectionModalContent
        key={`${rest.mode}:${rest.title}:${rest.selectedIds.join(',')}`}
        {...rest}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    gap: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
  },
  headerCountPill: {
    minWidth: 30,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
  },
  headerCountText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  toolbar: {
    padding: 12,
    gap: 10,
    borderBottomWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 8,
  },
  catFilterRow: {
    flexDirection: 'row',
    gap: 7,
    paddingRight: 8,
  },
  catFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  catFilterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  bulkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  bulkCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  bulkActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bulkLink: {
    fontSize: 12,
    fontWeight: '800',
  },
  listContent: {
    padding: 12,
    gap: 8,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  thumbBox: {
    width: 52,
    height: 52,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  catSwatch: {
    width: 46,
    height: 46,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  catInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  catDotSmall: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  itemMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerInfo: {
    flex: 1,
  },
  footerCount: {
    fontSize: 14,
    fontWeight: '800',
  },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 11,
    minWidth: 132,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
