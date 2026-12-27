import type { ReceiptQrMode, StoreProfile } from '@/data/repository';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import { formatCurrencyCents } from '@/utils/format';

export const ONLINE_MENU_PROTOCOL = 'COCINA_WEB_MENU_V1' as const;
export const MAX_ONLINE_MENU_PRODUCTS = 120;
export const MAX_ONLINE_MENU_BYTES = 500_000;
export const MAX_INLINE_DATA_URI_BYTES = 45_000;
export const MAX_INLINE_BANNER_DATA_URI_BYTES = 120_000;
const LEGACY_PLACEHOLDER_BASE_URLS = new Set([
  'https://tumenu.app',
  'http://tumenu.app',
]);
const LEGACY_PLACEHOLDER_API_URLS = new Set([
  'https://api.tumenu.app',
  'http://api.tumenu.app',
]);

const DEFAULT_CLOUD_MENU_URL =
  'https://cocinapos-menu-worker.luis-lavz-2300.workers.dev';

function isBrowserDevOrigin(): string | null {
  const maybeLocation = (
    globalThis as { location?: { hostname?: string; protocol?: string } }
  ).location;
  if (
    maybeLocation &&
    typeof maybeLocation.hostname === 'string' &&
    maybeLocation.protocol !== 'file:'
  ) {
    const host = maybeLocation.hostname.trim();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^192\.168\.\d+\.\d+$/.test(host) ||
      /^10\.\d+\.\d+\.\d+$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(host)
    ) {
      return host;
    }
  }
  return null;
}

function readEnvUrl(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : '';
}

export function resolveDefaultOnlineMenuBaseUrl(): string {
  const fromEnv = readEnvUrl(process.env.EXPO_PUBLIC_ONLINE_MENU_BASE_URL);
  if (fromEnv) return fromEnv;
  const devHost = isBrowserDevOrigin();
  if (devHost) return `http://${devHost}:4173`;
  return DEFAULT_CLOUD_MENU_URL;
}

export function resolveDefaultOnlineMenuApiUrl(): string {
  const fromEnv = readEnvUrl(process.env.EXPO_PUBLIC_ONLINE_MENU_API_URL);
  if (fromEnv) return fromEnv;
  const devHost = isBrowserDevOrigin();
  if (devHost) return `http://${devHost}:8788`;
  return DEFAULT_CLOUD_MENU_URL;
}

export function isLegacyPlaceholderMenuUrl(raw: string | undefined | null): boolean {
  if (!raw) return true;
  const normalized = raw.trim().replace(/\/+$/, '').toLowerCase();
  if (normalized.length === 0) return true;
  if (
    LEGACY_PLACEHOLDER_BASE_URLS.has(normalized) ||
    LEGACY_PLACEHOLDER_API_URLS.has(normalized)
  ) {
    return true;
  }
  // Never keep a stale LAN dev IP saved on native devices or pointing at non-deployed Pages placeholder.
  if (
    normalized === 'https://cocinapos-menu.pages.dev' ||
    normalized === 'http://cocinapos-menu.pages.dev'
  ) {
    return true;
  }
  return false;
}

export const DEFAULT_ONLINE_MENU_BASE_URL = resolveDefaultOnlineMenuBaseUrl();
export const DEFAULT_ONLINE_MENU_API_URL = resolveDefaultOnlineMenuApiUrl();
export const DEFAULT_RECEIPT_QR_LABEL = 'Escanea para ver el menú y pedir por WhatsApp';

export type QrDotStyle = 'SQUARE' | 'ROUNDED' | 'DOTS';
export type QrEyeStyle = 'SQUARE' | 'ROUNDED' | 'CIRCLE';
export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrErrorCorrectionOption {
  level: QrErrorCorrectionLevel;
  label: string;
  shortLabel: string;
  hint: string;
}

export const QR_ERROR_CORRECTION_LEVELS: readonly QrErrorCorrectionOption[] = [
  {
    level: 'L',
    label: 'Baja (L)',
    shortLabel: 'Baja',
    hint: 'Menos puntos y más grandes · ideal para ticket térmico 58 mm sin logo',
  },
  {
    level: 'M',
    label: 'Media (M)',
    shortLabel: 'Media',
    hint: 'Equilibrado para stickers, mesas y menú impreso sin logo',
  },
  {
    level: 'Q',
    label: 'Alta (Q)',
    shortLabel: 'Alta',
    hint: 'Recomendado si usas tu logo al centro del QR',
  },
  {
    level: 'H',
    label: 'Máxima (H)',
    shortLabel: 'Máxima',
    hint: 'Extra resistente a manchas o rayones (más puntos)',
  },
] as const;

export type OnlineMenuThemePreset =
  | 'BISTRO_LIGHT'
  | 'TAQUERIA_WARM'
  | 'FRESH_BOTANICAL'
  | 'NOCTURNE_DARK';

export type OnlineMenuLayoutMode = 'LIST' | 'GRID';

export interface OnlineMenuThemeMeta {
  id: OnlineMenuThemePreset;
  label: string;
  description: string;
  isDark: boolean;
  bgColor: string;
  surfaceColor: string;
  inkColor: string;
  mutedColor: string;
  primaryColor: string;
  accentColor: string;
}

export const ONLINE_MENU_THEME_PRESETS: readonly OnlineMenuThemeMeta[] = [
  {
    id: 'BISTRO_LIGHT',
    label: 'Bistró Claro',
    description: 'Blanco limpio tipo Uber Eats que resalta las fotos',
    isDark: false,
    bgColor: '#FAF9F6',
    surfaceColor: '#FFFFFF',
    inkColor: '#18181B',
    mutedColor: '#71717A',
    primaryColor: '#0F4C5C',
    accentColor: '#EA580C',
  },
  {
    id: 'TAQUERIA_WARM',
    label: 'Taquería Cálida',
    description: 'Crema artesanal con acentos fuego y terracota',
    isDark: false,
    bgColor: '#FFF8F1',
    surfaceColor: '#FFFFFF',
    inkColor: '#231710',
    mutedColor: '#7C5D4B',
    primaryColor: '#C2410C',
    accentColor: '#D97706',
  },
  {
    id: 'FRESH_BOTANICAL',
    label: 'Fresco & Café',
    description: 'Verde salvia moderno ideal para cafés y bowls',
    isDark: false,
    bgColor: '#F5FAF7',
    surfaceColor: '#FFFFFF',
    inkColor: '#12261E',
    mutedColor: '#4E6B5E',
    primaryColor: '#15803D',
    accentColor: '#0D9488',
  },
  {
    id: 'NOCTURNE_DARK',
    label: 'Nocturno Bar',
    description: 'Carbón elegante con acentos ámbar para bares y grill',
    isDark: true,
    bgColor: '#111113',
    surfaceColor: '#1B1B1F',
    inkColor: '#F7F7F5',
    mutedColor: '#A1A1AA',
    primaryColor: '#F59E0B',
    accentColor: '#EA580C',
  },
] as const;

export function normalizeOnlineMenuThemePreset(
  raw?: string | null
): OnlineMenuThemePreset {
  if (
    raw === 'BISTRO_LIGHT' ||
    raw === 'TAQUERIA_WARM' ||
    raw === 'FRESH_BOTANICAL' ||
    raw === 'NOCTURNE_DARK'
  ) {
    return raw;
  }
  return 'BISTRO_LIGHT';
}

export function normalizeOnlineMenuLayoutMode(
  raw?: string | null
): OnlineMenuLayoutMode {
  return raw === 'GRID' ? 'GRID' : 'LIST';
}

export interface OnlineMenuQrStyle {
  dotStyle: QrDotStyle;
  eyeStyle: QrEyeStyle;
  errorCorrectionLevel: QrErrorCorrectionLevel;
  fgColor: string;
  bgColor: string;
  showLogo: boolean;
  cardTitle: string;
  cardSubtitle: string;
  showTableBadge: boolean;
}

export const DEFAULT_ONLINE_MENU_QR_STYLE: OnlineMenuQrStyle = {
  dotStyle: 'ROUNDED',
  eyeStyle: 'ROUNDED',
  errorCorrectionLevel: 'M',
  fgColor: '#0F4C5C',
  bgColor: '#FFFFFF',
  showLogo: true,
  cardTitle: 'Escanea nuestro menú',
  cardSubtitle: 'Ve fotos, precios y pide por WhatsApp',
  showTableBadge: true,
};

export interface OnlineMenuFeaturedPromo {
  enabled: boolean;
  productId: string | null;
  badgeText: string;
  originalPriceCents: number | null;
  imageUrl: string | null;
}

export const DEFAULT_ONLINE_MENU_FEATURED_PROMO: OnlineMenuFeaturedPromo = {
  enabled: false,
  productId: null,
  badgeText: 'Promo',
  originalPriceCents: null,
  imageUrl: null,
};

export interface OnlineMenuConfig {
  enabled: boolean;
  slug: string;
  licenseKey: string;
  publishEndpointUrl: string;
  publicBaseUrl: string;
  whatsappPhone: string;
  businessHours: string;
  googleReviewsUrl: string;
  instagramUrl?: string;
  facebookUrl?: string;
  tiktokUrl?: string;
  enableWhatsappCart: boolean;
  allowDeliveryOrders: boolean;
  allowTableWhatsappOrders?: boolean;
  themePreset?: OnlineMenuThemePreset;
  layoutMode?: OnlineMenuLayoutMode;
  customPrimaryColor?: string | null;
  heroBannerUrl?: string | null;
  promoBannerText?: string;
  featuredPromo?: OnlineMenuFeaturedPromo;
  lastPublishedAt: string | null;
  lastPublishedUrl: string | null;
  qrStyle?: OnlineMenuQrStyle;
}

export interface OnlineMenuStoreInfo {
  name: string;
  branchName: string;
  logoUrl: string | null;
  heroBannerUrl: string | null;
  address: string;
  phone: string;
  whatsappPhone: string;
  businessHours: string;
  googleReviewsUrl: string;
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  enableWhatsappCart: boolean;
  allowDeliveryOrders: boolean;
  allowTableWhatsappOrders: boolean;
  themePreset: OnlineMenuThemePreset;
  layoutMode: OnlineMenuLayoutMode;
  customPrimaryColor: string | null;
  promoBannerText: string;
  featuredPromo: OnlineMenuFeaturedPromo | null;
}

export interface OnlineMenuCategory {
  id: string;
  name: string;
  color: string;
  imageUrl: string | null;
  sortOrder: number;
}

export interface OnlineMenuProductVariant {
  id: string;
  name: string;
  priceCents: number;
  isDefault: boolean;
}

export interface OnlineMenuProduct {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  productType: 'SINGLE' | 'COMBO';
  imageUrl: string | null;
  tileColor: string;
  variants: OnlineMenuProductVariant[];
  modifierGroupIds: string[];
  isAvailable: boolean;
}

export interface OnlineMenuModifierOption {
  id: string;
  name: string;
  priceDeltaCents: number;
  triggersGroupId: string | null;
  iconName?: string | null;
  imageUrl?: string | null;
  isAllergy?: boolean;
  isDefault?: boolean;
}

export interface OnlineMenuModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  options: OnlineMenuModifierOption[];
}

export interface OnlineMenuDiningOption {
  id: string;
  name: string;
  code: 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';
}

export interface OnlineMenuSnapshot {
  protocol: typeof ONLINE_MENU_PROTOCOL;
  slug: string;
  publishedAt: string;
  store: OnlineMenuStoreInfo;
  categories: OnlineMenuCategory[];
  products: OnlineMenuProduct[];
  modifierGroups: OnlineMenuModifierGroup[];
  diningOptions: OnlineMenuDiningOption[];
}

export type BuildOnlineMenuSnapshotResult =
  | {
      ok: true;
      snapshot: OnlineMenuSnapshot;
      json: string;
      bytes: number;
      productsCount: number;
      skippedLocalImages: number;
      skippedLocalImageNames: string[];
    }
  | {
      ok: false;
      error: string;
      productsCount: number;
      bytes: number;
    };

export interface WhatsappOrderItemInput {
  quantity: number;
  name: string;
  variantName?: string | null;
  modifiers?: readonly string[];
  unitPriceCents: number;
  notes?: string | null;
}

export interface BuildWhatsappOrderMessageParams {
  storeName: string;
  tableName?: string | null;
  diningOptionName?: string | null;
  customerName?: string | null;
  deliveryAddress?: string | null;
  notes?: string | null;
  items: readonly WhatsappOrderItemInput[];
  totalCents: number;
}

const LOCAL_FILE_URI_PREFIXES = [
  'file://',
  'content://',
  'ph://',
  'assets-library://',
] as const;

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

function sanitizeImageForPublicWeb(
  rawUrl: string | null | undefined,
  maxInlineBytes: number = MAX_INLINE_DATA_URI_BYTES
): {
  url: string | null;
  skipped: boolean;
} {
  if (!rawUrl) {
    return { url: null, skipped: false };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { url: null, skipped: false };
  }
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return { url: trimmed, skipped: false };
  }

  if (lower.startsWith('data:')) {
    if (utf8ByteLength(trimmed) > maxInlineBytes) {
      return { url: null, skipped: true };
    }
    return { url: trimmed, skipped: false };
  }

  if (LOCAL_FILE_URI_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return { url: null, skipped: true };
  }

  // Bundled app catalog asset keys (e.g. asset://taco-asada) resolve to hosted demo assets on the web menu.
  if (lower.startsWith('asset://')) {
    const assetSlug = trimmed.slice('asset://'.length).trim().toLowerCase();
    if (/^[a-z0-9-]+$/.test(assetSlug)) {
      return { url: `asset://${assetSlug}`, skipped: false };
    }
    return { url: null, skipped: false };
  }

  return { url: null, skipped: true };
}

export function sanitizeMenuSlug(raw: string): string {
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  return normalized;
}

export interface WhatsappCountryOption {
  iso: string;
  name: string;
  dialCode: string;
  flag: string;
}

export const WHATSAPP_COUNTRIES: readonly WhatsappCountryOption[] = [
  { iso: 'MX', name: 'México', dialCode: '52', flag: '🇲🇽' },
  { iso: 'US', name: 'Estados Unidos', dialCode: '1', flag: '🇺🇸' },
  { iso: 'CO', name: 'Colombia', dialCode: '57', flag: '🇨🇴' },
  { iso: 'ES', name: 'España', dialCode: '34', flag: '🇪🇸' },
  { iso: 'AR', name: 'Argentina', dialCode: '54', flag: '🇦🇷' },
  { iso: 'CL', name: 'Chile', dialCode: '56', flag: '🇨🇱' },
  { iso: 'PE', name: 'Perú', dialCode: '51', flag: '🇵🇪' },
  { iso: 'EC', name: 'Ecuador', dialCode: '593', flag: '🇪🇨' },
  { iso: 'GT', name: 'Guatemala', dialCode: '502', flag: '🇬🇹' },
  { iso: 'HN', name: 'Honduras', dialCode: '504', flag: '🇭🇳' },
  { iso: 'SV', name: 'El Salvador', dialCode: '503', flag: '🇸🇻' },
  { iso: 'CR', name: 'Costa Rica', dialCode: '506', flag: '🇨🇷' },
  { iso: 'PA', name: 'Panamá', dialCode: '507', flag: '🇵🇦' },
  { iso: 'DO', name: 'Rep. Dominicana', dialCode: '1809', flag: '🇩🇴' },
] as const;

export function sanitizeWhatsappPhone(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 15);
}

/**
 * Splits a stored E.164-like digits string (e.g. "526421359965") into its matched
 * country option and local subscriber number. Defaults to Mexico (+52).
 */
export function splitWhatsappPhone(
  raw: string | null | undefined,
  fallbackIso = 'MX'
): { country: WhatsappCountryOption; localNumber: string } {
  const digits = sanitizeWhatsappPhone(raw ?? '');
  const fallback =
    WHATSAPP_COUNTRIES.find((c) => c.iso === fallbackIso) ?? WHATSAPP_COUNTRIES[0];
  if (!digits) {
    return { country: fallback, localNumber: '' };
  }

  // Try longest dial codes first (e.g. 1809 before 1, 593 before 5x)
  const byLongest = [...WHATSAPP_COUNTRIES].sort(
    (a, b) => b.dialCode.length - a.dialCode.length
  );
  for (const country of byLongest) {
    if (
      digits.startsWith(country.dialCode) &&
      digits.length > country.dialCode.length + 6
    ) {
      return {
        country,
        localNumber: digits.slice(country.dialCode.length),
      };
    }
  }

  return { country: fallback, localNumber: digits };
}

export function joinWhatsappPhone(dialCode: string, localRaw: string): string {
  const localDigits = localRaw.replace(/\D/g, '');
  if (!localDigits) return '';
  const cleanDial = dialCode.replace(/\D/g, '');
  // Guard against pasting the full number with country code already prefixed
  if (localDigits.startsWith(cleanDial) && localDigits.length >= cleanDial.length + 10) {
    return localDigits.slice(0, 15);
  }
  return `${cleanDial}${localDigits}`.slice(0, 15);
}

export function normalizeSocialUrl(
  raw: string | undefined | null,
  platform: 'instagram' | 'facebook' | 'tiktok'
): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const handle = trimmed.replace(/^@+/, '').replace(/^\/+/, '');
  if (!handle) return '';
  if (platform === 'instagram') return `https://instagram.com/${handle}`;
  if (platform === 'tiktok') return `https://tiktok.com/@${handle}`;
  return `https://facebook.com/${handle}`;
}

export function sanitizeOptionalHexColor(raw?: string | null): string | null {
  if (typeof raw === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw.trim())) {
    return raw.trim().toUpperCase();
  }
  return null;
}

function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  if (typeof raw === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw.trim())) {
    return raw.trim().toUpperCase();
  }
  return fallback;
}

export function mergeOnlineMenuQrStyle(
  partial?: Partial<OnlineMenuQrStyle> | null
): OnlineMenuQrStyle {
  if (!partial) return { ...DEFAULT_ONLINE_MENU_QR_STYLE };
  const dotStyle: QrDotStyle =
    partial.dotStyle === 'SQUARE' ||
    partial.dotStyle === 'ROUNDED' ||
    partial.dotStyle === 'DOTS'
      ? partial.dotStyle
      : DEFAULT_ONLINE_MENU_QR_STYLE.dotStyle;
  const eyeStyle: QrEyeStyle =
    partial.eyeStyle === 'SQUARE' ||
    partial.eyeStyle === 'ROUNDED' ||
    partial.eyeStyle === 'CIRCLE'
      ? partial.eyeStyle
      : DEFAULT_ONLINE_MENU_QR_STYLE.eyeStyle;
  const errorCorrectionLevel: QrErrorCorrectionLevel =
    partial.errorCorrectionLevel === 'L' ||
    partial.errorCorrectionLevel === 'M' ||
    partial.errorCorrectionLevel === 'Q' ||
    partial.errorCorrectionLevel === 'H'
      ? partial.errorCorrectionLevel
      : DEFAULT_ONLINE_MENU_QR_STYLE.errorCorrectionLevel;
  return {
    dotStyle,
    eyeStyle,
    errorCorrectionLevel,
    fgColor: sanitizeHexColor(partial.fgColor, DEFAULT_ONLINE_MENU_QR_STYLE.fgColor),
    bgColor: sanitizeHexColor(partial.bgColor, DEFAULT_ONLINE_MENU_QR_STYLE.bgColor),
    showLogo: partial.showLogo ?? DEFAULT_ONLINE_MENU_QR_STYLE.showLogo,
    cardTitle:
      typeof partial.cardTitle === 'string'
        ? partial.cardTitle
        : DEFAULT_ONLINE_MENU_QR_STYLE.cardTitle,
    cardSubtitle:
      typeof partial.cardSubtitle === 'string'
        ? partial.cardSubtitle
        : DEFAULT_ONLINE_MENU_QR_STYLE.cardSubtitle,
    showTableBadge:
      partial.showTableBadge ?? DEFAULT_ONLINE_MENU_QR_STYLE.showTableBadge,
  };
}

export function mergeOnlineMenuFeaturedPromo(
  partial?: Partial<OnlineMenuFeaturedPromo> | null
): OnlineMenuFeaturedPromo {
  if (!partial) return { ...DEFAULT_ONLINE_MENU_FEATURED_PROMO };
  const rawPrice = partial.originalPriceCents;
  const originalPriceCents =
    typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice > 0
      ? Math.round(rawPrice)
      : null;
  return {
    enabled: Boolean(partial.enabled),
    productId:
      typeof partial.productId === 'string' && partial.productId.trim().length > 0
        ? partial.productId.trim()
        : null,
    badgeText:
      typeof partial.badgeText === 'string'
        ? partial.badgeText.trim().slice(0, 24)
        : DEFAULT_ONLINE_MENU_FEATURED_PROMO.badgeText,
    originalPriceCents,
    imageUrl:
      typeof partial.imageUrl === 'string' && partial.imageUrl.trim().length > 0
        ? partial.imageUrl.trim()
        : null,
  };
}

export function buildDefaultOnlineMenuConfig(storeName?: string): OnlineMenuConfig {
  const fallbackSlug = sanitizeMenuSlug(storeName ?? '') || 'mi-negocio';
  return {
    enabled: false,
    slug: fallbackSlug,
    licenseKey: '',
    publishEndpointUrl: resolveDefaultOnlineMenuApiUrl(),
    publicBaseUrl: resolveDefaultOnlineMenuBaseUrl(),
    whatsappPhone: '',
    businessHours: '',
    googleReviewsUrl: '',
    instagramUrl: '',
    facebookUrl: '',
    tiktokUrl: '',
    enableWhatsappCart: true,
    allowDeliveryOrders: true,
    allowTableWhatsappOrders: false,
    themePreset: 'BISTRO_LIGHT',
    layoutMode: 'LIST',
    customPrimaryColor: null,
    heroBannerUrl: null,
    promoBannerText: '',
    featuredPromo: { ...DEFAULT_ONLINE_MENU_FEATURED_PROMO },
    lastPublishedAt: null,
    lastPublishedUrl: null,
    qrStyle: { ...DEFAULT_ONLINE_MENU_QR_STYLE },
  };
}

export function mergeOnlineMenuConfig(
  partial: Partial<OnlineMenuConfig> | null | undefined,
  storeName?: string
): OnlineMenuConfig {
  const defaults = buildDefaultOnlineMenuConfig(storeName);
  if (!partial) return defaults;
  const mergedSlug =
    typeof partial.slug === 'string' && partial.slug.trim().length > 0
      ? sanitizeMenuSlug(partial.slug) || defaults.slug
      : defaults.slug;

  return {
    enabled: partial.enabled ?? defaults.enabled,
    slug: mergedSlug,
    licenseKey:
      typeof partial.licenseKey === 'string'
        ? partial.licenseKey
        : defaults.licenseKey,
    publishEndpointUrl:
      typeof partial.publishEndpointUrl === 'string' &&
      !isLegacyPlaceholderMenuUrl(partial.publishEndpointUrl)
        ? partial.publishEndpointUrl.trim().replace(/\/+$/, '')
        : defaults.publishEndpointUrl,
    publicBaseUrl:
      typeof partial.publicBaseUrl === 'string' &&
      !isLegacyPlaceholderMenuUrl(partial.publicBaseUrl)
        ? partial.publicBaseUrl.trim().replace(/\/+$/, '')
        : defaults.publicBaseUrl,
    whatsappPhone:
      typeof partial.whatsappPhone === 'string'
        ? sanitizeWhatsappPhone(partial.whatsappPhone)
        : defaults.whatsappPhone,
    businessHours:
      typeof partial.businessHours === 'string'
        ? partial.businessHours
        : defaults.businessHours,
    googleReviewsUrl:
      typeof partial.googleReviewsUrl === 'string'
        ? partial.googleReviewsUrl
        : defaults.googleReviewsUrl,
    instagramUrl:
      typeof partial.instagramUrl === 'string'
        ? partial.instagramUrl
        : defaults.instagramUrl ?? '',
    facebookUrl:
      typeof partial.facebookUrl === 'string'
        ? partial.facebookUrl
        : defaults.facebookUrl ?? '',
    tiktokUrl:
      typeof partial.tiktokUrl === 'string'
        ? partial.tiktokUrl
        : defaults.tiktokUrl ?? '',
    enableWhatsappCart:
      partial.enableWhatsappCart ?? defaults.enableWhatsappCart,
    allowDeliveryOrders:
      partial.allowDeliveryOrders ?? defaults.allowDeliveryOrders,
    allowTableWhatsappOrders:
      partial.allowTableWhatsappOrders ?? false,
    themePreset: normalizeOnlineMenuThemePreset(partial.themePreset),
    layoutMode: normalizeOnlineMenuLayoutMode(partial.layoutMode),
    customPrimaryColor: sanitizeOptionalHexColor(partial.customPrimaryColor),
    heroBannerUrl:
      typeof partial.heroBannerUrl === 'string' && partial.heroBannerUrl.trim().length > 0
        ? partial.heroBannerUrl.trim()
        : null,
    promoBannerText:
      typeof partial.promoBannerText === 'string'
        ? partial.promoBannerText.slice(0, 160)
        : defaults.promoBannerText ?? '',
    featuredPromo: mergeOnlineMenuFeaturedPromo(partial.featuredPromo),
    lastPublishedAt: partial.lastPublishedAt ?? defaults.lastPublishedAt,
    lastPublishedUrl: partial.lastPublishedUrl ?? defaults.lastPublishedUrl,
    qrStyle: mergeOnlineMenuQrStyle(partial.qrStyle),
  };
}

export interface ResolvedReceiptQr {
  mode: ReceiptQrMode;
  url: string;
  label: string;
  hintText: string;
}

export const RECEIPT_QR_DEFAULT_LABELS: Readonly<Record<ReceiptQrMode, string>> = {
  ONLINE_MENU: DEFAULT_RECEIPT_QR_LABEL,
  WHATSAPP: 'Pide o escríbenos por WhatsApp',
  BILLING_WHATSAPP: 'Escanea para solicitar tu factura por WhatsApp',
  GOOGLE_REVIEWS: '¿Te gustó? Califícanos en Google',
};

/**
 * Resolves the configured primary QR payload (Online Menu, Business WhatsApp,
 * Accountant Billing WhatsApp, or Google Reviews) for customer receipts/pre-bills.
 */
export function resolveReceiptQrPayload(params: {
  store: Pick<
    StoreProfile,
    | 'receiptShowOnlineMenuQr'
    | 'receiptQrMode'
    | 'receiptOnlineMenuQrLabel'
    | 'receiptBillingWhatsappPhone'
    | 'organizationName'
    | 'phone'
  >;
  onlineMenuConfig: Pick<
    OnlineMenuConfig,
    'publicBaseUrl' | 'slug' | 'lastPublishedUrl' | 'whatsappPhone' | 'googleReviewsUrl'
  >;
  tableName?: string | null;
  orderDisplayNumber?: string | null;
  orderTotalCents?: number | null;
}): ResolvedReceiptQr | null {
  if (!params.store.receiptShowOnlineMenuQr) return null;
  const mode: ReceiptQrMode = params.store.receiptQrMode ?? 'ONLINE_MENU';
  const customLabel = params.store.receiptOnlineMenuQrLabel?.trim();
  const label = customLabel || RECEIPT_QR_DEFAULT_LABELS[mode];

  if (mode === 'ONLINE_MENU') {
    const slug = sanitizeMenuSlug(
      params.onlineMenuConfig.slug || params.store.organizationName
    );
    if (!slug) return null;
    const url = buildPublicMenuUrl(
      params.onlineMenuConfig.publicBaseUrl || DEFAULT_ONLINE_MENU_BASE_URL,
      slug,
      params.tableName
    );
    return {
      mode,
      url,
      label,
      hintText: url.replace(/^https?:\/\//i, ''),
    };
  }

  if (mode === 'WHATSAPP') {
    const digits = sanitizeWhatsappPhone(
      params.onlineMenuConfig.whatsappPhone || params.store.phone || ''
    );
    if (!digits) return null;
    const greeting = `Hola ${params.store.organizationName || ''}, quiero hacer un pedido o consulta.`.trim();
    const url = buildWhatsappOrderUrl(digits, greeting);
    return {
      mode,
      url,
      label,
      hintText: `WhatsApp: ${digits}`,
    };
  }

  if (mode === 'BILLING_WHATSAPP') {
    const digits = sanitizeWhatsappPhone(
      params.store.receiptBillingWhatsappPhone ||
        params.onlineMenuConfig.whatsappPhone ||
        ''
    );
    if (!digits) return null;
    const folio = params.orderDisplayNumber?.trim() || 'S/N';
    const totalText =
      typeof params.orderTotalCents === 'number'
        ? formatCurrencyCents(params.orderTotalCents)
        : '';
    const msg = totalText
      ? `Hola, solicito factura del ticket #${folio} por ${totalText} en ${params.store.organizationName || 'su negocio'}.`
      : `Hola, solicito factura del ticket #${folio} en ${params.store.organizationName || 'su negocio'}.`;
    const url = buildWhatsappOrderUrl(digits, msg);
    return {
      mode,
      url,
      label,
      hintText: `Facturación WhatsApp: ${digits}`,
    };
  }

  // GOOGLE_REVIEWS
  const rawReviews = params.onlineMenuConfig.googleReviewsUrl.trim();
  if (!/^https?:\/\/\S+$/i.test(rawReviews)) return null;
  return {
    mode,
    url: rawReviews,
    label,
    hintText: 'Google Maps · Reseñas',
  };
}

/**
 * Resolves the Online Menu QR URL to embed on a customer receipt or pre-bill.
 * Returns null when disabled, when no slug exists, or for kitchen tickets.
 */
export function resolveReceiptOnlineMenuQrUrl(params: {
  store: Pick<StoreProfile, 'receiptShowOnlineMenuQr' | 'organizationName'>;
  onlineMenuConfig: Pick<OnlineMenuConfig, 'publicBaseUrl' | 'slug' | 'lastPublishedUrl'>;
  tableName?: string | null;
}): string | null {
  if (!params.store.receiptShowOnlineMenuQr) return null;
  const slug = sanitizeMenuSlug(params.onlineMenuConfig.slug || params.store.organizationName);
  if (!slug) return null;
  return buildPublicMenuUrl(
    params.onlineMenuConfig.publicBaseUrl || DEFAULT_ONLINE_MENU_BASE_URL,
    slug,
    params.tableName
  );
}

export function buildPublicMenuUrl(
  baseUrl: string,
  slug: string,
  tableName?: string | null
): string {
  const cleanBase = (baseUrl.trim() || DEFAULT_ONLINE_MENU_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const cleanSlug = sanitizeMenuSlug(slug);
  const basePath = cleanSlug ? `${cleanBase}/${cleanSlug}` : cleanBase;
  const trimmedTable = tableName?.trim();
  if (!trimmedTable) {
    return basePath;
  }
  return `${basePath}?mesa=${encodeURIComponent(trimmedTable)}`;
}

function buildVariantLabel(option1: string | null, option2: string | null): string {
  const parts = [option1, option2]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts.join(' / ') : 'Estándar';
}

export function buildOnlineMenuSnapshot(params: {
  catalog: TaqueriaCatalogSnapshot;
  storeProfile: StoreProfile;
  config: OnlineMenuConfig;
  publishedAt?: string;
}): BuildOnlineMenuSnapshotResult {
  const { catalog, storeProfile, config } = params;
  const publishedAt = params.publishedAt ?? new Date().toISOString();
  const slug =
    sanitizeMenuSlug(config.slug || storeProfile.organizationName) || 'mi-negocio';

  const standaloneProducts = catalog.products.filter(
    (meta) => meta.product.sellStandalone !== false
  );

  if (standaloneProducts.length > MAX_ONLINE_MENU_PRODUCTS) {
    return {
      ok: false,
      error: `Tu menú tiene ${standaloneProducts.length} productos vendibles y el máximo para menú web es ${MAX_ONLINE_MENU_PRODUCTS}. Oculta algunos artículos o contáctanos para ampliar el límite.`,
      productsCount: standaloneProducts.length,
      bytes: 0,
    };
  }

  let skippedLocalImages = 0;
  const skippedLocalImageNames: string[] = [];
  const recordSkippedImage = (label: string) => {
    skippedLocalImages += 1;
    const clean = label.trim();
    if (clean && !skippedLocalImageNames.includes(clean)) {
      skippedLocalImageNames.push(clean);
    }
  };

  const storeLogoResult = sanitizeImageForPublicWeb(storeProfile.logoUrl);
  if (storeLogoResult.skipped) {
    recordSkippedImage('Logo de la tienda');
  }

  const heroBannerResult = sanitizeImageForPublicWeb(
    config.heroBannerUrl,
    MAX_INLINE_BANNER_DATA_URI_BYTES
  );
  if (heroBannerResult.skipped) {
    recordSkippedImage('Foto de portada');
  }

  const normalizedPromo = mergeOnlineMenuFeaturedPromo(config.featuredPromo);
  const promoImageResult = sanitizeImageForPublicWeb(
    normalizedPromo.imageUrl,
    MAX_INLINE_BANNER_DATA_URI_BYTES
  );
  if (promoImageResult.skipped) {
    recordSkippedImage('Imagen de promoción');
  }

  const categories: OnlineMenuCategory[] = [...catalog.categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => {
      const img = sanitizeImageForPublicWeb(cat.imageUrl);
      if (img.skipped) {
        recordSkippedImage(`Categoría ${cat.name}`);
      }
      return {
        id: cat.id,
        name: cat.name,
        color: cat.color,
        imageUrl: img.url,
        sortOrder: cat.sortOrder,
      };
    });

  const variantsByProductId = new Map<string, typeof catalog.variants>();
  for (const variant of catalog.variants) {
    const list = variantsByProductId.get(variant.productId) ?? [];
    list.push(variant);
    variantsByProductId.set(variant.productId, list);
  }

  const pmgByProductId = new Map<
    string,
    { modifierGroupId: string; sortOrder: number }[]
  >();
  for (const link of catalog.productModifierGroups) {
    const list = pmgByProductId.get(link.productId) ?? [];
    list.push({ modifierGroupId: link.modifierGroupId, sortOrder: link.sortOrder });
    pmgByProductId.set(link.productId, list);
  }

  const referencedGroupIds = new Set<string>();

  const products: OnlineMenuProduct[] = standaloneProducts.map((meta) => {
    const img = sanitizeImageForPublicWeb(meta.imageUrl);
    if (img.skipped) {
      recordSkippedImage(meta.product.name);
    }

    const rawVariants = variantsByProductId.get(meta.product.id) ?? [];
    const resolvedVariants = rawVariants.map((variant) => {
      const resolved = resolveVariantConfig(
        variant,
        catalog.overrides,
        catalog.storeId,
        null
      );
      return {
        variant: {
          id: variant.id,
          name: buildVariantLabel(variant.option1Value, variant.option2Value),
          priceCents: resolved.priceCents,
          isDefault: variant.isDefault,
        },
        isAvailable: resolved.isAvailable,
      };
    });

    const isAvailable =
      resolvedVariants.length > 0
        ? resolvedVariants.some((entry) => entry.isAvailable)
        : true;

    const links = [...(pmgByProductId.get(meta.product.id) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    const modifierGroupIds: string[] = [];
    const seenGroups = new Set<string>();
    for (const link of links) {
      if (!seenGroups.has(link.modifierGroupId)) {
        seenGroups.add(link.modifierGroupId);
        modifierGroupIds.push(link.modifierGroupId);
        referencedGroupIds.add(link.modifierGroupId);
      }
    }

    const maybeDescription = (
      meta.product as { description?: string | null }
    ).description;

    return {
      id: meta.product.id,
      categoryId: meta.product.categoryId,
      name: meta.product.name,
      description:
        typeof maybeDescription === 'string' && maybeDescription.trim().length > 0
          ? maybeDescription.trim()
          : null,
      productType: meta.product.productType,
      imageUrl: img.url,
      tileColor: meta.tileColor,
      variants: resolvedVariants.map((entry) => entry.variant),
      modifierGroupIds,
      isAvailable,
    };
  });

  // Include transitively triggered modifier groups so nested choices remain valid
  const modifiersByGroupId = new Map<string, typeof catalog.modifiers>();
  for (const mod of catalog.modifiers) {
    if (mod.isAvailable === false) continue;
    const list = modifiersByGroupId.get(mod.groupId) ?? [];
    list.push(mod);
    modifiersByGroupId.set(mod.groupId, list);
  }

  const queue = [...referencedGroupIds];
  while (queue.length > 0) {
    const groupId = queue.shift()!;
    const mods = modifiersByGroupId.get(groupId) ?? [];
    for (const mod of mods) {
      if (mod.triggersGroupId && !referencedGroupIds.has(mod.triggersGroupId)) {
        referencedGroupIds.add(mod.triggersGroupId);
        queue.push(mod.triggersGroupId);
      }
    }
  }

  const modifierGroups: OnlineMenuModifierGroup[] = [...catalog.modifierGroups]
    .filter((grp) => referencedGroupIds.has(grp.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((grp) => {
      const options: OnlineMenuModifierOption[] = [
        ...(modifiersByGroupId.get(grp.id) ?? []),
      ]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((mod) => {
          const modImg = sanitizeImageForPublicWeb(mod.imageUrl);
          return {
            id: mod.id,
            name: mod.name,
            priceDeltaCents: mod.priceDeltaCents,
            triggersGroupId: mod.triggersGroupId ?? null,
            iconName: mod.iconName ?? null,
            imageUrl: modImg.url,
            isAllergy: Boolean(mod.isAllergy),
            isDefault: Boolean(mod.isDefault),
          };
        });

      return {
        id: grp.id,
        name: grp.name,
        minSelect: grp.minSelect,
        maxSelect: grp.maxSelect,
        isRequired: grp.isRequired,
        options,
      };
    });

  const diningOptions: OnlineMenuDiningOption[] = [...catalog.diningOptions]
    .filter(
      (opt) =>
        opt.isActive !== false &&
        (config.allowDeliveryOrders || opt.code !== 'DELIVERY')
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((opt) => ({
      id: opt.id,
      name: opt.name,
      code: opt.code,
    }));

  const snapshot: OnlineMenuSnapshot = {
    protocol: ONLINE_MENU_PROTOCOL,
    slug,
    publishedAt,
    store: {
      name: storeProfile.organizationName.trim() || catalog.organizationName,
      branchName: storeProfile.storeName.trim() || catalog.storeName,
      logoUrl: storeLogoResult.url,
      heroBannerUrl: heroBannerResult.url,
      address: storeProfile.address.trim(),
      phone: storeProfile.phone.trim(),
      whatsappPhone: sanitizeWhatsappPhone(config.whatsappPhone),
      businessHours: config.businessHours.trim(),
      googleReviewsUrl: config.googleReviewsUrl.trim(),
      instagramUrl: normalizeSocialUrl(config.instagramUrl, 'instagram'),
      facebookUrl: normalizeSocialUrl(config.facebookUrl, 'facebook'),
      tiktokUrl: normalizeSocialUrl(config.tiktokUrl, 'tiktok'),
      enableWhatsappCart: Boolean(config.enableWhatsappCart),
      allowDeliveryOrders: Boolean(config.allowDeliveryOrders),
      allowTableWhatsappOrders: Boolean(config.allowTableWhatsappOrders),
      themePreset: normalizeOnlineMenuThemePreset(config.themePreset),
      layoutMode: normalizeOnlineMenuLayoutMode(config.layoutMode),
      customPrimaryColor: sanitizeOptionalHexColor(config.customPrimaryColor),
      promoBannerText: (config.promoBannerText ?? '').trim().slice(0, 160),
      featuredPromo:
        normalizedPromo.enabled && normalizedPromo.productId
          ? {
              ...normalizedPromo,
              imageUrl: promoImageResult.url,
            }
          : null,
    },
    categories,
    products,
    modifierGroups,
    diningOptions,
  };

  const json = JSON.stringify(snapshot);
  const bytes = utf8ByteLength(json);

  if (bytes > MAX_ONLINE_MENU_BYTES) {
    const sizeKb = Math.ceil(bytes / 1024);
    const maxKb = Math.floor(MAX_ONLINE_MENU_BYTES / 1000);
    return {
      ok: false,
      error: `El menú generado pesa ${sizeKb} KB y supera el límite de ${maxKb} KB. Reduce imágenes incrustadas o utiliza enlaces https://.`,
      productsCount: products.length,
      bytes,
    };
  }

  return {
    ok: true,
    snapshot,
    json,
    bytes,
    productsCount: products.length,
    skippedLocalImages,
    skippedLocalImageNames,
  };
}

export function buildWhatsappOrderMessage(
  params: BuildWhatsappOrderMessageParams
): string {
  const lines: string[] = [];
  const storeLabel = params.storeName.trim() || 'Pedido';
  lines.push(`Hola, quiero hacer un pedido en *${storeLabel}*:`);

  const metaParts: string[] = [];
  if (params.diningOptionName?.trim()) {
    metaParts.push(`Tipo: ${params.diningOptionName.trim()}`);
  }
  if (params.tableName?.trim()) {
    metaParts.push(`Mesa: ${params.tableName.trim()}`);
  }
  if (params.customerName?.trim()) {
    metaParts.push(`Nombre: ${params.customerName.trim()}`);
  }
  if (params.deliveryAddress?.trim()) {
    metaParts.push(`Dirección: ${params.deliveryAddress.trim()}`);
  }

  if (metaParts.length > 0) {
    lines.push('');
    for (const part of metaParts) {
      lines.push(part);
    }
  }

  if (params.items.length > 0) {
    lines.push('');
    for (const item of params.items) {
      const qty = Math.max(1, Math.trunc(item.quantity));
      const variantText =
        item.variantName && item.variantName.trim() && item.variantName !== 'Estándar'
          ? ` (${item.variantName.trim()})`
          : '';
      const lineTotalCents = qty * Math.trunc(item.unitPriceCents);
      lines.push(
        `• ${qty}x ${item.name.trim()}${variantText} — ${formatCurrencyCents(lineTotalCents)}`
      );
      if (item.modifiers && item.modifiers.length > 0) {
        const cleanMods = item.modifiers
          .map((m) => m.trim())
          .filter((m) => m.length > 0);
        if (cleanMods.length > 0) {
          lines.push(`  + ${cleanMods.join(', ')}`);
        }
      }
      if (item.notes?.trim()) {
        lines.push(`  Nota: ${item.notes.trim()}`);
      }
    }
  }

  if (params.notes?.trim()) {
    lines.push('');
    lines.push(`Notas generales: ${params.notes.trim()}`);
  }

  lines.push('');
  lines.push(`*Total estimado: ${formatCurrencyCents(params.totalCents)}*`);

  return lines.join('\n');
}

export function buildWhatsappOrderUrl(phone: string, message: string): string {
  const digits = sanitizeWhatsappPhone(phone);
  const encodedMessage = encodeURIComponent(message);
  if (!digits) {
    return `https://wa.me/?text=${encodedMessage}`;
  }
  return `https://wa.me/${digits}?text=${encodedMessage}`;
}
