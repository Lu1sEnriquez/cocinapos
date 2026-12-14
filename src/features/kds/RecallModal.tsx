import { RotateCcw, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatElapsedMinutes } from '@/utils/format';

interface RecallModalProps {
  visible: boolean;
  orders: readonly PersistedOrderRecord[];
  stationId: string | null;
  onClose: () => void;
  onRecallTicket: (orderId: string) => Promise<void>;
  onRecallItem: (orderId: string, itemId: string) => Promise<void>;
}

export function RecallModal({
  visible,
  orders,
  stationId,
  onClose,
  onRecallTicket,
  onRecallItem,
}: RecallModalProps) {
  const { colors } = useAppTheme();
  if (!visible) return null;

  const groupedTickets = orders
    .map((order) => {
      const comboParents = new Set(
        order.items
          .map((i) => i.parentItemId)
          .filter((id): id is string => Boolean(id))
      );
      const readyItems = order.items.filter((item) => {
        if (comboParents.has(item.id)) return false;
        if (item.prepStatus !== 'READY') return false;
        if (stationId && item.stationId !== stationId) return false;
        return true;
      });
      return { order, readyItems };
    })
    .filter((entry) => entry.readyItems.length > 0);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View>
              <Text style={[styles.title, { color: colors.ink }]}>
                Recuperar comandas (Recall)
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
                Regresa a preparación la comanda completa o un platillo específico
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {groupedTickets.length === 0 ? (
              <Text style={[styles.empty, { color: colors.inkMuted }]}>
                No hay comandas terminadas pendientes de entrega para recuperar.
              </Text>
            ) : (
              groupedTickets.map(({ order, readyItems }) => {
                const latestReady =
                  readyItems[0]?.readyAt ?? order.updatedAt;
                return (
                  <View
                    key={order.id}
                    style={[
                      styles.ticketBox,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <View style={styles.ticketTop}>
                      <View style={styles.ticketInfo}>
                        <Text style={[styles.ticketTitle, { color: colors.ink }]}>
                          {order.displayNumber} · {order.orderName ?? 'Mostrador'}
                        </Text>
                        <Text style={[styles.ticketMeta, { color: colors.inkMuted }]}>
                          {readyItems.length} platillo(s) · Listo hace{' '}
                          {formatElapsedMinutes(latestReady).label}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => void onRecallTicket(order.id)}
                        style={[
                          styles.recallAllBtn,
                          { backgroundColor: colors.primary },
                        ]}>
                        <RotateCcw size={14} color="#FFFFFF" />
                        <Text style={styles.recallAllText}>Comanda completa</Text>
                      </Pressable>
                    </View>

                    <View
                      style={[
                        styles.itemsWrap,
                        { borderTopColor: colors.border },
                      ]}>
                      {readyItems.map((item) => (
                        <View key={item.id} style={styles.itemRow}>
                          <View style={styles.itemTextCol}>
                            <Text style={[styles.itemName, { color: colors.ink }]}>
                              {item.quantity}× {item.productNameSnapshot}
                            </Text>
                            {item.modifiers.length > 0 ? (
                              <Text
                                style={[
                                  styles.itemMods,
                                  { color: colors.inkSecondary },
                                ]}>
                                {item.modifiers
                                  .map((m) => m.modifierNameSnapshot)
                                  .join(', ')}
                              </Text>
                            ) : null}
                          </View>
                          <Pressable
                            onPress={() => void onRecallItem(order.id, item.id)}
                            style={[
                              styles.itemRecallBtn,
                              {
                                borderColor: colors.borderStrong,
                                backgroundColor: colors.surface,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.itemRecallText,
                                { color: colors.inkSecondary },
                              ]}>
                              Solo este
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })
            )}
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
    maxWidth: 620,
    maxHeight: '86%',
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
    fontSize: 19,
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
    gap: 12,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: 32,
    fontSize: 14,
  },
  ticketBox: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  ticketTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    gap: 10,
  },
  ticketInfo: {
    flex: 1,
    gap: 2,
  },
  ticketTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  ticketMeta: {
    fontSize: 12,
  },
  recallAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  recallAllText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  itemsWrap: {
    borderTopWidth: 1,
    padding: 12,
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTextCol: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
  },
  itemMods: {
    fontSize: 12,
  },
  itemRecallBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  itemRecallText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
