import type { ReceiptQrMode, StoreProfile } from '@/data/repository';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import { formatCurrencyCents } from '@/utils/format';

export const ONLINE_MENU_PROTOCOL = 'COCINA_WEB_MENU_V1' as const;
export const MAX_ONLINE_MENU_PRODUCTS = 120;
export const MAX_ONLINE_MENU_BYTES = 500_000;
export const MAX_INLINE_DATA_URI_BYTES = 45_000;
export const MAX_INLINE_BANNER_DATA_URI_BYTES = 120_000;
export const MAX_CLOUD_MEDIA_BYTES = 1_200_000;
const ESTIMATED_CLOUD_MEDIA_URL_BYTES = 100;

export type OnlineMenuMediaKind =
  | 'banner'
  | 'logo'
  | 'promo'
  | 'product'
  | 'category'
  | 'modifier';

export interface OnlineMenuInlineMediaEntry {
  overrideKey: string;
  kind: OnlineMenuMediaKind;
  assetId?: string;
  dataUri: string;
  label: string;
}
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
export type OnlineMenuBorderRadiusPreset = 'SHARP' | 'ROUNDED' | 'PILL';
export type OnlineMenuCardStyle = 'ELEVATED' | 'OUTLINED' | 'SOFT';

export interface OnlineMenuThemeCustom {
  primaryColor?: string | null;
  accentColor?: string | null;
  bgColor?: string | null;
  surfaceColor?: string | null;
  borderRadiusPreset?: OnlineMenuBorderRadiusPreset;
  cardStyle?: OnlineMenuCardStyle;
}

export function normalizeOnlineMenuBorderRadiusPreset(
  raw?: string | null
): OnlineMenuBorderRadiusPreset {
  if (raw === 'SHARP' || raw === 'PILL') return raw;
  return 'ROUNDED';
}

export function normalizeOnlineMenuCardStyle(
  raw?: string | null
): OnlineMenuCardStyle {
  if (raw === 'OUTLINED' || raw === 'SOFT') return raw;
  return 'ELEVATED';
}

export function isHexColorDark(hex: string | null | undefined): boolean {
  if (typeof hex !== 'string') return false;
  const clean = hex.trim().replace(/^#/, '');
  let full = clean;
  if (full.length === 3) {
    full = full[0] + full[0] + full[1] + full[1] + full[2] + full[2];
  }
  if (!/^[0-9a-f]{6}$/i.test(full)) return false;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const perceived = (r * 299 + g * 587 + b * 114) / 1000;
  return perceived < 145;
}

export function mergeOnlineMenuThemeCustom(
  partial?: Partial<OnlineMenuThemeCustom> | null
): OnlineMenuThemeCustom | null {
  if (!partial) return null;
  const primaryColor = sanitizeOptionalHexColor(partial.primaryColor);
  const accentColor = sanitizeOptionalHexColor(partial.accentColor);
  const bgColor = sanitizeOptionalHexColor(partial.bgColor);
  const surfaceColor = sanitizeOptionalHexColor(partial.surfaceColor);
  const borderRadiusPreset = normalizeOnlineMenuBorderRadiusPreset(
    partial.borderRadiusPreset
  );
  const cardStyle = normalizeOnlineMenuCardStyle(partial.cardStyle);

  const hasCustomValues =
    Boolean(primaryColor) ||
    Boolean(accentColor) ||
    Boolean(bgColor) ||
    Boolean(surfaceColor) ||
    borderRadiusPreset !== 'ROUNDED' ||
    cardStyle !== 'ELEVATED';

  if (!hasCustomValues) return null;

  return {
    ...(primaryColor ? { primaryColor } : {}),
    ...(accentColor ? { accentColor } : {}),
    ...(bgColor ? { bgColor } : {}),
    ...(surfaceColor ? { surfaceColor } : {}),
    borderRadiusPreset,
    cardStyle,
  };
}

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

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export const WEEKDAY_ORDER: readonly {
  key: WeekdayKey;
  shortLabel: string;
  label: string;
}[] = [
  { key: 'mon', shortLabel: 'Lun', label: 'Lunes' },
  { key: 'tue', shortLabel: 'Mar', label: 'Martes' },
  { key: 'wed', shortLabel: 'Mié', label: 'Miércoles' },
  { key: 'thu', shortLabel: 'Jue', label: 'Jueves' },
  { key: 'fri', shortLabel: 'Vie', label: 'Viernes' },
  { key: 'sat', shortLabel: 'Sáb', label: 'Sábado' },
  { key: 'sun', shortLabel: 'Dom', label: 'Domingo' },
] as const;

export const STORE_TIMEZONE_OPTIONS: readonly {
  id: string;
  label: string;
}[] = [
  { id: 'America/Hermosillo', label: 'Sonora (Hermosillo)' },
  { id: 'America/Mexico_City', label: 'Centro MX (CDMX)' },
  { id: 'America/Tijuana', label: 'Noroeste (Tijuana)' },
  { id: 'America/Mazatlan', label: 'Pacífico (Sinaloa/BCS)' },
  { id: 'America/Cancun', label: 'Sureste (Cancún)' },
  { id: 'America/Bogota', label: 'Colombia (Bogotá)' },
  { id: 'America/Lima', label: 'Perú (Lima)' },
  { id: 'America/Santiago', label: 'Chile (Santiago)' },
  { id: 'America/Argentina/Buenos_Aires', label: 'Argentina (Bs. As.)' },
  { id: 'America/Los_Angeles', label: 'EE. UU. Pacífico' },
  { id: 'America/Chicago', label: 'EE. UU. Centro' },
  { id: 'Europe/Madrid', label: 'España (Madrid)' },
] as const;

export const ESTIMATED_WAIT_PRESETS: readonly string[] = [
  '15–25 min',
  '20–30 min',
  '25–40 min',
  '35–50 min',
  '45–60 min',
] as const;

export function formatTime24To12(hhmm: string): string {
  const match = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!match) return hhmm;
  const h = Number.parseInt(match[1], 10);
  const m = match[2];
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export const STRICT_TIME_SLOTS: readonly { value: string; label: string }[] =
  Array.from({ length: 48 }, (_, idx) => {
    const h = Math.floor(idx / 2);
    const m = idx % 2 === 0 ? '00' : '30';
    const value = `${String(h).padStart(2, '0')}:${m}`;
    return { value, label: formatTime24To12(value) };
  });

export interface OnlineMenuDaySchedule {
  open: boolean;
  from: string;
  to: string;
}

export interface OnlineMenuSchedule {
  enabled: boolean;
  timezone: string;
  isOpen: boolean;
  estimatedWaitMinutes: string;
  allowScheduledOrders: boolean;
  days: Record<WeekdayKey, OnlineMenuDaySchedule>;
}

export interface OnlineMenuDeliveryZone {
  id: string;
  name: string;
  feeCents: number;
}

export interface OnlineMenuBankTransferInfo {
  enabled: boolean;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
}

export type OnlineMenuDiscountType =
  | 'PERCENT'
  | 'FIXED_CENTS'
  | 'FREE_DELIVERY'
  | 'FREE_ITEM';

export interface OnlineMenuCoupon {
  id: string;
  code: string;
  label: string;
  type: OnlineMenuDiscountType;
  value: number;
  minOrderCents: number;
  active: boolean;
}

export interface OnlineMenuWheelPrize {
  id: string;
  label: string;
  type: OnlineMenuDiscountType | 'NONE';
  value: number;
  color: string;
  weight: number;
}

export interface OnlineMenuPromoWheelConfig {
  enabled: boolean;
  title: string;
  minOrderCents: number;
  cooldownDays: number;
  prizes: OnlineMenuWheelPrize[];
}

const STRICT_HHMM_REGEX = /^([01]\d|2[0-3]):(00|30)$/;

export const DEFAULT_ONLINE_MENU_SCHEDULE: OnlineMenuSchedule = {
  enabled: false,
  timezone: 'America/Hermosillo',
  isOpen: true,
  estimatedWaitMinutes: '25–40 min',
  allowScheduledOrders: true,
  days: {
    mon: { open: true, from: '12:00', to: '23:00' },
    tue: { open: true, from: '12:00', to: '23:00' },
    wed: { open: true, from: '12:00', to: '23:00' },
    thu: { open: true, from: '12:00', to: '23:00' },
    fri: { open: true, from: '12:00', to: '23:30' },
    sat: { open: true, from: '12:00', to: '23:30' },
    sun: { open: true, from: '12:00', to: '23:00' },
  },
};

export const DEFAULT_ONLINE_MENU_BANK_TRANSFER: OnlineMenuBankTransferInfo = {
  enabled: false,
  bankName: '',
  accountHolder: '',
  accountNumber: '',
};

export const DEFAULT_PROMO_WHEEL_PRIZES: readonly OnlineMenuWheelPrize[] = [
  { id: 'wp-1', label: '10% OFF', type: 'PERCENT', value: 10, color: '#EA580C', weight: 20 },
  { id: 'wp-2', label: 'Envío gratis', type: 'FREE_DELIVERY', value: 0, color: '#16A34A', weight: 20 },
  { id: 'wp-3', label: '5% OFF', type: 'PERCENT', value: 5, color: '#0F4C5C', weight: 25 },
  { id: 'wp-4', label: '$15 OFF', type: 'FIXED_CENTS', value: 1500, color: '#D97706', weight: 15 },
  { id: 'wp-5', label: 'Agua gratis', type: 'FREE_ITEM', value: 0, color: '#2563EB', weight: 10 },
  { id: 'wp-6', label: '¡Casi! Intenta luego', type: 'NONE', value: 0, color: '#64748B', weight: 10 },
] as const;

export const DEFAULT_ONLINE_MENU_PROMO_WHEEL: OnlineMenuPromoWheelConfig = {
  enabled: false,
  title: '¡Gira y gana un beneficio!',
  minOrderCents: 15000,
  cooldownDays: 7,
  prizes: DEFAULT_PROMO_WHEEL_PRIZES.map((p) => ({ ...p })),
};

export function sanitizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
}

export function mergeOnlineMenuCoupons(
  raw?: readonly OnlineMenuCoupon[] | null
): OnlineMenuCoupon[] {
  if (!Array.isArray(raw)) return [];
  const seenCodes = new Set<string>();
  const result: OnlineMenuCoupon[] = [];
  for (let i = 0; i < raw.length && result.length < 20; i += 1) {
    const item = raw[i];
    const code = sanitizeCouponCode(item?.code ?? '');
    if (!code || seenCodes.has(code)) continue;
    seenCodes.add(code);
    const type: OnlineMenuDiscountType =
      item.type === 'PERCENT' ||
      item.type === 'FIXED_CENTS' ||
      item.type === 'FREE_DELIVERY' ||
      item.type === 'FREE_ITEM'
        ? item.type
        : 'PERCENT';
    const rawVal = typeof item.value === 'number' && Number.isFinite(item.value) ? item.value : 0;
    const value =
      type === 'PERCENT'
        ? Math.max(1, Math.min(80, Math.round(rawVal)))
        : type === 'FIXED_CENTS'
          ? Math.max(100, Math.round(rawVal))
          : 0;
    const minOrderCents =
      typeof item.minOrderCents === 'number' &&
      Number.isFinite(item.minOrderCents) &&
      item.minOrderCents > 0
        ? Math.round(item.minOrderCents)
        : 0;
    const label =
      typeof item.label === 'string' && item.label.trim().length > 0
        ? item.label.trim().slice(0, 50)
        : type === 'PERCENT'
          ? `${value}% de descuento`
          : type === 'FIXED_CENTS'
            ? `$${(value / 100).toFixed(0)} de descuento`
            : type === 'FREE_DELIVERY'
              ? 'Envío gratis'
              : 'Cortesía gratis';
    result.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `cp-${i + 1}`,
      code,
      label,
      type,
      value,
      minOrderCents,
      active: item.active !== false,
    });
  }
  return result;
}

export function mergeOnlineMenuPromoWheel(
  partial?: Partial<OnlineMenuPromoWheelConfig> | null
): OnlineMenuPromoWheelConfig {
  if (!partial) {
    return {
      ...DEFAULT_ONLINE_MENU_PROMO_WHEEL,
      prizes: DEFAULT_PROMO_WHEEL_PRIZES.map((p) => ({ ...p })),
    };
  }
  const rawPrizes = Array.isArray(partial.prizes) && partial.prizes.length >= 2
    ? partial.prizes
    : DEFAULT_PROMO_WHEEL_PRIZES;
  const prizes: OnlineMenuWheelPrize[] = rawPrizes.slice(0, 8).map((p, idx) => {
    const type: OnlineMenuWheelPrize['type'] =
      p.type === 'PERCENT' ||
      p.type === 'FIXED_CENTS' ||
      p.type === 'FREE_DELIVERY' ||
      p.type === 'FREE_ITEM' ||
      p.type === 'NONE'
        ? p.type
        : 'NONE';
    const rawVal = typeof p.value === 'number' && Number.isFinite(p.value) ? p.value : 0;
    const value =
      type === 'PERCENT'
        ? Math.max(1, Math.min(50, Math.round(rawVal)))
        : type === 'FIXED_CENTS'
          ? Math.max(100, Math.round(rawVal))
          : 0;
    const color =
      typeof p.color === 'string' && /^#[0-9a-f]{3,6}$/i.test(p.color.trim())
        ? p.color.trim()
        : DEFAULT_PROMO_WHEEL_PRIZES[idx % DEFAULT_PROMO_WHEEL_PRIZES.length].color;
    return {
      id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `wp-${idx + 1}`,
      label:
        typeof p.label === 'string' && p.label.trim()
          ? p.label.trim().slice(0, 28)
          : `Premio ${idx + 1}`,
      type,
      value,
      color,
      weight:
        typeof p.weight === 'number' && Number.isFinite(p.weight) && p.weight > 0
          ? Math.min(100, Math.round(p.weight))
          : 15,
    };
  });
  return {
    enabled: Boolean(partial.enabled),
    title:
      typeof partial.title === 'string' && partial.title.trim()
        ? partial.title.trim().slice(0, 60)
        : DEFAULT_ONLINE_MENU_PROMO_WHEEL.title,
    minOrderCents:
      typeof partial.minOrderCents === 'number' &&
      Number.isFinite(partial.minOrderCents) &&
      partial.minOrderCents > 0
        ? Math.round(partial.minOrderCents)
        : 0,
    cooldownDays:
      typeof partial.cooldownDays === 'number' &&
      Number.isFinite(partial.cooldownDays) &&
      partial.cooldownDays >= 1
        ? Math.min(30, Math.round(partial.cooldownDays))
        : 7,
    prizes,
  };
}

export function sanitizeStrictTimeSlot(raw: string | null | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  return STRICT_HHMM_REGEX.test(trimmed) ? trimmed : fallback;
}

export function mergeOnlineMenuSchedule(
  partial?: Partial<OnlineMenuSchedule> | null
): OnlineMenuSchedule {
  const baseDays = DEFAULT_ONLINE_MENU_SCHEDULE.days;
  const mergedDays = {} as Record<WeekdayKey, OnlineMenuDaySchedule>;
  for (const { key } of WEEKDAY_ORDER) {
    const incoming = partial?.days?.[key];
    const fallback = baseDays[key];
    mergedDays[key] = {
      open: typeof incoming?.open === 'boolean' ? incoming.open : fallback.open,
      from: sanitizeStrictTimeSlot(incoming?.from, fallback.from),
      to: sanitizeStrictTimeSlot(incoming?.to, fallback.to),
    };
  }
  const rawTz = (partial?.timezone ?? '').trim();
  const timezone =
    rawTz.length > 0 && rawTz.includes('/')
      ? rawTz
      : DEFAULT_ONLINE_MENU_SCHEDULE.timezone;
  const rawWait = (partial?.estimatedWaitMinutes ?? '').trim();
  return {
    enabled: Boolean(partial?.enabled),
    timezone,
    isOpen: partial?.isOpen !== false,
    estimatedWaitMinutes: rawWait || DEFAULT_ONLINE_MENU_SCHEDULE.estimatedWaitMinutes,
    allowScheduledOrders: partial?.allowScheduledOrders !== false,
    days: mergedDays,
  };
}

export function formatScheduleSummary(schedule: OnlineMenuSchedule): string {
  const openDays = WEEKDAY_ORDER.filter((d) => schedule.days[d.key]?.open);
  if (openDays.length === 0) return 'Cerrado temporalmente';

  const groups: { days: typeof openDays; from: string; to: string }[] = [];
  for (const day of openDays) {
    const entry = schedule.days[day.key];
    const last = groups[groups.length - 1];
    const dayIdx = WEEKDAY_ORDER.findIndex((w) => w.key === day.key);
    const prevDayIdx = last
      ? WEEKDAY_ORDER.findIndex((w) => w.key === last.days[last.days.length - 1].key)
      : -1;
    if (last && last.from === entry.from && last.to === entry.to && dayIdx === prevDayIdx + 1) {
      last.days.push(day);
    } else {
      groups.push({ days: [day], from: entry.from, to: entry.to });
    }
  }

  return groups
    .map((g) => {
      const range =
        g.days.length === 1
          ? g.days[0].shortLabel
          : g.days.length === 2
            ? `${g.days[0].shortLabel} y ${g.days[1].shortLabel}`
            : `${g.days[0].shortLabel} a ${g.days[g.days.length - 1].shortLabel}`;
      return `${range} · ${formatTime24To12(g.from)} – ${formatTime24To12(g.to)}`;
    })
    .join(' | ');
}

export function mergeOnlineMenuDeliveryZones(
  raw?: readonly OnlineMenuDeliveryZone[] | null
): OnlineMenuDeliveryZone[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const cleaned: OnlineMenuDeliveryZone[] = [];
  for (let i = 0; i < raw.length && cleaned.length < 40; i += 1) {
    const item = raw[i];
    const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 60) : '';
    if (!name) continue;
    const feeCents =
      typeof item.feeCents === 'number' && Number.isFinite(item.feeCents) && item.feeCents >= 0
        ? Math.round(item.feeCents)
        : 0;
    const id =
      typeof item.id === 'string' && item.id.trim().length > 0 && !seenIds.has(item.id.trim())
        ? item.id.trim().slice(0, 48)
        : `zone-${i + 1}`;
    seenIds.add(id);
    cleaned.push({ id, name, feeCents });
  }
  return cleaned;
}

export function mergeOnlineMenuBankTransfer(
  partial?: Partial<OnlineMenuBankTransferInfo> | null
): OnlineMenuBankTransferInfo {
  if (!partial) return { ...DEFAULT_ONLINE_MENU_BANK_TRANSFER };
  return {
    enabled: Boolean(partial.enabled),
    bankName: typeof partial.bankName === 'string' ? partial.bankName.trim().slice(0, 60) : '',
    accountHolder:
      typeof partial.accountHolder === 'string' ? partial.accountHolder.trim().slice(0, 80) : '',
    accountNumber:
      typeof partial.accountNumber === 'string' ? partial.accountNumber.trim().slice(0, 40) : '',
  };
}

export type OnlineMenuDeliveryFeeMode =
  | 'ZONES_OR_FIXED'
  | 'CONFIRM_AT_POS'
  | 'EXTERNAL_COURIER';

export function normalizeOnlineMenuDeliveryFeeMode(
  raw?: string | null
): OnlineMenuDeliveryFeeMode {
  if (raw === 'CONFIRM_AT_POS' || raw === 'EXTERNAL_COURIER') {
    return raw;
  }
  return 'ZONES_OR_FIXED';
}

export function sanitizeOptionalCoord(
  raw: number | null | undefined,
  min: number,
  max: number
): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  if (raw < min || raw > max) return null;
  return Number(raw.toFixed(6));
}

export interface OnlineMenuCourierContact {
  id: string;
  name: string;
  phone: string;
}

export function mergeOnlineMenuCouriers(
  raw?: readonly OnlineMenuCourierContact[] | null
): OnlineMenuCourierContact[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: OnlineMenuCourierContact[] = [];
  for (let i = 0; i < raw.length && out.length < 15; i += 1) {
    const item = raw[i];
    const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 50) : '';
    const phone = sanitizeWhatsappPhone(item?.phone ?? '');
    if (!name || phone.length < 7) continue;
    if (seen.has(phone)) continue;
    seen.add(phone);
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `cour-${i + 1}`,
      name,
      phone,
    });
  }
  return out;
}

export const MAX_CART_UPSELL_PRODUCTS = 6;

export function mergeOnlineMenuCartUpsellIds(
  raw?: readonly string[] | null
): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= MAX_CART_UPSELL_PRODUCTS) break;
  }
  return out;
}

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
  themeCustom?: OnlineMenuThemeCustom | null;
  heroBannerUrl?: string | null;
  promoBannerText?: string;
  featuredPromo?: OnlineMenuFeaturedPromo;
  cartUpsellProductIds?: string[];
  schedule?: OnlineMenuSchedule;
  deliveryFeeMode?: OnlineMenuDeliveryFeeMode;
  deliveryZones?: OnlineMenuDeliveryZone[];
  freeDeliveryOverCents?: number | null;
  minDeliveryOrderCents?: number | null;
  storeLat?: number | null;
  storeLng?: number | null;
  couriers?: OnlineMenuCourierContact[];
  bankTransfer?: OnlineMenuBankTransferInfo;
  coupons?: OnlineMenuCoupon[];
  promoWheel?: OnlineMenuPromoWheelConfig;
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
  themeCustom?: OnlineMenuThemeCustom | null;
  promoBannerText: string;
  featuredPromo: OnlineMenuFeaturedPromo | null;
  cartUpsellProductIds?: string[];
  schedule: OnlineMenuSchedule | null;
  deliveryFeeMode?: OnlineMenuDeliveryFeeMode;
  deliveryZones: OnlineMenuDeliveryZone[];
  freeDeliveryOverCents: number | null;
  minDeliveryOrderCents: number | null;
  storeLat?: number | null;
  storeLng?: number | null;
  bankTransfer: OnlineMenuBankTransferInfo | null;
  coupons: OnlineMenuCoupon[];
  promoWheel: OnlineMenuPromoWheelConfig | null;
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

export interface OnlineMenuComboSlotOption {
  id: string;
  variantId: string;
  productId: string;
  name: string;
  imageUrl: string | null;
  priceDeltaCents: number;
  isDefault: boolean;
  modifierGroupIds: string[];
}

export interface OnlineMenuComboSlot {
  id: string;
  name: string;
  requiredQty: number;
  allowGroupIdentical: boolean;
  options: OnlineMenuComboSlotOption[];
}

export interface OnlineMenuProduct {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  productType: 'SINGLE' | 'COMBO';
  imageUrl: string | null;
  galleryUrls?: string[];
  tileColor: string;
  variants: OnlineMenuProductVariant[];
  modifierGroupIds: string[];
  comboSlots?: OnlineMenuComboSlot[];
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

const UPLOADABLE_INLINE_IMAGE_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i;

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

function estimateBase64DecodedBytes(base64Payload: string): number {
  const padding = base64Payload.endsWith('==')
    ? 2
    : base64Payload.endsWith('=')
      ? 1
      : 0;
  return Math.max(0, Math.floor((base64Payload.length * 3) / 4) - padding);
}

function extractUploadableInlineDataUri(
  rawUrl: string | null | undefined
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const match = trimmed.match(UPLOADABLE_INLINE_IMAGE_REGEX);
  if (!match) return null;
  const decodedBytes = estimateBase64DecodedBytes(match[2]);
  if (decodedBytes === 0 || decodedBytes > MAX_CLOUD_MEDIA_BYTES) {
    return null;
  }
  return trimmed;
}

function sanitizeMediaAssetId(rawId: string): string {
  const cleaned = rawId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 64);
  return cleaned.length > 0 ? cleaned : 'item';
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

export const RESERVED_MENU_SLUGS = new Set([
  'admin',
  'api',
  'app',
  'assets',
  'cdn',
  'demo',
  'health',
  'mail',
  'menu',
  'static',
  'support',
  'www',
]);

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

export type MenuSlugValidationReason = 'INVALID_SLUG' | 'RESERVED';

export function validateMenuSlug(raw: string): {
  ok: boolean;
  slug: string;
  reason?: MenuSlugValidationReason;
} {
  const slug = sanitizeMenuSlug(raw);
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(slug)) {
    return { ok: false, slug, reason: 'INVALID_SLUG' };
  }
  if (RESERVED_MENU_SLUGS.has(slug)) {
    return { ok: false, slug, reason: 'RESERVED' };
  }
  return { ok: true, slug };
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
    themeCustom: null,
    heroBannerUrl: null,
    promoBannerText: '',
    featuredPromo: { ...DEFAULT_ONLINE_MENU_FEATURED_PROMO },
    cartUpsellProductIds: [],
    schedule: mergeOnlineMenuSchedule(null),
    deliveryZones: [],
    freeDeliveryOverCents: null,
    minDeliveryOrderCents: null,
    bankTransfer: { ...DEFAULT_ONLINE_MENU_BANK_TRANSFER },
    coupons: [],
    promoWheel: mergeOnlineMenuPromoWheel(null),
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
    themeCustom: mergeOnlineMenuThemeCustom(partial.themeCustom),
    heroBannerUrl:
      typeof partial.heroBannerUrl === 'string' && partial.heroBannerUrl.trim().length > 0
        ? partial.heroBannerUrl.trim()
        : null,
    promoBannerText:
      typeof partial.promoBannerText === 'string'
        ? partial.promoBannerText.slice(0, 160)
        : defaults.promoBannerText ?? '',
    featuredPromo: mergeOnlineMenuFeaturedPromo(partial.featuredPromo),
    cartUpsellProductIds: mergeOnlineMenuCartUpsellIds(partial.cartUpsellProductIds),
    schedule: mergeOnlineMenuSchedule(partial.schedule),
    deliveryZones: mergeOnlineMenuDeliveryZones(partial.deliveryZones),
    freeDeliveryOverCents:
      typeof partial.freeDeliveryOverCents === 'number' &&
      Number.isFinite(partial.freeDeliveryOverCents) &&
      partial.freeDeliveryOverCents > 0
        ? Math.round(partial.freeDeliveryOverCents)
        : null,
    minDeliveryOrderCents:
      typeof partial.minDeliveryOrderCents === 'number' &&
      Number.isFinite(partial.minDeliveryOrderCents) &&
      partial.minDeliveryOrderCents > 0
        ? Math.round(partial.minDeliveryOrderCents)
        : null,
    bankTransfer: mergeOnlineMenuBankTransfer(partial.bankTransfer),
    coupons: mergeOnlineMenuCoupons(partial.coupons),
    promoWheel: mergeOnlineMenuPromoWheel(partial.promoWheel),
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
        params.store.phone ||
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

export function isSubdomainMenuModeEnabled(): boolean {
  const flag = (process.env.EXPO_PUBLIC_ONLINE_MENU_SUBDOMAIN_MODE ?? '')
    .trim()
    .toLowerCase();
  return flag === 'true' || flag === '1';
}

export function buildPublicMenuUrl(
  baseUrl: string,
  slug: string,
  tableName?: string | null,
  useSubdomain: boolean = isSubdomainMenuModeEnabled()
): string {
  const cleanBase = (baseUrl.trim() || DEFAULT_ONLINE_MENU_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const cleanSlug = sanitizeMenuSlug(slug);
  let basePath = cleanSlug ? `${cleanBase}/${cleanSlug}` : cleanBase;

  if (useSubdomain && cleanSlug) {
    const match = cleanBase.match(/^(https?:\/\/)([^/]+)$/i);
    if (match) {
      const protocol = match[1];
      const host = match[2].toLowerCase().replace(/^www\./, '');
      const isWorkersOrLocal =
        host.endsWith('.workers.dev') ||
        host.startsWith('localhost') ||
        host.startsWith('127.0.0.1') ||
        /^\d+\.\d+\.\d+\.\d+/.test(host);
      if (!isWorkersOrLocal) {
        basePath = `${protocol}${cleanSlug}.${host}`;
      }
    }
  }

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

function resolveReferencedModifierGroups(
  catalog: TaqueriaCatalogSnapshot,
  standaloneProducts: readonly TaqueriaCatalogSnapshot['products'][number][]
): {
  referencedGroupIds: Set<string>;
  pmgByProductId: Map<string, { modifierGroupId: string; sortOrder: number }[]>;
  effectiveGroupIdsByProductId: Map<string, string[]>;
  modifiersByGroupId: Map<string, TaqueriaCatalogSnapshot['modifiers']>;
} {
  const pmgByProductId = new Map<
    string,
    { modifierGroupId: string; sortOrder: number }[]
  >();
  for (const link of catalog.productModifierGroups) {
    const list = pmgByProductId.get(link.productId) ?? [];
    list.push({ modifierGroupId: link.modifierGroupId, sortOrder: link.sortOrder });
    pmgByProductId.set(link.productId, list);
  }

  const productIdByVariantId = new Map<string, string>();
  for (const variant of catalog.variants) {
    productIdByVariantId.set(variant.id, variant.productId);
  }

  const slotsByComboId = new Map<string, typeof catalog.comboSlots>();
  for (const slot of catalog.comboSlots ?? []) {
    const list = slotsByComboId.get(slot.comboProductId) ?? [];
    list.push(slot);
    slotsByComboId.set(slot.comboProductId, list);
  }

  const optionsBySlotId = new Map<string, typeof catalog.comboSlotOptions>();
  for (const opt of catalog.comboSlotOptions ?? []) {
    const list = optionsBySlotId.get(opt.slotId) ?? [];
    list.push(opt);
    optionsBySlotId.set(opt.slotId, list);
  }

  const effectiveGroupIdsByProductId = new Map<string, string[]>();
  const referencedGroupIds = new Set<string>();

  for (const meta of standaloneProducts) {
    const orderedGroupIds: string[] = [];
    const seen = new Set<string>();
    const appendLinks = (productId: string) => {
      const links = [...(pmgByProductId.get(productId) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      for (const link of links) {
        if (!seen.has(link.modifierGroupId)) {
          seen.add(link.modifierGroupId);
          orderedGroupIds.push(link.modifierGroupId);
          referencedGroupIds.add(link.modifierGroupId);
        }
      }
    };

    appendLinks(meta.product.id);

    if (meta.product.productType === 'COMBO') {
      const comboSlots = [...(slotsByComboId.get(meta.product.id) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      for (const slot of comboSlots) {
        const slotOptions = [...(optionsBySlotId.get(slot.id) ?? [])].sort(
          (a, b) => a.sortOrder - b.sortOrder
        );
        for (const opt of slotOptions) {
          const childProductId = productIdByVariantId.get(opt.variantId);
          if (childProductId) {
            appendLinks(childProductId);
          }
        }
      }
    }

    effectiveGroupIdsByProductId.set(meta.product.id, orderedGroupIds);
  }

  const modifiersByGroupId = new Map<string, TaqueriaCatalogSnapshot['modifiers']>();
  for (const mod of catalog.modifiers) {
    if (mod.isAvailable === false) continue;
    const list = modifiersByGroupId.get(mod.groupId) ?? [];
    list.push(mod);
    modifiersByGroupId.set(mod.groupId, list);
  }

  // Include transitively triggered modifier groups so nested choices remain valid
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

  return {
    referencedGroupIds,
    pmgByProductId,
    effectiveGroupIdsByProductId,
    modifiersByGroupId,
  };
}

export function collectOnlineMenuInlineMedia(params: {
  catalog: TaqueriaCatalogSnapshot;
  storeProfile: StoreProfile;
  config: OnlineMenuConfig;
}): OnlineMenuInlineMediaEntry[] {
  const { catalog, storeProfile, config } = params;
  const entries: OnlineMenuInlineMediaEntry[] = [];
  const seenKeys = new Set<string>();

  const pushIfUploadable = (
    overrideKey: string,
    kind: OnlineMenuMediaKind,
    rawUrl: string | null | undefined,
    label: string,
    assetId?: string
  ) => {
    if (seenKeys.has(overrideKey)) return;
    const dataUri = extractUploadableInlineDataUri(rawUrl);
    if (!dataUri) return;
    seenKeys.add(overrideKey);
    entries.push({
      overrideKey,
      kind,
      ...(assetId ? { assetId } : {}),
      dataUri,
      label,
    });
  };

  pushIfUploadable('logo', 'logo', storeProfile.logoUrl, 'Logo de la tienda');
  pushIfUploadable('banner', 'banner', config.heroBannerUrl, 'Foto de portada');

  const normalizedPromo = mergeOnlineMenuFeaturedPromo(config.featuredPromo);
  if (normalizedPromo.enabled && normalizedPromo.productId) {
    pushIfUploadable(
      'promo',
      'promo',
      normalizedPromo.imageUrl,
      'Imagen de promoción'
    );
  }

  const sortedCategories = [...catalog.categories].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
  for (const cat of sortedCategories) {
    pushIfUploadable(
      `category:${cat.id}`,
      'category',
      cat.imageUrl,
      `Categoría ${cat.name}`,
      sanitizeMediaAssetId(cat.id)
    );
  }

  const standaloneProducts = catalog.products.filter(
    (meta) => meta.product.sellStandalone !== false
  );
  const productMetaById = new Map(
    catalog.products.map((meta) => [meta.product.id, meta])
  );
  const variantById = new Map(catalog.variants.map((v) => [v.id, v]));

  for (const meta of standaloneProducts) {
    pushIfUploadable(
      `product:${meta.product.id}`,
      'product',
      meta.imageUrl,
      meta.product.name,
      sanitizeMediaAssetId(meta.product.id)
    );
    if (Array.isArray(meta.galleryUrls)) {
      meta.galleryUrls.slice(0, 5).forEach((gUrl, idx) => {
        pushIfUploadable(
          `product:${meta.product.id}:g${idx}`,
          'product',
          gUrl,
          `${meta.product.name} (foto ${idx + 2})`,
          sanitizeMediaAssetId(`${meta.product.id}-g${idx + 1}`)
        );
      });
    }
    if (meta.product.productType === 'COMBO') {
      const slots = (catalog.comboSlots ?? []).filter(
        (s) => s.comboProductId === meta.product.id
      );
      for (const slot of slots) {
        const opts = (catalog.comboSlotOptions ?? []).filter(
          (o) => o.slotId === slot.id
        );
        for (const opt of opts) {
          const childVariant = variantById.get(opt.variantId);
          const childMeta = childVariant
            ? productMetaById.get(childVariant.productId)
            : undefined;
          if (childMeta) {
            pushIfUploadable(
              `product:${childMeta.product.id}`,
              'product',
              childMeta.imageUrl,
              childMeta.product.name,
              sanitizeMediaAssetId(childMeta.product.id)
            );
          }
        }
      }
    }
  }

  const { referencedGroupIds, modifiersByGroupId } =
    resolveReferencedModifierGroups(catalog, standaloneProducts);

  const sortedGroups = [...catalog.modifierGroups]
    .filter((grp) => referencedGroupIds.has(grp.id))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const grp of sortedGroups) {
    const sortedMods = [...(modifiersByGroupId.get(grp.id) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    for (const mod of sortedMods) {
      pushIfUploadable(
        `modifier:${mod.id}`,
        'modifier',
        mod.imageUrl,
        `Modificador ${mod.name}`,
        sanitizeMediaAssetId(mod.id)
      );
    }
  }

  return entries;
}

export function buildOnlineMenuSnapshot(params: {
  catalog: TaqueriaCatalogSnapshot;
  storeProfile: StoreProfile;
  config: OnlineMenuConfig;
  publishedAt?: string;
  mediaUrlOverrides?: Readonly<Record<string, string>>;
  estimateWithCloudMedia?: boolean;
}): BuildOnlineMenuSnapshotResult {
  const {
    catalog,
    storeProfile,
    config,
    mediaUrlOverrides,
    estimateWithCloudMedia = false,
  } = params;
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
  let cloudEstimatedRawBytes = 0;
  let cloudEstimatedCount = 0;

  const recordSkippedImage = (label: string) => {
    skippedLocalImages += 1;
    const clean = label.trim();
    if (clean && !skippedLocalImageNames.includes(clean)) {
      skippedLocalImageNames.push(clean);
    }
  };

  const resolveMediaUrl = (
    rawUrl: string | null | undefined,
    overrideKey: string,
    maxInlineBytes: number = MAX_INLINE_DATA_URI_BYTES,
    isSerializedInSnapshot = true
  ): { url: string | null; skipped: boolean } => {
    const override = mediaUrlOverrides?.[overrideKey];
    if (typeof override === 'string' && override.trim().length > 0) {
      return sanitizeImageForPublicWeb(override, maxInlineBytes);
    }
    if (estimateWithCloudMedia) {
      const uploadable = extractUploadableInlineDataUri(rawUrl);
      if (uploadable) {
        if (isSerializedInSnapshot) {
          cloudEstimatedRawBytes += utf8ByteLength(uploadable);
          cloudEstimatedCount += 1;
        }
        return { url: uploadable, skipped: false };
      }
    }
    return sanitizeImageForPublicWeb(rawUrl, maxInlineBytes);
  };

  const storeLogoResult = resolveMediaUrl(storeProfile.logoUrl, 'logo');
  if (storeLogoResult.skipped) {
    recordSkippedImage('Logo de la tienda');
  }

  const heroBannerResult = resolveMediaUrl(
    config.heroBannerUrl,
    'banner',
    MAX_INLINE_BANNER_DATA_URI_BYTES
  );
  if (heroBannerResult.skipped) {
    recordSkippedImage('Foto de portada');
  }

  const normalizedPromo = mergeOnlineMenuFeaturedPromo(config.featuredPromo);
  const promoIsSerialized = Boolean(
    normalizedPromo.enabled && normalizedPromo.productId
  );
  const promoImageResult = resolveMediaUrl(
    normalizedPromo.imageUrl,
    'promo',
    MAX_INLINE_BANNER_DATA_URI_BYTES,
    promoIsSerialized
  );
  if (promoImageResult.skipped) {
    recordSkippedImage('Imagen de promoción');
  }

  const categories: OnlineMenuCategory[] = [...catalog.categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => {
      const img = resolveMediaUrl(cat.imageUrl, `category:${cat.id}`);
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

  const {
    referencedGroupIds,
    pmgByProductId,
    effectiveGroupIdsByProductId,
    modifiersByGroupId,
  } = resolveReferencedModifierGroups(catalog, standaloneProducts);

  const productMetaById = new Map(
    catalog.products.map((meta) => [meta.product.id, meta])
  );
  const variantById = new Map(catalog.variants.map((v) => [v.id, v]));
  const slotsByComboId = new Map<string, typeof catalog.comboSlots>();
  for (const slot of catalog.comboSlots ?? []) {
    const list = slotsByComboId.get(slot.comboProductId) ?? [];
    list.push(slot);
    slotsByComboId.set(slot.comboProductId, list);
  }
  const optionsBySlotId = new Map<string, typeof catalog.comboSlotOptions>();
  for (const opt of catalog.comboSlotOptions ?? []) {
    const list = optionsBySlotId.get(opt.slotId) ?? [];
    list.push(opt);
    optionsBySlotId.set(opt.slotId, list);
  }

  const getDirectProductModifierGroupIds = (productId: string): string[] => {
    const links = [...(pmgByProductId.get(productId) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const link of links) {
      if (!seen.has(link.modifierGroupId)) {
        seen.add(link.modifierGroupId);
        ids.push(link.modifierGroupId);
      }
    }
    return ids;
  };

  const buildComboSlotsForProduct = (
    comboProductId: string
  ): OnlineMenuComboSlot[] => {
    const rawSlots = [...(slotsByComboId.get(comboProductId) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    const result: OnlineMenuComboSlot[] = [];

    for (const slot of rawSlots) {
      const rawOpts = [...(optionsBySlotId.get(slot.id) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      const options: OnlineMenuComboSlotOption[] = [];

      for (const opt of rawOpts) {
        const childVariant = variantById.get(opt.variantId);
        if (!childVariant) continue;
        const childMeta = productMetaById.get(childVariant.productId);
        const childProductName = childMeta?.product.name ?? 'Opción';
        const optionParts = [childVariant.option1Value, childVariant.option2Value]
          .map((p) => (p ?? '').trim())
          .filter((p) => p.length > 0 && p.toLowerCase() !== 'estándar');
        const displayName =
          optionParts.length > 0
            ? `${childProductName} (${optionParts.join(' / ')})`
            : childProductName;
        const childImg = resolveMediaUrl(
          childMeta?.imageUrl,
          `product:${childVariant.productId}`,
          MAX_INLINE_DATA_URI_BYTES,
          true
        );

        options.push({
          id: opt.id,
          variantId: opt.variantId,
          productId: childVariant.productId,
          name: displayName,
          imageUrl: childImg.url,
          priceDeltaCents: opt.priceDeltaCents,
          isDefault: Boolean(opt.isDefault),
          modifierGroupIds: getDirectProductModifierGroupIds(
            childVariant.productId
          ),
        });
      }

      if (options.length > 0) {
        result.push({
          id: slot.id,
          name: slot.name,
          requiredQty: Math.max(1, Math.trunc(slot.requiredQty)),
          allowGroupIdentical: Boolean(slot.allowGroupIdentical),
          options,
        });
      }
    }

    return result;
  };

  const products: OnlineMenuProduct[] = standaloneProducts.map((meta) => {
    const img = resolveMediaUrl(meta.imageUrl, `product:${meta.product.id}`);
    if (img.skipped) {
      recordSkippedImage(meta.product.name);
    }

    const resolvedGallery: string[] = [];
    if (Array.isArray(meta.galleryUrls)) {
      meta.galleryUrls.slice(0, 5).forEach((rawGalleryUrl, idx) => {
        const gRes = resolveMediaUrl(
          rawGalleryUrl,
          `product:${meta.product.id}:g${idx}`
        );
        if (gRes.skipped) {
          recordSkippedImage(`${meta.product.name} (galería)`);
        }
        if (
          gRes.url &&
          gRes.url !== img.url &&
          !resolvedGallery.includes(gRes.url)
        ) {
          resolvedGallery.push(gRes.url);
        }
      });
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

    const modifierGroupIds =
      effectiveGroupIdsByProductId.get(meta.product.id) ?? [];
    const comboSlots =
      meta.product.productType === 'COMBO'
        ? buildComboSlotsForProduct(meta.product.id)
        : [];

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
      ...(resolvedGallery.length > 0 ? { galleryUrls: resolvedGallery } : {}),
      tileColor: meta.tileColor,
      variants: resolvedVariants.map((entry) => entry.variant),
      modifierGroupIds,
      ...(comboSlots.length > 0 ? { comboSlots } : {}),
      isAvailable,
    };
  });

  const modifierGroups: OnlineMenuModifierGroup[] = [...catalog.modifierGroups]
    .filter((grp) => referencedGroupIds.has(grp.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((grp) => {
      const options: OnlineMenuModifierOption[] = [
        ...(modifiersByGroupId.get(grp.id) ?? []),
      ]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((mod) => {
          const modImg = resolveMediaUrl(mod.imageUrl, `modifier:${mod.id}`);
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

  const normalizedSchedule = mergeOnlineMenuSchedule(config.schedule);
  const normalizedDeliveryFeeMode = normalizeOnlineMenuDeliveryFeeMode(config.deliveryFeeMode);
  const normalizedZones = mergeOnlineMenuDeliveryZones(config.deliveryZones);
  const normalizedBank = mergeOnlineMenuBankTransfer(config.bankTransfer);
  const normalizedCoupons = mergeOnlineMenuCoupons(config.coupons).filter((c) => c.active);
  const availableProductIds = new Set(
    products.filter((p) => p.isAvailable !== false).map((p) => p.id)
  );
  const configuredCartUpsellIds = mergeOnlineMenuCartUpsellIds(
    config.cartUpsellProductIds
  ).filter((id) => availableProductIds.has(id));
  const normalizedThemeCustom = mergeOnlineMenuThemeCustom(config.themeCustom);
  const resolvedCustomPrimary =
    normalizedThemeCustom?.primaryColor ??
    sanitizeOptionalHexColor(config.customPrimaryColor);
  const storeLat = sanitizeOptionalCoord(config.storeLat, -90, 90);
  const storeLng = sanitizeOptionalCoord(config.storeLng, -180, 180);
  const computedBusinessHours = normalizedSchedule.enabled
    ? formatScheduleSummary(normalizedSchedule)
    : config.businessHours.trim();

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
      whatsappPhone: sanitizeWhatsappPhone(
        config.whatsappPhone || storeProfile.phone
      ),
      businessHours: computedBusinessHours,
      googleReviewsUrl: config.googleReviewsUrl.trim(),
      instagramUrl: normalizeSocialUrl(config.instagramUrl, 'instagram'),
      facebookUrl: normalizeSocialUrl(config.facebookUrl, 'facebook'),
      tiktokUrl: normalizeSocialUrl(config.tiktokUrl, 'tiktok'),
      enableWhatsappCart: Boolean(config.enableWhatsappCart),
      allowDeliveryOrders: Boolean(config.allowDeliveryOrders),
      allowTableWhatsappOrders: Boolean(config.allowTableWhatsappOrders),
      themePreset: normalizeOnlineMenuThemePreset(config.themePreset),
      layoutMode: normalizeOnlineMenuLayoutMode(config.layoutMode),
      customPrimaryColor: resolvedCustomPrimary,
      ...(normalizedThemeCustom ? { themeCustom: normalizedThemeCustom } : {}),
      promoBannerText: (config.promoBannerText ?? '').trim().slice(0, 160),
      featuredPromo: promoIsSerialized
        ? {
            ...normalizedPromo,
            imageUrl: promoImageResult.url,
          }
        : null,
      ...(configuredCartUpsellIds.length > 0
        ? { cartUpsellProductIds: configuredCartUpsellIds }
        : {}),
      schedule: normalizedSchedule.enabled ? normalizedSchedule : null,
      deliveryFeeMode: normalizedDeliveryFeeMode,
      deliveryZones: normalizedZones,
      freeDeliveryOverCents:
        normalizedDeliveryFeeMode !== 'EXTERNAL_COURIER' &&
        typeof config.freeDeliveryOverCents === 'number' &&
        config.freeDeliveryOverCents > 0
          ? Math.round(config.freeDeliveryOverCents)
          : null,
      minDeliveryOrderCents:
        typeof config.minDeliveryOrderCents === 'number' &&
        config.minDeliveryOrderCents > 0
          ? Math.round(config.minDeliveryOrderCents)
          : null,
      storeLat,
      storeLng,
      bankTransfer:
        normalizedBank.enabled && normalizedBank.accountNumber.length > 0
          ? normalizedBank
          : null,
      coupons: normalizedCoupons,
      // Spin wheel is intentionally paused until server-side token validation is available
      promoWheel: null,
    },
    categories,
    products,
    modifierGroups,
    diningOptions,
  };

  const json = JSON.stringify(snapshot);
  const rawBytes = utf8ByteLength(json);
  const bytes =
    estimateWithCloudMedia && cloudEstimatedCount > 0
      ? Math.max(
          0,
          rawBytes -
            cloudEstimatedRawBytes +
            cloudEstimatedCount * ESTIMATED_CLOUD_MEDIA_URL_BYTES
        )
      : rawBytes;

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
