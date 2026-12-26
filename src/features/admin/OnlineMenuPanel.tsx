import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Download,
  Globe,
  KeyRound,
  Palette,
  Printer,
  QrCode,
  Save,
  Share2,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import type { StoreProfile } from '@/data/repository';
import type {
  SeedDiningTable,
  TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import {
  buildOnlineMenuSnapshot,
  buildPublicMenuUrl,
  DEFAULT_ONLINE_MENU_API_URL,
  DEFAULT_ONLINE_MENU_BASE_URL,
  MAX_ONLINE_MENU_BYTES,
  MAX_ONLINE_MENU_PRODUCTS,
  mergeOnlineMenuQrStyle,
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  type OnlineMenuConfig,
  type OnlineMenuQrStyle,
  type QrDotStyle,
  type QrEyeStyle,
} from '@/domain/online-menu/onlineMenu';
import { useAppTheme } from '@/ui/useAppTheme';
import { downloadQrSvgOnWeb, printQrPlaquesOnWeb } from './qrPrintHelper';
import { StyledQrCode } from './StyledQrCode';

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

const LOCAL_TEST_MENU_BASE_URL = 'http://192.168.100.2:4173';
const LOCAL_TEST_API_BASE_URL = 'http://192.168.100.2:8788';

interface OnlineMenuPanelProps {
  config: OnlineMenuConfig;
  catalog: TaqueriaCatalogSnapshot;
  storeProfile: StoreProfile;
  tables: readonly SeedDiningTable[];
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
  onSaveConfig,
  onPublish,
  onToast,
}: OnlineMenuPanelProps) {
  const { colors } = useAppTheme();

  const [syncedConfig, setSyncedConfig] = useState(config);
  const [licenseKeyInput, setLicenseKeyInput] = useState(config.licenseKey);
  const [slugInput, setSlugInput] = useState(config.slug);
  const [whatsappInput, setWhatsappInput] = useState(config.whatsappPhone);
  const [businessHoursInput, setBusinessHoursInput] = useState(
    config.businessHours
  );
  const [googleReviewsInput, setGoogleReviewsInput] = useState(
    config.googleReviewsUrl
  );
  const [enableWhatsappCart, setEnableWhatsappCart] = useState(
    config.enableWhatsappCart
  );
  const [allowDeliveryOrders, setAllowDeliveryOrders] = useState(
    config.allowDeliveryOrders
  );
  const [publicBaseUrlInput, setPublicBaseUrlInput] = useState(
    config.publicBaseUrl
  );
  const [publishEndpointInput, setPublishEndpointInput] = useState(
    config.publishEndpointUrl
  );
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [qrStyleDraft, setQrStyleDraft] = useState<OnlineMenuQrStyle>(() =>
    mergeOnlineMenuQrStyle(config.qrStyle)
  );
  const [qrStyleOpen, setQrStyleOpen] = useState(true);

  const savedQrStyle = useMemo(
    () => mergeOnlineMenuQrStyle(config.qrStyle),
    [config.qrStyle]
  );

  // Keep draft inputs aligned when external sync or publish updates config
  if (
    syncedConfig.licenseKey !== config.licenseKey ||
    syncedConfig.slug !== config.slug ||
    syncedConfig.whatsappPhone !== config.whatsappPhone ||
    syncedConfig.businessHours !== config.businessHours ||
    syncedConfig.googleReviewsUrl !== config.googleReviewsUrl ||
    syncedConfig.enableWhatsappCart !== config.enableWhatsappCart ||
    syncedConfig.allowDeliveryOrders !== config.allowDeliveryOrders ||
    syncedConfig.publicBaseUrl !== config.publicBaseUrl ||
    syncedConfig.publishEndpointUrl !== config.publishEndpointUrl ||
    JSON.stringify(mergeOnlineMenuQrStyle(syncedConfig.qrStyle)) !==
      JSON.stringify(savedQrStyle)
  ) {
    setSyncedConfig(config);
    setLicenseKeyInput(config.licenseKey);
    setSlugInput(config.slug);
    setWhatsappInput(config.whatsappPhone);
    setBusinessHoursInput(config.businessHours);
    setGoogleReviewsInput(config.googleReviewsUrl);
    setEnableWhatsappCart(config.enableWhatsappCart);
    setAllowDeliveryOrders(config.allowDeliveryOrders);
    setPublicBaseUrlInput(config.publicBaseUrl);
    setPublishEndpointInput(config.publishEndpointUrl);
    setQrStyleDraft(savedQrStyle);
  }

  const sanitizedSlug = useMemo(() => sanitizeMenuSlug(slugInput), [slugInput]);
  const sanitizedPhone = useMemo(
    () => sanitizeWhatsappPhone(whatsappInput),
    [whatsappInput]
  );

  const effectiveDraftConfig: OnlineMenuConfig = useMemo(
    () => ({
      ...config,
      licenseKey: licenseKeyInput.trim(),
      slug: sanitizedSlug,
      whatsappPhone: sanitizedPhone,
      businessHours: businessHoursInput.trim(),
      googleReviewsUrl: googleReviewsInput.trim(),
      enableWhatsappCart,
      allowDeliveryOrders,
      publicBaseUrl: publicBaseUrlInput.trim() || DEFAULT_ONLINE_MENU_BASE_URL,
      publishEndpointUrl:
        publishEndpointInput.trim() || DEFAULT_ONLINE_MENU_API_URL,
      qrStyle: mergeOnlineMenuQrStyle(qrStyleDraft),
    }),
    [
      config,
      licenseKeyInput,
      sanitizedSlug,
      sanitizedPhone,
      businessHoursInput,
      googleReviewsInput,
      enableWhatsappCart,
      allowDeliveryOrders,
      publicBaseUrlInput,
      publishEndpointInput,
      qrStyleDraft,
    ]
  );

  const isDirty = useMemo(() => {
    return (
      effectiveDraftConfig.licenseKey !== config.licenseKey ||
      effectiveDraftConfig.slug !== config.slug ||
      effectiveDraftConfig.whatsappPhone !== config.whatsappPhone ||
      effectiveDraftConfig.businessHours !== config.businessHours ||
      effectiveDraftConfig.googleReviewsUrl !== config.googleReviewsUrl ||
      effectiveDraftConfig.enableWhatsappCart !== config.enableWhatsappCart ||
      effectiveDraftConfig.allowDeliveryOrders !== config.allowDeliveryOrders ||
      effectiveDraftConfig.publicBaseUrl !== config.publicBaseUrl ||
      effectiveDraftConfig.publishEndpointUrl !== config.publishEndpointUrl ||
      JSON.stringify(effectiveDraftConfig.qrStyle) !== JSON.stringify(savedQrStyle)
    );
  }, [effectiveDraftConfig, config, savedQrStyle]);

  const snapshotPreview = useMemo(
    () =>
      buildOnlineMenuSnapshot({
        catalog,
        storeProfile,
        config: effectiveDraftConfig,
        publishedAt: config.lastPublishedAt ?? '2026-01-01T00:00:00.000Z',
      }),
    [catalog, storeProfile, effectiveDraftConfig, config.lastPublishedAt]
  );

  const liveMenuUrl = useMemo(
    () =>
      buildPublicMenuUrl(
        effectiveDraftConfig.publicBaseUrl,
        sanitizedSlug || 'mi-negocio'
      ),
    [effectiveDraftConfig.publicBaseUrl, sanitizedSlug]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? null,
    [tables, selectedTableId]
  );

  const targetQrUrl = useMemo(
    () =>
      buildPublicMenuUrl(
        effectiveDraftConfig.publicBaseUrl,
        sanitizedSlug || 'mi-negocio',
        selectedTable?.name ?? null
      ),
    [effectiveDraftConfig.publicBaseUrl, sanitizedSlug, selectedTable]
  );

  const hasLicense = licenseKeyInput.trim().length > 0;
  const canPublish =
    hasLicense && sanitizedSlug.length > 0 && snapshotPreview.ok && !publishing;

  const sizeKb = Math.max(1, Math.ceil(snapshotPreview.bytes / 1024));
  const maxKb = Math.floor(MAX_ONLINE_MENU_BYTES / 1000);

  const patchQrStyle = (patch: Partial<OnlineMenuQrStyle>) => {
    setQrStyleDraft((prev) => ({ ...prev, ...patch }));
  };

  const buildSavePatch = (): Partial<OnlineMenuConfig> => ({
    licenseKey: effectiveDraftConfig.licenseKey,
    slug: effectiveDraftConfig.slug,
    whatsappPhone: effectiveDraftConfig.whatsappPhone,
    businessHours: effectiveDraftConfig.businessHours,
    googleReviewsUrl: effectiveDraftConfig.googleReviewsUrl,
    enableWhatsappCart: effectiveDraftConfig.enableWhatsappCart,
    allowDeliveryOrders: effectiveDraftConfig.allowDeliveryOrders,
    publicBaseUrl: effectiveDraftConfig.publicBaseUrl,
    publishEndpointUrl: effectiveDraftConfig.publishEndpointUrl,
    qrStyle: effectiveDraftConfig.qrStyle,
  });

  const handleSave = () => {
    if (!sanitizedSlug) {
      onToast('Escribe un enlace (slug) válido para tu negocio.');
      return;
    }
    setSlugInput(sanitizedSlug);
    setWhatsappInput(sanitizedPhone);
    onSaveConfig(buildSavePatch());
    onToast('Configuración del menú web guardada');
  };

  const handlePublish = async () => {
    if (!hasLicense) {
      onToast('Ingresa tu código de licencia para publicar el menú.');
      return;
    }
    if (!sanitizedSlug) {
      onToast('Define un enlace (slug) válido antes de publicar.');
      return;
    }
    if (isDirty) {
      setSlugInput(sanitizedSlug);
      setWhatsappInput(sanitizedPhone);
      onSaveConfig(buildSavePatch());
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
    const label = selectedTable
      ? `Menú digital — ${selectedTable.name}`
      : `Menú digital de ${storeProfile.organizationName}`;
    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: label, url: targetQrUrl });
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(targetQrUrl);
          onToast('Enlace copiado al portapapeles');
          return;
        }
      } catch {
        // Fallback notice below
      }
      onToast('Selecciona y copia el enlace debajo del QR');
      return;
    }

    try {
      await Share.share({
        title: label,
        message: `${label}\n${targetQrUrl}`,
        url: targetQrUrl,
      });
    } catch {
      onToast('No se pudo abrir el menú de compartir');
    }
  };

  const handleCopyForNfc = async () => {
    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText
    ) {
      try {
        await navigator.clipboard.writeText(targetQrUrl);
        onToast('URL copiada lista para grabar en etiqueta NFC');
        return;
      } catch {
        // Fall through to share / hint
      }
    }

    if (Platform.OS !== 'web') {
      try {
        await Share.share({
          message: targetQrUrl,
          url: targetQrUrl,
        });
        return;
      } catch {
        // Fall through to toast
      }
    }

    onToast('Mantén presionada la URL debajo del QR para copiarla en NFC');
  };

  const sortedTables = useMemo(
    () => [...tables].sort((a, b) => a.sortOrder - b.sortOrder),
    [tables]
  );

  return (
    <View style={styles.stack}>
      {/* Card 1: Status & Publishing */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.primarySoft },
              ]}>
              <Globe size={18} color={colors.primary} />
            </View>
            <View style={styles.cardTitleText}>
              <Text style={[styles.cardTitle, { color: colors.ink }]}>
                Estado y publicación
              </Text>
              <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
                Publica tu catálogo actual como carta digital QR y WhatsApp.
              </Text>
            </View>
          </View>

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

        <View
          style={[
            styles.urlPreviewBox,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
            },
          ]}>
          <Text style={[styles.urlCaption, { color: colors.inkMuted }]}>
            Enlace público del menú
          </Text>
          <Text
            style={[styles.urlValue, { color: colors.primary }]}
            selectable>
            {config.lastPublishedUrl && !isDirty
              ? config.lastPublishedUrl
              : liveMenuUrl}
          </Text>
          {config.lastPublishedAt ? (
            <Text style={[styles.metaSmall, { color: colors.inkSecondary }]}>
              Última publicación: {formatPublishedAt(config.lastPublishedAt)}
            </Text>
          ) : null}
        </View>

        <View style={styles.statsRow}>
          <View
            style={[
              styles.statChip,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[styles.statText, { color: colors.ink }]}>
              {snapshotPreview.productsCount} / {MAX_ONLINE_MENU_PRODUCTS}{' '}
              productos · {sizeKb} KB / {maxKb} KB
            </Text>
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
            <AlertTriangle size={16} color={colors.warning} />
            <Text style={[styles.alertText, { color: colors.warning }]}>
              Se omitirán {snapshotPreview.skippedLocalImages} imagen(es)
              locales o mayores a 45 KB al publicar en la web.
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => void handlePublish()}
          disabled={!canPublish}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: canPublish
                ? pressed
                  ? colors.primaryPressed
                  : colors.primary
                : colors.surfaceMuted,
            },
          ]}>
          {publishing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <CloudUpload
              size={18}
              color={canPublish ? '#FFFFFF' : colors.inkMuted}
            />
          )}
          <Text
            style={[
              styles.primaryBtnText,
              { color: canPublish ? '#FFFFFF' : colors.inkMuted },
            ]}>
            {publishing
              ? 'Publicando menú...'
              : 'Publicar menú en línea'}
          </Text>
        </Pressable>

        {!hasLicense ? (
          <Text style={[styles.hintText, { color: colors.warning }]}>
            Ingresa tu código de licencia en la sección de abajo para habilitar
            las publicaciones en la nube.
          </Text>
        ) : isDirty ? (
          <Text style={[styles.hintText, { color: colors.inkSecondary }]}>
            Tienes cambios sin guardar; al publicar se guardarán
            automáticamente.
          </Text>
        ) : null}
      </View>

      {/* Card 2: License & Public Store Data */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.cardTitleGroup}>
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: colors.primarySoft },
            ]}>
            <KeyRound size={18} color={colors.primary} />
          </View>
          <View style={styles.cardTitleText}>
            <Text style={[styles.cardTitle, { color: colors.ink }]}>
              Licencia y datos públicos
            </Text>
            <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
              Configura tu enlace, WhatsApp, horarios y opciones de pedido.
            </Text>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Código de licencia
          </Text>
          <TextInput
            value={licenseKeyInput}
            onChangeText={setLicenseKeyInput}
            placeholder="Ej. COCINA-PRO-XXXX"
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
          <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
            Ingresa la licencia entregada para habilitar publicaciones en la
            nube.
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Slug / Enlace del negocio
          </Text>
          <TextInput
            value={slugInput}
            onChangeText={setSlugInput}
            onBlur={() => {
              if (sanitizedSlug) setSlugInput(sanitizedSlug);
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
            Vista previa: {liveMenuUrl}
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            WhatsApp para pedidos
          </Text>
          <TextInput
            value={whatsappInput}
            onChangeText={(text) => setWhatsappInput(sanitizeWhatsappPhone(text))}
            placeholder="Ej. 526421362078 (código de país + número)"
            placeholderTextColor={colors.inkMuted}
            keyboardType="phone-pad"
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />
          <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
            Solo dígitos con código de país (sin signos + ni espacios).
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Horarios de atención
          </Text>
          <TextInput
            value={businessHoursInput}
            onChangeText={setBusinessHoursInput}
            placeholder="Ej. Lun a Dom · 12:00 PM - 11:00 PM"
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
          <Text style={[styles.fieldHint, { color: colors.inkSecondary }]}>
            Se muestra al pie del menú web y sirve para placas NFC/QR en mesas.
          </Text>
        </View>

        <View
          style={[
            styles.toggleList,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
            },
          ]}>
          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                Permitir carrito por WhatsApp
              </Text>
              <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                Actívalo para recibir pedidos por WhatsApp; desactívalo para
                mostrar solo vista QR informativa.
              </Text>
            </View>
            <Switch
              value={enableWhatsappCart}
              onValueChange={setEnableWhatsappCart}
              color={colors.primary}
            />
          </View>

          <View
            style={[styles.divider, { backgroundColor: colors.border }]}
          />

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                Permitir pedidos a domicilio
              </Text>
              <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                Incluye el canal de envío a domicilio dentro del menú en línea.
              </Text>
            </View>
            <Switch
              value={allowDeliveryOrders}
              onValueChange={setAllowDeliveryOrders}
              color={colors.primary}
            />
          </View>
        </View>

        {/* Collapsible Advanced Configuration */}
        <View
          style={[
            styles.advancedBox,
            { borderColor: colors.border, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Pressable
            onPress={() => setAdvancedOpen((prev) => !prev)}
            style={styles.advancedHeader}>
            <Text style={[styles.advancedTitle, { color: colors.ink }]}>
              Configuración avanzada (Dominio / Worker)
            </Text>
            {advancedOpen ? (
              <ChevronUp size={18} color={colors.inkSecondary} />
            ) : (
              <ChevronDown size={18} color={colors.inkSecondary} />
            )}
          </Pressable>

          {advancedOpen ? (
            <View style={styles.advancedBody}>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Dominio público del menú
                </Text>
                <TextInput
                  value={publicBaseUrlInput}
                  onChangeText={setPublicBaseUrlInput}
                  placeholder={DEFAULT_ONLINE_MENU_BASE_URL}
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
                  URL del servidor Worker
                </Text>
                <TextInput
                  value={publishEndpointInput}
                  onChangeText={setPublishEndpointInput}
                  placeholder={DEFAULT_ONLINE_MENU_API_URL}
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

              <View style={styles.localPresetRow}>
                <Pressable
                  onPress={() => {
                    setPublicBaseUrlInput(LOCAL_TEST_MENU_BASE_URL);
                    setPublishEndpointInput(LOCAL_TEST_API_BASE_URL);
                    onToast(
                      'Servidor local aplicado (192.168.100.2). Toca Guardar.'
                    );
                  }}
                  style={[
                    styles.localPresetBtn,
                    {
                      borderColor: colors.primaryBorder,
                      backgroundColor: colors.primarySoft,
                    },
                  ]}>
                  <Text style={[styles.localPresetText, { color: colors.primary }]}>
                    Usar servidor local (pruebas)
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setPublicBaseUrlInput(DEFAULT_ONLINE_MENU_BASE_URL);
                    setPublishEndpointInput(DEFAULT_ONLINE_MENU_API_URL);
                    onToast('URLs de producción restauradas.');
                  }}
                  style={[
                    styles.localPresetBtn,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                    },
                  ]}>
                  <Text style={[styles.localPresetText, { color: colors.inkSecondary }]}>
                    Restaurar nube
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        <Pressable
          onPress={handleSave}
          style={({ pressed }) => [
            styles.saveBtn,
            {
              backgroundColor: isDirty
                ? pressed
                  ? colors.primaryPressed
                  : colors.primary
                : colors.primarySoft,
              borderColor: isDirty ? colors.primary : colors.primaryBorder,
            },
          ]}>
          <Save size={16} color={isDirty ? '#FFFFFF' : colors.primary} />
          <Text
            style={[
              styles.saveBtnText,
              { color: isDirty ? '#FFFFFF' : colors.primary },
            ]}>
            {isDirty ? 'Guardar configuración' : 'Configuración guardada'}
          </Text>
        </Pressable>
      </View>

      {/* Card 3: Styled QR Generator & Table Plaques */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.primarySoft },
              ]}>
              <QrCode size={18} color={colors.primary} />
            </View>
            <View style={styles.cardTitleText}>
              <Text style={[styles.cardTitle, { color: colors.ink }]}>
                Generador de QR estilizado para mesas
              </Text>
              <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
                Personaliza puntos, esquinas, color y logo para imprimir en
                acrílico o grabar en etiquetas NFC.
              </Text>
            </View>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          <Pressable
            onPress={() => setSelectedTableId(null)}
            style={[
              styles.chip,
              selectedTableId === null
                ? {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  }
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
                    ? {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      }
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

        {/* Styled Printable Plaque Preview */}
        <View
          style={[
            styles.qrPreviewBox,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
            },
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
                size={212}
                dotStyle={qrStyleDraft.dotStyle}
                eyeStyle={qrStyleDraft.eyeStyle}
                fgColor={qrStyleDraft.fgColor}
                bgColor={qrStyleDraft.bgColor}
                logoUrl={
                  qrStyleDraft.showLogo ? storeProfile.logoUrl : null
                }
              />
            </View>

            {qrStyleDraft.cardSubtitle ? (
              <Text style={styles.plaqueSubtitle}>
                {qrStyleDraft.cardSubtitle}
              </Text>
            ) : null}
            <Text
              style={[styles.qrUrlText, { color: qrStyleDraft.fgColor }]}
              selectable>
              {targetQrUrl}
            </Text>
          </View>
        </View>

        {/* QR Styling Controls */}
        <View
          style={[
            styles.advancedBox,
            { borderColor: colors.border, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Pressable
            onPress={() => setQrStyleOpen((prev) => !prev)}
            style={styles.advancedHeader}>
            <View style={styles.styleHeaderLeft}>
              <Palette size={16} color={colors.primary} />
              <Text style={[styles.advancedTitle, { color: colors.ink }]}>
                Estilo de tarjeta y QR
              </Text>
            </View>
            {qrStyleOpen ? (
              <ChevronUp size={18} color={colors.inkSecondary} />
            ) : (
              <ChevronDown size={18} color={colors.inkSecondary} />
            )}
          </Pressable>

          {qrStyleOpen ? (
            <View style={styles.advancedBody}>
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
                        onPress={() => patchQrStyle({ dotStyle: opt.value })}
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
                        onPress={() => patchQrStyle({ eyeStyle: opt.value })}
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
                <View style={styles.swatchRow}>
                  {QR_COLOR_PRESETS.map((preset) => {
                    const active =
                      qrStyleDraft.fgColor.toUpperCase() === preset.color;
                    return (
                      <Pressable
                        key={preset.color}
                        onPress={() => patchQrStyle({ fgColor: preset.color })}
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
                  Título de la tarjeta
                </Text>
                <TextInput
                  value={qrStyleDraft.cardTitle}
                  onChangeText={(text) => patchQrStyle({ cardTitle: text })}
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
                  Subtítulo / llamada a WhatsApp
                </Text>
                <TextInput
                  value={qrStyleDraft.cardSubtitle}
                  onChangeText={(text) => patchQrStyle({ cardSubtitle: text })}
                  placeholder="Ve fotos, precios y pide por WhatsApp"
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
                    Mostrar logo de la tienda al centro
                  </Text>
                  <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                    {storeProfile.logoUrl
                      ? 'Usa corrección alta (H) para que siga escaneando rápido.'
                      : 'Sube un logo en "Tienda y logotipo" para mostrarlo aquí.'}
                  </Text>
                </View>
                <Switch
                  value={qrStyleDraft.showLogo}
                  onValueChange={(v) => patchQrStyle({ showLogo: v })}
                  color={colors.primary}
                />
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleTextCol}>
                  <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                    Mostrar etiqueta de mesa
                  </Text>
                  <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                    Resalta el nombre de la mesa al generar placas individuales.
                  </Text>
                </View>
                <Switch
                  value={qrStyleDraft.showTableBadge}
                  onValueChange={(v) => patchQrStyle({ showTableBadge: v })}
                  color={colors.primary}
                />
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.qrActionsRow}>
          <Pressable
            onPress={() => {
              if (Platform.OS !== 'web') {
                void handleShareUrl();
                return;
              }
              const ok = printQrPlaquesOnWeb({
                cards: [
                  {
                    label: selectedTable?.name ?? null,
                    url: targetQrUrl,
                  },
                ],
                storeName: storeProfile.organizationName,
                logoUrl: storeProfile.logoUrl,
                style: qrStyleDraft,
              });
              if (!ok) {
                onToast('Permite ventanas emergentes para imprimir el QR.');
              }
            }}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: pressed
                  ? colors.primaryPressed
                  : colors.primary,
              },
            ]}>
            <Printer size={16} color="#FFFFFF" />
            <Text style={styles.actionBtnTextLight}>
              {selectedTable ? `Imprimir ${selectedTable.name}` : 'Imprimir tarjeta QR'}
            </Text>
          </Pressable>

          {Platform.OS === 'web' && sortedTables.length > 0 ? (
            <Pressable
              onPress={() => {
                const cards = sortedTables.map((tbl) => ({
                  label: tbl.name,
                  url: buildPublicMenuUrl(
                    effectiveDraftConfig.publicBaseUrl,
                    sanitizedSlug || 'mi-negocio',
                    tbl.name
                  ),
                }));
                const ok = printQrPlaquesOnWeb({
                  cards,
                  storeName: storeProfile.organizationName,
                  logoUrl: storeProfile.logoUrl,
                  style: qrStyleDraft,
                });
                if (!ok) {
                  onToast('Permite ventanas emergentes para imprimir las mesas.');
                }
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                styles.actionBtnOutline,
                {
                  backgroundColor: pressed
                    ? colors.surfaceMuted
                    : colors.surfaceSubtle,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <Printer size={16} color={colors.primary} />
              <Text style={[styles.actionBtnTextDark, { color: colors.primary }]}>
                Imprimir todas ({sortedTables.length})
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.qrActionsRow}>
          {Platform.OS === 'web' ? (
            <Pressable
              onPress={() => {
                const fileSlug = selectedTable
                  ? `qr-${sanitizedSlug || 'menu'}-${sanitizeMenuSlug(selectedTable.name)}`
                  : `qr-${sanitizedSlug || 'menu'}`;
                const ok = downloadQrSvgOnWeb({
                  fileName: fileSlug,
                  url: targetQrUrl,
                  logoUrl: storeProfile.logoUrl,
                  style: qrStyleDraft,
                });
                onToast(
                  ok
                    ? 'QR vectorial (.svg) descargado'
                    : 'No se pudo descargar el SVG'
                );
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                styles.actionBtnOutline,
                {
                  backgroundColor: pressed
                    ? colors.surfaceMuted
                    : colors.surfaceSubtle,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <Download size={16} color={colors.ink} />
              <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
                Descargar SVG
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => void handleShareUrl()}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.actionBtnOutline,
              {
                backgroundColor: pressed
                  ? colors.surfaceMuted
                  : colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Share2 size={16} color={colors.ink} />
            <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
              Compartir enlace
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleCopyForNfc()}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.actionBtnOutline,
              {
                backgroundColor: pressed
                  ? colors.surfaceMuted
                  : colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Copy size={16} color={colors.ink} />
            <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
              Copiar URL NFC
            </Text>
          </Pressable>
        </View>

        {isDirty ? (
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: pressed
                  ? colors.primaryPressed
                  : colors.primary,
                borderColor: colors.primary,
              },
            ]}>
            <Save size={16} color="#FFFFFF" />
            <Text style={[styles.saveBtnText, { color: '#FFFFFF' }]}>
              Guardar estilo del QR
            </Text>
          </Pressable>
        ) : null}
      </View>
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
  urlCaption: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  urlValue: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  metaSmall: {
    fontSize: 12,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statChip: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statText: {
    fontSize: 12.5,
    fontWeight: '700',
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
    fontSize: 14.5,
    fontWeight: '800',
  },
  hintText: {
    fontSize: 12,
    lineHeight: 17,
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
  divider: {
    height: 1,
  },
  advancedBox: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  advancedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  advancedTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  advancedBody: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 12,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '800',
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
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  qrTargetLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFallback: {
    fontSize: 12,
    padding: 20,
  },
  qrUrlText: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  qrHint: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  qrActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  actionBtnOutline: {
    borderWidth: 1,
  },
  actionBtnTextLight: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  actionBtnTextDark: {
    fontSize: 13,
    fontWeight: '800',
  },
  localPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  localPresetBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  localPresetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  plaqueCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 18,
    gap: 8,
  },
  plaqueAccentBar: {
    alignSelf: 'stretch',
    height: 9,
    marginHorizontal: -18,
    marginBottom: 8,
  },
  plaqueStoreName: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#475569',
    textAlign: 'center',
  },
  plaqueTableBadge: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 3,
  },
  plaqueTableBadgeText: {
    fontSize: 14,
    fontWeight: '800',
  },
  plaqueTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  plaqueSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  styleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
    width: 14,
    height: 14,
    borderRadius: 999,
  },
  swatchLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
});
