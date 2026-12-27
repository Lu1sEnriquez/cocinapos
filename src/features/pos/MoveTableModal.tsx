import { ArrowRightLeft, GitMerge, ShoppingBag } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import type { FloorRoom } from '@/domain/tables/floorMap';
import { FloorTablePicker } from '@/features/tables/FloorTablePicker';
import { AppSheetModal } from '@/ui/AppSheetModal';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

interface MoveTableModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  rooms?: readonly FloorRoom[];
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  enableFloorMap?: boolean;
  showChairs?: boolean;
  showTableZoneAndCapacity?: boolean;
  onClose: () => void;
  onMove: (targetTableId: string | null) => Promise<void>;
  onMergeIntoOccupied?: (targetOrderId: string) => Promise<void>;
  onSwapWithOccupied?: (targetOrderId: string) => Promise<void>;
}

export function MoveTableModal({
  visible,
  order,
  rooms = [],
  tables,
  openOrders,
  enableFloorMap = true,
  showChairs = false,
  showTableZoneAndCapacity = false,
  onClose,
  onMove,
  onMergeIntoOccupied,
  onSwapWithOccupied,
}: MoveTableModalProps) {
  const { colors } = useAppTheme();
  const [selectedOccupied, setSelectedOccupied] = useState<{
    table: SeedDiningTable;
    occupant: PersistedOrderRecord;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    kind: 'MERGE' | 'SWAP';
    targetOrderId: string;
    targetTableName: string;
    targetDisplayNumber: string;
  } | null>(null);

  if (!visible || !order) return null;

  const canHandleOccupied = Boolean(
    onMergeIntoOccupied || (order.tableId && onSwapWithOccupied)
  );

  const handleClose = () => {
    setSelectedOccupied(null);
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
    <AppSheetModal
      visible={visible}
      title={`Mover o unir #${order.displayNumber}`}
      subtitle="Toca una mesa libre para mover o una ocupada para unir / cambiar"
      leadingIcon={<ArrowRightLeft size={18} color={colors.primary} />}
      maxWidth={680}
      sheetHeight="86%"
      gestureEnabled
      avoidKeyboard={false}
      onClose={handleClose}>
      <View style={styles.body}>
        {/* Quick Counter (No Table) strip */}
        <Pressable
          disabled={busy || order.tableId === null}
          onPress={() => {
            void runAction(() => onMove(null));
          }}
          style={[
            styles.counterStrip,
            {
              borderBottomColor: colors.border,
              backgroundColor:
                order.tableId === null ? colors.primarySoft : colors.surface,
            },
          ]}>
          <ShoppingBag
            size={15}
            color={order.tableId === null ? colors.primary : colors.inkSecondary}
          />
          <Text
            style={[
              styles.counterText,
              { color: order.tableId === null ? colors.primary : colors.ink },
            ]}>
            Mostrador (sin mesa)
          </Text>
          {order.tableId === null ? (
            <Text style={[styles.currentTag, { color: colors.primary }]}>
              Actual
            </Text>
          ) : (
            <Text style={[styles.moveTag, { color: colors.inkSecondary }]}>
              Mover aquí
            </Text>
          )}
        </Pressable>

        {/* Visual Croquis / List Table Picker */}
        <FloorTablePicker
          rooms={rooms}
          tables={tables}
          openOrders={openOrders}
          ignoreOrderId={order.id}
          selectedTableId={selectedOccupied?.table.id ?? order.tableId}
          disableOccupied={!canHandleOccupied}
          defaultUseFloorMap={enableFloorMap}
          showChairs={showChairs}
          showZoneAndCapacity={showTableZoneAndCapacity}
          onSelectTable={(tbl, occupant) => {
            if (busy || tbl.id === order.tableId) return;
            if (occupant) {
              if (!canHandleOccupied) return;
              setSelectedOccupied((prev) =>
                prev?.table.id === tbl.id ? null : { table: tbl, occupant }
              );
              return;
            }
            setSelectedOccupied(null);
            void runAction(() => onMove(tbl.id));
          }}
        />

        {/* Contextual action bar when tapping an occupied table */}
        {selectedOccupied ? (
          <View
            style={[
              styles.occupiedDock,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.warningBorder,
              },
            ]}>
            <View style={styles.occupiedHeader}>
              <Text style={[styles.occupiedTitle, { color: colors.ink }]}>
                {selectedOccupied.table.name} · Ocupada (#
                {selectedOccupied.occupant.displayNumber} ·{' '}
                {formatCurrencyCents(selectedOccupied.occupant.totalCents)})
              </Text>
            </View>
            <View style={styles.occupiedActionsRow}>
              {onMergeIntoOccupied ? (
                <Pressable
                  disabled={busy}
                  onPress={() =>
                    setPendingConfirm({
                      kind: 'MERGE',
                      targetOrderId: selectedOccupied.occupant.id,
                      targetTableName: selectedOccupied.table.name,
                      targetDisplayNumber:
                        selectedOccupied.occupant.displayNumber,
                    })
                  }
                  style={[
                    styles.occupiedActionBtn,
                    { backgroundColor: colors.primary },
                  ]}>
                  <GitMerge size={15} color="#FFFFFF" />
                  <Text style={styles.occupiedActionPrimaryText}>
                    Unir en {selectedOccupied.table.name}
                  </Text>
                </Pressable>
              ) : null}

              {order.tableId && onSwapWithOccupied ? (
                <Pressable
                  disabled={busy}
                  onPress={() =>
                    setPendingConfirm({
                      kind: 'SWAP',
                      targetOrderId: selectedOccupied.occupant.id,
                      targetTableName: selectedOccupied.table.name,
                      targetDisplayNumber:
                        selectedOccupied.occupant.displayNumber,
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
                    Intercambiar
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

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
    </AppSheetModal>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    minHeight: 0,
  },
  counterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  counterText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
  },
  currentTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  moveTag: {
    fontSize: 12,
    fontWeight: '600',
  },
  occupiedDock: {
    borderTopWidth: 1.5,
    padding: 12,
    gap: 10,
  },
  occupiedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  occupiedTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  occupiedActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  occupiedActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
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
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 30, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  confirmBody: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  confirmCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  confirmCancelText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  confirmOkBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  confirmOkText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
