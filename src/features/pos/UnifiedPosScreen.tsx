import { router, type Href } from 'expo-router';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bike,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Map as MapIcon,
  Menu as MenuIcon,
  MessageSquare,
  Minus,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Sun,
  Ticket,
  Trash2,
  User,
  UserPlus,
  Users,
  Utensils,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Button, Dialog, Divider, Menu, Portal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PersistedOrderRecord } from '@/data/repository';
import { canQuickAddProduct } from '@/domain/combos/builder';
import { deriveOrderKitchenSummary } from '@/domain/kitchen/kds';
import { orderHasSentKitchenItems } from '@/domain/kitchen/orderTableOps';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import {
  applyChannelPriceMarkupCents,
  formatBpsPercent,
} from '@/domain/pricing/channelFees';
import type {
  ThermalTicketKind,
  ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import {
  canRolePerformAction,
  ROLE_LABELS_ES,
  type ProtectedAction,
} from '@/domain/auth/pinAuth';
import {
  getHeldCoursesSummary,
  getReadyOrderAlerts,
} from '@/domain/kitchen/waiterRound';
import type { OrderItemDraft } from '@/domain/types';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { ReadyAlertsBanner } from '@/features/kitchen/ReadyAlertsBanner';
import { ReadyItemsPanel } from '@/features/kitchen/ReadyItemsPanel';
import {
  deriveOrderSemaphoreStage,
  ORDER_SEMAPHORE_META,
  ORDER_SEMAPHORE_STAGES,
} from '@/domain/kitchen/orderSemaphore';
import { CheckoutModal } from '@/features/pos/CheckoutModal';
import { ComboBuilderModal } from '@/features/pos/ComboBuilderModal';
import { CourierShareModal } from '@/features/pos/CourierShareModal';
import { CustomerModal } from '@/features/pos/CustomerModal';
import { DraggableEditableSlot } from '@/features/pos/DraggableEditableSlot';
import { EditOrderItemModal } from '@/features/pos/EditOrderItemModal';
import { MoveTableModal } from '@/features/pos/MoveTableModal';
import { OpenOrdersModal } from '@/features/pos/OpenOrdersModal';
import { PosPageBar } from '@/features/pos/PosPageBar';
import { PosSidebar, type SidebarDestination } from '@/features/pos/PosSidebar';
import { ProductTile } from '@/features/pos/ProductTile';
import {
  SaveTicketModal,
  type SaveTicketModalMode,
} from '@/features/pos/SaveTicketModal';
import { SingleItemModal } from '@/features/pos/SingleItemModal';
import {
  CATEGORY_SLOT_PREFIX,
  SlotPickerModal,
} from '@/features/pos/SlotPickerModal';
import { ThermalTicketModal } from '@/features/pos/ThermalTicketModal';
import { WhatsappImportModal } from '@/features/pos/WhatsappImportModal';
import { LanAlertBanner } from '@/features/sync/LanAlertBanner';
import { LanQuickStatusSheet } from '@/features/sync/LanQuickStatusSheet';
import { useDirectOrderPrint } from '@/features/pos/useDirectOrderPrint';
import { PosQuickTourOverlay } from '@/features/onboarding/PosQuickTourOverlay';
import { TablesMapPane } from '@/features/tables/TablesMapPane';
import {
  usePosStore,
  type KitchenPrintDispatchSummary,
} from '@/store/usePosStore';
import { showAppAlert } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { playPosSound } from '@/utils/posSounds';

const GRID_GAP = 10;
const GRID_PADDING = 12;

export interface UnifiedPosScreenProps {
  stationMode?: 'POS' | 'WAITER';
}

export function UnifiedPosScreen({ stationMode = 'POS' }: UnifiedPosScreenProps) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 860;
  const isPhone = width < 640;
  const theme = useAppTheme();
  const { colors, isDark } = theme;

  const {
    isReady,
    isLoading,
    error,
    catalog,
    orders,
    activeOrderId,
    posViewMode,
    showProductImages,
    storeProfile,
    posLayoutPrefs,
    posPages,
    activePageId,
    floorRooms,
    lastSyncedAt,
    lanConfig,
    lanConnectionState,
    lanPendingCount,
    connectedDevices,
    printers,
    autoPrintKitchenOnSend,
    customers,
    shifts,
    shiftPromptDismissed,
    draftDiningOptionId,
    draftTableId,
    draftCustomerId,
    draftOrderName,
    draftNotes,
    activeSeatNumber,
    activeCourseNumber,
    staffMembers,
    activeStaffId,
    pinSecurity,
    posTourCompleted,
    bootstrap,
    setLockedDeviceMode,
    setColorSchemeMode,
    markPosTourCompleted,
    openShift,
    dismissShiftPrompt,
    updatePosLayoutPrefs,
    setActiveSeatNumber,
    setActiveCourseNumber,
    setPosViewMode,
    setActivePageId,
    addPosPage,
    renamePosPage,
    setPageSlot,
    swapPageSlots,
    deletePosPage,
    triggerManualSync,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    assignCustomerToActiveOrder,
    saveOpenTicketAndSend,
    startNewOrder,
    selectOpenOrder,
    setOrderDiningOption,
    selectTable,
    openWaiterTable,
    moveOrderToTable,
    swapOrderTables,
    mergeOpenOrders,
    cancelOpenOrder,
    addSingleItem,
    addComboItem,
    importWhatsappOrder,
    onlineMenuConfig,
    replaceDraftComboItem,
    updateOrderItem,
    removeDraftItem,
    clearDraftItems,
    voidSentItem,
    sendWaiterRoundToKitchen,
    printKitchenOrderNow,
    fireOrderCourse,
    payOrder,
    markItemServed,
    markOrderItemsServed,
    advanceOrderSemaphore,
    setOrderSemaphoreStage,
  } = usePosStore();

  const enableOrderStatusSemaphore = Boolean(
    posLayoutPrefs.enableOrderStatusSemaphore
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [categoryMenuVisible, setCategoryMenuVisible] = useState(false);
  const [diningMenuVisible, setDiningMenuVisible] = useState(false);
  const [ticketMenuVisible, setTicketMenuVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lanSheetOpen, setLanSheetOpen] = useState(false);
  const [moveTableOpen, setMoveTableOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [whatsappImportOpen, setWhatsappImportOpen] = useState(false);
  const [courierShareOrderId, setCourierShareOrderId] = useState<string | null>(null);
  const [saveTicketModalMode, setSaveTicketModalMode] =
    useState<SaveTicketModalMode | null>(null);
  const [shiftOpeningInput, setShiftOpeningInput] = useState('1000.00');

  // On-grid Loyverse page customization state (supports gaps & tap/swap moving)
  const [isEditingLayout, setIsEditingLayout] = useState(false);
  const [movingFromSlot, setMovingFromSlot] = useState<number | null>(null);
  const [draggingSlot, setDraggingSlot] = useState<number | null>(null);
  const [hoverDropSlot, setHoverDropSlot] = useState<number | null>(null);
  const [slotPickerIndex, setSlotPickerIndex] = useState<number | null>(null);
  const [newPageDialogOpen, setNewPageDialogOpen] = useState(false);
  const [newPageNameInput, setNewPageNameInput] = useState('');

  const [singleModalProductId, setSingleModalProductId] = useState<string | null>(null);
  const [comboModalProductId, setComboModalProductId] = useState<string | null>(null);
  const [editingComboParentId, setEditingComboParentId] = useState<string | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<PersistedOrderRecord | null>(null);
  const [thermalPreview, setThermalPreview] = useState<{
    order: PersistedOrderRecord;
    kind: ThermalTicketKind;
    payment: ThermalTicketPaymentInfo | null;
  } | null>(null);
  const [openOrdersOpen, setOpenOrdersOpen] = useState(false);
  const [activeSurface, setActiveSurface] = useState<'ORDER' | 'TABLES'>(
    stationMode === 'WAITER' ? 'TABLES' : 'ORDER'
  );
  const [returnToTablesAfterSave, setReturnToTablesAfterSave] = useState(
    stationMode === 'WAITER'
  );
  const [confirmCancelTicketOpen, setConfirmCancelTicketOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'MENU' | 'TICKET'>('MENU');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [seatBarExpanded, setSeatBarExpanded] = useState(false);
  const [headerTicketMenuVisible, setHeaderTicketMenuVisible] = useState(false);
  const [visibleSeatCount, setVisibleSeatCount] = useState(2);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);
  const { requestDirectPrint, reprintDialog } = useDirectOrderPrint({
    onToast: setSnackMsg,
    onOpenPreview: setThermalPreview,
  });
  const [ticketBadgeScale] = useState(() => new Animated.Value(1));
  const [flyX] = useState(() => new Animated.Value(0));
  const [flyY] = useState(() => new Animated.Value(0));
  const [flyScale] = useState(() => new Animated.Value(1));
  const [flyOpacity] = useState(() => new Animated.Value(0));
  const [flyingChip, setFlyingChip] = useState<{
    label: string;
    color: string;
  } | null>(null);
  const [lastTapPoint, setLastTapPoint] = useState<{ x: number; y: number } | null>(
    null
  );
  const [pinPrompt, setPinPrompt] = useState<{
    title: string;
    subtitle: string;
    requiredAction: ProtectedAction;
    onAuthorized: () => void | Promise<void>;
  } | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!snackMsg) return;
    const timer = setTimeout(() => setSnackMsg(null), 2200);
    return () => clearTimeout(timer);
  }, [snackMsg]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === activeOrderId) ?? null,
    [orders, activeOrderId]
  );

  const activeStaff =
    staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;

  const isWaiterMode =
    stationMode === 'WAITER' || activeStaff?.role === 'WAITER';
  const isStandaloneNoKds =
    (lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE')) ===
    'STANDALONE';
  const hasKitchenPrinter = printers.some((p) => p.isEnabled && p.printsKitchen);
  const canCharge = !isWaiterMode || Boolean(posLayoutPrefs.allowWaiterCheckout);
  const staffSubtitle = activeStaff
    ? `${activeStaff.name} · ${ROLE_LABELS_ES[activeStaff.role]}`
    : isWaiterMode
      ? 'Modo Mesero'
      : null;

  // Only count real saved open tickets (never an unsaved Mostrador draft currently being typed)
  const openOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'OPEN' &&
          (o.batches.length > 0 ||
            o.tableId !== null ||
            (o.items.length > 0 && o.id !== activeOrderId))
      ),
    [orders, activeOrderId]
  );

  const occupiedTablesCount = useMemo(() => {
    const ids = new Set(
      orders
        .filter((o) => o.status === 'OPEN' && o.tableId !== null)
        .map((o) => o.tableId as string)
    );
    return ids.size;
  }, [orders]);

  const paidOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'PAID').length,
    [orders]
  );

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'OPEN') ?? null,
    [shifts]
  );

  const prevReadyCountRef = useRef<number | null>(null);
  const readyAlerts = useMemo(
    () => (catalog ? getReadyOrderAlerts(orders, catalog.tables) : []),
    [catalog, orders]
  );
  const readyAlertsCount = readyAlerts.length;
  const hasReadyTableAlert = useMemo(
    () => readyAlerts.some((a) => Boolean(a.tableId)),
    [readyAlerts]
  );

  useEffect(() => {
    if (!isReady) return;
    if (prevReadyCountRef.current === null) {
      prevReadyCountRef.current = readyAlertsCount;
      return;
    }
    if (readyAlertsCount > prevReadyCountRef.current) {
      playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
    }
    prevReadyCountRef.current = readyAlertsCount;
  }, [isReady, readyAlertsCount, posLayoutPrefs.enableSounds]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.inkSecondary }]}>
          {error ?? (isLoading ? 'Cargando menú y base local...' : 'Iniciando...')}
        </Text>
      </SafeAreaView>
    );
  }

  const activeDiningOptionId =
    activeOrder?.diningOptionId ??
    draftDiningOptionId ??
    catalog.diningOptions.find((d) => d.isActive !== false && d.isDefault)?.id ??
    catalog.diningOptions.find((d) => d.isActive !== false)?.id ??
    catalog.diningOptions[0]?.id ??
    null;
  const activeDiningOption =
    catalog.diningOptions.find((d) => d.id === activeDiningOptionId) ??
    catalog.diningOptions.find((d) => d.isActive !== false) ??
    catalog.diningOptions[0];
  const visibleDiningOptions = catalog.diningOptions.filter(
    (d) => d.isActive !== false
  );
  const activeChannelMarkupBps = activeDiningOption?.priceMarkupBps ?? 0;
  const activeTableId = activeOrder ? activeOrder.tableId : draftTableId;
  const activeTable = activeTableId
    ? catalog.tables.find((t) => t.id === activeTableId) ?? null
    : null;
  const activeCustomerId = activeOrder ? (activeOrder.customerId ?? null) : draftCustomerId;
  const activeCustomer = activeCustomerId
    ? customers.find((c) => c.id === activeCustomerId) ?? null
    : null;
  const activeTicketNotes = activeOrder ? (activeOrder.notes ?? '') : draftNotes;
  const isUnsavedMostradorTicket = !activeOrder || activeOrder.batches.length === 0;
  const hasTables = catalog.tables.length > 0;
  const effectiveSurface: 'ORDER' | 'TABLES' =
    activeSurface === 'TABLES' && hasTables ? 'TABLES' : 'ORDER';
  const heldCourses = activeOrder ? getHeldCoursesSummary(activeOrder.items) : [];
  const activePage = posPages.find((p) => p.id === activePageId) ?? null;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const useBoardSlotsMode =
    posViewMode === 'GRID' &&
    Boolean(activePage) &&
    selectedCategoryId === 'ALL' &&
    normalizedQuery.length === 0;

  const flatProducts = catalog.products.filter((meta) => {
    if (!meta.product.sellStandalone) return false;
    if (normalizedQuery.length > 0) {
      return meta.product.name.toLowerCase().includes(normalizedQuery);
    }
    if (selectedCategoryId !== 'ALL') {
      return meta.product.categoryId === selectedCategoryId;
    }
    if (activePage) {
      const ids = new Set(Object.values(activePage.slots));
      return ids.has(meta.product.id);
    }
    return true;
  });

  const effectiveCols = isPhone
    ? posLayoutPrefs.mobileColumns
    : posLayoutPrefs.tabletColumns;
  const flatGridRows: (typeof flatProducts)[] = [];
  for (let i = 0; i < flatProducts.length; i += effectiveCols) {
    flatGridRows.push(flatProducts.slice(i, i + effectiveCols));
  }

  const activeCategoryLabel =
    selectedCategoryId === 'ALL'
      ? activePage
        ? activePage.name
        : 'Todos los artículos'
      : (catalog.categories.find((c) => c.id === selectedCategoryId)?.name ??
        'Categoría');

  const draftItemsCount = activeOrder
    ? activeOrder.items.filter((i) => i.prepStatus === 'DRAFT' && !i.parentItemId).length
    : 0;

  const activeOrderSummary = activeOrder
    ? deriveOrderKitchenSummary(activeOrder.items)
    : null;

  const rootItems = activeOrder
    ? activeOrder.items.filter((i) => i.parentItemId === null)
    : [];
  const totalCartUnits = rootItems
    .filter((i) => i.prepStatus !== 'VOIDED')
    .reduce((sum, i) => sum + i.quantity, 0);
  const cartQtyByProductId = new Map<string, number>();
  for (const item of rootItems) {
    if (item.prepStatus === 'VOIDED') continue;
    cartQtyByProductId.set(
      item.productId,
      (cartQtyByProductId.get(item.productId) ?? 0) + item.quantity
    );
  }

  const distinctSeatsInTicket = Array.from(
    new Set(rootItems.map((i) => i.seatNumber))
  ).sort((a, b) => {
    if (a === 0) return 1;
    if (b === 0) return -1;
    return a - b;
  });
  const shouldGroupTicketByPlate =
    distinctSeatsInTicket.length > 1 ||
    distinctSeatsInTicket.some((s) => s !== 1) ||
    activeSeatNumber !== 1;
  const activeDistinctSeats = Array.from(
    new Set(
      rootItems
        .filter((i) => i.prepStatus !== 'VOIDED')
        .map((i) => i.seatNumber)
    )
  );
  const highestOccupiedSeat = activeDistinctSeats.reduce(
    (max, s) => (s > max ? s : max),
    0
  );
  const maxSeatShown = Math.max(
    1,
    visibleSeatCount,
    activeSeatNumber,
    highestOccupiedSeat
  );
  const canRemoveSeat = maxSeatShown > Math.max(1, highestOccupiedSeat);
  const showSeatStrip =
    posLayoutPrefs.enableSeatSelection &&
    (seatBarExpanded || shouldGroupTicketByPlate);

  const editingItem =
    editingItemId && activeOrder
      ? (activeOrder.items.find((i) => i.id === editingItemId) ?? null)
      : null;
  const editingItemChildren =
    editingItem && activeOrder
      ? activeOrder.items.filter((i) => i.parentItemId === editingItem.id)
      : [];
  const editingComboItem =
    editingComboParentId && activeOrder
      ? (activeOrder.items.find((i) => i.id === editingComboParentId) ?? null)
      : null;
  const editingComboChildren =
    editingComboItem && activeOrder
      ? activeOrder.items.filter((i) => i.parentItemId === editingComboItem.id)
      : [];

  const triggerFlyToTicket = (params: {
    label: string;
    color: string;
    startX?: number;
    startY?: number;
  }) => {
    const fromX = params.startX ?? lastTapPoint?.x ?? Math.round(width * 0.5);
    const fromY = params.startY ?? lastTapPoint?.y ?? Math.round(height * 0.45);
    const toX = isWide ? Math.round(width * 0.72) : 114;
    const toY = isWide ? 82 : 26;

    setFlyingChip({ label: params.label, color: params.color });
    flyX.stopAnimation();
    flyY.stopAnimation();
    flyScale.stopAnimation();
    flyOpacity.stopAnimation();
    ticketBadgeScale.stopAnimation();

    flyX.setValue(fromX - 24);
    flyY.setValue(fromY - 18);
    flyScale.setValue(1.06);
    flyOpacity.setValue(1);
    ticketBadgeScale.setValue(1);

    Animated.parallel([
      Animated.timing(flyX, {
        toValue: toX - 24,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(flyY, {
        toValue: toY - 14,
        duration: 360,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.timing(flyScale, {
        toValue: 0.42,
        duration: 360,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.sequence([
        Animated.delay(210),
        Animated.timing(flyOpacity, {
          toValue: 0,
          duration: 150,
          useNativeDriver: false,
        }),
      ]),
      Animated.sequence([
        Animated.delay(220),
        Animated.spring(ticketBadgeScale, {
          toValue: 1.36,
          friction: 4,
          tension: 180,
          useNativeDriver: false,
        }),
        Animated.spring(ticketBadgeScale, {
          toValue: 1,
          friction: 5,
          tension: 150,
          useNativeDriver: false,
        }),
      ]),
    ]).start(({ finished }) => {
      if (finished) {
        setFlyingChip(null);
      }
    });
  };

  const handleProductPress = (productId: string, event?: GestureResponderEvent) => {
    const meta = catalog.products.find((p) => p.product.id === productId);
    if (!meta) return;

    const tapX = event?.nativeEvent?.pageX;
    const tapY = event?.nativeEvent?.pageY;
    if (
      typeof tapX === 'number' &&
      typeof tapY === 'number' &&
      Number.isFinite(tapX) &&
      Number.isFinite(tapY) &&
      (tapX > 0 || tapY > 0)
    ) {
      setLastTapPoint({ x: tapX, y: tapY });
    }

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
          triggerFlyToTicket({
            label: '+1',
            color: colors.success,
            startX: tapX && tapX > 0 ? tapX : undefined,
            startY: tapY && tapY > 0 ? tapY : undefined,
          });
        })
        .catch((err) =>
          setSnackMsg(err instanceof Error ? err.message : 'Artículo no disponible')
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

  const handleBoardSlotPressInEditMode = (slotIndex: number, hasProduct: boolean) => {
    if (!activePage) return;

    if (movingFromSlot !== null) {
      if (movingFromSlot === slotIndex) {
        setMovingFromSlot(null);
        return;
      }
      swapPageSlots(activePage.id, movingFromSlot, slotIndex);
      setMovingFromSlot(null);
      setSnackMsg('Posición actualizada');
      return;
    }

    if (hasProduct) {
      setMovingFromSlot(slotIndex);
    } else {
      setSlotPickerIndex(slotIndex);
    }
  };

  const handleReturnFromTicket = () => {
    if (returnToTablesAfterSave && hasTables) {
      setActiveSurface('TABLES');
      setMobilePane('MENU');
      return;
    }
    startNewOrder();
    setMobilePane('MENU');
    setSnackMsg('Ticket guardado en Abiertos');
  };

  const handleSelectTableFromMap = (tableId: string) => {
    if (isWaiterMode) {
      openWaiterTable(tableId);
    } else {
      selectTable(tableId);
    }
    setVisibleSeatCount(2);
    setReturnToTablesAfterSave(true);
    setActiveSurface('ORDER');
    setMobilePane('MENU');
  };

  const handleNewTakeoutFromMap = () => {
    if (isWaiterMode) {
      openWaiterTable(null);
    } else {
      startNewOrder();
      const takeoutOpt = catalog.diningOptions.find(
        (d) => d.isActive !== false && d.code === 'TAKEOUT'
      );
      if (takeoutOpt) {
        void setOrderDiningOption(takeoutOpt.id);
      }
    }
    setVisibleSeatCount(2);
    setReturnToTablesAfterSave(isWaiterMode);
    setActiveSurface('ORDER');
    setMobilePane('MENU');
  };

  const handleSelectOrderFromMap = (
    orderId: string,
    initialPane: 'MENU' | 'TICKET' = 'MENU'
  ) => {
    selectOpenOrder(orderId);
    setVisibleSeatCount(2);
    setReturnToTablesAfterSave(isWaiterMode || activeSurface === 'TABLES');
    setActiveSurface('ORDER');
    setMobilePane(initialPane);
  };

  const handleKitchenPrintSummary = (
    orderSnapshot: PersistedOrderRecord,
    batchId: string | null,
    summary: KitchenPrintDispatchSummary,
    isReprint = false
  ) => {
    if (!summary.attempted) return;
    if (summary.failed.length > 0) {
      const firstFail = summary.failed[0];
      const extraCount = summary.failed.length - 1;
      const failText =
        extraCount > 0
          ? `${firstFail.printerName}: ${firstFail.error} (+${extraCount} más)`
          : `${firstFail.printerName}: ${firstFail.error}`;
      showAppAlert({
        title: 'No se pudo imprimir la comanda',
        message: `El pedido #${orderSnapshot.displayNumber} SÍ se guardó, pero falló la impresora.\n\n${failText}`,
        buttons: [
          {
            text: 'Ver ticket',
            onPress: () => {
              setThermalPreview({
                order: orderSnapshot,
                kind: 'KITCHEN',
                payment: null,
              });
            },
          },
          {
            text: 'Reintentar',
            onPress: () => {
              setSnackMsg('Reintentando impresión...');
              void printKitchenOrderNow(orderSnapshot.id, {
                batchId,
                isReprint,
              }).then((retrySummary) => {
                handleKitchenPrintSummary(
                  orderSnapshot,
                  batchId,
                  retrySummary,
                  isReprint
                );
              });
            },
          },
        ],
      });
      return;
    }
    if (summary.okCount > 0) {
      const target = summary.printerNames.join(', ') || 'impresora';
      setSnackMsg(
        isReprint
          ? `Comanda completa impresa en ${target}`
          : `Comanda enviada a ${target}`
      );
    }
  };

  const executeSendRoundNow = async (queuedOffline: boolean) => {
    if (!activeOrder) return;
    if (autoPrintKitchenOnSend && hasKitchenPrinter && !queuedOffline) {
      setSnackMsg('Imprimiendo comanda...');
    }
    try {
      const res = await sendWaiterRoundToKitchen(activeOrder.id);
      playPosSound('SENT', posLayoutPrefs.enableSounds);
      const targetLabel =
        activeTable?.name ??
        activeOrder.orderName?.trim() ??
        `#${activeOrder.displayNumber}`;

      if (res.printSummary.attempted) {
        const latestOrder =
          usePosStore.getState().orders.find((o) => o.id === activeOrder.id) ??
          activeOrder;
        handleKitchenPrintSummary(latestOrder, res.batchId, res.printSummary, false);
      } else if (queuedOffline) {
        setSnackMsg(
          `Ronda #${res.batchNumber} en cola (${targetLabel}) · se enviará al reconectar`
        );
      } else if (res.heldCount > 0 && res.firedCount > 0) {
        setSnackMsg(
          `Ronda #${res.batchNumber} guardada (${res.firedCount} activos, ${res.heldCount} en espera)`
        );
      } else if (res.heldCount > 0) {
        setSnackMsg(
          `Ronda #${res.batchNumber} guardada (${res.heldCount} en espera)`
        );
      } else if (isStandaloneNoKds) {
        setSnackMsg(`Guardado · ${targetLabel}`);
      } else {
        setSnackMsg(`Guardado y enviado a cocina · ${targetLabel} (Ronda #${res.batchNumber})`);
      }

      if (returnToTablesAfterSave && hasTables) {
        setActiveSurface('TABLES');
        setMobilePane('MENU');
      } else if (!isWaiterMode) {
        startNewOrder();
        setMobilePane('MENU');
      }
    } catch (err) {
      setSnackMsg(err instanceof Error ? err.message : 'No hay artículos nuevos');
    }
  };

  const handleSaveButtonPress = () => {
    if (isUnsavedMostradorTicket && !activeTableId) {
      setSaveTicketModalMode('SAVE_AND_SEND');
      return;
    }
    void handleSendToKitchen();
  };

  const handleSendToKitchen = async () => {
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
      setSnackMsg(
        `Tiempo ${courseNumber} marchado (${firedCount} ${firedCount === 1 ? 'platillo' : 'platillos'})`
      );
    } catch (err) {
      setSnackMsg(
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

  const requestCancelOrders = async (orderIds: readonly string[]) => {
    const targets = orderIds
      .map((id) => orders.find((o) => o.id === id && o.status === 'OPEN'))
      .filter((o): o is PersistedOrderRecord => Boolean(o));
    if (targets.length === 0) return;

    const executeCancel = async () => {
      const cancellingActive =
        activeOrderId !== null && targets.some((o) => o.id === activeOrderId);
      for (const ord of targets) {
        await cancelOpenOrder(
          ord.id,
          isWaiterMode ? 'Cuenta cancelada por mesero' : 'Cuenta cancelada en caja'
        );
      }
      if (cancellingActive && returnToTablesAfterSave && hasTables) {
        setActiveSurface('TABLES');
        setMobilePane('MENU');
      }
      setSnackMsg(
        targets.length === 1
          ? `Ticket #${targets[0].displayNumber} eliminado`
          : `${targets.length} tickets eliminados`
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
          'Esta cuenta ya tiene platillos enviados a cocina. Ingresa PIN de Dueño o Gerente.',
        requiredAction: 'VOID_SENT_ITEM',
        onAuthorized: executeCancel,
      });
      return;
    }

    await executeCancel();
  };

  const handleSidebarNavigate = (dest: SidebarDestination) => {
    const requirePermission = (
      action: ProtectedAction,
      title: string,
      subtitle: string,
      proceed: () => void
    ) => {
      if (
        pinSecurity.pinLockEnabled &&
        (!activeStaff || !canRolePerformAction(activeStaff.role, action))
      ) {
        setPinPrompt({
          title,
          subtitle,
          requiredAction: action,
          onAuthorized: proceed,
        });
        return;
      }
      proceed();
    };

    switch (dest) {
      case 'SALES':
        setActiveSurface('ORDER');
        setReturnToTablesAfterSave(isWaiterMode);
        return;
      case 'TABLES':
        if (hasTables) {
          setActiveSurface('TABLES');
          setMobilePane('MENU');
        }
        return;
      case 'OPEN_TICKETS':
        setOpenOrdersOpen(true);
        return;
      case 'RECEIPTS':
        router.push('/receipts');
        return;
      case 'APPEARANCE':
        requirePermission(
          'OPEN_MODE_ADMIN',
          'Acceso a Administración',
          'Ingresa PIN de Dueño o Gerente para abrir Configuración.',
          () => router.push('/admin')
        );
        return;
      case 'ITEMS':
        requirePermission(
          'OPEN_MODE_ADMIN',
          'Acceso a Artículos y Combos',
          'Ingresa PIN de Dueño o Gerente para editar el catálogo.',
          () => router.push('/items')
        );
        return;
      case 'SWITCH_MODE':
        if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
          requirePermission(
            'SWITCH_DEVICE_MODE',
            'Cambiar estación del dispositivo',
            'Ingresa PIN de Dueño o Gerente para cambiar de estación.',
            () => {
              setLockedDeviceMode(null);
              router.replace('/');
            }
          );
          return;
        }
        setLockedDeviceMode(null);
        router.replace('/');
        return;
      case 'SHIFT':
        router.push('/shift');
        return;
      case 'REPORTS':
        requirePermission(
          'OPEN_MODE_ADMIN',
          'Acceso a Reportes',
          'Ingresa PIN de Dueño o Gerente para ver reportes de ventas.',
          () => router.push('/reports' as Href)
        );
        return;
      case 'CUSTOMERS':
        setCustomerModalOpen(true);
        return;
    }
  };

  const openCustomizeTicketModal = () => {
    setTicketMenuVisible(false);
    setSaveTicketModalMode('EDIT_META');
  };

  const renderBoardGrid = () => {
    if (!activePage) return null;
    const productsById = new Map(catalog.products.map((m) => [m.product.id, m]));
    const categoriesById = new Map(catalog.categories.map((c) => [c.id, c]));

    const resolveSlotEntry = (
      rawValue: string | null | undefined
    ):
      | { kind: 'PRODUCT'; meta: (typeof catalog.products)[number] }
      | { kind: 'CATEGORY'; cat: (typeof catalog.categories)[number]; meta: (typeof catalog.products)[number] }
      | null => {
      if (!rawValue) return null;
      if (rawValue.startsWith(CATEGORY_SLOT_PREFIX)) {
        const catId = rawValue.slice(CATEGORY_SLOT_PREFIX.length);
        const cat = categoriesById.get(catId);
        if (!cat) return null;
        return {
          kind: 'CATEGORY',
          cat,
          meta: {
            product: {
              id: rawValue,
              organizationId: catalog.organizationId,
              categoryId: cat.id,
              name: cat.name,
              productType: 'SINGLE',
              prepMinutes: 0,
              sellStandalone: true,
            },
            tileColor: cat.color,
            tileForm: 'SQUARE',
            imageUrl: cat.imageUrl ?? null,
          },
        };
      }
      const meta = productsById.get(rawValue);
      return meta ? { kind: 'PRODUCT', meta } : null;
    };

    // On phones in normal selling mode, reflow page entries into configurable mobileColumns (2 or 3)
    if (isPhone && !isEditingLayout) {
      const mobileCols = posLayoutPrefs.mobileColumns;
      const orderedEntries = Object.entries(activePage.slots)
        .map(([idx, val]) => ({ idx: Number(idx), entry: resolveSlotEntry(val) }))
        .filter(
          (item): item is { idx: number; entry: NonNullable<typeof item.entry> } =>
            Boolean(item.entry)
        )
        .sort((a, b) => a.idx - b.idx)
        .map((e) => e.entry);

      const mobileRows: (typeof orderedEntries)[] = [];
      for (let i = 0; i < orderedEntries.length; i += mobileCols) {
        mobileRows.push(orderedEntries.slice(i, i + mobileCols));
      }

      return (
        <View style={styles.productGridRows}>
          {mobileRows.map((row, rowIdx) => (
            <View key={rowIdx} style={styles.productGridRow}>
              {row.map((entry) => {
                if (entry.kind === 'CATEGORY') {
                  return (
                    <ProductTile
                      key={entry.meta.product.id}
                      meta={entry.meta}
                      priceCents={0}
                      isAvailable={true}
                      showImage={showProductImages}
                      showPrice={false}
                      viewMode="GRID"
                      tileStyle={posLayoutPrefs.tileStyle}
                      tileRadius={posLayoutPrefs.tileRadius}
                      tileBorderWidth={posLayoutPrefs.tileBorderWidth}
                      onPress={() => setSelectedCategoryId(entry.cat.id)}
                    />
                  );
                }
                const meta = entry.meta;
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
                return (
                  <ProductTile
                    key={meta.product.id}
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
                    cartQty={cartQtyByProductId.get(meta.product.id) ?? 0}
                    onPress={(e) => handleProductPress(meta.product.id, e)}
                    onLongPress={() => handleProductLongPress(meta.product.id)}
                  />
                );
              })}
              {Array.from({ length: mobileCols - row.length }).map((_, spIdx) => (
                <View key={`msp-${spIdx}`} style={styles.emptyGapCell} />
              ))}
            </View>
          ))}
        </View>
      );
    }

    const cols = isPhone ? posLayoutPrefs.mobileColumns : posLayoutPrefs.tabletColumns;
    const maxAssignedSlot = Object.keys(activePage.slots).reduce(
      (max, k) => Math.max(max, Number(k)),
      -1
    );
    const rows = Math.max(
      activePage.rows,
      Math.ceil((maxAssignedSlot + 1) / cols)
    );

    return (
      <View style={styles.productGridRows}>
        {Array.from({ length: rows }).map((_, rowIdx) => {
          const rowHasDragging =
            draggingSlot !== null && Math.floor(draggingSlot / cols) === rowIdx;
          return (
          <View
            key={rowIdx}
            style={[styles.productGridRow, rowHasDragging && styles.draggingRow]}>
            {Array.from({ length: cols }).map((__, colIdx) => {
              const slotIndex = rowIdx * cols + colIdx;
              const rawSlotVal = activePage.slots[slotIndex] ?? null;
              const entry = resolveSlotEntry(rawSlotVal);
              const meta = entry ? entry.meta : null;

              if (!meta || !entry) {
                if (!isEditingLayout) {
                  // Intentional empty gap preserving spatial muscle memory
                  return <View key={slotIndex} style={styles.emptyGapCell} />;
                }

                const isHovered = hoverDropSlot === slotIndex;
                const isDropTarget = movingFromSlot !== null || isHovered;
                return (
                  <Pressable
                    key={slotIndex}
                    onPress={() => handleBoardSlotPressInEditMode(slotIndex, false)}
                    style={[
                      styles.editableEmptyCell,
                      {
                        borderColor: isDropTarget ? colors.primary : colors.borderStrong,
                        borderWidth: isHovered ? 2.5 : 1.5,
                        backgroundColor: isDropTarget
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    {isDropTarget ? (
                      <>
                        <ArrowLeftRight size={18} color={colors.primary} />
                        <Text style={[styles.dropHintText, { color: colors.primary }]}>
                          {isHovered ? 'Soltar aquí' : 'Mover aquí'}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Plus size={20} color={colors.inkMuted} />
                        <Text style={[styles.dropHintText, { color: colors.inkMuted }]}>
                          Agregar
                        </Text>
                      </>
                    )}
                  </Pressable>
                );
              }

              const isCategoryTile = entry.kind === 'CATEGORY';
              const defaultVar = !isCategoryTile
                ? (catalog.variants.find(
                    (v) => v.productId === meta.product.id && v.isDefault
                  ) ?? catalog.variants.find((v) => v.productId === meta.product.id))
                : undefined;
              const resolved = defaultVar
                ? resolveVariantConfig(
                    defaultVar,
                    catalog.overrides,
                    catalog.storeId,
                    activeDiningOptionId
                  )
                : null;

              if (isEditingLayout) {
                const isSelectedSource = movingFromSlot === slotIndex;
                const isHoveredTarget = hoverDropSlot === slotIndex;
                return (
                  <DraggableEditableSlot
                    key={slotIndex}
                    slotIndex={slotIndex}
                    cols={cols}
                    rows={rows}
                    gap={GRID_GAP}
                    style={styles.editableTileWrap}
                    onDragStart={(idx) => {
                      setDraggingSlot(idx);
                      setMovingFromSlot(null);
                    }}
                    onHoverSlot={setHoverDropSlot}
                    onDropSwap={(fromIdx, toIdx) => {
                      swapPageSlots(activePage.id, fromIdx, toIdx);
                      setSnackMsg('Posición actualizada');
                    }}
                    onDragEnd={() => {
                      setDraggingSlot(null);
                      setHoverDropSlot(null);
                    }}>
                    <ProductTile
                      meta={meta}
                      priceCents={
                        isCategoryTile
                          ? 0
                          : defaultVar?.pricingType === 'VARIABLE'
                            ? (resolved?.priceCents ?? 0)
                            : applyChannelPriceMarkupCents(
                                resolved?.priceCents ?? 0,
                                activeChannelMarkupBps
                              )
                      }
                      isVariablePrice={defaultVar?.pricingType === 'VARIABLE'}
                      isAvailable={true}
                      showImage={showProductImages}
                      showPrice={!isCategoryTile && posLayoutPrefs.showPriceOnGrid}
                      viewMode="GRID"
                      tileStyle={posLayoutPrefs.tileStyle}
                      tileRadius={posLayoutPrefs.tileRadius}
                      tileBorderWidth={posLayoutPrefs.tileBorderWidth}
                      onPress={() => handleBoardSlotPressInEditMode(slotIndex, true)}
                    />
                    <Pressable
                      onPress={() => setPageSlot(activePage.id, slotIndex, null)}
                      style={[
                        styles.clearSlotBadge,
                        { backgroundColor: colors.danger },
                      ]}>
                      <X size={12} color="#FFFFFF" />
                    </Pressable>
                    {isSelectedSource || isHoveredTarget ? (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.movingRing,
                          {
                            borderColor: isHoveredTarget
                              ? colors.success
                              : colors.primary,
                          },
                        ]}>
                        <View
                          style={[
                            styles.movingPill,
                            {
                              backgroundColor: isHoveredTarget
                                ? colors.success
                                : colors.primary,
                            },
                          ]}>
                          <Text style={styles.movingPillText}>
                            {isHoveredTarget ? 'Intercambiar' : 'Moviendo...'}
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </DraggableEditableSlot>
                );
              }

              if (isCategoryTile) {
                return (
                  <ProductTile
                    key={slotIndex}
                    meta={meta}
                    priceCents={0}
                    isAvailable={true}
                    showImage={showProductImages}
                    showPrice={false}
                    viewMode="GRID"
                    tileStyle={posLayoutPrefs.tileStyle}
                    tileRadius={posLayoutPrefs.tileRadius}
                    tileBorderWidth={posLayoutPrefs.tileBorderWidth}
                    onPress={() => setSelectedCategoryId(entry.cat.id)}
                  />
                );
              }

              return (
                <ProductTile
                  key={slotIndex}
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
                  cartQty={cartQtyByProductId.get(meta.product.id) ?? 0}
                  onPress={(e) => handleProductPress(meta.product.id, e)}
                  onLongPress={() => handleProductLongPress(meta.product.id)}
                />
              );
            })}
          </View>
          );
        })}
      </View>
    );
  };

  const renderCatalogPane = () => (
    <View style={[styles.catalogPane, { backgroundColor: colors.canvas }]}>
      <View
        style={[
          styles.catalogToolbar,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        {!isWide && mobileSearchOpen ? (
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <Search size={16} color={colors.inkMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={(txt) => {
                setSearchQuery(txt);
                if (txt.trim()) {
                  setIsEditingLayout(false);
                  setMovingFromSlot(null);
                }
              }}
              autoFocus
              placeholder="Buscar platillo o combo..."
              placeholderTextColor={colors.inkMuted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            <Pressable
              onPress={() => {
                setSearchQuery('');
                setMobileSearchOpen(false);
              }}
              hitSlop={8}>
              <X size={17} color={colors.inkSecondary} />
            </Pressable>
          </View>
        ) : (
          <>
            <Menu
              visible={categoryMenuVisible}
              onDismiss={() => setCategoryMenuVisible(false)}
              anchor={
                <Pressable
                  onPress={() => setCategoryMenuVisible(true)}
                  style={[
                    styles.categoryDropdown,
                    !isWide && styles.categoryDropdownMobile,
                    {
                      borderColor: !isWide ? 'transparent' : colors.borderStrong,
                      backgroundColor: !isWide
                        ? 'transparent'
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[styles.categoryDropdownText, { color: colors.ink }]}
                    numberOfLines={1}>
                    {activeCategoryLabel}
                  </Text>
                  <ChevronDown size={17} color={colors.inkSecondary} />
                </Pressable>
              }>
              <Menu.Item
                onPress={() => {
                  setSelectedCategoryId('ALL');
                  setCategoryMenuVisible(false);
                }}
                title="Todos los artículos"
              />
              <Divider />
              {catalog.categories.map((cat) => (
                <Menu.Item
                  key={cat.id}
                  onPress={() => {
                    setSelectedCategoryId(cat.id);
                    setActivePageId('ALL');
                    setIsEditingLayout(false);
                    setMovingFromSlot(null);
                    setCategoryMenuVisible(false);
                  }}
                  title={cat.name}
                />
              ))}
            </Menu>

            {isWide ? (
              <View
                style={[
                  styles.searchBox,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Search size={16} color={colors.inkMuted} />
                <TextInput
                  value={searchQuery}
                  onChangeText={(txt) => {
                    setSearchQuery(txt);
                    if (txt.trim()) {
                      setIsEditingLayout(false);
                      setMovingFromSlot(null);
                    }
                  }}
                  placeholder="Buscar platillo o combo..."
                  placeholderTextColor={colors.inkMuted}
                  style={[styles.searchInput, { color: colors.ink }]}
                />
                {searchQuery.length > 0 ? (
                  <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                    <X size={15} color={colors.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Pressable
                onPress={() => setMobileSearchOpen(true)}
                style={[
                  styles.iconToggleBtn,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}
                hitSlop={6}>
                <Search size={18} color={colors.inkSecondary} />
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                setIsEditingLayout(false);
                setMovingFromSlot(null);
                setPosViewMode(posViewMode === 'GRID' ? 'LIST' : 'GRID');
              }}
              style={[
                styles.iconToggleBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}
              hitSlop={6}>
              {posViewMode === 'GRID' ? (
                <List size={18} color={colors.inkSecondary} />
              ) : (
                <LayoutGrid size={18} color={colors.inkSecondary} />
              )}
            </Pressable>
          </>
        )}
      </View>

      {!isWide && showSeatStrip ? (
        <View
          style={[
            styles.mobileSeatBar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.seatStripScroll}
            contentContainerStyle={styles.seatStripContent}>
            <Text style={[styles.seatStripLabel, { color: colors.inkMuted }]}>
              Plato:
            </Text>
            {Array.from({ length: maxSeatShown }, (_, idx) => idx + 1).map((seat) => {
              const active = activeSeatNumber === seat;
              return (
                <Pressable
                  key={seat}
                  onPress={() => setActiveSeatNumber(seat)}
                  style={[
                    styles.seatMiniChip,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.seatMiniText,
                      { color: active ? '#FFFFFF' : colors.inkSecondary },
                    ]}>
                    P{seat}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setActiveSeatNumber(0)}
              style={[
                styles.seatMiniChip,
                {
                  borderColor: activeSeatNumber === 0 ? colors.primary : colors.border,
                  backgroundColor:
                    activeSeatNumber === 0 ? colors.primary : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.seatMiniText,
                  { color: activeSeatNumber === 0 ? '#FFFFFF' : colors.inkSecondary },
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
                  styles.seatAddChip,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surface },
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
                  styles.seatAddChip,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                ]}>
                <Plus size={12} color={colors.inkSecondary} />
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {isEditingLayout && activePage ? (
        <View
          style={[
            styles.editLayoutBanner,
            {
              backgroundColor: colors.primarySoft,
              borderBottomColor: colors.primaryBorder,
            },
          ]}>
          <View style={styles.editBannerLeft}>
            <TextInput
              value={activePage.name}
              onChangeText={(txt) => renamePosPage(activePage.id, txt)}
              style={[
                styles.pageNameInlineInput,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.surface,
                  color: colors.ink,
                },
              ]}
            />
            <Text style={[styles.editHintText, { color: colors.primary }]}>
              {movingFromSlot !== null
                ? 'Toca cualquier celda (vacía u ocupada) para mover o intercambiar'
                : 'Arrastra un cuadro sobre otro para intercambiarlo, o toca + para agregar'}
            </Text>
          </View>
          {posPages.length > 1 ? (
            <Pressable
              onPress={() => {
                deletePosPage(activePage.id);
                setIsEditingLayout(false);
                setMovingFromSlot(null);
                setSnackMsg('Página eliminada');
              }}
              style={[
                styles.deletePageMiniBtn,
                { backgroundColor: colors.dangerSoft },
              ]}>
              <Trash2 size={15} color={colors.danger} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <ScrollView
        scrollEnabled={draggingSlot === null}
        contentContainerStyle={styles.productsScroll}>
        {useBoardSlotsMode ? (
          renderBoardGrid()
        ) : flatProducts.length === 0 ? (
          <View style={styles.emptyCatalog}>
            <Text style={[styles.emptyCatalogTitle, { color: colors.ink }]}>
              No se encontraron productos
            </Text>
          </View>
        ) : posViewMode === 'GRID' ? (
          <View style={styles.productGridRows}>
            {flatGridRows.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.productGridRow}>
                {row.map((meta) => {
                  const p = meta.product;
                  const defaultVar =
                    catalog.variants.find((v) => v.productId === p.id && v.isDefault) ??
                    catalog.variants.find((v) => v.productId === p.id);
                  const resolved = defaultVar
                    ? resolveVariantConfig(
                        defaultVar,
                        catalog.overrides,
                        catalog.storeId,
                        activeDiningOptionId
                      )
                    : null;

                  return (
                    <ProductTile
                      key={p.id}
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
                      cartQty={cartQtyByProductId.get(p.id) ?? 0}
                      onPress={(e) => handleProductPress(p.id, e)}
                      onLongPress={() => handleProductLongPress(p.id)}
                    />
                  );
                })}
                {Array.from({ length: effectiveCols - row.length }).map((_, spacerIdx) => (
                  <View key={`sp-${spacerIdx}`} style={styles.emptyGapCell} />
                ))}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.productList}>
            {flatProducts.map((meta) => {
              const p = meta.product;
              const defaultVar =
                catalog.variants.find((v) => v.productId === p.id && v.isDefault) ??
                catalog.variants.find((v) => v.productId === p.id);
              const resolved = defaultVar
                ? resolveVariantConfig(
                    defaultVar,
                    catalog.overrides,
                    catalog.storeId,
                    activeDiningOptionId
                  )
                : null;

              return (
                <ProductTile
                  key={p.id}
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
                  viewMode="LIST"
                  cartQty={cartQtyByProductId.get(p.id) ?? 0}
                  onPress={(e) => handleProductPress(p.id, e)}
                  onLongPress={() => handleProductLongPress(p.id)}
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      <PosPageBar
        pages={posPages}
        activePageId={selectedCategoryId === 'ALL' ? activePageId : 'ALL'}
        isEditingLayout={isEditingLayout}
        allowManagePages={!isWaiterMode}
        onSelectPage={(pageId) => {
          setSelectedCategoryId('ALL');
          setSearchQuery('');
          setIsEditingLayout(false);
          setMovingFromSlot(null);
          setActivePageId(pageId);
        }}
        onToggleEditLayout={() => {
          if (isWaiterMode) return;
          if (posViewMode !== 'GRID') setPosViewMode('GRID');
          setSelectedCategoryId('ALL');
          setSearchQuery('');
          setMovingFromSlot(null);
          setIsEditingLayout((prev) => !prev);
        }}
        onCreatePage={() => {
          if (isWaiterMode) return;
          setNewPageNameInput(`Página ${posPages.length + 1}`);
          setNewPageDialogOpen(true);
        }}
      />
    </View>
  );

  const activeTicketDisplayTitle = (() => {
    if (!activeOrder) {
      return draftOrderName.trim() || 'Mostrador';
    }
    const raw = activeOrder.orderName?.trim() ?? '';
    if (
      !raw ||
      raw === `Mostrador ${activeOrder.displayNumber}` ||
      raw === `Ticket ${activeOrder.displayNumber}` ||
      raw === `Pedido ${activeOrder.displayNumber}`
    ) {
      return activeTable?.name ?? 'Mostrador';
    }
    return raw;
  })();

  const renderTicketMenuItems = (closeMenu: () => void) => (
    <>
      <Menu.Item
        leadingIcon={({ color }) => <Pencil size={17} color={color} />}
        onPress={() => {
          closeMenu();
          openCustomizeTicketModal();
        }}
        title="Nombre / mesa / nota"
      />
      {catalog.tables.length > 0 && activeOrder && !isUnsavedMostradorTicket ? (
        <Menu.Item
          leadingIcon={({ color }) => <ArrowLeftRight size={17} color={color} />}
          onPress={() => {
            closeMenu();
            setMoveTableOpen(true);
          }}
          title="Mover o unir mesa"
        />
      ) : null}
      <Menu.Item
        leadingIcon={({ color }) => <Ticket size={17} color={color} />}
        onPress={() => {
          closeMenu();
          setOpenOrdersOpen(true);
        }}
        title={`Tickets abiertos (${openOrders.length})`}
      />
      {hasTables ? (
        <Menu.Item
          leadingIcon={({ color }) => <MapIcon size={17} color={color} />}
          onPress={() => {
            closeMenu();
            setActiveSurface('TABLES');
            setMobilePane('MENU');
          }}
          title="Ver mesas / croquis"
        />
      ) : null}
      {posLayoutPrefs.enableSeatSelection ? (
        <Menu.Item
          leadingIcon={({ color }) => <Users size={17} color={color} />}
          onPress={() => {
            closeMenu();
            setSeatBarExpanded((prev) => !prev);
          }}
          title={showSeatStrip ? 'Ocultar platos' : 'Dividir por platos'}
        />
      ) : null}
      <Menu.Item
        disabled={!activeOrder || rootItems.length === 0}
        leadingIcon={({ color }) => <ShoppingBag size={17} color={color} />}
        onPress={() => {
          closeMenu();
          if (activeOrder) {
            void requestDirectPrint({
              order: activeOrder,
              kind: 'PREBILL',
              payment: null,
            });
          }
        }}
        title="Imprimir pre-cuenta"
      />
      {!isWaiterMode ? (
        <Menu.Item
          leadingIcon={() => <ClipboardPaste size={17} color="#16A34A" />}
          onPress={() => {
            closeMenu();
            setWhatsappImportOpen(true);
          }}
          title="Pegar pedido de WhatsApp"
        />
      ) : null}
      <Menu.Item
        disabled={!activeOrder || activeOrder.batches.length === 0}
        leadingIcon={({ color }) => <Printer size={17} color={color} />}
        onPress={() => {
          closeMenu();
          if (!activeOrder) return;
          if (!hasKitchenPrinter) {
            setThermalPreview({
              order: activeOrder,
              kind: 'KITCHEN',
              payment: null,
            });
            return;
          }
          setSnackMsg('Reimprimiendo comanda completa...');
          void printKitchenOrderNow(activeOrder.id, {
            batchId: null,
            isReprint: true,
          }).then((summary) => {
            handleKitchenPrintSummary(activeOrder, null, summary, true);
          });
        }}
        title="Reimprimir comanda completa"
      />
      {!isWaiterMode && posViewMode === 'GRID' && activePage ? (
        <Menu.Item
          leadingIcon={({ color }) => <Pencil size={17} color={color} />}
          onPress={() => {
            closeMenu();
            setSelectedCategoryId('ALL');
            setSearchQuery('');
            setMovingFromSlot(null);
            setIsEditingLayout((prev) => !prev);
            if (!isWide) setMobilePane('MENU');
          }}
          title={isEditingLayout ? 'Terminar de acomodar' : 'Acomodar botones'}
        />
      ) : null}
      <Menu.Item
        leadingIcon={({ color }) =>
          isDark ? <Sun size={17} color={color} /> : <Moon size={17} color={color} />
        }
        onPress={() => {
          closeMenu();
          setColorSchemeMode(isDark ? 'LIGHT' : 'DARK');
        }}
        title={isDark ? 'Tema claro' : 'Tema oscuro'}
      />
      <Menu.Item
        leadingIcon={({ color }) => <RefreshCw size={17} color={color} />}
        onPress={() => {
          closeMenu();
          void triggerManualSync().then(() =>
            setSnackMsg(
              lanConnectionState === 'CONNECTED'
                ? 'Sincronizado con el Hub LAN'
                : 'Catálogo y cuentas sincronizados'
            )
          );
        }}
        title="Sincronizar"
      />
      {activeOrder && (draftItemsCount > 0 || !isUnsavedMostradorTicket) ? (
        <>
          <Divider />
          {isUnsavedMostradorTicket ? (
            <Menu.Item
              leadingIcon={() => <Trash2 size={17} color={colors.danger} />}
              titleStyle={{ color: colors.danger }}
              onPress={() => {
                closeMenu();
                showAppAlert({
                  title: '¿Despejar borrador?',
                  message: `Se quitarán los ${draftItemsCount} ${
                    draftItemsCount === 1 ? 'artículo' : 'artículos'
                  } sin guardar de este ticket.`,
                  buttons: [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Despejar',
                      style: 'destructive',
                      onPress: () => {
                        void clearDraftItems();
                        setSnackMsg('Borrador despejado');
                      },
                    },
                  ],
                });
              }}
              title="Despejar borrador"
            />
          ) : (
            <Menu.Item
              leadingIcon={() => <Trash2 size={17} color={colors.danger} />}
              titleStyle={{ color: colors.danger }}
              onPress={() => {
                closeMenu();
                setConfirmCancelTicketOpen(true);
              }}
              title="Cancelar cuenta"
            />
          )}
        </>
      ) : null}
    </>
  );

  const renderTicketPane = () => (
    <View
      style={[
        styles.ticketPane,
        !isWide && styles.ticketPaneMobile,
        { backgroundColor: colors.surface, borderLeftColor: colors.border },
      ]}>
      <View style={[styles.ticketHeader, { borderBottomColor: colors.border }]}>
        {isWide ? (
          <View style={styles.ticketTitleRow}>
            <Pressable onPress={openCustomizeTicketModal} style={styles.ticketTitleLeft}>
              <View style={styles.ticketTitleInline}>
                <Text style={[styles.ticketTitle, { color: colors.ink }]} numberOfLines={1}>
                  {activeTicketDisplayTitle}
                </Text>
                {activeOrder ? (
                  <Text style={[styles.folioPill, { color: colors.inkMuted }]}>
                    #{activeOrder.displayNumber}
                  </Text>
                ) : null}
                <Pencil size={13} color={colors.inkMuted} />
              </View>
            </Pressable>

            <View style={styles.ticketHeaderBtns}>
              {!isWaiterMode ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pegar pedido de WhatsApp"
                  onPress={() => setWhatsappImportOpen(true)}
                  style={[
                    styles.smallIconBtn,
                    {
                      backgroundColor: 'rgba(22, 163, 74, 0.12)',
                      borderColor: 'rgba(22, 163, 74, 0.34)',
                    },
                  ]}>
                  <ClipboardPaste size={16} color="#16A34A" />
                </Pressable>
              ) : null}

              {!isWaiterMode ? (
                <Pressable
                  onPress={() => setCustomerModalOpen(true)}
                  style={[
                    styles.smallIconBtn,
                    {
                      backgroundColor: activeCustomer
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                      borderColor: activeCustomer ? colors.primaryBorder : colors.border,
                    },
                  ]}>
                  <UserPlus
                    size={16}
                    color={activeCustomer ? colors.primary : colors.inkSecondary}
                  />
                </Pressable>
              ) : null}

              <Menu
                visible={ticketMenuVisible}
                onDismiss={() => setTicketMenuVisible(false)}
                anchor={
                  <Pressable
                    onPress={() => setTicketMenuVisible(true)}
                    style={[
                      styles.smallIconBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}>
                    <MoreVertical size={16} color={colors.inkSecondary} />
                  </Pressable>
                }>
                {renderTicketMenuItems(() => setTicketMenuVisible(false))}
              </Menu>
            </View>
          </View>
        ) : null}

        {activeCustomer ||
        activeTicketNotes ||
        (activeOrder &&
          (activeDiningOption?.code === 'DELIVERY' ||
            /(?:GPS|Dir|Direcci[oó]n):/i.test(activeTicketNotes))) ? (
          <View style={styles.ticketBadgesRow}>
            {activeCustomer ? (
              <Pressable
                onPress={() => setCustomerModalOpen(true)}
                style={[
                  styles.customerChip,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <User size={13} color={colors.primary} />
                <Text
                  style={[styles.customerChipText, { color: colors.primary }]}
                  numberOfLines={1}>
                  {activeCustomer.name}
                  {activeCustomer.phone ? ` · ${activeCustomer.phone}` : ''}
                </Text>
              </Pressable>
            ) : null}
            {activeOrder &&
            (activeDiningOption?.code === 'DELIVERY' ||
              /(?:GPS|Dir|Direcci[oó]n):/i.test(activeTicketNotes)) ? (
              <Pressable
                onPress={() => setCourierShareOrderId(activeOrder.id)}
                style={[
                  styles.customerChip,
                  {
                    backgroundColor: 'rgba(22, 163, 74, 0.14)',
                    borderColor: 'rgba(22, 163, 74, 0.35)',
                  },
                ]}>
                <Bike size={13} color="#15803D" />
                <Text
                  style={[styles.customerChipText, { color: '#15803D' }]}
                  numberOfLines={1}>
                  Repartidor
                </Text>
              </Pressable>
            ) : null}
            {activeTicketNotes ? (
              <Pressable
                onPress={openCustomizeTicketModal}
                style={[
                  styles.noteChip,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <MessageSquare size={12} color={colors.inkSecondary} />
                <Text
                  style={[styles.noteChipText, { color: colors.inkSecondary }]}
                  numberOfLines={1}>
                  {activeTicketNotes}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Compact Loyverse-style select row (no cluttered horizontal table scroll!) */}
        <View style={styles.compactSelectorsRow}>
          <Menu
            visible={diningMenuVisible}
            onDismiss={() => setDiningMenuVisible(false)}
            anchor={
              <Pressable
                onPress={() => setDiningMenuVisible(true)}
                style={[
                  styles.compactSelect,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text
                  style={[styles.compactSelectText, { color: colors.ink }]}
                  numberOfLines={1}>
                  {activeDiningOption?.name ?? 'Aquí'}
                  {activeChannelMarkupBps > 0
                    ? ` (+${formatBpsPercent(activeChannelMarkupBps)})`
                    : ''}
                </Text>
                <ChevronDown size={15} color={colors.inkSecondary} />
              </Pressable>
            }>
            {(visibleDiningOptions.length > 0
              ? visibleDiningOptions
              : catalog.diningOptions
            ).map((opt) => (
              <Menu.Item
                key={opt.id}
                onPress={() => {
                  setDiningMenuVisible(false);
                  void setOrderDiningOption(opt.id);
                }}
                title={
                  (opt.priceMarkupBps ?? 0) > 0
                    ? `${opt.name} (+${formatBpsPercent(opt.priceMarkupBps)})`
                    : opt.name
                }
              />
            ))}
          </Menu>

          <Pressable
            onPress={openCustomizeTicketModal}
            style={[
              styles.tableBadgeBtn,
              {
                borderColor: activeTable ? colors.primaryBorder : colors.border,
                backgroundColor: activeTable
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
              },
            ]}>
            <Utensils
              size={14}
              color={activeTable ? colors.primary : colors.inkSecondary}
            />
            <Text
              style={[
                styles.tableBadgeText,
                { color: activeTable ? colors.primary : colors.inkSecondary },
              ]}
              numberOfLines={1}>
              {activeTable ? activeTable.name : 'Mesa / nombre'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Agregar o editar nota del pedido"
            onPress={openCustomizeTicketModal}
            style={[
              styles.croquisTriggerBtn,
              {
                borderColor: activeTicketNotes ? colors.primaryBorder : colors.border,
                backgroundColor: activeTicketNotes
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
              },
            ]}>
            <MessageSquare
              size={13}
              color={activeTicketNotes ? colors.primary : colors.inkSecondary}
            />
            <Text
              style={[
                styles.croquisTriggerText,
                { color: activeTicketNotes ? colors.primary : colors.inkSecondary },
              ]}>
              Nota
            </Text>
          </Pressable>

          {posLayoutPrefs.enableSeatSelection ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dividir por platos"
              onPress={() => setSeatBarExpanded((prev) => !prev)}
              style={[
                styles.croquisTriggerBtn,
                {
                  borderColor: showSeatStrip ? colors.primaryBorder : colors.border,
                  backgroundColor: showSeatStrip
                    ? colors.primarySoft
                    : colors.surfaceSubtle,
                },
              ]}>
              <Users
                size={13}
                color={showSeatStrip ? colors.primary : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.croquisTriggerText,
                  { color: showSeatStrip ? colors.primary : colors.inkSecondary },
                ]}>
                {activeSeatNumber === 0 ? 'Centro' : `P${activeSeatNumber}`}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {posLayoutPrefs.enableCourses ? (
          <View style={styles.courseStripRow}>
            <Text style={[styles.seatStripLabel, { color: colors.inkMuted }]}>
              Tiempo:
            </Text>
            {[1, 2, 3].map((course) => {
              const active = activeCourseNumber === course;
              return (
                <Pressable
                  key={course}
                  onPress={() => setActiveCourseNumber(course)}
                  style={[
                    styles.seatMiniChip,
                    {
                      borderColor: active
                        ? course > 1
                          ? colors.warning
                          : colors.primary
                        : colors.border,
                      backgroundColor: active
                        ? course > 1
                          ? colors.warning
                          : colors.primary
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.seatMiniText,
                      { color: active ? '#FFFFFF' : colors.inkSecondary },
                    ]}>
                    T{course}
                    {course > 1 ? ' (Espera)' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Compact Plato / Persona selector (hidden until expanded or multi-plate!) */}
        {showSeatStrip ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.seatStripScroll}
            contentContainerStyle={styles.seatStripContent}>
            <Text style={[styles.seatStripLabel, { color: colors.inkMuted }]}>
              Plato:
            </Text>
            {Array.from({ length: maxSeatShown }, (_, idx) => idx + 1).map((seat) => {
              const active = activeSeatNumber === seat;
              return (
                <Pressable
                  key={seat}
                  onPress={() => setActiveSeatNumber(seat)}
                  style={[
                    styles.seatMiniChip,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.seatMiniText,
                      { color: active ? '#FFFFFF' : colors.inkSecondary },
                    ]}>
                    P{seat}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setActiveSeatNumber(0)}
              style={[
                styles.seatMiniChip,
                {
                  borderColor: activeSeatNumber === 0 ? colors.primary : colors.border,
                  backgroundColor:
                    activeSeatNumber === 0 ? colors.primary : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.seatMiniText,
                  { color: activeSeatNumber === 0 ? '#FFFFFF' : colors.inkSecondary },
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
                  styles.seatAddChip,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surface },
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
                  styles.seatAddChip,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                ]}>
                <Plus size={12} color={colors.inkSecondary} />
              </Pressable>
            ) : null}
          </ScrollView>
        ) : null}

        {enableOrderStatusSemaphore &&
        activeOrder &&
        activeOrder.batches.length > 0 &&
        activeOrderSummary ? (
          (() => {
            const activeSemaphoreStage =
              deriveOrderSemaphoreStage(activeOrderSummary);
            if (!activeSemaphoreStage) return null;
            const currentIdx = ORDER_SEMAPHORE_STAGES.indexOf(activeSemaphoreStage);
            return (
              <View
                style={[
                  styles.semaphoreBar,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                {ORDER_SEMAPHORE_STAGES.map((stage, idx) => {
                  const meta = ORDER_SEMAPHORE_META[stage];
                  const isActive = stage === activeSemaphoreStage;
                  const isPassed = idx < currentIdx;
                  const canRecall =
                    activeSemaphoreStage === 'READY' && stage === 'PREPARING';
                  const isDisabled =
                    activeSemaphoreStage === 'DELIVERED' ||
                    isActive ||
                    (isPassed && !canRecall);
                  return (
                    <Pressable
                      key={stage}
                      disabled={isDisabled}
                      onPress={() => {
                        void (async () => {
                          const nextStage = await setOrderSemaphoreStage(
                            activeOrder.id,
                            stage
                          );
                          if (!nextStage) return;
                          if (nextStage === 'READY') {
                            playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
                          }
                          setSnackMsg(
                            `Pedido marcado como ${ORDER_SEMAPHORE_META[nextStage].label}`
                          );
                        })();
                      }}
                      style={({ pressed }) => [
                        styles.semaphoreStepBtn,
                        {
                          backgroundColor: isActive
                            ? meta.bgColor
                            : colors.surface,
                          borderColor: isActive
                            ? meta.borderColor
                            : colors.border,
                          opacity:
                            !isActive && isDisabled ? 0.55 : pressed ? 0.8 : 1,
                        },
                      ]}>
                      <View
                        style={[
                          styles.semaphoreStepDot,
                          { backgroundColor: meta.dotColor },
                        ]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.semaphoreStepText,
                          {
                            color: isActive ? meta.textColor : colors.inkSecondary,
                          },
                        ]}>
                        {meta.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            );
          })()
        ) : null}

        {!enableOrderStatusSemaphore &&
        activeOrder &&
        activeOrder.batches.length > 0 &&
        activeOrderSummary &&
        !activeOrderSummary.shouldNotifyPickup &&
        (!isStandaloneNoKds || activeOrderSummary.overallState === 'SERVED') ? (
          <View
            style={[
              styles.pickupBanner,
              {
                backgroundColor:
                  activeOrderSummary.overallState === 'SERVED'
                    ? colors.successSoft
                    : colors.surfaceSubtle,
                borderColor:
                  activeOrderSummary.overallState === 'SERVED'
                    ? colors.successBorder
                    : colors.border,
              },
            ]}>
            <View style={styles.pickupLeft}>
              <Text
                style={[
                  styles.pickupText,
                  {
                    color:
                      activeOrderSummary.overallState === 'SERVED'
                        ? colors.success
                        : colors.inkSecondary,
                  },
                ]}>
                {activeOrderSummary.overallState === 'SERVED'
                  ? '✓ Pedido servido completo'
                  : `En cocina (${activeOrderSummary.cookingCount + activeOrderSummary.queuedCount} pendiente${
                      activeOrderSummary.cookingCount + activeOrderSummary.queuedCount === 1
                        ? ''
                        : 's'
                    })`}
              </Text>
            </View>
          </View>
        ) : null}

        {!enableOrderStatusSemaphore && activeOrder ? (
          <ReadyItemsPanel
            items={activeOrder.items.filter(
              (i) => i.parentItemId === null && i.prepStatus === 'READY'
            )}
            showSeatLabel={shouldGroupTicketByPlate}
            onServeAll={() => {
              void markOrderItemsServed(activeOrder.id);
              setSnackMsg('Platillos listos marcados como servidos');
            }}
            onServeItem={(item) => {
              void markItemServed(activeOrder.id, item.id);
              setSnackMsg(`${item.productNameSnapshot} servido`);
            }}
          />
        ) : null}

        {activeOrder && heldCourses.length > 0 ? (
          <View
            style={[
              styles.heldCoursesCard,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}>
            <Text style={[styles.heldCoursesTitle, { color: colors.warning }]}>
              Tiempos en espera
            </Text>
            <View style={styles.heldCoursesRow}>
              {heldCourses.map((group) => (
                <Pressable
                  key={group.courseNumber}
                  onPress={() => void handleFireCourse(group.courseNumber)}
                  style={[
                    styles.fireCourseBtn,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Flame size={14} color="#FFFFFF" />
                  <Text style={styles.fireCourseText}>
                    Marchar T{group.courseNumber} ({group.totalQuantity})
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.ticketItemsList}>
        {rootItems.length === 0 ? (
          <View style={styles.emptyTicket}>
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: colors.surfaceMuted },
              ]}>
              <ShoppingBag size={24} color={colors.inkMuted} />
            </View>
            <Text style={[styles.emptyTicketTitle, { color: colors.ink }]}>
              Mostrador listo
            </Text>
            <Text style={[styles.emptyTicketBody, { color: colors.inkMuted }]}>
              Toca un producto para iniciar una venta.
            </Text>
          </View>
        ) : (
          (shouldGroupTicketByPlate ? distinctSeatsInTicket : [null]).map(
            (seatGroup) => {
              const rawItemsInGroup =
                seatGroup === null
                  ? rootItems
                  : rootItems.filter((i) => i.seatNumber === seatGroup);
              // Newest draft items appear at the top so the cashier can adjust qty immediately
              const draftGroupItems = rawItemsInGroup
                .filter((i) => i.prepStatus === 'DRAFT')
                .reverse();
              const sentGroupItems = rawItemsInGroup.filter(
                (i) => i.prepStatus !== 'DRAFT'
              );
              const itemsInGroup = [...draftGroupItems, ...sentGroupItems];

              return (
                <View key={seatGroup === null ? 'all' : `seat-${seatGroup}`} style={styles.plateGroup}>
                  {seatGroup !== null ? (
                    <Pressable
                      onPress={() => setActiveSeatNumber(seatGroup)}
                      style={[
                        styles.plateDividerRow,
                        {
                          backgroundColor:
                            activeSeatNumber === seatGroup
                              ? colors.primarySoft
                              : colors.surfaceMuted,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.plateDividerText,
                          {
                            color:
                              activeSeatNumber === seatGroup
                                ? colors.primary
                                : colors.inkSecondary,
                          },
                        ]}>
                        {seatGroup === 0 ? 'CENTRO / COMPARTIR' : `PLATO ${seatGroup}`}
                      </Text>
                      <Text style={[styles.plateDividerCount, { color: colors.inkMuted }]}>
                        {itemsInGroup
                          .filter((i) => i.prepStatus !== 'VOIDED')
                          .reduce((s, i) => s + i.quantity, 0)}{' '}
                        art.
                      </Text>
                    </Pressable>
                  ) : null}

                  {itemsInGroup.map((item) => {
            const children = activeOrder
              ? activeOrder.items.filter((c) => c.parentItemId === item.id)
              : [];
            const isCombo = children.length > 0;
            const isVoided = item.prepStatus === 'VOIDED';
            const itemTotalCents = isCombo
              ? Math.max(
                  0,
                  item.unitPriceCents * item.quantity -
                    item.discountCents +
                    children.reduce((sum, c) => sum + c.totalCents, 0)
                )
              : item.totalCents;

            const statusColor =
              item.prepStatus === 'READY'
                ? colors.success
                : item.prepStatus === 'VOIDED'
                  ? colors.danger
                  : item.prepStatus === 'COOKING' || item.prepStatus === 'QUEUED'
                    ? colors.warning
                    : colors.inkMuted;

            const unitDisplayCents =
              item.quantity > 0
                ? Math.round(itemTotalCents / item.quantity)
                : item.unitPriceCents;

            return (
              <Pressable
                key={item.id}
                onPress={() => setEditingItemId(item.id)}
                style={({ pressed }) => [
                  styles.lineCard,
                  {
                    borderBottomColor: colors.border,
                    backgroundColor: colors.surface,
                  },
                  pressed && { backgroundColor: colors.surfaceSubtle },
                  isVoided && styles.voidedCard,
                ]}>
                <View style={styles.lineTop}>
                  <View style={styles.lineMain}>
                    <Text
                      style={[
                        styles.lineName,
                        { color: colors.ink },
                        isVoided && styles.strikeText,
                      ]}>
                      {item.productNameSnapshot}
                      {item.variantNameSnapshot ? ` (${item.variantNameSnapshot})` : ''}
                    </Text>
                    <View style={styles.lineMetaRow}>
                      <Text style={[styles.unitBreakdownText, { color: colors.inkMuted }]}>
                        {item.quantity} × {formatCurrencyCents(unitDisplayCents)}
                      </Text>
                      {item.prepStatus !== 'DRAFT' ? (
                        <Text style={[styles.lineStatusTag, { color: statusColor }]}>
                          ·{' '}
                          {item.prepStatus === 'READY'
                            ? 'LISTO'
                            : item.prepStatus === 'SERVED'
                              ? 'Servido'
                              : item.prepStatus === 'HOLD'
                                ? `En espera · T${item.courseNumber}`
                                : item.prepStatus === 'VOIDED'
                                  ? `Anulado${item.voidReason ? `: ${item.voidReason}` : ''}`
                                  : isStandaloneNoKds
                                    ? hasKitchenPrinter && autoPrintKitchenOnSend
                                      ? 'Impreso'
                                      : 'Guardado'
                                    : 'En cocina'}
                        </Text>
                      ) : posLayoutPrefs.enableCourses || item.courseNumber > 1 ? (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            void handleCycleDraftCourse(item);
                          }}
                          hitSlop={6}
                          style={[
                            styles.courseMiniBadge,
                            {
                              backgroundColor:
                                item.courseNumber > 1
                                  ? colors.warningSoft
                                  : colors.surfaceMuted,
                              borderColor:
                                item.courseNumber > 1
                                  ? colors.warningBorder
                                  : colors.borderStrong,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.courseMiniBadgeText,
                              {
                                color:
                                  item.courseNumber > 1
                                    ? colors.warning
                                    : colors.inkSecondary,
                              },
                            ]}>
                            T{item.courseNumber}
                          </Text>
                        </Pressable>
                      ) : null}
                      {item.discountCents > 0 && !isVoided ? (
                        <Text style={[styles.discountTag, { color: colors.success }]}>
                          -{formatCurrencyCents(item.discountCents)}
                        </Text>
                      ) : null}
                      {item.hasAllergy ? (
                        <Text
                          style={[
                            styles.allergyPill,
                            { backgroundColor: colors.danger },
                          ]}>
                          ALERGIA
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.linePrice,
                      { color: colors.ink },
                      isVoided && styles.strikeText,
                    ]}>
                    {formatCurrencyCents(itemTotalCents)}
                  </Text>
                </View>

                {!isCombo && item.modifiers.length > 0 ? (
                  <Text style={[styles.modsText, { color: colors.inkSecondary }]}>
                    {item.modifiers.map((m) => m.modifierNameSnapshot).join(', ')}
                  </Text>
                ) : null}

                {isCombo ? (
                  <View
                    style={[
                      styles.comboChildrenBox,
                      { borderLeftColor: colors.primaryBorder },
                    ]}>
                    {children.map((child) => {
                      const stationName = catalog.stations.find(
                        (s) => s.id === child.stationId
                      )?.name;
                      return (
                        <View key={child.id} style={styles.comboChildRow}>
                          <Text style={[styles.comboChildName, { color: colors.ink }]}>
                            {child.quantity}× {child.productNameSnapshot}
                            {child.variantNameSnapshot
                              ? ` (${child.variantNameSnapshot})`
                              : ''}
                            {stationName ? ` · ${stationName}` : ''}
                          </Text>
                          {child.modifiers.length > 0 ? (
                            <Text
                              style={[
                                styles.comboChildMods,
                                {
                                  color: child.hasAllergy
                                    ? colors.danger
                                    : colors.inkSecondary,
                                },
                              ]}>
                              {child.modifiers
                                .map((m) =>
                                  m.unitPriceDeltaCents > 0
                                    ? `${m.modifierNameSnapshot} (+${formatCurrencyCents(
                                        m.unitPriceDeltaCents
                                      )})`
                                    : m.modifierNameSnapshot
                                )
                                .join(', ')}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {item.notes ? (
                  <Text style={[styles.noteText, { color: colors.inkSecondary }]}>
                    Nota: {item.notes}
                  </Text>
                ) : null}

                {!isVoided ? (
                  <View style={styles.lineControlsRow}>
                    {item.prepStatus === 'DRAFT' && !isCombo && activeOrder ? (
                      <View style={styles.counterControl}>
                        <Pressable
                          hitSlop={6}
                          onPress={(e) => {
                            e.stopPropagation();
                            if (item.quantity <= 1) {
                              void removeDraftItem(item.id);
                            } else {
                              void updateOrderItem(activeOrder.id, item.id, {
                                quantity: item.quantity - 1,
                              });
                            }
                          }}
                          style={({ pressed }) => [
                            styles.counterBtn,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.borderStrong,
                            },
                            pressed && { opacity: 0.72 },
                          ]}>
                          <Minus size={15} color={colors.ink} />
                        </Pressable>
                        <Text style={[styles.counterQty, { color: colors.ink }]}>
                          {item.quantity}
                        </Text>
                        <Pressable
                          hitSlop={6}
                          onPress={(e) => {
                            e.stopPropagation();
                            void updateOrderItem(activeOrder.id, item.id, {
                              quantity: item.quantity + 1,
                            });
                          }}
                          style={({ pressed }) => [
                            styles.counterBtn,
                            {
                              backgroundColor: colors.primarySoft,
                              borderColor: colors.primaryBorder,
                            },
                            pressed && { opacity: 0.72 },
                          ]}>
                          <Plus size={15} color={colors.primary} />
                        </Pressable>
                      </View>
                    ) : item.prepStatus === 'DRAFT' && isCombo ? (
                      <Pressable
                        hitSlop={6}
                        onPress={(e) => {
                          e.stopPropagation();
                          void removeDraftItem(item.id);
                          setSnackMsg('Combo quitado');
                        }}
                        style={[
                          styles.comboQuickDeleteBtn,
                          {
                            backgroundColor: colors.dangerSoft,
                            borderColor: colors.dangerBorder,
                          },
                        ]}>
                        <Trash2 size={13} color={colors.danger} />
                        <Text style={[styles.comboDeleteText, { color: colors.danger }]}>
                          Quitar
                        </Text>
                      </Pressable>
                    ) : (
                      <View />
                    )}

                    <Pressable
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation();
                        setEditingItemId(item.id);
                      }}
                      style={styles.lineQuickAction}>
                      <Text style={[styles.lineQuickActionText, { color: colors.primary }]}>
                        Modificar · Dto.
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
                </View>
              );
            }
          )
        )}
      </ScrollView>

      {/* Classic 2-button Loyverse footer: Save/Open Tickets + Charge (tablet only; mobile uses unified split bar) */}
      <View
        style={[
          styles.ticketFooter,
          { borderTopColor: colors.border, backgroundColor: colors.surface },
        ]}>
        {(activeOrder?.taxCents ?? 0) > 0 ? (
          <View style={styles.totalRow}>
            <Text style={[styles.taxBreakdownLabel, { color: colors.inkSecondary }]}>
              Impuestos y cargos
            </Text>
            <Text style={[styles.taxBreakdownValue, { color: colors.inkSecondary }]}>
              {formatCurrencyCents(activeOrder?.taxCents ?? 0)}
            </Text>
          </View>
        ) : null}
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { color: colors.inkSecondary }]}>Total</Text>
          <Text style={[styles.totalAmount, { color: colors.ink }]}>
            {formatCurrencyCents(activeOrder?.totalCents ?? 0)}
          </Text>
        </View>

        {isWide ? (
          <View style={styles.footerActions}>
          {draftItemsCount > 0 ? (
            <Pressable
              onPress={handleSaveButtonPress}
              style={({ pressed }) => [
                styles.leftPrimaryBtn,
                !canCharge && styles.flexGrowBtn,
                {
                  backgroundColor: canCharge ? colors.primarySoft : colors.primary,
                  borderColor: canCharge ? colors.primaryBorder : colors.primary,
                },
                pressed && { opacity: 0.85 },
              ]}>
              <Send size={16} color={canCharge ? colors.primary : '#FFFFFF'} />
              <Text
                style={[
                  styles.leftPrimaryText,
                  { color: canCharge ? colors.primary : '#FFFFFF' },
                ]}>
                {`Guardar (${draftItemsCount})`}
              </Text>
            </Pressable>
          ) : !isWide ? (
            <Pressable
              onPress={() => setMobilePane('MENU')}
              style={({ pressed }) => [
                styles.leftPrimaryBtn,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
                pressed && { opacity: 0.8 },
              ]}>
              <Plus size={16} color={colors.primary} />
              <Text style={[styles.leftPrimaryText, { color: colors.primary }]}>
                Agregar
              </Text>
            </Pressable>
          ) : activeOrder && !isUnsavedMostradorTicket ? (
            <Pressable
              onPress={handleReturnFromTicket}
              style={({ pressed }) => [
                styles.leftPrimaryBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.borderStrong,
                },
                pressed && { opacity: 0.8 },
              ]}>
              <ArrowLeft size={16} color={colors.ink} />
              <Text style={[styles.leftPrimaryText, { color: colors.ink }]}>
                {returnToTablesAfterSave && hasTables ? 'Mesas' : 'Salir'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                if (isWaiterMode && hasTables) {
                  setActiveSurface('TABLES');
                  setMobilePane('MENU');
                } else {
                  setOpenOrdersOpen(true);
                }
              }}
              style={({ pressed }) => [
                styles.leftPrimaryBtn,
                {
                  backgroundColor:
                    readyAlertsCount > 0 ? colors.successSoft : colors.surfaceSubtle,
                  borderColor:
                    readyAlertsCount > 0 ? colors.successBorder : colors.borderStrong,
                },
                pressed && { opacity: 0.8 },
              ]}>
              {isWaiterMode && hasTables ? (
                <MapIcon
                  size={16}
                  color={readyAlertsCount > 0 ? colors.success : colors.ink}
                />
              ) : (
                <Ticket
                  size={16}
                  color={readyAlertsCount > 0 ? colors.success : colors.ink}
                />
              )}
              <Text
                style={[
                  styles.leftPrimaryText,
                  { color: readyAlertsCount > 0 ? colors.success : colors.ink },
                ]}>
                {isWaiterMode && hasTables
                  ? 'Ver mesas'
                  : `Abiertos (${openOrders.length})${
                      readyAlertsCount > 0 ? ` · ${readyAlertsCount} listo` : ''
                    }`}
              </Text>
            </Pressable>
          )}

          {canCharge ? (
            <Pressable
              disabled={!activeOrder || activeOrder.totalCents <= 0}
              onPress={() => {
                if (activeOrder) setCheckoutOrder(activeOrder);
              }}
              style={({ pressed }) => [
                styles.chargeBtn,
                { backgroundColor: colors.primary },
                pressed && { backgroundColor: colors.primaryPressed },
                (!activeOrder || activeOrder.totalCents <= 0) && styles.disabledBtn,
              ]}>
              <Text style={styles.chargeBtnText}>
                Cobrar {formatCurrencyCents(activeOrder?.totalCents ?? 0)}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              disabled={!activeOrder || rootItems.length === 0}
              onPress={() => {
                if (activeOrder) {
                  void requestDirectPrint({
                    order: activeOrder,
                    kind: 'PREBILL',
                    payment: null,
                  });
                }
              }}
              style={({ pressed }) => [
                styles.leftPrimaryBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.borderStrong,
                },
                pressed && { opacity: 0.8 },
                (!activeOrder || rootItems.length === 0) && styles.disabledBtn,
              ]}>
              <ReceiptText size={16} color={colors.ink} />
              <Text style={[styles.leftPrimaryText, { color: colors.ink }]}>
                Precuenta
              </Text>
            </Pressable>
          )}
        </View>
        ) : null}
      </View>
    </View>
  );

  const renderLoyverseSplitBar = (compact = false) => {
    const hasDrafts = draftItemsCount > 0;
    const isSavedTicketOpen = Boolean(activeOrder && !isUnsavedMostradorTicket);
    const canPayNow = canCharge && Boolean(activeOrder && activeOrder.totalCents > 0);
    return (
      <View
        style={[
          styles.loyverseSplitWrap,
          compact && styles.loyverseSplitWrapCompact,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <View
          style={[
            styles.loyverseSplitPill,
            { backgroundColor: colors.primary },
          ]}>
          <Pressable
            onPress={() => {
              if (hasDrafts) {
                handleSaveButtonPress();
              } else if (isSavedTicketOpen) {
                handleReturnFromTicket();
              } else if (isWaiterMode && hasTables) {
                setActiveSurface('TABLES');
                setMobilePane('MENU');
              } else {
                setOpenOrdersOpen(true);
              }
            }}
            style={({ pressed }) => [
              styles.loyverseSplitHalf,
              !hasDrafts &&
                !isSavedTicketOpen &&
                readyAlertsCount > 0 && { backgroundColor: colors.success },
              pressed && { opacity: 0.85 },
            ]}>
            <Text style={styles.loyverseSplitPrimaryText}>
              {hasDrafts
                ? `GUARDAR (${draftItemsCount})`
                : isSavedTicketOpen
                  ? returnToTablesAfterSave && hasTables
                    ? '← MESAS'
                    : '← SALIR'
                  : isWaiterMode && hasTables
                    ? 'MESAS'
                    : openOrders.length > 0
                      ? `ABIERTOS (${openOrders.length})`
                      : 'ABIERTOS'}
            </Text>
            {hasDrafts ? (
              <Text style={styles.loyverseSplitSubText}>
                {hasKitchenPrinter && autoPrintKitchenOnSend
                  ? 'e imprimir comanda'
                  : isStandaloneNoKds
                    ? 'en abiertos'
                    : 'y enviar a cocina'}
              </Text>
            ) : !isSavedTicketOpen && readyAlertsCount > 0 ? (
              <Text style={styles.loyverseSplitSubText}>
                {readyAlertsCount} listo
              </Text>
            ) : null}
          </Pressable>

          <View style={styles.loyverseSplitDivider} />

          {canCharge ? (
            <Pressable
              disabled={!canPayNow}
              onPress={() => {
                if (activeOrder) setCheckoutOrder(activeOrder);
              }}
              style={({ pressed }) => [
                styles.loyverseSplitHalf,
                !canPayNow && { opacity: 0.55 },
                pressed && canPayNow && { backgroundColor: colors.primaryPressed },
              ]}>
              <Text style={styles.loyverseSplitPrimaryText}>COBRAR</Text>
              <Text style={styles.loyverseSplitSubText}>
                {formatCurrencyCents(activeOrder?.totalCents ?? 0)}
              </Text>
            </Pressable>
          ) : mobilePane === 'TICKET' ? (
            <Pressable
              disabled={!activeOrder || rootItems.length === 0}
              onPress={() => {
                if (activeOrder) {
                  void requestDirectPrint({
                    order: activeOrder,
                    kind: 'PREBILL',
                    payment: null,
                  });
                }
              }}
              style={({ pressed }) => [
                styles.loyverseSplitHalf,
                (!activeOrder || rootItems.length === 0) && { opacity: 0.55 },
                pressed && { backgroundColor: colors.primaryPressed },
              ]}>
              <Text style={styles.loyverseSplitPrimaryText}>PRECUENTA</Text>
              <Text style={styles.loyverseSplitSubText}>
                {formatCurrencyCents(activeOrder?.totalCents ?? 0)}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setMobilePane('TICKET')}
              style={({ pressed }) => [
                styles.loyverseSplitHalf,
                pressed && { backgroundColor: colors.primaryPressed },
              ]}>
              <Text style={styles.loyverseSplitPrimaryText}>VER TICKET</Text>
              <Text style={styles.loyverseSplitSubText}>
                {formatCurrencyCents(activeOrder?.totalCents ?? 0)}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      {effectiveSurface === 'TABLES' ? (
        <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
          <View style={styles.topLeft}>
            <Pressable
              onPress={() => setSidebarOpen(true)}
              style={({ pressed }) => [
                styles.menuBtn,
                pressed && { backgroundColor: 'rgba(255,255,255,0.2)' },
              ]}
              hitSlop={8}>
              <MenuIcon size={22} color="#FFFFFF" />
            </Pressable>
            <View style={styles.topTitleWrap}>
              <Text style={styles.topTitle} numberOfLines={1}>
                Mesas
              </Text>
              <Text style={styles.topSub} numberOfLines={1}>
                {staffSubtitle ?? catalog.storeName}
              </Text>
            </View>
          </View>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => setLanSheetOpen(true)}
              style={styles.topActionBtn}
              hitSlop={6}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor:
                    lanConnectionState === 'CONNECTED'
                      ? '#4ADE80'
                      : lanConfig.networkRole === 'CLIENT'
                        ? '#F87171'
                        : '#FBBF24',
                }}
              />
              {!isPhone ? (
                <Text style={styles.topActionText}>
                  {lanPendingCount > 0
                    ? `${lanPendingCount} pend.`
                    : lanConfig.networkRole === 'HOST'
                      ? `Red (${1 + connectedDevices.length})`
                      : lanConnectionState === 'CONNECTED'
                        ? 'LAN'
                        : lanConfig.networkRole === 'CLIENT'
                          ? 'Sin red'
                          : 'Local'}
                </Text>
              ) : null}
            </Pressable>

            {!isWaiterMode ? (
              <Pressable
                onPress={() => {
                  setReturnToTablesAfterSave(false);
                  setActiveSurface('ORDER');
                }}
                style={styles.topActionBtn}>
                <ShoppingBag size={15} color="#FFFFFF" />
                <Text style={styles.topActionText}>Mostrador</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => setOpenOrdersOpen(true)}
              style={[
                styles.topActionBtn,
                readyAlertsCount > 0 && { backgroundColor: colors.success },
              ]}>
              <Ticket size={15} color="#FFFFFF" />
              <Text style={styles.topActionText}>
                {isPhone ? `(${openOrders.length})` : `Abiertos (${openOrders.length})`}
                {readyAlertsCount > 0 ? ` · ${readyAlertsCount}` : ''}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : isWide ? (
        <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
          <View style={styles.topLeft}>
            <Pressable
              onPress={() => setSidebarOpen(true)}
              style={({ pressed }) => [
                styles.menuBtn,
                pressed && { backgroundColor: 'rgba(255,255,255,0.2)' },
              ]}
              hitSlop={8}>
              <MenuIcon size={22} color="#FFFFFF" />
            </Pressable>
            {returnToTablesAfterSave && hasTables ? (
              <Pressable
                onPress={() => {
                  setActiveSurface('TABLES');
                  setMobilePane('MENU');
                }}
                style={({ pressed }) => [
                  styles.backToTablesPill,
                  pressed && { backgroundColor: 'rgba(255,255,255,0.28)' },
                ]}>
                <ArrowLeft size={16} color="#FFFFFF" />
                <Text style={styles.backToTablesText}>Mesas</Text>
              </Pressable>
            ) : null}
            <View style={styles.topTitleWrap}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {isWaiterMode ? activeTicketDisplayTitle : 'Ventas'}
              </Text>
              <Text style={styles.topSub} numberOfLines={1}>
                {staffSubtitle ?? catalog.storeName}
              </Text>
            </View>
          </View>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => setLanSheetOpen(true)}
              style={styles.topActionBtn}
              hitSlop={6}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor:
                    lanConnectionState === 'CONNECTED'
                      ? '#4ADE80'
                      : lanConfig.networkRole === 'CLIENT'
                        ? '#F87171'
                        : '#FBBF24',
                }}
              />
              <Text style={styles.topActionText}>
                {lanPendingCount > 0
                  ? `${lanPendingCount} pend.`
                  : lanConfig.networkRole === 'HOST'
                    ? `Red (${1 + connectedDevices.length})`
                    : lanConnectionState === 'CONNECTED'
                      ? 'LAN'
                      : lanConfig.networkRole === 'CLIENT'
                        ? 'Sin red'
                        : 'Local'}
              </Text>
            </Pressable>

            {hasTables ? (
              <Pressable
                onPress={() => {
                  setActiveSurface('TABLES');
                  setMobilePane('MENU');
                }}
                style={styles.topActionBtn}>
                <MapIcon size={15} color="#FFFFFF" />
                {hasReadyTableAlert ? <View style={styles.topReadyDot} /> : null}
                <Text style={styles.topActionText}>
                  Mesas{occupiedTablesCount > 0 ? ` (${occupiedTablesCount})` : ''}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => setOpenOrdersOpen(true)}
              style={[
                styles.topActionBtn,
                readyAlertsCount > 0 && { backgroundColor: colors.success },
              ]}>
              <Ticket size={15} color="#FFFFFF" />
              <Text style={styles.topActionText}>
                Abiertos ({openOrders.length})
                {readyAlertsCount > 0 ? ` · ${readyAlertsCount} listo` : ''}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
          <View style={styles.topLeft}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                (isWaiterMode || returnToTablesAfterSave) && hasTables
                  ? 'Volver a mesas'
                  : activeOrder && !isUnsavedMostradorTicket
                    ? 'Salir del ticket'
                    : 'Abrir menú lateral'
              }
              onPress={() => {
                if ((isWaiterMode || returnToTablesAfterSave) && hasTables) {
                  setActiveSurface('TABLES');
                  setMobilePane('MENU');
                } else if (activeOrder && !isUnsavedMostradorTicket) {
                  handleReturnFromTicket();
                } else {
                  setSidebarOpen(true);
                }
              }}
              style={({ pressed }) => [
                styles.menuBtn,
                pressed && { backgroundColor: 'rgba(255,255,255,0.2)' },
              ]}
              hitSlop={8}>
              {((isWaiterMode || returnToTablesAfterSave) && hasTables) ||
              (activeOrder && !isUnsavedMostradorTicket) ? (
                <ArrowLeft size={21} color="#FFFFFF" />
              ) : (
                <MenuIcon size={21} color="#FFFFFF" />
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                mobilePane === 'TICKET'
                  ? 'Editar nombre, mesa o nota del ticket'
                  : 'Ver lista de tickets abiertos'
              }
              onPress={() => {
                if (mobilePane === 'TICKET') {
                  openCustomizeTicketModal();
                } else {
                  setOpenOrdersOpen(true);
                }
              }}
              style={styles.mobileTicketTrigger}>
              <Text style={styles.mobileHeaderTitle} numberOfLines={1}>
                {activeTicketDisplayTitle === 'Mostrador'
                  ? 'Mostrador'
                  : activeTicketDisplayTitle}
              </Text>
              {mobilePane === 'TICKET' ? (
                <Pencil size={13} color="rgba(255,255,255,0.9)" />
              ) : (
                <ChevronDown size={15} color="rgba(255,255,255,0.9)" />
              )}
              <Animated.View
                style={[
                  styles.ticketCountSquare,
                  { transform: [{ scale: ticketBadgeScale }] },
                ]}>
                <Text style={styles.ticketCountSquareText}>{totalCartUnits}</Text>
              </Animated.View>
            </Pressable>
          </View>

          <View style={styles.topActions}>
            {mobilePane === 'TICKET' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Agregar o editar nota del pedido"
                onPress={openCustomizeTicketModal}
                style={[
                  styles.topIconOnlyBtn,
                  activeTicketNotes && { backgroundColor: 'rgba(255,255,255,0.32)' },
                ]}
                hitSlop={6}>
                <MessageSquare size={18} color="#FFFFFF" />
              </Pressable>
            ) : hasTables ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver mesas y croquis"
                onPress={() => {
                  setActiveSurface('TABLES');
                  setMobilePane('MENU');
                }}
                style={styles.topIconOnlyBtn}
                hitSlop={6}>
                <MapIcon size={18} color="#FFFFFF" />
                {hasReadyTableAlert ? (
                  <View style={styles.topIconReadyBadge} />
                ) : null}
              </Pressable>
            ) : null}

            {!isWaiterMode ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Pegar pedido de WhatsApp"
                onPress={() => setWhatsappImportOpen(true)}
                style={styles.topIconOnlyBtn}
                hitSlop={6}>
                <ClipboardPaste size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}

            {!isWaiterMode ? (
              <Pressable
                onPress={() => setCustomerModalOpen(true)}
                style={[
                  styles.topIconOnlyBtn,
                  activeCustomer && { backgroundColor: 'rgba(255,255,255,0.32)' },
                ]}
                hitSlop={6}>
                <UserPlus size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}

            <Menu
              visible={headerTicketMenuVisible}
              onDismiss={() => setHeaderTicketMenuVisible(false)}
              anchor={
                <Pressable
                  onPress={() => setHeaderTicketMenuVisible(true)}
                  style={styles.topIconOnlyBtn}
                  hitSlop={6}>
                  <MoreVertical size={18} color="#FFFFFF" />
                </Pressable>
              }>
              {renderTicketMenuItems(() => setHeaderTicketMenuVisible(false))}
            </Menu>
          </View>
        </View>
      )}

      <LanAlertBanner onOpenStatusSheet={() => setLanSheetOpen(true)} />
      <ReadyAlertsBanner
        alerts={readyAlerts}
        onOpenOrder={(orderId) => {
          handleSelectOrderFromMap(orderId, 'TICKET');
        }}
        onServeOrder={(alert) => {
          void markOrderItemsServed(alert.orderId);
          setSnackMsg(`${alert.title} servido`);
        }}
      />

      {effectiveSurface === 'TABLES' ? (
        <View style={styles.workspace}>
          <TablesMapPane
            rooms={floorRooms}
            tables={catalog.tables}
            orders={orders}
            enableFloorMap={posLayoutPrefs.enableFloorMap}
            enableCourses={posLayoutPrefs.enableCourses}
            showReadyKpi={!isStandaloneNoKds}
            showChairs={posLayoutPrefs.showFloorChairs}
            showTableZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
            onToggleFloorMap={(next) =>
              updatePosLayoutPrefs({ enableFloorMap: next })
            }
            onSelectTable={handleSelectTableFromMap}
            onNewTakeout={handleNewTakeoutFromMap}
            onSelectOpenOrder={(orderId) => handleSelectOrderFromMap(orderId, 'MENU')}
          />
        </View>
      ) : (
        <>
          {!isWide ? (
            <View
              style={[
                styles.mobilePaneTabs,
                {
                  backgroundColor: colors.surface,
                  borderBottomColor: colors.border,
                },
              ]}>
              <Pressable
                onPress={() => setMobilePane('MENU')}
                style={[
                  styles.mobilePaneTab,
                  mobilePane === 'MENU' && {
                    borderBottomColor: colors.primary,
                  },
                ]}>
                <Text
                  style={[
                    styles.mobilePaneTabText,
                    {
                      color:
                        mobilePane === 'MENU'
                          ? colors.primary
                          : colors.inkSecondary,
                    },
                  ]}>
                  Menú
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setMobilePane('TICKET')}
                style={[
                  styles.mobilePaneTab,
                  mobilePane === 'TICKET' && {
                    borderBottomColor: colors.primary,
                  },
                ]}>
                <Text
                  style={[
                    styles.mobilePaneTabText,
                    {
                      color:
                        mobilePane === 'TICKET'
                          ? colors.primary
                          : colors.inkSecondary,
                    },
                  ]}>
                  Ticket ({totalCartUnits})
                </Text>
                {(activeOrderSummary?.readyCount ?? 0) > 0 ? (
                  <View
                    style={[
                      styles.mobileTabReadyPill,
                      { backgroundColor: colors.success },
                    ]}>
                    <Text style={styles.mobileTabReadyText}>
                      {activeOrderSummary?.readyCount} listo
                    </Text>
                  </View>
                ) : draftItemsCount > 0 ? (
                  <View
                    style={[
                      styles.mobileTabReadyPill,
                      { backgroundColor: colors.primary },
                    ]}>
                    <Text style={styles.mobileTabReadyText}>
                      +{draftItemsCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            </View>
          ) : null}

          <View style={styles.workspace}>
            {isWide ? (
              <>
                {renderCatalogPane()}
                {renderTicketPane()}
              </>
            ) : mobilePane === 'MENU' ? (
              renderCatalogPane()
            ) : (
              renderTicketPane()
            )}
          </View>

          {!isWide ? renderLoyverseSplitBar(true) : null}
        </>
      )}

      <PosSidebar
        visible={sidebarOpen}
        storeName={storeProfile.storeName}
        organizationName={storeProfile.organizationName}
        logoUrl={storeProfile.logoUrl}
        isWaiterMode={isWaiterMode}
        activeDestination={effectiveSurface === 'TABLES' ? 'TABLES' : 'SALES'}
        hasTables={hasTables}
        occupiedTablesCount={occupiedTablesCount}
        staffSubtitle={staffSubtitle}
        isShiftOpen={Boolean(activeShift)}
        openTicketsCount={openOrders.length}
        readyAlertsCount={readyAlertsCount}
        paidReceiptsCount={paidOrdersCount}
        lastSyncedAt={lastSyncedAt}
        lanConnectionState={lanConnectionState}
        deviceCode={lanConfig.deviceCode}
        onClose={() => setSidebarOpen(false)}
        onNavigate={handleSidebarNavigate}
        onSyncNow={() => {
          void triggerManualSync().then(() =>
            setSnackMsg(
              lanConnectionState === 'CONNECTED'
                ? 'Sincronizado con el Hub LAN'
                : 'Catálogo y cuentas sincronizados localmente'
            )
          );
        }}
      />

      <LanQuickStatusSheet
        visible={lanSheetOpen}
        onClose={() => setLanSheetOpen(false)}
        onOpenFullLanConfig={() => {
          if (
            pinSecurity.pinLockEnabled &&
            (!activeStaff || !canRolePerformAction(activeStaff.role, 'OPEN_MODE_ADMIN'))
          ) {
            setPinPrompt({
              title: 'Dispositivos y red local',
              subtitle:
                'Ingresa PIN de Dueño o Gerente para configurar la conexión LAN.',
              requiredAction: 'OPEN_MODE_ADMIN',
              onAuthorized: () => router.push('/admin?tab=LAN' as Href),
            });
            return;
          }
          router.push('/admin?tab=LAN' as Href);
        }}
      />

      <SlotPickerModal
        visible={slotPickerIndex !== null}
        slotIndex={slotPickerIndex}
        currentProductId={
          slotPickerIndex !== null && activePage
            ? (activePage.slots[slotPickerIndex] ?? null)
            : null
        }
        products={catalog.products}
        categories={catalog.categories}
        onClose={() => setSlotPickerIndex(null)}
        onSelectProduct={(productId) => {
          if (activePage && slotPickerIndex !== null) {
            setPageSlot(activePage.id, slotPickerIndex, productId);
          }
        }}
      />

      <EditOrderItemModal
        visible={Boolean(editingItem)}
        item={editingItem}
        childrenItems={editingItemChildren}
        catalog={catalog}
        diningOptionId={activeDiningOptionId}
        modifierControlStyle={posLayoutPrefs.modifierStyle}
        enableCourses={posLayoutPrefs.enableCourses}
        onClose={() => setEditingItemId(null)}
        onSave={async (patch) => {
          if (!activeOrder || !editingItem) return;
          await updateOrderItem(activeOrder.id, editingItem.id, patch);
          setSnackMsg('Línea actualizada');
        }}
        onRemoveDraft={async () => {
          if (!editingItem) return;
          await removeDraftItem(editingItem.id);
          setSnackMsg('Artículo quitado');
        }}
        onEditCombo={
          editingItem && editingItem.prepStatus === 'DRAFT' && editingItemChildren.length > 0
            ? () => {
                const parentId = editingItem.id;
                const prodId = editingItem.productId;
                setEditingItemId(null);
                setEditingComboParentId(parentId);
                setComboModalProductId(prodId);
              }
            : undefined
        }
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
                'Se requiere PIN de Dueño o Gerente para anular un artículo ya enviado.',
              requiredAction: 'VOID_SENT_ITEM',
              onAuthorized: async () => {
                await voidSentItem(targetOrderId, targetItemId, reason);
                setSnackMsg('Artículo anulado y notificado a cocina');
              },
            });
            return;
          }
          await voidSentItem(activeOrder.id, editingItem.id, reason);
          setSnackMsg('Artículo anulado y notificado a cocina');
        }}
      />

      <MoveTableModal
        visible={moveTableOpen}
        order={activeOrder}
        rooms={floorRooms}
        tables={catalog.tables}
        openOrders={openOrders}
        enableFloorMap={posLayoutPrefs.enableFloorMap}
        showChairs={posLayoutPrefs.showFloorChairs}
        showTableZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
        onClose={() => setMoveTableOpen(false)}
        onMove={async (targetTableId) => {
          if (!activeOrder) return;
          await moveOrderToTable(activeOrder.id, targetTableId);
          setSnackMsg('Cuenta movida de mesa');
        }}
        onMergeIntoOccupied={async (targetOrderId) => {
          if (!activeOrder) return;
          const targetLabel = await mergeOpenOrders([targetOrderId, activeOrder.id]);
          setSnackMsg(`Cuentas unidas en ${targetLabel}`);
        }}
        onSwapWithOccupied={async (targetOrderId) => {
          if (!activeOrder) return;
          await swapOrderTables(activeOrder.id, targetOrderId);
          setSnackMsg('Mesas intercambiadas');
        }}
      />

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
          triggerFlyToTicket({
            label: `+${params.quantity}`,
            color: colors.success,
          });
        }}
      />

      <ComboBuilderModal
        visible={Boolean(comboModalProductId)}
        comboProductId={comboModalProductId}
        diningOptionId={activeDiningOptionId}
        catalog={catalog}
        modifierControlStyle={posLayoutPrefs.modifierStyle}
        enableSeatSelection={posLayoutPrefs.enableSeatSelection}
        defaultSeatNumber={editingComboItem?.seatNumber ?? activeSeatNumber}
        initialItem={editingComboItem}
        initialChildren={editingComboChildren}
        onChangeActiveSeat={setActiveSeatNumber}
        onClose={() => {
          setComboModalProductId(null);
          setEditingComboParentId(null);
        }}
        onConfirm={async (params) => {
          if (editingComboItem && activeOrder) {
            await replaceDraftComboItem(activeOrder.id, editingComboItem.id, params);
            setEditingComboParentId(null);
            setSnackMsg('Combo actualizado');
            return;
          }
          await addComboItem(params);
          playPosSound('TAP', posLayoutPrefs.enableSounds);
          triggerFlyToTicket({
            label: `+${params.quantity}`,
            color: colors.primary,
          });
        }}
      />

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
          if (closedPaid && returnToTablesAfterSave && hasTables) {
            setActiveSurface('TABLES');
            setMobilePane('MENU');
          }
        }}
        onOpenTicketPreview={(paidOrder, paymentInfo) => {
          setCheckoutOrder(null);
          setThermalPreview({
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
        initialKind={thermalPreview?.kind ?? 'RECEIPT'}
        defaultPaperWidth={posLayoutPrefs.thermalPaperWidth}
        onChangePaperWidth={(w) => updatePosLayoutPrefs({ thermalPaperWidth: w })}
        onClose={() => {
          const closedAfterReceipt = thermalPreview?.kind === 'RECEIPT';
          setThermalPreview(null);
          if (closedAfterReceipt && returnToTablesAfterSave && hasTables) {
            setActiveSurface('TABLES');
            setMobilePane('MENU');
          }
        }}
      />

      {reprintDialog}

      <OpenOrdersModal
        visible={openOrdersOpen}
        orders={orders}
        rooms={floorRooms}
        tables={catalog.tables}
        activeOrderId={activeOrderId}
        enableFloorMap={posLayoutPrefs.enableFloorMap}
        showChairs={posLayoutPrefs.showFloorChairs}
        showTableZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
        isStandaloneNoKds={isStandaloneNoKds}
        enableOrderStatusSemaphore={enableOrderStatusSemaphore}
        deliveryDiningOptionIds={catalog.diningOptions
          .filter((d) => d.code === 'DELIVERY')
          .map((d) => d.id)}
        onClose={() => setOpenOrdersOpen(false)}
        onSelectOrder={handleSelectOrderFromMap}
        onShareCourier={(orderId) => {
          setOpenOrdersOpen(false);
          setCourierShareOrderId(orderId);
        }}
        onSelectTable={(tableId) => {
          if (tableId) {
            handleSelectTableFromMap(tableId);
          } else {
            handleNewTakeoutFromMap();
          }
        }}
        onMarkServed={async (orderId) => {
          await markOrderItemsServed(orderId);
          setSnackMsg('Pedido marcado como servido');
        }}
        onAdvanceSemaphore={async (orderId) => {
          const nextStage = await advanceOrderSemaphore(orderId);
          if (!nextStage) return;
          if (nextStage === 'READY') {
            playPosSound('KITCHEN_READY', posLayoutPrefs.enableSounds);
          }
          setSnackMsg(`Pedido marcado como ${ORDER_SEMAPHORE_META[nextStage].label}`);
        }}
        onMergeOrders={async (orderIds) => {
          const targetLabel = await mergeOpenOrders(orderIds);
          setSnackMsg(`Tickets fusionados en ${targetLabel}`);
        }}
        onCancelOrders={requestCancelOrders}
        onNewOrder={() => {
          if (isWaiterMode) {
            handleNewTakeoutFromMap();
          } else {
            startNewOrder();
            setReturnToTablesAfterSave(false);
            setActiveSurface('ORDER');
            setMobilePane('MENU');
          }
        }}
      />

      <WhatsappImportModal
        visible={whatsappImportOpen}
        catalog={catalog}
        customers={customers}
        orders={orders}
        coupons={onlineMenuConfig.coupons}
        deliveryZones={onlineMenuConfig.deliveryZones}
        deliveryFeeMode={onlineMenuConfig.deliveryFeeMode}
        freeDeliveryOverCents={onlineMenuConfig.freeDeliveryOverCents}
        storeName={storeProfile.storeName}
        hasActiveOrderWithItems={Boolean(activeOrder && activeOrder.items.length > 0)}
        activeOrderTitle={activeTicketDisplayTitle}
        onClose={() => setWhatsappImportOpen(false)}
        onImport={async (params) => {
          const result = await importWhatsappOrder(params);
          playPosSound('SENT', posLayoutPrefs.enableSounds);
          if (!isWide) setMobilePane('TICKET');
          const refText = params.orderRef ? `#${params.orderRef} ` : '';
          setSnackMsg(
            `Pedido ${refText}importado (${result.addedCount} pzas) · Ticket #${result.orderDisplayNumber}`
          );
          return result;
        }}
      />

      <SaveTicketModal
        visible={saveTicketModalMode !== null}
        mode={saveTicketModalMode ?? 'SAVE_AND_SEND'}
        order={activeOrder}
        diningOptionLabel={activeDiningOption?.name}
        showTableZoneAndCapacity={posLayoutPrefs.showTableZoneAndCapacity}
        enableFloorMap={posLayoutPrefs.enableFloorMap}
        showChairs={posLayoutPrefs.showFloorChairs}
        rooms={floorRooms}
        initialTableId={activeTableId}
        initialOrderName={activeOrder?.orderName ?? draftOrderName}
        initialNotes={activeTicketNotes}
        initialCustomerId={activeCustomerId}
        tables={catalog.tables}
        openOrders={openOrders}
        customers={customers}
        onClose={() => setSaveTicketModalMode(null)}
        onCreateCustomer={createCustomer}
        onConfirm={async (params) => {
          let printedSummary: KitchenPrintDispatchSummary | null = null;
          let printedOrder: PersistedOrderRecord | null = null;
          let printedBatchId: string | null = null;
          if (
            params.sendDraftsToKitchen &&
            autoPrintKitchenOnSend &&
            hasKitchenPrinter
          ) {
            setSnackMsg('Imprimiendo comanda...');
          }
          const label = await saveOpenTicketAndSend({
            ...params,
            onPrintResult: (summary, savedOrder, batchId) => {
              printedSummary = summary;
              printedOrder = savedOrder;
              printedBatchId = batchId;
            },
          });
          playPosSound('SENT', posLayoutPrefs.enableSounds);
          if (printedSummary && printedOrder && (printedSummary as KitchenPrintDispatchSummary).attempted) {
            handleKitchenPrintSummary(printedOrder, printedBatchId, printedSummary, false);
          } else {
            setSnackMsg(
              params.clearActiveAfterSave
                ? isStandaloneNoKds
                  ? `Ticket ${label} guardado`
                  : `Ticket ${label} guardado y enviado a cocina`
                : `Ticket ${label} actualizado`
            );
          }
          if (params.clearActiveAfterSave && returnToTablesAfterSave && hasTables) {
            setActiveSurface('TABLES');
            setMobilePane('MENU');
          }
        }}
      />

      <CustomerModal
        visible={customerModalOpen}
        customers={customers}
        selectedCustomerId={activeCustomerId}
        onClose={() => setCustomerModalOpen(false)}
        onCreateCustomer={createCustomer}
        onUpdateCustomer={updateCustomer}
        onDeleteCustomer={deleteCustomer}
        onSelectCustomer={async (nextCustomerId) => {
          await assignCustomerToActiveOrder(nextCustomerId);
          const selected = nextCustomerId
            ? customers.find((c) => c.id === nextCustomerId)
            : null;
          setSnackMsg(
            selected
              ? `Cliente ${selected.name} asignado al ticket`
              : 'Cliente quitado del ticket'
          );
        }}
      />

      <CourierShareModal
        visible={Boolean(courierShareOrderId)}
        order={
          courierShareOrderId
            ? orders.find((o) => o.id === courierShareOrderId) ?? null
            : null
        }
        customer={(() => {
          const ord = courierShareOrderId
            ? orders.find((o) => o.id === courierShareOrderId) ?? null
            : null;
          return ord?.customerId
            ? customers.find((c) => c.id === ord.customerId) ?? null
            : null;
        })()}
        diningOptionName={(() => {
          const ord = courierShareOrderId
            ? orders.find((o) => o.id === courierShareOrderId) ?? null
            : null;
          return ord?.diningOptionId
            ? catalog.diningOptions.find((d) => d.id === ord.diningOptionId)?.name ?? null
            : null;
        })()}
        storeName={storeProfile.organizationName || catalog.organizationName}
        couriers={onlineMenuConfig.couriers ?? []}
        onClose={() => setCourierShareOrderId(null)}
        onFeedback={(msg) => setSnackMsg(msg)}
      />

      <Modal
        visible={!isWaiterMode && isReady && !activeShift && !shiftPromptDismissed}
        transparent
        animationType="fade"
        onRequestClose={dismissShiftPrompt}>
        <View style={styles.shiftOverlay}>
          <View style={[styles.shiftCard, { backgroundColor: colors.surface }]}>
            <View
              style={[
                styles.shiftIconCircle,
                { backgroundColor: colors.primarySoft },
              ]}>
              <Clock size={26} color={colors.primary} />
            </View>
            <Text style={[styles.shiftCardTitle, { color: colors.ink }]}>
              Abrir turno de caja
            </Text>
            <Text style={[styles.shiftCardSub, { color: colors.inkSecondary }]}>
              Ingresa el efectivo inicial en caja para llevar control de ventas,
              entradas, retiros y corte Z.
            </Text>

            <View style={styles.shiftChipsRow}>
              {[50000, 100000, 150000, 200000].map((presetCents) => {
                const formatted = (presetCents / 100).toFixed(2);
                const selected = shiftOpeningInput === formatted;
                return (
                  <Pressable
                    key={presetCents}
                    onPress={() => setShiftOpeningInput(formatted)}
                    style={[
                      styles.shiftChip,
                      {
                        borderColor: selected ? colors.primary : colors.borderStrong,
                        backgroundColor: selected
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.shiftChipText,
                        { color: selected ? colors.primary : colors.ink },
                      ]}>
                      {formatCurrencyCents(presetCents)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.shiftInputWrap}>
              <Text style={[styles.shiftInputLabel, { color: colors.inkSecondary }]}>
                Fondo inicial de caja
              </Text>
              <TextInput
                value={shiftOpeningInput}
                onChangeText={setShiftOpeningInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.shiftAmountInput,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            <Pressable
              onPress={() => {
                const parsed = Number(shiftOpeningInput.replace(',', '.'));
                const cents =
                  Number.isFinite(parsed) && parsed >= 0
                    ? Math.round(parsed * 100)
                    : 0;
                openShift(cents);
                playPosSound('SENT', posLayoutPrefs.enableSounds);
                setSnackMsg(`Turno abierto · fondo ${formatCurrencyCents(cents)}`);
              }}
              style={[styles.shiftPrimaryBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.shiftPrimaryBtnText}>Abrir turno y vender</Text>
            </Pressable>

            <Pressable onPress={dismissShiftPrompt} style={styles.shiftSkipBtn}>
              <Text style={[styles.shiftSkipText, { color: colors.inkSecondary }]}>
                Omitir por ahora
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Portal>
        <Dialog
          visible={newPageDialogOpen}
          onDismiss={() => setNewPageDialogOpen(false)}
          style={{ backgroundColor: colors.surface }}>
          <Dialog.Title style={{ color: colors.ink }}>Nueva página personalizable</Dialog.Title>
          <Dialog.Content>
            <TextInput
              value={newPageNameInput}
              onChangeText={setNewPageNameInput}
              placeholder="Ej. Página 3, Favoritos, Barra..."
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.dialogInput,
                { borderColor: colors.borderStrong, color: colors.ink },
              ]}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setNewPageDialogOpen(false)}>Cancelar</Button>
            <Button
              mode="contained"
              onPress={() => {
                if (!newPageNameInput.trim()) return;
                addPosPage(newPageNameInput.trim());
                setSelectedCategoryId('ALL');
                setSearchQuery('');
                setIsEditingLayout(true);
                setNewPageDialogOpen(false);
                setSnackMsg('Página creada · toca + para acomodar productos');
              }}>
              Crear y acomodar
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog
          visible={confirmCancelTicketOpen && Boolean(activeOrder)}
          onDismiss={() => setConfirmCancelTicketOpen(false)}
          style={{ backgroundColor: colors.surface }}>
          <Dialog.Title style={{ color: colors.ink }}>¿Eliminar ticket abierto?</Dialog.Title>
          <Dialog.Content>
            <Text style={{ color: colors.inkSecondary, fontSize: 14, lineHeight: 20 }}>
              {activeOrder
                ? `Se cancelará ${activeTicketDisplayTitle} (#${activeOrder.displayNumber}) y se liberará la mesa si tiene una asignada.`
                : ''}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmCancelTicketOpen(false)}>Volver</Button>
            <Button
              mode="contained"
              buttonColor={colors.danger}
              onPress={() => {
                const targetId = activeOrder?.id;
                setConfirmCancelTicketOpen(false);
                if (targetId) {
                  void requestCancelOrders([targetId]);
                }
              }}>
              Sí, eliminar
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {flyingChip ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.flyingChip,
            {
              backgroundColor: flyingChip.color,
              opacity: flyOpacity,
              transform: [
                { translateX: flyX },
                { translateY: flyY },
                { scale: flyScale },
              ],
            },
          ]}>
          <Text style={styles.flyingChipText}>{flyingChip.label}</Text>
        </Animated.View>
      ) : null}

      {snackMsg ? (
        <View pointerEvents="none" style={styles.toastAnchor}>
          <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
            <Text style={[styles.toastText, { color: colors.canvas }]} numberOfLines={1}>
              {snackMsg}
            </Text>
          </View>
        </View>
      ) : null}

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

      <PosQuickTourOverlay
        visible={
          !isWaiterMode &&
          isReady &&
          (Boolean(activeShift) || shiftPromptDismissed) &&
          !posTourCompleted
        }
        onFinish={markPosTourCompleted}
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  topTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  topSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  topIconOnlyBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    position: 'relative',
  },
  topReadyDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#4ADE80',
  },
  topIconReadyBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#4ADE80',
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  mobileTicketTrigger: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    paddingVertical: 4,
  },
  mobileHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  ticketCountSquare: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketCountSquareText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  loyverseSplitWrap: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  loyverseSplitWrapCompact: {
    paddingVertical: 8,
  },
  loyverseSplitPill: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 10,
    overflow: 'hidden',
    minHeight: 54,
  },
  loyverseSplitHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 1,
  },
  loyverseSplitDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.26)',
  },
  loyverseSplitPrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  loyverseSplitSubText: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 13,
    fontWeight: '700',
  },
  categoryDropdownMobile: {
    flex: 1,
    maxWidth: undefined,
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  ticketPaneMobile: {
    borderLeftWidth: 0,
  },
  comboQuickDeleteBtn: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  mobileMenuContainer: {
    flex: 1,
  },
  mobileQuickPayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  mobileViewTicketBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  mobileViewTicketText: {
    fontSize: 13,
    fontWeight: '800',
  },
  mobileChargeCtaBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  mobileChargeCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  topActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  mobileSwitchBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  mobileTab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  mobileTabText: {
    fontSize: 14,
    fontWeight: '700',
  },
  workspace: {
    flex: 1,
    flexDirection: 'row',
  },
  catalogPane: {
    flex: 3,
  },
  catalogToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  categoryDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: 190,
  },
  categoryDropdownText: {
    fontSize: 14,
    fontWeight: '700',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  iconToggleBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editLayoutBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  editBannerLeft: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  pageNameInlineInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 13,
    fontWeight: '700',
    minWidth: 120,
  },
  editHintText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  deletePageMiniBtn: {
    padding: 8,
    borderRadius: 8,
  },
  productsScroll: {
    padding: GRID_PADDING,
    flexGrow: 1,
  },
  productGridRows: {
    gap: GRID_GAP,
  },
  productGridRow: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },
  draggingRow: {
    zIndex: 50,
    elevation: 10,
  },
  emptyGapCell: {
    flex: 1,
    aspectRatio: 1.06,
  },
  editableEmptyCell: {
    flex: 1,
    aspectRatio: 1.06,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dropHintText: {
    fontSize: 11,
    fontWeight: '700',
  },
  editableTileWrap: {
    flex: 1,
    position: 'relative',
  },
  clearSlotBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  movingRing: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 10,
    borderWidth: 3,
    backgroundColor: 'rgba(15, 76, 92, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  movingPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  movingPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  productList: {
    gap: 8,
  },
  emptyCatalog: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCatalogTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  ticketPane: {
    flex: 2,
    borderLeftWidth: 1,
  },
  ticketHeader: {
    padding: 14,
    gap: 10,
    borderBottomWidth: 1,
  },
  ticketTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  ticketTitleLeft: {
    flex: 1,
    gap: 2,
  },
  ticketTitleInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ticketTitle: {
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  folioPill: {
    fontSize: 12,
    fontWeight: '700',
  },
  ticketBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  customerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  customerChipText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  noteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  noteChipText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  ticketHeaderBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  smallIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactSelectorsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  compactSelectText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  tableBadgeBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  tableBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  mobileSeatBar: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  seatStripScroll: {
    flexGrow: 0,
  },
  seatStripContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seatStripLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginRight: 2,
  },
  seatMiniChip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 7,
    borderWidth: 1,
  },
  seatMiniText: {
    fontSize: 12,
    fontWeight: '800',
  },
  seatAddChip: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateGroup: {
    gap: 0,
  },
  plateDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  plateDividerText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  plateDividerCount: {
    fontSize: 11,
    fontWeight: '700',
  },
  pickupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  semaphoreBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  semaphoreStepBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  semaphoreStepDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  semaphoreStepText: {
    fontSize: 11,
    fontWeight: '800',
  },
  pickupLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickupText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pickupAction: {
    fontSize: 12,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  ticketItemsList: {
    paddingVertical: 4,
    flexGrow: 1,
  },
  emptyTicket: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTicketTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyTicketBody: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 270,
  },
  lineCard: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    gap: 4,
  },
  voidedCard: {
    opacity: 0.55,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  lineTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  lineMain: {
    flex: 1,
    gap: 3,
  },
  lineName: {
    fontSize: 15,
    fontWeight: '700',
  },
  lineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  lineStatusTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  discountTag: {
    fontSize: 11,
    fontWeight: '800',
  },
  allergyPill: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  lineRightCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  linePrice: {
    fontSize: 15,
    fontWeight: '800',
  },
  unitBreakdownText: {
    fontSize: 12,
    fontWeight: '600',
  },
  lineControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 10,
  },
  counterControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  counterBtn: {
    width: 32,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterQty: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
  },
  lineQuickAction: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  lineQuickActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  comboDeleteText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modsText: {
    fontSize: 12,
  },
  comboChildrenBox: {
    paddingLeft: 10,
    borderLeftWidth: 2,
    gap: 4,
  },
  comboChildRow: {
    gap: 1,
  },
  comboChildName: {
    fontSize: 13,
    fontWeight: '600',
  },
  comboChildMods: {
    fontSize: 12,
  },
  noteText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  ticketFooter: {
    padding: 14,
    borderTopWidth: 1,
    gap: 12,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  taxBreakdownLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  taxBreakdownValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  totalAmount: {
    fontSize: 24,
    fontWeight: '800',
  },
  footerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  leftPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  leftPrimaryText: {
    fontSize: 14,
    fontWeight: '800',
  },
  chargeBtn: {
    flex: 1.15,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chargeBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.42,
  },
  dialogInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  mobileBottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  mobileTicketBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
  },
  mobileTicketBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  mobileChargeBtn: {
    flex: 1.1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 11,
  },
  mobileChargeBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  flyingChip: {
    position: 'absolute',
    top: 0,
    left: 0,
    minWidth: 42,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 80,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  flyingChipText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  toastAnchor: {
    position: 'absolute',
    bottom: 84,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    maxWidth: 420,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  shiftOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  shiftCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    padding: 22,
    gap: 14,
    alignItems: 'center',
  },
  shiftIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shiftCardTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  shiftCardSub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  shiftChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
  },
  shiftChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  shiftChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  shiftInputWrap: {
    width: '100%',
    gap: 5,
  },
  shiftInputLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  shiftAmountInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  shiftPrimaryBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  shiftPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  shiftSkipBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  shiftSkipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  croquisTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  croquisTriggerText: {
    fontSize: 12,
    fontWeight: '800',
  },
  flexGrowBtn: {
    flex: 1.4,
  },
  backToTablesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  backToTablesText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  courseStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
  },
  heldCoursesCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 9,
    gap: 7,
  },
  heldCoursesTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heldCoursesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fireCourseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fireCourseText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  courseMiniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
  },
  courseMiniBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  mobilePaneTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  mobilePaneTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  mobilePaneTabText: {
    fontSize: 14,
    fontWeight: '800',
  },
  mobileTabReadyPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  mobileTabReadyText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
