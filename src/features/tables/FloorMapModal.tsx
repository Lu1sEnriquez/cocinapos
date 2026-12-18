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
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import { buildWaiterTableModels } from '@/domain/kitchen/waiterRound';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, formatElapsedMinutes } from '@/utils/format';
import { FloorMapView } from './FloorMapView';
import type { FloorTableVisualStatus } from './TableShapeSvg';

interface FloorMapModalProps {
  visible: boolean;
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  activeTableId: string | null;
  enableFloorMap: boolean;
  showChairs?: boolean;
  gridCols: number;
  gridRows: number;
  showTableZoneAndCapacity: boolean;
  onToggleFloorMap: (next: boolean) => void;
  onSelectTable: (tableId: string | null) => void;
  onClose: () => void;
}

export function FloorMapModal({
  visible,
  tables,
  openOrders,
  activeTableId,
  enableFloorMap,
  showChairs = false,
  gridCols,
  gridRows,
  showTableZoneAndCapacity,
  onToggleFloorMap,
  onSelectTable,
  onClose,
}: FloorMapModalProps) {
  const { colors } = useAppTheme();
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [nowMs] = useState(() => Date.now());

  const tableModels = useMemo(
    () => buildWaiterTableModels(tables, openOrders),
    [tables, openOrders]
  );

  const zones = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const t of tables) {
      const z = t.zone.trim();
      if (z && !seen.has(z)) {
        seen.add(z);
        list.push(z);
      }
    }
    return list;
  }, [tables]);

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

  const dimmedTableIds = useMemo(() => {
    if (selectedZone === 'ALL') return undefined;
    return new Set(
      tables.filter((t) => t.zone.trim() !== selectedZone).map((t) => t.id)
    );
  }, [tables, selectedZone]);

  const filteredModels = useMemo(() => {
    if (selectedZone === 'ALL') return tableModels;
    return tableModels.filter((m) => m.table.zone.trim() === selectedZone);
  }, [tableModels, selectedZone]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <ModalSafeAreaView style={[styles.fullRoot, { backgroundColor: colors.canvas }]}>
        <View
          style={[
            styles.header,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <View style={styles.headerLeft}>
            <Utensils size={18} color={colors.primary} />
            <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
              Croquis del salón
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
                Mostrador / Sin mesa
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setSelectedZone('ALL')}
              style={[
                styles.zoneChip,
                {
                  borderColor: selectedZone === 'ALL' ? colors.primary : colors.borderStrong,
                  backgroundColor:
                    selectedZone === 'ALL' ? colors.primary : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.zoneText,
                  { color: selectedZone === 'ALL' ? '#FFFFFF' : colors.ink },
                ]}>
                Todas
              </Text>
            </Pressable>

            {zones.map((z) => {
              const active = selectedZone === z;
              return (
                <Pressable
                  key={z}
                  onPress={() => setSelectedZone(z)}
                  style={[
                    styles.zoneChip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.zoneText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {z}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {enableFloorMap ? (
          <View style={styles.mapFill}>
            <FloorMapView
              tables={tables}
              gridCols={gridCols}
              gridRows={gridRows}
              editable={false}
              fillHeight
              showChairs={showChairs}
              selectedTableId={activeTableId}
              dimmedTableIds={dimmedTableIds}
              statusByTableId={statusByTableId}
              showZoneAndCapacity={showTableZoneAndCapacity}
              onPressTable={(tableId) => {
                onSelectTable(tableId);
                onClose();
              }}
            />
          </View>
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
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  zoneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  mapFill: {
    flex: 1,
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
