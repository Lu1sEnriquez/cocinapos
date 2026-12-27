import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, type Href } from 'expo-router';
import {
  AlertTriangle,
  Ban,
  Check,
  ChefHat,
  Clock,
  Layers,
  Moon,
  MoreVertical,
  RotateCcw,
  Sun,
  Wifi,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Divider, Menu } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  buildAllDaySummary,
  selectVisibleKdsStationItems,
} from '@/domain/kitchen/kds';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { Availability86Modal } from '@/features/kds/Availability86Modal';
import { RecallModal } from '@/features/kds/RecallModal';
import { LanAlertBanner } from '@/features/sync/LanAlertBanner';
import { LanQuickStatusSheet } from '@/features/sync/LanQuickStatusSheet';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatElapsedMinutes } from '@/utils/format';
import { playPosSound } from '@/utils/posSounds';

const SLA_WARN_MINUTES = 8;
const SLA_DANGER_MINUTES = 15;

export default function KdsScreen() {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const isWideKds = width >= 900;
  const isCompactHeader = width < 820;
  const isPhone = width < 680;
  const {
    isReady,
    isLoading,
    error,
    catalog,
    orders,
    kdsMode,
    posLayoutPrefs,
    staffMembers,
    pinSecurity,
    lanConfig,
    lanConnectionState,
    lanPendingCount,
    kdsStationAssignments,
    bootstrap,
    setLockedDeviceMode,
    setColorSchemeMode,
    setKdsMode,
    advanceKitchenItem,
    completeKitchenTicket,
    recallKitchenItem,
    recallKitchenTicket,
    toggleVariantAvailability,
  } = usePosStore();

  const [manualStationSelection, setManualStationSelection] = useState<
    string | null | 'AUTO'
  >('AUTO');
  const [lanSheetOpen, setLanSheetOpen] = useState(false);
  const assignedStationsForThisKds = useMemo(() => {
    const code = (lanConfig.deviceCode || 'K1').trim().toUpperCase();
    return kdsStationAssignments[code] ?? [];
  }, [kdsStationAssignments, lanConfig.deviceCode]);
  const selectedStationId: string | null =
    manualStationSelection === 'AUTO'
      ? assignedStationsForThisKds.length === 1
        ? assignedStationsForThisKds[0]
        : null
      : manualStationSelection;
  const setSelectedStationId = (stationId: string | null) =>
    setManualStationSelection(stationId);
  const [allDayPref, setAllDayPref] = useState<boolean | null>(null);
  const [kdsMenuOpen, setKdsMenuOpen] = useState(false);
  const [modal86Open, setModal86Open] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const [pinTarget, setPinTarget] = useState<'EXIT' | 'LAN' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevActiveRoundsRef = useRef<Set<string> | null>(null);
  const showAllDay = allDayPref ?? isWideKds;

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void activateKeepAwakeAsync('kds-screen');
    return () => {
      void deactivateKeepAwake('kds-screen');
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const allItemsFlat = useMemo(() => orders.flatMap((o) => o.items), [orders]);

  const allDayRows = useMemo(
    () => buildAllDaySummary(allItemsFlat, selectedStationId),
    [allItemsFlat, selectedStationId]
  );

  const activeTickets = useMemo(() => {
    return orders
      .map((order) => {
        const comboParentsById = new Map(
          order.items
            .filter((i) => i.parentItemId === null)
            .map((i) => [i.id, i])
        );
        const { stationItems, activeBatchIds, hasActiveWork } =
          selectVisibleKdsStationItems(order.items, selectedStationId);

        const activeBatchIdSet = new Set(activeBatchIds);
        const activeBatches = order.batches.filter((b) => activeBatchIdSet.has(b.id));
        const activeBatchSentAt =
          activeBatches.length > 0
            ? activeBatches.reduce(
                (earliest, b) => (b.sentAt < earliest ? b.sentAt : earliest),
                activeBatches[0].sentAt
              )
            : order.batches[0]?.sentAt ?? order.createdAt;

        return {
          order,
          stationItems,
          comboParentsById,
          activeBatchSentAt,
          hasActiveWork,
        };
      })
      .filter((entry) => entry.hasActiveWork)
      .sort((a, b) => a.activeBatchSentAt.localeCompare(b.activeBatchSentAt));
  }, [orders, selectedStationId]);

  useEffect(() => {
    if (!isReady || !catalog) return;
    const currentKeys = new Set(
      activeTickets.map((t) => `${t.order.id}:${t.order.batches.length}`)
    );
    if (prevActiveRoundsRef.current === null) {
      prevActiveRoundsRef.current = currentKeys;
      return;
    }
    let hasNewRound = false;
    for (const key of currentKeys) {
      if (!prevActiveRoundsRef.current.has(key)) {
        hasNewRound = true;
        break;
      }
    }
    prevActiveRoundsRef.current = currentKeys;
    if (hasNewRound) {
      playPosSound('NEW_KDS_TICKET', posLayoutPrefs.enableSounds);
    }
  }, [isReady, catalog, activeTickets, posLayoutPrefs.enableSounds]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.inkSecondary }]}>
          {error ?? (isLoading ? 'Cargando comandas...' : 'Iniciando KDS...')}
        </Text>
        <LanQuickStatusSheet
        visible={lanSheetOpen}
        onClose={() => setLanSheetOpen(false)}
        onOpenFullLanConfig={() => {
          if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
            setPinTarget('LAN');
            return;
          }
          router.push('/admin?tab=LAN' as Href);
        }}
      />
    </SafeAreaView>
    );
  }

  const allDayTotalUnits = allDayRows.reduce((s, r) => s + r.totalQuantity, 0);

  const renderAllDayItems = () => (
    <ScrollView contentContainerStyle={styles.allDayList}>
      {allDayRows.length === 0 ? (
        <Text style={[styles.allDayEmpty, { color: colors.inkMuted }]}>
          Todo al día
        </Text>
      ) : (
        allDayRows.map((row) => (
          <View
            key={row.key}
            style={[
              styles.allDayRow,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[styles.allDayQty, { color: colors.primary }]}>
              {row.totalQuantity}×
            </Text>
            <View style={styles.allDayBody}>
              <Text style={[styles.allDayName, { color: colors.ink }]}>
                {row.productName}
                {row.variantName ? ` (${row.variantName})` : ''}
              </Text>
              {row.modifierSummary ? (
                <Text
                  style={[
                    styles.allDayMods,
                    { color: colors.inkSecondary },
                  ]}>
                  {row.modifierSummary}
                </Text>
              ) : null}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );

  const handleTapKdsItem = (
    orderId: string,
    itemId: string,
    prepStatus: string
  ) => {
    if (prepStatus === 'VOIDED' || prepStatus === 'HOLD') return;
    if (prepStatus === 'READY') {
      void advanceKitchenItem(orderId, itemId, 'COOKING');
      return;
    }
    if (prepStatus === 'QUEUED' && kdsMode === 'TWO_STEP') {
      void advanceKitchenItem(orderId, itemId, 'COOKING');
      return;
    }
    playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
    void advanceKitchenItem(orderId, itemId, 'READY');
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <View style={styles.topLeft}>
          <ChefHat size={20} color="#FFFFFF" />
          <View style={styles.topTitleWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {isPhone ? 'Cocina' : 'Cocina (KDS)'}
            </Text>
            <Text style={styles.subTitle} numberOfLines={1}>
              {catalog.storeName}
            </Text>
          </View>
        </View>

        <View style={styles.topRight}>
          <Pressable
            onPress={() => setAllDayPref(!showAllDay)}
            style={[
              styles.topActionBtn,
              showAllDay && { backgroundColor: 'rgba(255,255,255,0.28)' },
            ]}>
            <Layers size={15} color="#FFFFFF" />
            <Text style={styles.topActionText}>
              {isPhone ? `Total (${allDayTotalUnits})` : `Consolidado (${allDayTotalUnits})`}
            </Text>
          </Pressable>

          {!isCompactHeader ? (
            <>
              <Pressable
                onPress={() => setRecallOpen(true)}
                style={styles.topActionBtn}>
                <RotateCcw size={15} color="#FFFFFF" />
                <Text style={styles.topActionText}>Recuperar</Text>
              </Pressable>

              <Pressable
                onPress={() => setModal86Open(true)}
                style={[styles.topActionBtn, { backgroundColor: colors.danger }]}>
                <Ban size={15} color="#FFFFFF" />
                <Text style={styles.topActionText}>Agotados (86)</Text>
              </Pressable>
            </>
          ) : null}

          <Pressable
            onPress={() => setLanSheetOpen(true)}
            style={styles.lanBadge}
            hitSlop={6}>
            <View
              style={[
                styles.lanDot,
                {
                  backgroundColor:
                    lanConnectionState === 'CONNECTED'
                      ? '#4ADE80'
                      : lanConfig.networkRole === 'CLIENT'
                        ? '#F87171'
                        : '#FBBF24',
                },
              ]}
            />
            {!isPhone || lanPendingCount > 0 ? (
              <Text style={styles.lanBadgeText}>
                {lanPendingCount > 0
                  ? `${lanPendingCount} pend.`
                  : lanConnectionState === 'CONNECTED'
                    ? 'LAN'
                    : lanConfig.networkRole === 'CLIENT'
                      ? 'Sin red'
                      : 'Local'}
              </Text>
            ) : null}
          </Pressable>

          <Menu
            visible={kdsMenuOpen}
            onDismiss={() => setKdsMenuOpen(false)}
            anchor={
              <Pressable
                onPress={() => setKdsMenuOpen(true)}
                style={styles.topIconBtn}
                hitSlop={8}>
                <MoreVertical size={18} color="#FFFFFF" />
              </Pressable>
            }>
            <Menu.Item
              onPress={() => {
                setKdsMenuOpen(false);
                setKdsMode(kdsMode === 'ONE_TAP' ? 'TWO_STEP' : 'ONE_TAP');
              }}
              title={`Modo tachado: ${kdsMode === 'ONE_TAP' ? '1 toque' : '2 pasos'}`}
            />
            {isCompactHeader ? (
              <>
                <Menu.Item
                  onPress={() => {
                    setKdsMenuOpen(false);
                    setRecallOpen(true);
                  }}
                  title="Recuperar comandas"
                />
                <Menu.Item
                  onPress={() => {
                    setKdsMenuOpen(false);
                    setModal86Open(true);
                  }}
                  title="Agotados (86)"
                />
              </>
            ) : null}
            <Menu.Item
              leadingIcon={({ color }) =>
                isDark ? (
                  <Sun size={17} color={color} />
                ) : (
                  <Moon size={17} color={color} />
                )
              }
              onPress={() => {
                setKdsMenuOpen(false);
                setColorSchemeMode(isDark ? 'LIGHT' : 'DARK');
              }}
              title={isDark ? 'Tema claro' : 'Tema oscuro'}
            />
            <Menu.Item
              leadingIcon={({ color }) => <Wifi size={17} color={color} />}
              onPress={() => {
                setKdsMenuOpen(false);
                if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
                  setPinTarget('LAN');
                  return;
                }
                router.push('/admin?tab=LAN' as Href);
              }}
              title="Dispositivos y red local"
            />
            <Divider />
            <Menu.Item
              onPress={() => {
                setKdsMenuOpen(false);
                if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
                  setPinTarget('EXIT');
                  return;
                }
                setLockedDeviceMode(null);
                router.replace('/');
              }}
              title="Cambiar estación"
            />
          </Menu>
        </View>
      </View>

      <LanAlertBanner onOpenStatusSheet={() => setLanSheetOpen(true)} />

      <View
        style={[
          styles.stationBarWrap,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stationBar}>
        <Pressable
          onPress={() => setSelectedStationId(null)}
          style={[
            styles.stationPill,
            {
              borderColor:
                selectedStationId === null ? colors.primary : colors.borderStrong,
              backgroundColor:
                selectedStationId === null ? colors.primary : colors.surfaceSubtle,
            },
          ]}>
          <Text
            style={[
              styles.stationPillText,
              {
                color:
                  selectedStationId === null ? '#FFFFFF' : colors.inkSecondary,
              },
            ]}>
            Todas las estaciones
          </Text>
        </Pressable>

        {catalog.stations.map((st) => {
          const active = selectedStationId === st.id;
          return (
            <Pressable
              key={st.id}
              onPress={() => setSelectedStationId(st.id)}
              style={[
                styles.stationPill,
                {
                  borderColor: active ? colors.primary : colors.borderStrong,
                  backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.stationPillText,
                  { color: active ? '#FFFFFF' : colors.inkSecondary },
                ]}>
                {st.name}
              </Text>
            </Pressable>
          );
        })}
        </ScrollView>
        <View
          style={[
            styles.modeHintBar,
            { backgroundColor: colors.surfaceSubtle, borderTopColor: colors.border },
          ]}>
          <Text style={[styles.modeHintText, { color: colors.inkSecondary }]}>
            {kdsMode === 'ONE_TAP'
              ? 'Modo 1 toque · Toca un platillo para tacharlo · Toca la cabecera para completar la comanda'
              : 'Modo 2 pasos · 1er toque: En plancha · 2do toque: Listo · Toca la cabecera para completar'}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.ticketsWrap}>
          {activeTickets.length === 0 ? (
            <View style={styles.emptyBox}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: colors.surfaceMuted },
                ]}>
                <ChefHat size={28} color={colors.inkMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                Sin comandas pendientes
              </Text>
              <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
                Envía un pedido desde Ventas para verlo aparecer aquí al instante por
                estación.
              </Text>
            </View>
          ) : (
            <View style={styles.ticketsGrid}>
              {activeTickets.map(
                ({ order, stationItems, comboParentsById, activeBatchSentAt }) => {
                  const elapsed = formatElapsedMinutes(activeBatchSentAt, nowMs);
                const slaBg =
                  elapsed.minutes >= SLA_DANGER_MINUTES
                    ? colors.danger
                    : elapsed.minutes >= SLA_WARN_MINUTES
                      ? colors.warning
                      : colors.primary;
                const diningOpt = catalog.diningOptions.find(
                  (d) => d.id === order.diningOptionId
                );

                // Detect multi-person / multi-plate orders so Plancha plates together & Barra tags who gets each drink
                const orderAllSeats = new Set(order.items.map((i) => i.seatNumber));
                const stationSeats = Array.from(
                  new Set(stationItems.map((i) => i.seatNumber))
                ).sort((a, b) => {
                  if (a === 0) return 1;
                  if (b === 0) return -1;
                  return a - b;
                });
                const isMultiSeatOrder =
                  posLayoutPrefs.enableSeatSelection &&
                  (orderAllSeats.size > 1 ||
                    Array.from(orderAllSeats).some((s) => s !== 1));
                const shouldGroupByPlate =
                  posLayoutPrefs.enableSeatSelection &&
                  (stationSeats.length > 1 ||
                    (isMultiSeatOrder && stationItems.length > 1));

                const actionableItems = stationItems.filter(
                  (i) => i.prepStatus !== 'VOIDED' && i.prepStatus !== 'HOLD'
                );
                const doneCount = actionableItems.filter(
                  (i) => i.prepStatus === 'READY'
                ).length;

                return (
                  <View
                    key={order.id}
                    style={[
                      styles.ticketCard,
                      isPhone && styles.ticketCardPhone,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <Pressable
                      onPress={() => {
                        playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
                        void completeKitchenTicket(order.id, selectedStationId);
                      }}
                      style={({ pressed }) => [
                        styles.ticketHeader,
                        { backgroundColor: slaBg },
                        pressed && { opacity: 0.84 },
                      ]}>
                      <View style={styles.ticketHeaderMain}>
                        <Text style={styles.ticketNumber} numberOfLines={1}>
                          {order.orderName ?? `#${order.displayNumber}`}
                        </Text>
                        <Text style={styles.ticketMeta} numberOfLines={1}>
                          #{order.displayNumber} · {diningOpt?.name ?? 'Aquí'}
                          {order.batches.length > 1
                            ? ` · Ronda #${order.batches.length}`
                            : ''}
                        </Text>
                      </View>
                      <View style={styles.ticketHeaderBadges}>
                        {actionableItems.length > 0 ? (
                          <View
                            style={[
                              styles.progressBadge,
                              doneCount === actionableItems.length && {
                                backgroundColor: colors.success,
                              },
                            ]}>
                            <Check size={12} color="#FFFFFF" strokeWidth={3} />
                            <Text style={styles.progressBadgeText}>
                              {doneCount === actionableItems.length
                                ? 'Completar'
                                : `${doneCount}/${actionableItems.length} · Listo`}
                            </Text>
                          </View>
                        ) : null}
                        <View style={styles.timerBadge}>
                          <Clock size={13} color="#FFFFFF" />
                          <Text style={styles.ticketTimer}>{elapsed.label}</Text>
                        </View>
                      </View>
                    </Pressable>

                    <View style={styles.ticketItems}>
                      {(shouldGroupByPlate ? stationSeats : [null]).map((seatGroup) => {
                        const groupItems =
                          seatGroup === null
                            ? stationItems
                            : stationItems.filter((i) => i.seatNumber === seatGroup);

                        return (
                          <View
                            key={seatGroup === null ? 'all' : `plate-${seatGroup}`}
                            style={styles.kdsPlateGroup}>
                            {seatGroup !== null ? (
                              <View
                                style={[
                                  styles.kdsPlateBanner,
                                  {
                                    backgroundColor: colors.primarySoft,
                                    borderLeftColor: colors.primary,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.kdsPlateBannerText,
                                    { color: colors.primary },
                                  ]}>
                                  {seatGroup === 0
                                    ? 'CENTRO / COMPARTIR'
                                    : `PLATO ${seatGroup}`}
                                </Text>
                              </View>
                            ) : null}

                            {groupItems.map((item) => {
                        const parentCombo = item.parentItemId
                          ? comboParentsById.get(item.parentItemId)
                          : null;
                        const stationName = catalog.stations.find(
                          (s) => s.id === item.stationId
                        )?.name;
                        const isVoided = item.prepStatus === 'VOIDED';
                        const isReady = item.prepStatus === 'READY';
                        const isHold = item.prepStatus === 'HOLD';
                        const isTwoStepCooking =
                          kdsMode === 'TWO_STEP' && item.prepStatus === 'COOKING';
                        const allergyMods = item.modifiers.filter((m) => m.isAllergy);
                        const regularMods = item.modifiers.filter((m) => !m.isAllergy);
                        const regularModsText = regularMods
                          .map((m) =>
                            m.quantity > 1
                              ? `${m.quantity}× ${m.modifierNameSnapshot}`
                              : m.modifierNameSnapshot
                          )
                          .join(', ');

                        return (
                          <Pressable
                            key={item.id}
                            disabled={isVoided || isHold}
                            onPress={() =>
                              handleTapKdsItem(order.id, item.id, item.prepStatus)
                            }
                            style={({ pressed }) => [
                              styles.kdsItemRow,
                              { borderBottomColor: colors.border },
                              isTwoStepCooking && {
                                borderLeftWidth: 3,
                                borderLeftColor: colors.primary,
                                paddingLeft: 8,
                              },
                              isReady && styles.kdsItemRowReady,
                              isVoided && {
                                backgroundColor: colors.dangerSoft,
                                padding: 8,
                                borderRadius: 8,
                              },
                              pressed && !isVoided && !isHold && { opacity: 0.72 },
                            ]}>
                            <View style={styles.kdsItemInfo}>
                              {parentCombo ||
                              (isMultiSeatOrder && !shouldGroupByPlate) ||
                              (posLayoutPrefs.enableCourses && item.courseNumber > 1) ||
                              isHold ? (
                                <View style={styles.kdsTagsRow}>
                                  {parentCombo ? (
                                    <Text
                                      style={[
                                        styles.comboContextTag,
                                        { color: colors.primary },
                                      ]}>
                                      [{parentCombo.productNameSnapshot}]
                                    </Text>
                                  ) : null}
                                  {isMultiSeatOrder && !shouldGroupByPlate ? (
                                    <Text
                                      style={[
                                        styles.kdsSeatPill,
                                        {
                                          backgroundColor: colors.primarySoft,
                                          color: colors.primary,
                                        },
                                      ]}>
                                      {item.seatNumber === 0
                                        ? 'Centro'
                                        : `Plato ${item.seatNumber}`}
                                    </Text>
                                  ) : null}
                                  {posLayoutPrefs.enableCourses && item.courseNumber > 1 ? (
                                    <Text
                                      style={[
                                        styles.kdsSeatPill,
                                        {
                                          backgroundColor:
                                            item.prepStatus === 'HOLD'
                                              ? colors.warningSoft
                                              : colors.surfaceMuted,
                                          color:
                                            item.prepStatus === 'HOLD'
                                              ? colors.warning
                                              : colors.inkSecondary,
                                        },
                                      ]}>
                                      Tiempo {item.courseNumber}
                                    </Text>
                                  ) : null}
                                  {isHold ? (
                                    <Text
                                      style={[
                                        styles.kdsSeatPill,
                                        {
                                          backgroundColor: colors.warningSoft,
                                          color: colors.warning,
                                        },
                                      ]}>
                                      En espera
                                    </Text>
                                  ) : null}
                                </View>
                              ) : null}

                              <Text
                                style={[
                                  styles.kdsItemName,
                                  {
                                    color: isVoided
                                      ? colors.danger
                                      : isReady
                                        ? colors.inkMuted
                                        : colors.ink,
                                  },
                                  (isVoided || isReady) && styles.strikeText,
                                ]}>
                                {item.quantity}× {item.productNameSnapshot}
                                {item.variantNameSnapshot
                                  ? ` (${item.variantNameSnapshot})`
                                  : ''}
                              </Text>

                              {isVoided ? (
                                <Text
                                  style={[
                                    styles.voidNotice,
                                    { color: colors.danger },
                                  ]}>
                                  CANCELADO
                                  {item.voidReason ? `: ${item.voidReason}` : ''}
                                </Text>
                              ) : (
                                <>
                                  {allergyMods.length > 0 ? (
                                    <View
                                      style={[
                                        styles.kdsAllergyBadge,
                                        {
                                          backgroundColor: colors.dangerSoft,
                                          borderColor: colors.danger,
                                        },
                                      ]}>
                                      <AlertTriangle size={12} color={colors.danger} />
                                      <Text
                                        style={[
                                          styles.kdsAllergyText,
                                          { color: colors.danger },
                                          isReady && styles.strikeText,
                                        ]}>
                                        ALERGIA:{' '}
                                        {allergyMods
                                          .map((m) => m.modifierNameSnapshot)
                                          .join(', ')}
                                      </Text>
                                    </View>
                                  ) : null}
                                  {regularModsText.length > 0 ? (
                                    <Text
                                      style={[
                                        styles.kdsModSummary,
                                        {
                                          color: isReady
                                            ? colors.inkMuted
                                            : colors.inkSecondary,
                                        },
                                        isReady && styles.strikeText,
                                      ]}>
                                      {regularModsText}
                                    </Text>
                                  ) : null}
                                </>
                              )}

                              {item.notes && !isVoided ? (
                                <Text
                                  style={[
                                    styles.kdsNote,
                                    { color: isReady ? colors.inkMuted : colors.warning },
                                    isReady && styles.strikeText,
                                  ]}>
                                  Nota: {item.notes}
                                </Text>
                              ) : null}

                              {!selectedStationId && stationName ? (
                                <Text
                                  style={[
                                    styles.stationMiniLabel,
                                    { color: colors.inkMuted },
                                  ]}>
                                  {stationName}
                                </Text>
                              ) : null}
                            </View>
                            {!isVoided && !isHold && (isReady || kdsMode === 'TWO_STEP') ? (
                              <View
                                style={[
                                  styles.itemStatusPill,
                                  {
                                    backgroundColor: isReady
                                      ? colors.successSoft
                                      : isTwoStepCooking
                                        ? colors.primarySoft
                                        : colors.surfaceMuted,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.itemStatusPillText,
                                    {
                                      color: isReady
                                        ? colors.success
                                        : isTwoStepCooking
                                          ? colors.primary
                                          : colors.inkSecondary,
                                    },
                                  ]}>
                                  {isReady
                                    ? 'Listo'
                                    : isTwoStepCooking
                                      ? 'En plancha'
                                      : 'Pendiente'}
                                </Text>
                              </View>
                            ) : null}
                          </Pressable>
                        );
                      })}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>

        {showAllDay && isWideKds ? (
          <View
            style={[
              styles.allDayPanel,
              {
                backgroundColor: colors.surface,
                borderLeftColor: colors.border,
              },
            ]}>
            <Text style={[styles.allDayTitle, { color: colors.ink }]}>
              Vista Consolidada
            </Text>
            <Text style={[styles.allDaySub, { color: colors.inkMuted }]}>
              Total activo por preparar
            </Text>
            {renderAllDayItems()}
          </View>
        ) : null}
      </View>

      <Modal
        visible={showAllDay && !isWideKds}
        transparent
        animationType="fade"
        onRequestClose={() => setAllDayPref(false)}>
        <View style={styles.allDayModalBackdrop}>
          <Pressable
            style={styles.allDayModalSpacer}
            onPress={() => setAllDayPref(false)}
          />
          <View
            style={[
              styles.allDayModalSheet,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}>
            <View style={styles.allDayModalHeader}>
              <View>
                <Text style={[styles.allDayTitle, { color: colors.ink }]}>
                  Vista Consolidada ({allDayTotalUnits})
                </Text>
                <Text style={[styles.allDaySub, { color: colors.inkMuted }]}>
                  Total activo por preparar
                </Text>
              </View>
              <Pressable
                onPress={() => setAllDayPref(false)}
                style={[
                  styles.allDayCloseBtn,
                  { backgroundColor: colors.surfaceMuted },
                ]}
                hitSlop={8}>
                <X size={18} color={colors.ink} />
              </Pressable>
            </View>
            {renderAllDayItems()}
          </View>
        </View>
      </Modal>

      <Availability86Modal
        visible={modal86Open}
        catalog={catalog}
        onClose={() => setModal86Open(false)}
        onToggle={toggleVariantAvailability}
      />

      <RecallModal
        visible={recallOpen}
        orders={orders}
        stationId={selectedStationId}
        onClose={() => setRecallOpen(false)}
        onRecallTicket={(orderId) => recallKitchenTicket(orderId, selectedStationId)}
        onRecallItem={recallKitchenItem}
      />

      <PinPadModal
        visible={pinTarget !== null}
        title={
          pinTarget === 'LAN'
            ? 'Dispositivos y red local'
            : 'Salir de Cocina (KDS)'
        }
        subtitle={
          pinTarget === 'LAN'
            ? 'Ingresa PIN de Dueño o Gerente para configurar la conexión LAN.'
            : 'Ingresa PIN de Dueño o Gerente para cambiar el modo del dispositivo.'
        }
        requiredAction={
          pinTarget === 'LAN' ? 'OPEN_MODE_ADMIN' : 'SWITCH_DEVICE_MODE'
        }
        staffMembers={staffMembers}
        onClose={() => setPinTarget(null)}
        onAuthorized={() => {
          const target = pinTarget;
          setPinTarget(null);
          if (target === 'LAN') {
            router.push('/admin?tab=LAN' as Href);
            return;
          }
          setLockedDeviceMode(null);
          router.push('/');
        }}
      />
      <LanQuickStatusSheet
        visible={lanSheetOpen}
        onClose={() => setLanSheetOpen(false)}
        onOpenFullLanConfig={() => {
          if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
            setPinTarget('LAN');
            return;
          }
          router.push('/admin?tab=LAN' as Href);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  topTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subTitle: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  topIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  topActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  topActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  lanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  lanDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  lanBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  stationBarWrap: {
    borderBottomWidth: 1,
  },
  stationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  stationPill: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  stationPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  ticketsWrap: {
    padding: 14,
    flexGrow: 1,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    gap: 8,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 400,
  },
  ticketsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 14,
  },
  ticketCard: {
    width: 316,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
  },
  ticketCardPhone: {
    width: '100%',
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  ticketHeaderMain: {
    flex: 1,
    minWidth: 0,
  },
  ticketHeaderBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  progressBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  progressBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  ticketNumber: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  ticketMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ticketTimer: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  ticketItems: {
    padding: 10,
    gap: 6,
  },
  kdsPlateGroup: {
    gap: 4,
  },
  kdsPlateBanner: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderLeftWidth: 3,
  },
  kdsPlateBannerText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  kdsTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  kdsSeatPill: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  kdsItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  kdsItemRowReady: {
    opacity: 0.52,
  },
  kdsItemInfo: {
    flex: 1,
    gap: 2,
  },
  comboContextTag: {
    fontSize: 11,
    fontWeight: '800',
  },
  kdsItemName: {
    fontSize: 15,
    fontWeight: '700',
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  voidNotice: {
    fontSize: 12,
    fontWeight: '800',
  },
  kdsAllergyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    marginTop: 2,
  },
  kdsAllergyText: {
    fontSize: 12,
    fontWeight: '800',
  },
  kdsModSummary: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  kdsNote: {
    fontSize: 12,
    fontStyle: 'italic',
    fontWeight: '600',
  },
  stationMiniLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  allDayPanel: {
    width: 268,
    borderLeftWidth: 1,
    padding: 14,
    gap: 6,
  },
  allDayModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.48)',
    justifyContent: 'flex-end',
  },
  allDayModalSpacer: {
    flex: 1,
  },
  allDayModalSheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    padding: 16,
    gap: 8,
  },
  allDayModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  allDayCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allDayTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  allDaySub: {
    fontSize: 12,
    marginBottom: 6,
  },
  allDayList: {
    gap: 8,
  },
  allDayEmpty: {
    fontSize: 13,
    paddingVertical: 16,
  },
  allDayRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  allDayQty: {
    fontSize: 17,
    fontWeight: '800',
    minWidth: 30,
  },
  allDayBody: {
    flex: 1,
    gap: 2,
  },
  allDayName: {
    fontSize: 14,
    fontWeight: '700',
  },
  allDayMods: {
    fontSize: 12,
  },
  modeHintBar: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  modeHintText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  itemStatusPill: {
    alignSelf: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginLeft: 6,
  },
  itemStatusPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
});
