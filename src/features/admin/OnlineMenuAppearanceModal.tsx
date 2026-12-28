import { Image } from 'expo-image';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  LayoutGrid,
  List,
  Megaphone,
  Palette,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import { uploadOnlineMenuMedia } from '@/data/online-menu/onlineMenuClient';
import type { StoreProfile } from '@/data/repository';
import {
  isHexColorDark,
  MAX_CART_UPSELL_PRODUCTS,
  mergeOnlineMenuCartUpsellIds,
  mergeOnlineMenuFeaturedPromo,
  mergeOnlineMenuThemeCustom,
  normalizeOnlineMenuBorderRadiusPreset,
  normalizeOnlineMenuCardStyle,
  normalizeOnlineMenuLayoutMode,
  normalizeOnlineMenuThemePreset,
  ONLINE_MENU_THEME_PRESETS,
  sanitizeMenuSlug,
  sanitizeOptionalHexColor,
  type OnlineMenuBorderRadiusPreset,
  type OnlineMenuCardStyle,
  type OnlineMenuCategory,
  type OnlineMenuConfig,
  type OnlineMenuFeaturedPromo,
  type OnlineMenuLayoutMode,
  type OnlineMenuProduct,
  type OnlineMenuThemeCustom,
  type OnlineMenuThemePreset,
} from '@/domain/online-menu/onlineMenu';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { pickImageWithDimensionsAsDataUri } from '@/utils/imagePicker';
import { resolveProductImageSource } from '@/utils/productImage';
import { CatalogProductPickerModal } from './CatalogProductPickerModal';

const PROMO_BADGE_PRESETS = ['-15%', '-20%', '2x1', 'Nuevo', 'Del día'] as const;
const TICKER_PRESETS = [
  'Pide directo por WhatsApp · Sin comisiones',
  'Jueves 2x1 en platillos seleccionados',
  'Recién hecho al momento · Entrega rápida',
] as const;

type ColorSlotKey = 'primaryColor' | 'accentColor' | 'bgColor' | 'surfaceColor';

const COLOR_SLOT_META: readonly {
  key: ColorSlotKey;
  label: string;
  hint: string;
  swatches: readonly string[];
}[] = [
  {
    key: 'primaryColor',
    label: 'Principal',
    hint: 'Botones, categorías activas y barra de pedido',
    swatches: [
      '#0F4C5C',
      '#C2410C',
      '#15803D',
      '#B91C1C',
      '#1D4ED8',
      '#7C3AED',
      '#BE185D',
      '#0F172A',
      '#D97706',
      '#0D9488',
    ],
  },
  {
    key: 'accentColor',
    label: 'Acento',
    hint: 'Etiquetas de promo (-20%), combos y detalles',
    swatches: [
      '#EA580C',
      '#D97706',
      '#E11D48',
      '#16A34A',
      '#0284C7',
      '#9333EA',
      '#CA8A04',
      '#0D9488',
      '#DC2626',
      '#F59E0B',
    ],
  },
  {
    key: 'bgColor',
    label: 'Fondo',
    hint: 'Fondo general de toda la carta web',
    swatches: [
      '#FAF9F6',
      '#FFFFFF',
      '#FFF8F1',
      '#F5FAF7',
      '#F8FAFC',
      '#FEFCE8',
      '#FDF2F8',
      '#111113',
      '#0F172A',
      '#1C1917',
    ],
  },
  {
    key: 'surfaceColor',
    label: 'Tarjetas',
    hint: 'Fondo de cada platillo, modal y cabecera',
    swatches: [
      '#FFFFFF',
      '#FFFDF9',
      '#F8FAFC',
      '#FEF9F3',
      '#F4FBF7',
      '#1B1B1F',
      '#1E293B',
      '#262320',
    ],
  },
] as const;

const RADIUS_OPTIONS: readonly {
  value: OnlineMenuBorderRadiusPreset;
  label: string;
  previewPx: number;
}[] = [
  { value: 'SHARP', label: 'Recto', previewPx: 5 },
  { value: 'ROUNDED', label: 'Suave', previewPx: 12 },
  { value: 'PILL', label: 'Burbuja', previewPx: 18 },
];

const CARD_STYLE_OPTIONS: readonly {
  value: OnlineMenuCardStyle;
  label: string;
}[] = [
  { value: 'ELEVATED', label: 'Elevado' },
  { value: 'OUTLINED', label: 'Con borde' },
  { value: 'SOFT', label: 'Suave' },
];

interface OnlineMenuAppearanceModalProps {
  visible: boolean;
  config: OnlineMenuConfig;
  storeProfile: StoreProfile;
  products: readonly OnlineMenuProduct[];
  categories: readonly OnlineMenuCategory[];
  onSave: (patch: Partial<OnlineMenuConfig>) => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

type EditorTab = 'DESIGN' | 'PROMOS';
type PickerModeState = 'NONE' | 'PROMO_PRODUCT' | 'CART_UPSELLS';

export function OnlineMenuAppearanceModal(
  props: OnlineMenuAppearanceModalProps
) {
  if (!props.visible) return null;
  return <OnlineMenuAppearanceModalInner {...props} />;
}

function OnlineMenuAppearanceModalInner({
  visible,
  config,
  storeProfile,
  products,
  categories,
  onSave,
  onClose,
  onToast,
}: OnlineMenuAppearanceModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 760;

  const initialCustom = mergeOnlineMenuThemeCustom(config.themeCustom);
  const initialPromo = mergeOnlineMenuFeaturedPromo(config.featuredPromo);
  const initialPrimary =
    initialCustom?.primaryColor ??
    sanitizeOptionalHexColor(config.customPrimaryColor) ??
    null;

  const [activeTab, setActiveTab] = useState<EditorTab>('DESIGN');
  const [pickerState, setPickerState] = useState<PickerModeState>('NONE');

  // Design state
  const [themePresetDraft, setThemePresetDraft] =
    useState<OnlineMenuThemePreset>(() =>
      normalizeOnlineMenuThemePreset(config.themePreset)
    );
  const [layoutModeDraft, setLayoutModeDraft] = useState<OnlineMenuLayoutMode>(
    () => normalizeOnlineMenuLayoutMode(config.layoutMode)
  );
  const [heroBannerDraft, setHeroBannerDraft] = useState<string | null>(
    () => config.heroBannerUrl ?? null
  );
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Granular theme customizer state
  const [customPrimary, setCustomPrimary] = useState<string | null>(
    initialPrimary
  );
  const [customAccent, setCustomAccent] = useState<string | null>(
    initialCustom?.accentColor ?? null
  );
  const [customBg, setCustomBg] = useState<string | null>(
    initialCustom?.bgColor ?? null
  );
  const [customSurface, setCustomSurface] = useState<string | null>(
    initialCustom?.surfaceColor ?? null
  );
  const [borderRadiusDraft, setBorderRadiusDraft] =
    useState<OnlineMenuBorderRadiusPreset>(() =>
      normalizeOnlineMenuBorderRadiusPreset(initialCustom?.borderRadiusPreset)
    );
  const [cardStyleDraft, setCardStyleDraft] = useState<OnlineMenuCardStyle>(
    () => normalizeOnlineMenuCardStyle(initialCustom?.cardStyle)
  );
  const [activeColorSlot, setActiveColorSlot] =
    useState<ColorSlotKey>('primaryColor');
  const [hexDraftInput, setHexDraftInput] = useState(initialPrimary ?? '');

  // Promos & upsells state
  const [promoBannerTextDraft, setPromoBannerTextDraft] = useState(() =>
    (config.promoBannerText ?? '').slice(0, 160)
  );
  const [promoDraft, setPromoDraft] =
    useState<OnlineMenuFeaturedPromo>(initialPromo);
  const [promoOriginalPriceInput, setPromoOriginalPriceInput] = useState(() =>
    initialPromo.originalPriceCents
      ? String(initialPromo.originalPriceCents / 100)
      : ''
  );
  const [uploadingPromoImage, setUploadingPromoImage] = useState(false);
  const [cartUpsellIdsDraft, setCartUpsellIdsDraft] = useState<string[]>(() =>
    mergeOnlineMenuCartUpsellIds(config.cartUpsellProductIds)
  );

  const tickerInputRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  const availableProducts = useMemo(
    () => products.filter((p) => p.isAvailable !== false),
    [products]
  );

  const productById = useMemo(() => {
    const map = new Map<string, OnlineMenuProduct>();
    for (const p of availableProducts) map.set(p.id, p);
    return map;
  }, [availableProducts]);

  const basePresetMeta = useMemo(
    () =>
      ONLINE_MENU_THEME_PRESETS.find((t) => t.id === themePresetDraft) ??
      ONLINE_MENU_THEME_PRESETS[0],
    [themePresetDraft]
  );

  const effectivePrimary = customPrimary ?? basePresetMeta.primaryColor;
  const effectiveAccent = customAccent ?? basePresetMeta.accentColor;
  const effectiveBg = customBg ?? basePresetMeta.bgColor;
  const effectiveSurface = customSurface ?? basePresetMeta.surfaceColor;
  const effectiveBgDark = isHexColorDark(effectiveBg);
  const effectiveSurfaceDark = isHexColorDark(effectiveSurface);
  const effectivePrimaryDark = isHexColorDark(effectivePrimary);
  const effectiveInk = effectiveSurfaceDark ? '#F5F5F3' : '#18181B';
  const effectiveMuted = effectiveSurfaceDark ? '#A1A1AA' : '#71717A';
  const effectivePrimaryContrast = effectivePrimaryDark ? '#FFFFFF' : '#111113';
  const previewCardRadius =
    borderRadiusDraft === 'SHARP' ? 6 : borderRadiusDraft === 'PILL' ? 18 : 12;

  const currentSlotValue = useMemo(() => {
    if (activeColorSlot === 'primaryColor') return customPrimary;
    if (activeColorSlot === 'accentColor') return customAccent;
    if (activeColorSlot === 'bgColor') return customBg;
    return customSurface;
  }, [activeColorSlot, customPrimary, customAccent, customBg, customSurface]);

  const currentSlotEffective = useMemo(() => {
    if (activeColorSlot === 'primaryColor') return effectivePrimary;
    if (activeColorSlot === 'accentColor') return effectiveAccent;
    if (activeColorSlot === 'bgColor') return effectiveBg;
    return effectiveSurface;
  }, [
    activeColorSlot,
    effectivePrimary,
    effectiveAccent,
    effectiveBg,
    effectiveSurface,
  ]);

  const setColorForSlot = (slot: ColorSlotKey, value: string | null) => {
    const clean = value ? sanitizeOptionalHexColor(value) : null;
    if (slot === 'primaryColor') setCustomPrimary(clean);
    else if (slot === 'accentColor') setCustomAccent(clean);
    else if (slot === 'bgColor') setCustomBg(clean);
    else setCustomSurface(clean);
    if (slot === activeColorSlot) {
      setHexDraftInput(clean ?? '');
    }
  };

  const handleSelectColorSlot = (slot: ColorSlotKey) => {
    setActiveColorSlot(slot);
    const val =
      slot === 'primaryColor'
        ? customPrimary
        : slot === 'accentColor'
          ? customAccent
          : slot === 'bgColor'
            ? customBg
            : customSurface;
    setHexDraftInput(val ?? '');
  };

  const handleHexInputChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, '').slice(0, 7);
    const normalized =
      cleaned.length > 0 && !cleaned.startsWith('#') ? `#${cleaned}` : cleaned;
    setHexDraftInput(normalized);
    if (normalized.length === 0) {
      setColorForSlot(activeColorSlot, null);
      return;
    }
    const valid = sanitizeOptionalHexColor(normalized);
    if (valid) {
      if (activeColorSlot === 'primaryColor') setCustomPrimary(valid);
      else if (activeColorSlot === 'accentColor') setCustomAccent(valid);
      else if (activeColorSlot === 'bgColor') setCustomBg(valid);
      else setCustomSurface(valid);
    }
  };

  const hasCustomColors =
    Boolean(customPrimary) ||
    Boolean(customAccent) ||
    Boolean(customBg) ||
    Boolean(customSurface);

  const previewPromoProduct = useMemo(() => {
    if (!promoDraft.enabled || !promoDraft.productId) return null;
    return productById.get(promoDraft.productId) ?? null;
  }, [promoDraft.enabled, promoDraft.productId, productById]);

  const parsedPromoOriginalPriceCents = useMemo(() => {
    const cleaned = promoOriginalPriceInput.replace(/[^0-9.]/g, '');
    if (!cleaned) return null;
    const amount = Number.parseFloat(cleaned);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return Math.round(amount * 100);
  }, [promoOriginalPriceInput]);

  const previewSampleProducts = useMemo(
    () => availableProducts.slice(0, layoutModeDraft === 'GRID' ? 4 : 2),
    [availableProducts, layoutModeDraft]
  );

  const previewBannerSource = useMemo(() => {
    const chosen = heroBannerDraft ?? availableProducts[0]?.imageUrl ?? null;
    return resolveProductImageSource(chosen);
  }, [heroBannerDraft, availableProducts]);

  const selectedUpsellProducts = useMemo(
    () =>
      cartUpsellIdsDraft
        .map((id) => productById.get(id))
        .filter((p): p is OnlineMenuProduct => Boolean(p)),
    [cartUpsellIdsDraft, productById]
  );

  const handlePickHeroBanner = async () => {
    try {
      const picked = await pickImageWithDimensionsAsDataUri([16, 6], {
        allowsEditing: true,
        quality: 0.55,
        dialogTitle: 'Foto de portada del menú',
      });
      if (!picked) return;

      const cleanSlug = sanitizeMenuSlug(
        config.slug || storeProfile.organizationName
      );
      if (
        config.licenseKey.trim() &&
        cleanSlug &&
        config.publishEndpointUrl.trim()
      ) {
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
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la foto de portada.'
      );
    }
  };

  const handlePickPromoImage = async () => {
    try {
      const picked = await pickImageWithDimensionsAsDataUri([16, 9], {
        allowsEditing: true,
        quality: 0.6,
        dialogTitle: 'Imagen de promoción',
      });
      if (!picked) return;

      const cleanSlug = sanitizeMenuSlug(
        config.slug || storeProfile.organizationName
      );
      if (
        config.licenseKey.trim() &&
        cleanSlug &&
        config.publishEndpointUrl.trim()
      ) {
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

  const moveUpsellItem = (index: number, delta: -1 | 1) => {
    setCartUpsellIdsDraft((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleSaveAll = () => {
    const normalizedPromo = mergeOnlineMenuFeaturedPromo({
      ...promoDraft,
      originalPriceCents: parsedPromoOriginalPriceCents,
    });
    if (normalizedPromo.enabled && !normalizedPromo.productId) {
      setActiveTab('PROMOS');
      onToast('Elige un producto para destacar o apaga la promoción.');
      return;
    }

    const themeCustom: OnlineMenuThemeCustom | null =
      mergeOnlineMenuThemeCustom({
        primaryColor: customPrimary,
        accentColor: customAccent,
        bgColor: customBg,
        surfaceColor: customSurface,
        borderRadiusPreset: borderRadiusDraft,
        cardStyle: cardStyleDraft,
      });

    onSave({
      themePreset: themePresetDraft,
      layoutMode: layoutModeDraft,
      customPrimaryColor: customPrimary,
      themeCustom,
      heroBannerUrl: heroBannerDraft,
      promoBannerText: promoBannerTextDraft.trim().slice(0, 160),
      featuredPromo: normalizedPromo,
      cartUpsellProductIds: mergeOnlineMenuCartUpsellIds(cartUpsellIdsDraft),
    });
    onClose();
    onToast(
      'Estilo, portada, promos y complementos guardados (recuerda publicar cambios)'
    );
  };

  const activeColorMeta =
    COLOR_SLOT_META.find((s) => s.key === activeColorSlot) ??
    COLOR_SLOT_META[0];

  const cardSurfaceStyle = {
    backgroundColor: effectiveSurface,
    borderRadius: previewCardRadius,
    borderWidth: cardStyleDraft === 'OUTLINED' ? 1.5 : 1,
    borderColor:
      cardStyleDraft === 'OUTLINED'
        ? effectiveSurfaceDark
          ? 'rgba(255,255,255,0.28)'
          : 'rgba(24,24,27,0.2)'
        : effectiveSurfaceDark
          ? 'rgba(255,255,255,0.12)'
          : 'rgba(24,24,27,0.08)',
  };

  const body = (
    <View style={styles.stack}>
      {/* Interactive Direct-Edit Phone Canvas (Facebook-style cover/promo tap targets) */}
      <View style={styles.previewSection}>
        <View style={styles.previewHeaderBar}>
          <Text style={[styles.previewHint, { color: colors.inkSecondary }]}>
            Toca la portada, la cinta o la promo para editar en vivo
          </Text>
          <View
            style={[
              styles.miniLayoutSwitch,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Pressable
              onPress={() => setLayoutModeDraft('LIST')}
              style={[
                styles.miniLayoutBtn,
                layoutModeDraft === 'LIST' && {
                  backgroundColor: colors.primary,
                },
              ]}
              accessibilityLabel="Vista lista">
              <List
                size={13}
                color={
                  layoutModeDraft === 'LIST' ? '#FFFFFF' : colors.inkSecondary
                }
              />
            </Pressable>
            <Pressable
              onPress={() => setLayoutModeDraft('GRID')}
              style={[
                styles.miniLayoutBtn,
                layoutModeDraft === 'GRID' && {
                  backgroundColor: colors.primary,
                },
              ]}
              accessibilityLabel="Vista cuadrícula">
              <LayoutGrid
                size={13}
                color={
                  layoutModeDraft === 'GRID' ? '#FFFFFF' : colors.inkSecondary
                }
              />
            </Pressable>
          </View>
        </View>

        <View
          style={[
            styles.phoneFrame,
            {
              backgroundColor: effectiveBg,
              borderColor: colors.borderStrong,
              borderRadius: Math.min(24, previewCardRadius + 8),
            },
          ]}>
          {/* Direct-Edit Ticker Bar */}
          <Pressable
            onPress={() => {
              setActiveTab('PROMOS');
              setTimeout(() => tickerInputRef.current?.focus(), 180);
            }}
            style={[
              styles.phoneTicker,
              { backgroundColor: effectivePrimary },
            ]}>
            <Megaphone size={11} color={effectivePrimaryContrast} />
            <Text
              style={[
                styles.phoneTickerText,
                { color: effectivePrimaryContrast },
              ]}
              numberOfLines={1}>
              {promoBannerTextDraft.trim() ||
                'Toca aquí para escribir un aviso en la cinta móvil'}
            </Text>
          </Pressable>

          {/* Direct-Edit Cover Banner (Facebook-style camera overlay) */}
          <Pressable
            onPress={() => void handlePickHeroBanner()}
            disabled={uploadingBanner}
            style={[
              styles.phoneCover,
              { backgroundColor: effectivePrimary },
            ]}>
            {previewBannerSource ? (
              <Image
                source={previewBannerSource}
                style={styles.phoneCoverImg}
                contentFit="cover"
              />
            ) : null}
            <View style={styles.phoneCoverScrim} />

            <View style={styles.coverActionRow}>
              <View style={styles.coverEditPill}>
                {uploadingBanner ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Camera size={12} color="#FFFFFF" />
                )}
                <Text style={styles.coverEditPillText}>
                  {uploadingBanner
                    ? 'Subiendo...'
                    : heroBannerDraft
                      ? 'Cambiar portada'
                      : 'Subir portada'}
                </Text>
              </View>
              {heroBannerDraft ? (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    setHeroBannerDraft(null);
                  }}
                  style={styles.coverResetPill}
                  hitSlop={6}
                  accessibilityLabel="Usar portada automática">
                  <X size={12} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
          </Pressable>

          {/* Store Header Card */}
          <View style={[styles.phoneHeroCard, cardSurfaceStyle]}>
            <Text
              style={[styles.phoneStoreName, { color: effectiveInk }]}
              numberOfLines={1}>
              {storeProfile.organizationName}
            </Text>
            <Text
              style={[styles.phoneStoreSub, { color: effectivePrimary }]}
              numberOfLines={1}>
              {storeProfile.storeName} · {config.businessHours || 'Abierto hoy'}
            </Text>
            <View style={styles.phonePillsRow}>
              <View
                style={[
                  styles.phoneCatActive,
                  {
                    backgroundColor: effectivePrimary,
                    borderRadius:
                      borderRadiusDraft === 'SHARP' ? 5 : 999,
                  },
                ]}>
                <Text
                  style={[
                    styles.phoneCatText,
                    { color: effectivePrimaryContrast },
                  ]}>
                  Todos
                </Text>
              </View>
              {categories.slice(0, 2).map((cat) => (
                <View
                  key={cat.id}
                  style={[
                    styles.phoneCatInactive,
                    {
                      borderRadius:
                        borderRadiusDraft === 'SHARP' ? 5 : 999,
                      borderColor: effectiveSurfaceDark
                        ? 'rgba(255,255,255,0.18)'
                        : 'rgba(24,24,27,0.12)',
                    },
                  ]}>
                  <View
                    style={[styles.phoneCatDot, { backgroundColor: cat.color }]}
                  />
                  <Text
                    style={[styles.phoneCatText, { color: effectiveMuted }]}
                    numberOfLines={1}>
                    {cat.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Direct-Edit Featured Promo Hotspot */}
          {previewPromoProduct ? (
            <Pressable
              onPress={() => {
                setActiveTab('PROMOS');
                setPickerState('PROMO_PRODUCT');
              }}
              style={[
                styles.phonePromoCard,
                cardSurfaceStyle,
                { borderColor: `${effectiveAccent}88` },
              ]}>
              {resolveProductImageSource(
                promoDraft.imageUrl ?? previewPromoProduct.imageUrl
              ) ? (
                <View
                  style={[
                    styles.phonePromoThumb,
                    { borderRadius: Math.max(4, previewCardRadius - 4) },
                  ]}>
                  <Image
                    source={resolveProductImageSource(
                      promoDraft.imageUrl ?? previewPromoProduct.imageUrl
                    )}
                    style={styles.fullImg}
                    contentFit="cover"
                  />
                  <View
                    style={[
                      styles.phonePromoBadge,
                      { backgroundColor: effectiveAccent },
                    ]}>
                    <Text style={styles.phonePromoBadgeText}>
                      {promoDraft.badgeText.trim() || 'PROMO'}
                    </Text>
                  </View>
                </View>
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={[styles.phonePromoEyebrow, { color: effectiveAccent }]}>
                  PROMO DESTACADA · TOCA PARA CAMBIAR
                </Text>
                <Text
                  style={[styles.phoneItemName, { color: effectiveInk }]}
                  numberOfLines={1}>
                  {previewPromoProduct.name}
                </Text>
                <View style={styles.priceInlineRow}>
                  {parsedPromoOriginalPriceCents &&
                  parsedPromoOriginalPriceCents >
                    (previewPromoProduct.variants[0]?.priceCents ?? 0) ? (
                    <Text
                      style={[styles.phoneOldPrice, { color: effectiveMuted }]}>
                      {formatCurrencyCents(parsedPromoOriginalPriceCents)}
                    </Text>
                  ) : null}
                  <Text
                    style={[styles.phoneNewPrice, { color: effectiveAccent }]}>
                    {formatCurrencyCents(
                      previewPromoProduct.variants[0]?.priceCents ?? 0
                    )}
                  </Text>
                </View>
              </View>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                setActiveTab('PROMOS');
                setPromoDraft((prev) => ({ ...prev, enabled: true }));
                setPickerState('PROMO_PRODUCT');
              }}
              style={[
                styles.phonePromoGhost,
                {
                  borderRadius: previewCardRadius,
                  borderColor: `${effectiveAccent}66`,
                },
              ]}>
              <Tag size={12} color={effectiveAccent} />
              <Text
                style={[styles.phonePromoGhostText, { color: effectiveAccent }]}>
                + Toca para destacar un platillo o combo en promoción
              </Text>
            </Pressable>
          )}

          {/* Sample Catalog Cards reflecting radius, cardStyle, colors & layout */}
          <View
            style={
              layoutModeDraft === 'GRID'
                ? styles.phoneGridWrap
                : styles.phoneListWrap
            }>
            {previewSampleProducts.map((item) => {
              const imgSource = resolveProductImageSource(item.imageUrl);
              const priceCents = item.variants[0]?.priceCents ?? 0;
              return layoutModeDraft === 'GRID' ? (
                <View
                  key={item.id}
                  style={[styles.phoneGridCard, cardSurfaceStyle]}>
                  {imgSource ? (
                    <Image
                      source={imgSource}
                      style={styles.phoneGridImg}
                      contentFit="cover"
                    />
                  ) : null}
                  <View style={styles.phoneGridBody}>
                    <Text
                      style={[styles.phoneItemName, { color: effectiveInk }]}
                      numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text
                      style={[
                        styles.phoneItemPrice,
                        { color: effectivePrimary },
                      ]}>
                      {formatCurrencyCents(priceCents)}
                    </Text>
                  </View>
                </View>
              ) : (
                <View
                  key={item.id}
                  style={[styles.phoneListRow, cardSurfaceStyle]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      style={[styles.phoneItemName, { color: effectiveInk }]}
                      numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text
                      style={[
                        styles.phoneItemPrice,
                        { color: effectivePrimary },
                      ]}>
                      {formatCurrencyCents(priceCents)}
                    </Text>
                  </View>
                  {imgSource ? (
                    <Image
                      source={imgSource}
                      style={[
                        styles.phoneListThumb,
                        { borderRadius: Math.max(4, previewCardRadius - 4) },
                      ]}
                      contentFit="cover"
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* Segmented Tabs: Design & Colors vs Promos & Cart */}
      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.border,
          },
        ]}>
        <Pressable
          onPress={() => setActiveTab('DESIGN')}
          style={[
            styles.tabBtn,
            activeTab === 'DESIGN' && {
              backgroundColor: colors.surface,
              borderColor: colors.primary,
              borderWidth: 1,
            },
          ]}>
          <Palette
            size={15}
            color={activeTab === 'DESIGN' ? colors.primary : colors.inkSecondary}
          />
          <Text
            style={[
              styles.tabBtnText,
              {
                color:
                  activeTab === 'DESIGN' ? colors.primary : colors.inkSecondary,
              },
            ]}>
            Diseño y colores
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('PROMOS')}
          style={[
            styles.tabBtn,
            activeTab === 'PROMOS' && {
              backgroundColor: colors.surface,
              borderColor: colors.primary,
              borderWidth: 1,
            },
          ]}>
          <Sparkles
            size={15}
            color={activeTab === 'PROMOS' ? colors.primary : colors.inkSecondary}
          />
          <Text
            style={[
              styles.tabBtnText,
              {
                color:
                  activeTab === 'PROMOS' ? colors.primary : colors.inkSecondary,
              },
            ]}>
            Promos y carrito
          </Text>
        </Pressable>
      </View>

      {activeTab === 'DESIGN' ? (
        <View style={styles.tabStack}>
          {/* Base Presets */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Tema base rápido
            </Text>
            <View style={styles.presetGrid}>
              {ONLINE_MENU_THEME_PRESETS.map((preset) => {
                const active = themePresetDraft === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => {
                      setThemePresetDraft(preset.id);
                      setCustomPrimary(null);
                      setCustomAccent(null);
                      setCustomBg(null);
                      setCustomSurface(null);
                      setHexDraftInput('');
                    }}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <View style={styles.swatchMiniRow}>
                      <View
                        style={[
                          styles.swatchMini,
                          {
                            backgroundColor: preset.bgColor,
                            borderColor: colors.borderStrong,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchMini,
                          { backgroundColor: preset.primaryColor },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchMini,
                          { backgroundColor: preset.accentColor },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.presetTitle,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Granular Color Customizer */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.cardBoxHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Personalizar colores
                </Text>
                <Text
                  style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Ajusta cada color libremente; el contraste del texto se calcula
                  automático ({effectiveBgDark ? 'modo oscuro' : 'modo claro'}).
                </Text>
              </View>
              {hasCustomColors ? (
                <Pressable
                  onPress={() => {
                    setCustomPrimary(null);
                    setCustomAccent(null);
                    setCustomBg(null);
                    setCustomSurface(null);
                    setHexDraftInput('');
                  }}
                  style={[
                    styles.resetChip,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surface,
                    },
                  ]}>
                  <RotateCcw size={12} color={colors.inkSecondary} />
                  <Text
                    style={[
                      styles.resetChipText,
                      { color: colors.inkSecondary },
                    ]}>
                    Restaurar
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {/* 4 Color Slot Tabs */}
            <View style={styles.colorSlotsRow}>
              {COLOR_SLOT_META.map((slot) => {
                const isSelected = activeColorSlot === slot.key;
                const dotColor =
                  slot.key === 'primaryColor'
                    ? effectivePrimary
                    : slot.key === 'accentColor'
                      ? effectiveAccent
                      : slot.key === 'bgColor'
                        ? effectiveBg
                        : effectiveSurface;
                return (
                  <Pressable
                    key={slot.key}
                    onPress={() => handleSelectColorSlot(slot.key)}
                    style={[
                      styles.colorSlotBtn,
                      {
                        backgroundColor: isSelected
                          ? colors.surface
                          : 'transparent',
                        borderColor: isSelected
                          ? colors.primary
                          : colors.border,
                      },
                    ]}>
                    <View
                      style={[
                        styles.colorSlotDot,
                        {
                          backgroundColor: dotColor,
                          borderColor: colors.borderStrong,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.colorSlotLabel,
                        { color: isSelected ? colors.primary : colors.ink },
                      ]}
                      numberOfLines={1}>
                      {slot.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.slotHint, { color: colors.inkSecondary }]}>
              {activeColorMeta.hint}
            </Text>

            {/* Swatch Palette */}
            <View style={styles.swatchGrid}>
              {activeColorMeta.swatches.map((hex) => {
                const isActive =
                  currentSlotEffective.toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    onPress={() => setColorForSlot(activeColorSlot, hex)}
                    style={[
                      styles.swatchCircle,
                      {
                        backgroundColor: hex,
                        borderColor: isActive
                          ? colors.primary
                          : colors.borderStrong,
                        borderWidth: isActive ? 3 : 1,
                      },
                    ]}
                    accessibilityLabel={`Color ${hex}`}
                  />
                );
              })}
            </View>

            {/* Exact Hex Input + TPV Sync Shortcut */}
            <View style={styles.hexRow}>
              <View
                style={[
                  styles.hexPreviewDot,
                  {
                    backgroundColor: currentSlotEffective,
                    borderColor: colors.borderStrong,
                  },
                ]}
              />
              <TextInput
                value={hexDraftInput}
                onChangeText={handleHexInputChange}
                placeholder={`Código HEX (actual ${currentSlotEffective})`}
                placeholderTextColor={colors.inkMuted}
                autoCapitalize="characters"
                maxLength={7}
                style={[
                  styles.hexInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderStrong,
                    color: colors.ink,
                  },
                ]}
              />
              {activeColorSlot === 'primaryColor' ? (
                <Pressable
                  onPress={() =>
                    setColorForSlot('primaryColor', colors.primary)
                  }
                  style={[
                    styles.tpvColorBtn,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primaryBorder,
                    },
                  ]}>
                  <Text
                    style={[styles.tpvColorBtnText, { color: colors.primary }]}>
                    Color TPV
                  </Text>
                </Pressable>
              ) : currentSlotValue ? (
                <Pressable
                  onPress={() => setColorForSlot(activeColorSlot, null)}
                  style={[
                    styles.tpvColorBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.tpvColorBtnText,
                      { color: colors.inkSecondary },
                    ]}>
                    Auto
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Border Radius & Card Style */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Redondeo y estilo de tarjetas
            </Text>

            <View style={styles.choiceRow}>
              {RADIUS_OPTIONS.map((opt) => {
                const active = borderRadiusDraft === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setBorderRadiusDraft(opt.value)}
                    style={[
                      styles.choicePill,
                      {
                        backgroundColor: active
                          ? colors.primary
                          : colors.surface,
                        borderColor: active
                          ? colors.primary
                          : colors.borderStrong,
                      },
                    ]}>
                    <View
                      style={[
                        styles.radiusDemoBox,
                        {
                          borderRadius: Math.min(8, opt.previewPx / 2),
                          borderColor: active ? '#FFFFFF' : colors.inkSecondary,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.choicePillText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.choiceRow}>
              {CARD_STYLE_OPTIONS.map((opt) => {
                const active = cardStyleDraft === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setCardStyleDraft(opt.value)}
                    style={[
                      styles.choicePill,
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
                        styles.choicePillText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.tabStack}>
          {/* Moving Promo Ticker Custom Text */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.cardBoxHeader}>
              <Megaphone size={16} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Cinta móvil superior (anuncio)
                </Text>
                <Text
                  style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Mensaje animado que corre arriba de tu menú junto al horario y
                  envío gratis.
                </Text>
              </View>
            </View>
            <TextInput
              ref={tickerInputRef}
              value={promoBannerTextDraft}
              onChangeText={(txt) => setPromoBannerTextDraft(txt.slice(0, 160))}
              maxLength={160}
              placeholder="Ej. Jueves 2x1 en burros · Pide directo sin comisiones"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                  color: colors.ink,
                },
              ]}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}>
              {TICKER_PRESETS.map((presetTxt) => (
                <Pressable
                  key={presetTxt}
                  onPress={() => setPromoBannerTextDraft(presetTxt)}
                  style={[
                    styles.suggestionPill,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.suggestionPillText,
                      { color: colors.inkSecondary },
                    ]}>
                    {presetTxt}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* Featured Promo Banner with TPV Picker */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Banner visual de promoción
                </Text>
                <Text
                  style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Destaca un combo o platillo con foto real y etiqueta de oferta.
                </Text>
              </View>
              <Switch
                value={promoDraft.enabled}
                onValueChange={(enabled) => {
                  setPromoDraft((prev) => ({ ...prev, enabled }));
                  if (enabled && !promoDraft.productId) {
                    setPickerState('PROMO_PRODUCT');
                  }
                }}
                color={colors.primary}
              />
            </View>

            {promoDraft.enabled ? (
              <View style={{ gap: 12 }}>
                {/* Selected Product Card + Open TPV Picker */}
                <Pressable
                  onPress={() => setPickerState('PROMO_PRODUCT')}
                  style={[
                    styles.pickedProductCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.primaryBorder,
                    },
                  ]}>
                  {previewPromoProduct ? (
                    <>
                      <View
                        style={[
                          styles.pickedThumb,
                          {
                            backgroundColor:
                              previewPromoProduct.tileColor ||
                              colors.surfaceMuted,
                          },
                        ]}>
                        {resolveProductImageSource(
                          previewPromoProduct.imageUrl
                        ) ? (
                          <Image
                            source={resolveProductImageSource(
                              previewPromoProduct.imageUrl
                            )}
                            style={styles.fullImg}
                            contentFit="cover"
                          />
                        ) : null}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          style={[styles.pickedName, { color: colors.ink }]}
                          numberOfLines={1}>
                          {previewPromoProduct.name}
                        </Text>
                        <Text
                          style={[
                            styles.pickedPrice,
                            { color: colors.primary },
                          ]}>
                          {formatCurrencyCents(
                            previewPromoProduct.variants[0]?.priceCents ?? 0
                          )}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.pickActionChip,
                          { backgroundColor: colors.primarySoft },
                        ]}>
                        <Search size={13} color={colors.primary} />
                        <Text
                          style={[
                            styles.pickActionText,
                            { color: colors.primary },
                          ]}>
                          Cambiar
                        </Text>
                      </View>
                    </>
                  ) : (
                    <View style={styles.emptyPickRow}>
                      <Search size={16} color={colors.primary} />
                      <Text
                        style={[
                          styles.pickActionText,
                          { color: colors.primary, fontSize: 13 },
                        ]}>
                        Buscar producto o combo en el menú...
                      </Text>
                    </View>
                  )}
                </Pressable>

                {/* Discount Badge */}
                <View style={{ gap: 6 }}>
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    Etiqueta de descuento
                  </Text>
                  <View style={styles.badgePresetsRow}>
                    {PROMO_BADGE_PRESETS.map((label) => {
                      const active = promoDraft.badgeText.trim() === label;
                      return (
                        <Pressable
                          key={label}
                          onPress={() =>
                            setPromoDraft((prev) => ({
                              ...prev,
                              badgeText: label,
                            }))
                          }
                          style={[
                            styles.badgePresetChip,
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
                              styles.badgePresetText,
                              { color: active ? '#FFFFFF' : colors.ink },
                            ]}>
                            {label}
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
                        backgroundColor: colors.surface,
                        borderColor: colors.borderStrong,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>

                {/* Previous Strikethrough Price */}
                <View style={{ gap: 6 }}>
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
                        backgroundColor: colors.surface,
                        borderColor: colors.borderStrong,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>

                {/* Optional Custom Promo Photo */}
                <View style={styles.inlineBtnsRow}>
                  <Pressable
                    onPress={() => void handlePickPromoImage()}
                    disabled={uploadingPromoImage}
                    style={[
                      styles.secondaryActionBtn,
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
                      style={[
                        styles.secondaryActionText,
                        { color: colors.primary },
                      ]}>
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
                        styles.secondaryActionBtn,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.borderStrong,
                        },
                      ]}>
                      <Trash2 size={14} color={colors.inkSecondary} />
                      <Text
                        style={[
                          styles.secondaryActionText,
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

          {/* Cart Upsell Products with TPV Multi-Picker */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.cardBoxHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Complementos sugeridos en el carrito
                </Text>
                <Text
                  style={[styles.sectionSub, { color: colors.inkSecondary }]}>
                  Hasta {MAX_CART_UPSELL_PRODUCTS} productos para subir el
                  ticket promedio. Vacío = bebidas y extras automáticos.
                </Text>
              </View>
              <View
                style={[
                  styles.countPill,
                  {
                    backgroundColor:
                      selectedUpsellProducts.length > 0
                        ? colors.primarySoft
                        : colors.surface,
                    borderColor:
                      selectedUpsellProducts.length > 0
                        ? colors.primary
                        : colors.borderStrong,
                  },
                ]}>
                <Text
                  style={[
                    styles.countPillText,
                    {
                      color:
                        selectedUpsellProducts.length > 0
                          ? colors.primary
                          : colors.inkSecondary,
                    },
                  ]}>
                  {selectedUpsellProducts.length > 0
                    ? `${selectedUpsellProducts.length}/${MAX_CART_UPSELL_PRODUCTS}`
                    : 'Auto'}
                </Text>
              </View>
            </View>

            {selectedUpsellProducts.length > 0 ? (
              <View style={{ gap: 7 }}>
                {selectedUpsellProducts.map((prod, index) => {
                  const thumb = resolveProductImageSource(prod.imageUrl);
                  return (
                    <View
                      key={prod.id}
                      style={[
                        styles.upsellRow,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.upsellOrder,
                          { color: colors.inkMuted },
                        ]}>
                        {index + 1}
                      </Text>
                      <View
                        style={[
                          styles.upsellThumb,
                          {
                            backgroundColor:
                              prod.tileColor || colors.surfaceMuted,
                          },
                        ]}>
                        {thumb ? (
                          <Image
                            source={thumb}
                            style={styles.fullImg}
                            contentFit="cover"
                          />
                        ) : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.pickedName, { color: colors.ink }]}
                          numberOfLines={1}>
                          {prod.name}
                        </Text>
                        <Text
                          style={[
                            styles.sectionSub,
                            { color: colors.inkSecondary },
                          ]}>
                          {formatCurrencyCents(
                            prod.variants[0]?.priceCents ?? 0
                          )}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => moveUpsellItem(index, -1)}
                        disabled={index === 0}
                        style={[
                          styles.iconSquareBtn,
                          index === 0 && { opacity: 0.3 },
                        ]}
                        hitSlop={4}>
                        <ChevronUp size={15} color={colors.inkSecondary} />
                      </Pressable>
                      <Pressable
                        onPress={() => moveUpsellItem(index, 1)}
                        disabled={index === selectedUpsellProducts.length - 1}
                        style={[
                          styles.iconSquareBtn,
                          index === selectedUpsellProducts.length - 1 && {
                            opacity: 0.3,
                          },
                        ]}
                        hitSlop={4}>
                        <ChevronDown size={15} color={colors.inkSecondary} />
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          setCartUpsellIdsDraft((prev) =>
                            prev.filter((id) => id !== prod.id)
                          )
                        }
                        style={styles.iconSquareBtn}
                        hitSlop={4}>
                        <X size={15} color={colors.inkSecondary} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.inlineBtnsRow}>
              <Pressable
                onPress={() => setPickerState('CART_UPSELLS')}
                style={[
                  styles.secondaryActionBtn,
                  {
                    flex: 1,
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Search size={15} color={colors.primary} />
                <Text
                  style={[
                    styles.secondaryActionText,
                    { color: colors.primary },
                  ]}>
                  {selectedUpsellProducts.length > 0
                    ? `Editar complementos (${selectedUpsellProducts.length}/${MAX_CART_UPSELL_PRODUCTS})`
                    : 'Buscar complementos en el menú'}
                </Text>
              </Pressable>
              {selectedUpsellProducts.length > 0 ? (
                <Pressable
                  onPress={() => setCartUpsellIdsDraft([])}
                  style={[
                    styles.secondaryActionBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Trash2 size={14} color={colors.inkSecondary} />
                  <Text
                    style={[
                      styles.secondaryActionText,
                      { color: colors.inkSecondary },
                    ]}>
                    Auto
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      )}
    </View>
  );

  const footer = (
    <>
      <Pressable
        onPress={onClose}
        style={[
          styles.cancelBtn,
          {
            borderColor: colors.borderStrong,
            backgroundColor: colors.surfaceSubtle,
          },
        ]}>
        <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>
          Cancelar
        </Text>
      </Pressable>
      <Pressable
        onPress={handleSaveAll}
        style={[
          styles.saveBtn,
          { flex: 1, backgroundColor: colors.primary },
        ]}>
        <Save size={16} color="#FFFFFF" />
        <Text style={styles.saveBtnText}>Guardar estilo y promos</Text>
      </Pressable>
    </>
  );

  const shellContent = (
    <>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.modalTitle, { color: colors.ink }]}>
            Estilo, promos y vista previa
          </Text>
          <Text style={[styles.modalSub, { color: colors.inkSecondary }]}>
            Personaliza tu carta visualmente y elige productos con el buscador.
          </Text>
        </View>
        <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
          <X size={20} color={colors.inkSecondary} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollBody}
        keyboardShouldPersistTaps="handled">
        {body}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          },
        ]}>
        {footer}
      </View>
    </>
  );

  return (
    <>
      <Modal
        visible={visible}
        animationType={isFullScreen ? 'slide' : 'fade'}
        transparent={!isFullScreen}
        presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
        onRequestClose={onClose}>
        {isFullScreen ? (
          <ModalSafeAreaView
            avoidKeyboard
            style={[styles.fullContainer, { backgroundColor: colors.canvas }]}>
            {shellContent}
          </ModalSafeAreaView>
        ) : (
          <ModalSafeBackdrop
            isFullScreen={false}
            avoidKeyboard
            style={styles.backdrop}>
            <View
              style={[
                styles.dialog,
                {
                  backgroundColor: colors.canvas,
                  borderColor: colors.borderStrong,
                },
              ]}>
              {shellContent}
            </View>
          </ModalSafeBackdrop>
        )}
      </Modal>

      {/* Reusable TPV-style Product Picker Sheet */}
      <CatalogProductPickerModal
        visible={visible && pickerState !== 'NONE'}
        mode={pickerState === 'PROMO_PRODUCT' ? 'single' : 'multi'}
        title={
          pickerState === 'PROMO_PRODUCT'
            ? 'Elegir producto en promoción'
            : 'Complementos sugeridos en el carrito'
        }
        subtitle={
          pickerState === 'PROMO_PRODUCT'
            ? 'Toca el platillo o combo que quieres destacar arriba de tu menú.'
            : `Elige hasta ${MAX_CART_UPSELL_PRODUCTS} productos para sugerir antes de enviar por WhatsApp.`
        }
        products={availableProducts}
        categories={categories}
        selectedIds={
          pickerState === 'PROMO_PRODUCT'
            ? promoDraft.productId
              ? [promoDraft.productId]
              : []
            : cartUpsellIdsDraft
        }
        maxSelect={MAX_CART_UPSELL_PRODUCTS}
        emptySelectionLabel="Usar sugerencias automáticas"
        onConfirm={(nextIds) => {
          if (pickerState === 'PROMO_PRODUCT') {
            const chosen = nextIds[0] ?? null;
            if (chosen) {
              setPromoDraft((prev) => ({
                ...prev,
                enabled: true,
                productId: chosen,
              }));
            }
          } else {
            setCartUpsellIdsDraft(mergeOnlineMenuCartUpsellIds(nextIds));
          }
        }}
        onClose={() => setPickerState('NONE')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fullContainer: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  dialog: {
    width: '100%',
    maxWidth: 680,
    height: '90%',
    maxHeight: 780,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    padding: 6,
    borderRadius: 999,
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 24,
  },
  stack: {
    gap: 14,
  },
  previewSection: {
    gap: 8,
  },
  previewHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewHint: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  miniLayoutSwitch: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 9,
    padding: 2,
    gap: 2,
  },
  miniLayoutBtn: {
    width: 28,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneFrame: {
    borderWidth: 1.5,
    overflow: 'hidden',
    paddingBottom: 10,
    gap: 8,
  },
  phoneTicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  phoneTickerText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  phoneCover: {
    height: 86,
    width: '100%',
    position: 'relative',
    marginTop: -8,
  },
  phoneCoverImg: {
    width: '100%',
    height: '100%',
  },
  phoneCoverScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  coverActionRow: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  coverEditPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  coverEditPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  coverResetPill: {
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  phoneHeroCard: {
    marginHorizontal: 10,
    marginTop: -14,
    padding: 10,
    gap: 4,
  },
  phoneStoreName: {
    fontSize: 14,
    fontWeight: '800',
  },
  phoneStoreSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  phonePillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  phoneCatActive: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  phoneCatInactive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
  },
  phoneCatDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  phoneCatText: {
    fontSize: 10,
    fontWeight: '700',
  },
  phonePromoCard: {
    marginHorizontal: 10,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  phonePromoThumb: {
    width: 56,
    height: 48,
    overflow: 'hidden',
    position: 'relative',
  },
  phonePromoBadge: {
    position: 'absolute',
    left: 3,
    top: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  phonePromoBadgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '900',
  },
  phonePromoEyebrow: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  phonePromoGhost: {
    marginHorizontal: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  phonePromoGhostText: {
    fontSize: 11,
    fontWeight: '700',
  },
  priceInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  phoneOldPrice: {
    fontSize: 10,
    textDecorationLine: 'line-through',
  },
  phoneNewPrice: {
    fontSize: 12,
    fontWeight: '800',
  },
  phoneListWrap: {
    paddingHorizontal: 10,
    gap: 6,
  },
  phoneListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
  },
  phoneListThumb: {
    width: 40,
    height: 40,
  },
  phoneGridWrap: {
    paddingHorizontal: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  phoneGridCard: {
    width: '48.5%',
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
  phoneItemName: {
    fontSize: 12,
    fontWeight: '700',
  },
  phoneItemPrice: {
    fontSize: 11,
    fontWeight: '800',
  },
  tabBar: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  tabStack: {
    gap: 12,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetCard: {
    width: '48.5%',
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 10,
    gap: 6,
  },
  swatchMiniRow: {
    flexDirection: 'row',
    gap: 5,
  },
  swatchMini: {
    width: 16,
    height: 16,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  presetTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  cardBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cardBoxHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  resetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  resetChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  colorSlotsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  colorSlotBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  colorSlotDot: {
    width: 14,
    height: 14,
    borderRadius: 99,
    borderWidth: 1,
  },
  colorSlotLabel: {
    fontSize: 11,
    fontWeight: '800',
    flexShrink: 1,
  },
  slotHint: {
    fontSize: 11,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  swatchCircle: {
    width: 30,
    height: 30,
    borderRadius: 999,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hexPreviewDot: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
  },
  hexInput: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: '700',
  },
  tpvColorBtn: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tpvColorBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  choiceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choicePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  choicePillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  radiusDemoBox: {
    width: 14,
    height: 14,
    borderWidth: 1.8,
  },
  input: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    fontSize: 13,
  },
  suggestionPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  suggestionPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pickedProductCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  pickedThumb: {
    width: 46,
    height: 46,
    borderRadius: 9,
    overflow: 'hidden',
  },
  fullImg: {
    width: '100%',
    height: '100%',
  },
  pickedName: {
    fontSize: 13,
    fontWeight: '800',
  },
  pickedPrice: {
    fontSize: 12,
    fontWeight: '700',
  },
  pickActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pickActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyPickRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  badgePresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badgePresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgePresetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inlineBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  upsellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  upsellOrder: {
    width: 16,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
  },
  upsellThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
    overflow: 'hidden',
  },
  iconSquareBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
