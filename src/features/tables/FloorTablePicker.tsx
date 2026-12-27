import { LayoutGrid, Map as MapIcon, Utensils } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import { buildWaiterTableModels } from '@/domain/kitchen/waiterRound';
import type { FloorRoom } from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, formatElapsedMinutes } from '@/utils/format';
import { FloorMapView } from './FloorMapView';
import type { FloorTableVisualStatus } from './TableShapeSvg';

export interface FloorTablePickerProps {
  rooms: readonly FloorRoom[];
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  /** Exclude this order when evaluating whether a table is occupied by another ticket. */
  ignoreOrderId?: string | null;
  /** Highlights this table as current/selected. */
  selectedTableId?: string | null;
  /** When true, occupied tables are dimmed and cannot be pressed. */
  disableOccupied?: boolean;
  /** Initial display mode (defaults to true when rooms exist and enableFloorMap is true). */
  defaultUseFloorMap?: boolean;
  showChairs?: boolean;
  showZoneAndCapacity?: boolean;
  emptyText?: string;
  onSelectTable: (table: SeedDiningTable, occupant: PersistedOrderRecord | null) => void;
}

export function FloorTablePicker({
  rooms,
  tables,
  openOrders,
  ignoreOrderId = null,
  selectedTableId = null,
  disableOccupied = false,
  defaultUseFloorMap = true,
  showChairs = false,
  showZoneAndCapacity = false,
  emptyText = 'No hay mesas configuradas.',
  onSelectTable,
}: FloorTablePickerProps) {
  const { colors } = useAppTheme();
  const canUseMap = rooms.length > 0 && tables.length > 0;
  const [viewMode, setViewMode] = useState<'MAP' | 'LIST'>(
    canUseMap && defaultUseFloorMap ? 'MAP' : 'LIST'
  );

  const initialRoomId = useMemo(() => {
    if (selectedTableId) {
      const target = tables.find((t) => t.id === selectedTableId);
      if (target?.roomId && rooms.some((r) => r.id === target.roomId)) {
        return target.roomId;
      }
    }
    return rooms[0]?.id ?? '';
  }, [rooms, tables, selectedTableId]);

  const [activeRoomId, setActiveRoomId] = useState<string>(initialRoomId);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const activeRoom =
    rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;

  const relevantOrders = useMemo(
    () =>
      ignoreOrderId
        ? openOrders.filter((o) => o.id !== ignoreOrderId)
        : openOrders,
    [openOrders, ignoreOrderId]
  );

  const tableModels = useMemo(
    () => buildWaiterTableModels(tables, relevantOrders),
    [tables, relevantOrders]
  );

  const modelByTableId = useMemo(() => {
    const map = new Map<string, (typeof tableModels)[number]>();
    for (const m of tableModels) {
      map.set(m.table.id, m);
    }
    return map;
  }, [tableModels]);

  const { statusByTableId, dimmedTableIds } = useMemo(() => {
    const statusMap = new Map<string, FloorTableVisualStatus>();
    const dimmed = new Set<string>();
    for (const m of tableModels) {
      const isOccupied = Boolean(m.openOrder);
      const elapsed = m.sinceIso ? formatElapsedMinutes(m.sinceIso, nowMs) : null;
      statusMap.set(m.table.id, {
        isOccupied,
        hasReady: (m.summary?.readyCount ?? 0) > 0,
        hasHeld: m.heldCourses.length > 0 || (m.summary?.holdCount ?? 0) > 0,
        folio: m.openOrder?.displayNumber,
        totalCents: m.openOrder?.totalCents,
        roundCount: m.openOrder?.batches.length,
        elapsedLabel: elapsed?.label,
      });
      if (disableOccupied && isOccupied) {
        dimmed.add(m.table.id);
      }
    }
    return { statusByTableId: statusMap, dimmedTableIds: dimmed };
  }, [tableModels, disableOccupied, nowMs]);

  if (tables.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
          {emptyText}
        </Text>
      </View>
    );
  }

  const roomTables = activeRoom
    ? tables.filter((t) => t.roomId === activeRoom.id)
    : tables;

  const effectiveMapMode = canUseMap && viewMode === 'MAP' && Boolean(activeRoom);

  return (
    <View style={styles.root}>
      {/* Compact bar: room chips + Map/List toggle */}
      <View
        style={[
          styles.controlsBar,
          {
            backgroundColor: colors.surfaceSubtle,
            borderBottomColor: colors.border,
          },
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.roomsRow}>
          {effectiveMapMode ? (
            rooms.map((rm) => {
              const active = rm.id === activeRoom?.id;
              const count = tables.filter((t) => t.roomId === rm.id).length;
              return (
                <Pressable
                  key={rm.id}
                  onPress={() => setActiveRoomId(rm.id)}
                  style={[
                    styles.roomChip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active ? colors.primary : colors.surface,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.roomChipText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {rm.name} ({count})
                  </Text>
                </Pressable>
              );
            })
          ) : (
            <Text style={[styles.listCountLabel, { color: colors.inkSecondary }]}>
              {tables.length} {tables.length === 1 ? 'mesa' : 'mesas'}
            </Text>
          )}
        </ScrollView>

        {canUseMap ? (
          <View
            style={[
              styles.toggleWrap,
              { borderColor: colors.borderStrong, backgroundColor: colors.surface },
            ]}>
            <Pressable
              onPress={() => setViewMode('MAP')}
              style={[
                styles.toggleBtn,
                effectiveMapMode && { backgroundColor: colors.primary },
              ]}>
              <MapIcon
                size={13}
                color={effectiveMapMode ? '#FFFFFF' : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.toggleText,
                  { color: effectiveMapMode ? '#FFFFFF' : colors.inkSecondary },
                ]}>
                Croquis
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setViewMode('LIST')}
              style={[
                styles.toggleBtn,
                !effectiveMapMode && { backgroundColor: colors.primary },
              ]}>
              <LayoutGrid
                size={13}
                color={!effectiveMapMode ? '#FFFFFF' : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.toggleText,
                  { color: !effectiveMapMode ? '#FFFFFF' : colors.inkSecondary },
                ]}>
                Lista
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {effectiveMapMode && activeRoom ? (
        <View style={styles.mapStage}>
          <FloorMapView
            key={activeRoom.id}
            tables={roomTables}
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
            showZoneAndCapacity={showZoneAndCapacity}
            selectedTableId={selectedTableId}
            dimmedTableIds={dimmedTableIds}
            statusByTableId={statusByTableId}
            onPressTable={(tableId) => {
              const tbl = tables.find((t) => t.id === tableId);
              if (!tbl) return;
              const occupant = modelByTableId.get(tableId)?.openOrder ?? null;
              if (disableOccupied && occupant) return;
              onSelectTable(tbl, occupant);
            }}
          />
        </View>
      ) : (
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.cardsGrid}
          keyboardShouldPersistTaps="handled">
          {tables.map((tbl) => {
            const model = modelByTableId.get(tbl.id);
            const occupant = model?.openOrder ?? null;
            const isReady = (model?.summary?.readyCount ?? 0) > 0;
            const isSelected = selectedTableId === tbl.id;
            const isDisabled = disableOccupied && Boolean(occupant);
            const accent = tbl.color ?? colors.primary;
            const isRound = tbl.shape === 'ROUND' || tbl.shape === 'OVAL';

            return (
              <Pressable
                key={tbl.id}
                disabled={isDisabled}
                onPress={() => onSelectTable(tbl, occupant)}
                style={[
                  styles.card,
                  {
                    borderColor: isSelected
                      ? colors.primary
                      : isReady
                        ? colors.success
                        : occupant
                          ? colors.warningBorder
                          : colors.border,
                    backgroundColor: isSelected
                      ? colors.primarySoft
                      : isReady
                        ? colors.successSoft
                        : occupant
                          ? colors.warningSoft
                          : colors.surfaceSubtle,
                  },
                  isDisabled && styles.cardDisabled,
                ]}>
                <View style={styles.cardTop}>
                  <View
                    style={[
                      styles.shapeBadge,
                      isRound && styles.shapeRound,
                      { backgroundColor: isReady ? colors.success : accent },
                    ]}>
                    <Utensils size={12} color="#FFFFFF" />
                  </View>
                  <Text
                    style={[styles.cardName, { color: colors.ink }]}
                    numberOfLines={1}>
                    {tbl.name}
                  </Text>
                </View>

                {showZoneAndCapacity && (tbl.zone || tbl.capacity) ? (
                  <Text
                    style={[styles.cardZone, { color: colors.inkMuted }]}
                    numberOfLines={1}>
                    {[tbl.zone || null, tbl.capacity ? `${tbl.capacity} pers.` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}

                {occupant ? (
                  <View style={styles.cardMetaRow}>
                    <Text style={[styles.cardTotal, { color: colors.ink }]}>
                      {formatCurrencyCents(occupant.totalCents)}
                    </Text>
                    <Text
                      style={[
                        styles.cardStatus,
                        { color: isReady ? colors.success : colors.warning },
                      ]}>
                      {isReady ? 'LISTO' : `#${occupant.displayNumber}`}
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.cardFree,
                      { color: isSelected ? colors.primary : colors.success },
                    ]}>
                    {isSelected ? 'Actual' : 'Libre'}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  roomsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  roomChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  roomChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listCountLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  toggleWrap: {
    flexDirection: 'row',
    borderRadius: 9,
    borderWidth: 1,
    padding: 2,
    flexShrink: 0,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  toggleText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  mapStage: {
    flex: 1,
    minHeight: 240,
  },
  listScroll: {
    flex: 1,
  },
  cardsGrid: {
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48%',
    minWidth: 136,
    flexGrow: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  cardDisabled: {
    opacity: 0.48,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shapeBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shapeRound: {
    borderRadius: 999,
  },
  cardName: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  cardZone: {
    fontSize: 11.5,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  cardTotal: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  cardStatus: {
    fontSize: 11,
    fontWeight: '800',
  },
  cardFree: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
