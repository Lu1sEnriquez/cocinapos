import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  MessageSquare,
  Palette,
  Printer,
  QrCode,
  Save,
  Share2,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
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

type ActiveSubModal = 'NONE' | 'DATA' | 'QR' | 'CONNECTION';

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

  // Sub-modal 1: Public data & WhatsApp channels draft
  const [slugInput, setSlugInput] = useState(config.slug);
  const [whatsappInput, setWhatsappInput] = useState(config.whatsappPhone);
  const [businessHoursInput, setBusinessHoursInput] = useState(config.businessHours);
  const [googleReviewsInput, setGoogleReviewsInput] = useState(config.googleReviewsUrl);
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

  // Sub-modal 3: License & Server connection draft
  const [licenseKeyInput, setLicenseKeyInput] = useState(config.licenseKey);
  const [publicBaseUrlInput, setPublicBaseUrlInput] = useState(config.publicBaseUrl);
  const [publishEndpointInput, setPublishEndpointInput] = useState(
    config.publishEndpointUrl
  );

  const detectedLocalHost = useMemo(
    () => resolveDetectedLocalHost(localDeviceIp),
    [localDeviceIp]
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
        config.publicBaseUrl,
        sanitizeMenuSlug(config.slug) || 'mi-negocio'
      ),
    [config.publicBaseUrl, config.slug]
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
        config.publicBaseUrl,
        sanitizeMenuSlug(config.slug) || 'mi-negocio',
        selectedTable?.name ?? null
      ),
    [config.publicBaseUrl, config.slug, selectedTable]
  );

  const hasLicense = config.licenseKey.trim().length > 0;
  const hasValidSlug = sanitizeMenuSlug(config.slug).length > 0;
  const canPublish = hasLicense && hasValidSlug && snapshotPreview.ok && !publishing;
  const sizeKb = Math.max(1, Math.ceil(snapshotPreview.bytes / 1024));
  const maxKb = Math.floor(MAX_ONLINE_MENU_BYTES / 1000);

  const openDataModal = () => {
    setSlugInput(config.slug);
    setWhatsappInput(config.whatsappPhone);
    setBusinessHoursInput(config.businessHours);
    setGoogleReviewsInput(config.googleReviewsUrl);
    setEnableWhatsappCart(config.enableWhatsappCart);
    setAllowDeliveryOrders(config.allowDeliveryOrders);
    setAllowTableWhatsappOrders(Boolean(config.allowTableWhatsappOrders));
    setActiveModal('DATA');
  };

  const openQrModal = () => {
    setQrStyleDraft(savedQrStyle);
    setShowStyleControls(false);
    setActiveModal('QR');
  };

  const openConnectionModal = () => {
    setLicenseKeyInput(config.licenseKey);
    setPublicBaseUrlInput(config.publicBaseUrl);
    setPublishEndpointInput(config.publishEndpointUrl);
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

  const handleSaveConnectionModal = () => {
    onSaveConfig({
      licenseKey: licenseKeyInput.trim(),
      publicBaseUrl: publicBaseUrlInput.trim() || DEFAULT_ONLINE_MENU_BASE_URL,
      publishEndpointUrl:
        publishEndpointInput.trim() || DEFAULT_ONLINE_MENU_API_URL,
    });
    setActiveModal('NONE');
    onToast('Licencia y servidor guardados');
  };

  const handlePublish = async () => {
    if (!hasLicense) {
      openConnectionModal();
      onToast('Ingresa tu código de licencia para publicar el menú.');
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
        // Fall through
      }
    }

    if (Platform.OS !== 'web') {
      try {
        await Share.share({ message: targetQrUrl, url: targetQrUrl });
        return;
      } catch {
        // Fall through
      }
    }
    onToast('Mantén presionada la URL debajo del QR para copiarla en NFC');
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

  const isLocalServerConfigured = /^http:\/\/(localhost|127\.|192\.168\.|10\.|172\.)/i.test(
    config.publishEndpointUrl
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
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          <View style={styles.urlHeaderRow}>
            <Text style={[styles.urlCaption, { color: colors.inkMuted }]}>
              Enlace público
            </Text>
            <Text style={[styles.statMini, { color: colors.inkSecondary }]}>
              {snapshotPreview.productsCount}/{MAX_ONLINE_MENU_PRODUCTS} prod ·{' '}
              {sizeKb} KB / {maxKb} KB
            </Text>
          </View>
          <Text style={[styles.urlValue, { color: colors.primary }]} selectable>
            {config.lastPublishedUrl || liveMenuUrl}
          </Text>
          {config.lastPublishedAt ? (
            <Text style={[styles.metaSmall, { color: colors.inkSecondary }]}>
              Última publicación: {formatPublishedAt(config.lastPublishedAt)}
            </Text>
          ) : null}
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
              Se omitirán {snapshotPreview.skippedLocalImages} imagen(es) locales
              al publicar en la web.
            </Text>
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
                  ? 'Configurar licencia para publicar'
                  : 'Publicar cambios en línea'}
            </Text>
          </Pressable>

          {Platform.OS === 'web' ? (
            <Pressable
              onPress={() => {
                if (typeof window !== 'undefined') {
                  window.open(config.lastPublishedUrl || liveMenuUrl, '_blank');
                }
              }}
              style={[
                styles.iconActionBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}
              accessibilityLabel="Abrir menú web">
              <ExternalLink size={17} color={colors.ink} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Card 2: Clean Sub-Modal Navigation List */}
      <View
        style={[
          styles.menuCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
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
              Datos públicos y WhatsApp
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              /{config.slug || 'mi-negocio'} ·{' '}
              {config.whatsappPhone ? `WA ${config.whatsappPhone}` : 'Sin WhatsApp'} ·{' '}
              {config.allowTableWhatsappOrders
                ? 'Mesas con WhatsApp'
                : 'Mesas solo lectura'}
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
              Licencia y servidor
            </Text>
            <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]} numberOfLines={2}>
              {hasLicense ? 'Licencia configurada' : 'Pendiente de licencia'} ·{' '}
              {isLocalServerConfigured ? 'Servidor local' : 'Nube (Cloudflare)'}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>
      </View>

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
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              WhatsApp para pedidos
            </Text>
            <TextInput
              value={whatsappInput}
              onChangeText={(txt) => setWhatsappInput(sanitizeWhatsappPhone(txt))}
              placeholder="Ej. 526421362078 (código de país + 10 dígitos)"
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
                selectable>
                {targetQrUrl}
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
              <Printer size={15} color="#FFFFFF" />
              <Text style={styles.actionBtnTextLight}>
                {selectedTable ? `Imprimir ${selectedTable.name}` : 'Imprimir QR'}
              </Text>
            </Pressable>

            {Platform.OS === 'web' && sortedTables.length > 0 ? (
              <Pressable
                onPress={() => {
                  const cards = sortedTables.map((tbl) => ({
                    label: tbl.name,
                    url: buildPublicMenuUrl(
                      config.publicBaseUrl,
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
                  SVG
                </Text>
              </Pressable>
            ) : null}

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

            <Pressable
              onPress={() => void handleCopyForNfc()}
              style={[
                styles.actionBtn,
                styles.actionBtnOutline,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Copy size={15} color={colors.ink} />
              <Text style={[styles.actionBtnTextDark, { color: colors.ink }]}>
                URL NFC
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

      {/* SUB-MODAL 3: License & Server Connection */}
      {renderModalShell(
        activeModal === 'CONNECTION',
        'Licencia y servidor',
        'La licencia protege tu almacenamiento gratuito en Cloudflare contra accesos no autorizados.',
        <View style={styles.modalStack}>
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Código de licencia
            </Text>
            <TextInput
              value={licenseKeyInput}
              onChangeText={setLicenseKeyInput}
              placeholder="Ej. COCINA-LOCAL-TEST-2026"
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
              Cada negocio recibe su propia clave ligada a su enlace (slug) con
              límites de 120 productos y 10 publicaciones por día.
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              URL pública del menú (Pages / dominio)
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
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              URL del servidor Worker (API)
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
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
          </View>

          <View style={styles.optionRow}>
            <Pressable
              onPress={() => {
                setPublicBaseUrlInput(`http://${detectedLocalHost}:4173`);
                setPublishEndpointInput(`http://${detectedLocalHost}:8788`);
                onToast(`Servidor local detectado (${detectedLocalHost}) aplicado`);
              }}
              style={[
                styles.outlineBtn,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
                Usar servidor local ({detectedLocalHost})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setPublicBaseUrlInput(DEFAULT_ONLINE_MENU_BASE_URL);
                setPublishEndpointInput(DEFAULT_ONLINE_MENU_API_URL);
                onToast('URLs de nube restauradas');
              }}
              style={[
                styles.outlineBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Text style={[styles.outlineBtnText, { color: colors.inkSecondary }]}>
                Restaurar nube
              </Text>
            </Pressable>
          </View>
        </View>,
        <Pressable
          onPress={handleSaveConnectionModal}
          style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}>
          <Save size={16} color="#FFFFFF" />
          <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
            Guardar conexión
          </Text>
        </Pressable>
      )}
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
});
