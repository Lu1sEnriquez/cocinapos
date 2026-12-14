import { Ban, CheckCircle2, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import { useAppTheme } from '@/ui/useAppTheme';

interface Availability86ModalProps {
  visible: boolean;
  catalog: TaqueriaCatalogSnapshot;
  onClose: () => void;
  onToggle: (variantId: string, nextAvailable: boolean) => Promise<void>;
}

export function Availability86Modal({
  visible,
  catalog,
  onClose,
  onToggle,
}: Availability86ModalProps) {
  const { colors } = useAppTheme();
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View>
              <Text style={[styles.kicker, { color: colors.danger }]}>
                CONTROL EN VIVO
              </Text>
              <Text style={[styles.title, { color: colors.ink }]}>Agotados (86)</Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
                Bloquear un artículo aquí lo deshabilita al instante en Caja y Combos.
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {catalog.variants.map((variant) => {
              const product = catalog.products.find(
                (p) => p.product.id === variant.productId
              )?.product;
              if (!product) return null;
              const cfg = resolveVariantConfig(
                variant,
                catalog.overrides,
                catalog.storeId,
                null
              );
              const stationName = catalog.stations.find(
                (s) => s.id === cfg.stationId
              )?.name;

              return (
                <View
                  key={variant.id}
                  style={[
                    styles.row,
                    {
                      borderColor: cfg.isAvailable ? colors.border : colors.dangerBorder,
                      backgroundColor: cfg.isAvailable
                        ? colors.surfaceSubtle
                        : colors.dangerSoft,
                    },
                  ]}>
                  <View style={styles.rowInfo}>
                    <Text style={[styles.name, { color: colors.ink }]}>
                      {product.name}
                      {variant.option1Value ? ` (${variant.option1Value})` : ''}
                    </Text>
                    <Text
                      style={[
                        styles.meta,
                        { color: cfg.isAvailable ? colors.inkSecondary : colors.danger },
                      ]}>
                      {stationName ?? 'General'} ·{' '}
                      {cfg.isAvailable ? 'Disponible' : 'AGOTADO (86)'}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => void onToggle(variant.id, !cfg.isAvailable)}
                    style={[
                      styles.toggleBtn,
                      {
                        backgroundColor: cfg.isAvailable
                          ? colors.danger
                          : colors.success,
                      },
                    ]}>
                    {cfg.isAvailable ? (
                      <Ban size={14} color="#FFFFFF" />
                    ) : (
                      <CheckCircle2 size={14} color="#FFFFFF" />
                    )}
                    <Text style={styles.toggleText}>
                      {cfg.isAvailable ? 'Marcar 86' : 'Reactivar'}
                    </Text>
                  </Pressable>
                </View>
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
    backgroundColor: 'rgba(15, 23, 30, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '85%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 18,
    borderBottomWidth: 1,
    gap: 12,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  list: {
    padding: 16,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 12,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
    fontWeight: '600',
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  toggleText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
