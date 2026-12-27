import { router, type Href } from 'expo-router';
import {
  ArrowLeft,
  ArrowRightLeft,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  LayoutGrid,
  Map as MapIcon,
  Menu as MenuIcon,
  Minus,
  Moon,
  MoreVertical,
  Plus,
  ReceiptText,
  Search,
  Send,
  ShoppingBag,
  Sun,
  Users,
  Utensils,
  Wifi,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, Dialog, Divider, Menu, Portal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PersistedOrderRecord } from '@/data/repository';
import { orderHasSentKitchenItems } from '@/domain/kitchen/orderTableOps';
import {
  buildWaiterTableModels,
  getHeldCoursesSummary,
  getReadyOrderAlerts,
  type TableStatusCardModel,
} from '@/domain/kitchen/waiterRound';
import { canQuickAddProduct } from '@/domain/combos/builder';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import { applyChannelPriceMarkupCents } from '@/domain/pricing/channelFees';
import type {
  ThermalTicketKind,
  ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import type { OrderItemDraft, PrepStatus } from '@/domain/types';
import {
  canRolePerformAction,
  ROLE_LABELS_ES,
  type ProtectedAction,
} from '@/domain/auth/pinAuth';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { CheckoutModal } from '@/features/pos/CheckoutModal';
import { ComboBuilderModal } from '@/features/pos/ComboBuilderModal';
import { EditOrderItemModal } from '@/features/pos/EditOrderItemModal';
import { MoveTableModal } from '@/features/pos/MoveTableModal';
import { OpenOrdersModal } from '@/features/pos/OpenOrdersModal';
import { ProductTile } from '@/features/pos/ProductTile';
import { SingleItemModal } from '@/features/pos/SingleItemModal';
import { ThermalTicketModal } from '@/features/pos/ThermalTicketModal';
import { useDirectOrderPrint } from '@/features/pos/useDirectOrderPrint';
import { LanAlertBanner } from '@/features/sync/LanAlertBanner';
import { LanQuickStatusSheet } from '@/features/sync/LanQuickStatusSheet';
import { FloorMapView } from '@/features/tables/FloorMapView';
import type { FloorTableVisualStatus } from '@/features/tables/TableShapeSvg';
import {
  WaiterSidebar,
  type WaiterOrderScope,
  type WaiterSidebarAction,
} from '@/features/waiter/WaiterSidebar';
import { usePosStore } from '@/store/usePosStore';
import { showAppAlert } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents, formatElapsedMinutes } from '@/utils/format';
import { playPosSound } from '@/utils/posSounds';

type WaiterView = 'MAP' | 'COMANDA';
type MobileComandaPane = 'MENU' | 'COMANDA';

const ZONE_TAKEOUT = '__NO_TABLE__';

function getCourseLabel(courseNumber: number): string {
  return `T${courseNumber}`;
}

function getSeatLabel(seatNumber: number): string {
  return seatNumber === 0 ? 'Centro' : `P${seatNumber}`;
}

function getPrepStatusDisplay(
  status: PrepStatus,
  courseNumber: number,
  colors: ReturnType<typeof useAppTheme>['colors']
): { label: string; bg: string; fg: string } {
  switch (status) {
    case 'HOLD':
      return {
        label: `En espera · T${courseNumber}`,
        bg: colors.warningSoft,
        fg: colors.warning,
      };
    case 'QUEUED':
      return {
        label: 'En cola',
        bg: colors.primarySoft,
        fg: colors.primary,
      };
    case 'COOKING':
      return {
        label: 'Preparando',
        bg: colors.warningSoft,
        fg: colors.warning,
      };
    case 'READY':
      return {
        label: '¡Listo!',
        bg: colors.successSoft,
        fg: colors.success,
      };
    case 'SERVED':
      return {
        label: 'Servido',
        bg: colors.surfaceMuted,
        fg: colors.inkSecondary,
      };
    case 'VOIDED':
      return {
        label: 'Cancelado',
        bg: colors.dangerSoft,
        fg: colors.danger,
      };
    default:
      return {
        label: 'Borrador',
        bg: colors.surfaceMuted,
        fg: colors.inkSecondary,
      };
  }
}

function getTableBadgeInfo(
  model: TableStatusCardModel,
  colors: ReturnType<typeof useAppTheme>['colors']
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
      label: 'En cocina',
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

export default function WaiterScreen() {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;
  const isPhone = width < 640;

  const {
    isReady,
    isLoading,
    error,
    catalog,
    orders,
    activeOrderId,
    storeProfile,
    posLayoutPrefs,
    floorRooms,
    showProductImages,
    draftDiningOptionId,
    draftTableId,
    draftOrderName,
    activeSeatNumber,
    activeCourseNumber,
    staffMembers,
    activeStaffId,
    pinSecurity,
    lanConfig,
    lanConnectionState,
    lanPendingCount,
    lastSyncedAt,
    bootstrap,
    setLockedDeviceMode,
    setColorSchemeMode,
    triggerManualSync,
    setActiveSeatNumber,
    setActiveCourseNumber,
    openWaiterTable,
    selectOpenOrder,
    moveOrderToTable,
    swapOrderTables,
    mergeOpenOrders,
    cancelOpenOrder,
    addSingleItem,
    addComboItem,
    updateOrderItem,
    removeDraftItem,
    voidSentItem,
    sendWaiterRoundToKitchen,
    fireOrderCourse,
    markOrderItemsServed,
    markItemServed,
    payOrder,
    updatePosLayoutPrefs,
  } = usePosStore();

  const [view, setView] = useState<WaiterView>('MAP');
  const [hasActiveSelection, setHasActiveSelection] = useState(false);
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [mobilePane, setMobilePane] = useState<MobileComandaPane>('MENU');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [visibleSeatCount, setVisibleSeatCount] = useState(2);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lanSheetOpen, setLanSheetOpen] = useState(false);
  const [orderScope, setOrderScope] = useState<WaiterOrderScope>('ALL');
  const [waiterMenuOpen, setWaiterMenuOpen] = useState(false);
  const [comandaMenuOpen, setComandaMenuOpen] = useState(false);
  const [openOrdersModalOpen, setOpenOrdersModalOpen] = useState(false);
  const [confirmCancelOrderOpen, setConfirmCancelOrderOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [singleModalProductId, setSingleModalProductId] = useState<string | null>(null);
  const [comboModalProductId, setComboModalProductId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [moveTableOpen, setMoveTableOpen] = useState(false);
  const [checkoutOrder, setCheckoutOrder] = useState<PersistedOrderRecord | null>(null);
  const [pinPrompt, setPinPrompt] = useState<{
    title: string;
    subtitle: string;
    requiredAction: ProtectedAction;
    onAuthorized: () => void | Promise<void>;
  } | null>(null);
  const [thermalPreview, setThermalPreview] = useState<{
    order: PersistedOrderRecord;
    kind: ThermalTicketKind;
    payment: ThermalTicketPaymentInfo | null;
  } | null>(null);
  const { hasLanPrinter, requestDirectPrint, reprintDialog } = useDirectOrderPrint({
    onToast: setToast,
    onOpenPreview: setThermalPreview,
  });

  const prevReadyCountRef = useRef<number | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === activeOrderId) ?? null,
    [orders, activeOrderId]
  );

  const activeStaff =
    staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;

  const openOrders = useMemo(
    () => orders.filter((o) => o.status === 'OPEN'),
    [orders]
  );

  const myOpenOrders = useMemo(
    () =>
      openOrders.filter(
        (o) =>
          (activeStaffId && o.createdBy === activeStaffId) ||
          (o.deviceId && o.deviceId === lanConfig.deviceCode)
      ),
    [openOrders, activeStaffId, lanConfig.deviceCode]
  );

  const scopedOrdersForModal = useMemo(
    () =>
      orderScope === 'MINE'
        ? orders.filter(
            (o) =>
              o.status !== 'OPEN' ||
              (activeStaffId && o.createdBy === activeStaffId) ||
              (o.deviceId && o.deviceId === lanConfig.deviceCode)
          )
        : orders,
    [orders, orderScope, activeStaffId, lanConfig.deviceCode]
  );

  const readyAlerts = useMemo(() => {
    if (!catalog) return [];
    return getReadyOrderAlerts(orders, catalog.tables);
  }, [catalog, orders]);

  const totalReadyItemsCount = useMemo(
    () => readyAlerts.reduce((sum, a) => sum + a.readyCount, 0),
    [readyAlerts]
  );

  useEffect(() => {
    if (!isReady || !catalog) return;
    if (prevReadyCountRef.current === null) {
      prevReadyCountRef.current = totalReadyItemsCount;
      return;
    }
    if (totalReadyItemsCount > prevReadyCountRef.current) {
      playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
    }
    prevReadyCountRef.current = totalReadyItemsCount;
  }, [isReady, catalog, totalReadyItemsCount, posLayoutPrefs.enableSounds]);

  const tableModels = useMemo(() => {
    if (!catalog) return [];
    return buildWaiterTableModels(catalog.tables, orders);
  }, [catalog, orders]);

  const noTableOpenOrders = useMemo(
    () =>
      openOrders.filter(
        (o) =>
          o.tableId === null &&
          (o.items.length > 0 || o.batches.length > 0)
      ),
    [openOrders]
  );

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.inkSecondary }]}>
          {error ?? (isLoading ? 'Cargando mesas y catálogo...' : 'Iniciando...')}
        </Text>
      </SafeAreaView>
    );
  }

  const activeDiningOptionId =
    activeOrder?.diningOptionId ??
    draftDiningOptionId ??
    catalog.diningOptions[0]?.id ??
    null;

  const activeTableId = activeOrder ? activeOrder.tableId : draftTableId;
  const activeTable = activeTableId
    ? (catalog.tables.find((t) => t.id === activeTableId) ?? null)
    : null;

  const comandaTitle = activeOrder
    ? `${activeTable?.name ?? activeOrder.orderName ?? 'Para llevar'} · #${activeOrder.displayNumber}`
    : activeTable
      ? `Nueva comanda · ${activeTable.name}`
      : draftOrderName.trim() || 'Nueva comanda · Para llevar';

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

  const editingItem =
    editingItemId && activeOrder
      ? (activeOrder.items.find((i) => i.id === editingItemId) ?? null)
      : null;
  const editingItemChildren =
    editingItem && activeOrder
      ? activeOrder.items.filter((i) => i.parentItemId === editingItem.id)
      : [];

  const handleOpenTable = (tableId: string | null) => {
    openWaiterTable(tableId);
    setVisibleSeatCount(2);
    setHasActiveSelection(true);
    setView('COMANDA');
    setMobilePane('MENU');
  };

  const handleOpenExistingOrder = (orderId: string) => {
    selectOpenOrder(orderId);
    setVisibleSeatCount(2);
    setHasActiveSelection(true);
    setView('COMANDA');
    setMobilePane('COMANDA');
  };

  const requestCancelOrders = async (orderIds: readonly string[]) => {
    const targets = orderIds
      .map((id) => orders.find((o) => o.id === id && o.status === 'OPEN'))
      .filter((o): o is PersistedOrderRecord => Boolean(o));
    if (targets.length === 0) return;

    const executeCancel = async () => {
      const cancellingActive =
        activeOrderId !== null && targets.some((o) => o.id === activeOrderId);
      for (const ord of targets) {
        await cancelOpenOrder(ord.id, 'Cuenta cancelada por mesero');
      }
      if (cancellingActive) {
        setHasActiveSelection(false);
        setView('MAP');
      }
      setToast(
        targets.length === 1
          ? `Cuenta #${targets[0].displayNumber} eliminada`
          : `${targets.length} cuentas eliminadas`
      );
    };

    const requiresManagerPin = targets.some((ord) => orderHasSentKitchenItems(ord));
    if (
      requiresManagerPin &&
      pinSecurity.pinLockEnabled &&
      pinSecurity.requirePinForVoidAndRefund &&
      (!activeStaff || !canRolePerformAction(activeStaff.role, 'VOID_SENT_ITEM'))
    ) {
      setPinPrompt({
        title: 'Autorizar cancelación de cuenta',
        subtitle:
          'Esta cuenta ya tiene platillos en cocina. Ingresa PIN de Dueño o Gerente.',
        requiredAction: 'VOID_SENT_ITEM',
        onAuthorized: executeCancel,
      });
      return;
    }

    await executeCancel();
  };

  const handleProductPress = (productId: string) => {
    const meta = catalog.products.find((p) => p.product.id === productId);
    if (!meta) return;

    if (meta.product.productType === 'COMBO') {
      setComboModalProductId(productId);
      return;
    }

    const productVariants = catalog.variants.filter((v) => v.productId === productId);
    const attachedGroupIds = catalog.productModifierGroups
      .filter((g) => g.productId === productId)
      .map((g) => g.modifierGroupId);

    if (
      canQuickAddProduct({
        product: meta.product,
        variantsCount: productVariants.length,
        defaultVariantPricingType: productVariants[0]?.pricingType,
        attachedGroupIds,
        modifierGroups: catalog.modifierGroups,
      })
    ) {
      const onlyVariant = productVariants[0];
      const effectiveCourse = posLayoutPrefs.enableCourses ? activeCourseNumber : 1;
      void addSingleItem({
        productId,
        variantId: onlyVariant.id,
        quantity: 1,
        courseNumber: effectiveCourse,
      })
        .then(() => {
          playPosSound('TAP', posLayoutPrefs.enableSounds);
          const seatSuffix = posLayoutPrefs.enableSeatSelection
            ? getSeatLabel(activeSeatNumber)
            : '';
          const courseSuffix = posLayoutPrefs.enableCourses
            ? getCourseLabel(effectiveCourse)
            : '';
          const metaTag = [seatSuffix, courseSuffix].filter(Boolean).join(' · ');
          setToast(
            metaTag
              ? `+1 ${meta.product.name} (${metaTag})`
              : `+1 ${meta.product.name}`
          );
        })
        .catch((err) =>
          setToast(err instanceof Error ? err.message : 'Artículo no disponible')
        );
      return;
    }

    setSingleModalProductId(productId);
  };

  const handleProductLongPress = (productId: string) => {
    const meta = catalog.products.find((p) => p.product.id === productId);
    if (!meta) return;
    if (meta.product.productType === 'COMBO') {
      setComboModalProductId(productId);
      return;
    }
    setSingleModalProductId(productId);
  };

  const executeSendRoundNow = async (queuedOffline: boolean) => {
    if (!activeOrder) return;
    try {
      const res = await sendWaiterRoundToKitchen(activeOrder.id);
      playPosSound('SENT', posLayoutPrefs.enableSounds);
      if (queuedOffline) {
        setToast(
          `Ronda #${res.batchNumber} guardada en cola (se enviará al reconectar con Caja)`
        );
      } else if (res.heldCount > 0 && res.firedCount > 0) {
        setToast(
          `Ronda #${res.batchNumber} enviada (${res.firedCount} a cocina, ${res.heldCount} en espera)`
        );
      } else if (res.heldCount > 0) {
        setToast(
          `Ronda #${res.batchNumber} guardada (${res.heldCount} en espera de tiempo)`
        );
      } else {
        setToast(`Ronda #${res.batchNumber} enviada a cocina`);
      }
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'No hay artículos nuevos por enviar'
      );
    }
  };

  const handleSendRound = async () => {
    if (!activeOrder) return;
    const currentNetRole =
      lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE');
    if (currentNetRole === 'CLIENT' && lanConnectionState !== 'CONNECTED') {
      showAppAlert({
        title: 'Sin conexión con Caja principal',
        message:
          'No hay conexión con la Caja/Anfitrión (puede estar apagada o fuera del Wi-Fi). Si guardas la ronda en cola, se enviará automáticamente a cocina en cuanto vuelva la señal.',
        buttons: [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Guardar en cola',
            onPress: () => {
              void executeSendRoundNow(true);
            },
          },
        ],
      });
      return;
    }
    await executeSendRoundNow(false);
  };

  const handleFireCourse = async (courseNumber: number) => {
    if (!activeOrder) return;
    try {
      const firedCount = await fireOrderCourse(activeOrder.id, courseNumber);
      playPosSound('SENT', posLayoutPrefs.enableSounds);
      setToast(
        `Tiempo ${courseNumber} marchado a cocina (${firedCount} ${firedCount === 1 ? 'platillo' : 'platillos'})`
      );
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'No se pudo marchar el tiempo'
      );
    }
  };

  const handleCycleDraftCourse = async (item: OrderItemDraft) => {
    if (!activeOrder || item.prepStatus !== 'DRAFT') return;
    const nextCourse = item.courseNumber >= 3 ? 1 : item.courseNumber + 1;
    await updateOrderItem(activeOrder.id, item.id, { courseNumber: nextCourse });
    playPosSound('TAP', posLayoutPrefs.enableSounds);
  };

  const renderReadyAlertsBanner = () => {
    if (readyAlerts.length === 0) return null;
    return (
      <View
        style={[
          styles.alertsBanner,
          {
            backgroundColor: colors.successSoft,
            borderBottomColor: colors.successBorder,
          },
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.alertsScroll}>
          {readyAlerts.map((alert) => (
            <View
              key={alert.orderId}
              style={[
                styles.alertChip,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.successBorder,
                },
              ]}>
              <Bell size={14} color={colors.success} />
              <Text style={[styles.alertChipText, { color: colors.ink }]}>
                {alert.title} · {alert.readyCount}{' '}
                {alert.readyCount === 1 ? 'listo' : 'listos'}
              </Text>
              <Pressable
                onPress={() => handleOpenExistingOrder(alert.orderId)}
                style={[styles.alertActionBtn, { backgroundColor: colors.primarySoft }]}>
                <Text style={[styles.alertActionText, { color: colors.primary }]}>
                  Abrir
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void markOrderItemsServed(alert.orderId);
                  setToast(`${alert.title} marcado como entregado`);
                }}
                style={[styles.alertActionBtn, { backgroundColor: colors.success }]}>
                <Text style={[styles.alertActionText, { color: '#FFFFFF' }]}>
                  Servir
                </Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderMapView = () => {
    const showTakeoutSection =
      (selectedZone === 'ALL' || selectedZone === ZONE_TAKEOUT) &&
      noTableOpenOrders.length > 0;

    const showCoursesKpi = posLayoutPrefs.enableCourses || heldTablesCount > 0;
    const kpiItems = [
      { label: 'Libres', value: freeTablesCount, tone: colors.inkSecondary },
      { label: 'Ocupadas', value: occupiedTablesCount, tone: colors.primary },
      { label: 'Listos', value: readyAlerts.length, tone: colors.success },
      ...(showCoursesKpi
        ? [{ label: 'En espera', value: heldTablesCount, tone: colors.warning }]
        : []),
    ];

    const useFloorMap =
      posLayoutPrefs.enableFloorMap &&
      selectedZone !== ZONE_TAKEOUT &&
      catalog.tables.length > 0;

    const topSection = (
      <>
        {/* Compact 1-row KPI Strip + Takeout quick action */}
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
            onPress={() => handleOpenTable(null)}
            style={[styles.takeoutKpiBtn, { backgroundColor: colors.primary }]}>
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.takeoutKpiText} numberOfLines={1}>
              Para llevar
            </Text>
          </Pressable>
        </View>

        {/* Clean Rooms / Zones filter bar */}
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

            {floorRooms.map((rm) => {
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
                Sin mesa / Para llevar ({noTableOpenOrders.length})
              </Text>
            </Pressable>
          </ScrollView>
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
          ? floorRooms.length === 1
            ? floorRooms[0]
            : null
          : (floorRooms.find((r) => r.name === selectedZone) ??
            floorRooms[0] ??
            null);

      return (
        <View style={styles.floorFullWrap}>
          <View style={styles.floorTopPad}>{topSection}</View>
          {selectedRoom ? (
            <View style={styles.floorCanvasFlex}>
              <FloorMapView
                key={selectedRoom.id}
                tables={catalog.tables.filter((t) => t.roomId === selectedRoom.id)}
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
                showChairs={posLayoutPrefs.showFloorChairs}
                statusByTableId={statusMap}
                showZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
                onPressTable={(tableId) => handleOpenTable(tableId)}
              />
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.stackedRoomsContainer}>
              {floorRooms.map((rm) => {
                const roomTables = catalog.tables.filter((t) => t.roomId === rm.id);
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
                      showChairs={posLayoutPrefs.showFloorChairs}
                      statusByTableId={statusMap}
                      showZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
                      onPressTable={(tableId) => handleOpenTable(tableId)}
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
                {noTableOpenOrders.length} pedido(s) sin mesa / para llevar · Toca para
                ver
              </Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    return (
      <ScrollView contentContainerStyle={styles.mapContainer}>
        {topSection}

        {/* Classic Card Grid */}
        {filteredTableModels.length > 0 ? (
          <View style={styles.tableGrid}>
            {filteredTableModels.map((model) => {
              const { table, openOrder, roundCount, sinceIso } = model;
              const badge = getTableBadgeInfo(model, colors);
              const isOccupied = Boolean(openOrder);
              const hasReady = (model.summary?.readyCount ?? 0) > 0;
              const isRound = table.shape === 'ROUND';
              const accentColor = table.color ?? colors.primary;
              const elapsed = sinceIso ? formatElapsedMinutes(sinceIso, nowMs) : null;

              return (
                <Pressable
                  key={table.id}
                  onPress={() => handleOpenTable(table.id)}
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
                  <Text style={[styles.tableMeta, { color: colors.inkMuted }]}>
                    {table.zone} · {table.capacity} pers.
                  </Text>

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

        {/* Open Takeout / No-table Orders */}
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
                    onPress={() => handleOpenExistingOrder(ord.id)}
                    style={[
                      styles.takeoutCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor:
                          readyCount > 0 ? colors.success : colors.border,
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
        ) : null}
      </ScrollView>
    );
  };

  const renderMenuPane = () => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filteredProducts = catalog.products.filter((meta) => {
      if (!meta.product.sellStandalone) return false;
      if (normalizedQuery.length > 0) {
        return meta.product.name.toLowerCase().includes(normalizedQuery);
      }
      if (selectedCategoryId !== 'ALL') {
        return meta.product.categoryId === selectedCategoryId;
      }
      return true;
    });

    const cols = isWide
      ? posLayoutPrefs.tabletColumns
      : posLayoutPrefs.mobileColumns;

    return (
      <View style={styles.menuPane}>
        <View
          style={[
            styles.menuControls,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Search size={15} color={colors.inkMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar platillo o bebida..."
              placeholderTextColor={colors.inkMuted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <X size={15} color={colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catScroll}>
            <Pressable
              onPress={() => setSelectedCategoryId('ALL')}
              style={[
                styles.catPill,
                {
                  borderColor:
                    selectedCategoryId === 'ALL'
                      ? colors.primary
                      : colors.borderStrong,
                  backgroundColor:
                    selectedCategoryId === 'ALL'
                      ? colors.primary
                      : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.catPillText,
                  { color: selectedCategoryId === 'ALL' ? '#FFFFFF' : colors.ink },
                ]}>
                Todo
              </Text>
            </Pressable>
            {catalog.categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
                  style={[
                    styles.catPill,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primary
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.catPillText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={styles.productGrid}>
          {filteredProducts.map((meta) => {
            const defaultVar =
              catalog.variants.find(
                (v) => v.productId === meta.product.id && v.isDefault
              ) ?? catalog.variants.find((v) => v.productId === meta.product.id);
            const resolved = defaultVar
              ? resolveVariantConfig(
                  defaultVar,
                  catalog.overrides,
                  catalog.storeId,
                  activeDiningOptionId
                )
              : null;

            const activeChannelMarkupBps =
              catalog.diningOptions.find((d) => d.id === activeDiningOptionId)
                ?.priceMarkupBps ?? 0;
            return (
              <View
                key={meta.product.id}
                style={{ width: `${Math.floor(96 / cols)}%` }}>
                <ProductTile
                  meta={meta}
                  priceCents={
                    defaultVar?.pricingType === 'VARIABLE'
                      ? (resolved?.priceCents ?? 0)
                      : applyChannelPriceMarkupCents(
                          resolved?.priceCents ?? 0,
                          activeChannelMarkupBps
                        )
                  }
                  isVariablePrice={defaultVar?.pricingType === 'VARIABLE'}
                  isAvailable={resolved?.isAvailable ?? true}
                  showImage={showProductImages}
                  showPrice={posLayoutPrefs.showPriceOnGrid}
                  viewMode="GRID"
                  tileStyle={posLayoutPrefs.tileStyle}
                  tileRadius={posLayoutPrefs.tileRadius}
                  tileBorderWidth={posLayoutPrefs.tileBorderWidth}
                  onPress={() => handleProductPress(meta.product.id)}
                  onLongPress={() => handleProductLongPress(meta.product.id)}
                />
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  const renderComandaPanel = () => {
    const allItems = activeOrder?.items ?? [];
    const topLevelItems = allItems.filter((i) => i.parentItemId === null);
    const draftItems = topLevelItems.filter((i) => i.prepStatus === 'DRAFT');
    const sentItems = topLevelItems.filter((i) => i.prepStatus !== 'DRAFT');
    const heldCourses = getHeldCoursesSummary(allItems);
    const readyItems = allItems.filter(
      (i) => i.parentItemId === null && i.prepStatus === 'READY'
    );

    const batchesById = new Map(
      (activeOrder?.batches ?? []).map((b) => [b.id, b])
    );
    const sentByBatch = new Map<number, OrderItemDraft[]>();
    for (const item of sentItems) {
      const batchNum = item.kitchenBatchId
        ? (batchesById.get(item.kitchenBatchId)?.batchNumber ?? 1)
        : 1;
      const list = sentByBatch.get(batchNum) ?? [];
      list.push(item);
      sentByBatch.set(batchNum, list);
    }
    const roundNumbersDesc = [...sentByBatch.keys()].sort((a, b) => b - a);
    const nextRoundNumber = (activeOrder?.batches.length ?? 0) + 1;

    return (
      <View
        style={[
          styles.comandaPane,
          { backgroundColor: colors.surface, borderLeftColor: colors.border },
        ]}>
        <ScrollView contentContainerStyle={styles.comandaScroll}>
          {/* 1. Ready items to deliver */}
          {readyItems.length > 0 && activeOrder ? (
            <View
              style={[
                styles.readySection,
                {
                  backgroundColor: colors.successSoft,
                  borderColor: colors.successBorder,
                },
              ]}>
              <View style={styles.readyHeaderRow}>
                <View style={styles.readyHeaderLeft}>
                  <Bell size={16} color={colors.success} />
                  <Text style={[styles.readySectionTitle, { color: colors.success }]}>
                    Listos para entregar ({readyItems.length})
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    void markOrderItemsServed(activeOrder.id);
                    setToast('Platillos listos marcados como servidos');
                  }}
                  style={[styles.serveAllBtn, { backgroundColor: colors.success }]}>
                  <Check size={13} color="#FFFFFF" />
                  <Text style={styles.serveAllText}>Entregar todo</Text>
                </Pressable>
              </View>

              {readyItems.map((item) => (
                <View
                  key={item.id}
                  style={[
                    styles.readyItemRow,
                    { borderTopColor: colors.successBorder },
                  ]}>
                  <Text style={[styles.readyItemName, { color: colors.ink }]}>
                    {item.quantity}× {item.productNameSnapshot} ({getSeatLabel(item.seatNumber)})
                  </Text>
                  <Pressable
                    onPress={() => {
                      void markItemServed(activeOrder.id, item.id);
                      setToast(`${item.productNameSnapshot} servido`);
                    }}
                    style={[
                      styles.serveOneBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.success,
                      },
                    ]}>
                    <Text style={[styles.serveOneText, { color: colors.success }]}>
                      Servir
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {/* 2. Fire held courses */}
          {heldCourses.length > 0 && activeOrder ? (
            <View
              style={[
                styles.heldSection,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}>
              <Text style={[styles.heldTitle, { color: colors.warning }]}>
                Tiempos en espera
              </Text>
              <View style={styles.heldButtonsRow}>
                {heldCourses.map((group) => (
                  <Pressable
                    key={group.courseNumber}
                    onPress={() => void handleFireCourse(group.courseNumber)}
                    style={[
                      styles.fireCourseBtn,
                      { backgroundColor: colors.primary },
                    ]}>
                    <Flame size={15} color="#FFFFFF" />
                    <Text style={styles.fireCourseText}>
                      Marchar Tiempo {group.courseNumber} ({group.totalQuantity})
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* 3. Draft items for next round */}
          <View style={styles.roundBlock}>
            <View style={styles.roundHeaderRow}>
              <Text style={[styles.roundTitle, { color: colors.ink }]}>
                Nueva ronda (borrador · {draftItems.length})
              </Text>
              {draftItems.length > 0 && posLayoutPrefs.enableCourses ? (
                <Text style={[styles.roundHint, { color: colors.inkMuted }]}>
                  Toca T1/T2/T3 para cambiar tiempo
                </Text>
              ) : null}
            </View>

            {draftItems.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.emptyBoxText, { color: colors.inkMuted }]}>
                  Agrega platillos del menú para armar la Ronda #{nextRoundNumber}.
                </Text>
              </View>
            ) : (
              draftItems.map((item) => {
                const children = allItems.filter(
                  (c) => c.parentItemId === item.id
                );
                const childrenSummary =
                  children.length > 0
                    ? children
                        .map((c) => `${c.quantity}× ${c.productNameSnapshot}`)
                        .join(', ')
                    : null;
                const modSummary =
                  item.modifiers.length > 0
                    ? item.modifiers
                        .map((m) => m.modifierNameSnapshot)
                        .join(' · ')
                    : null;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setEditingItemId(item.id)}
                    style={[
                      styles.itemRow,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View style={styles.itemMain}>
                      <Text style={[styles.itemName, { color: colors.ink }]}>
                        {item.quantity}× {item.productNameSnapshot}
                        {item.variantNameSnapshot
                          ? ` (${item.variantNameSnapshot})`
                          : ''}
                      </Text>
                      {childrenSummary ? (
                        <Text
                          style={[
                            styles.itemSub,
                            { color: colors.inkSecondary },
                          ]}>
                          {childrenSummary}
                        </Text>
                      ) : null}
                      {modSummary ? (
                        <Text
                          style={[
                            styles.itemSub,
                            { color: colors.inkSecondary },
                          ]}>
                          {modSummary}
                        </Text>
                      ) : null}
                      {item.notes ? (
                        <Text style={[styles.itemNote, { color: colors.warning }]}>
                          Nota: {item.notes}
                        </Text>
                      ) : null}

                      <View style={styles.itemBadgesRow}>
                        <View
                          style={[
                            styles.miniPill,
                            { backgroundColor: colors.primarySoft },
                          ]}>
                          <Text
                            style={[styles.miniPillText, { color: colors.primary }]}>
                            {getSeatLabel(item.seatNumber)}
                          </Text>
                        </View>

                        {posLayoutPrefs.enableCourses || item.courseNumber > 1 ? (
                          <Pressable
                            onPress={() => void handleCycleDraftCourse(item)}
                            hitSlop={6}
                            style={[
                              styles.miniPill,
                              {
                                backgroundColor:
                                  item.courseNumber > 1
                                    ? colors.warningSoft
                                    : colors.surfaceMuted,
                                borderColor:
                                  item.courseNumber > 1
                                    ? colors.warningBorder
                                    : colors.borderStrong,
                                borderWidth: 1,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.miniPillText,
                                {
                                  color:
                                    item.courseNumber > 1
                                      ? colors.warning
                                      : colors.ink,
                                },
                              ]}>
                              T{item.courseNumber}
                              {item.courseNumber > 1 ? ' (Espera)' : ''}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>

                    <Text style={[styles.itemPrice, { color: colors.ink }]}>
                      {formatCurrencyCents(item.totalCents)}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>

          {/* 4. Sent rounds history */}
          {roundNumbersDesc.length > 0 ? (
            <View style={styles.roundBlock}>
              <Text style={[styles.roundTitle, { color: colors.ink }]}>
                Rondas enviadas ({roundNumbersDesc.length})
              </Text>
              {roundNumbersDesc.map((roundNum) => {
                const itemsInRound = sentByBatch.get(roundNum) ?? [];
                return (
                  <View
                    key={roundNum}
                    style={[
                      styles.sentRoundCard,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.sentRoundHeader,
                        { color: colors.inkSecondary },
                      ]}>
                      RONDA #{roundNum}
                    </Text>

                    {itemsInRound.map((item) => {
                      const children = allItems.filter(
                        (c) => c.parentItemId === item.id
                      );
                      const statusStyle = getPrepStatusDisplay(
                        item.prepStatus,
                        item.courseNumber,
                        colors
                      );
                      const isVoided = item.prepStatus === 'VOIDED';
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => setEditingItemId(item.id)}
                          style={[
                            styles.sentItemRow,
                            { borderTopColor: colors.border },
                          ]}>
                          <View style={styles.itemMain}>
                            <Text
                              style={[
                                styles.itemName,
                                {
                                  color: isVoided ? colors.danger : colors.ink,
                                },
                                isVoided && styles.strikeText,
                              ]}>
                              {item.quantity}× {item.productNameSnapshot}
                            </Text>
                            {children.length > 0 ? (
                              <Text
                                style={[
                                  styles.itemSub,
                                  { color: colors.inkSecondary },
                                ]}>
                                {children
                                  .map((c) => `${c.quantity}× ${c.productNameSnapshot}`)
                                  .join(', ')}
                              </Text>
                            ) : null}
                            <View style={styles.itemBadgesRow}>
                              <View
                                style={[
                                  styles.miniPill,
                                  { backgroundColor: colors.surfaceMuted },
                                ]}>
                                <Text
                                  style={[
                                    styles.miniPillText,
                                    { color: colors.inkSecondary },
                                  ]}>
                                  {getSeatLabel(item.seatNumber)}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.miniPill,
                                  { backgroundColor: statusStyle.bg },
                                ]}>
                                <Text
                                  style={[
                                    styles.miniPillText,
                                    { color: statusStyle.fg },
                                  ]}>
                                  {statusStyle.label}
                                </Text>
                              </View>
                            </View>
                          </View>
                          <Text
                            style={[
                              styles.itemPrice,
                              {
                                color: isVoided ? colors.inkMuted : colors.ink,
                              },
                              isVoided && styles.strikeText,
                            ]}>
                            {formatCurrencyCents(item.totalCents)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom Comanda Footer */}
        <View
          style={[
            styles.comandaFooter,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}>
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: colors.inkSecondary }]}>
              Total de la cuenta
            </Text>
            <Text style={[styles.totalValue, { color: colors.ink }]}>
              {formatCurrencyCents(activeOrder?.totalCents ?? 0)}
            </Text>
          </View>

          <View style={styles.footerActions}>
            <Pressable
              disabled={!activeOrder || draftItems.length === 0}
              onPress={() => void handleSendRound()}
              style={[
                styles.sendRoundBtn,
                {
                  backgroundColor:
                    activeOrder && draftItems.length > 0
                      ? colors.primary
                      : colors.surfaceMuted,
                },
              ]}>
              <Send
                size={16}
                color={
                  activeOrder && draftItems.length > 0
                    ? '#FFFFFF'
                    : colors.inkMuted
                }
              />
              <Text
                style={[
                  styles.sendRoundBtnText,
                  {
                    color:
                      activeOrder && draftItems.length > 0
                        ? '#FFFFFF'
                        : colors.inkMuted,
                  },
                ]}>
                Enviar Ronda #{nextRoundNumber} ({draftItems.length})
              </Text>
            </Pressable>

            <Pressable
              disabled={!activeOrder || activeOrder.totalCents <= 0}
              onPress={() => {
                if (activeOrder) setCheckoutOrder(activeOrder);
              }}
              style={[
                styles.chargeBtn,
                {
                  backgroundColor:
                    activeOrder && activeOrder.totalCents > 0
                      ? colors.success
                      : colors.surfaceMuted,
                },
              ]}>
              <Text
                style={[
                  styles.chargeBtnText,
                  {
                    color:
                      activeOrder && activeOrder.totalCents > 0
                        ? '#FFFFFF'
                        : colors.inkMuted,
                  },
                ]}>
                Cobrar
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  const renderComandaView = () => {
    const activeRootItems = (activeOrder?.items ?? []).filter(
      (i) => i.parentItemId === null && i.prepStatus !== 'VOIDED'
    );
    const topLevelItemsCount = activeRootItems.length;
    const highestUsedSeat = activeRootItems.reduce(
      (max, item) => (item.seatNumber > max ? item.seatNumber : max),
      0
    );
    const maxSeatShown = Math.max(
      1,
      visibleSeatCount,
      activeSeatNumber,
      highestUsedSeat
    );
    const canRemoveSeat = maxSeatShown > Math.max(1, highestUsedSeat);
    const showPacingBar =
      posLayoutPrefs.enableSeatSelection || posLayoutPrefs.enableCourses;

    return (
      <View style={styles.flex1}>
        {/* Sub-header */}
        <View
          style={[
            styles.comandaSubBar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <Pressable
            onPress={() => setView('MAP')}
            style={[
              styles.subBackBtn,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <ArrowLeft size={15} color={colors.ink} />
            <Text style={[styles.subBackText, { color: colors.ink }]}>Mapa</Text>
          </Pressable>

          <Text
            style={[styles.comandaTitle, { color: colors.ink }]}
            numberOfLines={1}>
            {comandaTitle}
          </Text>

          <View style={styles.subActionsRow}>
            {activeOrder ? (
              <>
                {!isPhone ? (
                  <Pressable
                    onPress={() => setMoveTableOpen(true)}
                    style={[
                      styles.subIconBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <ArrowRightLeft size={15} color={colors.primary} />
                    <Text style={[styles.subIconText, { color: colors.ink }]}>
                      Mesa / Unir
                    </Text>
                  </Pressable>
                ) : null}

                <Menu
                  visible={comandaMenuOpen}
                  onDismiss={() => setComandaMenuOpen(false)}
                  anchor={
                    <Pressable
                      onPress={() => setComandaMenuOpen(true)}
                      style={[
                        styles.subIconBtn,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.borderStrong,
                        },
                      ]}
                      hitSlop={6}>
                      <MoreVertical size={16} color={colors.ink} />
                    </Pressable>
                  }>
                  <Menu.Item
                    onPress={() => {
                      setComandaMenuOpen(false);
                      setMoveTableOpen(true);
                    }}
                    title="Mover o unir mesa"
                  />
                  <Menu.Item
                    onPress={() => {
                      setComandaMenuOpen(false);
                      setOpenOrdersModalOpen(true);
                    }}
                    title="Unir / ver tickets abiertos"
                  />
                  <Menu.Item
                    onPress={() => {
                      setComandaMenuOpen(false);
                      void requestDirectPrint({
                        order: activeOrder,
                        kind: 'PREBILL',
                        payment: null,
                      });
                    }}
                    title="Imprimir pre-cuenta"
                  />
                  <Menu.Item
                    leadingIcon={({ color }) =>
                      isDark ? (
                        <Sun size={17} color={color} />
                      ) : (
                        <Moon size={17} color={color} />
                      )
                    }
                    onPress={() => {
                      setComandaMenuOpen(false);
                      setColorSchemeMode(isDark ? 'LIGHT' : 'DARK');
                    }}
                    title={isDark ? 'Tema claro' : 'Tema oscuro'}
                  />
                  <Divider />
                  <Menu.Item
                    titleStyle={{ color: colors.danger }}
                    onPress={() => {
                      setComandaMenuOpen(false);
                      setConfirmCancelOrderOpen(true);
                    }}
                    title="Eliminar / cancelar cuenta"
                  />
                </Menu>
              </>
            ) : null}
          </View>
        </View>

        {/* Seat & Optional Course Pacing Bar */}
        {showPacingBar ? (
          <View
            style={[
              styles.pacingBar,
              {
                backgroundColor: colors.surfaceSubtle,
                borderBottomColor: colors.border,
              },
            ]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pacingScroll}>
              {posLayoutPrefs.enableSeatSelection ? (
                <View style={styles.pacingGroup}>
                  <Users size={14} color={colors.primary} />
                  {Array.from({ length: maxSeatShown }, (_, idx) => idx + 1).map(
                    (seat) => {
                      const active = activeSeatNumber === seat;
                      return (
                        <Pressable
                          key={seat}
                          onPress={() => setActiveSeatNumber(seat)}
                          style={[
                            styles.pacingPill,
                            {
                              borderColor: active
                                ? colors.primary
                                : colors.borderStrong,
                              backgroundColor: active
                                ? colors.primary
                                : colors.surface,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.pacingPillText,
                              { color: active ? '#FFFFFF' : colors.ink },
                            ]}>
                            {getSeatLabel(seat)}
                          </Text>
                        </Pressable>
                      );
                    }
                  )}
                  <Pressable
                    onPress={() => setActiveSeatNumber(0)}
                    style={[
                      styles.pacingPill,
                      {
                        borderColor:
                          activeSeatNumber === 0
                            ? colors.primary
                            : colors.borderStrong,
                        backgroundColor:
                          activeSeatNumber === 0 ? colors.primary : colors.surface,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.pacingPillText,
                        { color: activeSeatNumber === 0 ? '#FFFFFF' : colors.ink },
                      ]}>
                      Centro
                    </Text>
                  </Pressable>
                  {canRemoveSeat ? (
                    <Pressable
                      onPress={() => {
                        const next = maxSeatShown - 1;
                        setVisibleSeatCount(next);
                        if (activeSeatNumber > next) {
                          setActiveSeatNumber(next);
                        }
                      }}
                      style={[
                        styles.seatStepBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}
                      hitSlop={4}>
                      <Minus size={12} color={colors.inkSecondary} />
                    </Pressable>
                  ) : null}
                  {maxSeatShown < 10 ? (
                    <Pressable
                      onPress={() => {
                        const next = maxSeatShown + 1;
                        setVisibleSeatCount(next);
                        setActiveSeatNumber(next);
                      }}
                      style={[
                        styles.seatStepBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}
                      hitSlop={4}>
                      <Plus size={12} color={colors.inkSecondary} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {posLayoutPrefs.enableSeatSelection && posLayoutPrefs.enableCourses ? (
                <View
                  style={[
                    styles.pacingDivider,
                    { backgroundColor: colors.borderStrong },
                  ]}
                />
              ) : null}

              {posLayoutPrefs.enableCourses ? (
                <View style={styles.pacingGroup}>
                  <Clock size={14} color={colors.warning} />
                  {(
                    [
                      { id: 1, label: 'T1 · Ya' },
                      { id: 2, label: 'T2' },
                      { id: 3, label: 'T3' },
                    ] as const
                  ).map((course) => {
                    const active = activeCourseNumber === course.id;
                    return (
                      <Pressable
                        key={course.id}
                        onPress={() => setActiveCourseNumber(course.id)}
                        style={[
                          styles.pacingPill,
                          {
                            borderColor: active
                              ? course.id > 1
                                ? colors.warning
                                : colors.primary
                              : colors.borderStrong,
                            backgroundColor: active
                              ? course.id > 1
                                ? colors.warning
                                : colors.primary
                              : colors.surface,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.pacingPillText,
                            { color: active ? '#FFFFFF' : colors.ink },
                          ]}>
                          {course.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </ScrollView>
          </View>
        ) : null}

        {/* Mobile pane switcher */}
        {!isWide ? (
          <View
            style={[
              styles.mobileTabBar,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <Pressable
              onPress={() => setMobilePane('MENU')}
              style={[
                styles.mobileTabBtn,
                mobilePane === 'MENU' && { borderBottomColor: colors.primary },
              ]}>
              <Text
                style={[
                  styles.mobileTabText,
                  {
                    color:
                      mobilePane === 'MENU'
                        ? colors.primary
                        : colors.inkSecondary,
                  },
                ]}>
                Menú (+Agregar)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setMobilePane('COMANDA')}
              style={[
                styles.mobileTabBtn,
                mobilePane === 'COMANDA' && {
                  borderBottomColor: colors.primary,
                },
              ]}>
              <Text
                style={[
                  styles.mobileTabText,
                  {
                    color:
                      mobilePane === 'COMANDA'
                        ? colors.primary
                        : colors.inkSecondary,
                  },
                ]}>
                Comanda ({topLevelItemsCount})
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Split or Single Pane Body */}
        <View style={[styles.flex1, isWide && styles.splitRow]}>
          {isWide ? (
            <>
              {renderMenuPane()}
              {renderComandaPanel()}
            </>
          ) : mobilePane === 'MENU' ? (
            renderMenuPane()
          ) : (
            renderComandaPanel()
          )}
        </View>
      </View>
    );
  };

  const handleWaiterSidebarAction = (action: WaiterSidebarAction) => {
    setSidebarOpen(false);
    switch (action) {
      case 'MAP':
        setView('MAP');
        return;
      case 'SCOPE_MINE':
        setOrderScope('MINE');
        setOpenOrdersModalOpen(true);
        return;
      case 'SCOPE_ALL':
        setOrderScope('ALL');
        setOpenOrdersModalOpen(true);
        return;
      case 'OPEN_TICKETS':
        setOpenOrdersModalOpen(true);
        return;
      case 'PRINT_PREBILL':
        if (activeOrder) {
          void requestDirectPrint({
            order: activeOrder,
            kind: 'PREBILL',
            payment: null,
          });
        }
        return;
      case 'RECEIPTS_REFUND':
        if (
          pinSecurity.pinLockEnabled &&
          (!activeStaff || !canRolePerformAction(activeStaff.role, 'ISSUE_REFUND'))
        ) {
          setPinPrompt({
            title: 'Recibos y reembolsos',
            subtitle:
              'Ingresa PIN de Dueño o Gerente para revisar recibos o reembolsar.',
            requiredAction: 'ISSUE_REFUND',
            onAuthorized: () => {
              router.push('/receipts' as Href);
            },
          });
          return;
        }
        router.push('/receipts' as Href);
        return;
      case 'TOGGLE_FLOOR_MAP':
        updatePosLayoutPrefs({
          enableFloorMap: !posLayoutPrefs.enableFloorMap,
        });
        return;
      case 'TOGGLE_THEME':
        setColorSchemeMode(isDark ? 'LIGHT' : 'DARK');
        return;
      case 'LAN_STATUS':
        setLanSheetOpen(true);
        return;
      case 'LAN_CONFIG':
        if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
          setPinPrompt({
            title: 'Dispositivos y red local',
            subtitle:
              'Ingresa PIN de Dueño o Gerente para configurar la conexión LAN.',
            requiredAction: 'OPEN_MODE_ADMIN',
            onAuthorized: () => {
              router.push('/admin?tab=LAN' as Href);
            },
          });
          return;
        }
        router.push('/admin?tab=LAN' as Href);
        return;
      case 'SWITCH_STATION':
        if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
          setPinPrompt({
            title: 'Cambiar estación',
            subtitle:
              'Ingresa PIN de Dueño o Gerente para cambiar el modo del dispositivo.',
            requiredAction: 'SWITCH_DEVICE_MODE',
            onAuthorized: () => {
              setLockedDeviceMode(null);
              router.replace('/');
            },
          });
          return;
        }
        setLockedDeviceMode(null);
        router.replace('/');
        return;
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <View style={styles.topLeft}>
          <Pressable
            onPress={() => setSidebarOpen(true)}
            style={styles.topActionBtn}
            hitSlop={8}>
            <MenuIcon size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.topTitleWrap}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {isPhone ? 'Mesero' : 'Modo Mesero'}
            </Text>
            <Text style={styles.topSubtitle} numberOfLines={1}>
              {activeStaff ? `${activeStaff.name} · ` : ''}
              {storeProfile.storeName}
            </Text>
          </View>
        </View>

        <View style={styles.topRight}>
          {!isPhone ? (
            <>
              <Pressable
                onPress={() => setView('MAP')}
                style={[
                  styles.topActionBtn,
                  view === 'MAP' && styles.topActionActive,
                ]}>
                <Utensils size={15} color="#FFFFFF" />
                <Text style={styles.topActionText}>Mesas</Text>
              </Pressable>

              {hasActiveSelection || activeOrder ? (
                <Pressable
                  onPress={() => setView('COMANDA')}
                  style={[
                    styles.topActionBtn,
                    view === 'COMANDA' && styles.topActionActive,
                  ]}>
                  <ReceiptText size={15} color="#FFFFFF" />
                  <Text style={styles.topActionText}>Comanda</Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setOpenOrdersModalOpen(true)}
                style={styles.topActionBtn}>
                <ReceiptText size={15} color="#FFFFFF" />
                <Text style={styles.topActionText}>
                  Tickets ({openOrders.length})
                </Text>
              </Pressable>
            </>
          ) : null}

          {readyAlerts.length > 0 ? (
            <View style={[styles.topAlertBadge, { backgroundColor: colors.success }]}>
              <Bell size={13} color="#FFFFFF" />
              <Text style={styles.topAlertText}>{totalReadyItemsCount}</Text>
            </View>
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
            visible={waiterMenuOpen}
            onDismiss={() => setWaiterMenuOpen(false)}
            anchor={
              <Pressable
                onPress={() => setWaiterMenuOpen(true)}
                style={styles.topIconBtn}
                hitSlop={8}>
                <MoreVertical size={18} color="#FFFFFF" />
              </Pressable>
            }>
            {view === 'COMANDA' ? (
              <Menu.Item
                onPress={() => {
                  setWaiterMenuOpen(false);
                  setView('MAP');
                }}
                title="Ver mapa de mesas"
              />
            ) : hasActiveSelection || activeOrder ? (
              <Menu.Item
                onPress={() => {
                  setWaiterMenuOpen(false);
                  setView('COMANDA');
                }}
                title="Volver a comanda activa"
              />
            ) : null}
            <Menu.Item
              onPress={() => {
                setWaiterMenuOpen(false);
                setOpenOrdersModalOpen(true);
              }}
              title={`Unir / ver tickets (${openOrders.length})`}
            />
            {catalog.tables.length > 0 ? (
              <Menu.Item
                leadingIcon={({ color }) =>
                  posLayoutPrefs.enableFloorMap ? (
                    <LayoutGrid size={17} color={color} />
                  ) : (
                    <MapIcon size={17} color={color} />
                  )
                }
                onPress={() => {
                  setWaiterMenuOpen(false);
                  updatePosLayoutPrefs({
                    enableFloorMap: !posLayoutPrefs.enableFloorMap,
                  });
                }}
                title={
                  posLayoutPrefs.enableFloorMap
                    ? 'Ver en tarjetas'
                    : 'Ver en croquis'
                }
              />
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
                setWaiterMenuOpen(false);
                setColorSchemeMode(isDark ? 'LIGHT' : 'DARK');
              }}
              title={isDark ? 'Tema claro' : 'Tema oscuro'}
            />
            <Menu.Item
              leadingIcon={({ color }) => <Wifi size={17} color={color} />}
              onPress={() => {
                setWaiterMenuOpen(false);
                if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
                  setPinPrompt({
                    title: 'Dispositivos y red local',
                    subtitle:
                      'Ingresa PIN de Dueño o Gerente para configurar la conexión LAN.',
                    requiredAction: 'OPEN_MODE_ADMIN',
                    onAuthorized: () => {
                      router.push('/admin?tab=LAN' as Href);
                    },
                  });
                  return;
                }
                router.push('/admin?tab=LAN' as Href);
              }}
              title="Dispositivos y red local"
            />
            <Divider />
            <Menu.Item
              onPress={() => {
                setWaiterMenuOpen(false);
                if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
                  setPinPrompt({
                    title: 'Cambiar estación',
                    subtitle:
                      'Ingresa PIN de Dueño o Gerente para cambiar la estación de este dispositivo.',
                    requiredAction: 'SWITCH_DEVICE_MODE',
                    onAuthorized: () => {
                      setLockedDeviceMode(null);
                      router.replace('/');
                    },
                  });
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

      {renderReadyAlertsBanner()}

      {view === 'MAP' ? renderMapView() : renderComandaView()}

      {toast ? (
        <View style={[styles.toastBox, { backgroundColor: colors.ink }]}>
          <CheckCircle2 size={15} color={colors.canvas} />
          <Text style={[styles.toastText, { color: colors.canvas }]}>{toast}</Text>
        </View>
      ) : null}

      <SingleItemModal
        visible={Boolean(singleModalProductId)}
        productId={singleModalProductId}
        diningOptionId={activeDiningOptionId}
        catalog={catalog}
        modifierControlStyle={posLayoutPrefs.modifierStyle}
        enableSeatSelection={posLayoutPrefs.enableSeatSelection}
        defaultSeatNumber={activeSeatNumber}
        onChangeActiveSeat={setActiveSeatNumber}
        onClose={() => setSingleModalProductId(null)}
        onConfirm={async (params) => {
          await addSingleItem(params);
          playPosSound('TAP', posLayoutPrefs.enableSounds);
          setToast(
            `Agregado (${getSeatLabel(params.seatNumber ?? activeSeatNumber)} · ${getCourseLabel(activeCourseNumber)})`
          );
        }}
      />

      <ComboBuilderModal
        visible={Boolean(comboModalProductId)}
        comboProductId={comboModalProductId}
        diningOptionId={activeDiningOptionId}
        catalog={catalog}
        modifierControlStyle={posLayoutPrefs.modifierStyle}
        enableSeatSelection={posLayoutPrefs.enableSeatSelection}
        defaultSeatNumber={activeSeatNumber}
        onChangeActiveSeat={setActiveSeatNumber}
        onClose={() => setComboModalProductId(null)}
        onConfirm={async (params) => {
          await addComboItem(params);
          playPosSound('TAP', posLayoutPrefs.enableSounds);
          setToast(
            `Combo agregado (${getSeatLabel(params.seatNumber ?? activeSeatNumber)} · ${getCourseLabel(activeCourseNumber)})`
          );
        }}
      />

      <EditOrderItemModal
        visible={Boolean(editingItem)}
        item={editingItem}
        childrenItems={editingItemChildren}
        enableCourses={posLayoutPrefs.enableCourses}
        onClose={() => setEditingItemId(null)}
        onSave={async (patch) => {
          if (!activeOrder || !editingItem) return;
          await updateOrderItem(activeOrder.id, editingItem.id, patch);
          setToast('Platillo actualizado');
        }}
        onRemoveDraft={async () => {
          if (!editingItem) return;
          await removeDraftItem(editingItem.id);
          setToast('Platillo quitado de la ronda');
        }}
        onVoidSent={async (reason) => {
          if (!activeOrder || !editingItem) return;
          if (
            pinSecurity.pinLockEnabled &&
            pinSecurity.requirePinForVoidAndRefund &&
            (!activeStaff || !canRolePerformAction(activeStaff.role, 'VOID_SENT_ITEM'))
          ) {
            const targetOrderId = activeOrder.id;
            const targetItemId = editingItem.id;
            setPinPrompt({
              title: 'Autorizar anulación en cocina',
              subtitle:
                'Se requiere PIN de Dueño o Gerente para anular un platillo ya enviado.',
              requiredAction: 'VOID_SENT_ITEM',
              onAuthorized: async () => {
                await voidSentItem(targetOrderId, targetItemId, reason);
                setToast('Platillo anulado y notificado a cocina');
              },
            });
            return;
          }
          await voidSentItem(activeOrder.id, editingItem.id, reason);
          setToast('Platillo anulado y notificado a cocina');
        }}
      />

      <MoveTableModal
        visible={moveTableOpen}
        order={activeOrder}
        tables={catalog.tables}
        openOrders={openOrders}
        onClose={() => setMoveTableOpen(false)}
        onMove={async (targetTableId) => {
          if (!activeOrder) return;
          await moveOrderToTable(activeOrder.id, targetTableId);
          setToast('Cuenta cambiada de mesa');
        }}
        onMergeIntoOccupied={async (targetOrderId) => {
          if (!activeOrder) return;
          const label = await mergeOpenOrders([targetOrderId, activeOrder.id]);
          setToast(`Cuentas unidas en ${label}`);
        }}
        onSwapWithOccupied={async (targetOrderId) => {
          if (!activeOrder) return;
          await swapOrderTables(activeOrder.id, targetOrderId);
          setToast('Mesas intercambiadas');
        }}
      />

      <OpenOrdersModal
        visible={openOrdersModalOpen}
        orders={scopedOrdersForModal}
        tables={catalog.tables}
        activeOrderId={activeOrderId}
        showTableZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
        onClose={() => setOpenOrdersModalOpen(false)}
        onSelectOrder={(orderId) => handleOpenExistingOrder(orderId)}
        onSelectTable={(tableId) => handleOpenTable(tableId)}
        onMarkServed={async (orderId) => {
          await markOrderItemsServed(orderId);
          setToast('Pedido marcado como entregado');
        }}
        onMergeOrders={async (orderIds) => {
          const targetLabel = await mergeOpenOrders(orderIds);
          setToast(`Cuentas unidas en ${targetLabel}`);
        }}
        onCancelOrders={requestCancelOrders}
        onNewOrder={() => handleOpenTable(null)}
      />

      <WaiterSidebar
        visible={sidebarOpen}
        organizationName={storeProfile.organizationName}
        storeName={storeProfile.storeName}
        logoUrl={storeProfile.logoUrl}
        waiterName={activeStaff?.name ?? lanConfig.deviceName}
        waiterRoleLabel={
          activeStaff ? ROLE_LABELS_ES[activeStaff.role] : 'Mesero'
        }
        orderScope={orderScope}
        myOrdersCount={myOpenOrders.length}
        allOrdersCount={openOrders.length}
        hasActiveOrder={Boolean(activeOrder)}
        hasTables={catalog.tables.length > 0}
        enableFloorMap={posLayoutPrefs.enableFloorMap}
        isDark={isDark}
        lanConnectionState={lanConnectionState}
        lanPendingCount={lanPendingCount}
        deviceCode={lanConfig.deviceCode}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setSidebarOpen(false)}
        onAction={handleWaiterSidebarAction}
        onSyncNow={() => {
          void triggerManualSync().then(() =>
            setToast('Sincronización actualizada')
          );
        }}
      />

      <LanQuickStatusSheet
        visible={lanSheetOpen}
        onClose={() => setLanSheetOpen(false)}
        onOpenFullLanConfig={() => handleWaiterSidebarAction('LAN_CONFIG')}
      />

      <Portal>
        <Dialog
          visible={confirmCancelOrderOpen && Boolean(activeOrder)}
          onDismiss={() => setConfirmCancelOrderOpen(false)}
          style={{ backgroundColor: colors.surface }}>
          <Dialog.Title style={{ color: colors.ink }}>¿Eliminar cuenta abierta?</Dialog.Title>
          <Dialog.Content>
            <Text style={{ color: colors.inkSecondary, fontSize: 14, lineHeight: 20 }}>
              {activeOrder
                ? `Se cancelará ${comandaTitle} y se liberará la mesa si tiene una asignada.`
                : ''}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmCancelOrderOpen(false)}>Volver</Button>
            <Button
              mode="contained"
              buttonColor={colors.danger}
              onPress={() => {
                const targetId = activeOrder?.id;
                setConfirmCancelOrderOpen(false);
                if (targetId) {
                  void requestCancelOrders([targetId]);
                }
              }}>
              Sí, eliminar
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <CheckoutModal
        visible={Boolean(checkoutOrder)}
        order={checkoutOrder}
        paymentMethods={catalog.paymentMethods}
        enableSounds={posLayoutPrefs.enableSounds}
        enableCardTips={posLayoutPrefs.enableCardTips}
        onClose={() => {
          const closedPaid =
            checkoutOrder &&
            !orders.some(
              (o) => o.id === checkoutOrder.id && o.status === 'OPEN'
            );
          setCheckoutOrder(null);
          if (closedPaid) {
            setHasActiveSelection(false);
            setView('MAP');
          }
        }}
        onOpenTicketPreview={(paidOrder, paymentInfo) => {
          setCheckoutOrder(null);
          if (hasLanPrinter && paidOrder.status === 'PAID') {
            setHasActiveSelection(false);
            setView('MAP');
          }
          void requestDirectPrint({
            order: paidOrder,
            kind: 'RECEIPT',
            payment: paymentInfo,
          });
        }}
        onPay={payOrder}
      />

      <ThermalTicketModal
        key={
          thermalPreview
            ? `${thermalPreview.order.id}-${thermalPreview.kind}`
            : 'closed'
        }
        visible={Boolean(thermalPreview)}
        order={thermalPreview?.order ?? null}
        store={storeProfile}
        diningOptionName={
          thermalPreview?.order
            ? (catalog.diningOptions.find(
                (d) => d.id === thermalPreview.order.diningOptionId
              )?.name ?? 'En sitio')
            : undefined
        }
        payment={thermalPreview?.payment ?? null}
        initialKind={thermalPreview?.kind ?? 'PREBILL'}
        defaultPaperWidth={posLayoutPrefs.thermalPaperWidth}
        onChangePaperWidth={(w) =>
          updatePosLayoutPrefs({ thermalPaperWidth: w })
        }
        onClose={() => {
          const closedAfterReceipt = thermalPreview?.kind === 'RECEIPT';
          setThermalPreview(null);
          if (closedAfterReceipt) {
            setHasActiveSelection(false);
            setView('MAP');
          }
        }}
      />

      {reprintDialog}

      <PinPadModal
        visible={Boolean(pinPrompt)}
        title={pinPrompt?.title ?? 'Autorización'}
        subtitle={pinPrompt?.subtitle}
        requiredAction={pinPrompt?.requiredAction}
        staffMembers={staffMembers}
        onClose={() => setPinPrompt(null)}
        onAuthorized={() => {
          const action = pinPrompt?.onAuthorized;
          setPinPrompt(null);
          if (action) {
            void action();
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex1: {
    flex: 1,
  },
  splitRow: {
    flexDirection: 'row',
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
    paddingVertical: 10,
    gap: 8,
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
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  topSubtitle: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 11,
    fontWeight: '500',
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
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  topActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  topActionActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  topActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topAlertBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
  },
  topAlertText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  lanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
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
  alertsBanner: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  alertsScroll: {
    paddingHorizontal: 14,
    gap: 8,
  },
  alertChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  alertChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  alertActionBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  alertActionText: {
    fontSize: 12,
    fontWeight: '800',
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
  zoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  zoneScroll: {
    gap: 8,
    paddingRight: 10,
  },
  zonePill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  zonePillText: {
    fontSize: 13,
    fontWeight: '700',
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
  comandaSubBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  subBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  subBackText: {
    fontSize: 13,
    fontWeight: '700',
  },
  comandaTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
  },
  subActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  subIconText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pacingBar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  pacingScroll: {
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 10,
  },
  pacingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pacingPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  pacingPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  seatStepBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pacingDivider: {
    width: 1,
    height: 22,
  },
  mobileTabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  mobileTabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  mobileTabText: {
    fontSize: 14,
    fontWeight: '800',
  },
  menuPane: {
    flex: 1.25,
  },
  menuControls: {
    padding: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    padding: 0,
  },
  catScroll: {
    gap: 7,
  },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  productGrid: {
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  comandaPane: {
    flex: 1,
    borderLeftWidth: 1,
  },
  comandaScroll: {
    padding: 12,
    gap: 14,
  },
  readySection: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  readyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  readyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  readySectionTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  serveAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  serveAllText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  readyItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 7,
    borderTopWidth: 1,
    gap: 8,
  },
  readyItemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  serveOneBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  serveOneText: {
    fontSize: 12,
    fontWeight: '800',
  },
  heldSection: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  heldTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  heldButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fireCourseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
  },
  fireCourseText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  roundBlock: {
    gap: 8,
  },
  roundHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  roundTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  roundHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  emptyBoxText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  itemMain: {
    flex: 1,
    gap: 3,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  itemNote: {
    fontSize: 12,
    fontWeight: '700',
  },
  itemBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 3,
  },
  miniPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '800',
  },
  sentRoundCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  sentRoundHeader: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sentItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  comandaFooter: {
    padding: 12,
    gap: 10,
    borderTopWidth: 1,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  totalValue: {
    fontSize: 19,
    fontWeight: '900',
  },
  footerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  sendRoundBtn: {
    flex: 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
  },
  sendRoundBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  chargeBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  chargeBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  toastBox: {
    position: 'absolute',
    bottom: 22,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  floorFullWrap: {
    flex: 1,
  },
  floorTopPad: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
  },
  floorCanvasFlex: {
    flex: 1,
  },
  takeoutBottomStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderTopWidth: 1,
  },
  takeoutStripText: {
    fontSize: 12,
    fontWeight: '700',
  },
  zonePillWithDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  zoneReadyDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  stackedRoomsContainer: {
    paddingHorizontal: 0,
    paddingBottom: 16,
    gap: 14,
  },
  stackedRoomBlock: {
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
});
