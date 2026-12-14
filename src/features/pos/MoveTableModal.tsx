import { ArrowRightLeft, X } from 'lucide-react-native';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import { useAppTheme } from '@/ui/useAppTheme';

interface MoveTableModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  onClose: () => void;
  onMove: (targetTableId: string | null) => Promise<void>;
}

export function MoveTableModal({
  visible,
  order,
  tables,
  openOrders,
  onClose,
  onMove,
}: MoveTableModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!visible || !order) return null;

  const occupiedTableIds = new Set(
    openOrders
      .filter((o) => o.id !== order.id && o.tableId)
      .map((o) => o.tableId!)
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.titleRow}>
              <ArrowRightLeft size={18} color={colors.primary} />
              <Text style={[styles.title, { color: colors.ink }]}>
                Mover {order.displayNumber} a otra mesa
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            <Pressable
              onPress={() => {
                void onMove(null).then(onClose);
              }}
              style={[
                styles.row,
                {
                  borderColor:
                    order.tableId === null ? colors.primary : colors.border,
                  backgroundColor:
                    order.tableId === null
                      ? colors.primarySoft
                      : colors.surfaceSubtle,
                },
              ]}>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>
                Mostrador (sin mesa)
              </Text>
              {order.tableId === null ? (
                <Text style={[styles.currentTag, { color: colors.primary }]}>
                  Actual
                </Text>
              ) : null}
            </Pressable>

            {tables.map((tbl) => {
              const isCurrent = order.tableId === tbl.id;
              const isOccupied = occupiedTableIds.has(tbl.id);

              return (
                <Pressable
                  key={tbl.id}
                  disabled={isOccupied}
                  onPress={() => {
                    void onMove(tbl.id).then(onClose);
                  }}
                  style={[
                    styles.row,
                    {
                      borderColor: isCurrent ? colors.primary : colors.border,
                      backgroundColor: isCurrent
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                    isOccupied && styles.disabled,
                  ]}>
                  <View>
                    <Text style={[styles.rowTitle, { color: colors.ink }]}>
                      {tbl.name}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                      {tbl.zone} · Capacidad {tbl.capacity}
                    </Text>
                  </View>
                  {isCurrent ? (
                    <Text style={[styles.currentTag, { color: colors.primary }]}>
                      Actual
                    </Text>
                  ) : isOccupied ? (
                    <Text style={[styles.occupiedTag, { color: colors.warning }]}>
                      Ocupada
                    </Text>
                  ) : (
                    <Text style={[styles.freeTag, { color: colors.success }]}>
                      Libre
                    </Text>
                  )}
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
    backgroundColor: 'rgba(15, 23, 30, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    height: '80%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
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
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  disabled: {
    opacity: 0.48,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12,
  },
  currentTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  occupiedTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  freeTag: {
    fontSize: 12,
    fontWeight: '700',
  },
});
