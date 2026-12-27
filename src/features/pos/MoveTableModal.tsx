import { ArrowRightLeft, GitMerge, X } from 'lucide-react-native';
import { useState } from 'react';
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
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

interface MoveTableModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  onClose: () => void;
  onMove: (targetTableId: string | null) => Promise<void>;
  onMergeIntoOccupied?: (targetOrderId: string) => Promise<void>;
  onSwapWithOccupied?: (targetOrderId: string) => Promise<void>;
}

export function MoveTableModal({
  visible,
  order,
  tables,
  openOrders,
  onClose,
  onMove,
  onMergeIntoOccupied,
  onSwapWithOccupied,
}: MoveTableModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  const [selectedOccupiedTableId, setSelectedOccupiedTableId] = useState<string | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    kind: 'MERGE' | 'SWAP';
    targetOrderId: string;
    targetTableName: string;
    targetDisplayNumber: string;
  } | null>(null);

  if (!visible || !order) return null;

  const occupantByTableId = new Map<string, PersistedOrderRecord>();
  for (const openOrd of openOrders) {
    if (openOrd.id !== order.id && openOrd.tableId) {
      occupantByTableId.set(openOrd.tableId, openOrd);
    }
  }

  const handleClose = () => {
    setSelectedOccupiedTableId(null);
    setPendingConfirm(null);
    onClose();
  };

  const runAction = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      handleClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.titleRow}>
              <ArrowRightLeft size={18} color={colors.primary} />
              <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                Mover o unir #{order.displayNumber}
              </Text>
            </View>
            <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            <Text style={[styles.helperHint, { color: colors.inkSecondary }]}>
              Toca una mesa libre para mover en 1 toque, o una ocupada para unir cuentas
              o intercambiar mesa.
            </Text>

            <Pressable
              disabled={busy}
              onPress={() => {
                void runAction(() => onMove(null));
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
              const occupant = occupantByTableId.get(tbl.id) ?? null;
              const isOccupied = Boolean(occupant);
              const isExpanded =
                isOccupied && selectedOccupiedTableId === tbl.id;
              const canHandleOccupied = Boolean(
                onMergeIntoOccupied || (order.tableId && onSwapWithOccupied)
              );

              return (
                <View key={tbl.id} style={styles.tableBlock}>
                  <Pressable
                    disabled={busy || isCurrent || (isOccupied && !canHandleOccupied)}
                    onPress={() => {
                      if (isOccupied) {
                        setSelectedOccupiedTableId((prev) =>
                          prev === tbl.id ? null : tbl.id
                        );
                        return;
                      }
                      void runAction(() => onMove(tbl.id));
                    }}
                    style={[
                      styles.row,
                      {
                        borderColor: isCurrent
                          ? colors.primary
                          : isExpanded
                            ? colors.warning
                            : isOccupied
                              ? colors.warningBorder
                              : colors.border,
                        backgroundColor: isCurrent
                          ? colors.primarySoft
                          : isExpanded
                            ? colors.warningSoft
                            : colors.surfaceSubtle,
                      },
                      isOccupied && !canHandleOccupied && styles.disabled,
                    ]}>
                    <View style={styles.rowInfo}>
                      <Text style={[styles.rowTitle, { color: colors.ink }]}>
                        {tbl.name}
                      </Text>
                      <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                        {occupant
                          ? `Ocupada · #${occupant.displayNumber} · ${formatCurrencyCents(occupant.totalCents)}`
                          : `${tbl.zone || 'Salón'} · Capacidad ${tbl.capacity}`}
                      </Text>
                    </View>
                    {isCurrent ? (
                      <Text style={[styles.currentTag, { color: colors.primary }]}>
                        Actual
                      </Text>
                    ) : isOccupied ? (
                      <Text style={[styles.occupiedTag, { color: colors.warning }]}>
                        {isExpanded ? 'Elige acción' : 'Unir / Cambiar'}
                      </Text>
                    ) : (
                      <Text style={[styles.freeTag, { color: colors.success }]}>
                        Libre
                      </Text>
                    )}
                  </Pressable>

                  {isExpanded && occupant ? (
                    <View
                      style={[
                        styles.occupiedActionBox,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.warningBorder,
                        },
                      ]}>
                      {onMergeIntoOccupied ? (
                        <Pressable
                          disabled={busy}
                          onPress={() =>
                            setPendingConfirm({
                              kind: 'MERGE',
                              targetOrderId: occupant.id,
                              targetTableName: tbl.name,
                              targetDisplayNumber: occupant.displayNumber,
                            })
                          }
                          style={[
                            styles.occupiedActionBtn,
                            { backgroundColor: colors.primary },
                          ]}>
                          <GitMerge size={15} color="#FFFFFF" />
                          <Text style={styles.occupiedActionPrimaryText}>
                            Unir cuentas en {tbl.name}
                          </Text>
                        </Pressable>
                      ) : null}

                      {order.tableId && onSwapWithOccupied ? (
                        <Pressable
                          disabled={busy}
                          onPress={() =>
                            setPendingConfirm({
                              kind: 'SWAP',
                              targetOrderId: occupant.id,
                              targetTableName: tbl.name,
                              targetDisplayNumber: occupant.displayNumber,
                            })
                          }
                          style={[
                            styles.occupiedActionBtn,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.borderStrong,
                              borderWidth: 1,
                            },
                          ]}>
                          <ArrowRightLeft size={15} color={colors.ink} />
                          <Text
                            style={[
                              styles.occupiedActionSecondaryText,
                              { color: colors.ink },
                            ]}>
                            Intercambiar mesas
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          {pendingConfirm ? (
            <View style={styles.confirmOverlay}>
              <View
                style={[
                  styles.confirmCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.confirmTitle, { color: colors.ink }]}>
                  {pendingConfirm.kind === 'MERGE'
                    ? `¿Unir cuentas en ${pendingConfirm.targetTableName}?`
                    : `¿Intercambiar con ${pendingConfirm.targetTableName}?`}
                </Text>
                <Text style={[styles.confirmBody, { color: colors.inkSecondary }]}>
                  {pendingConfirm.kind === 'MERGE'
                    ? `Todos los artículos de #${order.displayNumber} pasarán a #${pendingConfirm.targetDisplayNumber} (${pendingConfirm.targetTableName}). Esta acción no se puede deshacer.`
                    : `Se cambiarán de lugar las cuentas #${order.displayNumber} y #${pendingConfirm.targetDisplayNumber} (${pendingConfirm.targetTableName}).`}
                </Text>
                <View style={styles.confirmActions}>
                  <Pressable
                    disabled={busy}
                    onPress={() => setPendingConfirm(null)}
                    style={[
                      styles.confirmCancelBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <Text style={[styles.confirmCancelText, { color: colors.ink }]}>
                      Cancelar
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => {
                      const snap = pendingConfirm;
                      setPendingConfirm(null);
                      if (snap.kind === 'MERGE' && onMergeIntoOccupied) {
                        void runAction(() => onMergeIntoOccupied(snap.targetOrderId));
                      } else if (snap.kind === 'SWAP' && onSwapWithOccupied) {
                        void runAction(() => onSwapWithOccupied(snap.targetOrderId));
                      }
                    }}
                    style={[
                      styles.confirmOkBtn,
                      { backgroundColor: colors.primary },
                    ]}>
                    <Text style={styles.confirmOkText}>
                      {pendingConfirm.kind === 'MERGE'
                        ? 'Sí, unir'
                        : 'Sí, intercambiar'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </ModalSafeBackdrop>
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
    height: '82%',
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
    padding: 16,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
  },
  closeBtn: {
    padding: 6,
  },
  list: {
    padding: 16,
    gap: 10,
  },
  helperHint: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 2,
  },
  tableBlock: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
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
    marginTop: 2,
  },
  currentTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  occupiedTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  freeTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  occupiedActionBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  occupiedActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  occupiedActionPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  occupiedActionSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  confirmOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 30, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 20,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  confirmTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  confirmBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  confirmCancelBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  confirmCancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmOkBtn: {
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  confirmOkText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
