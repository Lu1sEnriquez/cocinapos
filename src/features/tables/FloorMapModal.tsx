import { LayoutGrid, Map as MapIcon, ShoppingBag, Utensils, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import { buildWaiterTableModels } from '@/domain/kitchen/waiterRound';
import type { FloorRoom } from '@/domain/tables/floorMap';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, formatElapsedMinutes } from '@/utils/format';
import { FloorMapView } from './FloorMapView';
import type { FloorTableVisualStatus } from './TableShapeSvg';

interface FloorMapModalProps {
  visible: boolean;
  rooms: readonly FloorRoom[];
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  activeTableId: string | null;
  enableFloorMap: boolean;
  showChairs?: boolean;
  showTableZoneAndCapacity: boolean;
  onToggleFloorMap: (next: boolean) => void;
  onSelectTable: (tableId: string | null) => void;
  onClose: () => void;
}

export function FloorMapModal({
  visible,
  rooms,
  tables,
  openOrders,
  activeTableId,
  enableFloorMap,
  showChairs = false,
  showTableZoneAndCapacity,
  onToggleFloorMap,
  onSelectTable,
  onClose,
}: FloorMapModalProps) {
  const { colors } = useAppTheme();
  const initialRoom = useMemo(() => {
    if (activeTableId) {
      const tbl = tables.find((t) => t.id === activeTableId);
      if (tbl?.roomId && rooms.some((r) => r.id === tbl.roomId)) {
        return tbl.roomId;
      }
    }
    return rooms[0]?.id ?? 'ALL';
  }, [activeTableId, tables, rooms]);

  const [selectedRoomId, setSelectedRoomId] = useState<string>(initialRoom);
  const [nowMs] = useState(() => Date.now());

  const tableModels = useMemo(
    () => buildWaiterTableModels(tables, openOrders),
    [tables, openOrders]
  );

  const statusByTableId = useMemo(() => {
    const map = new Map<string, FloorTableVisualStatus>();
    for (const m of tableModels) {
      const elapsed = m.sinceIso ? formatElapsedMinutes(m.sinceIso, nowMs) : null;
      map.set(m.table.id, {
        isOccupied: Boolean(m.openOrder),
        hasReady: (m.summary?.readyCount ?? 0) > 0,
        hasHeld: m.heldCourses.length > 0 || (m.summary?.holdCount ?? 0) > 0,
        folio: m.openOrder?.displayNumber,
        totalCents: m.openOrder?.totalCents,
        roundCount: m.roundCount,
        elapsedLabel: elapsed?.label,
      });
    }
    return map;
  }, [tableModels, nowMs]);

  const activeRoom =
    selectedRoomId === 'ALL'
      ? null
      : (rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null);

  const filteredModels = useMemo(() => {
    if (!activeRoom) return tableModels;
    return tableModels.filter((m) => m.table.roomId === activeRoom.id);
  }, [tableModels, activeRoom]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fullRoot}>
        <ModalSafeAreaView style={[styles.fullRoot, { backgroundColor: colors.canvas }]}>
        <View
          style={[
            styles.header,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <View style={styles.headerLeft}>
            <Utensils size={18} color={colors.primary} />
            <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
              {activeRoom ? activeRoom.name : 'Todos los salones'}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => onToggleFloorMap(!enableFloorMap)}
              style={[
                styles.modePill,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              {enableFloorMap ? (
                <LayoutGrid size={14} color={colors.primary} />
              ) : (
                <MapIcon size={14} color={colors.primary} />
              )}
              <Text style={[styles.modePillText, { color: colors.primary }]}>
                {enableFloorMap ? 'Tarjetas' : 'Croquis'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
              <X size={18} color={colors.ink} />
            </Pressable>
          </View>
        </View>

        <View
          style={[
            styles.zoneBar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.zoneScroll}>
            <Pressable
              onPress={() => {
                onSelectTable(null);
                onClose();
              }}
              style={[
                styles.mostradorChip,
                {
                  borderColor:
                    activeTableId === null ? colors.primary : colors.borderStrong,
                  backgroundColor:
                    activeTableId === null ? colors.primarySoft : colors.surfaceSubtle,
                },
              ]}>
              <ShoppingBag
                size={13}
                color={activeTableId === null ? colors.primary : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.zoneText,
                  { color: activeTableId === null ? colors.primary : colors.ink },
                ]}>
                Mostrador
              </Text>
            </Pressable>

            {rooms.map((rm) => {
              const active = activeRoom?.id === rm.id;
              const hasReadyInRoom = tableModels.some(
                (m) => m.table.roomId === rm.id && (m.summary?.readyCount ?? 0) > 0
              );
              const occupiedCount = tableModels.filter(
                (m) => m.table.roomId === rm.id && Boolean(m.openOrder)
              ).length;
              return (
                <Pressable
                  key={rm.id}
                  onPress={() => setSelectedRoomId(rm.id)}
                  style={[
                    styles.zoneChip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  {hasReadyInRoom ? (
                    <View
                      style={[
                        styles.readyDot,
                        { backgroundColor: active ? '#FFFFFF' : colors.success },
                      ]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.zoneText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {rm.name}
                    {occupiedCount > 0 ? ` (${occupiedCount})` : ''}
                  </Text>
                </Pressable>
              );
            })}

            {rooms.length > 1 ? (
              <Pressable
                onPress={() => setSelectedRoomId('ALL')}
                style={[
                  styles.zoneChip,
                  {
                    borderColor:
                      selectedRoomId === 'ALL' ? colors.primary : colors.borderStrong,
                    backgroundColor:
                      selectedRoomId === 'ALL' ? colors.primary : colors.surfaceSubtle,
                  },
                ]}>
                <Text
                  style={[
                    styles.zoneText,
                    { color: selectedRoomId === 'ALL' ? '#FFFFFF' : colors.ink },
                  ]}>
                  Ver todos
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>

        {enableFloorMap ? (
          activeRoom ? (
            <View style={styles.mapFill}>
              <FloorMapView
                key={activeRoom.id}
                tables={tables.filter((t) => t.roomId === activeRoom.id)}
                elements={activeRoom.elements}
                gridCols={activeRoom.cols}
                gridRows={activeRoom.rows}
                editable={false}
                fillHeight
                showZoomControls
                showChairs={showChairs}
                selectedTableId={activeTableId}
                statusByTableId={statusByTableId}
                showZoneAndCapacity={showTableZoneAndCapacity}
                onPressTable={(tableId) => {
                  onSelectTable(tableId);
                  onClose();
                }}
              />
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.stackedRoomsBody}>
              {rooms.map((rm) => (
                <View key={rm.id} style={styles.stackedRoomSection}>
                  <Pressable
                    onPress={() => setSelectedRoomId(rm.id)}
                    style={styles.stackedRoomHeader}>
                    <Text style={[styles.stackedRoomTitle, { color: colors.ink }]}>
                      {rm.name}
                    </Text>
                    <Text style={[styles.stackedRoomAction, { color: colors.primary }]}>
                      Abrir solo este →
                    </Text>
                  </Pressable>
                  <FloorMapView
                    tables={tables.filter((t) => t.roomId === rm.id)}
                    elements={rm.elements}
                    gridCols={rm.cols}
                    gridRows={rm.rows}
                    editable={false}
                    showZoomControls={false}
                    showChairs={showChairs}
                    selectedTableId={activeTableId}
                    statusByTableId={statusByTableId}
                    showZoneAndCapacity={showTableZoneAndCapacity}
                    onPressTable={(tableId) => {
                      onSelectTable(tableId);
                      onClose();
                    }}
                  />
                </View>
              ))}
            </ScrollView>
          )
        ) : (
          <ScrollView contentContainerStyle={styles.cardsBody}>
            <View style={styles.cardsGrid}>
              {filteredModels.map((model) => {
                const { table, openOrder } = model;
                const isSelected = activeTableId === table.id;
                const isOccupied = Boolean(openOrder);
                const accent = table.color ?? colors.primary;
                return (
                  <Pressable
                    key={table.id}
                    onPress={() => {
                      onSelectTable(table.id);
                      onClose();
                    }}
                    style={[
                      styles.cardItem,
                      {
                        backgroundColor: isSelected
                          ? colors.primarySoft
                          : colors.surface,
                        borderColor: isSelected
                          ? colors.primary
                          : isOccupied
                            ? accent
                            : colors.border,
                        borderWidth: isSelected || isOccupied ? 2 : 1,
                      },
                    ]}>
                    <Text style={[styles.cardTitle, { color: colors.ink }]} numberOfLines={1}>
                      {table.name}
                    </Text>
                    {showTableZoneAndCapacity ? (
                      <Text style={[styles.cardMeta, { color: colors.inkMuted }]} numberOfLines={1}>
                        {table.zone || 'Salón'} · {table.capacity} pers.
                      </Text>
                    ) : null}
                    <Text
                      style={[
                        styles.cardStatus,
                        { color: isOccupied ? accent : colors.inkSecondary },
                      ]}>
                      {openOrder
                        ? `#${openOrder.displayNumber} · ${formatCurrencyCents(openOrder.totalCents)}`
                        : 'Libre'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}
        </ModalSafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoneBar: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  zoneScroll: {
    gap: 8,
    alignItems: 'center',
  },
  mostradorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  readyDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  zoneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  mapFill: {
    flex: 1,
  },
  stackedRoomsBody: {
    padding: 14,
    gap: 16,
  },
  stackedRoomSection: {
    gap: 8,
  },
  stackedRoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stackedRoomTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  stackedRoomAction: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardsBody: {
    padding: 14,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  cardItem: {
    flexBasis: 148,
    flexGrow: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  cardMeta: {
    fontSize: 12,
  },
  cardStatus: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
});
