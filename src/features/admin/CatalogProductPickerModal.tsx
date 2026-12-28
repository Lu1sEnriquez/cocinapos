import { Image } from 'expo-image';
import {
  Check,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  Trash2,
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
  useWindowDimensions,
  View,
} from 'react-native';
import type {
  OnlineMenuCategory,
  OnlineMenuProduct,
} from '@/domain/online-menu/onlineMenu';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { resolveProductImageSource } from '@/utils/productImage';

interface CatalogProductPickerModalProps {
  visible: boolean;
  mode: 'single' | 'multi';
  title: string;
  subtitle?: string;
  products: readonly OnlineMenuProduct[];
  categories: readonly OnlineMenuCategory[];
  selectedIds: readonly string[];
  maxSelect?: number;
  emptySelectionLabel?: string;
  onConfirm: (nextIds: string[]) => void;
  onClose: () => void;
}

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function CatalogProductPickerModal(
  props: CatalogProductPickerModalProps
) {
  if (!props.visible) return null;
  return <CatalogProductPickerModalInner {...props} />;
}

function CatalogProductPickerModalInner({
  visible,
  mode,
  title,
  subtitle,
  products,
  categories,
  selectedIds,
  maxSelect = 6,
  emptySelectionLabel,
  onConfirm,
  onClose,
}: CatalogProductPickerModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 760;
  const gridColumns = width >= 920 ? 3 : 2;

  const [query, setQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');
  const [draftIds, setDraftIds] = useState<string[]>(() => [...selectedIds]);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const categoryById = useMemo(() => {
    const map = new Map<string, OnlineMenuCategory>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  const productById = useMemo(() => {
    const map = new Map<string, OnlineMenuProduct>();
    for (const prod of products) {
      map.set(prod.id, prod);
    }
    return map;
  }, [products]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const prod of products) {
      if (!prod.categoryId) continue;
      counts.set(prod.categoryId, (counts.get(prod.categoryId) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const activeCategories = useMemo(
    () => categories.filter((c) => (categoryCounts.get(c.id) ?? 0) > 0),
    [categories, categoryCounts]
  );

  const filteredProducts = useMemo(() => {
    const normQuery = normalizeSearchText(query);
    return products.filter((prod) => {
      if (
        selectedCategoryId !== 'ALL' &&
        prod.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (!normQuery) return true;
      const catName = prod.categoryId
        ? (categoryById.get(prod.categoryId)?.name ?? '')
        : '';
      const haystack = normalizeSearchText(
        `${prod.name} ${prod.description ?? ''} ${catName}`
      );
      return haystack.includes(normQuery);
    });
  }, [products, selectedCategoryId, query, categoryById]);

  const handleToggleProduct = (productId: string) => {
    if (mode === 'single') {
      onConfirm([productId]);
      onClose();
      return;
    }

    setLimitNotice(null);
    setDraftIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= maxSelect) {
        setLimitNotice(`Máximo ${maxSelect} productos seleccionados.`);
        return prev;
      }
      return [...prev, productId];
    });
  };

  const renderProductCard = ({ item }: { item: OnlineMenuProduct }) => {
    const selectedIndex = draftIds.indexOf(item.id);
    const isSelected = selectedIndex >= 0;
    const imgSource = resolveProductImageSource(item.imageUrl);
    const priceCents = item.variants[0]?.priceCents ?? 0;
    const cat = item.categoryId ? categoryById.get(item.categoryId) : undefined;

    if (viewMode === 'LIST') {
      return (
        <Pressable
          onPress={() => handleToggleProduct(item.id)}
          style={({ pressed }) => [
            styles.listRow,
            {
              backgroundColor: isSelected
                ? colors.primarySoft
                : pressed
                  ? colors.surfaceSubtle
                  : colors.surface,
              borderColor: isSelected ? colors.primary : colors.border,
            },
          ]}>
          <View
            style={[
              styles.listThumbWrap,
              { backgroundColor: item.tileColor || colors.surfaceMuted },
            ]}>
            {imgSource ? (
              <Image
                source={imgSource}
                style={styles.thumbImg}
                contentFit="cover"
              />
            ) : (
              <Text style={styles.thumbInitial}>
                {item.name.slice(0, 2).toUpperCase()}
              </Text>
            )}
          </View>

          <View style={styles.listBody}>
            <View style={styles.nameBadgeRow}>
              <Text
                style={[
                  styles.productName,
                  { color: isSelected ? colors.primary : colors.ink },
                ]}
                numberOfLines={1}>
                {item.name}
              </Text>
              {item.productType === 'COMBO' ? (
                <View
                  style={[
                    styles.comboBadge,
                    { backgroundColor: colors.primarySoft },
                  ]}>
                  <Text
                    style={[styles.comboBadgeText, { color: colors.primary }]}>
                    COMBO
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.metaRow}>
              {cat ? (
                <View style={styles.catInline}>
                  <View
                    style={[styles.catDot, { backgroundColor: cat.color }]}
                  />
                  <Text
                    style={[styles.catInlineText, { color: colors.inkSecondary }]}
                    numberOfLines={1}>
                    {cat.name}
                  </Text>
                </View>
              ) : null}
              <Text style={[styles.productPrice, { color: colors.ink }]}>
                {formatCurrencyCents(priceCents)}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.checkCircle,
              {
                backgroundColor: isSelected ? colors.primary : 'transparent',
                borderColor: isSelected ? colors.primary : colors.borderStrong,
              },
            ]}>
            {isSelected ? (
              mode === 'multi' ? (
                <Text style={styles.checkNumber}>{selectedIndex + 1}</Text>
              ) : (
                <Check size={14} color="#FFFFFF" />
              )
            ) : null}
          </View>
        </Pressable>
      );
    }

    return (
      <Pressable
        onPress={() => handleToggleProduct(item.id)}
        style={({ pressed }) => [
          styles.gridCard,
          {
            backgroundColor: isSelected
              ? colors.primarySoft
              : pressed
                ? colors.surfaceSubtle
                : colors.surface,
            borderColor: isSelected ? colors.primary : colors.border,
          },
        ]}>
        <View
          style={[
            styles.gridMedia,
            { backgroundColor: item.tileColor || colors.surfaceMuted },
          ]}>
          {imgSource ? (
            <Image
              source={imgSource}
              style={styles.thumbImg}
              contentFit="cover"
            />
          ) : (
            <Text style={styles.gridInitial}>
              {item.name.slice(0, 2).toUpperCase()}
            </Text>
          )}
          {item.productType === 'COMBO' ? (
            <View style={styles.gridComboPill}>
              <Text style={styles.gridComboPillText}>COMBO</Text>
            </View>
          ) : null}
          <View
            style={[
              styles.gridCheckBadge,
              {
                backgroundColor: isSelected
                  ? colors.primary
                  : 'rgba(15, 23, 42, 0.45)',
                borderColor: isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.65)',
              },
            ]}>
            {isSelected ? (
              mode === 'multi' ? (
                <Text style={styles.checkNumber}>{selectedIndex + 1}</Text>
              ) : (
                <Check size={13} color="#FFFFFF" />
              )
            ) : null}
          </View>
        </View>
        <View style={styles.gridBody}>
          <Text
            style={[
              styles.gridName,
              { color: isSelected ? colors.primary : colors.ink },
            ]}
            numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.gridFooterRow}>
            <Text style={[styles.productPrice, { color: colors.ink }]}>
              {formatCurrencyCents(priceCents)}
            </Text>
            {cat ? (
              <View
                style={[styles.catDotSmall, { backgroundColor: cat.color }]}
              />
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  const content = (
    <>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
          <X size={20} color={colors.inkSecondary} />
        </Pressable>
      </View>

      {/* TPV Search + View Toggle */}
      <View
        style={[
          styles.toolbar,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}>
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Search size={16} color={colors.inkMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar producto o categoría..."
              placeholderTextColor={colors.inkMuted}
              style={[styles.searchInput, { color: colors.ink }]}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={15} color={colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          <View
            style={[
              styles.viewToggle,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Pressable
              onPress={() => setViewMode('GRID')}
              style={[
                styles.viewToggleBtn,
                viewMode === 'GRID' && { backgroundColor: colors.primary },
              ]}
              accessibilityLabel="Vista cuadrícula">
              <LayoutGrid
                size={15}
                color={viewMode === 'GRID' ? '#FFFFFF' : colors.inkSecondary}
              />
            </Pressable>
            <Pressable
              onPress={() => setViewMode('LIST')}
              style={[
                styles.viewToggleBtn,
                viewMode === 'LIST' && { backgroundColor: colors.primary },
              ]}
              accessibilityLabel="Vista lista">
              <List
                size={15}
                color={viewMode === 'LIST' ? '#FFFFFF' : colors.inkSecondary}
              />
            </Pressable>
          </View>
        </View>

        {/* TPV Category Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catPillsRow}>
          <Pressable
            onPress={() => setSelectedCategoryId('ALL')}
            style={[
              styles.catPill,
              {
                backgroundColor:
                  selectedCategoryId === 'ALL'
                    ? colors.primary
                    : colors.surfaceSubtle,
                borderColor:
                  selectedCategoryId === 'ALL'
                    ? colors.primary
                    : colors.borderStrong,
              },
            ]}>
            <Text
              style={[
                styles.catPillText,
                {
                  color:
                    selectedCategoryId === 'ALL' ? '#FFFFFF' : colors.ink,
                },
              ]}>
              Todos ({products.length})
            </Text>
          </Pressable>
          {activeCategories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setSelectedCategoryId(cat.id)}
                style={[
                  styles.catPill,
                  {
                    backgroundColor: active
                      ? colors.primary
                      : colors.surfaceSubtle,
                    borderColor: active ? colors.primary : colors.borderStrong,
                  },
                ]}>
                <View
                  style={[
                    styles.catDot,
                    { backgroundColor: active ? '#FFFFFF' : cat.color },
                  ]}
                />
                <Text
                  style={[
                    styles.catPillText,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {cat.name} ({categoryCounts.get(cat.id) ?? 0})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Selected Strip in Multi Mode */}
        {mode === 'multi' && draftIds.length > 0 ? (
          <View style={styles.selectedStripWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.selectedStrip}>
              {draftIds.map((id, idx) => {
                const prod = productById.get(id);
                if (!prod) return null;
                return (
                  <Pressable
                    key={id}
                    onPress={() => handleToggleProduct(id)}
                    style={[
                      styles.selectedChip,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primary,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.selectedChipIndex,
                        { color: colors.primary },
                      ]}>
                      {idx + 1}.
                    </Text>
                    <Text
                      style={[
                        styles.selectedChipText,
                        { color: colors.primary },
                      ]}
                      numberOfLines={1}>
                      {prod.name}
                    </Text>
                    <X size={12} color={colors.primary} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {limitNotice ? (
          <Text style={[styles.limitNotice, { color: colors.primary }]}>
            {limitNotice}
          </Text>
        ) : null}
      </View>

      {/* Catalog Grid / List */}
      <FlatList
        key={`${viewMode}-${gridColumns}`}
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        numColumns={viewMode === 'GRID' ? gridColumns : 1}
        columnWrapperStyle={viewMode === 'GRID' ? styles.gridRow : undefined}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        renderItem={renderProductCard}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Sparkles size={24} color={colors.inkMuted} />
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              No encontramos productos
            </Text>
            <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
              Prueba con otro nombre o selecciona «Todos».
            </Text>
          </View>
        }
      />

      {/* Footer */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          },
        ]}>
        {mode === 'multi' ? (
          <>
            {draftIds.length > 0 ? (
              <Pressable
                onPress={() => {
                  setDraftIds([]);
                  setLimitNotice(null);
                }}
                style={[
                  styles.secondaryBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Trash2 size={15} color={colors.inkSecondary} />
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: colors.inkSecondary },
                  ]}>
                  Limpiar
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                onConfirm(draftIds);
                onClose();
              }}
              style={[
                styles.primaryBtn,
                { flex: 1, backgroundColor: colors.primary },
              ]}>
              <Check size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {draftIds.length > 0
                  ? `Guardar selección (${draftIds.length}/${maxSelect})`
                  : emptySelectionLabel || 'Usar modo automático'}
              </Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            onPress={onClose}
            style={[
              styles.secondaryBtn,
              {
                flex: 1,
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
              },
            ]}>
            <Text
              style={[
                styles.secondaryBtnText,
                { color: colors.inkSecondary },
              ]}>
              Cerrar
            </Text>
          </Pressable>
        )}
      </View>
    </>
  );

  return (
    <Modal
      visible={visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={onClose}>
      {isFullScreen ? (
        <ModalSafeAreaView
          avoidKeyboard
          style={[styles.fullContainer, { backgroundColor: colors.canvas }]}>
          {content}
        </ModalSafeAreaView>
      ) : (
        <ModalSafeBackdrop
          isFullScreen={false}
          avoidKeyboard
          style={styles.backdrop}>
          <View
            style={[
              styles.dialog,
              {
                backgroundColor: colors.canvas,
                borderColor: colors.borderStrong,
              },
            ]}>
            {content}
          </View>
        </ModalSafeBackdrop>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullContainer: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 740,
    height: '86%',
    maxHeight: 720,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 999,
  },
  toolbar: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  viewToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  viewToggleBtn: {
    width: 32,
    height: 32,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catPillsRow: {
    gap: 6,
    paddingRight: 8,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  catDotSmall: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  selectedStripWrap: {
    marginTop: 2,
  },
  selectedStrip: {
    gap: 6,
    paddingRight: 8,
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 180,
  },
  selectedChipIndex: {
    fontSize: 11,
    fontWeight: '800',
  },
  selectedChipText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  limitNotice: {
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    padding: 12,
    gap: 10,
  },
  gridRow: {
    gap: 10,
  },
  gridCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  gridMedia: {
    height: 104,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  gridInitial: {
    fontSize: 22,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.85)',
  },
  gridComboPill: {
    position: 'absolute',
    left: 7,
    top: 7,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  gridComboPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  gridCheckBadge: {
    position: 'absolute',
    right: 7,
    top: 7,
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridBody: {
    padding: 9,
    gap: 5,
  },
  gridName: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
  },
  gridFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 13,
    borderWidth: 1.5,
  },
  listThumbWrap: {
    width: 52,
    height: 52,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbInitial: {
    fontSize: 15,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.9)',
  },
  listBody: {
    flex: 1,
    gap: 4,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  comboBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  comboBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  catInlineText: {
    fontSize: 12,
  },
  productPrice: {
    fontSize: 13,
    fontWeight: '800',
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkNumber: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
