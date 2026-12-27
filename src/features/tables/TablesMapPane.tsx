import {
  LayoutGrid,
  Map as MapIcon,
  Plus,
  ShoppingBag,
  Utensils,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  buildWaiterTableModels,
  getReadyOrderAlerts,
  type TableStatusCardModel,
} from '@/domain/kitchen/waiterRound';
import type { FloorRoom } from '@/domain/tables/floorMap';
import { FloorMapView } from '@/features/tables/FloorMapView';
import type { FloorTableVisualStatus } from '@/features/tables/TableShapeSvg';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, formatElapsedMinutes } from '@/utils/format';

const ZONE_TAKEOUT = '__NO_TABLE__';

function getTableBadgeInfo(
  model: TableStatusCardModel,
  colors: ReturnType<typeof useAppTheme>['colors'],
  isStandaloneNoKds = false
): { label: string; bg: string; fg: string } {
  if (!model.openOrder || !model.summary) {
    return {
      label: 'Disponible',
      bg: colors.surfaceMuted,
      fg: colors.inkSecondary,
    };
  }
  if (model.summary.readyCount > 0) {
    return {
      label: `¡${model.summary.readyCount} ${model.summary.readyCount === 1 ? 'listo' : 'listos'}!`,
      bg: colors.success,
      fg: '#FFFFFF',
    };
  }
  if (model.heldCourses.length > 0) {
    const coursesLabel = model.heldCourses
      .map((c) => `T${c.courseNumber}`)
      .join('/');
    return {
      label: `${coursesLabel} en espera`,
      bg: colors.warningSoft,
      fg: colors.warning,
    };
  }
  if (model.summary.cookingCount > 0 || model.summary.queuedCount > 0) {
    return {
      label: isStandaloneNoKds ? 'Abierta' : 'En cocina',
      bg: colors.primarySoft,
      fg: colors.primary,
    };
  }
  if (model.draftItemsCount > 0) {
    return {
      label: 'Borrador',
      bg: colors.surfaceMuted,
      fg: colors.ink,
    };
  }
  return {
    label: 'Abierta',
    bg: colors.primarySoft,
    fg: colors.primary,
  };
}

export interface TablesMapPaneProps {
  rooms: readonly FloorRoom[];
  tables: readonly SeedDiningTable[];
  orders: readonly PersistedOrderRecord[];
  enableFloorMap: boolean;
  enableCourses: boolean;
  showReadyKpi?: boolean;
  showChairs: boolean;
  showTableZoneAndCapacity: boolean;
  takeoutButtonLabel?: string;
  onToggleFloorMap: (next: boolean) => void;
  onSelectTable: (tableId: string) => void;
  onNewTakeout: () => void;
  onSelectOpenOrder: (orderId: string) => void;
}

export function TablesMapPane({
  rooms,
  tables,
  orders,
  enableFloorMap,
  enableCourses,
  showReadyKpi = true,
  showChairs,
  showTableZoneAndCapacity,
  takeoutButtonLabel = 'Para llevar',
  onToggleFloorMap,
  onSelectTable,
  onNewTakeout,
  onSelectOpenOrder,
}: TablesMapPaneProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isPhone = width < 640;

  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const openOrders = useMemo(
    () => orders.filter((o) => o.status === 'OPEN'),
    [orders]
  );

  const tableModels = useMemo(
    () => buildWaiterTableModels(tables, orders),
    [tables, orders]
  );

  const readyAlerts = useMemo(
    () => getReadyOrderAlerts(orders, tables),
    [orders, tables]
  );

  const noTableOpenOrders = useMemo(
    () =>
      openOrders.filter(
        (o) => o.tableId === null && (o.items.length > 0 || o.batches.length > 0)
      ),
    [openOrders]
  );

  const freeTablesCount = tableModels.filter((m) => !m.openOrder).length;
  const occupiedTablesCount = tableModels.filter((m) => Boolean(m.openOrder)).length;
  const heldTablesCount = tableModels.filter((m) => m.heldCourses.length > 0).length;

  const filteredTableModels =
    selectedZone === 'ALL'
      ? tableModels
      : selectedZone === ZONE_TAKEOUT
        ? []
        : tableModels.filter(
            (m) => (m.table.zone.trim() || 'Salón') === selectedZone
          );

  const showTakeoutSection =
    (selectedZone === 'ALL' || selectedZone === ZONE_TAKEOUT) &&
    noTableOpenOrders.length > 0;

  const showCoursesKpi = enableCourses || heldTablesCount > 0;
  const shouldShowReadyKpi = showReadyKpi || readyAlerts.length > 0;
  const kpiItems = [
    { label: 'Libres', value: freeTablesCount, tone: colors.inkSecondary },
    { label: 'Ocupadas', value: occupiedTablesCount, tone: colors.primary },
    ...(shouldShowReadyKpi
      ? [{ label: 'Listos', value: readyAlerts.length, tone: colors.success }]
      : []),
    ...(showCoursesKpi
      ? [{ label: 'En espera', value: heldTablesCount, tone: colors.warning }]
      : []),
  ];

  const useFloorMap =
    enableFloorMap && selectedZone !== ZONE_TAKEOUT && tables.length > 0;

  const topSection = (
    <>
      <View style={styles.kpiRow}>
        {kpiItems.map((kpi) => (
          <View
            key={kpi.label}
            style={[
              styles.kpiCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.kpiValue, { color: kpi.tone }]}>{kpi.value}</Text>
            <Text
              style={[styles.kpiLabel, { color: colors.inkSecondary }]}
              numberOfLines={1}>
              {kpi.label}
            </Text>
          </View>
        ))}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nuevo pedido para llevar"
          onPress={onNewTakeout}
          style={[styles.takeoutKpiBtn, { backgroundColor: colors.primary }]}>
          <Plus size={18} color="#FFFFFF" />
          <Text style={styles.takeoutKpiText} numberOfLines={1}>
            {takeoutButtonLabel}
          </Text>
        </Pressable>
      </View>

      <View style={styles.zoneBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.flex1}
          contentContainerStyle={styles.zoneScroll}>
          <Pressable
            onPress={() => setSelectedZone('ALL')}
            style={[
              styles.zonePill,
              {
                borderColor:
                  selectedZone === 'ALL' ? colors.primary : colors.borderStrong,
                backgroundColor:
                  selectedZone === 'ALL' ? colors.primary : colors.surface,
              },
            ]}>
            <Text
              style={[
                styles.zonePillText,
                { color: selectedZone === 'ALL' ? '#FFFFFF' : colors.ink },
              ]}>
              Todas
            </Text>
          </Pressable>

          {rooms.map((rm) => {
            const active = selectedZone === rm.name;
            const hasReadyInRoom = tableModels.some(
              (m) => m.table.roomId === rm.id && (m.summary?.readyCount ?? 0) > 0
            );
            return (
              <Pressable
                key={rm.id}
                onPress={() => setSelectedZone(rm.name)}
                style={[
                  styles.zonePill,
                  styles.zonePillWithDot,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active ? colors.primary : colors.surface,
                  },
                ]}>
                {hasReadyInRoom ? (
                  <View
                    style={[
                      styles.zoneReadyDot,
                      { backgroundColor: active ? '#FFFFFF' : colors.success },
                    ]}
                  />
                ) : null}
                <Text
                  style={[
                    styles.zonePillText,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {rm.name}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setSelectedZone(ZONE_TAKEOUT)}
            style={[
              styles.zonePill,
              {
                borderColor:
                  selectedZone === ZONE_TAKEOUT
                    ? colors.primary
                    : colors.borderStrong,
                backgroundColor:
                  selectedZone === ZONE_TAKEOUT ? colors.primary : colors.surface,
              },
            ]}>
            <Text
              style={[
                styles.zonePillText,
                {
                  color: selectedZone === ZONE_TAKEOUT ? '#FFFFFF' : colors.ink,
                },
              ]}>
              Sin mesa ({noTableOpenOrders.length})
            </Text>
          </Pressable>
        </ScrollView>

        {tables.length > 0 && selectedZone !== ZONE_TAKEOUT ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              enableFloorMap ? 'Cambiar a vista de tarjetas' : 'Cambiar a vista de croquis'
            }
            onPress={() => onToggleFloorMap(!enableFloorMap)}
            style={[
              styles.viewModeBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}>
            {enableFloorMap ? (
              <LayoutGrid size={15} color={colors.ink} />
            ) : (
              <MapIcon size={15} color={colors.primary} />
            )}
            {!isPhone ? (
              <Text style={[styles.viewModeText, { color: colors.ink }]}>
                {enableFloorMap ? 'Tarjetas' : 'Croquis'}
              </Text>
            ) : null}
          </Pressable>
        ) : null}
      </View>
    </>
  );

  if (useFloorMap) {
    const statusMap = new Map<string, FloorTableVisualStatus>(
      tableModels.map((model) => {
        const elapsed = model.sinceIso
          ? formatElapsedMinutes(model.sinceIso, nowMs)
          : null;
        return [
          model.table.id,
          {
            isOccupied: Boolean(model.openOrder),
            hasReady: (model.summary?.readyCount ?? 0) > 0,
            hasHeld: model.heldCourses.length > 0,
            folio: model.openOrder?.displayNumber,
            totalCents: model.openOrder?.totalCents,
            roundCount: model.roundCount,
            elapsedLabel: elapsed?.label,
          },
        ];
      })
    );

    const selectedRoom =
      selectedZone === 'ALL'
        ? rooms.length === 1
          ? rooms[0]
          : null
        : (rooms.find((r) => r.name === selectedZone) ?? rooms[0] ?? null);

    return (
      <View style={styles.floorFullWrap}>
        <View style={styles.floorTopPad}>{topSection}</View>
        {selectedRoom ? (
          <View style={styles.floorCanvasFlex}>
            <FloorMapView
              key={selectedRoom.id}
              tables={tables.filter((t) => t.roomId === selectedRoom.id)}
              elements={selectedRoom.elements}
              gridCols={selectedRoom.cols}
              gridRows={selectedRoom.rows}
              backgroundColor={selectedRoom.backgroundColor}
              backgroundImageUri={selectedRoom.backgroundImageUri}
              backgroundOpacity={selectedRoom.backgroundOpacity}
              tableOverlayOpacity={selectedRoom.tableOverlayOpacity}
              backgroundFit={selectedRoom.backgroundFit}
              canvasAspectRatio={selectedRoom.canvasAspectRatio}
              editable={false}
              fillHeight
              showZoomControls
              showChairs={showChairs}
              statusByTableId={statusMap}
              showZoneAndCapacity={showTableZoneAndCapacity}
              onPressTable={onSelectTable}
            />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.stackedRoomsContainer}>
            {rooms.map((rm) => {
              const roomTables = tables.filter((t) => t.roomId === rm.id);
              const occupiedInRoom = tableModels.filter(
                (m) => m.table.roomId === rm.id && Boolean(m.openOrder)
              ).length;
              return (
                <View key={rm.id} style={styles.stackedRoomBlock}>
                  <Pressable
                    onPress={() => setSelectedZone(rm.name)}
                    style={styles.stackedRoomHeader}>
                    <Text style={[styles.stackedRoomTitle, { color: colors.ink }]}>
                      {rm.name} ({occupiedInRoom}/{roomTables.length})
                    </Text>
                    <Text
                      style={[styles.stackedRoomAction, { color: colors.primary }]}>
                      Solo esta sala →
                    </Text>
                  </Pressable>
                  <FloorMapView
                    tables={roomTables}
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
                    statusByTableId={statusMap}
                    showZoneAndCapacity={showTableZoneAndCapacity}
                    onPressTable={onSelectTable}
                  />
                </View>
              );
            })}
          </ScrollView>
        )}

        {showTakeoutSection ? (
          <Pressable
            onPress={() => setSelectedZone(ZONE_TAKEOUT)}
            style={[
              styles.takeoutBottomStrip,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
            ]}>
            <ShoppingBag size={15} color={colors.primary} />
            <Text style={[styles.takeoutStripText, { color: colors.ink }]}>
              {noTableOpenOrders.length} pedido(s) sin mesa / para llevar · Toca para ver
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.mapContainer}>
      {topSection}

      {filteredTableModels.length > 0 ? (
        <View style={styles.tableGrid}>
          {filteredTableModels.map((model) => {
            const { table, openOrder, roundCount, sinceIso } = model;
            const badge = getTableBadgeInfo(model, colors, !showReadyKpi);
            const isOccupied = Boolean(openOrder);
            const hasReady = (model.summary?.readyCount ?? 0) > 0;
            const isRound = table.shape === 'ROUND';
            const accentColor = table.color ?? colors.primary;
            const elapsed = sinceIso ? formatElapsedMinutes(sinceIso, nowMs) : null;

            return (
              <Pressable
                key={table.id}
                onPress={() => onSelectTable(table.id)}
                style={({ pressed }) => [
                  styles.tableCard,
                  isPhone && styles.tableCardPhone,
                  isRound && styles.tableCardRound,
                  {
                    backgroundColor: hasReady
                      ? colors.successSoft
                      : isOccupied
                        ? colors.surface
                        : colors.surfaceSubtle,
                    borderColor: hasReady
                      ? colors.success
                      : isOccupied
                        ? accentColor
                        : colors.border,
                    borderWidth: isOccupied ? 2 : 1,
                  },
                  pressed && { opacity: 0.85 },
                ]}>
                <View style={styles.tableCardTop}>
                  <View
                    style={[
                      styles.tableShapeDot,
                      {
                        backgroundColor: accentColor,
                        borderRadius: isRound ? 999 : 6,
                      },
                    ]}>
                    <Utensils size={14} color="#FFFFFF" />
                  </View>
                  <View style={[styles.tableStatusBadge, { backgroundColor: badge.bg }]}>
                    <Text
                      style={[styles.tableStatusText, { color: badge.fg }]}
                      numberOfLines={1}>
                      {badge.label}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[styles.tableName, { color: colors.ink }]}
                  numberOfLines={1}>
                  {table.name}
                </Text>
                {showTableZoneAndCapacity ? (
                  <Text style={[styles.tableMeta, { color: colors.inkMuted }]}>
                    {table.zone} · {table.capacity} pers.
                  </Text>
                ) : null}

                {openOrder ? (
                  <View
                    style={[
                      styles.tableFooter,
                      { borderTopColor: colors.border },
                    ]}>
                    <View style={styles.tableFooterRow}>
                      <Text
                        style={[styles.tableFolio, { color: colors.inkSecondary }]}
                        numberOfLines={1}>
                        #{openOrder.displayNumber}
                        {roundCount > 0 ? ` · R${roundCount}` : ''}
                      </Text>
                      {elapsed ? (
                        <Text
                          style={[styles.tableElapsed, { color: colors.inkMuted }]}
                          numberOfLines={1}>
                          {elapsed.label}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.tableTotal, { color: colors.ink }]}>
                      {formatCurrencyCents(openOrder.totalCents)}
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.freeHint, { color: colors.inkMuted }]}>
                    Toca para abrir mesa
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {showTakeoutSection ? (
        <View style={styles.takeoutSection}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Pedidos sin mesa / Para llevar ({noTableOpenOrders.length})
          </Text>
          <View style={styles.takeoutList}>
            {noTableOpenOrders.map((ord) => {
              const elapsed = formatElapsedMinutes(
                ord.batches[0]?.sentAt ?? ord.createdAt,
                nowMs
              );
              const readyCount = ord.items.filter(
                (i) => i.parentItemId === null && i.prepStatus === 'READY'
              ).length;
              return (
                <Pressable
                  key={ord.id}
                  onPress={() => onSelectOpenOrder(ord.id)}
                  style={[
                    styles.takeoutCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: readyCount > 0 ? colors.success : colors.border,
                    },
                  ]}>
                  <View style={styles.takeoutCardLeft}>
                    <ShoppingBag
                      size={18}
                      color={readyCount > 0 ? colors.success : colors.primary}
                    />
                    <View>
                      <Text style={[styles.takeoutTitle, { color: colors.ink }]}>
                        {ord.orderName ?? `Pedido #${ord.displayNumber}`}
                      </Text>
                      <Text
                        style={[styles.takeoutSub, { color: colors.inkSecondary }]}>
                        #{ord.displayNumber} · {elapsed.label}
                        {readyCount > 0 ? ` · ¡${readyCount} listos!` : ''}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.takeoutAmount, { color: colors.ink }]}>
                    {formatCurrencyCents(ord.totalCents)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : selectedZone === ZONE_TAKEOUT ? (
        <View
          style={[
            styles.emptyTakeoutBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <ShoppingBag size={24} color={colors.inkMuted} />
          <Text style={[styles.emptyTakeoutTitle, { color: colors.ink }]}>
            Sin pedidos abiertos para llevar
          </Text>
          <Text style={[styles.emptyTakeoutSub, { color: colors.inkMuted }]}>
            Usa el botón &ldquo;+ {takeoutButtonLabel}&rdquo; para tomar uno nuevo.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  floorFullWrap: {
    flex: 1,
  },
  floorTopPad: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  floorCanvasFlex: {
    flex: 1,
  },
  stackedRoomsContainer: {
    paddingHorizontal: 8,
    paddingBottom: 20,
    gap: 14,
  },
  stackedRoomBlock: {
    gap: 6,
  },
  stackedRoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  stackedRoomTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  stackedRoomAction: {
    fontSize: 12,
    fontWeight: '700',
  },
  takeoutBottomStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  takeoutStripText: {
    fontSize: 13,
    fontWeight: '700',
  },
  mapContainer: {
    padding: 14,
    gap: 14,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 1,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '900',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  takeoutKpiBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    flexShrink: 0,
    minWidth: 74,
  },
  takeoutKpiText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  zoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  zoneScroll: {
    gap: 8,
    paddingRight: 8,
  },
  zonePill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  zonePillWithDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zoneReadyDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  zonePillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  viewModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    flexShrink: 0,
  },
  viewModeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tableGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  tableCard: {
    width: 196,
    flexGrow: 1,
    maxWidth: 250,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  tableCardPhone: {
    width: '47%',
    maxWidth: '49%',
  },
  tableCardRound: {
    borderRadius: 24,
  },
  tableCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 4,
  },
  tableShapeDot: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: '72%',
  },
  tableStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  tableName: {
    fontSize: 17,
    fontWeight: '800',
  },
  tableMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  tableFooter: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 2,
  },
  tableFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  tableFolio: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  tableElapsed: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 0,
  },
  tableTotal: {
    fontSize: 16,
    fontWeight: '900',
  },
  freeHint: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '500',
  },
  takeoutSection: {
    gap: 10,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  takeoutList: {
    gap: 8,
  },
  takeoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  takeoutCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  takeoutTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  takeoutSub: {
    fontSize: 12,
    fontWeight: '600',
  },
  takeoutAmount: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptyTakeoutBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTakeoutTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  emptyTakeoutSub: {
    fontSize: 13,
    textAlign: 'center',
  },
});
