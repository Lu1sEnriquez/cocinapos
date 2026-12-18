import { Image } from 'expo-image';
import { Folder, Trash2, UtensilsCrossed, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SeedCategory, SeedProductMeta } from '@/data/seed/taqueriaSeed';
import { useAppTheme } from '@/ui/useAppTheme';
import { resolveProductImageSource } from '@/utils/productImage';

export const CATEGORY_SLOT_PREFIX = 'cat:';

interface SlotPickerModalProps {
  visible: boolean;
  slotIndex: number | null;
  currentProductId: string | null;
  products: readonly SeedProductMeta[];
  categories?: readonly SeedCategory[];
  onClose: () => void;
  onSelectProduct: (slotValue: string | null) => void;
}

export function SlotPickerModal({
  visible,
  slotIndex,
  currentProductId,
  products,
  categories = [],
  onClose,
  onSelectProduct,
}: SlotPickerModalProps) {
  const { colors } = useAppTheme();
  const [tab, setTab] = useState<'PRODUCTS' | 'CATEGORIES'>('PRODUCTS');

  if (!visible || slotIndex === null) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: colors.ink }]}>
                Asignar celda #{slotIndex + 1}
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
                Elige un producto, un acceso rápido a categoría o déjala vacía
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>

          {categories.length > 0 ? (
            <View style={[styles.tabsRow, { borderBottomColor: colors.border }]}>
              {(
                [
                  { id: 'PRODUCTS', label: `Productos (${products.length})` },
                  { id: 'CATEGORIES', label: `Categorías (${categories.length})` },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setTab(item.id)}
                    style={[
                      styles.tabBtn,
                      {
                        borderBottomColor: active ? colors.primary : 'transparent',
                      },
                    ]}>
                    <Text
                      style={[
                        styles.tabText,
                        { color: active ? colors.primary : colors.inkSecondary },
                      ]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <ScrollView contentContainerStyle={styles.list}>
            {currentProductId ? (
              <Pressable
                onPress={() => {
                  onSelectProduct(null);
                  onClose();
                }}
                style={[
                  styles.clearRow,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}>
                <Trash2 size={16} color={colors.danger} />
                <Text style={[styles.clearText, { color: colors.danger }]}>
                  Dejar esta celda vacía (hueco)
                </Text>
              </Pressable>
            ) : null}

            {tab === 'CATEGORIES'
              ? categories.map((cat) => {
                  const slotVal = `${CATEGORY_SLOT_PREFIX}${cat.id}`;
                  const isCurrent = slotVal === currentProductId;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => {
                        onSelectProduct(slotVal);
                        onClose();
                      }}
                      style={[
                        styles.row,
                        {
                          borderColor: isCurrent ? colors.primary : colors.border,
                          backgroundColor: isCurrent
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <View
                        style={[
                          styles.thumb,
                          { backgroundColor: cat.imageUrl ? '#FFFFFF' : cat.color },
                        ]}>
                        {cat.imageUrl ? (
                          <Image
                            source={resolveProductImageSource(cat.imageUrl)}
                            style={styles.fillImg}
                            contentFit="cover"
                          />
                        ) : (
                          <Folder size={17} color="#FFFFFF" />
                        )}
                      </View>
                      <View style={styles.rowBody}>
                        <Text style={[styles.name, { color: colors.ink }]}>
                          {cat.name}
                        </Text>
                        <Text style={[styles.meta, { color: colors.inkSecondary }]}>
                          Carpeta de categoría
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              : products.map((meta) => {
                  const isCurrent = meta.product.id === currentProductId;
                  return (
                    <Pressable
                      key={meta.product.id}
                      onPress={() => {
                        onSelectProduct(meta.product.id);
                        onClose();
                      }}
                      style={[
                        styles.row,
                        {
                          borderColor: isCurrent ? colors.primary : colors.border,
                          backgroundColor: isCurrent
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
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
                          <UtensilsCrossed size={16} color={colors.inkSecondary} />
                        )}
                      </View>
                      <Text style={[styles.name, { color: colors.ink }]}>
                        {meta.product.name}
                      </Text>
                    </Pressable>
                  );
                })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '80%',
    borderRadius: 18,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerText: {
    flex: 1,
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
  },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderBottomWidth: 2,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  list: {
    padding: 12,
    gap: 8,
  },
  clearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  clearText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  rowBody: {
    flex: 1,
    gap: 1,
  },
  name: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  meta: {
    fontSize: 11.5,
  },
});
