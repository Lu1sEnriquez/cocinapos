import {
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Tag,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {
  SeedCategory,
  SeedProductMeta,
  SeedStation,
} from '@/data/seed/taqueriaSeed';
import type { ProductVariant, VariantStoreOverride } from '@/domain/types';
import { CatalogSelectionModal } from '@/features/admin/CatalogSelectionModal';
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
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [colorInput, setColorInput] = useState(STATION_COLORS[0]);
  const [pickerState, setPickerState] = useState<{
    station: SeedStation;
    mode: 'PRODUCTS' | 'CATEGORIES';
  } | null>(null);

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
    setFormOpen(true);
  };

  const openEdit = (station: SeedStation) => {
    setEditingId(station.id);
    setNameInput(station.name);
    setColorInput(station.color || STATION_COLORS[0]);
    setFormOpen(true);
  };

  const handleSave = () => {
    try {
      if (editingId) {
        onUpdateStation(editingId, { name: nameInput, color: colorInput });
        onToast('Grupo de impresora / estación actualizado');
      } else {
        onAddStation({ name: nameInput, color: colorInput });
        onToast('Grupo de impresora / estación creado');
      }
      setFormOpen(false);
      setEditingId(null);
      setNameInput('');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  };

  const handleDelete = (station: SeedStation) => {
    const count = productIdsByStation.get(station.id)?.length ?? 0;
    const msg =
      count > 0
        ? `Se eliminará "${station.name}". Los ${count} artículo(s) asignados quedarán en "Sin cocina" hasta que los reasignes.`
        : `¿Eliminar el grupo "${station.name}"?`;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) {
        onDeleteStation(station.id);
        onToast(`Grupo "${station.name}" eliminado`);
      }
      return;
    }
    Alert.alert('Eliminar grupo', msg, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          onDeleteStation(station.id);
          onToast(`Grupo "${station.name}" eliminado`);
        },
      },
    ]);
  };

  const selectedIdsForPicker = useMemo(() => {
    if (!pickerState) return [];
    const assignedProducts = new Set(
      productIdsByStation.get(pickerState.station.id) ?? []
    );
    if (pickerState.mode === 'PRODUCTS') {
      return Array.from(assignedProducts);
    }
    // Pre-select categories whose products are ALL currently assigned to this station
    const matchedCats: string[] = [];
    for (const cat of categories) {
      const catProducts = products.filter((p) => p.product.categoryId === cat.id);
      if (
        catProducts.length > 0 &&
        catProducts.every((p) => assignedProducts.has(p.product.id))
      ) {
        matchedCats.push(cat.id);
      }
    }
    return matchedCats;
  }, [pickerState, productIdsByStation, categories, products]);

  return (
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
            Crea tus áreas (ej. Plancha, Barra, Trompo, Bebidas, Empaque) y asigna qué
            categorías o artículos van a cada una. Se usan en tiqueteras y pantallas
            KDS.
          </Text>
        </View>
        {!formOpen ? (
          <Pressable
            onPress={openCreate}
            style={[
              styles.addBtn,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
              },
            ]}>
            <Plus size={15} color={colors.primary} />
            <Text style={[styles.addBtnText, { color: colors.primary }]}>Crear</Text>
          </Pressable>
        ) : null}
      </View>

      {formOpen ? (
        <View
          style={[
            styles.formCard,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderStrong },
          ]}>
          <View style={styles.titleRow}>
            <FolderPlus size={15} color={colors.primary} />
            <Text style={[styles.formTitle, { color: colors.ink }]}>
              {editingId ? 'Editar grupo / estación' : 'Nuevo grupo / estación'}
            </Text>
          </View>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="Ej. Ticketera Pedidos, Trompo, Bebidas..."
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                color: colors.ink,
                backgroundColor: colors.surface,
              },
            ]}
          />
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
                    active && [styles.colorSwatchActive, { borderColor: colors.ink }],
                  ]}
                />
              );
            })}
          </View>
          <View style={styles.formActions}>
            <Pressable
              onPress={() => {
                setFormOpen(false);
                setEditingId(null);
                setNameInput('');
              }}
              style={[styles.outlineBtn, { borderColor: colors.borderStrong }]}>
              <Text style={[styles.outlineBtnText, { color: colors.inkSecondary }]}>
                Cancelar
              </Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.saveBtnText}>
                {editingId ? 'Guardar' : 'Agregar grupo'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {stations.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
          No hay grupos creados todavía. Crea uno para separar tus comandas por área.
        </Text>
      ) : (
        <View style={styles.listStack}>
          {stations.map((station) => {
            const count = productIdsByStation.get(station.id)?.length ?? 0;
            return (
              <View
                key={station.id}
                style={[
                  styles.stationCard,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <View style={styles.stationTop}>
                  <View style={styles.stationIdentity}>
                    <View
                      style={[
                        styles.stationDot,
                        { backgroundColor: station.color || colors.primary },
                      ]}
                    />
                    <View style={styles.stationInfo}>
                      <Text style={[styles.stationName, { color: colors.ink }]}>
                        {station.name}
                      </Text>
                      <Text style={[styles.stationMeta, { color: colors.inkSecondary }]}>
                        {count === 0
                          ? 'Sin artículos asignados'
                          : count === 1
                            ? '1 artículo asignado'
                            : `${count} artículos asignados`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.iconActions}>
                    <Pressable
                      onPress={() => openEdit(station)}
                      style={[
                        styles.iconBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}
                      hitSlop={6}>
                      <Pencil size={14} color={colors.inkSecondary} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleDelete(station)}
                      style={[
                        styles.iconBtn,
                        {
                          borderColor: colors.dangerBorder,
                          backgroundColor: colors.dangerSoft,
                        },
                      ]}
                      hitSlop={6}>
                      <Trash2 size={14} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.assignRow}>
                  <Pressable
                    onPress={() => setPickerState({ station, mode: 'CATEGORIES' })}
                    style={[
                      styles.assignBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <Tag size={13} color={colors.primary} />
                    <Text style={[styles.assignBtnText, { color: colors.ink }]}>
                      Asignar categorías
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPickerState({ station, mode: 'PRODUCTS' })}
                    style={[
                      styles.assignBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <UtensilsCrossed size={13} color={colors.primary} />
                    <Text style={[styles.assignBtnText, { color: colors.ink }]}>
                      Elegir artículos ({count})
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {pickerState ? (
        <CatalogSelectionModal
          visible
          mode={pickerState.mode}
          title={
            pickerState.mode === 'CATEGORIES'
              ? `Categorías para ${pickerState.station.name}`
              : `Artículos para ${pickerState.station.name}`
          }
          subtitle={
            pickerState.mode === 'CATEGORIES'
              ? 'Los productos de las categorías seleccionadas se enviarán a este grupo.'
              : 'Marca los artículos que deben enviarse a esta tiquetera o pantalla KDS.'
          }
          selectedIds={selectedIdsForPicker}
          categories={categories}
          products={products}
          variants={variants}
          onClose={() => setPickerState(null)}
          onApply={(nextIds) => {
            if (pickerState.mode === 'CATEGORIES') {
              const catSet = new Set(nextIds);
              const matchingProductIds = products
                .filter((p) => p.product.categoryId && catSet.has(p.product.categoryId))
                .map((p) => p.product.id);
              onAssignProducts(pickerState.station.id, matchingProductIds, 'ADD');
              onToast(
                `${matchingProductIds.length} artículo(s) asignados a ${pickerState.station.name}`
              );
            } else {
              onAssignProducts(pickerState.station.id, nextIds, 'REPLACE');
              onToast(
                `${pickerState.station.name}: ${nextIds.length} artículo(s) asignados`
              );
            }
            setPickerState(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerInfo: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  addBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  formCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  formTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorSwatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSwatchActive: {
    transform: [{ scale: 1.12 }],
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  outlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  saveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 12.5,
    fontStyle: 'italic',
  },
  listStack: {
    gap: 10,
  },
  stationCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  stationTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stationIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stationDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  stationInfo: {
    flex: 1,
    gap: 1,
  },
  stationName: {
    fontSize: 14,
    fontWeight: '800',
  },
  stationMeta: {
    fontSize: 12,
  },
  iconActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  assignBtn: {
    flex: 1,
    minWidth: 135,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
  },
  assignBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
