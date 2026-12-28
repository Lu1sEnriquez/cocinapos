import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudUpload,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Gift,
  Globe,
  HelpCircle,
  KeyRound,
  MapPin,
  MessageSquare,
  Palette,
  Percent,
  Plus,
  Printer,
  QrCode,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import {
  checkOnlineMenuSlugAvailability,
  renameOnlineMenuSlug,
} from '@/data/online-menu/onlineMenuClient';
import type { StoreProfile } from '@/data/repository';
import type {
  SeedDiningTable,
  TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import {
  buildOnlineMenuSnapshot,
  buildPublicMenuUrl,
  formatScheduleSummary,
  isLegacyPlaceholderMenuUrl,
  MAX_ONLINE_MENU_PRODUCTS,
  mergeOnlineMenuBankTransfer,
  mergeOnlineMenuCoupons,
  mergeOnlineMenuCouriers,
  mergeOnlineMenuDeliveryZones,
  mergeOnlineMenuFeaturedPromo,
  mergeOnlineMenuQrStyle,
  mergeOnlineMenuSchedule,
  normalizeOnlineMenuDeliveryFeeMode,
  normalizeOnlineMenuLayoutMode,
  normalizeOnlineMenuThemePreset,
  ONLINE_MENU_THEME_PRESETS,
  QR_ERROR_CORRECTION_LEVELS,
  resolveDefaultOnlineMenuApiUrl,
  resolveDefaultOnlineMenuBaseUrl,
  sanitizeCouponCode,
  sanitizeMenuSlug,
  sanitizeOptionalCoord,
  sanitizeWhatsappPhone,
  validateMenuSlug,
  type OnlineMenuBankTransferInfo,
  type OnlineMenuConfig,
  type OnlineMenuCoupon,
  type OnlineMenuCourierContact,
  type OnlineMenuDeliveryFeeMode,
  type OnlineMenuDeliveryZone,
  type OnlineMenuDiscountType,
  type OnlineMenuQrStyle,
  type OnlineMenuSchedule,
  type QrDotStyle,
  type QrErrorCorrectionLevel,
  type QrEyeStyle,
} from '@/domain/online-menu/onlineMenu';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { downloadQrSvgOnWeb, printQrPlaquesOnWeb } from './qrPrintHelper';
import { OnlineMenuAppearanceModal } from './OnlineMenuAppearanceModal';
import { OnlineMenuTourModal } from './OnlineMenuTourModal';
import { StoreScheduleEditor } from './StoreScheduleEditor';
import { buildQrMatrixData, StyledQrCode } from './StyledQrCode';
import { WhatsappPhoneInput } from './WhatsappPhoneInput';

const QR_DOT_STYLES: { value: QrDotStyle; label: string }[] = [
  { value: 'SQUARE', label: 'Clásico' },
  { value: 'ROUNDED', label: 'Redondeado' },
  { value: 'DOTS', label: 'Puntos' },
];

const QR_EYE_STYLES: { value: QrEyeStyle; label: string }[] = [
  { value: 'SQUARE', label: 'Cuadrado' },
  { value: 'ROUNDED', label: 'Suave' },
  { value: 'CIRCLE', label: 'Círculo' },
];

const QR_COLOR_PRESETS: { color: string; label: string }[] = [
  { color: '#0F4C5C', label: 'Petróleo' },
  { color: '#0F172A', label: 'Negro' },
  { color: '#C2410C', label: 'Terracota' },
  { color: '#15803D', label: 'WhatsApp' },
  { color: '#7C2D12', label: 'Asador' },
  { color: '#4338CA', label: 'Índigo' },
];

type ActiveSubModal = 'NONE' | 'APPEARANCE' | 'DATA' | 'OPERATIONS' | 'PROMOS' | 'QR' | 'CONNECTION';

interface OnlineMenuPanelProps {
  config: OnlineMenuConfig;
  catalog: TaqueriaCatalogSnapshot;
  storeProfile: StoreProfile;
  tables: readonly SeedDiningTable[];
  localDeviceIp?: string | null;
  onSaveConfig: (patch: Partial<OnlineMenuConfig>) => void;
  onOpenStoreInfo?: () => void;
  onPublish: () => Promise<{
    ok: boolean;
    publicUrl?: string;
    remainingToday?: number;
    error?: string;
    skippedLocalImages?: number;
  }>;
  onToast: (message: string) => void;
}

function resolveDetectedLocalHost(localDeviceIp?: string | null): string {
  const cleanDeviceIp = (localDeviceIp ?? '').trim();
  if (
    cleanDeviceIp &&
    cleanDeviceIp !== '127.0.0.1' &&
    cleanDeviceIp !== '0.0.0.0' &&
    cleanDeviceIp.toLowerCase() !== 'localhost'
  ) {
    return cleanDeviceIp;
  }
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location?.hostname
  ) {
    return window.location.hostname;
  }
  return 'localhost';
}

function formatPublishedAt(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return date.toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function OnlineMenuPanel({
  config,
  catalog,
  storeProfile,
  tables,
  localDeviceIp = null,
  onSaveConfig,
  onOpenStoreInfo,
  onPublish,
  onToast,
}: OnlineMenuPanelProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreenModal = width < 760;

  const [activeModal, setActiveModal] = useState<ActiveSubModal>('NONE');
  const [publishing, setPublishing] = useState(false);

  // Sub-modal 1: Slug & WhatsApp order channels draft
  const [slugInput, setSlugInput] = useState(config.slug);
  const [slugRemoteCheck, setSlugRemoteCheck] = useState<{
    slug: string;
    status: 'AVAILABLE' | 'TAKEN' | 'RESERVED' | 'OWNED' | 'UNAVAILABLE';
    message?: string;
  } | null>(null);
  const [slugChecking, setSlugChecking] = useState(false);
  const [savingDataModal, setSavingDataModal] = useState(false);
  const [whatsappInput, setWhatsappInput] = useState(config.whatsappPhone);
  const [enableWhatsappCart, setEnableWhatsappCart] = useState(
    config.enableWhatsappCart
  );
  const [allowDeliveryOrders, setAllowDeliveryOrders] = useState(
    config.allowDeliveryOrders
  );
  const [allowTableWhatsappOrders, setAllowTableWhatsappOrders] = useState(
    Boolean(config.allowTableWhatsappOrders)
  );

  // Sub-modal 1B: Schedule, Delivery Zones & Bank Transfer draft
  const [scheduleDraft, setScheduleDraft] = useState<OnlineMenuSchedule>(() =>
    mergeOnlineMenuSchedule(config.schedule)
  );
  const [deliveryFeeModeDraft, setDeliveryFeeModeDraft] =
    useState<OnlineMenuDeliveryFeeMode>(() =>
      normalizeOnlineMenuDeliveryFeeMode(config.deliveryFeeMode)
    );
  const [zonesDraft, setZonesDraft] = useState<OnlineMenuDeliveryZone[]>(() =>
    mergeOnlineMenuDeliveryZones(config.deliveryZones)
  );
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneFeePesos, setNewZoneFeePesos] = useState('');
  const [freeDeliveryEnabled, setFreeDeliveryEnabled] = useState<boolean>(() =>
    Boolean(config.freeDeliveryOverCents && config.freeDeliveryOverCents > 0)
  );
  const [freeDeliveryInput, setFreeDeliveryInput] = useState(() =>
    config.freeDeliveryOverCents ? String(config.freeDeliveryOverCents / 100) : '250'
  );
  const [minDeliveryInput, setMinDeliveryInput] = useState(() =>
    config.minDeliveryOrderCents ? String(config.minDeliveryOrderCents / 100) : ''
  );
  const [storeLatInput, setStoreLatInput] = useState(() =>
    typeof config.storeLat === 'number' ? String(config.storeLat) : ''
  );
  const [storeLngInput, setStoreLngInput] = useState(() =>
    typeof config.storeLng === 'number' ? String(config.storeLng) : ''
  );
  const [couriersDraft, setCouriersDraft] = useState<OnlineMenuCourierContact[]>(() =>
    mergeOnlineMenuCouriers(config.couriers)
  );
  const [newCourierName, setNewCourierName] = useState('');
  const [newCourierPhone, setNewCourierPhone] = useState('');
  const [bankDraft, setBankDraft] = useState<OnlineMenuBankTransferInfo>(() =>
    mergeOnlineMenuBankTransfer(config.bankTransfer)
  );

  // Sub-modal 1C: Coupons draft
  const [couponsDraft, setCouponsDraft] = useState<OnlineMenuCoupon[]>(() =>
    mergeOnlineMenuCoupons(config.coupons)
  );
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<OnlineMenuDiscountType>('PERCENT');
  const [newCouponValue, setNewCouponValue] = useState('10');
  const [newCouponMin, setNewCouponMin] = useState('');

  // Sub-modal 2: Styled QR Designer draft
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [qrStyleDraft, setQrStyleDraft] = useState<OnlineMenuQrStyle>(() =>
    mergeOnlineMenuQrStyle(config.qrStyle)
  );
  const [showStyleControls, setShowStyleControls] = useState(false);

  // Sub-modal 3: Activation code (and hidden support-only server overrides)
  const [licenseKeyInput, setLicenseKeyInput] = useState(config.licenseKey);
  const [publicBaseUrlInput, setPublicBaseUrlInput] = useState(config.publicBaseUrl);
  const [publishEndpointInput, setPublishEndpointInput] = useState(
    config.publishEndpointUrl
  );
  const [showAdvancedServer, setShowAdvancedServer] = useState(false);
  const [tourVisible, setTourVisible] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<'CARD' | 'NFC' | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const flashCopied = (target: 'CARD' | 'NFC') => {
    setCopiedTarget(target);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      setCopiedTarget((curr) => (curr === target ? null : curr));
    }, 2000);
  };

  const detectedLocalHost = useMemo(
    () => resolveDetectedLocalHost(localDeviceIp),
    [localDeviceIp]
  );

  const effectivePublicBaseUrl = useMemo(
    () =>
      isLegacyPlaceholderMenuUrl(config.publicBaseUrl)
        ? resolveDefaultOnlineMenuBaseUrl()
        : config.publicBaseUrl.trim().replace(/\/+$/, ''),
    [config.publicBaseUrl]
  );

  const effectivePublishEndpointUrl = useMemo(
    () =>
      isLegacyPlaceholderMenuUrl(config.publishEndpointUrl)
        ? resolveDefaultOnlineMenuApiUrl()
        : config.publishEndpointUrl.trim().replace(/\/+$/, ''),
    [config.publishEndpointUrl]
  );

  const savedQrStyle = useMemo(
    () => mergeOnlineMenuQrStyle(config.qrStyle),
    [config.qrStyle]
  );

  const snapshotPreview = useMemo(
    () =>
      buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config,
        publishedAt: config.lastPublishedAt ?? '2026-01-01T00:00:00.000Z',
        estimateWithCloudMedia: true,
      }),
    [catalog, storeProfile, config]
  );

  const liveMenuUrl = useMemo(
    () =>
      buildPublicMenuUrl(
        effectivePublicBaseUrl,
        sanitizeMenuSlug(config.slug) || 'mi-negocio'
      ),
    [effectivePublicBaseUrl, config.slug]
  );

  const sortedTables = useMemo(
    () => [...tables].sort((a, b) => a.sortOrder - b.sortOrder),
    [tables]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? null,
    [tables, selectedTableId]
  );

  const targetQrUrl = useMemo(
    () =>
      buildPublicMenuUrl(
        effectivePublicBaseUrl,
        sanitizeMenuSlug(config.slug) || 'mi-negocio',
        selectedTable?.name ?? null
      ),
    [effectivePublicBaseUrl, config.slug, selectedTable]
  );

  const wizardSlug = useMemo(
    () => sanitizeMenuSlug(slugInput) || 'mi-negocio',
    [slugInput]
  );

  const qrMatrixSize = useMemo(() => {
    const info = buildQrMatrixData(
      targetQrUrl,
      qrStyleDraft.showLogo && Boolean(storeProfile.logoUrl),
      qrStyleDraft.errorCorrectionLevel
    );
    return info?.count ?? null;
  }, [
    targetQrUrl,
    qrStyleDraft.showLogo,
    storeProfile.logoUrl,
    qrStyleDraft.errorCorrectionLevel,
  ]);

  const hasLicense = config.licenseKey.trim().length > 0;
  const maskedLicenseTail = useMemo(() => {
    const clean = config.licenseKey.trim().toUpperCase();
    if (!clean) return '';
    return clean.length > 4 ? `••••${clean.slice(-4)}` : clean;
  }, [config.licenseKey]);
  const hasValidSlug = sanitizeMenuSlug(config.slug).length > 0;
  const canPublish = hasLicense && hasValidSlug && snapshotPreview.ok && !publishing;
  const sizeKb = Math.max(1, Math.ceil(snapshotPreview.bytes / 1024));
  const shortPublicPath = `/${sanitizeMenuSlug(config.slug) || 'mi-negocio'}`;
  const shortQrPath = selectedTable
    ? `${shortPublicPath} · ${selectedTable.name}`
    : shortPublicPath;

  const savedThemePreset = normalizeOnlineMenuThemePreset(config.themePreset);
  const savedLayoutMode = normalizeOnlineMenuLayoutMode(config.layoutMode);
  const savedThemeMeta =
    ONLINE_MENU_THEME_PRESETS.find((t) => t.id === savedThemePreset) ??
    ONLINE_MENU_THEME_PRESETS[0];

  const savedFeaturedPromo = useMemo(
    () => mergeOnlineMenuFeaturedPromo(config.featuredPromo),
    [config.featuredPromo]
  );

  const openAppearanceModal = () => {
    setActiveModal('APPEARANCE');
  };

  const openDataModal = () => {
    setSlugInput(config.slug);
    setSlugRemoteCheck(null);
    setSlugChecking(false);
    setWhatsappInput(config.whatsappPhone);
    setEnableWhatsappCart(config.enableWhatsappCart);
    setAllowDeliveryOrders(config.allowDeliveryOrders);
    setAllowTableWhatsappOrders(Boolean(config.allowTableWhatsappOrders));
    setActiveModal('DATA');
  };

  const slugDraftValidation = useMemo(
    () => validateMenuSlug(slugInput),
    [slugInput]
  );

  const currentSavedSlug = useMemo(
    () => sanitizeMenuSlug(config.slug),
    [config.slug]
  );

  const slugChangedFromSaved =
    slugDraftValidation.ok &&
    Boolean(currentSavedSlug) &&
    slugDraftValidation.slug !== currentSavedSlug;

  // Debounced server-side slug availability check (async callback only, React 19 safe)
  useEffect(() => {
    if (activeModal !== 'DATA' || !slugDraftValidation.ok) return;
    if (!slugChangedFromSaved) return;
    const candidate = slugDraftValidation.slug;
    let cancelled = false;

    const timer = setTimeout(() => {
      if (cancelled) return;
      setSlugChecking(true);
      void checkOnlineMenuSlugAvailability({
        endpointBaseUrl: effectivePublishEndpointUrl,
        slug: candidate,
        licenseKey: config.licenseKey,
      }).then((res) => {
        if (cancelled) return;
        setSlugChecking(false);
        if (!res.ok) {
          setSlugRemoteCheck({
            slug: candidate,
            status: 'UNAVAILABLE',
            message: res.error,
          });
          return;
        }
        if (res.ownedByYou) {
          setSlugRemoteCheck({ slug: candidate, status: 'OWNED' });
          return;
        }
        if (res.available) {
          setSlugRemoteCheck({ slug: candidate, status: 'AVAILABLE' });
          return;
        }
        setSlugRemoteCheck({
          slug: candidate,
          status: res.reason === 'RESERVED' ? 'RESERVED' : 'TAKEN',
        });
      });
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    activeModal,
    slugDraftValidation.ok,
    slugDraftValidation.slug,
    slugChangedFromSaved,
    effectivePublishEndpointUrl,
    config.licenseKey,
  ]);

  const effectiveSlugCheck = useMemo(() => {
    if (!slugDraftValidation.ok) {
      return {
        state: slugDraftValidation.reason === 'RESERVED' ? 'RESERVED' : 'INVALID',
        label:
          slugDraftValidation.reason === 'RESERVED'
            ? 'Este enlace está reservado por el sistema.'
            : 'Usa entre 2 y 48 caracteres (minúsculas, números y guiones).',
      } as const;
    }
    if (!slugChangedFromSaved) {
      return {
        state: 'CURRENT',
        label: 'Es tu enlace actual.',
      } as const;
    }
    if (slugChecking || slugRemoteCheck?.slug !== slugDraftValidation.slug) {
      return {
        state: 'CHECKING',
        label: 'Verificando disponibilidad...',
      } as const;
    }
    if (slugRemoteCheck.status === 'AVAILABLE' || slugRemoteCheck.status === 'OWNED') {
      return {
        state: 'AVAILABLE',
        label: 'Disponible para usar.',
      } as const;
    }
    if (slugRemoteCheck.status === 'RESERVED') {
      return {
        state: 'RESERVED',
        label: 'Este enlace está reservado por el sistema.',
      } as const;
    }
    if (slugRemoteCheck.status === 'TAKEN') {
      return {
        state: 'TAKEN',
        label: 'No disponible — otro negocio ya usa este enlace.',
      } as const;
    }
    return {
      state: 'UNAVAILABLE',
      label: slugRemoteCheck.message || 'No se pudo verificar disponibilidad ahora.',
    } as const;
  }, [slugDraftValidation, slugChangedFromSaved, slugChecking, slugRemoteCheck]);

  const openOperationsModal = () => {
    setScheduleDraft(mergeOnlineMenuSchedule(config.schedule));
    setDeliveryFeeModeDraft(normalizeOnlineMenuDeliveryFeeMode(config.deliveryFeeMode));
    setZonesDraft(mergeOnlineMenuDeliveryZones(config.deliveryZones));
    setNewZoneName('');
    setNewZoneFeePesos('');
    setFreeDeliveryEnabled(
      Boolean(config.freeDeliveryOverCents && config.freeDeliveryOverCents > 0)
    );
    setFreeDeliveryInput(
      config.freeDeliveryOverCents ? String(config.freeDeliveryOverCents / 100) : '250'
    );
    setMinDeliveryInput(
      config.minDeliveryOrderCents ? String(config.minDeliveryOrderCents / 100) : ''
    );
    setStoreLatInput(typeof config.storeLat === 'number' ? String(config.storeLat) : '');
    setStoreLngInput(typeof config.storeLng === 'number' ? String(config.storeLng) : '');
    setCouriersDraft(mergeOnlineMenuCouriers(config.couriers));
    setNewCourierName('');
    setNewCourierPhone('');
    setBankDraft(mergeOnlineMenuBankTransfer(config.bankTransfer));
    setActiveModal('OPERATIONS');
  };

  const openPromosModal = () => {
    setCouponsDraft(mergeOnlineMenuCoupons(config.coupons));
    setNewCouponCode('');
    setNewCouponType('PERCENT');
    setNewCouponValue('10');
    setNewCouponMin('');
    setActiveModal('PROMOS');
  };

  const handleAddCoupon = () => {
    const code = sanitizeCouponCode(newCouponCode);
    if (!code) {
      onToast('Escribe un código de cupón (ej. BIENVENIDO10)');
      return;
    }
    if (couponsDraft.some((c) => c.code === code)) {
      onToast(`El cupón ${code} ya existe`);
      return;
    }
    const parsedVal = Number.parseFloat(newCouponValue.replace(',', '.'));
    const value =
      newCouponType === 'PERCENT'
        ? Math.max(1, Math.min(80, Math.round(Number.isFinite(parsedVal) ? parsedVal : 10)))
        : newCouponType === 'FIXED_CENTS'
          ? Math.max(100, Math.round((Number.isFinite(parsedVal) ? parsedVal : 20) * 100))
          : 0;
    const parsedMin = Number.parseFloat(newCouponMin.replace(',', '.'));
    const minOrderCents =
      Number.isFinite(parsedMin) && parsedMin > 0 ? Math.round(parsedMin * 100) : 0;
    const label =
      newCouponType === 'PERCENT'
        ? `${value}% de descuento`
        : newCouponType === 'FIXED_CENTS'
          ? `$${(value / 100).toFixed(0)} de descuento`
          : newCouponType === 'FREE_DELIVERY'
            ? 'Envío gratis'
            : 'Cortesía gratis';

    setCouponsDraft((prev) => [
      ...prev,
      {
        id: `cp-${Date.now().toString(36)}`,
        code,
        label,
        type: newCouponType,
        value,
        minOrderCents,
        active: true,
      },
    ]);
    setNewCouponCode('');
    setNewCouponMin('');
  };

  const handleSavePromosModal = () => {
    onSaveConfig({
      coupons: mergeOnlineMenuCoupons(couponsDraft),
    });
    setActiveModal('NONE');
    onToast('Cupones guardados (recuerda publicar cambios)');
  };

  const handleAddDeliveryZone = () => {
    const cleanName = newZoneName.trim();
    if (!cleanName) {
      onToast('Escribe el nombre de la colonia o zona');
      return;
    }
    const parsedFee = Number.parseFloat(newZoneFeePesos.replace(',', '.'));
    const feeCents =
      Number.isFinite(parsedFee) && parsedFee >= 0 ? Math.round(parsedFee * 100) : 0;
    setZonesDraft((prev) => [
      ...prev,
      { id: `zone-${Date.now().toString(36)}`, name: cleanName.slice(0, 60), feeCents },
    ]);
    setNewZoneName('');
    setNewZoneFeePesos('');
  };

  const handleSaveOperationsModal = () => {
    const parsedFree = Number.parseFloat(freeDeliveryInput.replace(',', '.'));
    const freeDeliveryOverCents =
      deliveryFeeModeDraft !== 'EXTERNAL_COURIER' &&
      freeDeliveryEnabled &&
      Number.isFinite(parsedFree) &&
      parsedFree > 0
        ? Math.round(parsedFree * 100)
        : null;
    const parsedMin = Number.parseFloat(minDeliveryInput.replace(',', '.'));
    const minDeliveryOrderCents =
      Number.isFinite(parsedMin) && parsedMin > 0 ? Math.round(parsedMin * 100) : null;
    const parsedLat = Number.parseFloat(storeLatInput.replace(',', '.'));
    const parsedLng = Number.parseFloat(storeLngInput.replace(',', '.'));
    const storeLat = sanitizeOptionalCoord(
      Number.isFinite(parsedLat) ? parsedLat : null,
      -90,
      90
    );
    const storeLng = sanitizeOptionalCoord(
      Number.isFinite(parsedLng) ? parsedLng : null,
      -180,
      180
    );
    const cleanedZones = mergeOnlineMenuDeliveryZones(zonesDraft);
    const cleanedBank = mergeOnlineMenuBankTransfer(bankDraft);
    const cleanedSchedule = mergeOnlineMenuSchedule(scheduleDraft);

    onSaveConfig({
      schedule: cleanedSchedule,
      businessHours: cleanedSchedule.enabled
        ? formatScheduleSummary(cleanedSchedule)
        : config.businessHours,
      deliveryFeeMode: deliveryFeeModeDraft,
      deliveryZones: cleanedZones,
      freeDeliveryOverCents,
      minDeliveryOrderCents,
      storeLat,
      storeLng,
      couriers: mergeOnlineMenuCouriers(couriersDraft),
      bankTransfer: cleanedBank,
    });
    setActiveModal('NONE');
    onToast('Horarios, envíos y mapa guardados (recuerda publicar cambios)');
  };

  const openQrModal = () => {
    setQrStyleDraft(savedQrStyle);
    setShowStyleControls(true);
    setActiveModal('QR');
  };

  const openConnectionModal = () => {
    setLicenseKeyInput(config.licenseKey);
    setSlugInput(config.slug);
    setPublicBaseUrlInput(effectivePublicBaseUrl);
    setPublishEndpointInput(effectivePublishEndpointUrl);
    setShowAdvancedServer(false);
    setActiveModal('CONNECTION');
  };

  const commitDataModalChanges = async (cleanSlug: string, didChangeSlug: boolean) => {
    const waClean = sanitizeWhatsappPhone(whatsappInput);
    const shouldRenameOnServer = didChangeSlug && hasLicense;

    if (shouldRenameOnServer) {
      setSavingDataModal(true);
      try {
        const res = await renameOnlineMenuSlug({
          endpointBaseUrl: effectivePublishEndpointUrl,
          licenseKey: config.licenseKey,
          slug: cleanSlug,
        });
        if (!res.ok) {
          onToast(res.error);
          return;
        }
        onSaveConfig({
          slug: res.slug,
          whatsappPhone: waClean,
          enableWhatsappCart,
          allowDeliveryOrders,
          allowTableWhatsappOrders,
          ...(config.lastPublishedAt ? { lastPublishedUrl: res.publicUrl } : {}),
        });
        setActiveModal('NONE');
        onToast(
          res.redirectCreated
            ? `Enlace actualizado a /${res.slug} (con redirección desde /${res.previousSlug})`
            : `Enlace actualizado a /${res.slug}`
        );
      } finally {
        setSavingDataModal(false);
      }
      return;
    }

    onSaveConfig({
      slug: cleanSlug,
      whatsappPhone: waClean,
      enableWhatsappCart,
      allowDeliveryOrders,
      allowTableWhatsappOrders,
    });
    setActiveModal('NONE');
    onToast('Enlace y pedidos por WhatsApp guardados');
  };

  const handleSaveDataModal = () => {
    if (savingDataModal) return;
    if (!slugDraftValidation.ok) {
      onToast(
        slugDraftValidation.reason === 'RESERVED'
          ? 'Ese enlace está reservado por el sistema. Elige otro.'
          : 'Escribe un enlace (slug) válido de 2 a 48 caracteres.'
      );
      return;
    }
    const cleanSlug = slugDraftValidation.slug;

    if (
      slugChangedFromSaved &&
      (effectiveSlugCheck.state === 'TAKEN' ||
        effectiveSlugCheck.state === 'RESERVED')
    ) {
      onToast('Ese enlace no está disponible. Elige otro nombre.');
      return;
    }

    if (slugChangedFromSaved && (hasLicense || Boolean(config.lastPublishedAt))) {
      const warningMsg = `Vas a cambiar tu enlace de /${currentSavedSlug} a /${cleanSlug}.\n\nEsto puede afectar el SEO en Google, vistas previas compartidas en redes y códigos QR impresos (aunque intentaremos redirigir automáticamente el enlace anterior).`;
      if (Platform.OS === 'web') {
        const confirmed =
          typeof window !== 'undefined' && typeof window.confirm === 'function'
            ? window.confirm(warningMsg)
            : true;
        if (confirmed) {
          void commitDataModalChanges(cleanSlug, true);
        }
        return;
      }
      Alert.alert('¿Cambiar enlace del negocio?', warningMsg, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, cambiar',
          style: 'destructive',
          onPress: () => {
            void commitDataModalChanges(cleanSlug, true);
          },
        },
      ]);
      return;
    }

    void commitDataModalChanges(cleanSlug, slugChangedFromSaved);
  };

  const handleSaveQrModal = () => {
    onSaveConfig({ qrStyle: mergeOnlineMenuQrStyle(qrStyleDraft) });
    setActiveModal('NONE');
    onToast('Diseño del QR guardado');
  };

  const handleOpenLiveMenu = async () => {
    const targetUrl = config.lastPublishedUrl || liveMenuUrl;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.open(targetUrl, '_blank');
      }
      return;
    }
    try {
      await Linking.openURL(targetUrl);
    } catch {
      onToast('No se pudo abrir el navegador en este dispositivo');
    }
  };

  const handleCopyMenuLink = async (urlToCopy?: string, target: 'CARD' | 'NFC' = 'CARD') => {
    const url = urlToCopy || config.lastPublishedUrl || liveMenuUrl;
    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText
    ) {
      try {
        await navigator.clipboard.writeText(url);
        flashCopied(target);
        onToast(
          target === 'NFC'
            ? 'URL copiada lista para grabar en etiqueta NFC'
            : 'Enlace copiado al portapapeles'
        );
        return;
      } catch {
        // Fall through to share sheet
      }
    }
    try {
      await Share.share({
        title:
          target === 'NFC'
            ? `URL NFC · ${storeProfile.organizationName}`
            : `Menú digital de ${storeProfile.organizationName}`,
        message: url,
        url,
      });
      flashCopied(target);
    } catch {
      onToast('No se pudo copiar o compartir el enlace');
    }
  };

  const handleShareMenuLink = async (urlToShare?: string, tableLabel?: string | null) => {
    const target = urlToShare || config.lastPublishedUrl || liveMenuUrl;
    const title = tableLabel
      ? `Menú digital — ${tableLabel}`
      : `Menú digital de ${storeProfile.organizationName}`;
    const message = tableLabel
      ? `Consulta el menú de ${storeProfile.organizationName} (${tableLabel}): ${target}`
      : `Mira nuestro menú digital y haz tu pedido por WhatsApp: ${target}`;

    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title, text: message, url: target });
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(target);
          flashCopied('CARD');
          onToast('Enlace copiado para compartir');
          return;
        }
      } catch {
        // Fall through
      }
      onToast('No se pudo compartir en este navegador');
      return;
    }
    try {
      await Share.share({ title, message, url: target });
    } catch {
      onToast('No se pudo abrir el menú de compartir');
    }
  };

  const handleSaveConnectionModal = async (publishNow = false) => {
    const cleanKey = licenseKeyInput.trim().toUpperCase();
    const cleanSlug =
      sanitizeMenuSlug(slugInput || storeProfile.organizationName) || 'mi-negocio';
    onSaveConfig({
      licenseKey: cleanKey,
      slug: cleanSlug,
      publicBaseUrl:
        publicBaseUrlInput.trim() || resolveDefaultOnlineMenuBaseUrl(),
      publishEndpointUrl:
        publishEndpointInput.trim() || resolveDefaultOnlineMenuApiUrl(),
    });
    setActiveModal('NONE');
    if (publishNow && cleanKey) {
      setPublishing(true);
      try {
        const res = await onPublish();
        if (!res.ok) {
          onToast(res.error ?? 'Configuración guardada, pero no se pudo publicar.');
          return;
        }
        onToast('¡Menú activado y publicado en línea!');
      } finally {
        setPublishing(false);
      }
      return;
    }
    onToast(
      cleanKey
        ? 'Configuración guardada · ya puedes publicar tu menú'
        : 'Código eliminado'
    );
  };

  const handlePublish = async () => {
    if (!hasLicense) {
      openConnectionModal();
      onToast('Ingresa tu código de activación para publicar tu menú.');
      return;
    }
    if (!hasValidSlug) {
      openDataModal();
      onToast('Define un enlace (slug) válido antes de publicar.');
      return;
    }
    setPublishing(true);
    try {
      const res = await onPublish();
      if (!res.ok) {
        onToast(res.error ?? 'No se pudo publicar el menú en línea.');
        return;
      }
      const extras: string[] = [];
      if (typeof res.remainingToday === 'number') {
        extras.push(`${res.remainingToday} pub. restantes hoy`);
      }
      if (res.skippedLocalImages && res.skippedLocalImages > 0) {
        extras.push(`${res.skippedLocalImages} img. locales omitidas`);
      }
      onToast(
        extras.length > 0
          ? `¡Menú publicado! (${extras.join(' · ')})`
          : '¡Menú publicado en línea!'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleShareUrl = async () => {
    await handleShareMenuLink(targetQrUrl, selectedTable?.name ?? null);
  };

  const handleCopyForNfc = async () => {
    await handleCopyMenuLink(targetQrUrl, 'NFC');
  };

  const renderEclSelector = (
    currentLevel: QrErrorCorrectionLevel,
    hasLogoEnabled: boolean,
    matrixSize: number | null,
    onSelect: (level: QrErrorCorrectionLevel) => void,
    chipSurfaceBg: string
  ) => {
    const activeMeta =
      QR_ERROR_CORRECTION_LEVELS.find((o) => o.level === currentLevel) ??
      QR_ERROR_CORRECTION_LEVELS[1];
    const warnLowWithLogo =
      hasLogoEnabled && (currentLevel === 'L' || currentLevel === 'M');
    return (
      <View style={styles.field}>
        <View style={styles.urlHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <ShieldCheck size={14} color={colors.primary} />
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Nivel de seguridad QR
            </Text>
          </View>
          {matrixSize ? (
            <View
              style={[
                styles.matrixBadge,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <Text style={[styles.matrixBadgeText, { color: colors.primary }]}>
                {matrixSize}×{matrixSize} cuadros
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.eclRow}>
          {QR_ERROR_CORRECTION_LEVELS.map((opt) => {
            const active = currentLevel === opt.level;
            return (
              <Pressable
                key={opt.level}
                onPress={() => onSelect(opt.level)}
                style={[
                  styles.eclChip,
                  {
                    backgroundColor: active ? colors.primary : chipSurfaceBg,
                    borderColor: active ? colors.primary : colors.borderStrong,
                  },
                ]}>
                <Text
                  style={[
                    styles.eclChipCode,
                    { color: active ? '#FFFFFF' : colors.primary },
                  ]}>
                  {opt.level}
                </Text>
                <Text
                  style={[
                    styles.eclChipLabel,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {opt.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
          {activeMeta.hint}
        </Text>

        {warnLowWithLogo ? (
          <View
            style={[
              styles.alertBox,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
                paddingVertical: 8,
              },
            ]}>
            <AlertTriangle size={14} color={colors.warning} />
            <Text
              style={[
                styles.alertText,
                { color: colors.warning, fontSize: 11.5 },
              ]}>
              Con logo al centro recomendamos <Text style={{ fontWeight: '800' }}>Alta (Q)</Text> o <Text style={{ fontWeight: '800' }}>Máxima (H)</Text> para que cualquier cámara lo lea rápido.
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  const renderModalShell = (
    visible: boolean,
    title: string,
    subtitle: string,
    body: React.ReactNode,
    footer: React.ReactNode
  ) => (
    <Modal
      visible={visible}
      animationType={isFullScreenModal ? 'slide' : 'fade'}
      transparent={!isFullScreenModal}
      presentationStyle={isFullScreenModal ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={() => setActiveModal('NONE')}>
      {isFullScreenModal ? (
        <ModalSafeAreaView
          avoidKeyboard
          style={[styles.modalFull, { backgroundColor: colors.canvas }]}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.modalTitle, { color: colors.ink }]}>{title}</Text>
              <Text style={[styles.modalSub, { color: colors.inkSecondary }]}>
                {subtitle}
              </Text>
            </View>
            <Pressable
              onPress={() => setActiveModal('NONE')}
              style={styles.closeBtn}
              hitSlop={8}>
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.modalBody}
            keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
          <View
            style={[
              styles.modalFooter,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}>
            {footer}
          </View>
        </ModalSafeAreaView>
      ) : (
        <ModalSafeBackdrop isFullScreen={false} avoidKeyboard style={styles.backdrop}>
          <View
            style={[
              styles.modalDialog,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}>
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: colors.border },
              ]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.ink }]}>{title}</Text>
                <Text style={[styles.modalSub, { color: colors.inkSecondary }]}>
                  {subtitle}
                </Text>
              </View>
              <Pressable
                onPress={() => setActiveModal('NONE')}
                style={styles.closeBtn}
                hitSlop={8}>
                <X size={20} color={colors.inkSecondary} />
              </Pressable>
            </View>
            <ScrollView
              style={{ maxHeight: 540 }}
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled">
              {body}
            </ScrollView>
            <View
              style={[
                styles.modalFooter,
                { borderTopColor: colors.border },
              ]}>
              {footer}
            </View>
          </View>
        </ModalSafeBackdrop>
      )}
    </Modal>
  );

  return (
    <View style={styles.stack}>
      {/* Card 1: Clean Status & Primary Publish Action */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
              <Globe size={18} color={colors.primary} />
            </View>
            <View style={styles.cardTitleText}>
              <Text style={[styles.cardTitle, { color: colors.ink }]}>
                Menú digital QR y WhatsApp
              </Text>
              <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
                Carta en línea para consultar en mesa y recibir pedidos para
                llevar o a domicilio por WhatsApp.
              </Text>
            </View>
          </View>

          <View style={styles.headerRightPills}>
            <Pressable
              onPress={() => setTourVisible(true)}
              style={[
                styles.guidePill,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}
              accessibilityLabel="Ver guía rápida del menú web">
              <HelpCircle size={13} color={colors.primary} />
              <Text style={[styles.guidePillText, { color: colors.ink }]}>
                Guía
              </Text>
            </Pressable>

            <View
              style={[
                styles.statusPill,
                config.lastPublishedAt
                  ? {
                      backgroundColor: colors.successSoft,
                      borderColor: colors.successBorder,
                    }
                  : {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
              ]}>
              {config.lastPublishedAt ? (
                <CheckCircle2 size={13} color={colors.success} />
              ) : null}
              <Text
                style={[
                  styles.statusPillText,
                  {
                    color: config.lastPublishedAt
                      ? colors.success
                      : colors.inkSecondary,
                  },
                ]}>
                {config.lastPublishedAt ? 'Publicado' : 'Sin publicar'}
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.urlPreviewBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          <View style={styles.urlHeaderRow}>
            <Text style={[styles.urlCaption, { color: colors.inkMuted }]}>
              Tu menú en línea
            </Text>
            <Text style={[styles.statMini, { color: colors.inkSecondary }]}>
              {snapshotPreview.productsCount}/{MAX_ONLINE_MENU_PRODUCTS} prod ·{' '}
              {sizeKb} KB
            </Text>
          </View>

          <View style={styles.slugStripRow}>
            <Pressable
              onPress={openDataModal}
              style={[
                styles.slugChip,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}
              accessibilityLabel="Ver o editar enlace del menú">
              <Globe size={13} color={colors.primary} />
              <Text
                style={[styles.slugChipText, { color: colors.ink }]}
                numberOfLines={1}>
                {shortPublicPath}
              </Text>
              <Text style={[styles.slugEditMini, { color: colors.primary }]}>
                Editar
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleCopyMenuLink(undefined, 'CARD')}
              style={({ pressed }) => [
                styles.inlineCopyChip,
                {
                  borderColor:
                    copiedTarget === 'CARD'
                      ? colors.successBorder
                      : colors.primaryBorder,
                  backgroundColor:
                    copiedTarget === 'CARD'
                      ? colors.successSoft
                      : pressed
                        ? colors.primarySoft
                        : colors.surface,
                },
              ]}>
              {copiedTarget === 'CARD' ? (
                <Check size={13} color={colors.success} />
              ) : (
                <Copy size={13} color={colors.primary} />
              )}
              <Text
                style={[
                  styles.inlineCopyChipText,
                  {
                    color:
                      copiedTarget === 'CARD' ? colors.success : colors.primary,
                  },
                ]}>
                {copiedTarget === 'CARD' ? 'Copiado' : 'Copiar'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.urlMetaRow}>
            {hasLicense ? (
              <View style={styles.savedKeyInline}>
                <CheckCircle2 size={12} color={colors.success} />
                <Text style={[styles.metaSmall, { color: colors.success, marginTop: 0 }]}>
                  Clave guardada · {maskedLicenseTail}
                </Text>
              </View>
            ) : (
              <Text style={[styles.metaSmall, { color: colors.inkMuted, marginTop: 0 }]}>
                Falta activar tu clave
              </Text>
            )}
            {config.lastPublishedAt ? (
              <Text style={[styles.metaSmall, { color: colors.inkSecondary, marginTop: 0 }]}>
                Pub. {formatPublishedAt(config.lastPublishedAt)}
              </Text>
            ) : null}
          </View>
        </View>

        {!snapshotPreview.ok ? (
          <View
            style={[
              styles.alertBox,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
              },
            ]}>
            <AlertTriangle size={16} color={colors.danger} />
            <Text style={[styles.alertText, { color: colors.danger }]}>
              {snapshotPreview.error}
            </Text>
          </View>
        ) : snapshotPreview.skippedLocalImages > 0 ? (
          <View
            style={[
              styles.alertBox,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}>
            <AlertTriangle size={16} color={colors.warning} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.alertText, { color: colors.warning, fontWeight: '800' }]}>
                {snapshotPreview.skippedLocalImageNames.length === 1
                  ? `Foto sin subir: ${snapshotPreview.skippedLocalImageNames[0]}`
                  : `${snapshotPreview.skippedLocalImages} foto(s) aún no están en la nube`}
              </Text>
              <Text
                style={[
                  styles.alertText,
                  { color: colors.inkSecondary, fontWeight: '600', fontSize: 11.5 },
                ]}>
                {snapshotPreview.skippedLocalImageNames.length > 1
                  ? `${snapshotPreview.skippedLocalImageNames.slice(0, 3).join(', ')}${snapshotPreview.skippedLocalImageNames.length > 3 ? '…' : ''}. `
                  : ''}
                Solo está guardada en este equipo. Si publicas ahora se verá sin foto en la web (vuelve a elegirla desde Productos).
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.publishRow}>
          <Pressable
            onPress={() => void handlePublish()}
            disabled={!canPublish && hasLicense && hasValidSlug}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                flex: 1,
                backgroundColor:
                  hasLicense && hasValidSlug && snapshotPreview.ok
                    ? pressed
                      ? colors.primaryPressed
                      : colors.primary
                    : colors.primarySoft,
              },
            ]}>
            {publishing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <CloudUpload
                size={18}
                color={
                  hasLicense && hasValidSlug && snapshotPreview.ok
                    ? '#FFFFFF'
                    : colors.primary
                }
              />
            )}
            <Text
              style={[
                styles.primaryBtnText,
                {
                  color:
                    hasLicense && hasValidSlug && snapshotPreview.ok
                      ? '#FFFFFF'
                      : colors.primary,
                },
              ]}>
              {publishing
                ? 'Publicando...'
                : !hasLicense
                  ? 'Configurar y activar menú'
                  : 'Publicar cambios'}
            </Text>
          </Pressable>
        </View>

        {/* Cross-platform quick actions bar */}
        <View style={styles.quickActionsBar}>
          <Pressable
            onPress={() => void handleOpenLiveMenu()}
            style={({ pressed }) => [
              styles.quickActionBtn,
              {
                borderColor: colors.borderStrong,
                backgroundColor: pressed
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
              },
            ]}>
            <ExternalLink size={15} color={colors.primary} />
            <Text style={[styles.quickActionText, { color: colors.ink }]}>
              Visitar
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleShareMenuLink()}
            style={({ pressed }) => [
              styles.quickActionBtn,
              {
                borderColor: colors.borderStrong,
                backgroundColor: pressed
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
              },
            ]}>
            <Share2 size={15} color={colors.primary} />
            <Text style={[styles.quickActionText, { color: colors.ink }]}>
              Compartir
            </Text>
          </Pressable>

          <Pressable
            onPress={openQrModal}
            style={({ pressed }) => [
              styles.quickActionBtn,
              {
                borderColor: colors.primaryBorder,
                backgroundColor: pressed
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
              },
            ]}>
            <QrCode size={15} color={colors.primary} />
            <Text style={[styles.quickActionText, { color: colors.primary }]}>
              QR / Placas
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Card 2: Clean Sub-Modal Navigation List */}
      <View
        style={[
          styles.menuCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Pressable
          onPress={openAppearanceModal}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: colors.surfaceSubtle },
          ]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
            <Sparkles size={18} color={colors.primary} />
          </View>
          <View style={styles.menuRowBody}>
            <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
              Estilo, promos y vista previa
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              {savedThemeMeta.label}
              {config.themeCustom ? ' (Personalizado)' : ''} ·{' '}
              {savedLayoutMode === 'GRID' ? 'Cuadrícula' : 'Lista'}
              {savedFeaturedPromo.enabled && savedFeaturedPromo.productId
                ? ` · Promo ${savedFeaturedPromo.badgeText || 'activa'}`
                : ''}
              {(config.cartUpsellProductIds?.length ?? 0) > 0
                ? ` · ${config.cartUpsellProductIds?.length} complementos`
                : ''}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable
          onPress={openDataModal}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: colors.surfaceSubtle },
          ]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
            <MessageSquare size={18} color={colors.primary} />
          </View>
          <View style={styles.menuRowBody}>
            <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
              Enlace y pedidos por WhatsApp
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              /{config.slug || 'mi-negocio'} ·{' '}
              {config.whatsappPhone
                ? `WA propio (${config.whatsappPhone})`
                : storeProfile.phone
                  ? `Usa WhatsApp del negocio`
                  : 'Sin WhatsApp'}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable
          onPress={openOperationsModal}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: colors.surfaceSubtle },
          ]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
            <Clock size={18} color={colors.primary} />
          </View>
          <View style={styles.menuRowBody}>
            <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
              Horarios, envíos y transferencias
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              {config.schedule?.enabled
                ? `${config.schedule.isOpen ? 'Abierto' : 'Pausado'} · ${config.schedule.estimatedWaitMinutes}`
                : 'Sin horario estricto'}{' '}
              · {(config.deliveryZones ?? []).length} colonia(s)
              {config.freeDeliveryOverCents
                ? ` · Envío gratis ≥ ${formatCurrencyCents(config.freeDeliveryOverCents)}`
                : ''}
              {config.bankTransfer?.enabled ? ' · Transferencia activa' : ''}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable
          onPress={openPromosModal}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: colors.surfaceSubtle },
          ]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
            <Gift size={18} color={colors.primary} />
          </View>
          <View style={styles.menuRowBody}>
            <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
              Cupones de descuento
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              {(config.coupons ?? []).filter((c) => c.active).length} cupón(es) activo(s) verificados en TPV
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable
          onPress={openQrModal}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: colors.surfaceSubtle },
          ]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
            <QrCode size={18} color={colors.primary} />
          </View>
          <View style={styles.menuRowBody}>
            <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
              Diseñador de QR y placas de mesa
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              Estiliza puntos, color y logo · {sortedTables.length} mesa(s) listas
              para imprimir o grabar NFC
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable
          onPress={openConnectionModal}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && { backgroundColor: colors.surfaceSubtle },
          ]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
            <KeyRound size={18} color={colors.primary} />
          </View>
          <View style={styles.menuRowBody}>
            <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
              Activación y licencia
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              {hasLicense
                ? `Clave guardada · ${maskedLicenseTail}`
                : 'Ingresa tu código para habilitar la publicación en línea'}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        {onOpenStoreInfo ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Pressable
              onPress={onOpenStoreInfo}
              style={({ pressed }) => [
                styles.menuRow,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <View
                style={[styles.iconBadge, { backgroundColor: colors.surfaceMuted }]}>
                <Store size={18} color={colors.inkSecondary} />
              </View>
              <View style={styles.menuRowBody}>
                <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                  Datos del negocio, horarios y redes
                </Text>
                <Text
                  style={[styles.menuRowSub, { color: colors.inkSecondary }]}
                  numberOfLines={2}>
                  Se editan una sola vez en «Negocio y contacto» y se heredan
                  aquí y en los recibos
                </Text>
              </View>
              <ChevronRight size={18} color={colors.inkMuted} />
            </Pressable>
          </>
        ) : null}
      </View>

      {/* SUB-MODAL 0: Interactive Style, Promos & Direct-Edit Preview */}
      <OnlineMenuAppearanceModal
        visible={activeModal === 'APPEARANCE'}
        config={config}
        storeProfile={storeProfile}
        products={snapshotPreview.ok ? snapshotPreview.snapshot.products : []}
        categories={snapshotPreview.ok ? snapshotPreview.snapshot.categories : []}
        onSave={onSaveConfig}
        onClose={() => setActiveModal('NONE')}
        onToast={onToast}
      />

      {/* SUB-MODAL 1: Public Link & WhatsApp Ordering */}
      {renderModalShell(
        activeModal === 'DATA',
        'Enlace y pedidos por WhatsApp',
        'Configura tu enlace web y cómo recibes pedidos desde la carta digital.',
        <View style={styles.modalStack}>
          <View
            style={[
              styles.activationBanner,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <Store size={17} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.activationBannerTitle, { color: colors.ink }]}>
                Nombre, dirección, horarios y redes vienen de «Negocio y contacto»
              </Text>
              <Text
                style={[styles.activationBannerSub, { color: colors.inkSecondary }]}>
                {storeProfile.organizationName}
                {config.businessHours ? ` · ${config.businessHours}` : ''}
                {storeProfile.phone ? ` · Tel. ${storeProfile.phone}` : ''}
              </Text>
            </View>
            {onOpenStoreInfo ? (
              <Pressable
                onPress={() => {
                  setActiveModal('NONE');
                  onOpenStoreInfo();
                }}
                style={[
                  styles.tpvSyncChip,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Text style={[styles.tpvSyncChipText, { color: colors.primary }]}>
                  Editar
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Enlace del negocio (slug)
            </Text>
            <TextInput
              value={slugInput}
              onChangeText={(txt) => setSlugInput(txt.toLowerCase())}
              onBlur={() => {
                const clean = sanitizeMenuSlug(slugInput);
                if (clean) setSlugInput(clean);
              }}
              placeholder="Ej. taqueria-el-buen-sabor"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  borderColor:
                    effectiveSlugCheck.state === 'TAKEN' ||
                    effectiveSlugCheck.state === 'RESERVED' ||
                    effectiveSlugCheck.state === 'INVALID'
                      ? colors.danger
                      : effectiveSlugCheck.state === 'AVAILABLE'
                        ? colors.success
                        : colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            <View style={styles.slugStatusRow}>
              {effectiveSlugCheck.state === 'CHECKING' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null}
              <Text
                style={[
                  styles.fieldHint,
                  {
                    color:
                      effectiveSlugCheck.state === 'TAKEN' ||
                      effectiveSlugCheck.state === 'RESERVED' ||
                      effectiveSlugCheck.state === 'INVALID'
                        ? colors.danger
                        : effectiveSlugCheck.state === 'AVAILABLE'
                          ? colors.success
                          : colors.inkSecondary,
                  },
                ]}>
                {effectiveSlugCheck.label}
              </Text>
            </View>
            <Text style={[styles.fieldHint, { color: colors.primary }]}>
              {buildPublicMenuUrl(
                effectivePublicBaseUrl,
                sanitizeMenuSlug(slugInput) || 'mi-negocio'
              )}
            </Text>
            {slugChangedFromSaved && (hasLicense || Boolean(config.lastPublishedAt)) ? (
              <View
                style={[
                  styles.slugWarnBox,
                  {
                    backgroundColor: colors.warningSoft ?? '#FEF3C7',
                    borderColor: colors.warningBorder ?? '#F59E0B',
                  },
                ]}>
                <AlertTriangle size={15} color={colors.warning ?? '#B45309'} />
                <Text style={[styles.slugWarnText, { color: colors.ink }]}>
                  Cambiar este enlace afecta tu posicionamiento en Google (SEO),
                  enlaces compartidos y códigos QR impresos. Al confirmar, se
                  activará una redirección automática desde /{currentSavedSlug}.
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.field}>
            <View style={styles.urlHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                WhatsApp para pedidos web (opcional)
              </Text>
              {whatsappInput.trim().length > 0 && storeProfile.phone.trim().length > 0 ? (
                <Pressable
                  onPress={() => {
                    setWhatsappInput('');
                    onToast('Usando el teléfono principal del negocio');
                  }}
                  style={[
                    styles.tpvSyncChip,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.tpvSyncChipText, { color: colors.inkSecondary }]}>
                    Heredar del negocio
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <WhatsappPhoneInput
              value={whatsappInput}
              onChange={setWhatsappInput}
            />
            <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
              {storeProfile.phone.trim()
                ? `Si lo dejas vacío, se usa automáticamente el número de Negocio y contacto (${storeProfile.phone}). Llénalo solo si usas otro número distinto para pedidos web.`
                : 'A este número llegan los pedidos armados desde el menú web.'}
            </Text>
          </View>

          <View
            style={[
              styles.toggleList,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                  Carrito por WhatsApp (Para llevar / Domicilio)
                </Text>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  Ideal para tu enlace en Instagram, Google Maps y tickets.
                </Text>
              </View>
              <Switch
                value={enableWhatsappCart}
                onValueChange={setEnableWhatsappCart}
                color={colors.primary}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                  Incluir opción «A domicilio»
                </Text>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  Pide dirección de entrega en el mensaje de WhatsApp.
                </Text>
              </View>
              <Switch
                value={allowDeliveryOrders}
                onValueChange={setAllowDeliveryOrders}
                color={colors.primary}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                  Permitir pedir por WhatsApp desde QR de mesa
                </Text>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  Recomendado apagado: así el QR en mesa muestra solo la carta
                  sin saturar WhatsApp y el mesero toma la orden.
                </Text>
              </View>
              <Switch
                value={allowTableWhatsappOrders}
                onValueChange={setAllowTableWhatsappOrders}
                color={colors.primary}
              />
            </View>
          </View>
        </View>,
        <Pressable
          onPress={handleSaveDataModal}
          disabled={
            savingDataModal ||
            effectiveSlugCheck.state === 'TAKEN' ||
            effectiveSlugCheck.state === 'RESERVED' ||
            effectiveSlugCheck.state === 'INVALID'
          }
          style={[
            styles.primaryBtn,
            {
              flex: 1,
              backgroundColor: colors.primary,
              opacity:
                savingDataModal ||
                effectiveSlugCheck.state === 'TAKEN' ||
                effectiveSlugCheck.state === 'RESERVED' ||
                effectiveSlugCheck.state === 'INVALID'
                  ? 0.55
                  : 1,
            },
          ]}>
          {savingDataModal ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Save size={16} color="#FFFFFF" />
          )}
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            {savingDataModal ? 'Actualizando enlace...' : 'Guardar cambios'}
          </Text>
        </Pressable>
      )}

      {/* SUB-MODAL 1B: Strict Schedule, Delivery Zones & Bank Transfer */}
      {renderModalShell(
        activeModal === 'OPERATIONS',
        'Horarios, envíos y transferencias',
        'Controla horarios en vivo, pedidos agendados, colonias con tarifa y datos bancarios.',
        <View style={styles.modalStack}>
          <StoreScheduleEditor
            value={scheduleDraft}
            onChange={setScheduleDraft}
            showWebOrderControls
          />

          {/* Delivery mode & zones */}
          <View
            style={[
              styles.toggleList,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, padding: 12, gap: 10 },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <MapPin size={16} color={colors.primary} />
              <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                Cobro de envío a domicilio
              </Text>
            </View>
            <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
              Define cómo manejas el costo de envío en tu menú web y al importar al TPV.
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(
                [
                  { id: 'ZONES_OR_FIXED', label: 'Por colonia / tarifa' },
                  { id: 'CONFIRM_AT_POS', label: 'Por confirmar en caja' },
                  { id: 'EXTERNAL_COURIER', label: 'Lo cobra repartidor ($0)' },
                ] as const
              ).map((opt) => {
                const active = deliveryFeeModeDraft === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setDeliveryFeeModeDraft(opt.id)}
                    style={[
                      styles.chip,
                      active
                        ? { backgroundColor: colors.primary, borderColor: colors.primary }
                        : { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {deliveryFeeModeDraft === 'CONFIRM_AT_POS' ? (
              <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                En la web aparecerá «Envío por confirmar» y al pegar el pedido en caja te avisará
                para poner el monto viendo el mapa (o dejarlo gratis si alcanzó la meta).
              </Text>
            ) : deliveryFeeModeDraft === 'EXTERNAL_COURIER' ? (
              <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                En la web aparecerá «Lo cobra el repartidor» y el TPV lo dejará en $0 sin pedir
                costo de envío.
              </Text>
            ) : (
              <>
                {zonesDraft.length > 0 ? (
                  <View style={{ gap: 6 }}>
                    {zonesDraft.map((z) => (
                      <View
                        key={z.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          borderRadius: 10,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                        }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink, flex: 1 }}>
                          {z.name}
                        </Text>
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '800',
                            color: colors.primary,
                            marginRight: 10,
                          }}>
                          {z.feeCents > 0 ? formatCurrencyCents(z.feeCents) : 'Gratis'}
                        </Text>
                        <Pressable
                          onPress={() =>
                            setZonesDraft((prev) => prev.filter((item) => item.id !== z.id))
                          }
                          hitSlop={8}>
                          <Trash2 size={15} color={colors.danger} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    value={newZoneName}
                    onChangeText={setNewZoneName}
                    placeholder="Colonia (ej. Reforma)"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surface,
                        color: colors.ink,
                      },
                    ]}
                  />
                  <TextInput
                    value={newZoneFeePesos}
                    onChangeText={setNewZoneFeePesos}
                    keyboardType="decimal-pad"
                    placeholder="$25"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      {
                        width: 78,
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surface,
                        color: colors.ink,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={handleAddDeliveryZone}
                    style={[
                      styles.primaryBtn,
                      {
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        backgroundColor: colors.primary,
                      },
                    ]}>
                    <Plus size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              </>
            )}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {deliveryFeeModeDraft !== 'EXTERNAL_COURIER' ? (
              <View style={styles.toggleRow}>
                <View style={styles.toggleTextCol}>
                  <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                    Activar meta de envío gratis (barra animada)
                  </Text>
                  <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                    Muestra barra animada en vivo en el carrito y celebra al alcanzar el monto.
                  </Text>
                </View>
                <Switch
                  value={freeDeliveryEnabled}
                  onValueChange={setFreeDeliveryEnabled}
                  color="#16A34A"
                />
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {deliveryFeeModeDraft !== 'EXTERNAL_COURIER' && freeDeliveryEnabled ? (
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    Envío gratis desde ($ MXN)
                  </Text>
                  <TextInput
                    value={freeDeliveryInput}
                    onChangeText={setFreeDeliveryInput}
                    keyboardType="decimal-pad"
                    placeholder="Ej. 250"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surface,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>
              ) : null}
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Pedido mínimo ($ MXN)
                </Text>
                <TextInput
                  value={minDeliveryInput}
                  onChangeText={setMinDeliveryInput}
                  keyboardType="decimal-pad"
                  placeholder="Ej. 100 (opcional)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={{ gap: 6 }}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Centro del mapa interactivo (opcional)
              </Text>
              <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                Coordenadas de tu negocio para centrar el mapa Leaflet cuando el cliente no active GPS.
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={storeLatInput}
                  onChangeText={setStoreLatInput}
                  keyboardType="numbers-and-punctuation"
                  placeholder="Latitud (ej. 27.0706)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
                <TextInput
                  value={storeLngInput}
                  onChangeText={setStoreLngInput}
                  keyboardType="numbers-and-punctuation"
                  placeholder="Longitud (ej. -109.4437)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={{ gap: 6 }}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Repartidores frecuentes por WhatsApp (opcional)
              </Text>
              <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                Si los guardas aquí, desde el ticket podrás mandarles la entrega en 1 toque. Si no
                agregas ninguno, igual podrás copiar o elegir cualquier grupo/contacto en WhatsApp.
              </Text>
              {couriersDraft.length > 0 ? (
                <View style={{ gap: 6 }}>
                  {couriersDraft.map((cour) => (
                    <View
                      key={cour.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: 10,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>
                          {cour.name}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: colors.inkMuted }}>
                          +{cour.phone}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() =>
                          setCouriersDraft((prev) => prev.filter((item) => item.id !== cour.id))
                        }
                        hitSlop={8}>
                        <Trash2 size={15} color={colors.danger} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  value={newCourierName}
                  onChangeText={setNewCourierName}
                  placeholder="Nombre (ej. Juan Moto)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
                <TextInput
                  value={newCourierPhone}
                  onChangeText={setNewCourierPhone}
                  keyboardType="phone-pad"
                  placeholder="526421234567"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      width: 126,
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
                <Pressable
                  onPress={() => {
                    const cName = newCourierName.trim();
                    const cPhone = sanitizeWhatsappPhone(newCourierPhone);
                    if (!cName || cPhone.length < 7) {
                      onToast('Escribe nombre y WhatsApp válido del repartidor');
                      return;
                    }
                    setCouriersDraft((prev) => [
                      ...prev,
                      { id: `cour-${Date.now().toString(36)}`, name: cName, phone: cPhone },
                    ]);
                    setNewCourierName('');
                    setNewCourierPhone('');
                  }}
                  style={[
                    styles.primaryBtn,
                    {
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      backgroundColor: colors.primary,
                    },
                  ]}>
                  <Plus size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Bank transfer details */}
          <View
            style={[
              styles.toggleList,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, padding: 12, gap: 10 },
            ]}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <CreditCard size={15} color={colors.primary} />
                  <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                    Mostrar datos para transferencia
                  </Text>
                </View>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  Aparecen con botón «Copiar cuenta» cuando el cliente elige Transferencia.
                </Text>
              </View>
              <Switch
                value={bankDraft.enabled}
                onValueChange={(enabled) => setBankDraft((p) => ({ ...p, enabled }))}
                color={colors.primary}
              />
            </View>

            {bankDraft.enabled ? (
              <View style={{ gap: 8 }}>
                <TextInput
                  value={bankDraft.bankName}
                  onChangeText={(bankName) => setBankDraft((p) => ({ ...p, bankName }))}
                  placeholder="Banco (ej. BBVA, Nu, Mercado Pago)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
                <TextInput
                  value={bankDraft.accountHolder}
                  onChangeText={(accountHolder) =>
                    setBankDraft((p) => ({ ...p, accountHolder }))
                  }
                  placeholder="Titular de la cuenta"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
                <TextInput
                  value={bankDraft.accountNumber}
                  onChangeText={(accountNumber) =>
                    setBankDraft((p) => ({ ...p, accountNumber }))
                  }
                  placeholder="CLABE (18 dígitos) o número de tarjeta"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>
            ) : null}
          </View>
        </View>,
        <Pressable
          onPress={handleSaveOperationsModal}
          style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}>
          <Save size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            Guardar configuración
          </Text>
        </Pressable>
      )}

      {/* SUB-MODAL 1C: Store Coupons */}
      {renderModalShell(
        activeModal === 'PROMOS',
        'Cupones de descuento',
        'Crea códigos promocionales controlados por tu negocio y validados en el TPV.',
        <View style={styles.modalStack}>
          {/* Coupons */}
          <View
            style={[
              styles.toggleList,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, padding: 12, gap: 10 },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Percent size={16} color={colors.primary} />
              <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                Cupones promocionales
              </Text>
            </View>
            <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
              El cliente escribe el código en el carrito y el TPV lo verifica al importar el pedido.
            </Text>

            {couponsDraft.length > 0 ? (
              <View style={{ gap: 6 }}>
                {couponsDraft.map((cp) => (
                  <View
                    key={cp.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                      gap: 8,
                    }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '900', color: colors.primary }}>
                        {cp.code}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: colors.inkSecondary }}>
                        {cp.label}
                        {cp.minOrderCents > 0
                          ? ` · Mín. ${formatCurrencyCents(cp.minOrderCents)}`
                          : ''}
                      </Text>
                    </View>
                    <Switch
                      value={cp.active}
                      onValueChange={(active) =>
                        setCouponsDraft((prev) =>
                          prev.map((c) => (c.id === cp.id ? { ...c, active } : c))
                        )
                      }
                      color={colors.primary}
                    />
                    <Pressable
                      onPress={() =>
                        setCouponsDraft((prev) => prev.filter((c) => c.id !== cp.id))
                      }
                      hitSlop={8}>
                      <Trash2 size={15} color={colors.danger} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(
                [
                  { id: 'PERCENT', label: '% Descuento' },
                  { id: 'FIXED_CENTS', label: '$ Fijo' },
                  { id: 'FREE_DELIVERY', label: 'Envío gratis' },
                ] as const
              ).map((t) => {
                const active = newCouponType === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => {
                      setNewCouponType(t.id);
                      if (t.id === 'PERCENT') setNewCouponValue('10');
                      else if (t.id === 'FIXED_CENTS') setNewCouponValue('20');
                    }}
                    style={[
                      styles.chip,
                      active
                        ? { backgroundColor: colors.primary, borderColor: colors.primary }
                        : { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <TextInput
                value={newCouponCode}
                onChangeText={setNewCouponCode}
                autoCapitalize="characters"
                placeholder="BIENVENIDO10"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surface,
                    color: colors.ink,
                  },
                ]}
              />
              {newCouponType !== 'FREE_DELIVERY' ? (
                <TextInput
                  value={newCouponValue}
                  onChangeText={setNewCouponValue}
                  keyboardType="decimal-pad"
                  placeholder={newCouponType === 'PERCENT' ? '10%' : '$20'}
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      width: 66,
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              ) : null}
              <TextInput
                value={newCouponMin}
                onChangeText={setNewCouponMin}
                keyboardType="decimal-pad"
                placeholder="Mín $"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  {
                    width: 68,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surface,
                    color: colors.ink,
                  },
                ]}
              />
              <Pressable
                onPress={handleAddCoupon}
                style={[
                  styles.primaryBtn,
                  { paddingHorizontal: 11, paddingVertical: 10, backgroundColor: colors.primary },
                ]}>
                <Plus size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {/* Spin Wheel paused note */}
          <View
            style={[
              styles.toggleList,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, padding: 12, gap: 6 },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Gift size={15} color={colors.inkMuted} />
              <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                Ruleta de descuentos (próximamente con servidor)
              </Text>
            </View>
            <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
              Desactivada en el menú sin servidor para evitar que se edite el navegador o el texto
              del mensaje para reclamar premios falsos. Los cupones de arriba sí se validan
              directamente contra tu catálogo local en el TPV.
            </Text>
          </View>
        </View>,
        <Pressable
          onPress={handleSavePromosModal}
          style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}>
          <Save size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            Guardar cupones
          </Text>
        </Pressable>
      )}

      {/* SUB-MODAL 2: Styled QR Designer & Table Plaques */}
      {renderModalShell(
        activeModal === 'QR',
        'Diseñador de QR y placas',
        'Personaliza el QR del local o de cada mesa para imprimir o grabar en NFC.',
        <View style={styles.modalStack}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}>
            <Pressable
              onPress={() => setSelectedTableId(null)}
              style={[
                styles.chip,
                selectedTableId === null
                  ? { backgroundColor: colors.primary, borderColor: colors.primary }
                  : {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
              ]}>
              <Text
                style={[
                  styles.chipText,
                  { color: selectedTableId === null ? '#FFFFFF' : colors.ink },
                ]}>
                Menú general
              </Text>
            </Pressable>

            {sortedTables.map((tbl) => {
              const active = selectedTableId === tbl.id;
              return (
                <Pressable
                  key={tbl.id}
                  onPress={() => setSelectedTableId(tbl.id)}
                  style={[
                    styles.chip,
                    active
                      ? { backgroundColor: colors.primary, borderColor: colors.primary }
                      : {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.borderStrong,
                        },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {tbl.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View
            style={[
              styles.qrPreviewBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <View style={styles.plaqueCard}>
              <View
                style={[
                  styles.plaqueAccentBar,
                  { backgroundColor: qrStyleDraft.fgColor },
                ]}
              />
              <Text style={styles.plaqueStoreName}>
                {storeProfile.organizationName.toUpperCase()}
              </Text>
              {qrStyleDraft.showTableBadge && selectedTable ? (
                <View
                  style={[
                    styles.plaqueTableBadge,
                    {
                      borderColor: qrStyleDraft.fgColor,
                      backgroundColor: `${qrStyleDraft.fgColor}14`,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.plaqueTableBadgeText,
                      { color: qrStyleDraft.fgColor },
                    ]}>
                    {selectedTable.name}
                  </Text>
                </View>
              ) : null}
              <Text style={styles.plaqueTitle}>
                {qrStyleDraft.cardTitle || 'Escanea nuestro menú'}
              </Text>

              <View
                style={[
                  styles.qrFrame,
                  { backgroundColor: qrStyleDraft.bgColor },
                ]}>
                <StyledQrCode
                  value={targetQrUrl}
                  size={200}
                  dotStyle={qrStyleDraft.dotStyle}
                  eyeStyle={qrStyleDraft.eyeStyle}
                  errorCorrectionLevel={qrStyleDraft.errorCorrectionLevel}
                  fgColor={qrStyleDraft.fgColor}
                  bgColor={qrStyleDraft.bgColor}
                  logoUrl={qrStyleDraft.showLogo ? storeProfile.logoUrl : null}
                />
              </View>

              {qrStyleDraft.cardSubtitle ? (
                <Text style={styles.plaqueSubtitle}>
                  {qrStyleDraft.cardSubtitle}
                </Text>
              ) : null}
              <Text
                style={[styles.qrUrlText, { color: qrStyleDraft.fgColor }]}
                numberOfLines={1}>
                {shortQrPath}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => setShowStyleControls((prev) => !prev)}
            style={[
              styles.outlineBtn,
              {
                borderColor: colors.primaryBorder,
                backgroundColor: colors.primarySoft,
              },
            ]}>
            <Palette size={15} color={colors.primary} />
            <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
              {showStyleControls
                ? 'Ocultar controles de diseño'
                : 'Personalizar puntos, colores y textos'}
            </Text>
          </Pressable>

          {showStyleControls ? (
            <View
              style={[
                styles.styleCard,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}>
              {renderEclSelector(
                qrStyleDraft.errorCorrectionLevel,
                qrStyleDraft.showLogo && Boolean(storeProfile.logoUrl),
                qrMatrixSize,
                (level) =>
                  setQrStyleDraft((p) => ({
                    ...p,
                    errorCorrectionLevel: level,
                  })),
                colors.surface
              )}

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Estilo de puntos
                </Text>
                <View style={styles.optionRow}>
                  {QR_DOT_STYLES.map((opt) => {
                    const active = qrStyleDraft.dotStyle === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() =>
                          setQrStyleDraft((p) => ({ ...p, dotStyle: opt.value }))
                        }
                        style={[
                          styles.chip,
                          active
                            ? {
                                backgroundColor: colors.primary,
                                borderColor: colors.primary,
                              }
                            : {
                                backgroundColor: colors.surface,
                                borderColor: colors.borderStrong,
                              },
                        ]}>
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? '#FFFFFF' : colors.ink },
                          ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Estilo de esquinas
                </Text>
                <View style={styles.optionRow}>
                  {QR_EYE_STYLES.map((opt) => {
                    const active = qrStyleDraft.eyeStyle === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() =>
                          setQrStyleDraft((p) => ({ ...p, eyeStyle: opt.value }))
                        }
                        style={[
                          styles.chip,
                          active
                            ? {
                                backgroundColor: colors.primary,
                                borderColor: colors.primary,
                              }
                            : {
                                backgroundColor: colors.surface,
                                borderColor: colors.borderStrong,
                              },
                        ]}>
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? '#FFFFFF' : colors.ink },
                          ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Color del QR
                </Text>
                <View style={styles.optionRow}>
                  {QR_COLOR_PRESETS.map((preset) => {
                    const active =
                      qrStyleDraft.fgColor.toUpperCase() === preset.color;
                    return (
                      <Pressable
                        key={preset.color}
                        onPress={() =>
                          setQrStyleDraft((p) => ({ ...p, fgColor: preset.color }))
                        }
                        style={[
                          styles.swatchChip,
                          {
                            borderColor: active ? colors.ink : colors.borderStrong,
                            backgroundColor: colors.surface,
                          },
                        ]}>
                        <View
                          style={[
                            styles.swatchDot,
                            { backgroundColor: preset.color },
                          ]}
                        />
                        <Text style={[styles.swatchLabel, { color: colors.ink }]}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Título de la placa
                </Text>
                <TextInput
                  value={qrStyleDraft.cardTitle}
                  onChangeText={(text) =>
                    setQrStyleDraft((p) => ({ ...p, cardTitle: text }))
                  }
                  placeholder="Escanea nuestro menú"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Subtítulo
                </Text>
                <TextInput
                  value={qrStyleDraft.cardSubtitle}
                  onChangeText={(text) =>
                    setQrStyleDraft((p) => ({ ...p, cardSubtitle: text }))
                  }
                  placeholder="Consulta fotos y precios al instante"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleTextCol}>
                  <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                    Mostrar logo de tienda al centro
                  </Text>
                </View>
                <Switch
                  value={qrStyleDraft.showLogo}
                  onValueChange={(v) =>
                    setQrStyleDraft((p) => ({ ...p, showLogo: v }))
                  }
                  color={colors.primary}
                />
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleTextCol}>
                  <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                    Mostrar etiqueta de mesa
                  </Text>
                </View>
                <Switch
                  value={qrStyleDraft.showTableBadge}
                  onValueChange={(v) =>
                    setQrStyleDraft((p) => ({ ...p, showTableBadge: v }))
                  }
                  color={colors.primary}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.qrActionsRow}>
            <Pressable
              onPress={() => {
                if (Platform.OS !== 'web') {
                  void handleShareUrl();
                  return;
                }
                const ok = printQrPlaquesOnWeb({
                  cards: [{ label: selectedTable?.name ?? null, url: targetQrUrl }],
                  storeName: storeProfile.organizationName,
                  logoUrl: storeProfile.logoUrl,
                  style: qrStyleDraft,
                });
                if (!ok) onToast('Permite ventanas emergentes para imprimir.');
              }}
              style={[styles.actionBtn, { backgroundColor: colors.primary }]}>
              {Platform.OS === 'web' ? (
                <Printer size={15} color="#FFFFFF" />
              ) : (
                <Share2 size={15} color="#FFFFFF" />
              )}
              <Text style={styles.actionBtnTextLight}>
                {Platform.OS === 'web'
                  ? selectedTable
                    ? `Imprimir ${selectedTable.name}`
                    : 'Imprimir QR'
                  : 'Compartir enlace'}
              </Text>
            </Pressable>

            {Platform.OS === 'web' && sortedTables.length > 0 ? (
              <Pressable
                onPress={() => {
                  const cards = sortedTables.map((tbl) => ({
                    label: tbl.name,
                    url: buildPublicMenuUrl(
                      effectivePublicBaseUrl,
                      sanitizeMenuSlug(config.slug) || 'mi-negocio',
                      tbl.name
                    ),
                  }));
                  const ok = printQrPlaquesOnWeb({
                    cards,
                    storeName: storeProfile.organizationName,
                    logoUrl: storeProfile.logoUrl,
                    style: qrStyleDraft,
                  });
                  if (!ok) onToast('Permite ventanas emergentes para imprimir.');
                }}
                style={[
                  styles.actionBtn,
                  styles.actionBtnOutline,
                  {
                    borderColor: colors.primaryBorder,
                    backgroundColor: colors.primarySoft,
                  },
                ]}>
                <Printer size={15} color={colors.primary} />
                <Text style={[styles.actionBtnTextDark, { color: colors.primary }]}>
                  Todas ({sortedTables.length})
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.qrActionsRow}>
            {Platform.OS === 'web' ? (
              <Pressable
                onPress={() => {
                  const fileSlug = selectedTable
                    ? `qr-${sanitizeMenuSlug(config.slug) || 'menu'}-${sanitizeMenuSlug(selectedTable.name)}`
                    : `qr-${sanitizeMenuSlug(config.slug) || 'menu'}`;
                  const ok = downloadQrSvgOnWeb({
                    fileName: fileSlug,
                    url: targetQrUrl,
                    logoUrl: storeProfile.logoUrl,
                    style: qrStyleDraft,
                  });
                  onToast(ok ? 'SVG descargado' : 'No se pudo descargar');
                }}
                style={[
                  styles.actionBtn,
                  styles.actionBtnOutline,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Download size={15} color={colors.ink} />
                <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
                  Descargar SVG
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void handleOpenLiveMenu()}
                style={[
                  styles.actionBtn,
                  styles.actionBtnOutline,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <ExternalLink size={15} color={colors.ink} />
                <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
                  Probar QR
                </Text>
              </Pressable>
            )}

            {Platform.OS === 'web' ? (
              <Pressable
                onPress={() => void handleShareUrl()}
                style={[
                  styles.actionBtn,
                  styles.actionBtnOutline,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Share2 size={15} color={colors.ink} />
                <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
                  Compartir
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => void handleCopyForNfc()}
              style={[
                styles.actionBtn,
                styles.actionBtnOutline,
                {
                  borderColor:
                    copiedTarget === 'NFC'
                      ? colors.successBorder
                      : colors.borderStrong,
                  backgroundColor:
                    copiedTarget === 'NFC'
                      ? colors.successSoft
                      : colors.surfaceSubtle,
                },
              ]}>
              {copiedTarget === 'NFC' ? (
                <Check size={15} color={colors.success} />
              ) : (
                <Copy size={15} color={colors.ink} />
              )}
              <Text
                style={[
                  styles.actionBtnTextDark,
                  {
                    color:
                      copiedTarget === 'NFC' ? colors.success : colors.ink,
                  },
                ]}>
                {copiedTarget === 'NFC' ? 'Copiado' : 'URL NFC'}
              </Text>
            </Pressable>
          </View>
        </View>,
        <Pressable
          onPress={handleSaveQrModal}
          style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}>
          <Save size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            Guardar diseño del QR
          </Text>
        </Pressable>
      )}

      {/* SUB-MODAL 3: Clean Activation & License Modal (no duplicated fields) */}
      {renderModalShell(
        activeModal === 'CONNECTION',
        'Activación y licencia',
        'Ingresa tu código de activación para publicar tu menú digital en línea.',
        <View style={styles.modalStack}>
          <View
            style={[
              styles.activationBanner,
              hasLicense
                ? {
                    backgroundColor: colors.successSoft,
                    borderColor: colors.successBorder,
                  }
                : {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
            ]}>
            {hasLicense ? (
              <CheckCircle2 size={18} color={colors.success} />
            ) : (
              <KeyRound size={18} color={colors.primary} />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={[
                  styles.activationBannerTitle,
                  { color: hasLicense ? colors.success : colors.primary },
                ]}>
                {hasLicense
                  ? `Código guardado (${maskedLicenseTail})`
                  : 'Pega tu código de activación'}
              </Text>
              <Text
                style={[styles.activationBannerSub, { color: colors.inkSecondary }]}>
                {hasLicense
                  ? 'Queda guardado permanentemente en este dispositivo. Puedes publicar cambios cuando quieras.'
                  : 'Es el código que recibiste al activar tu menú digital. Solo se ingresa una vez.'}
              </Text>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Código de activación
            </Text>
            <TextInput
              value={licenseKeyInput}
              onChangeText={(txt) => setLicenseKeyInput(txt.toUpperCase())}
              placeholder="Ej. COCINA-TAQUERIA-2026"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              style={[
                styles.input,
                styles.codeInput,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Enlace corto (slug)
            </Text>
            <TextInput
              value={slugInput}
              onChangeText={setSlugInput}
              onBlur={() => {
                const clean = sanitizeMenuSlug(slugInput);
                if (clean) setSlugInput(clean);
              }}
              placeholder="taqueria-el-buen-sabor"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            <Text style={[styles.fieldHint, { color: colors.primary }]}>
              {buildPublicMenuUrl(effectivePublicBaseUrl, wizardSlug)}
            </Text>
          </View>

          {/* Discreet collapsible section strictly for technical support */}
          <Pressable
            onPress={() => setShowAdvancedServer((prev) => !prev)}
            style={styles.advancedToggle}>
            <Text style={[styles.advancedToggleText, { color: colors.inkMuted }]}>
              {showAdvancedServer
                ? 'Ocultar configuración avanzada'
                : 'Configuración avanzada (soporte)'}
            </Text>
          </Pressable>

          {showAdvancedServer ? (
            <View
              style={[
                styles.advancedBox,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Dominio público del menú
                </Text>
                <TextInput
                  value={publicBaseUrlInput}
                  onChangeText={setPublicBaseUrlInput}
                  placeholder={resolveDefaultOnlineMenuBaseUrl()}
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Servidor API de publicación
                </Text>
                <TextInput
                  value={publishEndpointInput}
                  onChangeText={setPublishEndpointInput}
                  placeholder={resolveDefaultOnlineMenuApiUrl()}
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <View style={styles.optionRow}>
                <Pressable
                  onPress={() => {
                    setPublicBaseUrlInput(resolveDefaultOnlineMenuBaseUrl());
                    setPublishEndpointInput(resolveDefaultOnlineMenuApiUrl());
                    onToast('Servidor predeterminado restaurado');
                  }}
                  style={[
                    styles.outlineBtn,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.outlineBtnText,
                      { color: colors.inkSecondary },
                    ]}>
                    Restaurar predeterminado
                  </Text>
                </Pressable>
                {__DEV__ ? (
                  <Pressable
                    onPress={() => {
                      setPublicBaseUrlInput(`http://${detectedLocalHost}:4173`);
                      setPublishEndpointInput(`http://${detectedLocalHost}:8788`);
                      onToast(`Servidor local (${detectedLocalHost}) aplicado`);
                    }}
                    style={[
                      styles.outlineBtn,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Text
                      style={[styles.outlineBtnText, { color: colors.primary }]}>
                      Pruebas locales
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>,
        <Pressable
          onPress={() =>
            void handleSaveConnectionModal(Boolean(licenseKeyInput.trim()))
          }
          style={[
            styles.primaryBtn,
            { flex: 1, backgroundColor: colors.primary },
          ]}>
          <CloudUpload size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            {licenseKeyInput.trim()
              ? 'Guardar y publicar ahora'
              : 'Guardar configuración'}
          </Text>
        </Pressable>
      )}

      <OnlineMenuTourModal
        visible={tourVisible}
        onClose={() => setTourVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 200,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardTitleText: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  urlPreviewBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  urlHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  urlCaption: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statMini: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  urlValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  metaSmall: {
    fontSize: 11.5,
    marginTop: 2,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  alertText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  publishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  iconActionBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  menuRowBody: {
    flex: 1,
    gap: 2,
  },
  menuRowTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  menuRowSub: {
    fontSize: 12,
    lineHeight: 16.5,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  modalFull: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalDialog: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
  },
  modalStack: {
    gap: 14,
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 14,
    borderTopWidth: 1,
  },
  field: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  fieldHint: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  toggleList: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  toggleTextCol: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  toggleSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  qrPreviewBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  plaqueCard: {
    width: '100%',
    maxWidth: 310,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 7,
  },
  plaqueAccentBar: {
    alignSelf: 'stretch',
    height: 8,
    marginHorizontal: -16,
    marginBottom: 6,
  },
  plaqueStoreName: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#475569',
    textAlign: 'center',
  },
  plaqueTableBadge: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 2,
  },
  plaqueTableBadgeText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  plaqueTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  qrFrame: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plaqueSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  qrUrlText: {
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  styleCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 11,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  outlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  swatchDot: {
    width: 13,
    height: 13,
    borderRadius: 999,
  },
  swatchLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  qrActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minWidth: 105,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  actionBtnOutline: {
    borderWidth: 1,
  },
  actionBtnTextLight: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  actionBtnTextDark: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  phoneFrame: {
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: 'hidden',
    paddingBottom: 12,
  },
  phoneCover: {
    height: 62,
    width: '100%',
    position: 'relative',
  },
  phoneCoverImg: {
    width: '100%',
    height: '100%',
  },
  phoneCoverOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  phoneHeroCard: {
    marginHorizontal: 10,
    marginTop: -22,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 5,
  },
  phoneStoreName: {
    fontSize: 14,
    fontWeight: '900',
  },
  phoneStoreSub: {
    fontSize: 11,
    fontWeight: '700',
  },
  phonePromoRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 2,
  },
  phonePromoBadge: {
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  phonePromoBadgeText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
  },
  phonePromoText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '700',
  },
  phoneCtaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  phoneWaPill: {
    backgroundColor: '#16A34A',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  phoneWaPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  phoneCatPillActive: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  phoneCatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
    maxWidth: 96,
  },
  phoneCatDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  phoneCatPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  phoneListWrap: {
    paddingHorizontal: 10,
    paddingTop: 10,
    gap: 7,
  },
  phoneListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 11,
    borderWidth: 1,
    padding: 8,
  },
  phoneListThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  phoneGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    paddingHorizontal: 10,
    paddingTop: 10,
  },
  phoneGridCard: {
    width: '48%',
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  phoneGridImg: {
    width: '100%',
    height: 54,
  },
  phoneGridBody: {
    padding: 7,
    gap: 2,
  },
  phoneItemTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  phoneItemPrice: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  phoneMiniCombo: {
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  phoneMiniComboText: {
    fontSize: 8.5,
    fontWeight: '900',
  },
  phoneModTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  phoneModTag: {
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  phoneModTagText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themeOptionCard: {
    width: '48%',
    minWidth: 140,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 10,
    gap: 4,
  },
  themeSwatchesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  themeSwatchCircle: {
    width: 14,
    height: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  themeOptionTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  themeOptionSub: {
    fontSize: 11,
    lineHeight: 14.5,
  },
  layoutChoiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  layoutChoiceText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  tpvSyncChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tpvSyncChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  phoneFeaturedPromoCard: {
    flexDirection: 'row',
    marginHorizontal: 10,
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  phoneFeaturedPromoMedia: {
    width: 96,
    height: 76,
    position: 'relative',
  },
  phoneFeaturedPromoImg: {
    width: '100%',
    height: '100%',
  },
  phoneFeaturedPromoBadge: {
    position: 'absolute',
    top: 5,
    left: 5,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  phoneFeaturedPromoBody: {
    flex: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
    justifyContent: 'center',
    gap: 2,
  },
  phoneFeaturedPromoEyebrow: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  phoneOldPrice: {
    fontSize: 10,
    fontWeight: '700',
    textDecorationLine: 'line-through',
  },
  phoneNewPrice: {
    fontSize: 12,
    fontWeight: '900',
  },
  promoConfigBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  promoProductChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 11,
    maxWidth: 200,
  },
  promoProductThumb: {
    width: 24,
    height: 24,
    borderRadius: 999,
  },
  promoProductChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  activationBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  activationBannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  activationBannerSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  codeInput: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  advancedToggle: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  advancedToggleText: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  advancedBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  headerRightPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  guidePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  guidePillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  quickActionsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickActionBtn: {
    flex: 1,
    minWidth: 100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 11,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  quickActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  wizardStepsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  wizardStepChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  wizardStepText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  wizardFooterRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryChecklist: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  slugStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  slugChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  slugChipText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '800',
  },
  inlineCopyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineCopyChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  urlMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  savedKeyInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  matrixBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  matrixBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  eclRow: {
    flexDirection: 'row',
    gap: 6,
  },
  eclChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 1,
  },
  eclChipCode: {
    fontSize: 14,
    fontWeight: '900',
  },
  eclChipLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  wizardQrPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  slugEditMini: {
    fontSize: 11.5,
    fontWeight: '800',
    marginLeft: 4,
  },
  slugStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 18,
  },
  slugWarnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    marginTop: 4,
  },
  slugWarnText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
});
