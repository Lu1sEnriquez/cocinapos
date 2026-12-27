import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Globe,
  History,
  ImagePlus,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Map as MapIcon,
  Monitor,
  Moon,
  Package,
  Palette,
  Percent,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Store,
  Sun,
  Trash2,
  Utensils,
  Wifi,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DeviceMode, PosViewMode } from '@/data/device-config/schemas';
import {
  canExportOrRestoreBackup,
  canRolePerformAction,
  resolveStationStaffId,
} from '@/domain/auth/pinAuth';
import { DEFAULT_THERMAL_LOGO_OPTIONS } from '@/domain/printing/thermalLogo';
import {
  buildNextTableName,
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
} from '@/domain/tables/floorMap';
import type { KdsMode } from '@/domain/types';
import {
  formatScheduleSummary,
  mergeOnlineMenuSchedule,
  type OnlineMenuSchedule,
} from '@/domain/online-menu/onlineMenu';
import { AppUpdatesCard } from '@/features/admin/AppUpdatesCard';
import { KdsScreensPanel } from '@/features/admin/KdsScreensPanel';
import { LanSyncPanel } from '@/features/admin/LanSyncPanel';
import { OnlineMenuPanel } from '@/features/admin/OnlineMenuPanel';
import { StoreScheduleEditor } from '@/features/admin/StoreScheduleEditor';
import { OrderAndPaymentConfigPanel } from '@/features/admin/OrderAndPaymentConfigPanel';
import { PrintersPanel } from '@/features/admin/PrintersPanel';
import {
  buildReceiptDraftFromProfile,
  ReceiptConfigPanel,
  type ReceiptDraft,
} from '@/features/admin/ReceiptConfigPanel';
import { StationsManagerPanel } from '@/features/admin/StationsManagerPanel';
import { TaxChargesPanel } from '@/features/admin/TaxChargesPanel';
import { TeamPinPanel } from '@/features/admin/TeamPinPanel';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { FloorMapEditorModal } from '@/features/tables/FloorMapEditorModal';
import { TableEditorModal } from '@/features/tables/TableEditorModal';
import {
  DEFAULT_POS_LAYOUT_PREFS,
  usePosStore,
  type ModifierControlStyle,
  type PosLayoutPrefs,
  type PosOperationMode,
  type TileBorderRadiusPreset,
  type TileVisualStyle,
} from '@/store/usePosStore';
import { showAppAlert } from '@/ui/AppAlertHost';
import {
  BRAND_PALETTE_LIST,
  createAppTheme,
  type BrandThemeId,
  type ColorSchemeMode,
} from '@/ui/theme';
import { useAppTheme } from '@/ui/useAppTheme';
import { pickImageAsDataUri } from '@/utils/imagePicker';
import { playPosSound } from '@/utils/posSounds';

type StoreConfigTab =
  | 'STORE'
  | 'ONLINE_MENU'
  | 'RECEIPT'
  | 'CHANNELS'
  | 'TAX_CHARGES'
  | 'TABLES'
  | 'PRINTERS'
  | 'PRINTER_GROUPS'
  | 'KDS_SCREENS'
  | 'LAN'
  | 'APPEARANCE'
  | 'GENERAL'
  | 'TEAM';

const VALID_TABS: readonly StoreConfigTab[] = [
  'STORE',
  'ONLINE_MENU',
  'RECEIPT',
  'CHANNELS',
  'TAX_CHARGES',
  'TABLES',
  'PRINTERS',
  'PRINTER_GROUPS',
  'KDS_SCREENS',
  'LAN',
  'APPEARANCE',
  'GENERAL',
  'TEAM',
];

function confirmAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void
): void {
  showAppAlert({
    title,
    message,
    buttons: [
      { text: 'Cancelar', style: 'cancel' },
      { text: confirmLabel, style: 'destructive', onPress: onConfirm },
    ],
  });
}

function StoreSettingsContent({ initialTab }: { initialTab: StoreConfigTab | null }) {
  const systemScheme = useColorScheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;
  const {
    catalog,
    brandThemeId,
    colorSchemeMode,
    showProductImages,
    posViewMode,
    kdsMode,
    storeProfile,
    onlineMenuConfig,
    posLayoutPrefs,
    staffMembers,
    activeStaffId,
    lockedDeviceMode,
    pinSecurity,
    lanConfig,
    lanConnectionState,
    lanLastError,
    lanPendingCount,
    lastSyncedAt,
    nativeHostSupported,
    nativeHostRunning,
    nativeHostIp,
    nativeHostClientsCount,
    nativeHostError,
    connectedDevices,
    kdsStationAssignments,
    taxChargeRules,
    floorRooms,
    printers,
    autoPrintKitchenOnSend,
    setBrandTheme,
    setColorSchemeMode,
    setShowProductImages,
    setPosViewMode,
    setKdsMode,
    updateStoreProfile,
    updateOnlineMenuConfig,
    publishOnlineMenu,
    updatePosLayoutPrefs,
    updatePinSecurity,
    updateLanConfig,
    setNetworkRole,
    waitForLanConnection,
    setKdsStationAssignment,
    reconnectLanHub,
    triggerManualSync,
    exportStoreBackup,
    importStoreBackup,
    unlinkAndWipeClientDevice,
    setActiveStaff,
    setAutoPrintKitchenOnSend,
    addPrinter,
    updatePrinter,
    deletePrinter,
    discoverLanPrinters,
    listBluetoothPrinters,
    testPrinter,
    testPrinterDraft,
    addStation,
    updateStation,
    deleteStation,
    assignProductsToStation,
    resetCatalogToDefaultSeed,
    resetPosTour,
    reopenOnboarding,
    addStaffMember,
    updateStaffMember,
    addTable,
    updateTable,
    moveTableOnFloor,
    resizeTableOnFloor,
    rotateTableOnFloor,
    moveTableOnCanvas,
    resizeTableOnCanvas,
    rotateTableOnCanvas,
    setTableRotation,
    duplicateTableOnFloor,
    addFloorRoom,
    renameFloorRoom,
    updateFloorRoomAppearance,
    expandFloorRoomCanvas,
    deleteFloorRoom,
    addFloorElement,
    duplicateFloorElement,
    updateFloorElement,
    moveFloorElement,
    resizeFloorElement,
    rotateFloorElement,
    moveFloorElementOnCanvas,
    resizeFloorElementOnCanvas,
    rotateFloorElementOnCanvas,
    setFloorElementRotation,
    deleteFloorElement,
    moveTableOrder,
    deleteTable,
    addDiningOption,
    updateDiningOption,
    deleteDiningOption,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    addTaxChargeRule,
    updateTaxChargeRule,
    deleteTaxChargeRule,
  } = usePosStore();

  const [selectedSection, setSelectedSection] = useState<StoreConfigTab | null>(
    initialTab
  );
  const [toast, setToast] = useState<string | null>(null);
  const activeTab: StoreConfigTab = selectedSection ?? 'STORE';

  // STORE draft state (single source of truth shared with Web Menu & Receipts)
  const [logoUrlDraft, setLogoUrlDraft] = useState<string | null>(storeProfile.logoUrl);
  const [orgInput, setOrgInput] = useState(storeProfile.organizationName);
  const [storeInput, setStoreInput] = useState(storeProfile.storeName);
  const [phoneInput, setPhoneInput] = useState(storeProfile.phone);
  const [addressInput, setAddressInput] = useState(storeProfile.address);
  const [scheduleDraft, setScheduleDraft] = useState<OnlineMenuSchedule>(() =>
    mergeOnlineMenuSchedule(onlineMenuConfig.schedule)
  );
  const [googleReviewsInput, setGoogleReviewsInput] = useState(
    onlineMenuConfig.googleReviewsUrl
  );
  const [instagramInput, setInstagramInput] = useState(
    onlineMenuConfig.instagramUrl ?? ''
  );
  const [facebookInput, setFacebookInput] = useState(
    onlineMenuConfig.facebookUrl ?? ''
  );
  const [tiktokInput, setTiktokInput] = useState(onlineMenuConfig.tiktokUrl ?? '');

  // RECEIPT draft state
  const [draftReceipt, setDraftReceipt] = useState<ReceiptDraft>(() =>
    buildReceiptDraftFromProfile(storeProfile)
  );

  // APPEARANCE, GENERAL & KDS draft state (prevents accidental live edits & LAN broadcasts)
  const [draftBrandTheme, setDraftBrandTheme] = useState<BrandThemeId>(brandThemeId);
  const [draftColorScheme, setDraftColorScheme] =
    useState<ColorSchemeMode>(colorSchemeMode);
  const [draftShowImages, setDraftShowImages] = useState<boolean>(showProductImages);
  const [draftPosViewMode, setDraftPosViewMode] = useState<PosViewMode>(posViewMode);
  const [draftKdsMode, setDraftKdsMode] = useState<KdsMode>(kdsMode);
  const [draftLayout, setDraftLayout] = useState<PosLayoutPrefs>(posLayoutPrefs);

  // Tables & floor-map modal state
  const [floorMapEditorOpen, setFloorMapEditorOpen] = useState(false);
  const [floorEditorInitialEdit, setFloorEditorInitialEdit] = useState(false);
  const [floorTargetRoomId, setFloorTargetRoomId] = useState<string | null>(null);
  const [floorSelectedTableId, setFloorSelectedTableId] = useState<string | null>(null);
  const [returnToFloorEditor, setReturnToFloorEditor] = useState(false);
  const [tableEditorOpen, setTableEditorOpen] = useState(false);
  const [editingTableId, setEditingTableId] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2300);
    return () => clearTimeout(t);
  }, [toast]);

  // Live theme preview strictly inside this Config screen while testing Appearance changes
  const previewIsDark =
    draftColorScheme === 'DARK' ||
    (draftColorScheme === 'SYSTEM' && systemScheme === 'dark');
  const previewTheme = useMemo(
    () => createAppTheme(draftBrandTheme, previewIsDark),
    [draftBrandTheme, previewIsDark]
  );
  const colors = previewTheme.colors;

  if (!catalog) return null;

  const savedSchedule = mergeOnlineMenuSchedule(onlineMenuConfig.schedule);
  const isStoreDirty =
    logoUrlDraft !== storeProfile.logoUrl ||
    orgInput.trim() !== storeProfile.organizationName.trim() ||
    storeInput.trim() !== storeProfile.storeName.trim() ||
    phoneInput.trim() !== storeProfile.phone.trim() ||
    addressInput.trim() !== storeProfile.address.trim() ||
    JSON.stringify(scheduleDraft) !== JSON.stringify(savedSchedule) ||
    googleReviewsInput.trim() !== onlineMenuConfig.googleReviewsUrl.trim() ||
    instagramInput.trim() !== (onlineMenuConfig.instagramUrl ?? '').trim() ||
    facebookInput.trim() !== (onlineMenuConfig.facebookUrl ?? '').trim() ||
    tiktokInput.trim() !== (onlineMenuConfig.tiktokUrl ?? '').trim();

  const savedReceipt = buildReceiptDraftFromProfile(storeProfile);
  const isReceiptDirty =
    draftReceipt.receiptHeader.trim() !== savedReceipt.receiptHeader.trim() ||
    draftReceipt.receiptFooter.trim() !== savedReceipt.receiptFooter.trim() ||
    draftReceipt.receiptShowLogo !== savedReceipt.receiptShowLogo ||
    draftReceipt.receiptShowStoreName !== savedReceipt.receiptShowStoreName ||
    draftReceipt.receiptShowAddress !== savedReceipt.receiptShowAddress ||
    draftReceipt.receiptShowPhone !== savedReceipt.receiptShowPhone ||
    draftReceipt.receiptShowOrderNotes !== savedReceipt.receiptShowOrderNotes ||
    draftReceipt.receiptShowOnlineMenuQr !== savedReceipt.receiptShowOnlineMenuQr ||
    draftReceipt.receiptQrMode !== savedReceipt.receiptQrMode ||
    draftReceipt.receiptOnlineMenuQrLabel.trim() !==
      savedReceipt.receiptOnlineMenuQrLabel.trim() ||
    draftReceipt.receiptBillingWhatsappPhone.trim() !==
      savedReceipt.receiptBillingWhatsappPhone.trim() ||
    draftReceipt.thermalLogoSourceUrl !== savedReceipt.thermalLogoSourceUrl ||
    draftReceipt.thermalLogoMode !== savedReceipt.thermalLogoMode ||
    draftReceipt.thermalLogoThreshold !== savedReceipt.thermalLogoThreshold ||
    draftReceipt.thermalLogoInvert !== savedReceipt.thermalLogoInvert ||
    draftReceipt.thermalLogoSize !== savedReceipt.thermalLogoSize ||
    (draftReceipt.thermalLogoRaster?.dataBase64 ?? null) !==
      (savedReceipt.thermalLogoRaster?.dataBase64 ?? null);

  const isAppearanceDirty =
    draftBrandTheme !== brandThemeId ||
    draftColorScheme !== colorSchemeMode ||
    draftShowImages !== showProductImages ||
    draftPosViewMode !== posViewMode ||
    draftLayout.tileStyle !== posLayoutPrefs.tileStyle ||
    draftLayout.tileRadius !== posLayoutPrefs.tileRadius ||
    draftLayout.tileBorderWidth !== posLayoutPrefs.tileBorderWidth ||
    draftLayout.modifierStyle !== posLayoutPrefs.modifierStyle ||
    draftLayout.mobileColumns !== posLayoutPrefs.mobileColumns ||
    draftLayout.tabletColumns !== posLayoutPrefs.tabletColumns ||
    draftLayout.showPriceOnGrid !== posLayoutPrefs.showPriceOnGrid;

  const isGeneralDirty =
    draftLayout.operationMode !== posLayoutPrefs.operationMode ||
    draftLayout.enableWaiterMode !== posLayoutPrefs.enableWaiterMode ||
    Boolean(draftLayout.allowWaiterCheckout) !== Boolean(posLayoutPrefs.allowWaiterCheckout) ||
    draftLayout.enableDeliveryBoard !== posLayoutPrefs.enableDeliveryBoard ||
    Boolean(draftLayout.enableOrderStatusSemaphore) !==
      Boolean(posLayoutPrefs.enableOrderStatusSemaphore) ||
    draftLayout.enableSeatSelection !== posLayoutPrefs.enableSeatSelection ||
    draftLayout.enableCardTips !== posLayoutPrefs.enableCardTips ||
    draftLayout.enableSounds !== posLayoutPrefs.enableSounds;

  const isKdsDirty =
    draftKdsMode !== kdsMode ||
    draftLayout.enableCourses !== posLayoutPrefs.enableCourses;

  const isDraftableTab =
    activeTab === 'STORE' ||
    activeTab === 'RECEIPT' ||
    activeTab === 'APPEARANCE' ||
    activeTab === 'GENERAL' ||
    activeTab === 'KDS_SCREENS';

  const hasUnsavedChanges =
    (activeTab === 'STORE' && isStoreDirty) ||
    (activeTab === 'RECEIPT' && isReceiptDirty) ||
    (activeTab === 'APPEARANCE' && isAppearanceDirty) ||
    (activeTab === 'GENERAL' && isGeneralDirty) ||
    (activeTab === 'KDS_SCREENS' && isKdsDirty);

  const patchDraftLayout = (patch: Partial<PosLayoutPrefs>) => {
    setDraftLayout((prev) => ({ ...prev, ...patch }));
  };

  const patchDraftReceipt = (patch: Partial<ReceiptDraft>) => {
    setDraftReceipt((prev) => ({ ...prev, ...patch }));
  };

  const resetAllDraftsToSaved = () => {
    setLogoUrlDraft(storeProfile.logoUrl);
    setOrgInput(storeProfile.organizationName);
    setStoreInput(storeProfile.storeName);
    setPhoneInput(storeProfile.phone);
    setAddressInput(storeProfile.address);
    setScheduleDraft(mergeOnlineMenuSchedule(onlineMenuConfig.schedule));
    setGoogleReviewsInput(onlineMenuConfig.googleReviewsUrl);
    setInstagramInput(onlineMenuConfig.instagramUrl ?? '');
    setFacebookInput(onlineMenuConfig.facebookUrl ?? '');
    setTiktokInput(onlineMenuConfig.tiktokUrl ?? '');
    setDraftReceipt(buildReceiptDraftFromProfile(storeProfile));
    setDraftBrandTheme(brandThemeId);
    setDraftColorScheme(colorSchemeMode);
    setDraftShowImages(showProductImages);
    setDraftPosViewMode(posViewMode);
    setDraftKdsMode(kdsMode);
    setDraftLayout(posLayoutPrefs);
  };

  const handleSaveActiveTab = () => {
    if (activeTab === 'STORE') {
      const nextOrg = orgInput.trim() || storeProfile.organizationName;
      const nextStore = storeInput.trim() || storeProfile.storeName;
      const mainLogoChanged = logoUrlDraft !== storeProfile.logoUrl;
      const clearCachedThermalLogo =
        mainLogoChanged && !storeProfile.thermalLogoSourceUrl;
      updateStoreProfile({
        logoUrl: logoUrlDraft,
        organizationName: nextOrg,
        storeName: nextStore,
        phone: phoneInput.trim(),
        address: addressInput.trim(),
        ...(clearCachedThermalLogo
          ? { thermalLogoPreviewUri: null, thermalLogoRaster: null }
          : {}),
      });
      updateOnlineMenuConfig({
        schedule: scheduleDraft,
        businessHours: scheduleDraft.enabled
          ? formatScheduleSummary(scheduleDraft)
          : '',
        googleReviewsUrl: googleReviewsInput.trim(),
        instagramUrl: instagramInput.trim(),
        facebookUrl: facebookInput.trim(),
        tiktokUrl: tiktokInput.trim(),
      });
      if (clearCachedThermalLogo) {
        patchDraftReceipt({ thermalLogoPreviewUri: null, thermalLogoRaster: null });
      }
      setOrgInput(nextOrg);
      setStoreInput(nextStore);
      setToast('Datos del negocio guardados');
      return;
    }
    if (activeTab === 'RECEIPT') {
      updateStoreProfile({
        receiptHeader: draftReceipt.receiptHeader.trim(),
        receiptFooter: draftReceipt.receiptFooter.trim(),
        receiptShowLogo: draftReceipt.receiptShowLogo,
        receiptShowStoreName: draftReceipt.receiptShowStoreName,
        receiptShowAddress: draftReceipt.receiptShowAddress,
        receiptShowPhone: draftReceipt.receiptShowPhone,
        receiptShowOrderNotes: draftReceipt.receiptShowOrderNotes,
        receiptShowOnlineMenuQr: draftReceipt.receiptShowOnlineMenuQr,
        receiptQrMode: draftReceipt.receiptQrMode,
        receiptOnlineMenuQrLabel:
          draftReceipt.receiptOnlineMenuQrLabel.trim(),
        receiptBillingWhatsappPhone:
          draftReceipt.receiptBillingWhatsappPhone.trim(),
        thermalLogoSourceUrl: draftReceipt.thermalLogoSourceUrl,
        thermalLogoMode: draftReceipt.thermalLogoMode,
        thermalLogoThreshold: draftReceipt.thermalLogoThreshold,
        thermalLogoInvert: draftReceipt.thermalLogoInvert,
        thermalLogoSize: draftReceipt.thermalLogoSize,
        thermalLogoPreviewUri: draftReceipt.thermalLogoPreviewUri,
        thermalLogoRaster: draftReceipt.thermalLogoRaster,
      });
      setToast('Configuración de recibo guardada');
      return;
    }
    if (activeTab === 'APPEARANCE') {
      setBrandTheme(draftBrandTheme);
      setColorSchemeMode(draftColorScheme);
      setShowProductImages(draftShowImages);
      setPosViewMode(draftPosViewMode);
      updatePosLayoutPrefs({
        tileStyle: draftLayout.tileStyle,
        tileRadius: draftLayout.tileRadius,
        tileBorderWidth: draftLayout.tileBorderWidth,
        modifierStyle: draftLayout.modifierStyle,
        mobileColumns: draftLayout.mobileColumns,
        tabletColumns: draftLayout.tabletColumns,
        showPriceOnGrid: draftLayout.showPriceOnGrid,
      });
      setToast('Apariencia guardada');
      return;
    }
    if (activeTab === 'GENERAL') {
      updatePosLayoutPrefs({
        operationMode: draftLayout.operationMode,
        enableWaiterMode: draftLayout.enableWaiterMode,
        allowWaiterCheckout: Boolean(draftLayout.allowWaiterCheckout),
        enableDeliveryBoard: draftLayout.enableDeliveryBoard,
        enableOrderStatusSemaphore: Boolean(draftLayout.enableOrderStatusSemaphore),
        enableSeatSelection: draftLayout.enableSeatSelection,
        enableCardTips: draftLayout.enableCardTips,
        enableSounds: draftLayout.enableSounds,
      });
      setToast('Configuración general guardada');
      return;
    }
    if (activeTab === 'KDS_SCREENS') {
      setKdsMode(draftKdsMode);
      updatePosLayoutPrefs({ enableCourses: draftLayout.enableCourses });
      setToast('Configuración de cocina (KDS) guardada');
    }
  };

  const handleDiscardActiveTab = () => {
    resetAllDraftsToSaved();
    setToast('Cambios descartados');
  };

  const handleResetAppearance = () => {
    confirmAction(
      'Restablecer apariencia',
      'Se cargarán los colores, tema, bordes y columnas predeterminados. Toca "Guardar cambios" para aplicarlos.',
      'Restablecer',
      () => {
        setDraftBrandTheme('PETROL');
        setDraftColorScheme('SYSTEM');
        setDraftShowImages(true);
        setDraftPosViewMode('GRID');
        patchDraftLayout({
          tileStyle: DEFAULT_POS_LAYOUT_PREFS.tileStyle,
          tileRadius: DEFAULT_POS_LAYOUT_PREFS.tileRadius,
          tileBorderWidth: DEFAULT_POS_LAYOUT_PREFS.tileBorderWidth,
          modifierStyle: DEFAULT_POS_LAYOUT_PREFS.modifierStyle,
          mobileColumns: DEFAULT_POS_LAYOUT_PREFS.mobileColumns,
          tabletColumns: DEFAULT_POS_LAYOUT_PREFS.tabletColumns,
          showPriceOnGrid: DEFAULT_POS_LAYOUT_PREFS.showPriceOnGrid,
        });
        setToast('Valores predeterminados cargados (sin guardar)');
      }
    );
  };

  const handleResetGeneral = () => {
    confirmAction(
      'Restablecer configuración general',
      'Se restaurarán el modo de operación, vistas visibles, propinas y sonidos predeterminados. Toca "Guardar cambios" para aplicarlos.',
      'Restablecer',
      () => {
        patchDraftLayout({
          operationMode: DEFAULT_POS_LAYOUT_PREFS.operationMode,
          enableWaiterMode: DEFAULT_POS_LAYOUT_PREFS.enableWaiterMode,
          allowWaiterCheckout: DEFAULT_POS_LAYOUT_PREFS.allowWaiterCheckout,
          enableDeliveryBoard: DEFAULT_POS_LAYOUT_PREFS.enableDeliveryBoard,
          enableOrderStatusSemaphore:
            DEFAULT_POS_LAYOUT_PREFS.enableOrderStatusSemaphore,
          enableSeatSelection: DEFAULT_POS_LAYOUT_PREFS.enableSeatSelection,
          enableCardTips: DEFAULT_POS_LAYOUT_PREFS.enableCardTips,
          enableSounds: DEFAULT_POS_LAYOUT_PREFS.enableSounds,
        });
        setToast('Valores predeterminados cargados (sin guardar)');
      }
    );
  };

  const handleResetKds = () => {
    confirmAction(
      'Restablecer cocina (KDS)',
      'Se restaurará el modo 1 toque y se ocultarán los tiempos T1/T2/T3. Toca "Guardar cambios" para aplicarlos.',
      'Restablecer',
      () => {
        setDraftKdsMode('ONE_TAP');
        patchDraftLayout({ enableCourses: DEFAULT_POS_LAYOUT_PREFS.enableCourses });
        setToast('Valores predeterminados cargados (sin guardar)');
      }
    );
  };

  const handleResetReceipt = () => {
    confirmAction(
      'Restablecer recibo por defecto',
      'Se restaurarán el encabezado, pie, visibilidad y ajustes del logo térmico. Toca "Guardar cambios" para aplicarlos.',
      'Restablecer',
      () => {
        setDraftReceipt({
          receiptHeader: '',
          receiptFooter: '¡Gracias por su preferencia!',
          receiptShowLogo: true,
          receiptShowStoreName: true,
          receiptShowAddress: true,
          receiptShowPhone: true,
          receiptShowOrderNotes: false,
          receiptShowOnlineMenuQr: false,
          receiptQrMode: 'ONLINE_MENU',
          receiptOnlineMenuQrLabel: 'Escanea para ver el menú y pedir por WhatsApp',
          receiptBillingWhatsappPhone: '',
          thermalLogoSourceUrl: null,
          thermalLogoMode: DEFAULT_THERMAL_LOGO_OPTIONS.mode,
          thermalLogoThreshold: DEFAULT_THERMAL_LOGO_OPTIONS.threshold,
          thermalLogoInvert: DEFAULT_THERMAL_LOGO_OPTIONS.invert,
          thermalLogoSize: DEFAULT_THERMAL_LOGO_OPTIONS.size,
          thermalLogoPreviewUri: null,
          thermalLogoRaster: null,
        });
        setToast('Valores predeterminados cargados (sin guardar)');
      }
    );
  };

  const guardUnsavedNavigation = (proceed: () => void) => {
    if (!hasUnsavedChanges) {
      proceed();
      return;
    }
    confirmAction(
      'Cambios sin guardar',
      'Tienes cambios pendientes en esta sección. ¿Deseas descartarlos y salir?',
      'Descartar',
      () => {
        resetAllDraftsToSaved();
        proceed();
      }
    );
  };

  const activeStaff =
    staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;

  const canManageBackup = canExportOrRestoreBackup(
    activeStaff?.role,
    lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE')
  );

  const backStationMeta: { href: Href; label: string; mode: DeviceMode } =
    lockedDeviceMode === 'WAITER'
      ? { href: '/waiter', label: 'Mesero', mode: 'WAITER' }
      : lockedDeviceMode === 'KDS'
        ? { href: '/kds', label: 'Cocina', mode: 'KDS' }
        : lockedDeviceMode === 'DELIVERY'
          ? { href: '/delivery', label: 'Entrega', mode: 'DELIVERY' }
          : { href: '/pos', label: 'Ventas', mode: 'POS' };

  const handleGoBack = () => {
    if (
      pinSecurity.pinLockEnabled &&
      pinSecurity.lockDeviceMode &&
      backStationMeta.mode !== 'POS'
    ) {
      const nextStaffId = resolveStationStaffId({
        deviceMode: backStationMeta.mode,
        staff: staffMembers,
        currentStaffId: activeStaffId,
      });
      setActiveStaff(nextStaffId);
    }
    router.replace(backStationMeta.href);
  };

  const handleUploadLogo = async () => {
    try {
      const uri = await pickImageAsDataUri([1, 1]);
      if (uri) {
        setLogoUrlDraft(uri);
        setToast('Logotipo cargado — toca Guardar cambios');
      }
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'No se pudo cargar el logotipo.'
      );
    }
  };

  const kdsConfiguredCount = Array.from(
    new Set([
      'K1',
      ...Object.keys(kdsStationAssignments),
      ...connectedDevices.filter((d) => d.role === 'KDS').map((d) => d.deviceCode),
    ])
  ).length;

  interface SectionItem {
    id: StoreConfigTab;
    title: string;
    subtitle: string;
    icon: typeof Store;
    badge?: string;
    badgeTone?: 'success' | 'neutral';
  }

  const sectionGroups: { label: string; items: SectionItem[] }[] = [
    {
      label: 'NEGOCIO Y VENTAS',
      items: [
        {
          id: 'STORE',
          title: 'Negocio y contacto',
          subtitle: 'Logo, datos, WhatsApp, horarios y redes (usados en Web y Recibos)',
          icon: Store,
          badge: storeProfile.logoUrl ? 'Con logo' : undefined,
          badgeTone: 'success',
        },
        {
          id: 'ONLINE_MENU',
          title: 'Menú Web y QR',
          subtitle: 'Enlace web, estilo, promos, QR de mesas y publicación',
          icon: Globe,
          badge: onlineMenuConfig.lastPublishedAt ? 'Publicado' : undefined,
          badgeTone: 'success',
        },
        {
          id: 'RECEIPT',
          title: 'Recibo y ticket',
          subtitle: 'Encabezado, pie, datos visibles y logo térmico B/N',
          icon: Receipt,
          badge: storeProfile.thermalLogoRaster
            ? 'Logo B/N'
            : storeProfile.receiptHeader?.trim()
              ? 'Personalizado'
              : undefined,
          badgeTone: storeProfile.thermalLogoRaster ? 'success' : 'neutral',
        },
        {
          id: 'CHANNELS',
          title: 'Tipos de pedido y pagos',
          subtitle: 'Canales (DiDi, Uber, En línea) y formas de pago',
          icon: CreditCard,
          badge: `${catalog.diningOptions.filter((d) => d.isActive !== false).length} canales`,
          badgeTone: 'neutral',
        },
        {
          id: 'TAX_CHARGES',
          title: 'Impuestos y cargos',
          subtitle: 'IVA, servicio o comisiones por categoría, artículo o pago',
          icon: Percent,
          badge:
            taxChargeRules.filter((r) => r.isActive).length > 0
              ? `${taxChargeRules.filter((r) => r.isActive).length} act.`
              : undefined,
          badgeTone: 'success',
        },
        {
          id: 'TABLES',
          title: 'Mesas y croquis',
          subtitle: 'Edita salas, formas y acomodo directo en el croquis',
          icon: Utensils,
          badge: `${catalog.tables.length} mesas`,
          badgeTone: 'neutral',
        },
      ],
    },
    {
      label: 'HARDWARE Y CONEXIÓN',
      items: [
        {
          id: 'PRINTERS',
          title: 'Impresoras',
          subtitle: 'Tiqueteras térmicas Wi-Fi / Bluetooth y cajón de dinero',
          icon: Printer,
          badge: printers.length > 0 ? `${printers.length}` : undefined,
          badgeTone: 'neutral',
        },
        {
          id: 'PRINTER_GROUPS',
          title: 'Grupos de impresora',
          subtitle: 'Estaciones (Plancha, Barra...) y sus categorías o artículos',
          icon: Layers,
          badge: `${catalog.stations.length}`,
          badgeTone: 'neutral',
        },
        {
          id: 'KDS_SCREENS',
          title: 'Pantallas de cocina (KDS)',
          subtitle: 'Asignación por grupo, modo 1 toque y tiempos T1/T2/T3',
          icon: Monitor,
          badge: `${kdsConfiguredCount} KDS`,
          badgeTone: 'neutral',
        },
        {
          id: 'LAN',
          title: 'Dispositivos y red local',
          subtitle: 'Anfitrión por QR, unir meseros/cocina y equipos en línea',
          icon: Wifi,
          badge: nativeHostRunning
            ? 'Anfitrión'
            : lanConnectionState === 'CONNECTED'
              ? 'Conectada'
              : 'Solo local',
          badgeTone:
            nativeHostRunning || lanConnectionState === 'CONNECTED'
              ? 'success'
              : 'neutral',
        },
      ],
    },
    {
      label: 'PERSONALIZACIÓN',
      items: [
        {
          id: 'APPEARANCE',
          title: 'Apariencia',
          subtitle: 'Tema claro/oscuro, color de marca, tarjetas y columnas',
          icon: Palette,
          badge:
            colorSchemeMode === 'SYSTEM'
              ? 'Auto'
              : colorSchemeMode === 'DARK'
                ? 'Oscuro'
                : 'Claro',
          badgeTone: 'neutral',
        },
        {
          id: 'GENERAL',
          title: 'General del TPV',
          subtitle: 'Modo rápido/restaurante, vistas, platos, propinas y sonidos',
          icon: SlidersHorizontal,
          badge:
            posLayoutPrefs.operationMode === 'BASIC_POS' ? 'Básico' : 'Restaurante',
          badgeTone: 'neutral',
        },
      ],
    },
    {
      label: 'SEGURIDAD',
      items: [
        {
          id: 'TEAM',
          title: 'Equipo y PIN',
          subtitle: 'Usuarios, roles y candado por PIN',
          icon: Lock,
          badge: pinSecurity.pinLockEnabled ? 'PIN activo' : 'Libre',
          badgeTone: pinSecurity.pinLockEnabled ? 'success' : 'neutral',
        },
      ],
    },
  ];

  const allSections = sectionGroups.flatMap((g) => g.items);
  const activeSectionMeta =
    allSections.find((s) => s.id === activeTab) ?? allSections[0];
  const showingMobileMenu = !isWide && selectedSection === null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable
          onPress={() => {
            if (!isWide && selectedSection !== null) {
              guardUnsavedNavigation(() => setSelectedSection(null));
              return;
            }
            guardUnsavedNavigation(handleGoBack);
          }}
          style={styles.backBtn}
          hitSlop={8}>
          <ArrowLeft size={18} color="#FFFFFF" />
          <Text style={styles.backText}>
            {!isWide && selectedSection !== null
              ? 'Configuración'
              : backStationMeta.label}
          </Text>
        </Pressable>

        <Text style={styles.topTitle} numberOfLines={1}>
          {showingMobileMenu
            ? 'Configuración'
            : isWide
              ? 'Configuración'
              : activeSectionMeta.title}
        </Text>

        {!showingMobileMenu && hasUnsavedChanges ? (
          <View
            style={[
              styles.savedStatusChip,
              { backgroundColor: 'rgba(251, 191, 36, 0.28)' },
            ]}>
            <Text style={[styles.savedStatusText, { color: '#FEF3C7' }]}>
              Sin guardar
            </Text>
          </View>
        ) : !showingMobileMenu && isDraftableTab ? (
          <View style={styles.savedStatusChip}>
            <Check size={13} color="#4ADE80" />
            <Text style={styles.savedStatusText}>Guardado</Text>
          </View>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      {showingMobileMenu ? (
        <ScrollView contentContainerStyle={styles.menuHubContent}>
          {sectionGroups.map((group) => (
            <View key={group.label} style={styles.menuGroupBlock}>
              <Text style={[styles.menuGroupLabel, { color: colors.inkMuted }]}>
                {group.label}
              </Text>

              <View
                style={[
                  styles.menuCardGroup,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                {group.items.map((sec, idx) => {
                  const Icon = sec.icon;
                  return (
                    <Pressable
                      key={sec.id}
                      onPress={() => setSelectedSection(sec.id)}
                      style={({ pressed }) => [
                        styles.menuHubRow,
                        idx > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: colors.border,
                        },
                        pressed && { backgroundColor: colors.surfaceSubtle },
                      ]}>
                      <View
                        style={[
                          styles.menuIconWrap,
                          { backgroundColor: colors.primarySoft },
                        ]}>
                        <Icon size={19} color={colors.primary} />
                      </View>
                      <View style={styles.menuRowTextCol}>
                        <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                          {sec.title}
                        </Text>
                        <Text
                          style={[styles.menuRowSub, { color: colors.inkSecondary }]}
                          numberOfLines={2}>
                          {sec.subtitle}
                        </Text>
                      </View>
                      {sec.badge ? (
                        <View
                          style={[
                            styles.menuBadge,
                            {
                              backgroundColor:
                                sec.badgeTone === 'success'
                                  ? colors.successSoft
                                  : colors.surfaceMuted,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.menuBadgeText,
                              {
                                color:
                                  sec.badgeTone === 'success'
                                    ? colors.success
                                    : colors.inkSecondary,
                              },
                            ]}>
                            {sec.badge}
                          </Text>
                        </View>
                      ) : null}
                      <ChevronRight size={16} color={colors.inkMuted} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          <Text style={[styles.menuGroupLabel, { color: colors.inkMuted }]}>
            ACCESOS DIRECTOS
          </Text>

          <View
            style={[
              styles.menuCardGroup,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Pressable
              onPress={() => router.push('/items')}
              style={({ pressed }) => [
                styles.menuHubRow,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: colors.primarySoft },
                ]}>
                <Package size={19} color={colors.primary} />
              </View>
              <View style={styles.menuRowTextCol}>
                <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                  Artículos y combos
                </Text>
                <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]}>
                  Productos, precios, categorías, modificadores y combos
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => router.push('/reports' as Href)}
              style={({ pressed }) => [
                styles.menuHubRow,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                },
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: colors.primarySoft },
                ]}>
                <History size={19} color={colors.primary} />
              </View>
              <View style={styles.menuRowTextCol}>
                <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                  Reportes de ventas
                </Text>
                <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]}>
                  Ventas diarias, métodos de pago y productos más vendidos
                </Text>
              </View>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.adminBodyRow}>
          {isWide ? (
            <ScrollView
              style={[
                styles.desktopRail,
                {
                  backgroundColor: colors.surface,
                  borderRightColor: colors.border,
                },
              ]}
              contentContainerStyle={styles.desktopRailContent}>
              {sectionGroups.map((group, gIdx) => (
                <View key={group.label} style={gIdx > 0 && styles.railGroupSpacer}>
                  <Text style={[styles.menuGroupLabel, { color: colors.inkMuted }]}>
                    {group.label}
                  </Text>
                  {group.items.map((sec) => {
                    const Icon = sec.icon;
                    const active = activeTab === sec.id;
                    return (
                      <Pressable
                        key={sec.id}
                        onPress={() =>
                          guardUnsavedNavigation(() => setSelectedSection(sec.id))
                        }
                        style={[
                          styles.railItem,
                          active && { backgroundColor: colors.primarySoft },
                        ]}>
                        <Icon
                          size={17}
                          color={active ? colors.primary : colors.inkSecondary}
                        />
                        <Text
                          style={[
                            styles.railItemText,
                            { color: active ? colors.primary : colors.ink },
                          ]}
                          numberOfLines={1}>
                          {sec.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}

              <View
                style={[styles.railDivider, { backgroundColor: colors.border }]}
              />

              <Pressable
                onPress={() => guardUnsavedNavigation(() => router.push('/items'))}
                style={styles.railItem}>
                <Package size={17} color={colors.inkSecondary} />
                <Text style={[styles.railItemText, { color: colors.ink }]}>
                  Artículos y combos
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  guardUnsavedNavigation(() => router.push('/reports' as Href))
                }
                style={styles.railItem}>
                <History size={17} color={colors.inkSecondary} />
                <Text style={[styles.railItemText, { color: colors.ink }]}>
                  Reportes de ventas
                </Text>
              </Pressable>
            </ScrollView>
          ) : null}

          <View style={styles.detailCol}>
          <ScrollView
            style={styles.detailScroll}
            contentContainerStyle={[
              styles.content,
              hasUnsavedChanges && styles.contentWithSaveBar,
            ]}>
        {activeTab === 'STORE' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Logotipo e información del negocio
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Aparece en el menú lateral, encabezados y tickets/recibos del cliente.
              </Text>

              <View style={styles.logoUploadRow}>
                <View
                  style={[
                    styles.logoPreview,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primaryBorder,
                    },
                  ]}>
                  {logoUrlDraft ? (
                    <Image
                      source={{ uri: logoUrlDraft }}
                      style={styles.fillImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Store size={28} color={colors.primary} />
                  )}
                </View>

                <View style={styles.logoActions}>
                  <Pressable
                    onPress={() => void handleUploadLogo()}
                    style={[
                      styles.uploadBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primaryBorder,
                      },
                    ]}>
                    <ImagePlus size={15} color={colors.primary} />
                    <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                      Subir logotipo
                    </Text>
                  </Pressable>

                  {logoUrlDraft ? (
                    <Pressable
                      onPress={() => {
                        setLogoUrlDraft(null);
                        setToast('Logotipo quitado — toca Guardar cambios');
                      }}
                      style={[
                        styles.outlineBtn,
                        { borderColor: colors.borderStrong },
                      ]}>
                      <Text style={[styles.outlineBtnText, { color: colors.danger }]}>
                        Quitar logo
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Nombre del negocio
                </Text>
                <TextInput
                  value={orgInput}
                  onChangeText={setOrgInput}
                  placeholder="Ej. Taquería El Buen Sabor"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Nombre de sucursal
                </Text>
                <TextInput
                  value={storeInput}
                  onChangeText={setStoreInput}
                  placeholder="Ej. Sucursal Centro"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Teléfono / WhatsApp de la tienda
                </Text>
                <TextInput
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  placeholder="Ej. 662-123-4567"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="phone-pad"
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Dirección
                </Text>
                <TextInput
                  value={addressInput}
                  onChangeText={setAddressInput}
                  placeholder="Ej. Blvd. Kino #340, Hermosillo"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>
            </View>

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Horarios, reseñas y redes
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Se muestran automáticamente en tu Menú Web y pueden usarse como QR en
                tus recibos sin capturarlos dos veces.
              </Text>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Horarios de atención (selector estricto)
                </Text>
                <StoreScheduleEditor
                  value={scheduleDraft}
                  onChange={setScheduleDraft}
                  showWebOrderControls={false}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Enlace de reseñas en Google Maps (opcional)
                </Text>
                <TextInput
                  value={googleReviewsInput}
                  onChangeText={setGoogleReviewsInput}
                  placeholder="https://g.page/r/.../review"
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Redes sociales (escribe @usuario o enlace)
                </Text>
                <TextInput
                  value={instagramInput}
                  onChangeText={setInstagramInput}
                  placeholder="Instagram: @tunegocio"
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
                <TextInput
                  value={facebookInput}
                  onChangeText={setFacebookInput}
                  placeholder="Facebook: tunegocio"
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
                <TextInput
                  value={tiktokInput}
                  onChangeText={setTiktokInput}
                  placeholder="TikTok: @tunegocio"
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>
            </View>
          </View>
        ) : null}

        {activeTab === 'ONLINE_MENU' ? (
          <OnlineMenuPanel
            config={onlineMenuConfig}
            catalog={catalog}
            storeProfile={storeProfile}
            tables={catalog.tables}
            localDeviceIp={nativeHostIp}
            onSaveConfig={updateOnlineMenuConfig}
            onOpenStoreInfo={() =>
              guardUnsavedNavigation(() => setSelectedSection('STORE'))
            }
            onPublish={publishOnlineMenu}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'RECEIPT' ? (
          <ReceiptConfigPanel
            storeProfile={storeProfile}
            onlineMenuConfig={onlineMenuConfig}
            storeId={catalog.storeId}
            defaultPaperWidthMm={posLayoutPrefs.thermalPaperWidth}
            draft={draftReceipt}
            onChangeDraft={patchDraftReceipt}
            onResetDefault={handleResetReceipt}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'APPEARANCE' ? (
          <View style={styles.sectionStack}>
            {/* Light / Dark / System Theme Mode */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Tema claro / oscuro
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Puedes probar los cambios en vivo aquí y confirmar con &quot;Guardar
                cambios&quot; abajo (o descartar sin afectar el resto de la app).
              </Text>

              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'SYSTEM',
                      label: 'Automático',
                      desc: 'Según el dispositivo',
                      icon: Smartphone,
                    },
                    {
                      id: 'LIGHT',
                      label: 'Claro',
                      desc: 'Fondo blanco limpio',
                      icon: Sun,
                    },
                    {
                      id: 'DARK',
                      label: 'Oscuro',
                      desc: 'Ideal en turnos nocturnos',
                      icon: Moon,
                    },
                  ] as {
                    id: ColorSchemeMode;
                    label: string;
                    desc: string;
                    icon: typeof Sun;
                  }[]
                ).map((opt) => {
                  const active = draftColorScheme === opt.id;
                  const ModeIcon = opt.icon;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setDraftColorScheme(opt.id)}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <ModeIcon
                        size={18}
                        color={active ? colors.primary : colors.inkSecondary}
                      />
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Brand palette */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Color de marca
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Personaliza la identidad del POS manteniendo alta legibilidad en todo el
                sistema.
              </Text>

              <View style={styles.paletteGrid}>
                {BRAND_PALETTE_LIST.map((preset) => {
                  const active = preset.id === draftBrandTheme;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => setDraftBrandTheme(preset.id)}
                      style={[
                        styles.paletteCard,
                        {
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <View
                        style={[styles.swatchBig, { backgroundColor: preset.primary }]}>
                        {active ? (
                          <Check size={18} color="#FFFFFF" strokeWidth={3} />
                        ) : null}
                      </View>
                      <View style={styles.paletteTextCol}>
                        <Text style={[styles.paletteName, { color: colors.ink }]}>
                          {preset.name}
                        </Text>
                        <Text
                          style={[styles.paletteTag, { color: colors.inkSecondary }]}>
                          {preset.tagline}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Loyverse migration style & borders */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Estilo de tarjetas y bordes
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Adapta el aspecto visual de los productos para que tu equipo reconozca la
                pantalla de inmediato.
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Estilo visual de tarjeta
              </Text>
              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'MODERN_PHOTO',
                      label: 'Moderno (foto completa)',
                      desc: 'Foto a borde completo con barra translúcida',
                    },
                    {
                      id: 'LOYVERSE_CLASSIC',
                      label: 'Clásico Loyverse',
                      desc: 'Borde marcado y franja inferior limpia',
                    },
                  ] as { id: TileVisualStyle; label: string; desc: string }[]
                ).map((opt) => {
                  const active = draftLayout.tileStyle === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => patchDraftLayout({ tileStyle: opt.id })}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Esquinas de tarjeta
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'SQUARE', label: 'Cuadrado (Loyverse)' },
                    { id: 'SOFT', label: 'Suave' },
                    { id: 'ROUNDED', label: 'Redondeado' },
                  ] as { id: TileBorderRadiusPreset; label: string }[]
                ).map((opt) => {
                  const active = draftLayout.tileRadius === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => patchDraftLayout({ tileRadius: opt.id })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Grosor de borde
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { val: 0, label: 'Sin borde' },
                    { val: 1, label: 'Fino (1px)' },
                    { val: 2, label: 'Marcado (2px)' },
                  ] as const
                ).map((opt) => {
                  const active = draftLayout.tileBorderWidth === opt.val;
                  return (
                    <Pressable
                      key={opt.val}
                      onPress={() => patchDraftLayout({ tileBorderWidth: opt.val })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Modificadores en modales (combos y platillos)
              </Text>
              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'CARDS_WITH_INDICATORS',
                      label: 'Tarjetas con Radio / Check',
                      desc: 'Táctil rápido con ícono y símbolo claro',
                    },
                    {
                      id: 'LOYVERSE_LIST',
                      label: 'Lista estilo Loyverse',
                      desc: 'Filas verticales con radio y casillas',
                    },
                  ] as { id: ModifierControlStyle; label: string; desc: string }[]
                ).map((opt) => {
                  const active = draftLayout.modifierStyle === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => patchDraftLayout({ modifierStyle: opt.id })}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Grid columns & visual toggles */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Cuadrícula y visualización
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Personaliza cuántas columnas se muestran en celular y en tablet/PC.
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Vista predeterminada del catálogo
              </Text>
              <View style={styles.pillRow}>
                <Pressable
                  onPress={() => setDraftPosViewMode('GRID')}
                  style={[
                    styles.segPill,
                    {
                      borderColor:
                        draftPosViewMode === 'GRID'
                          ? colors.primary
                          : colors.borderStrong,
                      backgroundColor:
                        draftPosViewMode === 'GRID'
                          ? colors.primary
                          : colors.surfaceSubtle,
                    },
                  ]}>
                  <LayoutGrid
                    size={14}
                    color={draftPosViewMode === 'GRID' ? '#FFFFFF' : colors.ink}
                  />
                  <Text
                    style={[
                      styles.segPillText,
                      { color: draftPosViewMode === 'GRID' ? '#FFFFFF' : colors.ink },
                    ]}>
                    Cuadrícula
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setDraftPosViewMode('LIST')}
                  style={[
                    styles.segPill,
                    {
                      borderColor:
                        draftPosViewMode === 'LIST'
                          ? colors.primary
                          : colors.borderStrong,
                      backgroundColor:
                        draftPosViewMode === 'LIST'
                          ? colors.primary
                          : colors.surfaceSubtle,
                    },
                  ]}>
                  <List
                    size={14}
                    color={draftPosViewMode === 'LIST' ? '#FFFFFF' : colors.ink}
                  />
                  <Text
                    style={[
                      styles.segPillText,
                      { color: draftPosViewMode === 'LIST' ? '#FFFFFF' : colors.ink },
                    ]}>
                    Lista
                  </Text>
                </Pressable>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Columnas en celular
              </Text>
              <View style={styles.pillRow}>
                {([2, 3] as const).map((cols) => {
                  const active = draftLayout.mobileColumns === cols;
                  return (
                    <Pressable
                      key={cols}
                      onPress={() => patchDraftLayout({ mobileColumns: cols })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {cols} columnas
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Columnas en tablet / computadora
              </Text>
              <View style={styles.pillRow}>
                {([3, 4, 5] as const).map((cols) => {
                  const active = draftLayout.tabletColumns === cols;
                  return (
                    <Pressable
                      key={cols}
                      onPress={() => patchDraftLayout({ tabletColumns: cols })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {cols} columnas
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Mostrar fotografías en cuadrícula de Ventas
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Si lo desactivas, se muestran tarjetas de color sólido con texto
                    centrado
                  </Text>
                </View>
                <Switch
                  value={draftShowImages}
                  onValueChange={setDraftShowImages}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Mostrar precio en la cuadrícula del menú
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Desactívalo para un mosaico más limpio estilo Loyverse (ideal en 3
                    columnas móvil)
                  </Text>
                </View>
                <Switch
                  value={draftLayout.showPriceOnGrid}
                  onValueChange={(v) => patchDraftLayout({ showPriceOnGrid: v })}
                  color={colors.primary}
                />
              </View>
            </View>

            <Pressable
              onPress={handleResetAppearance}
              style={[
                styles.resetSectionBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
              ]}>
              <RotateCcw size={15} color={colors.inkSecondary} />
              <Text style={[styles.resetSectionBtnText, { color: colors.inkSecondary }]}>
                Restablecer apariencia por defecto
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeTab === 'GENERAL' ? (
          <View style={styles.sectionStack}>
            {/* Operation Mode Preset (Basic POS vs Restaurant) */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Modo de operación del punto de venta
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Cambia entre un TPV rápido minimalista o el flujo completo de restaurante
                con platos y cocina.
              </Text>

              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'RESTAURANT',
                      label: 'Modo Restaurante / Taquería',
                      desc: 'Mesas, platos P1/P2/Centro, tickets abiertos y cocina KDS',
                    },
                    {
                      id: 'BASIC_POS',
                      label: 'TPV Básico / Mostrador',
                      desc: 'Venta directa rápida sin platos ni botón de cocina en barra',
                    },
                  ] as { id: PosOperationMode; label: string; desc: string }[]
                ).map((opt) => {
                  const active = draftLayout.operationMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() =>
                        patchDraftLayout({
                          operationMode: opt.id,
                          enableSeatSelection: opt.id === 'RESTAURANT',
                        })
                      }
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Configurable Station Views */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Pantallas visibles en este dispositivo
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Activa o desactiva las estaciones que aparecen en la pantalla inicial
                según lo que ocupe tu negocio.
              </Text>

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Modo Mesero
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Mapa de mesas, toma de rondas y avisos de platillos listos.
                  </Text>
                </View>
                <Switch
                  value={draftLayout.enableWaiterMode}
                  onValueChange={(v) => patchDraftLayout({ enableWaiterMode: v })}
                  color={colors.primary}
                />
              </View>

              {draftLayout.enableWaiterMode ? (
                <>
                  <View style={[styles.hairline, { backgroundColor: colors.border }]} />
                  <View style={styles.switchRow}>
                    <View style={styles.switchInfo}>
                      <Text style={[styles.switchTitle, { color: colors.ink }]}>
                        Permitir cobrar en modo Mesero
                      </Text>
                      <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                        Habilita el botón «Cobrar» en la estación Mesero para cerrar mesas
                        sin pasar por caja. Déjalo apagado si solo Caja cobra.
                      </Text>
                    </View>
                    <Switch
                      value={Boolean(draftLayout.allowWaiterCheckout)}
                      onValueChange={(v) =>
                        patchDraftLayout({ allowWaiterCheckout: v })
                      }
                      color={colors.primary}
                    />
                  </View>
                </>
              ) : null}

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Tablero público de Entrega (TV / Barra)
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Pantalla para clientes con columnas En preparación y Listos para
                    recoger.
                  </Text>
                </View>
                <Switch
                  value={draftLayout.enableDeliveryBoard}
                  onValueChange={(v) => patchDraftLayout({ enableDeliveryBoard: v })}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Modo semáforo de estatus
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Muestra el flujo Pendiente → Preparando → Listo → Entregado en tickets
                    abiertos y en el pedido activo para avanzar con un toque (funciona con
                    o sin KDS).
                  </Text>
                </View>
                <Switch
                  value={Boolean(draftLayout.enableOrderStatusSemaphore)}
                  onValueChange={(v) =>
                    patchDraftLayout({ enableOrderStatusSemaphore: v })
                  }
                  color={colors.primary}
                />
              </View>
            </View>

            {/* Operational preferences */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Flujo de cobro y servicio
              </Text>

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Separar pedidos por plato / persona (P1, P2...)
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Muestra el selector de plato dentro de cada producto, en el menú móvil
                    y agrupa por plato en Cocina (KDS)
                  </Text>
                </View>
                <Switch
                  value={draftLayout.enableSeatSelection}
                  onValueChange={(v) => patchDraftLayout({ enableSeatSelection: v })}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Propina rápida opcional en Tarjeta o Transferencia
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Efectivo siempre cobra directo en 1 toque; en tarjeta muestra chips
                    opcionales (+10%, +15%, monto)
                  </Text>
                </View>
                <Switch
                  value={draftLayout.enableCardTips}
                  onValueChange={(v) => patchDraftLayout({ enableCardTips: v })}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Sonidos de confirmación (cobro y cocina)
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Emite tonos distintos al enviar comandas, recibir en KDS, marcar listo
                    y cobrar
                  </Text>
                </View>
                <Switch
                  value={draftLayout.enableSounds}
                  onValueChange={(v) => {
                    patchDraftLayout({ enableSounds: v });
                    if (v) playPosSound('SENT', true);
                  }}
                  color={colors.primary}
                />
              </View>
            </View>

            <Pressable
              onPress={handleResetGeneral}
              style={[
                styles.resetSectionBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
              ]}>
              <RotateCcw size={15} color={colors.inkSecondary} />
              <Text style={[styles.resetSectionBtnText, { color: colors.inkSecondary }]}>
                Restablecer configuración general por defecto
              </Text>
            </Pressable>

            <AppUpdatesCard onToast={setToast} />

            <Pressable
              onPress={() => {
                resetPosTour();
                router.push('/pos' as Href);
              }}
              style={[
                styles.resetSectionBtn,
                { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
              ]}>
              <Smartphone size={15} color={colors.primary} />
              <Text style={[styles.resetSectionBtnText, { color: colors.primary }]}>
                Ver guía rápida del TPV (3 pasos)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                reopenOnboarding();
                router.replace('/' as Href);
              }}
              style={[
                styles.resetSectionBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
              ]}>
              <Store size={15} color={colors.inkSecondary} />
              <Text style={[styles.resetSectionBtnText, { color: colors.inkSecondary }]}>
                Volver a ejecutar configuración inicial
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                confirmAction(
                  'Cargar menú de ejemplo actualizado',
                  'Se reemplazarán tus categorías, artículos, variantes, modificadores y páginas del TPV por el menú demo de taquería (tacos sin cilantro, burros, papas francesas/sazonadas, hamburguesas, bebidas y fotos locales). Tus ventas, impresoras y configuración de tienda se conservan.',
                  'Cargar menú demo',
                  () => {
                    resetCatalogToDefaultSeed();
                    setToast('Menú de ejemplo actualizado');
                  }
                )
              }
              style={[
                styles.resetSectionBtn,
                { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
              ]}>
              <Package size={15} color={colors.primary} />
              <Text style={[styles.resetSectionBtnText, { color: colors.primary }]}>
                Cargar menú demo de taquería actualizado
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeTab === 'TABLES' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.floorHeaderRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.panelTitle, { color: colors.ink }]}>
                    Editor visual de mesas y salas
                  </Text>
                  <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                    Agrega, mueve, renombra, cambia sillas, color y forma viendo en vivo
                    cómo queda cada sala ({floorRooms.length}{' '}
                    {floorRooms.length === 1 ? 'sala' : 'salas'}).
                  </Text>
                </View>
              </View>

              <View style={styles.floorActionButtons}>
                <Pressable
                  onPress={() => {
                    setFloorTargetRoomId(floorRooms[0]?.id ?? null);
                    setFloorSelectedTableId(null);
                    setFloorEditorInitialEdit(true);
                    setFloorMapEditorOpen(true);
                  }}
                  style={[
                    styles.primaryBtn,
                    styles.flexBtn,
                    { backgroundColor: colors.primary },
                  ]}>
                  <MapIcon size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    Abrir editor de croquis
                  </Text>
                </Pressable>

                {!posLayoutPrefs.enableFloorMap ? (
                  <Pressable
                    onPress={() => {
                      setReturnToFloorEditor(false);
                      setEditingTableId(null);
                      setTableEditorOpen(true);
                    }}
                    style={[
                      styles.outlineActionBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Plus size={16} color={colors.ink} />
                    <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                      Nueva mesa
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {floorRooms.length > 0 ? (
                <View style={styles.pillRow}>
                  {floorRooms.map((rm) => {
                    const rmCount = catalog.tables.filter(
                      (t) => t.roomId === rm.id
                    ).length;
                    return (
                      <Pressable
                        key={rm.id}
                        onPress={() => {
                          setFloorTargetRoomId(rm.id);
                          setFloorSelectedTableId(null);
                          setFloorEditorInitialEdit(true);
                          setFloorMapEditorOpen(true);
                        }}
                        style={[
                          styles.segPill,
                          {
                            borderColor: colors.primaryBorder,
                            backgroundColor: colors.primarySoft,
                          },
                        ]}>
                        <MapIcon size={13} color={colors.primary} />
                        <Text
                          style={[
                            styles.segPillText,
                            { color: colors.primary },
                          ]}>
                          {rm.name} ({rmCount})
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Usar Croquis en Meseros y TPV
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Si lo apagas, Meseros y TPV muestran tarjetas simples.
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableFloorMap}
                  onValueChange={(v) => {
                    updatePosLayoutPrefs({ enableFloorMap: v });
                    patchDraftLayout({ enableFloorMap: v });
                  }}
                  color={colors.primary}
                />
              </View>

              {posLayoutPrefs.enableFloorMap ? (
                <>
                  <View style={[styles.hairline, { backgroundColor: colors.border }]} />

                  <View style={styles.switchRow}>
                    <View style={styles.switchInfo}>
                      <Text style={[styles.switchTitle, { color: colors.ink }]}>
                        Dibujar sillas alrededor (opcional)
                      </Text>
                      <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                        Apagado por defecto para que las mesas sean más amplias y fáciles de
                        leer en celular.
                      </Text>
                    </View>
                    <Switch
                      value={posLayoutPrefs.showFloorChairs}
                      onValueChange={(v) => {
                        updatePosLayoutPrefs({ showFloorChairs: v });
                        patchDraftLayout({ showFloorChairs: v });
                      }}
                      color={colors.primary}
                    />
                  </View>
                </>
              ) : null}

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Mostrar sala y capacidad en botones de mesas
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Muestra el nombre de sala y número de comensales en vistas de tarjetas.
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.showTableZoneAndCapacity}
                  onValueChange={(v) => {
                    updatePosLayoutPrefs({ showTableZoneAndCapacity: v });
                    patchDraftLayout({ showTableZoneAndCapacity: v });
                  }}
                  color={colors.primary}
                />
              </View>
            </View>

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.switchInfo}>
                <Text style={[styles.panelTitle, { color: colors.ink }]}>
                  Mesas configuradas ({catalog.tables.length})
                </Text>
                <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                  {posLayoutPrefs.enableFloorMap
                    ? 'Toca cualquier mesa para abrirla y editarla directamente sobre el croquis.'
                    : 'Usa las flechas para ordenar cómo aparecen las tarjetas en Mesas y TPV.'}
                </Text>
              </View>

              {catalog.tables.length === 0 ? (
                <Text style={[styles.prodMeta, { color: colors.inkMuted }]}>
                  Aún no hay mesas. Abre el editor de croquis para crear la primera.
                </Text>
              ) : null}

              {catalog.tables.map((tbl, tblIdx) => {
                const tblAccent = tbl.color ?? colors.primary;
                const isRound = tbl.shape === 'ROUND' || tbl.shape === 'OVAL';
                const roomName =
                  floorRooms.find((r) => r.id === tbl.roomId)?.name ??
                  (tbl.zone || 'Sala');
                const shapeLabel =
                  tbl.shape === 'ROUND'
                    ? 'Redonda'
                    : tbl.shape === 'OVAL'
                      ? 'Óvalo'
                      : tbl.shape === 'RECTANGLE'
                        ? 'Rectangular'
                        : 'Cuadrada';

                const openThisTable = () => {
                  if (posLayoutPrefs.enableFloorMap) {
                    setFloorTargetRoomId(tbl.roomId ?? null);
                    setFloorSelectedTableId(tbl.id);
                    setFloorEditorInitialEdit(true);
                    setFloorMapEditorOpen(true);
                  } else {
                    setEditingTableId(tbl.id);
                    setTableEditorOpen(true);
                  }
                };

                return (
                  <View
                    key={tbl.id}
                    style={[
                      styles.catRow,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Pressable onPress={openThisTable} style={styles.catLeft}>
                      <View
                        style={[
                          styles.tableBadgeShape,
                          isRound && styles.tableBadgeRound,
                          { backgroundColor: tblAccent },
                        ]}>
                        <Utensils size={13} color="#FFFFFF" />
                      </View>
                      <View style={styles.catTextCol}>
                        <Text
                          style={[styles.catName, { color: colors.ink }]}
                          numberOfLines={1}>
                          {tbl.name}
                        </Text>
                        <Text
                          style={[styles.prodMeta, { color: colors.inkSecondary }]}
                          numberOfLines={1}>
                          {roomName} · {shapeLabel} · {tbl.capacity} pers.
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.tableRowActions}>
                      {!posLayoutPrefs.enableFloorMap ? (
                        <>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Subir ${tbl.name}`}
                            disabled={tblIdx === 0}
                            onPress={() => moveTableOrder(tbl.id, 'UP')}
                            style={[
                              styles.orderBtn,
                              { borderColor: colors.borderStrong },
                              tblIdx === 0 && { opacity: 0.35 },
                            ]}>
                            <ChevronUp size={15} color={colors.inkSecondary} />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Bajar ${tbl.name}`}
                            disabled={tblIdx === catalog.tables.length - 1}
                            onPress={() => moveTableOrder(tbl.id, 'DOWN')}
                            style={[
                              styles.orderBtn,
                              { borderColor: colors.borderStrong },
                              tblIdx === catalog.tables.length - 1 && { opacity: 0.35 },
                            ]}>
                            <ChevronDown size={15} color={colors.inkSecondary} />
                          </Pressable>
                        </>
                      ) : null}
                      <Pressable
                        onPress={openThisTable}
                        style={[
                          styles.outlineBtn,
                          {
                            borderColor: posLayoutPrefs.enableFloorMap
                              ? colors.primaryBorder
                              : colors.borderStrong,
                            backgroundColor: posLayoutPrefs.enableFloorMap
                              ? colors.primarySoft
                              : 'transparent',
                          },
                        ]}>
                        <Text
                          style={[
                            styles.outlineBtnText,
                            {
                              color: posLayoutPrefs.enableFloorMap
                                ? colors.primary
                                : colors.ink,
                            },
                          ]}>
                          {posLayoutPrefs.enableFloorMap ? 'En croquis' : 'Editar'}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Eliminar ${tbl.name}`}
                        onPress={() => {
                          showAppAlert({
                            title: `¿Eliminar «${tbl.name}»?`,
                            message:
                              'Se quitará de su sala y del croquis. No se puede eliminar si tiene una cuenta abierta.',
                            buttons: [
                              { text: 'Cancelar', style: 'cancel' },
                              {
                                text: 'Eliminar',
                                style: 'destructive',
                                onPress: () => {
                                  try {
                                    deleteTable(tbl.id);
                                    setToast(`Mesa «${tbl.name}» eliminada`);
                                  } catch (err) {
                                    setToast(
                                      err instanceof Error
                                        ? err.message
                                        : 'No se pudo eliminar la mesa'
                                    );
                                  }
                                },
                              },
                            ],
                          });
                        }}
                        style={[
                          styles.deleteIconBtn,
                          { backgroundColor: colors.dangerSoft },
                        ]}>
                        <Trash2 size={15} color={colors.danger} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {activeTab === 'TEAM' ? (
          <TeamPinPanel
            staffMembers={staffMembers}
            pinSecurity={pinSecurity}
            onUpdateSecurity={(patch) => {
              updatePinSecurity(patch);
              setToast('Política de seguridad actualizada');
            }}
            onAddStaff={(input) => {
              addStaffMember(input);
            }}
            onUpdateStaff={(id, patch) => {
              updateStaffMember(id, patch);
            }}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'LAN' ? (
          <LanSyncPanel
            lanConfig={lanConfig}
            storeName={storeProfile.organizationName}
            connectionState={lanConnectionState}
            lastError={lanLastError}
            pendingSyncCount={lanPendingCount}
            lastSyncedAt={lastSyncedAt}
            nativeHostSupported={nativeHostSupported}
            nativeHostRunning={nativeHostRunning}
            nativeHostIp={nativeHostIp}
            nativeHostClientsCount={nativeHostClientsCount}
            nativeHostError={nativeHostError}
            connectedDevices={connectedDevices}
            canManageBackup={canManageBackup}
            onSetNetworkRole={setNetworkRole}
            onWaitForConnection={waitForLanConnection}
            onUpdateConfig={updateLanConfig}
            onReconnect={reconnectLanHub}
            onSyncNow={triggerManualSync}
            onExportBackup={exportStoreBackup}
            onImportBackup={importStoreBackup}
            onUnlinkAndWipeClient={async () => {
              const res = await unlinkAndWipeClientDevice();
              if (res.ok) {
                router.replace('/');
              }
              return res;
            }}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'CHANNELS' ? (
          <OrderAndPaymentConfigPanel
            diningOptions={catalog.diningOptions}
            paymentMethods={catalog.paymentMethods}
            onAddDiningOption={addDiningOption}
            onUpdateDiningOption={updateDiningOption}
            onDeleteDiningOption={deleteDiningOption}
            onAddPaymentMethod={addPaymentMethod}
            onUpdatePaymentMethod={updatePaymentMethod}
            onDeletePaymentMethod={deletePaymentMethod}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'TAX_CHARGES' ? (
          <TaxChargesPanel
            rules={taxChargeRules}
            categories={catalog.categories}
            products={catalog.products}
            variants={catalog.variants}
            paymentMethods={catalog.paymentMethods}
            diningOptions={catalog.diningOptions}
            onAddRule={addTaxChargeRule}
            onUpdateRule={updateTaxChargeRule}
            onDeleteRule={deleteTaxChargeRule}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'KDS_SCREENS' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Comportamiento de cocina (KDS)
              </Text>
              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Cocina (KDS) en modo rápido de 1 toque
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Activado: entra directo a cocina y se marca Listo en 1 toque.
                    Desactivado: flujo en 2 pasos (Preparar → Listo).
                  </Text>
                </View>
                <Switch
                  value={draftKdsMode === 'ONE_TAP'}
                  onValueChange={(v) => setDraftKdsMode(v ? 'ONE_TAP' : 'TWO_STEP')}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Tiempos de cocina (T1 / T2 / T3) en Modo Mesero
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Útil en restaurantes formales (entradas, plato fuerte, postre). En
                    taquerías y servicio rápido déjalo apagado para menos botones.
                  </Text>
                </View>
                <Switch
                  value={draftLayout.enableCourses}
                  onValueChange={(v) => patchDraftLayout({ enableCourses: v })}
                  color={colors.primary}
                />
              </View>
            </View>

            <KdsScreensPanel
              stations={catalog.stations}
              connectedDevices={connectedDevices}
              kdsStationAssignments={kdsStationAssignments}
              onSetKdsStationAssignment={setKdsStationAssignment}
              onToast={setToast}
            />

            <Pressable
              onPress={handleResetKds}
              style={[
                styles.resetSectionBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
              ]}>
              <RotateCcw size={15} color={colors.inkSecondary} />
              <Text style={[styles.resetSectionBtnText, { color: colors.inkSecondary }]}>
                Restablecer cocina (KDS) por defecto
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeTab === 'PRINTER_GROUPS' ? (
          <StationsManagerPanel
            storeId={catalog.storeId}
            stations={catalog.stations}
            categories={catalog.categories}
            products={catalog.products}
            variants={catalog.variants}
            overrides={catalog.overrides}
            onAddStation={addStation}
            onUpdateStation={updateStation}
            onDeleteStation={deleteStation}
            onAssignProducts={assignProductsToStation}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'PRINTERS' ? (
          <PrintersPanel
            printers={printers}
            currentDeviceCode={lanConfig.deviceCode}
            stations={catalog.stations}
            storeProfile={storeProfile}
            storeId={catalog.storeId}
            defaultPaperWidthMm={posLayoutPrefs.thermalPaperWidth}
            onChangeDefaultPaperWidth={(w) => {
              updatePosLayoutPrefs({ thermalPaperWidth: w });
              patchDraftLayout({ thermalPaperWidth: w });
            }}
            autoPrintKitchenOnSend={autoPrintKitchenOnSend}
            kitchenRoundPrintMode={posLayoutPrefs.kitchenRoundPrintMode ?? 'NEW_ONLY'}
            onToggleAutoPrintKitchen={setAutoPrintKitchenOnSend}
            onChangeKitchenRoundPrintMode={(mode) => {
              updatePosLayoutPrefs({ kitchenRoundPrintMode: mode });
              patchDraftLayout({ kitchenRoundPrintMode: mode });
            }}
            onAddPrinter={addPrinter}
            onUpdatePrinter={updatePrinter}
            onDeletePrinter={deletePrinter}
            onDiscoverPrinters={discoverLanPrinters}
            onListBluetoothPrinters={listBluetoothPrinters}
            onTestPrinter={testPrinter}
            onTestPrinterDraft={testPrinterDraft}
            onOpenPrinterGroups={() => setSelectedSection('PRINTER_GROUPS')}
            onOpenKdsScreens={() => setSelectedSection('KDS_SCREENS')}
            onToast={setToast}
          />
        ) : null}
          </ScrollView>

          {hasUnsavedChanges ? (
            <View
              style={[
                styles.saveBar,
                {
                  backgroundColor: colors.surface,
                  borderTopColor: colors.borderStrong,
                },
              ]}>
              <Pressable
                onPress={handleDiscardActiveTab}
                style={[
                  styles.discardBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Text style={[styles.discardBtnText, { color: colors.ink }]}>
                  Descartar
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveActiveTab}
                style={[styles.saveBarBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                <Text style={styles.saveBarBtnText}>Guardar cambios</Text>
              </Pressable>
            </View>
          ) : null}
          </View>
        </View>
      )}

      <FloorMapEditorModal
        visible={floorMapEditorOpen}
        rooms={floorRooms}
        tables={catalog.tables}
        showChairs={posLayoutPrefs.showFloorChairs}
        initialEditMode={floorEditorInitialEdit}
        initialRoomId={floorTargetRoomId}
        initialSelectedTableId={floorSelectedTableId}
        onClose={() => {
          setFloorMapEditorOpen(false);
          setFloorEditorInitialEdit(false);
          setFloorSelectedTableId(null);
        }}
        onToggleChairs={(next) => {
          updatePosLayoutPrefs({ showFloorChairs: next });
          patchDraftLayout({ showFloorChairs: next });
        }}
        onAddRoom={addFloorRoom}
        onRenameRoom={renameFloorRoom}
        onUpdateRoomAppearance={updateFloorRoomAppearance}
        onExpandRoomCanvas={expandFloorRoomCanvas}
        onDeleteRoom={deleteFloorRoom}
        onDeleteTable={deleteTable}
        onMoveTable={(tableId, gridX, gridY) => {
          moveTableOnFloor(tableId, gridX, gridY);
          setToast('Posición actualizada en el croquis');
        }}
        onResizeTable={(tableId, spanW, spanH) => {
          resizeTableOnFloor(tableId, spanW, spanH);
          setToast('Forma actualizada en el croquis');
        }}
        onRotateTable={(tableId) => {
          rotateTableOnFloor(tableId);
          setToast('Mesa rotada');
        }}
        onMoveTableFree={(tableId, cx, cy, options) => {
          moveTableOnCanvas(tableId, cx, cy, options);
        }}
        onResizeTableFree={(tableId, cw, ch, options) => {
          resizeTableOnCanvas(tableId, cw, ch, options);
        }}
        onRotateTableFree={(tableId) => {
          rotateTableOnCanvas(tableId);
          setToast('Mesa rotada');
        }}
        onSetTableRotation={setTableRotation}
        onDuplicateTable={(tableId) => {
          const cloned = duplicateTableOnFloor(tableId);
          return cloned ? cloned.id : null;
        }}
        onCreateTableDirect={(roomId) => {
          const targetRoom = floorRooms.find((r) => r.id === roomId) ?? floorRooms[0];
          const nextName = buildNextTableName(catalog.tables.map((t) => t.name));
          const created = addTable({
            name: nextName,
            roomId: targetRoom?.id,
            zone: targetRoom?.name ?? 'Salón',
            capacity: 4,
          });
          return created ? created.id : null;
        }}
        onUpdateTableQuick={(tableId, patch) => {
          updateTable(tableId, patch);
        }}
        onAddElement={(roomId, type) => {
          const el = addFloorElement(roomId, type);
          return el ? el.id : null;
        }}
        onDuplicateElement={(roomId, elementId) => {
          const cloned = duplicateFloorElement(roomId, elementId);
          return cloned ? cloned.id : null;
        }}
        onUpdateElement={updateFloorElement}
        onMoveElement={moveFloorElement}
        onResizeElement={resizeFloorElement}
        onRotateElement={(roomId, elementId) => {
          rotateFloorElement(roomId, elementId);
          setToast('Elemento rotado');
        }}
        onMoveElementFree={(roomId, elementId, cx, cy, options) => {
          moveFloorElementOnCanvas(roomId, elementId, cx, cy, options);
        }}
        onResizeElementFree={(roomId, elementId, cw, ch, options) => {
          resizeFloorElementOnCanvas(roomId, elementId, cw, ch, options);
        }}
        onRotateElementFree={(roomId, elementId) => {
          rotateFloorElementOnCanvas(roomId, elementId);
          setToast('Elemento rotado');
        }}
        onSetElementRotation={setFloorElementRotation}
        onDeleteElement={deleteFloorElement}
        onOpenNewTable={(roomId) => {
          setFloorTargetRoomId(roomId);
          setEditingTableId(null);
          setReturnToFloorEditor(true);
          setFloorMapEditorOpen(false);
          setTableEditorOpen(true);
        }}
        onOpenEditTable={(tableId) => {
          const targetTbl = catalog.tables.find((t) => t.id === tableId);
          setFloorTargetRoomId(targetTbl?.roomId ?? null);
          setEditingTableId(tableId);
          setReturnToFloorEditor(true);
          setFloorMapEditorOpen(false);
          setTableEditorOpen(true);
        }}
        onToast={setToast}
      />

      <TableEditorModal
        visible={tableEditorOpen}
        table={
          editingTableId
            ? (catalog.tables.find((t) => t.id === editingTableId) ?? null)
            : null
        }
        defaultZone={
          floorTargetRoomId
            ? floorRooms.find((r) => r.id === floorTargetRoomId)?.name
            : undefined
        }
        existingZones={floorRooms.map((r) => r.name)}
        maxCols={MAX_FLOOR_COLS}
        maxRows={MAX_FLOOR_ROWS}
        suggestedName={buildNextTableName(catalog.tables.map((t) => t.name))}
        showChairs={posLayoutPrefs.showFloorChairs}
        onClose={() => {
          setTableEditorOpen(false);
          setEditingTableId(null);
          if (returnToFloorEditor) {
            setReturnToFloorEditor(false);
            setFloorEditorInitialEdit(true);
            setFloorMapEditorOpen(true);
          }
        }}
        onSave={(input) => {
          const matchedRoom = floorRooms.find(
            (r) => r.name.trim().toLowerCase() === input.zone.trim().toLowerCase()
          );
          if (input.tableId) {
            updateTable(input.tableId, {
              name: input.name,
              zone: input.zone,
              capacity: input.capacity,
              color: input.color,
              shape: input.shape,
              spanW: input.spanW,
              spanH: input.spanH,
            });
            setToast('Mesa actualizada');
          } else {
            addTable({
              name: input.name,
              zone: input.zone,
              roomId: matchedRoom?.id ?? floorTargetRoomId ?? undefined,
              capacity: input.capacity,
              color: input.color,
              shape: input.shape,
              spanW: input.spanW,
              spanH: input.spanH,
            });
            setToast(`Mesa «${input.name}» agregada`);
          }
        }}
        onDelete={(tableId) => {
          try {
            deleteTable(tableId);
            setTableEditorOpen(false);
            setEditingTableId(null);
            if (returnToFloorEditor) {
              setReturnToFloorEditor(false);
              setFloorEditorInitialEdit(true);
              setFloorMapEditorOpen(true);
            }
            setToast('Mesa eliminada');
          } catch (err) {
            setToast(
              err instanceof Error ? err.message : 'No se pudo eliminar la mesa'
            );
          }
        }}
        onToast={setToast}
      />

      {toast ? (
        <View pointerEvents="none" style={styles.toastAnchor}>
          <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
            <Text style={[styles.toastText, { color: colors.canvas }]}>{toast}</Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

export default function StoreSettingsScreen() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ tab?: string }>();
  const isReady = usePosStore((s) => s.isReady);
  const catalog = usePosStore((s) => s.catalog);
  const staffMembers = usePosStore((s) => s.staffMembers);
  const activeStaffId = usePosStore((s) => s.activeStaffId);
  const pinSecurity = usePosStore((s) => s.pinSecurity);
  const lockedDeviceMode = usePosStore((s) => s.lockedDeviceMode);
  const setActiveStaff = usePosStore((s) => s.setActiveStaff);
  const bootstrap = usePosStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const rawTab = typeof params.tab === 'string' ? params.tab.toUpperCase() : '';
  const initialTab = VALID_TABS.includes(rawTab as StoreConfigTab)
    ? (rawTab as StoreConfigTab)
    : null;

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const activeStaff =
    staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;
  const isAuthorizedForAdmin =
    !pinSecurity.pinLockEnabled ||
    (activeStaff !== null &&
      canRolePerformAction(activeStaff.role, 'OPEN_MODE_ADMIN'));

  if (!isAuthorizedForAdmin) {
    const returnHref: Href =
      lockedDeviceMode === 'WAITER'
        ? '/waiter'
        : lockedDeviceMode === 'KDS'
          ? '/kds'
          : lockedDeviceMode === 'DELIVERY'
            ? '/delivery'
            : '/pos';
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <PinPadModal
          visible
          title="Acceso a Configuración"
          subtitle="Ingresa un PIN de Dueño o Gerente para administrar este equipo."
          requiredAction="OPEN_MODE_ADMIN"
          staffMembers={staffMembers}
          onClose={() => router.replace(returnHref)}
          onAuthorized={(member) => {
            setActiveStaff(member.id);
          }}
        />
      </SafeAreaView>
    );
  }

  return <StoreSettingsContent key={initialTab ?? 'root'} initialTab={initialTab} />;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 60,
  },
  savedStatusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  savedStatusText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  menuHubContent: {
    padding: 16,
    gap: 12,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  menuGroupLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    paddingHorizontal: 6,
    marginTop: 4,
  },
  menuCardGroup: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuHubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowTextCol: {
    flex: 1,
    gap: 2,
  },
  menuRowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  menuRowSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  menuBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  menuBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  adminBodyRow: {
    flex: 1,
    flexDirection: 'row',
  },
  desktopRail: {
    width: 248,
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: 1,
  },
  desktopRailContent: {
    padding: 12,
    gap: 4,
  },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  railItemText: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  railDivider: {
    height: 1,
    marginVertical: 10,
    marginHorizontal: 6,
  },
  detailScroll: {
    flex: 1,
    minWidth: 0,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: 6,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    maxWidth: 840,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  sectionStack: {
    gap: 16,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  panelTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  logoUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoPreview: {
    width: 74,
    height: 74,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  logoActions: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 9,
    borderWidth: 1,
  },
  uploadBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  field: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  paletteGrid: {
    gap: 10,
  },
  paletteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  swatchBig: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteTextCol: {
    flex: 1,
  },
  paletteName: {
    fontSize: 15,
    fontWeight: '700',
  },
  paletteTag: {
    fontSize: 12,
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  choiceCard: {
    flex: 1,
    minWidth: 200,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 3,
  },
  choiceTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  choiceDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  segPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  hairline: {
    height: 1,
    marginVertical: 4,
  },
  inlineForm: {
    flexDirection: 'row',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  zoneInputWide: {
    flex: 0.9,
  },
  tableStyleControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#181B1F',
  },
  miniShapeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniShapeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tableBadgeShape: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableBadgeRound: {
    borderRadius: 999,
  },
  orderBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: 'transparent',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  selfStartBtn: {
    alignSelf: 'flex-start',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  catLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catTextCol: {
    flex: 1,
    minWidth: 0,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
  },
  prodMeta: {
    fontSize: 12,
  },
  catEditBox: {
    flex: 1,
    gap: 10,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  cancelSmallBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  saveSmallBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  saveSmallText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  outlineBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tableRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 8,
  },
  deleteIconBtn: {
    padding: 8,
    borderRadius: 8,
  },
  menuGroupBlock: {
    gap: 6,
  },
  railGroupSpacer: {
    marginTop: 10,
  },
  detailCol: {
    flex: 1,
    minWidth: 0,
  },
  contentWithSaveBar: {
    paddingBottom: 92,
  },
  resetSectionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  resetSectionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  saveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  discardBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discardBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBarBtn: {
    flex: 1,
    maxWidth: 260,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  saveBarBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  toastAnchor: {
    position: 'absolute',
    top: 66,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  floorHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  floorActionButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  flexBtn: {
    flex: 1,
    minWidth: 210,
  },
  outlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
