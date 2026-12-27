import {
  ArrowUpDown,
  Bell,
  Check,
  GitMerge,
  Plus,
  Search,
  Trash2,
  Utensils,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import { deriveOrderKitchenSummary } from '@/domain/kitchen/kds';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, formatElapsedMinutes } from '@/utils/format';

type OpenFilter = 'ALL' | 'READY' | 'TABLES';
type SortMode = 'RECENT' | 'NAME' | 'AMOUNT';

interface OpenOrdersModalProps {
  visible: boolean;
  orders: readonly PersistedOrderRecord[];
  tables: readonly SeedDiningTable[];
  activeOrderId: string | null;
  showTableZoneAndCapacity?: boolean;
  isStandaloneNoKds?: boolean;
  onClose: () => void;
  onSelectOrder: (orderId: string) => void;
  onSelectTable: (tableId: string | null) => void;
  onMarkServed: (orderId: string) => Promise<void>;
  onMergeOrders?: (orderIds: readonly string[]) => Promise<void>;
  onCancelOrders?: (orderIds: readonly string[]) => Promise<void>;
  onNewOrder: () => void;
}

function getTicketPrimaryTitle(order: PersistedOrderRecord): string {
  const rawName = order.orderName?.trim() ?? '';
  if (
    !rawName ||
    rawName === `Ticket ${order.displayNumber}` ||
    rawName === `Mostrador ${order.displayNumber}` ||
    rawName === `Pedido ${order.displayNumber}`
  ) {
    return `#${order.displayNumber}`;
  }
  return rawName;
}

function formatShortAgo(iso: string): string {
  const { minutes } = formatElapsedMinutes(iso);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `hace ${hours} h ${rem} min` : `hace ${hours} h`;
}

export function OpenOrdersModal({
  visible,
  orders,
  tables,
  activeOrderId,
  showTableZoneAndCapacity = false,
  isStandaloneNoKds = false,
  onClose,
  onSelectOrder,
  onSelectTable,
  onMarkServed,
  onMergeOrders,
  onCancelOrders,
  onNewOrder,
}: OpenOrdersModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [filter, setFilter] = useState<OpenFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('RECENT');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);

  if (!visible) return null;

  const openOrders = orders.filter(
    (o) =>
      o.status === 'OPEN' &&
      (o.batches.length > 0 ||
        o.tableId !== null ||
        (o.items.length > 0 && o.id !== activeOrderId))
  );

  const enriched = openOrders.map((order) => ({
    order,
    title: getTicketPrimaryTitle(order),
    summary: deriveOrderKitchenSummary(order.items),
  }));

  const readyCount = enriched.filter((e) => e.summary.shouldNotifyPickup).length;

  const normalized = query.trim().toLowerCase();
  const filtered = enriched.filter(({ order, title, summary }) => {
    if (normalized) {
      const hay =
        `${title} ${order.displayNumber} ${order.customerNameSnapshot ?? ''} ${order.notes ?? ''}`.toLowerCase();
      if (!hay.includes(normalized)) return false;
    }
    if (filter === 'READY') return summary.shouldNotifyPickup;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortMode === 'NAME') {
      return a.title.localeCompare(b.title);
    }
    if (sortMode === 'AMOUNT') {
      return b.order.totalCents - a.order.totalCents;
    }
    // RECENT: ready alerts first, then newest
    if (a.summary.shouldNotifyPickup && !b.summary.shouldNotifyPickup) return -1;
    if (!a.summary.shouldNotifyPickup && b.summary.shouldNotifyPickup) return 1;
    return b.order.createdAt.localeCompare(a.order.createdAt);
  });

  const visibleOrderIds = sorted.map((s) => s.order.id);
  const activeSelectedIds = selectedIds.filter((id) => visibleOrderIds.includes(id));
  const allSelected =
    visibleOrderIds.length > 0 && activeSelectedIds.length === visibleOrderIds.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleOrderIds);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const cycleSort = () => {
    setSortMode((prev) =>
      prev === 'RECENT' ? 'NAME' : prev === 'NAME' ? 'AMOUNT' : 'RECENT'
    );
  };

  const sortLabel =
    sortMode === 'RECENT' ? 'Recientes' : sortMode === 'NAME' ? 'Nombre' : 'Monto';

  const selectedOrdersToMerge = openOrders.filter((o) =>
    activeSelectedIds.includes(o.id)
  );
  const mergeTotalCents = selectedOrdersToMerge.reduce(
    (sum, o) => sum + o.totalCents,
    0
  );

  const handleConfirmMerge = async () => {
    if (!onMergeOrders || activeSelectedIds.length < 2 || merging) return;
    setMerging(true);
    try {
      await onMergeOrders(activeSelectedIds);
      setSelectedIds([]);
      setConfirmMergeOpen(false);
      setConfirmCancelOpen(false);
    } finally {
      setMerging(false);
    }
  };

  const handleConfirmCancelSelected = async () => {
    if (!onCancelOrders || activeSelectedIds.length === 0 || merging) return;
    setMerging(true);
    try {
      await onCancelOrders(activeSelectedIds);
      setSelectedIds([]);
      setConfirmCancelOpen(false);
    } finally {
      setMerging(false);
    }
  };

  const orderByTableId = new Map<string, PersistedOrderRecord>();
  for (const o of openOrders) {
    if (o.tableId) orderByTableId.set(o.tableId, o);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          {/* Loyverse-style branded header */}
          <View style={[styles.header, { backgroundColor: colors.primary }]}>
            <View style={styles.headerLeft}>
              <Pressable onPress={onClose} style={styles.headerIconBtn} hitSlop={8}>
                <X size={20} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.title}>Tickets abiertos</Text>
            </View>

            <Pressable
              onPress={() => {
                onNewOrder();
                onClose();
              }}
              style={styles.newBtn}>
              <Plus size={15} color="#FFFFFF" />
              <Text style={styles.newBtnText}>Nuevo</Text>
            </Pressable>
          </View>

          {/* Compact view tabs */}
          <View
            style={[
              styles.tabsRow,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            {(
              [
                { id: 'ALL', label: `Todos (${openOrders.length})` },
                ...(!isStandaloneNoKds || readyCount > 0
                  ? [{ id: 'READY' as const, label: `Listos (${readyCount})` }]
                  : []),
                { id: 'TABLES', label: `Mesas (${tables.length})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => {
                    setFilter(tab.id);
                    setSelectedIds([]);
                  }}
                  style={[
                    styles.tabBtn,
                    active && { borderBottomColor: colors.primary },
                  ]}>
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: active
                          ? colors.primary
                          : tab.id === 'READY' && readyCount > 0
                            ? colors.success
                            : colors.inkSecondary,
                      },
                    ]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Loyverse-style action toolbar (checkbox + merge + sort + search) */}
          {filter !== 'TABLES' ? (
            <View
              style={[
                styles.toolbar,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderBottomColor: colors.border,
                },
              ]}>
              {searchOpen ? (
                <View style={styles.searchBarRow}>
                  <Search size={16} color={colors.inkMuted} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Buscar mesa, nombre o folio..."
                    placeholderTextColor={colors.inkMuted}
                    autoFocus
                    style={[styles.searchInput, { color: colors.ink }]}
                  />
                  <Pressable
                    onPress={() => {
                      setQuery('');
                      setSearchOpen(false);
                    }}
                    hitSlop={8}>
                    <X size={18} color={colors.inkSecondary} />
                  </Pressable>
                </View>
              ) : (
                <>
                  <View style={styles.toolbarLeft}>
                    <Pressable
                      onPress={toggleSelectAll}
                      style={styles.checkboxHit}
                      hitSlop={6}>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: allSelected
                              ? colors.primary
                              : colors.borderStrong,
                            backgroundColor: allSelected
                              ? colors.primary
                              : colors.surface,
                          },
                        ]}>
                        {allSelected ? (
                          <Check size={13} color="#FFFFFF" strokeWidth={3} />
                        ) : null}
                      </View>
                    </Pressable>

                    {activeSelectedIds.length >= 2 && onMergeOrders ? (
                      <Pressable
                        disabled={merging}
                        onPress={() => setConfirmMergeOpen(true)}
                        style={[
                          styles.mergeBtn,
                          { backgroundColor: colors.primary },
                          merging && { opacity: 0.6 },
                        ]}>
                        <GitMerge size={14} color="#FFFFFF" />
                        <Text style={styles.mergeBtnText}>
                          Unir ({activeSelectedIds.length})
                        </Text>
                      </Pressable>
                    ) : null}

                    {activeSelectedIds.length >= 1 && onCancelOrders ? (
                      <Pressable
                        disabled={merging}
                        onPress={() => setConfirmCancelOpen(true)}
                        style={[
                          styles.cancelSelBtn,
                          {
                            backgroundColor: colors.dangerSoft,
                            borderColor: colors.dangerBorder,
                          },
                          merging && { opacity: 0.6 },
                        ]}>
                        <Trash2 size={13} color={colors.danger} />
                        <Text
                          style={[
                            styles.cancelSelBtnText,
                            { color: colors.danger },
                          ]}>
                          Eliminar ({activeSelectedIds.length})
                        </Text>
                      </Pressable>
                    ) : null}

                    {activeSelectedIds.length === 0 ? (
                      <Text style={[styles.sectionKicker, { color: colors.primary }]}>
                        Mis tickets
                      </Text>
                    ) : activeSelectedIds.length === 1 && !onCancelOrders ? (
                      <Text style={[styles.sectionKicker, { color: colors.primary }]}>
                        Elige otro para unir
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.toolbarRight}>
                    <Pressable
                      onPress={cycleSort}
                      style={[
                        styles.toolBtn,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      <ArrowUpDown size={15} color={colors.inkSecondary} />
                      <Text style={[styles.toolBtnText, { color: colors.inkSecondary }]}>
                        {sortLabel}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setSearchOpen(true)}
                      style={[
                        styles.toolIconBtn,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      <Search size={16} color={colors.inkSecondary} />
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          ) : null}

          <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.body}>
            {filter === 'TABLES' ? (
              <View style={styles.tablesGrid}>
                {tables.map((tbl) => {
                  const tblOrder = orderByTableId.get(tbl.id);
                  const tblSummary = tblOrder
                    ? deriveOrderKitchenSummary(tblOrder.items)
                    : null;
                  const isReady = Boolean(tblSummary?.shouldNotifyPickup);
                  const accent = tbl.color ?? colors.primary;
                  const isRound = tbl.shape === 'ROUND';

                  return (
                    <Pressable
                      key={tbl.id}
                      onPress={() => {
                        onSelectTable(tbl.id);
                        onClose();
                      }}
                      style={[
                        styles.tableCard,
                        {
                          borderColor: isReady
                            ? colors.success
                            : tblOrder
                              ? accent
                              : colors.border,
                          backgroundColor: isReady
                            ? colors.successSoft
                            : tblOrder
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                        },
                      ]}>
                      <View style={styles.tableCardTop}>
                        <View
                          style={[
                            styles.tableShapeBadge,
                            isRound && styles.tableShapeRound,
                            { backgroundColor: isReady ? colors.success : accent },
                          ]}>
                          <Utensils size={12} color="#FFFFFF" />
                        </View>
                        <Text style={[styles.tableCardName, { color: colors.ink }]}>
                          {tbl.name}
                        </Text>
                      </View>
                      {showTableZoneAndCapacity && (tbl.zone || tbl.capacity) ? (
                        <Text style={[styles.tableCardZone, { color: colors.inkMuted }]}>
                          {[tbl.zone || null, tbl.capacity ? `${tbl.capacity} pers.` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      ) : null}
                      {tblOrder ? (
                        <View style={styles.tableCardMeta}>
                          <Text style={[styles.tableCardTotal, { color: colors.ink }]}>
                            {formatCurrencyCents(tblOrder.totalCents)}
                          </Text>
                          <Text
                            style={[
                              styles.tableCardStatus,
                              { color: isReady ? colors.success : colors.primary },
                            ]}>
                            {isReady ? 'LISTO' : `#${tblOrder.displayNumber}`}
                          </Text>
                        </View>
                      ) : (
                        <Text style={[styles.tableFreeText, { color: colors.success }]}>
                          Libre
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ) : sorted.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                  Sin tickets pendientes
                </Text>
                <Text style={[styles.emptySub, { color: colors.inkMuted }]}>
                  Cuando guardes una cuenta aparecerá aquí.
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {sorted.map(({ order, title, summary }) => {
                  const isSelectedRow = activeSelectedIds.includes(order.id);
                  const isCurrentActive = order.id === activeOrderId;
                  const metaParts = [
                    formatShortAgo(order.createdAt),
                    title !== `#${order.displayNumber}` ? `#${order.displayNumber}` : null,
                    order.customerNameSnapshot ?? null,
                  ].filter(Boolean);

                  const isCooking =
                    !summary.shouldNotifyPickup &&
                    (summary.overallState === 'COOKING' ||
                      summary.overallState === 'QUEUED');

                  return (
                    <Pressable
                      key={order.id}
                      onPress={() => {
                        onSelectOrder(order.id);
                        onClose();
                      }}
                      style={({ pressed }) => [
                        styles.ticketRow,
                        {
                          borderBottomColor: colors.border,
                          backgroundColor: isCurrentActive
                            ? colors.primarySoft
                            : colors.surface,
                        },
                        pressed && { backgroundColor: colors.surfaceSubtle },
                      ]}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          toggleSelectOne(order.id);
                        }}
                        style={styles.checkboxHit}
                        hitSlop={8}>
                        <View
                          style={[
                            styles.checkbox,
                            {
                              borderColor: isSelectedRow
                                ? colors.primary
                                : colors.borderStrong,
                              backgroundColor: isSelectedRow
                                ? colors.primary
                                : colors.surface,
                            },
                          ]}>
                          {isSelectedRow ? (
                            <Check size={13} color="#FFFFFF" strokeWidth={3} />
                          ) : null}
                        </View>
                      </Pressable>

                      <View style={styles.rowMain}>
                        <Text
                          style={[styles.rowTitle, { color: colors.ink }]}
                          numberOfLines={1}>
                          {title}
                        </Text>
                        <Text
                          style={[styles.rowMeta, { color: colors.inkMuted }]}
                          numberOfLines={1}>
                          {metaParts.join(' · ')}
                        </Text>
                      </View>

                      <View style={styles.rowRight}>
                        <Text style={[styles.rowAmount, { color: colors.ink }]}>
                          {formatCurrencyCents(order.totalCents)}
                        </Text>

                        {summary.shouldNotifyPickup ? (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              void onMarkServed(order.id);
                            }}
                            style={[
                              styles.readyPill,
                              { backgroundColor: colors.success },
                            ]}>
                            <Bell size={10} color="#FFFFFF" />
                            <Text style={styles.readyPillText}>LISTO</Text>
                          </Pressable>
                        ) : summary.overallState === 'SERVED' ? (
                          <Text style={[styles.cookingLabel, { color: colors.success }]}>
                            Entregado
                          </Text>
                        ) : isCooking ? (
                          <Text
                            style={[
                              styles.cookingLabel,
                              {
                                color: isStandaloneNoKds
                                  ? colors.inkSecondary
                                  : colors.warning,
                              },
                            ]}>
                            {isStandaloneNoKds ? 'Guardado' : 'En cocina'}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
          {confirmMergeOpen && activeSelectedIds.length >= 2 ? (
            <View style={styles.confirmOverlay}>
              <View
                style={[
                  styles.confirmDialogCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.confirmDialogTitle, { color: colors.ink }]}>
                  ¿Unir {activeSelectedIds.length} tickets en una sola cuenta?
                </Text>
                <Text
                  style={[
                    styles.confirmDialogBody,
                    { color: colors.inkSecondary },
                  ]}>
                  {selectedOrdersToMerge
                    .map(
                      (o) =>
                        `${getTicketPrimaryTitle(o)} (${formatCurrencyCents(o.totalCents)})`
                    )
                    .join(' + ')}
                  {`\n\nTotal combinado: ${formatCurrencyCents(mergeTotalCents)}. Se liberarán las demás mesas. Esta acción no se puede deshacer.`}
                </Text>
                <View style={styles.confirmDialogActions}>
                  <Pressable
                    disabled={merging}
                    onPress={() => setConfirmMergeOpen(false)}
                    style={[
                      styles.confirmNoBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <Text style={[styles.confirmNoText, { color: colors.ink }]}>
                      Cancelar
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={merging}
                    onPress={() => void handleConfirmMerge()}
                    style={[
                      styles.confirmYesBtn,
                      { backgroundColor: colors.primary },
                    ]}>
                    <Text style={styles.confirmYesText}>
                      {merging ? 'Uniendo...' : 'Sí, unir'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          {confirmCancelOpen && activeSelectedIds.length > 0 ? (
            <View style={styles.confirmOverlay}>
              <View
                style={[
                  styles.confirmDialogCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.confirmDialogTitle, { color: colors.ink }]}>
                  ¿Eliminar {activeSelectedIds.length}{' '}
                  {activeSelectedIds.length === 1 ? 'ticket abierto' : 'tickets abiertos'}?
                </Text>
                <Text
                  style={[
                    styles.confirmDialogBody,
                    { color: colors.inkSecondary },
                  ]}>
                  Se cancelará la selección y se liberarán las mesas asignadas. Esta acción no se puede deshacer.
                </Text>
                <View style={styles.confirmDialogActions}>
                  <Pressable
                    disabled={merging}
                    onPress={() => setConfirmCancelOpen(false)}
                    style={[
                      styles.confirmNoBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <Text style={[styles.confirmNoText, { color: colors.ink }]}>
                      Cancelar
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={merging}
                    onPress={() => void handleConfirmCancelSelected()}
                    style={[
                      styles.confirmYesBtn,
                      { backgroundColor: colors.danger },
                    ]}>
                    <Text style={styles.confirmYesText}>
                      {merging ? 'Eliminando...' : 'Sí, eliminar'}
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
    backgroundColor: 'rgba(15, 23, 30, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 740,
    height: '86%',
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
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  newBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    minHeight: 50,
  },
  toolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionKicker: {
    fontSize: 13,
    fontWeight: '800',
  },
  mergeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  mergeBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  cancelSelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  cancelSelBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  confirmDangerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  confirmDangerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  confirmDangerBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 30, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 20,
  },
  confirmDialogCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  confirmDialogTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  confirmDialogBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  confirmDialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  confirmNoBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  confirmNoText: {
    fontSize: 12,
    fontWeight: '700',
  },
  confirmYesBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  confirmYesText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  toolBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  toolIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  scrollFlex: {
    flex: 1,
  },
  body: {
    flexGrow: 1,
  },
  listContainer: {
    flex: 1,
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  checkboxHit: {
    padding: 2,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  rowMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowAmount: {
    fontSize: 16,
    fontWeight: '800',
  },
  readyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  readyPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  cookingLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
  },
  tablesGrid: {
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tableCard: {
    width: '47%',
    minWidth: 145,
    flexGrow: 1,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 4,
  },
  tableCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tableShapeBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableShapeRound: {
    borderRadius: 999,
  },
  tableCardName: {
    fontSize: 15,
    fontWeight: '800',
  },
  tableCardZone: {
    fontSize: 12,
  },
  tableCardMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  tableCardTotal: {
    fontSize: 15,
    fontWeight: '800',
  },
  tableCardStatus: {
    fontSize: 11,
    fontWeight: '800',
  },
  tableFreeText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
  },
});
