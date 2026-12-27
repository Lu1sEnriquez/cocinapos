import {
  Check,
  ChevronDown,
  LayoutGrid,
  Map as MapIcon,
  ShoppingBag,
  Utensils,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      setSelectedRoomId(initialRoom);
      setRoomPickerOpen(false);
      setNowMs(Date.now());
    }
    wasVisibleRef.current = visible;
  }, [visible, initialRoom]);

  const tableModels = useMemo(
    () => buildWaiterTableModels(tables, openOrders),
    [tables, openOrders]
  );

  const hasAnyReady = useMemo(
    () => tableModels.some((m) => (m.summary?.readyCount ?? 0) > 0),
    [tableModels]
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
      onRequestClose={() => {
        if (roomPickerOpen) {
          setRoomPickerOpen(false);
        } else {
          onClose();
        }
      }}>
      <GestureHandlerRootView style={styles.fullRoot}>
        <ModalSafeAreaView style={[styles.fullRoot, { backgroundColor: colors.canvas }]}>
          <View
            style={[
              styles.header,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <Pressable
              onPress={() => setRoomPickerOpen(true)}
              style={[
                styles.salaSelectBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Utensils size={15} color={colors.primary} />
              {hasAnyReady ? (
                <View
                  style={[styles.readyDot, { backgroundColor: colors.success }]}
                />
              ) : null}
              <Text
                style={[styles.salaSelectText, { color: colors.ink }]}
                numberOfLines={1}>
                {activeRoom ? activeRoom.name : 'Todas las salas'}
              </Text>
              <ChevronDown size={15} color={colors.inkSecondary} />
            </Pressable>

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

          {enableFloorMap ? (
            activeRoom ? (
              <View style={styles.mapFill}>
                <FloorMapView
                  key={activeRoom.id}
                  tables={tables.filter((t) => t.roomId === activeRoom.id)}
                  elements={activeRoom.elements}
                  gridCols={activeRoom.cols}
                  gridRows={activeRoom.rows}
                  backgroundColor={activeRoom.backgroundColor}
                  backgroundImageUri={activeRoom.backgroundImageUri}
                  backgroundOpacity={activeRoom.backgroundOpacity}
                  tableOverlayOpacity={activeRoom.tableOverlayOpacity}
                  backgroundFit={activeRoom.backgroundFit}
                  canvasAspectRatio={activeRoom.canvasAspectRatio}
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
                        Abrir solo esta sala →
                      </Text>
                    </Pressable>
                    <FloorMapView
                      tables={tables.filter((t) => t.roomId === rm.id)}
                      elements={rm.elements}
                      gridCols={rm.cols}
                      gridRows={rm.rows}
                      backgroundColor={rm.backgroundColor}
                      backgroundImageUri={rm.backgroundImageUri}
                      backgroundOpacity={rm.backgroundOpacity}
                      tableOverlayOpacity={rm.tableOverlayOpacity}
                      backgroundFit={rm.backgroundFit}
                      canvasAspectRatio={rm.canvasAspectRatio}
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
                      <Text
                        style={[styles.cardTitle, { color: colors.ink }]}
                        numberOfLines={1}>
                        {table.name}
                      </Text>
                      {showTableZoneAndCapacity ? (
                        <Text
                          style={[styles.cardMeta, { color: colors.inkMuted }]}
                          numberOfLines={1}>
                          {table.zone || 'Sala'} · {table.capacity} pers.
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

        {/* Salas Picker Sheet Overlay */}
        {roomPickerOpen ? (
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setRoomPickerOpen(false)}
            />
            <View
              style={[
                styles.sheetCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <View
                style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>Salas</Text>
                <Pressable
                  onPress={() => setRoomPickerOpen(false)}
                  hitSlop={8}
                  style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                  <X size={16} color={colors.ink} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.sheetList}
                contentContainerStyle={styles.sheetListContent}>
                <Pressable
                  onPress={() => {
                    onSelectTable(null);
                    setRoomPickerOpen(false);
                    onClose();
                  }}
                  style={[
                    styles.salaOptionRow,
                    {
                      borderColor:
                        activeTableId === null ? colors.primary : colors.border,
                      backgroundColor:
                        activeTableId === null
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                    },
                  ]}>
                  <View style={styles.salaOptionLeft}>
                    <ShoppingBag
                      size={15}
                      color={
                        activeTableId === null ? colors.primary : colors.inkSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.salaOptionTitle,
                        {
                          color:
                            activeTableId === null ? colors.primary : colors.ink,
                        },
                      ]}>
                      Mostrador (sin mesa)
                    </Text>
                  </View>
                  {activeTableId === null ? (
                    <Check size={16} color={colors.primary} strokeWidth={2.5} />
                  ) : null}
                </Pressable>

                <View
                  style={[styles.sheetHairline, { backgroundColor: colors.border }]}
                />

                {rooms.map((rm) => {
                  const isActive = activeRoom?.id === rm.id;
                  const roomModels = tableModels.filter(
                    (m) => m.table.roomId === rm.id
                  );
                  const hasReadyInRoom = roomModels.some(
                    (m) => (m.summary?.readyCount ?? 0) > 0
                  );
                  const occupiedCount = roomModels.filter((m) =>
                    Boolean(m.openOrder)
                  ).length;

                  return (
                    <Pressable
                      key={rm.id}
                      onPress={() => {
                        setSelectedRoomId(rm.id);
                        setRoomPickerOpen(false);
                      }}
                      style={[
                        styles.salaOptionRow,
                        {
                          borderColor: isActive ? colors.primary : colors.border,
                          backgroundColor: isActive
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <View style={styles.salaOptionInfo}>
                        <View style={styles.salaOptionTitleRow}>
                          {hasReadyInRoom ? (
                            <View
                              style={[
                                styles.readyDot,
                                { backgroundColor: colors.success },
                              ]}
                            />
                          ) : null}
                          <Text
                            style={[
                              styles.salaOptionTitle,
                              { color: isActive ? colors.primary : colors.ink },
                            ]}
                            numberOfLines={1}>
                            {rm.name}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.salaOptionMeta,
                            { color: colors.inkSecondary },
                          ]}>
                          {occupiedCount > 0
                            ? `${occupiedCount} ocupada${occupiedCount === 1 ? '' : 's'} de ${roomModels.length}`
                            : `${roomModels.length} ${roomModels.length === 1 ? 'mesa' : 'mesas'}`}
                        </Text>
                      </View>
                      {isActive ? (
                        <Check size={16} color={colors.primary} strokeWidth={2.5} />
                      ) : null}
                    </Pressable>
                  );
                })}

                {rooms.length > 1 ? (
                  <Pressable
                    onPress={() => {
                      setSelectedRoomId('ALL');
                      setRoomPickerOpen(false);
                    }}
                    style={[
                      styles.salaOptionRow,
                      {
                        borderColor:
                          selectedRoomId === 'ALL' ? colors.primary : colors.border,
                        backgroundColor:
                          selectedRoomId === 'ALL'
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                      },
                    ]}>
                    <View style={styles.salaOptionInfo}>
                      <Text
                        style={[
                          styles.salaOptionTitle,
                          {
                            color:
                              selectedRoomId === 'ALL' ? colors.primary : colors.ink,
                          },
                        ]}>
                        Todas las salas
                      </Text>
                      <Text
                        style={[
                          styles.salaOptionMeta,
                          { color: colors.inkSecondary },
                        ]}>
                        {rooms.length} salas · {tableModels.length}{' '}
                        {tableModels.length === 1 ? 'mesa' : 'mesas'}
                      </Text>
                    </View>
                    {selectedRoomId === 'ALL' ? (
                      <Check size={16} color={colors.primary} strokeWidth={2.5} />
                    ) : null}
                  </Pressable>
                ) : null}
              </ScrollView>
            </View>
          </View>
        ) : null}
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  salaSelectBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  salaSelectText: {
    flex: 1,
    fontSize: 14.5,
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
    paddingVertical: 7,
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
  readyDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  mapFill: {
    flex: 1,
  },
  stackedRoomsBody: {
    paddingHorizontal: 0,
    paddingVertical: 10,
    gap: 14,
  },
  stackedRoomSection: {
    gap: 6,
  },
  stackedRoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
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
  sheetOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sheetList: {
    maxHeight: 380,
  },
  sheetListContent: {
    padding: 12,
    gap: 8,
  },
  sheetHairline: {
    height: 1,
    marginVertical: 2,
  },
  salaOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  salaOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  salaOptionInfo: {
    flex: 1,
    gap: 2,
  },
  salaOptionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  salaOptionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  salaOptionMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
});
