import { Bell, Check } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OrderItemDraft } from '@/domain/types';
import { useAppTheme } from '@/ui/useAppTheme';

function formatSeatTag(seatNumber: number): string {
  return seatNumber === 0 ? 'Centro' : `P${seatNumber}`;
}

interface ReadyItemsPanelProps {
  items: readonly OrderItemDraft[];
  showSeatLabel?: boolean;
  onServeAll: () => void;
  onServeItem: (item: OrderItemDraft) => void;
}

export function ReadyItemsPanel({
  items,
  showSeatLabel = false,
  onServeAll,
  onServeItem,
}: ReadyItemsPanelProps) {
  const { colors } = useAppTheme();

  if (items.length === 0) return null;

  return (
    <View
      style={[
        styles.section,
        {
          backgroundColor: colors.successSoft,
          borderColor: colors.successBorder,
        },
      ]}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Bell size={15} color={colors.success} />
          <Text style={[styles.title, { color: colors.success }]}>
            Listos para servir ({items.length})
          </Text>
        </View>
        <Pressable
          onPress={onServeAll}
          style={[styles.serveAllBtn, { backgroundColor: colors.success }]}>
          <Check size={13} color="#FFFFFF" />
          <Text style={styles.serveAllText}>Servir todo</Text>
        </Pressable>
      </View>

      {items.map((item) => (
        <View
          key={item.id}
          style={[styles.itemRow, { borderTopColor: colors.successBorder }]}>
          <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={2}>
            {item.quantity}× {item.productNameSnapshot}
            {item.variantNameSnapshot ? ` (${item.variantNameSnapshot})` : ''}
            {showSeatLabel ? ` · ${formatSeatTag(item.seatNumber)}` : ''}
          </Text>
          <Pressable
            onPress={() => onServeItem(item)}
            style={[
              styles.serveOneBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.success,
              },
            ]}>
            <Text style={[styles.serveOneText, { color: colors.success }]}>
              Servir
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
  },
  serveAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: 10,
  },
  serveAllText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  itemName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  serveOneBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serveOneText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
