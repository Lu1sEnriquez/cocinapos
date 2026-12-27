import { Image } from 'expo-image';
import {
  AlertTriangle,
  ImagePlus,
  Info,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import type { ReceiptQrMode } from '@/data/repository';
import {
  DEFAULT_RECEIPT_QR_LABEL,
  RECEIPT_QR_DEFAULT_LABELS,
  resolveReceiptQrPayload,
  sanitizeWhatsappPhone,
  type OnlineMenuConfig,
} from '@/domain/online-menu/onlineMenu';
import type { ThermalPaperWidth } from '@/domain/printing/escpos';
import { buildSamplePrinterPreviewOrder } from '@/domain/printing/printerProfiles';
import {
  clampThermalThreshold,
  DEFAULT_THERMAL_LOGO_OPTIONS,
  type ThermalLogoMode,
  type ThermalLogoRaster,
  type ThermalLogoSize,
  type ThermalLogoWarning,
} from '@/domain/printing/thermalLogo';
import { ReceiptPaperPreview } from '@/features/printing/ReceiptPaperPreview';
import type { StoreProfile } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { pickImageAsDataUri } from '@/utils/imagePicker';
import { processThermalLogoImage } from '@/utils/thermalLogoProcessor';

export interface ReceiptDraft {
  receiptHeader: string;
  receiptFooter: string;
  receiptShowLogo: boolean;
  receiptShowStoreName: boolean;
  receiptShowAddress: boolean;
  receiptShowPhone: boolean;
  receiptShowOrderNotes: boolean;
  receiptShowOnlineMenuQr: boolean;
  receiptQrMode: ReceiptQrMode;
  receiptOnlineMenuQrLabel: string;
  receiptBillingWhatsappPhone: string;
  thermalLogoSourceUrl: string | null;
  thermalLogoMode: ThermalLogoMode;
  thermalLogoThreshold: number;
  thermalLogoInvert: boolean;
  thermalLogoSize: ThermalLogoSize;
  thermalLogoPreviewUri: string | null;
  thermalLogoRaster: ThermalLogoRaster | null;
}

export function buildReceiptDraftFromProfile(profile: StoreProfile): ReceiptDraft {
  return {
    receiptHeader: profile.receiptHeader ?? '',
    receiptFooter: profile.receiptFooter ?? '¡Gracias por su preferencia!',
    receiptShowLogo: profile.receiptShowLogo ?? true,
    receiptShowStoreName: profile.receiptShowStoreName ?? true,
    receiptShowAddress: profile.receiptShowAddress ?? true,
    receiptShowPhone: profile.receiptShowPhone ?? true,
    receiptShowOrderNotes: profile.receiptShowOrderNotes ?? false,
    receiptShowOnlineMenuQr: profile.receiptShowOnlineMenuQr ?? false,
    receiptQrMode: profile.receiptQrMode ?? 'ONLINE_MENU',
    receiptOnlineMenuQrLabel:
      profile.receiptOnlineMenuQrLabel ?? DEFAULT_RECEIPT_QR_LABEL,
    receiptBillingWhatsappPhone: profile.receiptBillingWhatsappPhone ?? '',
    thermalLogoSourceUrl: profile.thermalLogoSourceUrl ?? null,
    thermalLogoMode: profile.thermalLogoMode ?? DEFAULT_THERMAL_LOGO_OPTIONS.mode,
    thermalLogoThreshold: clampThermalThreshold(
      profile.thermalLogoThreshold ?? DEFAULT_THERMAL_LOGO_OPTIONS.threshold
    ),
    thermalLogoInvert:
      profile.thermalLogoInvert ?? DEFAULT_THERMAL_LOGO_OPTIONS.invert,
    thermalLogoSize: profile.thermalLogoSize ?? DEFAULT_THERMAL_LOGO_OPTIONS.size,
    thermalLogoPreviewUri: profile.thermalLogoPreviewUri ?? null,
    thermalLogoRaster: profile.thermalLogoRaster ?? null,
  };
}

interface ReceiptConfigPanelProps {
  storeProfile: StoreProfile;
  onlineMenuConfig: OnlineMenuConfig;
  storeId: string;
  defaultPaperWidthMm: ThermalPaperWidth;
  draft: ReceiptDraft;
  onChangeDraft: (patch: Partial<ReceiptDraft>) => void;
  onResetDefault: () => void;
  onToast: (msg: string) => void;
}

const THRESHOLD_PRESETS: { value: number; label: string }[] = [
  { value: 100, label: 'Suave' },
  { value: 145, label: 'Normal' },
  { value: 175, label: 'Fuerte' },
  { value: 205, label: 'Oscuro' },
];

export function ReceiptConfigPanel({
  storeProfile,
  onlineMenuConfig,
  storeId,
  defaultPaperWidthMm,
  draft,
  onChangeDraft,
  onResetDefault,
  onToast,
}: ReceiptConfigPanelProps) {
  const { colors } = useAppTheme();
  const { width: viewportWidth } = useWindowDimensions();
  const [panelWidth, setPanelWidth] = useState(0);
  const isCompact = (panelWidth > 0 ? panelWidth : viewportWidth) < 520;

  const [previewWidthMm, setPreviewWidthMm] =
    useState<ThermalPaperWidth>(defaultPaperWidthMm);
  const [pickingImage, setPickingImage] = useState(false);
  const [meta, setMeta] = useState<{
    key: string;
    inkCoverage: number;
    width: number;
    height: number;
    sourceWidth: number;
    sourceHeight: number;
    warnings: ThermalLogoWarning[];
  } | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(
    null
  );

  const effectiveSourceUri = draft.thermalLogoSourceUrl ?? storeProfile.logoUrl;
  const usingCustomThermalLogo = Boolean(draft.thermalLogoSourceUrl);

  const conversionKey = effectiveSourceUri
    ? `${effectiveSourceUri.length}:${effectiveSourceUri.slice(0, 48)}:${effectiveSourceUri.slice(-24)}|${draft.thermalLogoMode}|${draft.thermalLogoThreshold}|${draft.thermalLogoInvert ? '1' : '0'}|${draft.thermalLogoSize}`
    : '';

  useEffect(() => {
    if (!effectiveSourceUri || !conversionKey) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void processThermalLogoImage(effectiveSourceUri, {
        mode: draft.thermalLogoMode,
        threshold: draft.thermalLogoThreshold,
        invert: draft.thermalLogoInvert,
        size: draft.thermalLogoSize,
      })
        .then((res) => {
          if (cancelled) return;
          setErrorState(null);
          setMeta({
            key: conversionKey,
            inkCoverage: res.inkCoverage,
            width: res.width,
            height: res.height,
            sourceWidth: res.sourceWidth,
            sourceHeight: res.sourceHeight,
            warnings: res.warnings,
          });
          // Only patch draft when the raster output actually differs from what is already stored
          const prevRaster = draft.thermalLogoRaster;
          const rasterChanged =
            !prevRaster ||
            prevRaster.width !== res.raster.width ||
            prevRaster.height !== res.raster.height ||
            prevRaster.dataBase64 !== res.raster.dataBase64 ||
            draft.thermalLogoPreviewUri !== res.previewDataUri;
          if (rasterChanged) {
            onChangeDraft({
              thermalLogoPreviewUri: res.previewDataUri,
              thermalLogoRaster: res.raster,
            });
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const message =
            err instanceof Error
              ? err.message
              : 'No se pudo generar la vista previa térmica.';
          setErrorState({ key: conversionKey, message });
        });
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Intentionally keyed on conversionKey so updating previewUri/raster does not re-trigger conversion
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversionKey]);

  const activeError =
    errorState && errorState.key === conversionKey ? errorState.message : null;
  const activeMeta = meta && meta.key === conversionKey ? meta : null;
  const isProcessing = Boolean(
    effectiveSourceUri && conversionKey && !activeMeta && !activeError
  );

  const handlePickThermalLogo = async () => {
    if (pickingImage) return;
    setPickingImage(true);
    try {
      const uri = await pickImageAsDataUri(null, {
        allowsEditing: true,
        quality: 0.9,
      });
      if (!uri) return;
      onChangeDraft({
        thermalLogoSourceUrl: uri,
        receiptShowLogo: true,
      });
      onToast('Logo térmico cargado — revisa la vista previa y guarda cambios');
    } catch (err: unknown) {
      onToast(
        err instanceof Error ? err.message : 'No se pudo seleccionar la imagen.'
      );
    } finally {
      setPickingImage(false);
    }
  };

  const handleUseStoreLogo = () => {
    onChangeDraft({
      thermalLogoSourceUrl: null,
      ...(storeProfile.logoUrl
        ? {}
        : { thermalLogoPreviewUri: null, thermalLogoRaster: null }),
    });
    onToast(
      storeProfile.logoUrl
        ? 'Usando el logotipo principal de la tienda'
        : 'Logotipo térmico quitado'
    );
  };

  const mergedPreviewProfile = useMemo<StoreProfile>(
    () => ({
      ...storeProfile,
      receiptHeader: draft.receiptHeader,
      receiptFooter: draft.receiptFooter,
      receiptShowLogo: draft.receiptShowLogo,
      receiptShowStoreName: draft.receiptShowStoreName,
      receiptShowAddress: draft.receiptShowAddress,
      receiptShowPhone: draft.receiptShowPhone,
      receiptShowOrderNotes: draft.receiptShowOrderNotes,
      receiptShowOnlineMenuQr: draft.receiptShowOnlineMenuQr,
      receiptQrMode: draft.receiptQrMode,
      receiptOnlineMenuQrLabel: draft.receiptOnlineMenuQrLabel,
      receiptBillingWhatsappPhone: draft.receiptBillingWhatsappPhone,
      thermalLogoSourceUrl: draft.thermalLogoSourceUrl,
      thermalLogoMode: draft.thermalLogoMode,
      thermalLogoThreshold: draft.thermalLogoThreshold,
      thermalLogoInvert: draft.thermalLogoInvert,
      thermalLogoSize: draft.thermalLogoSize,
      thermalLogoPreviewUri: draft.thermalLogoPreviewUri,
      thermalLogoRaster: draft.thermalLogoRaster,
    }),
    [storeProfile, draft]
  );

  const sampleOrder = useMemo(
    () => ({
      ...buildSamplePrinterPreviewOrder(storeId),
      notes: 'Salsa aparte',
    }),
    [storeId]
  );

  return (
    <View
      style={styles.stack}
      onLayout={(e) => setPanelWidth(e.nativeEvent.layout.width)}>
      {/* 1. Thermal Logo Conversion & 1-bit Preview */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Logo para tiquetera térmica (blanco y negro)
        </Text>
        <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
          Las tiqueteras imprimen solo puntos negros o blancos. Aquí puedes subir un
          logo específico para papel y ajustar el contraste para evitar manchas o
          bordes negros.
        </Text>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void handlePickThermalLogo()}
            disabled={pickingImage}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
                opacity: pickingImage ? 0.6 : 1,
              },
            ]}>
            <ImagePlus size={15} color={colors.primary} />
            <Text style={[styles.primaryBtnText, { color: colors.primary }]}>
              {usingCustomThermalLogo ? 'Cambiar y recortar' : 'Subir y recortar logo'}
            </Text>
          </Pressable>

          {usingCustomThermalLogo ? (
            <Pressable
              onPress={handleUseStoreLogo}
              style={[styles.outlineBtn, { borderColor: colors.borderStrong }]}>
              {storeProfile.logoUrl ? (
                <Text style={[styles.outlineBtnText, { color: colors.inkSecondary }]}>
                  Usar logo de tienda
                </Text>
              ) : (
                <>
                  <Trash2 size={14} color={colors.danger} />
                  <Text style={[styles.outlineBtnText, { color: colors.danger }]}>
                    Quitar
                  </Text>
                </>
              )}
            </Pressable>
          ) : null}
        </View>

        {!usingCustomThermalLogo && storeProfile.logoUrl ? (
          <Text style={[styles.sourceHint, { color: colors.inkMuted }]}>
            Tomando como base el logotipo guardado en Tienda y logotipo.
          </Text>
        ) : null}

        {effectiveSourceUri ? (
          <View style={styles.logoEditor}>
            {/* Original vs 1-bit comparison */}
            <View style={[styles.compareRow, isCompact && styles.compareRowStack]}>
              <View style={styles.compareCol}>
                <Text style={[styles.compareLabel, { color: colors.inkSecondary }]}>
                  Original
                </Text>
                <View
                  style={[
                    styles.compareBox,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Image
                    source={{ uri: effectiveSourceUri }}
                    style={styles.compareImg}
                    contentFit="contain"
                  />
                </View>
              </View>

              <View style={styles.compareCol}>
                <View style={styles.compareLabelRow}>
                  <Text style={[styles.compareLabel, { color: colors.ink }]}>
                    Cómo saldrá en papel
                  </Text>
                  {activeMeta ? (
                    <Text style={[styles.compareMeta, { color: colors.inkMuted }]}>
                      {activeMeta.width}×{activeMeta.height} ·{' '}
                      {Math.round(activeMeta.inkCoverage * 100)}% negro
                    </Text>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.compareBox,
                    styles.thermalPaperBox,
                    { borderColor: colors.borderStrong },
                  ]}>
                  {isProcessing ? (
                    <View style={styles.loadingWrap}>
                      <ActivityIndicator size="small" color={colors.primary} />
                      <Text style={[styles.loadingText, { color: colors.inkMuted }]}>
                        Convirtiendo...
                      </Text>
                    </View>
                  ) : draft.thermalLogoPreviewUri ? (
                    <Image
                      key={`preview-${conversionKey}-${draft.thermalLogoPreviewUri.length}`}
                      source={{ uri: draft.thermalLogoPreviewUri }}
                      style={styles.compareImg}
                      contentFit="contain"
                      cachePolicy="none"
                    />
                  ) : (
                    <Text style={[styles.loadingText, { color: colors.inkMuted }]}>
                      Sin vista previa
                    </Text>
                  )}
                </View>
              </View>
            </View>

            {activeError ? (
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}>
                <AlertTriangle size={15} color={colors.danger} />
                <Text style={[styles.noticeText, { color: colors.danger }]}>
                  {activeError}
                </Text>
              </View>
            ) : null}

            {activeMeta && activeMeta.warnings.length > 0 ? (
              <View style={styles.warningsList}>
                {activeMeta.warnings.map((w) => {
                  const isWarn = w.level === 'warning';
                  return (
                    <View
                      key={w.code}
                      style={[
                        styles.noticeBox,
                        {
                          backgroundColor: isWarn
                            ? colors.warningSoft
                            : colors.surfaceSubtle,
                          borderColor: isWarn
                            ? colors.warningBorder
                            : colors.border,
                        },
                      ]}>
                      {isWarn ? (
                        <AlertTriangle size={15} color={colors.warning} />
                      ) : (
                        <Info size={15} color={colors.inkSecondary} />
                      )}
                      <Text
                        style={[
                          styles.noticeText,
                          { color: isWarn ? colors.warning : colors.inkSecondary },
                        ]}>
                        {w.message}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Conversion mode */}
            <View style={styles.controlGroup}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Estilo de conversión
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    {
                      id: 'THRESHOLD',
                      label: 'Logo / Texto',
                      hint: 'Líneas limpias',
                    },
                    {
                      id: 'DITHER',
                      label: 'Foto / Degradado',
                      hint: 'Trama de puntos',
                    },
                  ] as const
                ).map((opt) => {
                  const active = draft.thermalLogoMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => onChangeDraft({ thermalLogoMode: opt.id })}
                      style={[
                        styles.segPill,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceSubtle,
                          borderColor: active
                            ? colors.primary
                            : colors.borderStrong,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text
                        style={[
                          styles.segPillHint,
                          {
                            color: active
                              ? 'rgba(255,255,255,0.85)'
                              : colors.inkMuted,
                          },
                        ]}>
                        {opt.hint}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Darkness / threshold stepper + presets */}
            <View style={styles.controlGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Oscuridad / contraste
                </Text>
                <Text style={[styles.thresholdValue, { color: colors.primary }]}>
                  {draft.thermalLogoThreshold}
                </Text>
              </View>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() =>
                    onChangeDraft({
                      thermalLogoThreshold: clampThermalThreshold(
                        draft.thermalLogoThreshold - 10
                      ),
                    })
                  }
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Minus size={16} color={colors.ink} />
                </Pressable>

                <View style={styles.presetRow}>
                  {THRESHOLD_PRESETS.map((preset) => {
                    const active =
                      Math.abs(draft.thermalLogoThreshold - preset.value) <= 15;
                    return (
                      <Pressable
                        key={preset.value}
                        onPress={() =>
                          onChangeDraft({ thermalLogoThreshold: preset.value })
                        }
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                            borderColor: active
                              ? colors.primary
                              : colors.borderStrong,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.presetChipText,
                            { color: active ? colors.primary : colors.inkSecondary },
                          ]}
                          numberOfLines={1}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() =>
                    onChangeDraft({
                      thermalLogoThreshold: clampThermalThreshold(
                        draft.thermalLogoThreshold + 10
                      ),
                    })
                  }
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Plus size={16} color={colors.ink} />
                </Pressable>
              </View>
            </View>

            {/* Size on paper */}
            <View style={styles.controlGroup}>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Tamaño en el ticket
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'SM', label: 'Chico' },
                    { id: 'MD', label: 'Mediano' },
                    { id: 'LG', label: 'Grande' },
                  ] as const
                ).map((opt) => {
                  const active = draft.thermalLogoSize === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => onChangeDraft({ thermalLogoSize: opt.id })}
                      style={[
                        styles.sizePill,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceSubtle,
                          borderColor: active
                            ? colors.primary
                            : colors.borderStrong,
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
            </View>

            {/* Invert toggle */}
            <View style={[styles.hairline, { backgroundColor: colors.border }]} />
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={[styles.switchTitle, { color: colors.ink }]}>
                  Invertir blanco y negro
                </Text>
                <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                  Útil si tu logotipo tiene letras blancas sobre fondo oscuro.
                </Text>
              </View>
              <Switch
                value={draft.thermalLogoInvert}
                onValueChange={(v) => onChangeDraft({ thermalLogoInvert: v })}
                color={colors.primary}
              />
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.emptyLogoBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Text style={[styles.emptyLogoTitle, { color: colors.ink }]}>
              Aún no hay logotipo cargado
            </Text>
            <Text style={[styles.emptyLogoSub, { color: colors.inkSecondary }]}>
              Sube un archivo PNG o JPG aquí, o agrega el logo principal en Tienda y
              logotipo. Los fondos transparentes se rellenan en blanco
              automáticamente.
            </Text>
          </View>
        )}
      </View>

      {/* 2. Header & Footer Texts */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Encabezado y pie del ticket
        </Text>

        <View style={styles.controlGroup}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Encabezado (opcional)
          </Text>
          <TextInput
            value={draft.receiptHeader}
            onChangeText={(v) => onChangeDraft({ receiptHeader: v })}
            placeholder={'Ej. RFC: ABC010203XYZ\nLun-Dom 8:00 a.m. - 11:00 p.m.'}
            placeholderTextColor={colors.inkMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={[
              styles.textarea,
              {
                borderColor: colors.borderStrong,
                color: colors.ink,
                backgroundColor: colors.surface,
              },
            ]}
          />
          <Text style={[styles.fieldHint, { color: colors.inkMuted }]}>
            Se imprime centrado debajo de los datos del negocio. Puedes usar varias
            líneas.
          </Text>
        </View>

        <View style={styles.controlGroup}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Mensaje al pie
          </Text>
          <TextInput
            value={draft.receiptFooter}
            onChangeText={(v) => onChangeDraft({ receiptFooter: v })}
            placeholder={'Ej. ¡Gracias por su preferencia!\nVuelva pronto'}
            placeholderTextColor={colors.inkMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={[
              styles.textarea,
              {
                borderColor: colors.borderStrong,
                color: colors.ink,
                backgroundColor: colors.surface,
              },
            ]}
          />
        </View>
      </View>

      {/* 3. Visibility Toggles */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Datos visibles en el recibo
        </Text>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Mostrar logotipo en el ticket
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Imprime el logo arriba del nombre en recibos y pre-cuentas.
            </Text>
          </View>
          <Switch
            value={draft.receiptShowLogo}
            onValueChange={(v) => onChangeDraft({ receiptShowLogo: v })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Mostrar nombre de sucursal
            </Text>
          </View>
          <Switch
            value={draft.receiptShowStoreName}
            onValueChange={(v) => onChangeDraft({ receiptShowStoreName: v })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Mostrar dirección
            </Text>
          </View>
          <Switch
            value={draft.receiptShowAddress}
            onValueChange={(v) => onChangeDraft({ receiptShowAddress: v })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Mostrar teléfono
            </Text>
          </View>
          <Switch
            value={draft.receiptShowPhone}
            onValueChange={(v) => onChangeDraft({ receiptShowPhone: v })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Mostrar notas generales del pedido
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Imprime la nota de la cuenta antes del pie del ticket.
            </Text>
          </View>
          <Switch
            value={draft.receiptShowOrderNotes}
            onValueChange={(v) => onChangeDraft({ receiptShowOrderNotes: v })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Imprimir código QR al pie del ticket
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Elige 1 QR principal: menú web, WhatsApp, facturación rápida o
              reseñas de Google.
            </Text>
          </View>
          <Switch
            value={draft.receiptShowOnlineMenuQr}
            onValueChange={(v) => onChangeDraft({ receiptShowOnlineMenuQr: v })}
            color={colors.primary}
          />
        </View>

        {draft.receiptShowOnlineMenuQr ? (
          <View style={{ gap: 10, marginTop: 10 }}>
            <Text style={[styles.switchTitle, { color: colors.ink, fontSize: 13 }]}>
              Destino del QR
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  { id: 'ONLINE_MENU', label: 'Menú Web' },
                  { id: 'WHATSAPP', label: 'WhatsApp negocio' },
                  { id: 'BILLING_WHATSAPP', label: 'Facturación WhatsApp' },
                  { id: 'GOOGLE_REVIEWS', label: 'Reseñas Google' },
                ] as { id: ReceiptQrMode; label: string }[]
              ).map((opt) => {
                const active = draft.receiptQrMode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      const prevDefault =
                        RECEIPT_QR_DEFAULT_LABELS[draft.receiptQrMode];
                      const shouldSwapLabel =
                        !draft.receiptOnlineMenuQrLabel.trim() ||
                        draft.receiptOnlineMenuQrLabel.trim() === prevDefault;
                      onChangeDraft({
                        receiptQrMode: opt.id,
                        ...(shouldSwapLabel
                          ? {
                              receiptOnlineMenuQrLabel:
                                RECEIPT_QR_DEFAULT_LABELS[opt.id],
                            }
                          : {}),
                      });
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primary
                        : colors.surfaceSubtle,
                    }}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: active ? '#FFFFFF' : colors.ink,
                      }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {draft.receiptQrMode === 'BILLING_WHATSAPP' ? (
              <View style={{ gap: 5 }}>
                <Text
                  style={[styles.switchTitle, { color: colors.ink, fontSize: 13 }]}>
                  WhatsApp de facturación (opcional — si difiere del negocio)
                </Text>
                <TextInput
                  value={draft.receiptBillingWhatsappPhone}
                  onChangeText={(text) =>
                    onChangeDraft({
                      receiptBillingWhatsappPhone: sanitizeWhatsappPhone(text),
                    })
                  }
                  placeholder={
                    onlineMenuConfig.whatsappPhone || storeProfile.phone
                      ? `Heredado: ${onlineMenuConfig.whatsappPhone || storeProfile.phone}`
                      : 'Ej. 526421362078 (código de país + 10 dígitos)'
                  }
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="phone-pad"
                  style={{
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    fontSize: 13,
                  }}
                />
                <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                  Déjalo vacío para usar el WhatsApp principal del negocio. Al
                  escanear abre WhatsApp con el folio y total del ticket ya escritos.
                </Text>
              </View>
            ) : null}

            {draft.receiptQrMode === 'WHATSAPP' ? (
              <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                {onlineMenuConfig.whatsappPhone || storeProfile.phone
                  ? `Usa el WhatsApp configurado en Negocio y contacto (${onlineMenuConfig.whatsappPhone || storeProfile.phone}).`
                  : 'Agrega un teléfono/WhatsApp en «Negocio y contacto» para activar este QR.'}
              </Text>
            ) : null}

            {draft.receiptQrMode === 'GOOGLE_REVIEWS' ? (
              <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                {onlineMenuConfig.googleReviewsUrl.trim()
                  ? 'Usa el enlace de reseñas guardado en «Negocio y contacto».'
                  : 'Agrega tu enlace de Google Maps en «Negocio y contacto» para activar este QR.'}
              </Text>
            ) : null}

            <View style={{ gap: 5 }}>
              <Text
                style={[styles.switchTitle, { color: colors.ink, fontSize: 13 }]}>
                Texto arriba del QR
              </Text>
              <TextInput
                value={draft.receiptOnlineMenuQrLabel}
                onChangeText={(text) =>
                  onChangeDraft({ receiptOnlineMenuQrLabel: text })
                }
                placeholder={RECEIPT_QR_DEFAULT_LABELS[draft.receiptQrMode]}
                placeholderTextColor={colors.inkMuted}
                style={{
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  fontSize: 13,
                }}
              />
            </View>
          </View>
        ) : null}
      </View>

      {/* 4. Live Receipt Preview */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.previewHeader}>
          <View style={styles.switchInfo}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              Vista previa del ticket
            </Text>
            <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
              Ejemplo con tus cambios actuales.
            </Text>
          </View>
          <View style={styles.widthToggle}>
            {([58, 80] as const).map((w) => {
              const active = previewWidthMm === w;
              return (
                <Pressable
                  key={w}
                  onPress={() => setPreviewWidthMm(w)}
                  style={[
                    styles.widthPill,
                    {
                      backgroundColor: active
                        ? colors.primary
                        : colors.surfaceSubtle,
                      borderColor: active ? colors.primary : colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.widthPillText,
                      { color: active ? '#FFFFFF' : colors.inkSecondary },
                    ]}>
                    {w}mm
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.paperStage,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          <ReceiptPaperPreview
            kind="RECEIPT"
            paperWidth={previewWidthMm}
            order={sampleOrder}
            store={mergedPreviewProfile}
            diningOptionName="Comer dentro"
            employeeName="Propietario"
            deviceName="Caja principal"
            payment={{
              methodName: 'Efectivo',
              tenderedCents: 20000,
              changeCents: Math.max(0, 20000 - sampleOrder.totalCents),
            }}
            logoCacheKey={`paper-${conversionKey}-${draft.thermalLogoPreviewUri?.length ?? 0}`}
            {...(() => {
              const resolved = resolveReceiptQrPayload({
                store: mergedPreviewProfile,
                onlineMenuConfig,
                tableName: 'Mesa 1',
                orderDisplayNumber: sampleOrder.displayNumber,
                orderTotalCents: sampleOrder.totalCents,
              });
              return {
                qrUrl: resolved?.url ?? null,
                qrLabel: resolved?.label ?? null,
              };
            })()}
          />
        </View>
      </View>

      {/* 5. Reset button */}
      <Pressable
        onPress={onResetDefault}
        style={[
          styles.resetBtn,
          { borderColor: colors.borderStrong, backgroundColor: colors.surface },
        ]}>
        <RotateCcw size={15} color={colors.inkSecondary} />
        <Text style={[styles.resetBtnText, { color: colors.inkSecondary }]}>
          Restablecer recibo por defecto
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  panel: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  sourceHint: {
    fontSize: 12,
  },
  logoEditor: {
    gap: 12,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 10,
  },
  compareRowStack: {
    flexDirection: 'column',
  },
  compareCol: {
    flex: 1,
    gap: 6,
  },
  compareLabelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    rowGap: 2,
  },
  compareLabel: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  compareMeta: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  compareBox: {
    height: 126,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thermalPaperBox: {
    backgroundColor: '#FFFFFF',
  },
  compareImg: {
    width: '100%',
    height: '100%',
  },
  loadingWrap: {
    alignItems: 'center',
    gap: 6,
  },
  loadingText: {
    fontSize: 12,
  },
  warningsList: {
    gap: 6,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  controlGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  fieldHint: {
    fontSize: 11.5,
  },
  thresholdValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segPill: {
    flex: 1,
    minWidth: 140,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 2,
  },
  sizePill: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
  },
  segPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  segPillHint: {
    fontSize: 11,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  presetChip: {
    flex: 1,
    minWidth: 64,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  hairline: {
    height: 1,
    width: '100%',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  emptyLogoBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 16,
    gap: 4,
    alignItems: 'center',
  },
  emptyLogoTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  emptyLogoSub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    minHeight: 74,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  widthToggle: {
    flexDirection: 'row',
    gap: 6,
  },
  widthPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  widthPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  paperStage: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
