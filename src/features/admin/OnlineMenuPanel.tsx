import { Image } from 'expo-image';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Globe,
  HelpCircle,
  ImagePlus,
  KeyRound,
  LayoutGrid,
  List,
  MessageSquare,
  Palette,
  Printer,
  QrCode,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { uploadOnlineMenuMedia } from '@/data/online-menu/onlineMenuClient';
import type { StoreProfile } from '@/data/repository';
import type {
  SeedDiningTable,
  TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import {
  buildOnlineMenuSnapshot,
  buildPublicMenuUrl,
  isLegacyPlaceholderMenuUrl,
  MAX_ONLINE_MENU_PRODUCTS,
  mergeOnlineMenuFeaturedPromo,
  mergeOnlineMenuQrStyle,
  normalizeOnlineMenuLayoutMode,
  normalizeOnlineMenuThemePreset,
  ONLINE_MENU_THEME_PRESETS,
  QR_ERROR_CORRECTION_LEVELS,
  resolveDefaultOnlineMenuApiUrl,
  resolveDefaultOnlineMenuBaseUrl,
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  type OnlineMenuConfig,
  type OnlineMenuFeaturedPromo,
  type OnlineMenuLayoutMode,
  type OnlineMenuQrStyle,
  type OnlineMenuThemePreset,
  type QrDotStyle,
  type QrErrorCorrectionLevel,
  type QrEyeStyle,
} from '@/domain/online-menu/onlineMenu';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { pickImageWithDimensionsAsDataUri } from '@/utils/imagePicker';
import { resolveProductImageSource } from '@/utils/productImage';
import { downloadQrSvgOnWeb, printQrPlaquesOnWeb } from './qrPrintHelper';
import { OnlineMenuTourModal } from './OnlineMenuTourModal';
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

const PROMO_BADGE_PRESETS = ['-15%', '-20%', '2x1', 'Nuevo', 'Del día'] as const;

type ActiveSubModal = 'NONE' | 'APPEARANCE' | 'DATA' | 'QR' | 'CONNECTION';

interface OnlineMenuPanelProps {
  config: OnlineMenuConfig;
  catalog: TaqueriaCatalogSnapshot;
  storeProfile: StoreProfile;
  tables: readonly SeedDiningTable[];
  localDeviceIp?: string | null;
  onSaveConfig: (patch: Partial<OnlineMenuConfig>) => void;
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
  onPublish,
  onToast,
}: OnlineMenuPanelProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreenModal = width < 760;

  const [activeModal, setActiveModal] = useState<ActiveSubModal>('NONE');
  const [publishing, setPublishing] = useState(false);

  // Sub-modal 0: Appearance, Promos & Live Preview draft
  const [themePresetDraft, setThemePresetDraft] = useState<OnlineMenuThemePreset>(() =>
    normalizeOnlineMenuThemePreset(config.themePreset)
  );
  const [layoutModeDraft, setLayoutModeDraft] = useState<OnlineMenuLayoutMode>(() =>
    normalizeOnlineMenuLayoutMode(config.layoutMode)
  );
  const [promoDraft, setPromoDraft] = useState<OnlineMenuFeaturedPromo>(() =>
    mergeOnlineMenuFeaturedPromo(config.featuredPromo)
  );
  const [promoOriginalPriceInput, setPromoOriginalPriceInput] = useState(() => {
    const cents = config.featuredPromo?.originalPriceCents;
    return typeof cents === 'number' && cents > 0 ? String(cents / 100) : '';
  });
  const [uploadingPromoImage, setUploadingPromoImage] = useState(false);
  const [heroBannerDraft, setHeroBannerDraft] = useState<string | null>(
    config.heroBannerUrl ?? null
  );
  const [customPrimaryColorDraft, setCustomPrimaryColorDraft] = useState<string | null>(
    config.customPrimaryColor ?? null
  );
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Sub-modal 1: Public data, social networks & WhatsApp channels draft
  const [slugInput, setSlugInput] = useState(config.slug);
  const [whatsappInput, setWhatsappInput] = useState(config.whatsappPhone);
  const [businessHoursInput, setBusinessHoursInput] = useState(config.businessHours);
  const [googleReviewsInput, setGoogleReviewsInput] = useState(config.googleReviewsUrl);
  const [instagramInput, setInstagramInput] = useState(config.instagramUrl ?? '');
  const [facebookInput, setFacebookInput] = useState(config.facebookUrl ?? '');
  const [tiktokInput, setTiktokInput] = useState(config.tiktokUrl ?? '');
  const [enableWhatsappCart, setEnableWhatsappCart] = useState(
    config.enableWhatsappCart
  );
  const [allowDeliveryOrders, setAllowDeliveryOrders] = useState(
    config.allowDeliveryOrders
  );
  const [allowTableWhatsappOrders, setAllowTableWhatsappOrders] = useState(
    Boolean(config.allowTableWhatsappOrders)
  );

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
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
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

  const wizardQrUrl = useMemo(
    () => buildPublicMenuUrl(effectivePublicBaseUrl, wizardSlug),
    [effectivePublicBaseUrl, wizardSlug]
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

  const wizardQrMatrixSize = useMemo(() => {
    const info = buildQrMatrixData(
      wizardQrUrl,
      qrStyleDraft.showLogo && Boolean(storeProfile.logoUrl),
      qrStyleDraft.errorCorrectionLevel
    );
    return info?.count ?? null;
  }, [
    wizardQrUrl,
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

  const previewThemeMeta =
    ONLINE_MENU_THEME_PRESETS.find((t) => t.id === themePresetDraft) ??
    ONLINE_MENU_THEME_PRESETS[0];

  const previewSampleProducts = useMemo(() => {
    if (!snapshotPreview.ok) return [];
    return snapshotPreview.snapshot.products.slice(0, 4);
  }, [snapshotPreview]);

  const previewCategories = useMemo(() => {
    if (!snapshotPreview.ok) return [];
    return snapshotPreview.snapshot.categories.slice(0, 4);
  }, [snapshotPreview]);

  const effectivePreviewPrimary =
    customPrimaryColorDraft ?? previewThemeMeta.primaryColor;

  const previewBannerSource = useMemo(() => {
    const chosen = heroBannerDraft ?? previewSampleProducts[0]?.imageUrl ?? null;
    return resolveProductImageSource(chosen);
  }, [heroBannerDraft, previewSampleProducts]);

  const savedFeaturedPromo = useMemo(
    () => mergeOnlineMenuFeaturedPromo(config.featuredPromo),
    [config.featuredPromo]
  );

  const previewCatalogProducts = useMemo(() => {
    if (!snapshotPreview.ok) return [];
    return snapshotPreview.snapshot.products.filter((p) => p.isAvailable !== false);
  }, [snapshotPreview]);

  const previewPromoProduct = useMemo(() => {
    if (!promoDraft.enabled || !promoDraft.productId) return null;
    return (
      previewCatalogProducts.find((p) => p.id === promoDraft.productId) ?? null
    );
  }, [promoDraft.enabled, promoDraft.productId, previewCatalogProducts]);

  const parsedPromoOriginalPriceCents = useMemo(() => {
    const cleaned = promoOriginalPriceInput.replace(/[^0-9.]/g, '');
    if (!cleaned) return null;
    const amount = Number.parseFloat(cleaned);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return Math.round(amount * 100);
  }, [promoOriginalPriceInput]);

  const openAppearanceModal = () => {
    const currentPromo = mergeOnlineMenuFeaturedPromo(config.featuredPromo);
    setThemePresetDraft(savedThemePreset);
    setLayoutModeDraft(savedLayoutMode);
    setPromoDraft(currentPromo);
    setPromoOriginalPriceInput(
      currentPromo.originalPriceCents
        ? String(currentPromo.originalPriceCents / 100)
        : ''
    );
    setHeroBannerDraft(config.heroBannerUrl ?? null);
    setCustomPrimaryColorDraft(config.customPrimaryColor ?? null);
    setActiveModal('APPEARANCE');
  };

  const handlePickPromoImage = async () => {
    try {
      const picked = await pickImageWithDimensionsAsDataUri([16, 9], {
        allowsEditing: true,
        quality: 0.6,
        dialogTitle: 'Imagen de promoción',
      });
      if (!picked) return;

      const cleanSlug = sanitizeMenuSlug(config.slug || storeProfile.organizationName);
      if (config.licenseKey.trim() && cleanSlug && config.publishEndpointUrl.trim()) {
        setUploadingPromoImage(true);
        try {
          const uploaded = await uploadOnlineMenuMedia({
            endpointBaseUrl: config.publishEndpointUrl,
            licenseKey: config.licenseKey,
            slug: cleanSlug,
            kind: 'promo',
            dataUri: picked.dataUri,
          });
          if (uploaded.ok) {
            setPromoDraft((prev) => ({ ...prev, imageUrl: uploaded.url }));
            onToast('Imagen de promo subida a la nube');
            return;
          }
          setPromoDraft((prev) => ({ ...prev, imageUrl: picked.dataUri }));
          onToast(`Imagen de promo guardada en vista previa (${uploaded.error})`);
        } finally {
          setUploadingPromoImage(false);
        }
      } else {
        setPromoDraft((prev) => ({ ...prev, imageUrl: picked.dataUri }));
        onToast('Imagen de promo cargada en vista previa');
      }
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la imagen de promoción.'
      );
    }
  };

  const handlePickHeroBanner = async () => {
    try {
      const picked = await pickImageWithDimensionsAsDataUri([16, 6], {
        allowsEditing: true,
        quality: 0.55,
        dialogTitle: 'Foto de portada del menú',
      });
      if (!picked) return;

      const cleanSlug = sanitizeMenuSlug(config.slug || storeProfile.organizationName);
      if (config.licenseKey.trim() && cleanSlug && config.publishEndpointUrl.trim()) {
        setUploadingBanner(true);
        try {
          const uploaded = await uploadOnlineMenuMedia({
            endpointBaseUrl: config.publishEndpointUrl,
            licenseKey: config.licenseKey,
            slug: cleanSlug,
            kind: 'banner',
            dataUri: picked.dataUri,
          });
          if (uploaded.ok) {
            setHeroBannerDraft(uploaded.url);
            onToast('Portada subida a la nube lista para publicar');
            return;
          }
          setHeroBannerDraft(picked.dataUri);
          onToast(`Portada guardada en vista previa (${uploaded.error})`);
        } finally {
          setUploadingBanner(false);
        }
      } else {
        setHeroBannerDraft(picked.dataUri);
        onToast('Portada cargada en vista previa');
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'No se pudo cargar la foto de portada.'
      );
    }
  };

  const handleSaveAppearanceModal = () => {
    const normalizedPromo = mergeOnlineMenuFeaturedPromo({
      ...promoDraft,
      originalPriceCents: parsedPromoOriginalPriceCents,
    });
    if (normalizedPromo.enabled && !normalizedPromo.productId) {
      onToast('Elige un producto para destacar o apaga la promoción.');
      return;
    }
    onSaveConfig({
      themePreset: themePresetDraft,
      layoutMode: layoutModeDraft,
      promoBannerText: '',
      featuredPromo: normalizedPromo,
      heroBannerUrl: heroBannerDraft,
      customPrimaryColor: customPrimaryColorDraft,
    });
    setActiveModal('NONE');
    onToast('Estilo, portada y promoción guardados (recuerda publicar cambios)');
  };

  const openDataModal = () => {
    setSlugInput(config.slug);
    setWhatsappInput(config.whatsappPhone);
    setBusinessHoursInput(config.businessHours);
    setGoogleReviewsInput(config.googleReviewsUrl);
    setInstagramInput(config.instagramUrl ?? '');
    setFacebookInput(config.facebookUrl ?? '');
    setTiktokInput(config.tiktokUrl ?? '');
    setEnableWhatsappCart(config.enableWhatsappCart);
    setAllowDeliveryOrders(config.allowDeliveryOrders);
    setAllowTableWhatsappOrders(Boolean(config.allowTableWhatsappOrders));
    setActiveModal('DATA');
  };

  const openQrModal = () => {
    setQrStyleDraft(savedQrStyle);
    setShowStyleControls(true);
    setActiveModal('QR');
  };

  const openConnectionModal = () => {
    setLicenseKeyInput(config.licenseKey);
    setSlugInput(config.slug);
    setWhatsappInput(config.whatsappPhone);
    setBusinessHoursInput(config.businessHours);
    setThemePresetDraft(savedThemePreset);
    setLayoutModeDraft(savedLayoutMode);
    setQrStyleDraft(savedQrStyle);
    setCustomPrimaryColorDraft(config.customPrimaryColor ?? null);
    setHeroBannerDraft(config.heroBannerUrl ?? null);
    setPublicBaseUrlInput(effectivePublicBaseUrl);
    setPublishEndpointInput(effectivePublishEndpointUrl);
    setShowAdvancedServer(false);
    // Start at Step 1 so the user can always confirm their saved key right away.
    setWizardStep(1);
    setActiveModal('CONNECTION');
  };

  const handleSaveDataModal = () => {
    const cleanSlug = sanitizeMenuSlug(slugInput);
    if (!cleanSlug) {
      onToast('Escribe un enlace (slug) válido para tu negocio.');
      return;
    }
    onSaveConfig({
      slug: cleanSlug,
      whatsappPhone: sanitizeWhatsappPhone(whatsappInput),
      businessHours: businessHoursInput.trim(),
      googleReviewsUrl: googleReviewsInput.trim(),
      instagramUrl: instagramInput.trim(),
      facebookUrl: facebookInput.trim(),
      tiktokUrl: tiktokInput.trim(),
      enableWhatsappCart,
      allowDeliveryOrders,
      allowTableWhatsappOrders,
    });
    setActiveModal('NONE');
    onToast('Datos públicos guardados');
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
      whatsappPhone: sanitizeWhatsappPhone(whatsappInput),
      businessHours: businessHoursInput.trim(),
      themePreset: themePresetDraft,
      layoutMode: layoutModeDraft,
      qrStyle: mergeOnlineMenuQrStyle(qrStyleDraft),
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
      onToast('Completa los 3 pasos para activar y publicar tu menú.');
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

  const renderPhonePreview = (compact = false) => (
    <View
      style={[
        styles.phoneFrame,
        {
          backgroundColor: previewThemeMeta.bgColor,
          borderColor: colors.borderStrong,
        },
      ]}>
      <View
        style={[
          styles.phoneCover,
          {
            backgroundColor: effectivePreviewPrimary,
            height: compact ? 48 : 62,
          },
        ]}>
        {previewBannerSource ? (
          <Image
            source={previewBannerSource}
            style={styles.phoneCoverImg}
            contentFit="cover"
          />
        ) : null}
        <View style={styles.phoneCoverOverlay} />
      </View>

      <View
        style={[
          styles.phoneHeroCard,
          {
            backgroundColor: previewThemeMeta.surfaceColor,
            borderColor: previewThemeMeta.isDark
              ? 'rgba(255,255,255,0.12)'
              : 'rgba(0,0,0,0.08)',
          },
        ]}>
        <Text
          style={[styles.phoneStoreName, { color: previewThemeMeta.inkColor }]}
          numberOfLines={1}>
          {storeProfile.organizationName}
        </Text>
        <Text
          style={[styles.phoneStoreSub, { color: effectivePreviewPrimary }]}
          numberOfLines={1}>
          {storeProfile.storeName} ·{' '}
          {businessHoursInput || config.businessHours || 'Abierto hoy'}
        </Text>

        <View style={styles.phoneCtaRow}>
          {(whatsappInput || config.whatsappPhone) ? (
            <View style={styles.phoneWaPill}>
              <Text style={styles.phoneWaPillText}>WhatsApp</Text>
            </View>
          ) : null}
          <View
            style={[
              styles.phoneCatPillActive,
              { backgroundColor: effectivePreviewPrimary },
            ]}>
            <Text
              style={[
                styles.phoneCatPillText,
                { color: previewThemeMeta.isDark ? '#111113' : '#FFFFFF' },
              ]}>
              Todos
            </Text>
          </View>
          {previewCategories.slice(0, 2).map((cat) => (
            <View
              key={cat.id}
              style={[
                styles.phoneCatPill,
                {
                  borderColor: previewThemeMeta.isDark
                    ? 'rgba(255,255,255,0.16)'
                    : 'rgba(0,0,0,0.1)',
                },
              ]}>
              <View
                style={[styles.phoneCatDot, { backgroundColor: cat.color }]}
              />
              <Text
                style={[
                  styles.phoneCatPillText,
                  { color: previewThemeMeta.mutedColor },
                ]}
                numberOfLines={1}>
                {cat.name}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {!compact && previewPromoProduct ? (
        <View
          style={[
            styles.phoneFeaturedPromoCard,
            {
              backgroundColor: previewThemeMeta.surfaceColor,
              borderColor: `${previewThemeMeta.accentColor}66`,
            },
          ]}>
          {resolveProductImageSource(
            promoDraft.imageUrl ?? previewPromoProduct.imageUrl
          ) ? (
            <View style={styles.phoneFeaturedPromoMedia}>
              <Image
                source={resolveProductImageSource(
                  promoDraft.imageUrl ?? previewPromoProduct.imageUrl
                )}
                style={styles.phoneFeaturedPromoImg}
                contentFit="cover"
              />
              <View
                style={[
                  styles.phoneFeaturedPromoBadge,
                  { backgroundColor: previewThemeMeta.accentColor },
                ]}>
                <Text style={styles.phonePromoBadgeText}>
                  {promoDraft.badgeText.trim() || 'PROMO'}
                </Text>
              </View>
            </View>
          ) : null}
          <View style={styles.phoneFeaturedPromoBody}>
            <Text
              style={[
                styles.phoneFeaturedPromoEyebrow,
                { color: previewThemeMeta.accentColor },
              ]}>
              PROMO DESTACADA
            </Text>
            <Text
              style={[
                styles.phoneItemTitle,
                { color: previewThemeMeta.inkColor },
              ]}
              numberOfLines={1}>
              {previewPromoProduct.name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {parsedPromoOriginalPriceCents &&
              parsedPromoOriginalPriceCents >
                (previewPromoProduct.variants[0]?.priceCents ?? 0) ? (
                <Text
                  style={[
                    styles.phoneOldPrice,
                    { color: previewThemeMeta.mutedColor },
                  ]}>
                  {formatCurrencyCents(parsedPromoOriginalPriceCents)}
                </Text>
              ) : null}
              <Text
                style={[
                  styles.phoneNewPrice,
                  { color: previewThemeMeta.accentColor },
                ]}>
                {formatCurrencyCents(
                  previewPromoProduct.variants[0]?.priceCents ?? 0
                )}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      <View
        style={
          layoutModeDraft === 'GRID' ? styles.phoneGridWrap : styles.phoneListWrap
        }>
        {previewSampleProducts
          .slice(0, compact ? 2 : layoutModeDraft === 'GRID' ? 4 : 3)
          .map((item) => {
            const imgSource = resolveProductImageSource(item.imageUrl);
            const priceCents = item.variants[0]?.priceCents ?? 0;
            const hasMods = item.modifierGroupIds.length > 0;
            return layoutModeDraft === 'GRID' ? (
              <View
                key={item.id}
                style={[
                  styles.phoneGridCard,
                  {
                    backgroundColor: previewThemeMeta.surfaceColor,
                    borderColor: previewThemeMeta.isDark
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(0,0,0,0.08)',
                  },
                ]}>
                {imgSource ? (
                  <Image
                    source={imgSource}
                    style={styles.phoneGridImg}
                    contentFit="cover"
                  />
                ) : null}
                <View style={styles.phoneGridBody}>
                  <Text
                    style={[
                      styles.phoneItemTitle,
                      { color: previewThemeMeta.inkColor },
                    ]}
                    numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      styles.phoneItemPrice,
                      { color: previewThemeMeta.primaryColor },
                    ]}>
                    {formatCurrencyCents(priceCents)}
                  </Text>
                </View>
              </View>
            ) : (
              <View
                key={item.id}
                style={[
                  styles.phoneListRow,
                  {
                    backgroundColor: previewThemeMeta.surfaceColor,
                    borderColor: previewThemeMeta.isDark
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(0,0,0,0.08)',
                  },
                ]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Text
                      style={[
                        styles.phoneItemTitle,
                        { color: previewThemeMeta.inkColor },
                      ]}
                      numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.productType === 'COMBO' ? (
                      <View
                        style={[
                          styles.phoneMiniCombo,
                          {
                            backgroundColor: `${previewThemeMeta.accentColor}22`,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.phoneMiniComboText,
                            { color: previewThemeMeta.accentColor },
                          ]}>
                          COMBO
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {hasMods ? (
                    <View style={styles.phoneModTagsRow}>
                      <View
                        style={[
                          styles.phoneModTag,
                          { backgroundColor: '#EA580C1F' },
                        ]}>
                        <Text
                          style={[styles.phoneModTagText, { color: '#C2410C' }]}>
                          Personalizable
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <Text
                    style={[
                      styles.phoneItemPrice,
                      { color: previewThemeMeta.inkColor },
                    ]}>
                    {formatCurrencyCents(priceCents)}
                  </Text>
                </View>
                {imgSource ? (
                  <Image
                    source={imgSource}
                    style={styles.phoneListThumb}
                    contentFit="cover"
                  />
                ) : null}
              </View>
            );
          })}
      </View>
    </View>
  );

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
            <View
              style={[
                styles.slugChip,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <Globe size={13} color={colors.primary} />
              <Text
                style={[styles.slugChipText, { color: colors.ink }]}
                numberOfLines={1}>
                {shortPublicPath}
              </Text>
            </View>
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
              {savedThemeMeta.label} · {savedLayoutMode === 'GRID' ? 'Cuadrícula' : 'Lista'}
              {savedFeaturedPromo.enabled && savedFeaturedPromo.productId
                ? ` · Promo ${savedFeaturedPromo.badgeText || 'activa'}`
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
              Datos públicos, redes y WhatsApp
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              /{config.slug || 'mi-negocio'} ·{' '}
              {config.whatsappPhone ? `WA ${config.whatsappPhone}` : 'Sin WhatsApp'} ·{' '}
              {[config.instagramUrl && 'IG', config.facebookUrl && 'FB', config.tiktokUrl && 'TikTok']
                .filter(Boolean)
                .join(' · ') || 'Sin redes'}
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
              Activación y asistente inicial
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              {hasLicense
                ? `Clave guardada · ${maskedLicenseTail} · Toca para revisar los 4 pasos`
                : 'Configura clave, WhatsApp, estilo y QR en 4 pasos'}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>
      </View>

      {/* SUB-MODAL 0: Style, Promo Banner & Live Preview */}
      {renderModalShell(
        activeModal === 'APPEARANCE',
        'Estilo, promos y vista previa',
        'Elige cómo verán tus clientes la carta digital antes de publicarla.',
        <View style={styles.modalStack}>
          {/* Live Interactive Phone Mockup */}
          {renderPhonePreview(false)}

          {/* Hero Cover Banner Upload */}
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Foto de portada (banner superior)
            </Text>
            <View style={styles.optionRow}>
              <Pressable
                onPress={() => void handlePickHeroBanner()}
                disabled={uploadingBanner}
                style={[
                  styles.layoutChoiceBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                {uploadingBanner ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <ImagePlus size={15} color={colors.primary} />
                )}
                <Text style={[styles.layoutChoiceText, { color: colors.primary }]}>
                  {uploadingBanner ? 'Subiendo...' : 'Subir foto de portada'}
                </Text>
              </Pressable>

              {heroBannerDraft ? (
                <Pressable
                  onPress={() => setHeroBannerDraft(null)}
                  style={[
                    styles.outlineBtn,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                    },
                  ]}>
                  <Trash2 size={14} color={colors.inkSecondary} />
                  <Text style={[styles.outlineBtnText, { color: colors.inkSecondary }]}>
                    Usar automática
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
              Si no subes una portada propia, el menú usa automáticamente la foto
              de tu primer combo o platillo.
            </Text>
          </View>

          {/* Theme Presets & Optional TPV Accent Sync */}
          <View style={styles.field}>
            <View style={styles.urlHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Paleta y estilo del menú
              </Text>
              <Pressable
                onPress={() =>
                  setCustomPrimaryColorDraft(
                    customPrimaryColorDraft ? null : colors.primary
                  )
                }
                style={[
                  styles.tpvSyncChip,
                  {
                    backgroundColor: customPrimaryColorDraft
                      ? colors.primary
                      : colors.surfaceSubtle,
                    borderColor: customPrimaryColorDraft
                      ? colors.primary
                      : colors.borderStrong,
                  },
                ]}>
                <Palette
                  size={12}
                  color={customPrimaryColorDraft ? '#FFFFFF' : colors.inkSecondary}
                />
                <Text
                  style={[
                    styles.tpvSyncChipText,
                    {
                      color: customPrimaryColorDraft
                        ? '#FFFFFF'
                        : colors.inkSecondary,
                    },
                  ]}>
                  {customPrimaryColorDraft ? 'Usando color TPV' : 'Usar color del TPV'}
                </Text>
              </Pressable>
            </View>
            <View style={styles.themeGrid}>
              {ONLINE_MENU_THEME_PRESETS.map((preset) => {
                const active = themePresetDraft === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => setThemePresetDraft(preset.id)}
                    style={[
                      styles.themeOptionCard,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <View style={styles.themeSwatchesRow}>
                      <View
                        style={[
                          styles.themeSwatchCircle,
                          {
                            backgroundColor: preset.bgColor,
                            borderColor: colors.borderStrong,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.themeSwatchCircle,
                          { backgroundColor: preset.primaryColor },
                        ]}
                      />
                      <View
                        style={[
                          styles.themeSwatchCircle,
                          { backgroundColor: preset.accentColor },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.themeOptionTitle,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {preset.label}
                    </Text>
                    <Text
                      style={[styles.themeOptionSub, { color: colors.inkSecondary }]}
                      numberOfLines={2}>
                      {preset.description}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Layout Mode */}
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Formato inicial del catálogo
            </Text>
            <View style={styles.optionRow}>
              <Pressable
                onPress={() => setLayoutModeDraft('LIST')}
                style={[
                  styles.layoutChoiceBtn,
                  {
                    backgroundColor:
                      layoutModeDraft === 'LIST'
                        ? colors.primary
                        : colors.surfaceSubtle,
                    borderColor:
                      layoutModeDraft === 'LIST'
                        ? colors.primary
                        : colors.borderStrong,
                  },
                ]}>
                <List
                  size={15}
                  color={layoutModeDraft === 'LIST' ? '#FFFFFF' : colors.ink}
                />
                <Text
                  style={[
                    styles.layoutChoiceText,
                    { color: layoutModeDraft === 'LIST' ? '#FFFFFF' : colors.ink },
                  ]}>
                  Lista (Recomendado)
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setLayoutModeDraft('GRID')}
                style={[
                  styles.layoutChoiceBtn,
                  {
                    backgroundColor:
                      layoutModeDraft === 'GRID'
                        ? colors.primary
                        : colors.surfaceSubtle,
                    borderColor:
                      layoutModeDraft === 'GRID'
                        ? colors.primary
                        : colors.borderStrong,
                  },
                ]}>
                <LayoutGrid
                  size={15}
                  color={layoutModeDraft === 'GRID' ? '#FFFFFF' : colors.ink}
                />
                <Text
                  style={[
                    styles.layoutChoiceText,
                    { color: layoutModeDraft === 'GRID' ? '#FFFFFF' : colors.ink },
                  ]}>
                  Cuadrícula
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Visual Featured Product / Promo Banner Config */}
          <View
            style={[
              styles.promoConfigBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                  Banner visual de promoción
                </Text>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  Destaca un combo o platillo con foto real, descuento y precio
                  anterior tachado arriba de la carta.
                </Text>
              </View>
              <Switch
                value={promoDraft.enabled}
                onValueChange={(enabled) => {
                  const defaultProductId =
                    promoDraft.productId ??
                    previewCatalogProducts.find((p) => p.productType === 'COMBO')
                      ?.id ??
                    previewCatalogProducts[0]?.id ??
                    null;
                  setPromoDraft((prev) => ({
                    ...prev,
                    enabled,
                    productId: enabled ? defaultProductId : prev.productId,
                  }));
                }}
                color={colors.primary}
              />
            </View>

            {promoDraft.enabled ? (
              <View style={{ gap: 12, marginTop: 6 }}>
                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    Producto destacado
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}>
                    {previewCatalogProducts.map((prod) => {
                      const active = promoDraft.productId === prod.id;
                      const thumb = resolveProductImageSource(prod.imageUrl);
                      return (
                        <Pressable
                          key={prod.id}
                          onPress={() =>
                            setPromoDraft((prev) => ({
                              ...prev,
                              productId: prod.id,
                            }))
                          }
                          style={[
                            styles.promoProductChip,
                            {
                              backgroundColor: active
                                ? colors.primarySoft
                                : colors.surface,
                              borderColor: active
                                ? colors.primary
                                : colors.borderStrong,
                            },
                          ]}>
                          {thumb ? (
                            <Image
                              source={thumb}
                              style={styles.promoProductThumb}
                              contentFit="cover"
                            />
                          ) : null}
                          <Text
                            style={[
                              styles.promoProductChipText,
                              { color: active ? colors.primary : colors.ink },
                            ]}
                            numberOfLines={1}>
                            {prod.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    Etiqueta de descuento
                  </Text>
                  <View style={styles.optionRow}>
                    {PROMO_BADGE_PRESETS.map((presetLabel) => {
                      const active = promoDraft.badgeText.trim() === presetLabel;
                      return (
                        <Pressable
                          key={presetLabel}
                          onPress={() =>
                            setPromoDraft((prev) => ({
                              ...prev,
                              badgeText: presetLabel,
                            }))
                          }
                          style={[
                            styles.tpvSyncChip,
                            {
                              backgroundColor: active
                                ? colors.primary
                                : colors.surface,
                              borderColor: active
                                ? colors.primary
                                : colors.borderStrong,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.tpvSyncChipText,
                              { color: active ? '#FFFFFF' : colors.ink },
                            ]}>
                            {presetLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={promoDraft.badgeText}
                    onChangeText={(txt) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        badgeText: txt.slice(0, 24),
                      }))
                    }
                    maxLength={24}
                    placeholder="Ej. -20%, 2x1, Promo del día"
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
                    Precio anterior tachado (opcional)
                  </Text>
                  <TextInput
                    value={promoOriginalPriceInput}
                    onChangeText={setPromoOriginalPriceInput}
                    keyboardType="decimal-pad"
                    placeholder={
                      previewPromoProduct
                        ? `Mayor a ${formatCurrencyCents(previewPromoProduct.variants[0]?.priceCents ?? 0)}`
                        : 'Ej. 150'
                    }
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

                <View style={styles.optionRow}>
                  <Pressable
                    onPress={() => void handlePickPromoImage()}
                    disabled={uploadingPromoImage}
                    style={[
                      styles.layoutChoiceBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.primaryBorder,
                      },
                    ]}>
                    {uploadingPromoImage ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <ImagePlus size={15} color={colors.primary} />
                    )}
                    <Text
                      style={[styles.layoutChoiceText, { color: colors.primary }]}>
                      {uploadingPromoImage
                        ? 'Subiendo...'
                        : 'Foto propia de promo'}
                    </Text>
                  </Pressable>
                  {promoDraft.imageUrl ? (
                    <Pressable
                      onPress={() =>
                        setPromoDraft((prev) => ({ ...prev, imageUrl: null }))
                      }
                      style={[
                        styles.outlineBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                        },
                      ]}>
                      <Trash2 size={14} color={colors.inkSecondary} />
                      <Text
                        style={[
                          styles.outlineBtnText,
                          { color: colors.inkSecondary },
                        ]}>
                        Usar foto del platillo
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>
        </View>,
        <Pressable
          onPress={handleSaveAppearanceModal}
          style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}>
          <Save size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            Guardar estilo y promos
          </Text>
        </Pressable>
      )}

      {/* SUB-MODAL 1: Public Store Data & WhatsApp */}
      {renderModalShell(
        activeModal === 'DATA',
        'Datos públicos y WhatsApp',
        'Controla tu enlace web, horarios, reseñas y en qué canales se activa el carrito.',
        <View style={styles.modalStack}>
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Enlace del negocio (slug)
            </Text>
            <TextInput
              value={slugInput}
              onChangeText={setSlugInput}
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
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            <Text style={[styles.fieldHint, { color: colors.primary }]}>
              {buildPublicMenuUrl(
                config.publicBaseUrl,
                sanitizeMenuSlug(slugInput) || 'mi-negocio'
              )}
            </Text>
          </View>

          <View style={styles.field}>
            <View style={styles.urlHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                WhatsApp para pedidos
              </Text>
              {storeProfile.phone.trim().length > 0 ? (
                <Pressable
                  onPress={() => {
                    const digits = sanitizeWhatsappPhone(storeProfile.phone);
                    if (digits) {
                      setWhatsappInput(digits);
                      onToast('Teléfono de la tienda copiado a WhatsApp');
                    }
                  }}
                  style={[
                    styles.tpvSyncChip,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.tpvSyncChipText, { color: colors.primary }]}>
                    Usar tel. de tienda
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <WhatsappPhoneInput
              value={whatsappInput}
              onChange={setWhatsappInput}
            />
            <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
              A este número llegan los pedidos armados desde el menú web y el
              botón de WhatsApp.
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Horarios de atención
            </Text>
            <TextInput
              value={businessHoursInput}
              onChangeText={setBusinessHoursInput}
              placeholder="Ej. Jue a Lun · 12:00 PM - 12:00 AM"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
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
              Redes sociales (opcional — escribe @usuario o enlace)
            </Text>
            <TextInput
              value={instagramInput}
              onChangeText={setInstagramInput}
              placeholder="Instagram: @tunegocio o https://instagram.com/..."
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
            <TextInput
              value={facebookInput}
              onChangeText={setFacebookInput}
              placeholder="Facebook: tunegocio o https://facebook.com/..."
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
            <TextInput
              value={tiktokInput}
              onChangeText={setTiktokInput}
              placeholder="TikTok: @tunegocio o https://tiktok.com/@..."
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
          style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}>
          <Save size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            Guardar datos públicos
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

      {/* SUB-MODAL 3: Guided 4-Step Activation & Setup Wizard */}
      {renderModalShell(
        activeModal === 'CONNECTION',
        wizardStep === 1
          ? 'Paso 1 · Código de activación'
          : wizardStep === 2
            ? 'Paso 2 · Tu enlace y WhatsApp'
            : wizardStep === 3
              ? 'Paso 3 · Estilo y vista previa'
              : 'Paso 4 · QR y publicar',
        'Recorre lo esencial en orden para dejar tu menú y tus QR listos desde el inicio.',
        <View style={styles.modalStack}>
          {/* Wizard Step Indicator */}
          <View style={styles.wizardStepsRow}>
            {(
              [
                { step: 1 as const, label: '1. Clave' },
                { step: 2 as const, label: '2. WA' },
                { step: 3 as const, label: '3. Estilo' },
                { step: 4 as const, label: '4. QR' },
              ] as const
            ).map((entry) => {
              const active = wizardStep === entry.step;
              const completed =
                wizardStep > entry.step || (entry.step === 1 && hasLicense);
              return (
                <Pressable
                  key={entry.step}
                  onPress={() => setWizardStep(entry.step)}
                  style={[
                    styles.wizardStepChip,
                    {
                      backgroundColor: active
                        ? colors.primary
                        : completed
                          ? colors.successSoft
                          : colors.surfaceSubtle,
                      borderColor: active
                        ? colors.primary
                        : completed
                          ? colors.successBorder
                          : colors.border,
                    },
                  ]}>
                  {!active && completed ? (
                    <Check size={11} color={colors.success} />
                  ) : null}
                  <Text
                    style={[
                      styles.wizardStepText,
                      {
                        color: active
                          ? '#FFFFFF'
                          : completed
                            ? colors.success
                            : colors.inkSecondary,
                      },
                    ]}>
                    {entry.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {wizardStep === 1 ? (
            <View style={{ gap: 12 }}>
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
                      ? 'Queda guardado permanentemente en este dispositivo. Toca Siguiente para revisar tu WhatsApp, vista previa y QR.'
                      : 'Es el código que recibiste al activar tu menú digital. Solo se ingresa una vez y queda guardado.'}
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
            </View>
          ) : wizardStep === 2 ? (
            <View style={{ gap: 12 }}>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Nombre corto de tu enlace (slug)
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
                  Enlace corto: /{wizardSlug}
                </Text>
              </View>

              <View style={styles.field}>
                <View style={styles.urlHeaderRow}>
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    WhatsApp para recibir pedidos
                  </Text>
                  {storeProfile.phone.trim().length > 0 ? (
                    <Pressable
                      onPress={() => {
                        const digits = sanitizeWhatsappPhone(storeProfile.phone);
                        if (digits) {
                          setWhatsappInput(digits);
                          onToast('Teléfono de la tienda copiado');
                        }
                      }}
                      style={[
                        styles.tpvSyncChip,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.borderStrong,
                        },
                      ]}>
                      <Text
                        style={[styles.tpvSyncChipText, { color: colors.primary }]}>
                        Usar tel. de tienda
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <WhatsappPhoneInput
                  value={whatsappInput}
                  onChange={setWhatsappInput}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Horarios de atención (opcional)
                </Text>
                <TextInput
                  value={businessHoursInput}
                  onChangeText={setBusinessHoursInput}
                  placeholder="Ej. Mar a Dom · 12:00 PM - 11:00 PM"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>
            </View>
          ) : wizardStep === 3 ? (
            <View style={{ gap: 12 }}>
              {/* Live compact preview synced with chosen theme & layout */}
              {renderPhonePreview(true)}

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Color y estilo de tu carta
                </Text>
                <View style={styles.themeGrid}>
                  {ONLINE_MENU_THEME_PRESETS.map((preset) => {
                    const active = themePresetDraft === preset.id;
                    return (
                      <Pressable
                        key={preset.id}
                        onPress={() => setThemePresetDraft(preset.id)}
                        style={[
                          styles.themeOptionCard,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <View style={styles.themeSwatchesRow}>
                          <View
                            style={[
                              styles.themeSwatchCircle,
                              {
                                backgroundColor: preset.bgColor,
                                borderColor: colors.borderStrong,
                              },
                            ]}
                          />
                          <View
                            style={[
                              styles.themeSwatchCircle,
                              { backgroundColor: preset.primaryColor },
                            ]}
                          />
                          <View
                            style={[
                              styles.themeSwatchCircle,
                              { backgroundColor: preset.accentColor },
                            ]}
                          />
                        </View>
                        <Text
                          style={[
                            styles.themeOptionTitle,
                            { color: active ? colors.primary : colors.ink },
                          ]}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Formato del catálogo
                </Text>
                <View style={styles.optionRow}>
                  <Pressable
                    onPress={() => setLayoutModeDraft('LIST')}
                    style={[
                      styles.layoutChoiceBtn,
                      {
                        backgroundColor:
                          layoutModeDraft === 'LIST'
                            ? colors.primary
                            : colors.surfaceSubtle,
                        borderColor:
                          layoutModeDraft === 'LIST'
                            ? colors.primary
                            : colors.borderStrong,
                      },
                    ]}>
                    <List
                      size={14}
                      color={layoutModeDraft === 'LIST' ? '#FFFFFF' : colors.ink}
                    />
                    <Text
                      style={[
                        styles.layoutChoiceText,
                        {
                          color:
                            layoutModeDraft === 'LIST' ? '#FFFFFF' : colors.ink,
                        },
                      ]}>
                      Lista
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setLayoutModeDraft('GRID')}
                    style={[
                      styles.layoutChoiceBtn,
                      {
                        backgroundColor:
                          layoutModeDraft === 'GRID'
                            ? colors.primary
                            : colors.surfaceSubtle,
                        borderColor:
                          layoutModeDraft === 'GRID'
                            ? colors.primary
                            : colors.borderStrong,
                      },
                    ]}>
                    <LayoutGrid
                      size={14}
                      color={layoutModeDraft === 'GRID' ? '#FFFFFF' : colors.ink}
                    />
                    <Text
                      style={[
                        styles.layoutChoiceText,
                        {
                          color:
                            layoutModeDraft === 'GRID' ? '#FFFFFF' : colors.ink,
                        },
                      ]}>
                      Cuadrícula
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <View
                style={[
                  styles.wizardQrPreviewCard,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <View
                  style={[
                    styles.qrFrame,
                    { backgroundColor: qrStyleDraft.bgColor, padding: 10 },
                  ]}>
                  <StyledQrCode
                    value={wizardQrUrl}
                    size={136}
                    dotStyle={qrStyleDraft.dotStyle}
                    eyeStyle={qrStyleDraft.eyeStyle}
                    errorCorrectionLevel={qrStyleDraft.errorCorrectionLevel}
                    fgColor={qrStyleDraft.fgColor}
                    bgColor={qrStyleDraft.bgColor}
                    logoUrl={qrStyleDraft.showLogo ? storeProfile.logoUrl : null}
                  />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    Tu QR de menú
                  </Text>
                  <Text
                    style={[styles.fieldHint, { color: colors.inkSecondary }]}>
                    Prueba bajar la seguridad a <Text style={{ fontWeight: '800' }}>L</Text> o <Text style={{ fontWeight: '800' }}>M</Text> (sin logo) para obtener cuadros más grandes y fáciles de imprimir en ticket.
                  </Text>
                  <View style={styles.toggleRow}>
                    <Text style={[styles.toggleTitle, { color: colors.ink, fontSize: 12.5 }]}>
                      Logo al centro
                    </Text>
                    <Switch
                      value={qrStyleDraft.showLogo}
                      onValueChange={(v) =>
                        setQrStyleDraft((p) => ({ ...p, showLogo: v }))
                      }
                      color={colors.primary}
                    />
                  </View>
                </View>
              </View>

              {renderEclSelector(
                qrStyleDraft.errorCorrectionLevel,
                qrStyleDraft.showLogo && Boolean(storeProfile.logoUrl),
                wizardQrMatrixSize,
                (level) =>
                  setQrStyleDraft((p) => ({
                    ...p,
                    errorCorrectionLevel: level,
                  })),
                colors.surfaceSubtle
              )}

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
                            backgroundColor: colors.surfaceSubtle,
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

              <View
                style={[
                  styles.summaryChecklist,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[styles.fieldHint, { color: colors.ink }]}>
                  • Clave: <Text style={{ fontWeight: '800' }}>{licenseKeyInput.trim() ? `Guardada (${licenseKeyInput.trim().slice(-4)})` : 'Pendiente'}</Text>
                </Text>
                <Text style={[styles.fieldHint, { color: colors.ink }]}>
                  • Enlace: <Text style={{ fontWeight: '800' }}>/{wizardSlug}</Text>
                </Text>
                <Text style={[styles.fieldHint, { color: colors.ink }]}>
                  • WhatsApp: <Text style={{ fontWeight: '800' }}>{whatsappInput ? `+${whatsappInput}` : 'Sin configurar'}</Text>
                </Text>
                <Text style={[styles.fieldHint, { color: colors.ink }]}>
                  • Estilo: <Text style={{ fontWeight: '800' }}>{previewThemeMeta.label} · {layoutModeDraft === 'GRID' ? 'Cuadrícula' : 'Lista'}</Text>
                </Text>
                <Text style={[styles.fieldHint, { color: colors.ink }]}>
                  • QR: <Text style={{ fontWeight: '800' }}>Nivel {qrStyleDraft.errorCorrectionLevel}{wizardQrMatrixSize ? ` (${wizardQrMatrixSize}×${wizardQrMatrixSize})` : ''}</Text>
                </Text>
              </View>
            </View>
          )}
        </View>,
        <View style={styles.wizardFooterRow}>
          {wizardStep > 1 ? (
            <Pressable
              onPress={() =>
                setWizardStep((prev) =>
                  prev === 4 ? 3 : prev === 3 ? 2 : 1
                )
              }
              style={[
                styles.outlineBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                },
              ]}>
              <ArrowLeft size={15} color={colors.ink} />
              <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                Atrás
              </Text>
            </Pressable>
          ) : null}

          {wizardStep < 4 ? (
            <Pressable
              onPress={() => {
                if (wizardStep === 1 && !licenseKeyInput.trim()) {
                  onToast('Ingresa tu código de activación para continuar.');
                  return;
                }
                if (wizardStep === 2 && !sanitizeMenuSlug(slugInput)) {
                  onToast('Escribe un enlace (slug) válido para tu negocio.');
                  return;
                }
                setWizardStep((prev) =>
                  prev === 1 ? 2 : prev === 2 ? 3 : 4
                );
              }}
              style={[
                styles.primaryBtn,
                { flex: 1, backgroundColor: colors.primary },
              ]}>
              <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
                Siguiente
              </Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </Pressable>
          ) : (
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
        </View>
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
});
