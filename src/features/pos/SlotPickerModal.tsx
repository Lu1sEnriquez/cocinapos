import { Image } from 'expo-image';
import { resolveProductImageSource } from '@/utils/productImage';
import { Trash2, UtensilsCrossed, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SeedProductMeta } from '@/data/seed/taqueriaSeed';
import { useAppTheme } from '@/ui/useAppTheme';

interface SlotPickerModalProps {
  visible: boolean;
  slotIndex: number | null;
  currentProductId: string | null;
  products: readonly SeedProductMeta[];
  onClose: () => void;
  onSelectProduct: (productId: string | null) => void;
}

export function SlotPickerModal({
  visible,
  slotIndex,
  currentProductId,
  products,
  onClose,
  onSelectProduct,
}: SlotPickerModalProps) {
  const { colors } = useAppTheme();
  if (!visible || slotIndex === null) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View>
              <Text style={[styles.title, { color: colors.ink }]}>
                Asignar celda #{slotIndex + 1}
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
                Elige el producto para esta posición exacta o déjala vacía
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>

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

            {products.map((meta) => {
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
                  {isCurrent ? (
                    <Text style={[styles.tag, { color: colors.primary }]}>
                      Actual
                    </Text>
                  ) : null}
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
    backgroundColor: 'rgba(15, 23, 30, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '82%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  list: {
    padding: 14,
    gap: 8,
  },
  clearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 4,
  },
  clearText: {
    fontSize: 14,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  name: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  tag: {
    fontSize: 12,
    fontWeight: '800',
  },
});
