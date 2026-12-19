import {
  ChevronRight,
  Layers,
  Plus,
  Tag,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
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
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import type {
  SeedCategory,
  SeedProductMeta,
  SeedStation,
} from '@/data/seed/taqueriaSeed';
import type { ProductVariant, VariantStoreOverride } from '@/domain/types';
import { CatalogSelectionModal } from '@/features/admin/CatalogSelectionModal';
import { showAppAlert } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';

const STATION_COLORS = [
  '#0F4C5C',
  '#C2410C',
  '#256D43',
  '#1E4B8F',
  '#6D28D9',
  '#B45309',
  '#475569',
];

interface StationsManagerPanelProps {
  storeId: string;
  stations: readonly SeedStation[];
  categories: readonly SeedCategory[];
  products: readonly SeedProductMeta[];
  variants: readonly ProductVariant[];
  overrides: readonly VariantStoreOverride[];
  onAddStation: (input: { name: string; color?: string }) => SeedStation;
  onUpdateStation: (id: string, patch: { name?: string; color?: string }) => void;
  onDeleteStation: (id: string) => void;
  onAssignProducts: (
    stationId: string,
    productIds: readonly string[],
    mode: 'REPLACE' | 'ADD'
  ) => void;
  onToast: (message: string) => void;
}

export function StationsManagerPanel({
  storeId,
  stations,
  categories,
  products,
  variants,
  overrides,
  onAddStation,
  onUpdateStation,
  onDeleteStation,
  onAssignProducts,
  onToast,
}: StationsManagerPanelProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isTablet = width >= 680;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [colorInput, setColorInput] = useState(STATION_COLORS[0]);
  const [draftProductIds, setDraftProductIds] = useState<string[]>([]);
  const [pickerMode, setPickerMode] = useState<'PRODUCTS' | 'CATEGORIES' | null>(null);

  const productIdsByStation = useMemo(() => {
    const defaultVariantByProduct = new Map<string, string>();
    for (const v of variants) {
      if (v.isDefault || !defaultVariantByProduct.has(v.productId)) {
        defaultVariantByProduct.set(v.productId, v.id);
      }
    }
    const stationByVariant = new Map<string, string | null>();
    for (const o of overrides) {
      if (o.storeId === storeId && o.diningOptionId === null) {
        stationByVariant.set(o.variantId, o.stationId);
      }
    }
    const map = new Map<string, string[]>();
    for (const st of stations) map.set(st.id, []);
    for (const meta of products) {
      const defVarId = defaultVariantByProduct.get(meta.product.id);
      const stId = defVarId ? (stationByVariant.get(defVarId) ?? null) : null;
      if (stId && map.has(stId)) {
        map.get(stId)!.push(meta.product.id);
      }
    }
    return map;
  }, [storeId, stations, products, variants, overrides]);

  const openCreate = () => {
    setEditingId(null);
    setNameInput('');
    setColorInput(STATION_COLORS[stations.length % STATION_COLORS.length]);
    setDraftProductIds([]);
    setPickerMode(null);
    setModalOpen(true);
  };

  const openEdit = (station: SeedStation) => {
    setEditingId(station.id);
    setNameInput(station.name);
    setColorInput(station.color || STATION_COLORS[0]);
    setDraftProductIds([...(productIdsByStation.get(station.id) ?? [])]);
    setPickerMode(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setPickerMode(null);
    setEditingId(null);
  };

  const handleSave = () => {
    try {
      let targetId = editingId;
      if (editingId) {
        onUpdateStation(editingId, { name: nameInput, color: colorInput });
      } else {
        const created = onAddStation({ name: nameInput, color: colorInput });
        targetId = created.id;
      }
      if (targetId) {
        onAssignProducts(targetId, draftProductIds, 'REPLACE');
      }
      onToast(
        editingId ? 'Grupo de impresora actualizado' : 'Grupo de impresora creado'
      );
      closeModal();
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  };

  const handleDeleteCurrent = () => {
    if (!editingId) return;
    const station = stations.find((s) => s.id === editingId);
    if (!station) return;
    const count = productIdsByStation.get(station.id)?.length ?? 0;
    const msg =
      count > 0
        ? `Se eliminará "${station.name}". Los ${count} artículo(s) asignados quedarán en "Sin cocina" hasta que los reasignes.`
        : `¿Seguro que deseas eliminar el grupo "${station.name}"?`;
    showAppAlert({
      title: 'Eliminar grupo',
      message: msg,
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            onDeleteStation(station.id);
            closeModal();
            onToast(`Grupo "${station.name}" eliminado`);
          },
        },
      ],
    });
  };

  const draftProductSet = useMemo(() => new Set(draftProductIds), [draftProductIds]);

  const fullyAssignedCategoryIds = useMemo(() => {
    const matched: string[] = [];
    for (const cat of categories) {
      const catProducts = products.filter((p) => p.product.categoryId === cat.id);
      if (
        catProducts.length > 0 &&
        catProducts.every((p) => draftProductSet.has(p.product.id))
      ) {
        matched.push(cat.id);
      }
    }
    return matched;
  }, [categories, products, draftProductSet]);

  const renderModalBody = () => (
    <>
      <View
        style={[
          styles.modalHeader,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <Pressable onPress={closeModal} style={styles.closeBtn} hitSlop={8}>
          <X size={20} color={colors.ink} />
        </Pressable>
        <Text style={[styles.modalTitle, { color: colors.ink }]} numberOfLines={1}>
          {editingId ? 'Editar grupo' : 'Crear grupo de impresora'}
        </Text>
        <Pressable
          onPress={handleSave}
          style={[styles.headerSaveBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.headerSaveBtnText}>Guardar</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.modalScroll}
        contentContainerStyle={styles.modalContent}
        keyboardShouldPersistTaps="handled">
        <View
          style={[
            styles.formSection,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Nombre del grupo
            </Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Ej. Ticketera Pedidos, Plancha, Barra, Trompo..."
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  color: colors.ink,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Color identificador
            </Text>
            <View style={styles.colorRow}>
              {STATION_COLORS.map((hex) => {
                const active = colorInput === hex;
                return (
                  <Pressable
                    key={hex}
                    onPress={() => setColorInput(hex)}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: hex },
                      active && [
                        styles.colorSwatchActive,
                        { borderColor: colors.ink },
                      ],
                    ]}
                  />
                );
              })}
            </View>
          </View>
        </View>

        <View
          style={[
            styles.formSection,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            ¿Qué artículos van a este grupo?
          </Text>
          <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
            Luego activa este grupo dentro de tus Impresoras o Pantallas KDS. Si activas
            2 grupos en una misma tiquetera, saldrá 1 ticket separado por cada grupo.
          </Text>

          <Pressable
            onPress={() => setPickerMode('CATEGORIES')}
            style={({ pressed }) => [
              styles.selectorCard,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View
              style={[
                styles.selectorIcon,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <Tag size={17} color={colors.primary} />
            </View>
            <View style={styles.selectorInfo}>
              <Text style={[styles.selectorTitle, { color: colors.ink }]}>
                Asignar por categorías
              </Text>
              <Text style={[styles.selectorSub, { color: colors.inkSecondary }]}>
                {fullyAssignedCategoryIds.length === 0
                  ? 'Agrega o quita categorías completas'
                  : fullyAssignedCategoryIds.length === 1
                    ? '1 categoría completa seleccionada'
                    : `${fullyAssignedCategoryIds.length} categorías completas seleccionadas`}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.inkMuted} />
          </Pressable>

          <Pressable
            onPress={() => setPickerMode('PRODUCTS')}
            style={({ pressed }) => [
              styles.selectorCard,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View
              style={[
                styles.selectorIcon,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <UtensilsCrossed size={17} color={colors.primary} />
            </View>
            <View style={styles.selectorInfo}>
              <Text style={[styles.selectorTitle, { color: colors.ink }]}>
                Elegir artículos uno por uno
              </Text>
              <Text style={[styles.selectorSub, { color: colors.inkSecondary }]}>
                {draftProductIds.length === 0
                  ? 'Ningún artículo seleccionado'
                  : draftProductIds.length === 1
                    ? '1 artículo seleccionado'
                    : `${draftProductIds.length} artículos seleccionados`}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.inkMuted} />
          </Pressable>
        </View>

        {editingId ? (
          <Pressable
            onPress={handleDeleteCurrent}
            style={[
              styles.deleteBtn,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
              },
            ]}>
            <Trash2 size={16} color={colors.danger} />
            <Text style={[styles.deleteBtnText, { color: colors.danger }]}>
              Eliminar grupo
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </>
  );

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.headerRow}>
          <View style={styles.headerInfo}>
            <View style={styles.titleRow}>
              <Layers size={18} color={colors.primary} />
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Grupos de impresora / Estaciones
              </Text>
            </View>
            <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
              Organiza tus áreas de preparación (ej. Plancha, Barra, Trompo, Empaque) y
              asigna qué categorías o artículos salen en cada una.
            </Text>
          </View>
          <Pressable
            onPress={openCreate}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Crear grupo</Text>
          </Pressable>
        </View>

        {stations.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              Aún no hay grupos creados
            </Text>
            <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
              Crea un grupo para separar comandas por área en tus tiqueteras y pantallas
              KDS.
            </Text>
          </View>
        ) : (
          <View style={[styles.listGrid, isTablet && styles.listGridTablet]}>
            {stations.map((station) => {
              const count = productIdsByStation.get(station.id)?.length ?? 0;
              return (
                <Pressable
                  key={station.id}
                  onPress={() => openEdit(station)}
                  style={({ pressed }) => [
                    styles.groupCard,
                    isTablet && styles.groupCardTablet,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}>
                  <View
                    style={[
                      styles.groupDot,
                      { backgroundColor: station.color || colors.primary },
                    ]}
                  />
                  <View style={styles.groupInfo}>
                    <Text
                      style={[styles.groupName, { color: colors.ink }]}
                      numberOfLines={1}>
                      {station.name}
                    </Text>
                    <Text style={[styles.groupMeta, { color: colors.inkSecondary }]}>
                      {count === 0
                        ? 'Sin artículos asignados'
                        : count === 1
                          ? '1 artículo asignado'
                          : `${count} artículos asignados`}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.inkMuted} />
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <Modal
        visible={modalOpen}
        animationType={isTablet ? 'fade' : 'slide'}
        transparent={isTablet}
        presentationStyle={isTablet ? 'overFullScreen' : 'fullScreen'}
        onRequestClose={closeModal}>
        {isTablet ? (
          <Pressable style={styles.tabletBackdrop} onPress={closeModal}>
            <Pressable
              onPress={() => {}}
              style={[
                styles.tabletSheet,
                {
                  backgroundColor: colors.canvas,
                  borderColor: colors.borderStrong,
                },
              ]}>
              {renderModalBody()}
            </Pressable>
          </Pressable>
        ) : (
          <ModalSafeAreaView
            style={[styles.phoneContainer, { backgroundColor: colors.canvas }]}
            edges={['top', 'bottom', 'left', 'right']}>
            {renderModalBody()}
          </ModalSafeAreaView>
        )}
      </Modal>

      {pickerMode ? (
        <CatalogSelectionModal
          visible
          mode={pickerMode}
          title={
            pickerMode === 'CATEGORIES'
              ? `Categorías para ${nameInput.trim() || 'este grupo'}`
              : `Artículos para ${nameInput.trim() || 'este grupo'}`
          }
          subtitle={
            pickerMode === 'CATEGORIES'
              ? 'Los productos de las categorías seleccionadas se agregarán al grupo.'
              : 'Marca los artículos que deben enviarse a este grupo.'
          }
          selectedIds={
            pickerMode === 'CATEGORIES' ? fullyAssignedCategoryIds : draftProductIds
          }
          categories={categories}
          products={products}
          variants={variants}
          onClose={() => setPickerMode(null)}
          onApply={(nextIds) => {
            if (pickerMode === 'CATEGORIES') {
              const prevFullSet = new Set(fullyAssignedCategoryIds);
              const nextCatSet = new Set(nextIds);
              const updated = new Set(draftProductIds);
              for (const meta of products) {
                const catId = meta.product.categoryId;
                if (!catId) continue;
                if (nextCatSet.has(catId)) {
                  updated.add(meta.product.id);
                } else if (prevFullSet.has(catId) && !nextCatSet.has(catId)) {
                  updated.delete(meta.product.id);
                }
              }
              setDraftProductIds(Array.from(updated));
            } else {
              setDraftProductIds(nextIds);
            }
            setPickerMode(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  panel: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerInfo: {
    flex: 1,
    minWidth: 210,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
  },
  panelSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 20,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  listGrid: {
    gap: 10,
  },
  listGridTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 13,
    borderWidth: 1,
  },
  groupCardTablet: {
    width: '48.5%',
  },
  groupDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  groupInfo: {
    flex: 1,
    gap: 2,
  },
  groupName: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  groupMeta: {
    fontSize: 12,
  },
  phoneContainer: {
    flex: 1,
  },
  tabletBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  tabletSheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
  },
  headerSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  headerSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  modalScroll: {
    flex: 1,
  },
  modalContent: {
    padding: 16,
    gap: 14,
  },
  formSection: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  fieldHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSwatchActive: {
    transform: [{ scale: 1.14 }],
  },
  selectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  selectorIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorInfo: {
    flex: 1,
    gap: 2,
  },
  selectorTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  selectorSub: {
    fontSize: 12,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
