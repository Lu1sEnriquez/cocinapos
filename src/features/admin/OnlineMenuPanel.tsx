import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Globe,
  KeyRound,
  QrCode,
  Save,
  Share2,
} from 'lucide-react-native';
import QRCode from 'qrcode';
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
import Svg, { Rect } from 'react-native-svg';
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
  sanitizeMenuSlug,
  sanitizeWhatsappPhone,
  type OnlineMenuConfig,
} from '@/domain/online-menu/onlineMenu';
import { useAppTheme } from '@/ui/useAppTheme';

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
    syncedConfig.publishEndpointUrl !== config.publishEndpointUrl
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
      effectiveDraftConfig.publishEndpointUrl !== config.publishEndpointUrl
    );
  }, [effectiveDraftConfig, config]);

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

  const qrMatrix = useMemo(() => {
    try {
      const created = QRCode.create(targetQrUrl, { errorCorrectionLevel: 'M' });
      const count = created.modules.size;
      const cells: { x: number; y: number }[] = [];
      for (let y = 0; y < count; y += 1) {
        for (let x = 0; x < count; x += 1) {
          if (created.modules.get(x, y)) {
            cells.push({ x, y });
          }
        }
      }
      return { count, cells };
    } catch {
      return null;
    }
  }, [targetQrUrl]);

  const quietZone = 2;
  const totalModules = (qrMatrix?.count ?? 21) + quietZone * 2;
  const hasLicense = licenseKeyInput.trim().length > 0;
  const canPublish =
    hasLicense && sanitizedSlug.length > 0 && snapshotPreview.ok && !publishing;

  const sizeKb = Math.max(1, Math.ceil(snapshotPreview.bytes / 1024));
  const maxKb = Math.floor(MAX_ONLINE_MENU_BYTES / 1000);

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

      {/* Card 3: QR Codes for Tables & Storefront */}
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
            <QrCode size={18} color={colors.primary} />
          </View>
          <View style={styles.cardTitleText}>
            <Text style={[styles.cardTitle, { color: colors.ink }]}>
              Códigos QR para mesas y local
            </Text>
            <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
              Elige el menú general o una mesa para generar su QR o programar
              una etiqueta NFC.
            </Text>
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

        <View
          style={[
            styles.qrPreviewBox,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
            },
          ]}>
          <Text style={[styles.qrTargetLabel, { color: colors.ink }]}>
            {selectedTable ? selectedTable.name : 'Menú general del local'}
          </Text>

          <View style={styles.qrFrame}>
            {qrMatrix ? (
              <Svg
                width={210}
                height={210}
                viewBox={`0 0 ${totalModules} ${totalModules}`}>
                <Rect
                  x={0}
                  y={0}
                  width={totalModules}
                  height={totalModules}
                  fill="#FFFFFF"
                />
                {qrMatrix.cells.map((cell) => (
                  <Rect
                    key={`${cell.x}-${cell.y}`}
                    x={cell.x + quietZone}
                    y={cell.y + quietZone}
                    width={1}
                    height={1}
                    fill="#0F172A"
                  />
                ))}
              </Svg>
            ) : (
              <Text style={[styles.qrFallback, { color: colors.inkMuted }]}>
                No se pudo generar el QR
              </Text>
            )}
          </View>

          <Text
            style={[styles.qrUrlText, { color: colors.primary }]}
            selectable>
            {targetQrUrl}
          </Text>
          <Text style={[styles.qrHint, { color: colors.inkSecondary }]}>
            Listo para capturar pantalla, imprimir en acrílico o grabar en
            etiqueta NFC.
          </Text>
        </View>

        <View style={styles.qrActionsRow}>
          <Pressable
            onPress={() => void handleShareUrl()}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: pressed
                  ? colors.primaryPressed
                  : colors.primary,
              },
            ]}>
            <Share2 size={16} color="#FFFFFF" />
            <Text style={styles.actionBtnTextLight}>Compartir enlace</Text>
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
              Copiar URL para etiqueta NFC
            </Text>
          </Pressable>
        </View>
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
});
