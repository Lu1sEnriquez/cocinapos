import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import {
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  Monitor,
  Moon,
  ShoppingBag,
  Sun,
  Utensils,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  buildDeliveryBoard,
  type DeliveryChannelFilter,
} from '@/domain/kitchen/deliveryBoard';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatElapsedMinutes } from '@/utils/format';
import { playPosSound } from '@/utils/posSounds';

type DisplayMode = 'COUNTER' | 'TV';

export default function DeliveryDisplayScreen() {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const isTwoColumn = width >= 760;

  const {
    isReady,
    isLoading,
    error,
    catalog,
    orders,
    storeProfile,
    posLayoutPrefs,
    staffMembers,
    pinSecurity,
    lanConnectionState,
    bootstrap,
    setLockedDeviceMode,
    setColorSchemeMode,
    markOrderItemsServed,
  } = usePosStore();

  const [channelFilter, setChannelFilter] = useState<DeliveryChannelFilter>('ALL');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('COUNTER');
  const [exitPinOpen, setExitPinOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevReadyIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void activateKeepAwakeAsync('delivery-screen');
    return () => {
      void deactivateKeepAwake('delivery-screen');
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const board = useMemo(() => {
    if (!catalog) {
      return { preparing: [], ready: [] };
    }
    return buildDeliveryBoard({
      orders,
      diningOptions: catalog.diningOptions,
      tables: catalog.tables,
      filter: channelFilter,
    });
  }, [catalog, orders, channelFilter]);

  useEffect(() => {
    if (!isReady || !catalog) return;
    const currentIds = new Set(board.ready.map((card) => card.orderId));
    if (prevReadyIdsRef.current === null) {
      prevReadyIdsRef.current = currentIds;
      return;
    }
    let hasNewlyReady = false;
    for (const id of currentIds) {
      if (!prevReadyIdsRef.current.has(id)) {
        hasNewlyReady = true;
        break;
      }
    }
    prevReadyIdsRef.current = currentIds;
    if (hasNewlyReady) {
      playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
    }
  }, [isReady, catalog, board.ready, posLayoutPrefs.enableSounds]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.inkSecondary }]}>
          {error ?? (isLoading ? 'Cargando pantalla de entrega...' : 'Iniciando...')}
        </Text>
      </SafeAreaView>
    );
  }

  const clockLabel = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <View style={styles.topLeft}>
          <Pressable
            onPress={() => {
              if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
                setExitPinOpen(true);
                return;
              }
              setLockedDeviceMode(null);
              router.push('/');
            }}
            style={styles.topActionBtn}
            hitSlop={8}>
            <ArrowLeft size={18} color="#FFFFFF" />
          </Pressable>
          <Monitor size={20} color="#FFFFFF" />
          <View>
            <Text style={styles.topTitle}>Pantalla de Entrega</Text>
            <Text style={styles.topSubtitle}>
              {storeProfile.organizationName} · {storeProfile.storeName}
            </Text>
          </View>
        </View>

        <View style={styles.topRight}>
          <View style={styles.lanBadge}>
            <View
              style={[
                styles.lanDot,
                {
                  backgroundColor:
                    lanConnectionState === 'CONNECTED'
                      ? '#4ADE80'
                      : '#FBBF24',
                },
              ]}
            />
            <Text style={styles.lanBadgeText}>
              {lanConnectionState === 'CONNECTED' ? 'LAN' : 'Local'}
            </Text>
          </View>
          <View style={styles.clockBadge}>
            <Clock size={14} color="#FFFFFF" />
            <Text style={styles.clockText}>{clockLabel}</Text>
          </View>
          <Pressable
            onPress={() =>
              setDisplayMode((prev) => (prev === 'COUNTER' ? 'TV' : 'COUNTER'))
            }
            style={[
              styles.topActionBtn,
              displayMode === 'TV' && styles.topActionActive,
            ]}>
            {displayMode === 'TV' ? (
              <Monitor size={15} color="#FFFFFF" />
            ) : (
              <ShoppingBag size={15} color="#FFFFFF" />
            )}
            <Text style={styles.topActionText}>
              {displayMode === 'TV' ? 'Modo TV' : 'Modo Barra'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Tema claro' : 'Tema oscuro'}
            onPress={() => setColorSchemeMode(isDark ? 'LIGHT' : 'DARK')}
            style={styles.topActionBtn}
            hitSlop={8}>
            {isDark ? (
              <Sun size={16} color="#FFFFFF" />
            ) : (
              <Moon size={16} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.filterBar,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        {(
          [
            { id: 'ALL', label: 'Todos' },
            { id: 'PICKUP', label: 'Mostrador / Para llevar' },
            { id: 'TABLES', label: 'Mesas' },
          ] as const
        ).map((opt) => {
          const active = channelFilter === opt.id;
          return (
            <Pressable
              key={opt.id}
              onPress={() => setChannelFilter(opt.id)}
              style={[
                styles.filterPill,
                {
                  borderColor: active ? colors.primary : colors.borderStrong,
                  backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.filterText,
                  { color: active ? '#FFFFFF' : colors.ink },
                ]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.boardGrid, isTwoColumn && styles.boardGridRow]}>
        {/* Left column: Preparing */}
        <View
          style={[
            styles.columnCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View
            style={[
              styles.columnHeader,
              {
                backgroundColor: colors.surfaceSubtle,
                borderBottomColor: colors.border,
              },
            ]}>
            <View style={styles.columnTitleRow}>
              <ChefHat size={20} color={colors.primary} />
              <Text style={[styles.columnTitle, { color: colors.ink }]}>
                EN PREPARACIÓN
              </Text>
            </View>
            <View
              style={[styles.countBadge, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.countBadgeText, { color: colors.primary }]}>
                {board.preparing.length}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.columnList}>
            {board.preparing.length === 0 ? (
              <View style={styles.emptyState}>
                <ChefHat size={34} color={colors.inkMuted} />
                <Text style={[styles.emptyTitle, { color: colors.inkSecondary }]}>
                  Sin pedidos en preparación
                </Text>
              </View>
            ) : (
              board.preparing.map((card) => {
                const elapsed = formatElapsedMinutes(card.sentAt, nowMs);
                const hasPartialReady = card.readyCount > 0;
                return (
                  <View
                    key={card.orderId}
                    style={[
                      styles.prepCard,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: hasPartialReady
                          ? colors.warningBorder
                          : colors.border,
                      },
                    ]}>
                    <View style={styles.cardTopRow}>
                      <Text style={[styles.folioPrep, { color: colors.ink }]}>
                        #{card.displayNumber}
                      </Text>
                      <View
                        style={[
                          styles.channelPill,
                          { backgroundColor: colors.surfaceMuted },
                        ]}>
                        {card.isTableOrder ? (
                          <Utensils size={12} color={colors.inkSecondary} />
                        ) : (
                          <ShoppingBag size={12} color={colors.inkSecondary} />
                        )}
                        <Text
                          style={[
                            styles.channelPillText,
                            { color: colors.inkSecondary },
                          ]}>
                          {card.channelLabel}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[styles.customerLabel, { color: colors.ink }]}
                      numberOfLines={1}>
                      {card.label}
                    </Text>

                    <View style={styles.cardBottomRow}>
                      <View
                        style={[
                          styles.progressBadge,
                          {
                            backgroundColor: hasPartialReady
                              ? colors.warningSoft
                              : colors.primarySoft,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.progressBadgeText,
                            {
                              color: hasPartialReady
                                ? colors.warning
                                : colors.primary,
                            },
                          ]}>
                          {hasPartialReady
                            ? `${card.readyCount}/${card.totalItems} listos`
                            : `${card.totalItems} pzas · En cocina`}
                        </Text>
                      </View>

                      <View style={styles.elapsedRow}>
                        <Clock size={13} color={colors.inkMuted} />
                        <Text
                          style={[
                            styles.elapsedText,
                            { color: colors.inkSecondary },
                          ]}>
                          {elapsed.label}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>

        {/* Right column: Ready for pickup */}
        <View
          style={[
            styles.columnCard,
            { backgroundColor: colors.surface, borderColor: colors.successBorder },
          ]}>
          <View
            style={[
              styles.columnHeader,
              {
                backgroundColor: colors.successSoft,
                borderBottomColor: colors.successBorder,
              },
            ]}>
            <View style={styles.columnTitleRow}>
              <CheckCircle2 size={21} color={colors.success} />
              <Text style={[styles.columnTitle, { color: colors.success }]}>
                ¡LISTO PARA RECOGER!
              </Text>
            </View>
            <View style={[styles.countBadge, { backgroundColor: colors.success }]}>
              <Text style={[styles.countBadgeText, { color: '#FFFFFF' }]}>
                {board.ready.length}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.columnList}>
            {board.ready.length === 0 ? (
              <View style={styles.emptyState}>
                <CheckCircle2 size={34} color={colors.inkMuted} />
                <Text style={[styles.emptyTitle, { color: colors.inkSecondary }]}>
                  Sin pedidos pendientes de entrega
                </Text>
              </View>
            ) : (
              board.ready.map((card) => (
                <View
                  key={card.orderId}
                  style={[
                    styles.readyCard,
                    {
                      backgroundColor: colors.successSoft,
                      borderColor: colors.success,
                    },
                  ]}>
                  <View style={styles.cardTopRow}>
                    <Text style={[styles.folioReady, { color: colors.success }]}>
                      #{card.displayNumber}
                    </Text>
                    <View
                      style={[
                        styles.readyChip,
                        { backgroundColor: colors.success },
                      ]}>
                      <Text style={styles.readyChipText}>
                        {card.totalItems} {card.totalItems === 1 ? 'artículo' : 'artículos'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.readyFooterRow}>
                    <View style={styles.readyLabelCol}>
                      <Text
                        style={[styles.readyCustomerLabel, { color: colors.ink }]}
                        numberOfLines={1}>
                        {card.label}
                      </Text>
                      <Text
                        style={[
                          styles.readyChannelSub,
                          { color: colors.inkSecondary },
                        ]}>
                        {card.channelLabel}
                      </Text>
                    </View>

                    {displayMode === 'COUNTER' ? (
                      <Pressable
                        onPress={() => void markOrderItemsServed(card.orderId)}
                        style={({ pressed }) => [
                          styles.deliverBtn,
                          { backgroundColor: colors.success },
                          pressed && { opacity: 0.85 },
                        ]}>
                        <CheckCircle2 size={17} color="#FFFFFF" />
                        <Text style={styles.deliverBtnText}>Entregado</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>

      <PinPadModal
        visible={exitPinOpen}
        title="Salir de Pantalla de Entrega"
        subtitle="Ingresa PIN de Dueño o Gerente para cambiar el modo del dispositivo."
        requiredAction="SWITCH_DEVICE_MODE"
        staffMembers={staffMembers}
        onClose={() => setExitPinOpen(false)}
        onAuthorized={() => {
          setExitPinOpen(false);
          setLockedDeviceMode(null);
          router.push('/');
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
    fontWeight: '600',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  topSubtitle: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 12,
    fontWeight: '500',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  lanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  lanDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  lanBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  clockText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  topActionActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  topActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  filterBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '700',
  },
  boardGrid: {
    flex: 1,
    padding: 12,
    gap: 12,
  },
  boardGridRow: {
    flexDirection: 'row',
  },
  columnCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  columnTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  columnTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  countBadge: {
    minWidth: 32,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    fontSize: 14,
    fontWeight: '800',
  },
  columnList: {
    padding: 12,
    gap: 10,
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  prepCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  folioPrep: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  channelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  channelPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  customerLabel: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  progressBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  elapsedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  elapsedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  readyCard: {
    borderRadius: 14,
    borderWidth: 2,
    padding: 16,
    gap: 10,
  },
  folioReady: {
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  readyChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  readyChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  readyFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  readyLabelCol: {
    flex: 1,
    gap: 2,
  },
  readyCustomerLabel: {
    fontSize: 20,
    fontWeight: '800',
  },
  readyChannelSub: {
    fontSize: 13,
    fontWeight: '600',
  },
  deliverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  deliverBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
