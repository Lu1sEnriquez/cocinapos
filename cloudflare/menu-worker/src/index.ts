/**
 * CocinaPOS Online Menu Worker (V2.2)
 *
 * Handles authenticated menu snapshot publishing (R2), R2 media uploads for
 * store & catalog assets with content-hash URLs and magic-byte validation,
 * public menu reads with ETag and Cache-Control, daily publish/media rate
 * limiting (KV), and admin license management with slug uniqueness (KV).
 */

export interface Env {
  MENU_BUCKET: R2Bucket;
  LICENSES_KV: KVNamespace;
  PUBLIC_MENU_BASE_URL?: string;
  /** Optional custom root domain (e.g. "tudominio.com") to serve menus on `<slug>.<rootDomain>`. */
  MENU_ROOT_DOMAIN?: string;
  ADMIN_SECRET?: string;
  ENABLE_ADMIN_UI?: string;
}

export interface OnlineMenuStore {
  name: string;
  branchName: string;
  logoUrl?: string;
  heroBannerUrl?: string;
  address?: string;
  phone?: string;
  whatsappPhone?: string;
  businessHours?: string;
  googleReviewsUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  tiktokUrl?: string;
  enableWhatsappCart: boolean;
  allowDeliveryOrders: boolean;
  allowTableWhatsappOrders?: boolean;
  themePreset?: 'BISTRO_LIGHT' | 'TAQUERIA_WARM' | 'FRESH_BOTANICAL' | 'NOCTURNE_DARK';
  layoutMode?: 'LIST' | 'GRID';
  customPrimaryColor?: string | null;
  themeCustom?: {
    primaryColor?: string | null;
    accentColor?: string | null;
    bgColor?: string | null;
    surfaceColor?: string | null;
    borderRadiusPreset?: 'SHARP' | 'ROUNDED' | 'PILL';
    cardStyle?: 'ELEVATED' | 'OUTLINED' | 'SOFT';
  } | null;
  promoBannerText?: string;
  featuredPromo?: {
    enabled: boolean;
    productId: string | null;
    badgeText: string;
    originalPriceCents: number | null;
    imageUrl: string | null;
  } | null;
  cartUpsellProductIds?: string[];
  schedule?: {
    enabled: boolean;
    timezone: string;
    isOpen: boolean;
    estimatedWaitMinutes: string;
    allowScheduledOrders: boolean;
    days: Record<string, { open: boolean; from: string; to: string }>;
  } | null;
  deliveryFeeMode?: 'ZONES_OR_FIXED' | 'CONFIRM_AT_POS' | 'EXTERNAL_COURIER';
  deliveryZones?: { id: string; name: string; feeCents: number }[];
  freeDeliveryOverCents?: number | null;
  minDeliveryOrderCents?: number | null;
  storeLat?: number | null;
  storeLng?: number | null;
  bankTransfer?: {
    enabled: boolean;
    bankName: string;
    accountHolder: string;
    accountNumber: string;
  } | null;
  coupons?: {
    id: string;
    code: string;
    label: string;
    type: 'PERCENT' | 'FIXED_CENTS' | 'FREE_DELIVERY' | 'FREE_ITEM';
    value: number;
    minOrderCents: number;
    active: boolean;
  }[];
  promoWheel?: {
    enabled: boolean;
    title: string;
    minOrderCents: number;
    cooldownDays: number;
    prizes: {
      id: string;
      label: string;
      type: 'PERCENT' | 'FIXED_CENTS' | 'FREE_DELIVERY' | 'FREE_ITEM' | 'NONE';
      value: number;
      color: string;
      weight: number;
    }[];
  } | null;
}

export interface OnlineMenuCategory {
  id: string;
  name: string;
  color: string;
  imageUrl?: string;
  sortOrder: number;
}

export interface OnlineMenuVariant {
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
  imageUrl?: string | null;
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
  categoryId: string;
  name: string;
  description?: string;
  productType: string;
  imageUrl?: string;
  galleryUrls?: string[];
  tileColor?: string;
  variants: OnlineMenuVariant[];
  modifierGroupIds: string[];
  comboSlots?: OnlineMenuComboSlot[];
  isAvailable: boolean;
}

export interface OnlineMenuModifierOption {
  id: string;
  name: string;
  priceDeltaCents: number;
  triggersGroupId?: string;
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
  code: string;
}

export interface OnlineMenuSnapshot {
  protocol: 'COCINA_WEB_MENU_V1';
  slug: string;
  publishedAt: string;
  store: OnlineMenuStore;
  categories: OnlineMenuCategory[];
  products: OnlineMenuProduct[];
  modifierGroups: OnlineMenuModifierGroup[];
  diningOptions: OnlineMenuDiningOption[];
}

interface PublishRequestBody {
  slug: string;
  snapshot: OnlineMenuSnapshot;
}

interface LicenseRecord {
  licenseKey: string;
  slug: string;
  active: boolean;
  maxProducts: number;
  maxDailyPublishes: number;
  maxDailyMediaUploads?: number;
  maxBytes: number;
  ownerNote?: string;
  slugRenameHistory?: string[];
  createdAt: string;
  updatedAt: string;
}

interface AdminLicenseBody {
  licenseKey: string;
  slug: string;
  active?: boolean;
  maxProducts?: number;
  maxDailyPublishes?: number;
  maxDailyMediaUploads?: number;
  maxBytes?: number;
  ownerNote?: string;
  forceReassign?: boolean;
}

type MediaKind = 'banner' | 'logo' | 'promo' | 'product' | 'category' | 'modifier';
type MediaExtension = 'jpg' | 'png' | 'webp';

const PROTOCOL_VERSION = 'COCINA_WEB_MENU_V1';
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,47}$/;
const RESERVED_SLUGS = new Set([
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
const DEFAULT_PUBLIC_BASE_URL = 'https://cocinapos-menu-worker.luis-lavz-2300.workers.dev';
const DEFAULT_MAX_PRODUCTS = 120;
const DEFAULT_MAX_DAILY_PUBLISHES = 10;
const DEFAULT_MAX_DAILY_MEDIA_UPLOADS = 300;
const MAX_SLUG_RENAMES_PER_WINDOW = 2;
const SLUG_RENAME_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const DEFAULT_MAX_BYTES = 500_000;
const USAGE_TTL_SECONDS = 172_800; // 48 hours
const ENVELOPE_OVERHEAD_ALLOWANCE_BYTES = 16_384;
const MAX_ADMIN_BODY_BYTES = 16_384;
const MAX_ADMIN_LIST_LIMIT = 200;
const MAX_MEDIA_BYTES = 1_200_000;
const ASSET_ID_REGEX = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const MEDIA_FILENAME_REGEX =
  /^(?:(?:banner|logo|promo)|(?:product|category|modifier)-[a-z0-9][a-z0-9_-]{0,63})\.(jpg|png|webp)$/;
const STATIC_ASSET_MIME: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'admin.html': 'text/html; charset=utf-8',
  'styles.css': 'text/css; charset=utf-8',
  'app.js': 'application/javascript; charset=utf-8',
  'config.js': 'application/javascript; charset=utf-8',
};
const DEMO_PHOTO_REGEX = /^[a-z0-9-]+\.(jpg|jpeg|png|webp)$/;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const PUBLIC_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-License-Key, If-None-Match',
  'Access-Control-Max-Age': '86400',
};

const MENU_CACHE_CONTROL = 'public, max-age=60, s-maxage=300';

const textEncoder = new TextEncoder();

function maskLicenseKey(licenseKey: string | null | undefined): string {
  if (!licenseKey) return 'none';
  const trimmed = licenseKey.trim();
  if (trimmed.length <= 4) return '****';
  return `***${trimmed.slice(-4)}`;
}

function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.log(
    JSON.stringify({
      level: 'info',
      event,
      ts: new Date().toISOString(),
      ...fields,
    }),
  );
}

function logError(event: string, fields: Record<string, unknown> = {}): void {
  console.error(
    JSON.stringify({
      level: 'error',
      event,
      ts: new Date().toISOString(),
      ...fields,
    }),
  );
}

function parseOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl.trim()).origin;
  } catch {
    return null;
  }
}

function resolveAllowedAdminOrigin(request: Request, env: Env): string | null {
  const originHeader = request.headers.get('Origin');
  if (!originHeader) return null;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return null;
  }

  const workerOrigin = parseOrigin(request.url);
  if (workerOrigin && parsedOrigin.origin === workerOrigin) {
    return parsedOrigin.origin;
  }

  const configuredPublicOrigin = parseOrigin(env.PUBLIC_MENU_BASE_URL);
  if (configuredPublicOrigin && parsedOrigin.origin === configuredPublicOrigin) {
    return parsedOrigin.origin;
  }

  if (
    parsedOrigin.protocol === 'http:' &&
    (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
  ) {
    return parsedOrigin.origin;
  }

  return null;
}

function buildAdminCorsHeaders(request: Request, env: Env): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-License-Key, If-None-Match',
    'Access-Control-Max-Age': '86400',
  };
  const allowedOrigin = resolveAllowedAdminOrigin(request, env);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return headers;
}

function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
  corsHeaders: Record<string, string> = PUBLIC_CORS_HEADERS,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

function errorResponse(
  status: number,
  code: string,
  error: string,
  corsHeaders: Record<string, string> = PUBLIC_CORS_HEADERS,
): Response {
  return jsonResponse(
    { ok: false, code, error },
    status,
    {
      'Cache-Control': 'no-store',
    },
    corsHeaders,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function extractLicenseKey(request: Request): string | null {
  const bearer = extractBearerToken(request);
  if (bearer) return bearer;
  const headerKey = request.headers.get('X-License-Key');
  return headerKey ? headerKey.trim() : null;
}

/**
 * Constant-time string comparison via SHA-256 digests so timing never leaks
 * secret length or prefix matches.
 */
async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(a)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function authorizeAdmin(
  request: Request,
  env: Env,
  adminCors: Record<string, string>,
): Promise<Response | null> {
  if (!env.ADMIN_SECRET || env.ADMIN_SECRET.trim().length === 0) {
    logError('admin.auth_failed', { reason: 'ADMIN_NOT_CONFIGURED' });
    return errorResponse(
      500,
      'ADMIN_NOT_CONFIGURED',
      'El servidor no tiene configurado el secreto de administración.',
      adminCors,
    );
  }
  const token = extractBearerToken(request);
  if (!token) {
    logError('admin.auth_failed', { reason: 'MISSING_TOKEN' });
    return errorResponse(
      401,
      'ADMIN_UNAUTHORIZED',
      'Falta el token de autorización de administrador.',
      adminCors,
    );
  }
  const matches = await timingSafeStringEqual(token, env.ADMIN_SECRET);
  if (!matches) {
    logError('admin.auth_failed', { reason: 'INVALID_TOKEN' });
    return errorResponse(
      401,
      'ADMIN_UNAUTHORIZED',
      'El token de administrador no es válido.',
      adminCors,
    );
  }
  return null;
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeEtag(etag: string): string {
  return etag.replace(/^W\//i, '').replace(/^"|"$/g, '');
}

function etagMatches(ifNoneMatchHeader: string | null, currentEtag: string): boolean {
  if (!ifNoneMatchHeader) return false;
  const target = normalizeEtag(currentEtag);
  return ifNoneMatchHeader
    .split(',')
    .map((part) => part.trim())
    .some((part) => part === '*' || normalizeEtag(part) === target);
}

function normalizeRootDomain(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^\.+|\.+$/g, '');
}

function buildPublicUrl(
  baseUrl: string | undefined,
  slug: string,
  rootDomainRaw?: string,
): string {
  const rootDomain = normalizeRootDomain(rootDomainRaw);
  if (rootDomain) {
    return `https://${slug}.${rootDomain}`;
  }
  const normalizedBase = (baseUrl || DEFAULT_PUBLIC_BASE_URL).trim().replace(/\/+$/, '');
  return `${normalizedBase}/${slug}`;
}

function extractSlugFromHostname(hostname: string, rootDomainRaw?: string): string {
  const rootDomain = normalizeRootDomain(rootDomainRaw);
  if (!rootDomain) return '';
  const cleanHost = hostname.trim().toLowerCase();
  const suffix = `.${rootDomain}`;
  if (!cleanHost.endsWith(suffix)) return '';
  const sub = cleanHost.slice(0, cleanHost.length - suffix.length);
  if (!sub || sub.includes('.') || RESERVED_SLUGS.has(sub) || !SLUG_REGEX.test(sub)) {
    return '';
  }
  return sub;
}

function matchesImageMagicBytes(binary: Uint8Array, ext: MediaExtension): boolean {
  if (ext === 'jpg') {
    return (
      binary.byteLength >= 3 &&
      binary[0] === 0xff &&
      binary[1] === 0xd8 &&
      binary[2] === 0xff
    );
  }
  if (ext === 'png') {
    return (
      binary.byteLength >= 8 &&
      binary[0] === 0x89 &&
      binary[1] === 0x50 &&
      binary[2] === 0x4e &&
      binary[3] === 0x47 &&
      binary[4] === 0x0d &&
      binary[5] === 0x0a &&
      binary[6] === 0x1a &&
      binary[7] === 0x0a
    );
  }
  // WebP: "RIFF" at 0..3 and "WEBP" at 8..11
  return (
    binary.byteLength >= 12 &&
    binary[0] === 0x52 &&
    binary[1] === 0x49 &&
    binary[2] === 0x46 &&
    binary[3] === 0x46 &&
    binary[8] === 0x57 &&
    binary[9] === 0x45 &&
    binary[10] === 0x42 &&
    binary[11] === 0x50
  );
}

async function computeShortSha256Hex(binary: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', binary);
  const firstSix = new Uint8Array(digest, 0, 6);
  return Array.from(firstSix, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function listLicenseKeys(env: Env, limit = MAX_ADMIN_LIST_LIMIT): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;

  while (keys.length < limit) {
    const page = await env.LICENSES_KV.list({
      prefix: 'license:',
      cursor,
      limit: Math.min(1000, limit - keys.length),
    });
    for (const item of page.keys) {
      if (item.name.startsWith('license:')) {
        keys.push(item.name);
        if (keys.length >= limit) break;
      }
    }
    if (page.list_complete || !page.cursor) {
      break;
    }
    cursor = page.cursor;
  }

  return keys;
}

async function findConflictingSlugOwner(
  env: Env,
  slug: string,
  targetLicenseKey: string,
): Promise<LicenseRecord | null> {
  const indexedOwnerKey = await env.LICENSES_KV.get(`slug:${slug}`);
  if (indexedOwnerKey) {
    if (indexedOwnerKey === targetLicenseKey) {
      return null;
    }
    const ownerRecord = await env.LICENSES_KV.get<LicenseRecord>(
      `license:${indexedOwnerKey}`,
      'json',
    );
    if (ownerRecord && ownerRecord.slug === slug) {
      return ownerRecord;
    }
  }

  // Fallback scan for legacy licenses created before the slug: secondary index
  let cursor: string | undefined;
  while (true) {
    const page = await env.LICENSES_KV.list({ prefix: 'license:', cursor });
    const candidates = await Promise.all(
      page.keys
        .filter((k) => k.name !== `license:${targetLicenseKey}`)
        .map((k) => env.LICENSES_KV.get<LicenseRecord>(k.name, 'json')),
    );
    const conflict = candidates.find(
      (rec): rec is LicenseRecord =>
        rec !== null && rec.licenseKey !== targetLicenseKey && rec.slug === slug,
    );
    if (conflict) {
      return conflict;
    }
    if (page.list_complete || !page.cursor) {
      break;
    }
    cursor = page.cursor;
  }

  return null;
}

function validateSnapshotShape(
  snapshot: unknown,
  expectedSlug: string,
): { valid: true; value: OnlineMenuSnapshot } | { valid: false; code: string; error: string } {
  if (!isRecord(snapshot)) {
    return {
      valid: false,
      code: 'INVALID_SNAPSHOT',
      error: 'El contenido del menú (snapshot) tiene un formato inválido.',
    };
  }

  if (snapshot.protocol !== PROTOCOL_VERSION) {
    return {
      valid: false,
      code: 'UNSUPPORTED_PROTOCOL',
      error: `Protocolo no compatible. Se requiere ${PROTOCOL_VERSION}.`,
    };
  }

  if (typeof snapshot.slug !== 'string' || snapshot.slug !== expectedSlug) {
    return {
      valid: false,
      code: 'SNAPSHOT_SLUG_MISMATCH',
      error: 'El identificador dentro del menú no coincide con el slug enviado.',
    };
  }

  if (typeof snapshot.publishedAt !== 'string' || snapshot.publishedAt.trim().length === 0) {
    return {
      valid: false,
      code: 'INVALID_PUBLISHED_AT',
      error: 'Falta la fecha de publicación (publishedAt) en el menú.',
    };
  }

  if (
    !isRecord(snapshot.store) ||
    typeof snapshot.store.name !== 'string' ||
    snapshot.store.name.trim().length === 0
  ) {
    return {
      valid: false,
      code: 'INVALID_STORE',
      error: 'Los datos del comercio son obligatorios para publicar el menú.',
    };
  }

  if (
    !Array.isArray(snapshot.categories) ||
    !Array.isArray(snapshot.products) ||
    !Array.isArray(snapshot.modifierGroups) ||
    !Array.isArray(snapshot.diningOptions)
  ) {
    return {
      valid: false,
      code: 'INVALID_SNAPSHOT_COLLECTIONS',
      error:
        'El menú debe incluir listas válidas de categorías, productos, modificadores y tipos de servicio.',
    };
  }

  return { valid: true, value: snapshot as unknown as OnlineMenuSnapshot };
}

async function handleGetMenu(request: Request, env: Env, rawSlug: string): Promise<Response> {
  const slug = rawSlug.trim().toLowerCase();
  if (!SLUG_REGEX.test(slug)) {
    return errorResponse(
      400,
      'INVALID_SLUG',
      'El identificador del menú tiene un formato inválido.',
    );
  }

  const object = await env.MENU_BUCKET.get(`menus/${slug}.json`);
  if (!object) {
    const redirectedSlug = (await env.LICENSES_KV.get(`redirect:${slug}`))?.trim().toLowerCase();
    if (redirectedSlug && redirectedSlug !== slug && SLUG_REGEX.test(redirectedSlug)) {
      const targetUrl = new URL(`/api/v1/menu/${redirectedSlug}`, request.url);
      return new Response(null, {
        status: 301,
        headers: {
          Location: targetUrl.toString(),
          'Cache-Control': 'public, max-age=300',
          ...SECURITY_HEADERS,
          ...PUBLIC_CORS_HEADERS,
        },
      });
    }
    return errorResponse(
      404,
      'MENU_NOT_FOUND',
      'No se encontró un menú publicado para este comercio.',
    );
  }

  const etag = object.httpEtag;
  const responseHeaders: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': MENU_CACHE_CONTROL,
    ...SECURITY_HEADERS,
    ...PUBLIC_CORS_HEADERS,
  };
  if (etag) {
    responseHeaders.ETag = etag;
  }

  if (etag && etagMatches(request.headers.get('If-None-Match'), etag)) {
    return new Response(null, {
      status: 304,
      headers: responseHeaders,
    });
  }

  return new Response(object.body, {
    status: 200,
    headers: responseHeaders,
  });
}

async function handleCheckSlugAvailability(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();

  if (!SLUG_REGEX.test(slug)) {
    return jsonResponse(
      { ok: true, slug, available: false, reason: 'INVALID_SLUG' },
      200,
      { 'Cache-Control': 'no-store' },
    );
  }

  if (RESERVED_SLUGS.has(slug)) {
    return jsonResponse(
      { ok: true, slug, available: false, reason: 'RESERVED' },
      200,
      { 'Cache-Control': 'no-store' },
    );
  }

  const callerKey = extractLicenseKey(request) ?? '';
  const conflictingOwner = await findConflictingSlugOwner(env, slug, callerKey);

  if (conflictingOwner) {
    return jsonResponse(
      { ok: true, slug, available: false, reason: 'SLUG_TAKEN' },
      200,
      { 'Cache-Control': 'no-store' },
    );
  }

  let ownedByYou = false;
  if (callerKey) {
    const callerLicense = await env.LICENSES_KV.get<LicenseRecord>(`license:${callerKey}`, 'json');
    if (callerLicense && callerLicense.slug === slug) {
      ownedByYou = true;
    }
  }

  return jsonResponse(
    { ok: true, slug, available: true, ...(ownedByYou ? { ownedByYou: true } : {}) },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

async function handleRenameLicenseSlug(request: Request, env: Env): Promise<Response> {
  const licenseKey = extractLicenseKey(request);
  if (!licenseKey) {
    return errorResponse(
      401,
      'MISSING_LICENSE',
      'Falta la clave de licencia en la solicitud.',
    );
  }

  const maskedKey = maskLicenseKey(licenseKey);
  const license = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!license) {
    return errorResponse(401, 'INVALID_LICENSE', 'La clave de licencia no es válida.');
  }
  if (!license.active) {
    return errorResponse(
      403,
      'LICENSE_INACTIVE',
      'Esta licencia está desactivada.',
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return errorResponse(400, 'INVALID_JSON', 'El cuerpo de la solicitud no es JSON válido.');
  }
  if (!isRecord(parsedBody) || typeof parsedBody.slug !== 'string') {
    return errorResponse(400, 'INVALID_BODY', 'Debes enviar el nuevo enlace (slug).');
  }

  const newSlug = parsedBody.slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(newSlug)) {
    return errorResponse(
      400,
      'INVALID_SLUG',
      'El slug debe usar solo letras minúsculas, números y guiones (2 a 48 caracteres).',
    );
  }
  if (RESERVED_SLUGS.has(newSlug)) {
    return errorResponse(
      400,
      'RESERVED_SLUG',
      'Ese enlace está reservado por el sistema. Elige otro nombre.',
    );
  }

  const previousSlug = license.slug;
  const publicUrl = buildPublicUrl(env.PUBLIC_MENU_BASE_URL, newSlug, env.MENU_ROOT_DOMAIN);

  if (newSlug === previousSlug) {
    return jsonResponse({
      ok: true,
      slug: newSlug,
      previousSlug,
      publicUrl,
      changed: false,
      redirectCreated: false,
    });
  }

  const conflictingOwner = await findConflictingSlugOwner(env, newSlug, licenseKey);
  if (conflictingOwner) {
    return errorResponse(
      409,
      'SLUG_TAKEN',
      `El enlace "${newSlug}" ya está ocupado por otro negocio. Elige otro nombre.`,
    );
  }

  const nowMs = Date.now();
  const recentRenames = (Array.isArray(license.slugRenameHistory) ? license.slugRenameHistory : [])
    .map((ts) => ({ ts, ms: Date.parse(ts) }))
    .filter((entry) => Number.isFinite(entry.ms) && nowMs - entry.ms < SLUG_RENAME_WINDOW_MS)
    .sort((a, b) => a.ms - b.ms);

  if (recentRenames.length >= MAX_SLUG_RENAMES_PER_WINDOW) {
    const oldestMs = recentRenames[0].ms;
    const retryDate = new Date(oldestMs + SLUG_RENAME_WINDOW_MS).toISOString().slice(0, 10);
    return errorResponse(
      429,
      'SLUG_RENAME_LIMIT',
      `Alcanzaste el límite de ${MAX_SLUG_RENAMES_PER_WINDOW} cambios de enlace cada 30 días. Podrás cambiarlo de nuevo el ${retryDate}.`,
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  const updatedRecord: LicenseRecord = {
    ...license,
    slug: newSlug,
    slugRenameHistory: [...recentRenames.map((entry) => entry.ts), nowIso],
    updatedAt: nowIso,
  };

  await env.LICENSES_KV.put(`license:${licenseKey}`, JSON.stringify(updatedRecord));
  await env.LICENSES_KV.put(`slug:${newSlug}`, licenseKey);
  await env.LICENSES_KV.delete(`redirect:${newSlug}`);

  // Leave a 301 redirect from the previous slug so QR codes and SEO links keep working
  const previousOwner = await env.LICENSES_KV.get(`slug:${previousSlug}`);
  if (previousOwner === licenseKey) {
    await env.LICENSES_KV.delete(`slug:${previousSlug}`);
  }
  await env.LICENSES_KV.put(`redirect:${previousSlug}`, newSlug);

  // Move existing R2 snapshot to the new slug so the menu stays live immediately
  let snapshotMigrated = false;
  const oldMenuObj = await env.MENU_BUCKET.get(`menus/${previousSlug}.json`);
  if (oldMenuObj) {
    try {
      const oldSnapshot = await readR2ObjectJson<OnlineMenuSnapshot>(oldMenuObj);
      const migratedSnapshot: OnlineMenuSnapshot = {
        ...oldSnapshot,
        slug: newSlug,
      };
      await env.MENU_BUCKET.put(
        `menus/${newSlug}.json`,
        JSON.stringify(migratedSnapshot),
        {
          httpMetadata: {
            contentType: 'application/json; charset=utf-8',
            cacheControl: MENU_CACHE_CONTROL,
          },
          customMetadata: {
            slug: newSlug,
            publishedAt: migratedSnapshot.publishedAt || nowIso,
          },
        },
      );
      if (typeof env.MENU_BUCKET.delete === 'function') {
        await env.MENU_BUCKET.delete(`menus/${previousSlug}.json`);
      }
      snapshotMigrated = true;
    } catch {
      // Keep going even if old snapshot cannot be parsed; next publish will populate it
    }
  }

  logEvent('license.slug_renamed', {
    licenseKeyMasked: maskedKey,
    previousSlug,
    newSlug,
    snapshotMigrated,
  });

  return jsonResponse({
    ok: true,
    slug: newSlug,
    previousSlug,
    publicUrl,
    changed: true,
    redirectCreated: true,
    snapshotMigrated,
  });
}

async function handlePublish(request: Request, env: Env): Promise<Response> {
  const licenseKey = extractLicenseKey(request);
  if (!licenseKey) {
    logError('publish.auth_failed', { reason: 'MISSING_LICENSE' });
    return errorResponse(
      401,
      'MISSING_LICENSE',
      'Falta la clave de licencia en la solicitud.',
    );
  }

  const maskedKey = maskLicenseKey(licenseKey);
  const license = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!license) {
    logError('publish.auth_failed', { reason: 'INVALID_LICENSE', licenseKeyMasked: maskedKey });
    return errorResponse(
      401,
      'INVALID_LICENSE',
      'La clave de licencia no existe o no es válida.',
    );
  }

  if (license.active !== true) {
    logError('publish.auth_failed', {
      reason: 'LICENSE_INACTIVE',
      licenseKeyMasked: maskedKey,
      slug: license.slug,
    });
    return errorResponse(
      403,
      'LICENSE_INACTIVE',
      'Tu licencia del menú web está inactiva o suspendida.',
    );
  }

  const maxBytes = isPositiveInteger(license.maxBytes) ? license.maxBytes : DEFAULT_MAX_BYTES;
  const maxProducts = isPositiveInteger(license.maxProducts)
    ? license.maxProducts
    : DEFAULT_MAX_PRODUCTS;
  const maxDailyPublishes = isPositiveInteger(license.maxDailyPublishes)
    ? license.maxDailyPublishes
    : DEFAULT_MAX_DAILY_PUBLISHES;

  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > maxBytes + ENVELOPE_OVERHEAD_ALLOWANCE_BYTES
    ) {
      return errorResponse(
        413,
        'PAYLOAD_TOO_LARGE',
        `El menú supera el tamaño máximo permitido de ${Math.round(maxBytes / 1000)} KB.`,
      );
    }
  }

  const rawBuffer = await request.arrayBuffer();
  if (rawBuffer.byteLength > maxBytes + ENVELOPE_OVERHEAD_ALLOWANCE_BYTES) {
    return errorResponse(
      413,
      'PAYLOAD_TOO_LARGE',
      `El menú supera el tamaño máximo permitido de ${Math.round(maxBytes / 1000)} KB.`,
    );
  }

  let parsedBody: unknown;
  try {
    const rawText = new TextDecoder().decode(rawBuffer);
    parsedBody = JSON.parse(rawText);
  } catch {
    return errorResponse(
      400,
      'INVALID_JSON',
      'El cuerpo de la solicitud no es un JSON válido.',
    );
  }

  if (!isRecord(parsedBody)) {
    return errorResponse(
      400,
      'INVALID_BODY',
      'El cuerpo de la solicitud debe ser un objeto JSON con slug y snapshot.',
    );
  }

  const { slug: rawSlug, snapshot: rawSnapshot } = parsedBody as Partial<PublishRequestBody>;
  if (typeof rawSlug !== 'string' || !SLUG_REGEX.test(rawSlug)) {
    return errorResponse(
      400,
      'INVALID_SLUG',
      'El slug debe usar solo letras minúsculas, números y guiones (2 a 48 caracteres).',
    );
  }

  if (license.slug !== rawSlug) {
    logError('publish.rejected', {
      reason: 'SLUG_MISMATCH',
      licenseKeyMasked: maskedKey,
      requestedSlug: rawSlug,
    });
    return errorResponse(
      403,
      'SLUG_MISMATCH',
      'Esta licencia no está autorizada para publicar en el identificador indicado.',
    );
  }

  const validation = validateSnapshotShape(rawSnapshot, rawSlug);
  if (!validation.valid) {
    return errorResponse(400, validation.code, validation.error);
  }

  const snapshot = validation.value;

  if (snapshot.products.length > maxProducts) {
    return errorResponse(
      400,
      'TOO_MANY_PRODUCTS',
      `El menú tiene ${snapshot.products.length} productos y supera el límite permitido de ${maxProducts}.`,
    );
  }

  const serializedSnapshot = JSON.stringify(snapshot);
  const snapshotBytes = textEncoder.encode(serializedSnapshot).byteLength;
  if (snapshotBytes > maxBytes) {
    return errorResponse(
      413,
      'PAYLOAD_TOO_LARGE',
      `El tamaño del menú (${Math.ceil(snapshotBytes / 1000)} KB) supera el límite máximo permitido (${Math.round(maxBytes / 1000)} KB).`,
    );
  }

  const todayUtc = getTodayUtcDate();
  const usageKey = `usage:${licenseKey}:${todayUtc}`;
  const rawUsage = await env.LICENSES_KV.get(usageKey);
  const currentCount = rawUsage ? Number.parseInt(rawUsage, 10) || 0 : 0;

  if (currentCount >= maxDailyPublishes) {
    logError('publish.rejected', {
      reason: 'DAILY_LIMIT_EXCEEDED',
      licenseKeyMasked: maskedKey,
      slug: rawSlug,
    });
    return errorResponse(
      429,
      'DAILY_LIMIT_EXCEEDED',
      `Alcanzaste el límite diario de ${maxDailyPublishes} publicaciones. Intenta nuevamente mañana.`,
    );
  }

  await env.MENU_BUCKET.put(`menus/${rawSlug}.json`, serializedSnapshot, {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl: MENU_CACHE_CONTROL,
    },
    customMetadata: {
      slug: rawSlug,
      publishedAt: snapshot.publishedAt,
    },
  });

  const nextCount = currentCount + 1;
  await env.LICENSES_KV.put(usageKey, String(nextCount), {
    expirationTtl: USAGE_TTL_SECONDS,
  });

  const remainingToday = Math.max(0, maxDailyPublishes - nextCount);
  const publicUrl = buildPublicUrl(env.PUBLIC_MENU_BASE_URL, rawSlug, env.MENU_ROOT_DOMAIN);

  logEvent('publish.succeeded', {
    licenseKeyMasked: maskedKey,
    slug: rawSlug,
    bytes: snapshotBytes,
    productsCount: snapshot.products.length,
    remainingToday,
  });

  return jsonResponse(
    {
      ok: true,
      slug: rawSlug,
      publicUrl,
      publishedAt: snapshot.publishedAt,
      remainingToday,
      bytes: snapshotBytes,
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

async function handleUpsertLicense(request: Request, env: Env): Promise<Response> {
  const adminCors = buildAdminCorsHeaders(request, env);
  const authError = await authorizeAdmin(request, env, adminCors);
  if (authError) return authError;

  const rawBuffer = await request.arrayBuffer();
  if (rawBuffer.byteLength > MAX_ADMIN_BODY_BYTES) {
    return errorResponse(
      413,
      'PAYLOAD_TOO_LARGE',
      'La solicitud de licencia supera el tamaño máximo permitido.',
      adminCors,
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(rawBuffer));
  } catch {
    return errorResponse(
      400,
      'INVALID_JSON',
      'El cuerpo de la solicitud no es un JSON válido.',
      adminCors,
    );
  }

  if (!isRecord(body)) {
    return errorResponse(400, 'INVALID_BODY', 'Se esperaba un objeto JSON.', adminCors);
  }

  const input = body as Partial<AdminLicenseBody>;
  const licenseKey = typeof input.licenseKey === 'string' ? input.licenseKey.trim() : '';
  if (licenseKey.length < 8 || /\s/.test(licenseKey)) {
    return errorResponse(
      400,
      'INVALID_LICENSE_KEY',
      'La clave de licencia debe tener al menos 8 caracteres y no contener espacios.',
      adminCors,
    );
  }

  const slug = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : '';
  if (!SLUG_REGEX.test(slug)) {
    return errorResponse(
      400,
      'INVALID_SLUG',
      'El slug debe usar solo letras minúsculas, números y guiones (2 a 48 caracteres).',
      adminCors,
    );
  }

  if (input.maxProducts !== undefined && !isPositiveInteger(input.maxProducts)) {
    return errorResponse(
      400,
      'INVALID_MAX_PRODUCTS',
      'maxProducts debe ser un número entero positivo.',
      adminCors,
    );
  }

  if (input.maxDailyPublishes !== undefined && !isPositiveInteger(input.maxDailyPublishes)) {
    return errorResponse(
      400,
      'INVALID_MAX_DAILY_PUBLISHES',
      'maxDailyPublishes debe ser un número entero positivo.',
      adminCors,
    );
  }

  if (input.maxDailyMediaUploads !== undefined && !isPositiveInteger(input.maxDailyMediaUploads)) {
    return errorResponse(
      400,
      'INVALID_MAX_DAILY_MEDIA_UPLOADS',
      'maxDailyMediaUploads debe ser un número entero positivo.',
      adminCors,
    );
  }

  if (input.maxBytes !== undefined && !isPositiveInteger(input.maxBytes)) {
    return errorResponse(
      400,
      'INVALID_MAX_BYTES',
      'maxBytes debe ser un número entero positivo.',
      adminCors,
    );
  }

  const kvKey = `license:${licenseKey}`;
  const existing = await env.LICENSES_KV.get<LicenseRecord>(kvKey, 'json');
  const nowIso = new Date().toISOString();

  const conflictingOwner = await findConflictingSlugOwner(env, slug, licenseKey);
  let reassignedFrom: string | undefined;

  if (conflictingOwner) {
    if (input.forceReassign !== true) {
      logError('admin.license_conflict', {
        slug,
        requestedKeyMasked: maskLicenseKey(licenseKey),
        ownerKeyMasked: maskLicenseKey(conflictingOwner.licenseKey),
      });
      return errorResponse(
        409,
        'SLUG_TAKEN',
        `El enlace "${slug}" ya está asignado a la licencia ${conflictingOwner.licenseKey}. Usa forceReassign para reasignarlo.`,
        adminCors,
      );
    }

    const deactivatedOwner: LicenseRecord = {
      ...conflictingOwner,
      active: false,
      updatedAt: nowIso,
    };
    await env.LICENSES_KV.put(
      `license:${conflictingOwner.licenseKey}`,
      JSON.stringify(deactivatedOwner),
    );
    reassignedFrom = conflictingOwner.licenseKey;
  }

  if (existing && existing.slug !== slug) {
    const previousOwner = await env.LICENSES_KV.get(`slug:${existing.slug}`);
    if (previousOwner === licenseKey) {
      await env.LICENSES_KV.delete(`slug:${existing.slug}`);
    }
    await env.LICENSES_KV.put(`redirect:${existing.slug}`, slug);
  }
  await env.LICENSES_KV.delete(`redirect:${slug}`);

  const resolvedMaxDailyMediaUploads =
    input.maxDailyMediaUploads ?? existing?.maxDailyMediaUploads;

  const record: LicenseRecord = {
    licenseKey,
    slug,
    active: typeof input.active === 'boolean' ? input.active : (existing?.active ?? true),
    maxProducts: input.maxProducts ?? existing?.maxProducts ?? DEFAULT_MAX_PRODUCTS,
    maxDailyPublishes:
      input.maxDailyPublishes ?? existing?.maxDailyPublishes ?? DEFAULT_MAX_DAILY_PUBLISHES,
    ...(resolvedMaxDailyMediaUploads !== undefined
      ? { maxDailyMediaUploads: resolvedMaxDailyMediaUploads }
      : {}),
    maxBytes: input.maxBytes ?? existing?.maxBytes ?? DEFAULT_MAX_BYTES,
    ownerNote:
      typeof input.ownerNote === 'string' ? input.ownerNote.trim() : existing?.ownerNote,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await env.LICENSES_KV.put(kvKey, JSON.stringify(record));
  await env.LICENSES_KV.put(`slug:${slug}`, licenseKey);

  logEvent('admin.license_upserted', {
    licenseKeyMasked: maskLicenseKey(licenseKey),
    slug,
    active: record.active,
    isUpdate: Boolean(existing),
    ...(reassignedFrom ? { reassignedFromMasked: maskLicenseKey(reassignedFrom) } : {}),
  });

  return jsonResponse(
    {
      ok: true,
      license: record,
      publicUrl: buildPublicUrl(env.PUBLIC_MENU_BASE_URL, record.slug),
      ...(reassignedFrom ? { reassignedFrom } : {}),
    },
    200,
    { 'Cache-Control': 'no-store' },
    adminCors,
  );
}

async function handleListLicenses(request: Request, env: Env): Promise<Response> {
  const adminCors = buildAdminCorsHeaders(request, env);
  const authError = await authorizeAdmin(request, env, adminCors);
  if (authError) return authError;

  const todayUtc = getTodayUtcDate();
  const keys = await listLicenseKeys(env, MAX_ADMIN_LIST_LIMIT);

  const rawEntries = await Promise.all(
    keys.map(async (kvKey) => {
      const record = await env.LICENSES_KV.get<LicenseRecord>(kvKey, 'json');
      if (!record) return null;
      const rawUsage = await env.LICENSES_KV.get(`usage:${record.licenseKey}:${todayUtc}`);
      const usedToday = rawUsage ? Number.parseInt(rawUsage, 10) || 0 : 0;
      const maxDailyPublishes = isPositiveInteger(record.maxDailyPublishes)
        ? record.maxDailyPublishes
        : DEFAULT_MAX_DAILY_PUBLISHES;

      return {
        license: record,
        publicUrl: buildPublicUrl(env.PUBLIC_MENU_BASE_URL, record.slug),
        usageToday: {
          date: todayUtc,
          count: usedToday,
          remaining: Math.max(0, maxDailyPublishes - usedToday),
        },
      };
    }),
  );

  const licenses = rawEntries
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => (b.license.updatedAt || '').localeCompare(a.license.updatedAt || ''));

  logEvent('admin.licenses_listed', { count: licenses.length });

  return jsonResponse(
    {
      ok: true,
      count: licenses.length,
      licenses,
    },
    200,
    { 'Cache-Control': 'no-store' },
    adminCors,
  );
}

async function handleGetLicense(request: Request, env: Env, rawKey: string): Promise<Response> {
  const adminCors = buildAdminCorsHeaders(request, env);
  const authError = await authorizeAdmin(request, env, adminCors);
  if (authError) return authError;

  let licenseKey: string;
  try {
    licenseKey = decodeURIComponent(rawKey).trim();
  } catch {
    return errorResponse(
      400,
      'INVALID_LICENSE_KEY',
      'La clave de licencia está mal formada.',
      adminCors,
    );
  }

  if (!licenseKey) {
    return errorResponse(400, 'INVALID_LICENSE_KEY', 'Falta la clave de licencia.', adminCors);
  }

  const record = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!record) {
    return errorResponse(
      404,
      'LICENSE_NOT_FOUND',
      'No existe una licencia registrada con esa clave.',
      adminCors,
    );
  }

  const todayUtc = getTodayUtcDate();
  const rawUsage = await env.LICENSES_KV.get(`usage:${licenseKey}:${todayUtc}`);
  const usedToday = rawUsage ? Number.parseInt(rawUsage, 10) || 0 : 0;
  const maxDailyPublishes = isPositiveInteger(record.maxDailyPublishes)
    ? record.maxDailyPublishes
    : DEFAULT_MAX_DAILY_PUBLISHES;

  return jsonResponse(
    {
      ok: true,
      license: record,
      publicUrl: buildPublicUrl(env.PUBLIC_MENU_BASE_URL, record.slug),
      usageToday: {
        date: todayUtc,
        count: usedToday,
        remaining: Math.max(0, maxDailyPublishes - usedToday),
      },
    },
    200,
    { 'Cache-Control': 'no-store' },
    adminCors,
  );
}

function parseMediaKind(rawKind: unknown): MediaKind | null {
  if (
    rawKind === 'banner' ||
    rawKind === 'logo' ||
    rawKind === 'promo' ||
    rawKind === 'product' ||
    rawKind === 'category' ||
    rawKind === 'modifier'
  ) {
    return rawKind;
  }
  return null;
}

async function handleUploadMedia(request: Request, env: Env): Promise<Response> {
  const licenseKey = extractLicenseKey(request);
  if (!licenseKey) {
    logError('media.auth_failed', { reason: 'MISSING_LICENSE' });
    return errorResponse(401, 'MISSING_LICENSE', 'Falta la clave de licencia en la solicitud.');
  }

  const maskedKey = maskLicenseKey(licenseKey);
  const license = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!license || license.active !== true) {
    logError('media.auth_failed', { reason: 'LICENSE_INACTIVE', licenseKeyMasked: maskedKey });
    return errorResponse(403, 'LICENSE_INACTIVE', 'Tu licencia no es válida o está inactiva.');
  }

  const rawBuffer = await request.arrayBuffer();
  if (rawBuffer.byteLength > MAX_MEDIA_BYTES * 1.5) {
    return errorResponse(413, 'MEDIA_TOO_LARGE', 'La imagen supera el límite de 1.2 MB.');
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(rawBuffer));
  } catch {
    return errorResponse(400, 'INVALID_JSON', 'Cuerpo JSON inválido.');
  }

  if (!isRecord(body)) {
    return errorResponse(400, 'INVALID_BODY', 'Se esperaba un objeto JSON.');
  }

  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const kind = parseMediaKind(body.kind);
  const dataUri = typeof body.dataUri === 'string' ? body.dataUri.trim() : '';

  if (!SLUG_REGEX.test(slug) || license.slug !== slug) {
    logError('media.rejected', {
      reason: 'SLUG_MISMATCH',
      licenseKeyMasked: maskedKey,
      requestedSlug: slug,
    });
    return errorResponse(403, 'SLUG_MISMATCH', 'Esta licencia no corresponde al negocio indicado.');
  }
  if (!kind) {
    return errorResponse(
      400,
      'INVALID_KIND',
      'Tipo de imagen inválido (usa banner, logo, promo, product, category o modifier).',
    );
  }

  const requiresAssetId = kind === 'product' || kind === 'category' || kind === 'modifier';
  let normalizedAssetId = '';
  if (requiresAssetId) {
    const rawAssetId = typeof body.assetId === 'string' ? body.assetId.trim() : '';
    if (!ASSET_ID_REGEX.test(rawAssetId)) {
      return errorResponse(
        400,
        'INVALID_ASSET_ID',
        'Falta un identificador válido (assetId) para esta imagen de catálogo.',
      );
    }
    normalizedAssetId = rawAssetId.toLowerCase();
  }

  const match = dataUri.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return errorResponse(
      400,
      'INVALID_DATA_URI',
      'Solo se aceptan imágenes JPG, PNG o WebP en base64.',
    );
  }

  const rawSubtype = match[1].toLowerCase();
  const ext: MediaExtension =
    rawSubtype === 'png' ? 'png' : rawSubtype === 'webp' ? 'webp' : 'jpg';
  const contentType =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  let binary: Uint8Array;
  try {
    const decoded = atob(match[2]);
    binary = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i += 1) {
      binary[i] = decoded.charCodeAt(i);
    }
  } catch {
    return errorResponse(400, 'INVALID_BASE64', 'No se pudo decodificar la imagen.');
  }

  if (binary.byteLength === 0 || binary.byteLength > MAX_MEDIA_BYTES) {
    return errorResponse(413, 'MEDIA_TOO_LARGE', 'La imagen supera el límite máximo de 1.2 MB.');
  }

  if (!matchesImageMagicBytes(binary, ext)) {
    logError('media.rejected', {
      reason: 'INVALID_IMAGE_BINARY',
      licenseKeyMasked: maskedKey,
      slug,
      kind,
    });
    return errorResponse(
      400,
      'INVALID_IMAGE_BINARY',
      'El contenido binario no coincide con una imagen válida del formato indicado.',
    );
  }

  const maxDailyMediaUploads = isPositiveInteger(license.maxDailyMediaUploads)
    ? license.maxDailyMediaUploads
    : DEFAULT_MAX_DAILY_MEDIA_UPLOADS;
  const todayUtc = getTodayUtcDate();
  const mediaUsageKey = `media-usage:${licenseKey}:${todayUtc}`;
  const rawMediaUsage = await env.LICENSES_KV.get(mediaUsageKey);
  const currentMediaCount = rawMediaUsage ? Number.parseInt(rawMediaUsage, 10) || 0 : 0;

  if (currentMediaCount >= maxDailyMediaUploads) {
    logError('media.rejected', {
      reason: 'DAILY_MEDIA_LIMIT_EXCEEDED',
      licenseKeyMasked: maskedKey,
      slug,
      maxDailyMediaUploads,
    });
    return errorResponse(
      429,
      'DAILY_MEDIA_LIMIT_EXCEEDED',
      `Alcanzaste el límite diario de ${maxDailyMediaUploads} subidas de imágenes. Intenta nuevamente mañana.`,
    );
  }

  const filename = requiresAssetId ? `${kind}-${normalizedAssetId}.${ext}` : `${kind}.${ext}`;
  const objectKey = `media/${slug}/${filename}`;
  const shortHash = await computeShortSha256Hex(binary);

  await env.MENU_BUCKET.put(objectKey, binary, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  await env.LICENSES_KV.put(mediaUsageKey, String(currentMediaCount + 1), {
    expirationTtl: USAGE_TTL_SECONDS,
  });

  const origin = new URL(request.url).origin;
  const publicMediaUrl = `${origin}/api/v1/media/${slug}/${filename}?v=${shortHash}`;

  logEvent('media.uploaded', {
    licenseKeyMasked: maskedKey,
    slug,
    kind,
    filename,
    bytes: binary.byteLength,
  });

  return jsonResponse(
    {
      ok: true,
      url: publicMediaUrl,
      bytes: binary.byteLength,
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

async function handleGetMedia(env: Env, rawSlug: string, rawFilename: string): Promise<Response> {
  const slug = rawSlug.trim().toLowerCase();
  const filename = rawFilename.trim().toLowerCase();
  if (!SLUG_REGEX.test(slug) || !MEDIA_FILENAME_REGEX.test(filename)) {
    return errorResponse(400, 'INVALID_MEDIA_PATH', 'Ruta de imagen inválida.');
  }

  const object = await env.MENU_BUCKET.get(`media/${slug}/${filename}`);
  if (!object) {
    return errorResponse(404, 'MEDIA_NOT_FOUND', 'Imagen no encontrada.');
  }

  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': object.httpMetadata?.contentType || 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
      ...SECURITY_HEADERS,
      ...PUBLIC_CORS_HEADERS,
    },
  });
}

async function handleAdminUploadStatic(
  request: Request,
  env: Env,
  rawName: string,
  prefix: 'web' | 'demo',
): Promise<Response> {
  const adminCors = buildAdminCorsHeaders(request, env);
  const authError = await authorizeAdmin(request, env, adminCors);
  if (authError) return authError;

  const name = rawName.trim().toLowerCase();
  let contentType = 'application/octet-stream';
  if (prefix === 'web') {
    if (!(name in STATIC_ASSET_MIME)) {
      return errorResponse(400, 'INVALID_ASSET_NAME', 'Archivo web no permitido.', adminCors);
    }
    contentType = STATIC_ASSET_MIME[name];
  } else {
    if (!DEMO_PHOTO_REGEX.test(name)) {
      return errorResponse(
        400,
        'INVALID_DEMO_NAME',
        'Nombre de imagen demo inválido.',
        adminCors,
      );
    }
    contentType = name.endsWith('.png')
      ? 'image/png'
      : name.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';
  }

  const body = await request.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > 2_000_000) {
    return errorResponse(400, 'INVALID_ASSET_SIZE', 'Tamaño de archivo inválido.', adminCors);
  }

  await env.MENU_BUCKET.put(`${prefix}/${name}`, body, {
    httpMetadata: {
      contentType,
      cacheControl:
        prefix === 'demo' ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
    },
  });

  return jsonResponse({ ok: true, key: `${prefix}/${name}`, bytes: body.byteLength }, 200, {}, adminCors);
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAbsoluteOgImageUrl(rawUrl: string | undefined | null, origin: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^asset:\/\/[a-z0-9-]+$/i.test(trimmed)) {
    return `${origin}/assets/demo/${trimmed.slice('asset://'.length).toLowerCase()}.jpg`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

async function readR2ObjectText(obj: R2ObjectBody): Promise<string> {
  if (typeof obj.text === 'function') {
    return obj.text();
  }
  return new Response(obj.body).text();
}

async function readR2ObjectJson<T>(obj: R2ObjectBody): Promise<T> {
  if (typeof obj.json === 'function') {
    return obj.json<T>();
  }
  const raw = await new Response(obj.body).text();
  return JSON.parse(raw) as T;
}

async function handleServeMenuIndexHtml(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  const indexObj = await env.MENU_BUCKET.get('web/index.html');
  if (!indexObj) return null;

  const url = new URL(request.url);
  const hostSlug = extractSlugFromHostname(url.hostname, env.MENU_ROOT_DOMAIN);
  const firstSegment = pathname.split('/').filter(Boolean)[0]?.toLowerCase() ?? '';
  const querySlug = (url.searchParams.get('slug') || '').trim().toLowerCase();
  const slug = hostSlug
    ? hostSlug
    : SLUG_REGEX.test(firstSegment) && firstSegment !== 'demo'
      ? firstSegment
      : SLUG_REGEX.test(querySlug)
        ? querySlug
        : '';

  if (!slug) {
    return new Response(indexObj.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        ...SECURITY_HEADERS,
        ...PUBLIC_CORS_HEADERS,
      },
    });
  }

  const [html, menuObj] = await Promise.all([
    readR2ObjectText(indexObj),
    env.MENU_BUCKET.get(`menus/${slug}.json`),
  ]);

  if (!menuObj) {
    const redirectedSlug = (await env.LICENSES_KV.get(`redirect:${slug}`))?.trim().toLowerCase();
    if (redirectedSlug && redirectedSlug !== slug && SLUG_REGEX.test(redirectedSlug)) {
      const rootDomain = normalizeRootDomain(env.MENU_ROOT_DOMAIN);
      const targetUrl = rootDomain
        ? new URL(`${pathname === `/${slug}` ? '/' : pathname}${url.search}`, `https://${redirectedSlug}.${rootDomain}`)
        : new URL(`/${redirectedSlug}${url.search}`, url.origin);
      return new Response(null, {
        status: 301,
        headers: {
          Location: targetUrl.toString(),
          'Cache-Control': 'public, max-age=300',
          ...SECURITY_HEADERS,
          ...PUBLIC_CORS_HEADERS,
        },
      });
    }
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        ...SECURITY_HEADERS,
        ...PUBLIC_CORS_HEADERS,
      },
    });
  }

  let patchedHtml = html;
  try {
    const snapshot = await readR2ObjectJson<OnlineMenuSnapshot>(menuObj);
    const store = snapshot?.store;
    if (store?.name) {
      const origin = url.origin;
      const title = store.branchName
        ? `${store.name} · ${store.branchName} — Menú digital`
        : `${store.name} — Menú digital`;
      const descParts = [`Explora el menú digital de ${store.name}`];
      if (store.businessHours) descParts.push(store.businessHours);
      if (store.address) descParts.push(store.address);
      descParts.push('Ve fotos, precios y pide por WhatsApp.');
      const description = descParts.join(' · ').slice(0, 220);

      const firstProductImg = (snapshot.products || []).find((p) => p.imageUrl)?.imageUrl;
      const ogImage =
        resolveAbsoluteOgImageUrl(store.heroBannerUrl, origin) ||
        resolveAbsoluteOgImageUrl(store.logoUrl, origin) ||
        resolveAbsoluteOgImageUrl(firstProductImg, origin);
      const canonicalUrl = buildPublicUrl(url.origin, slug, env.MENU_ROOT_DOMAIN);
      const themeColor =
        typeof store.customPrimaryColor === 'string' && /^#[0-9a-f]{3,6}$/i.test(store.customPrimaryColor)
          ? store.customPrimaryColor
          : '#0F4C5C';

      const ogTags = [
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="${escapeHtmlAttr(store.name)}" />`,
        `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
        `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`,
        `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
        ...(ogImage
          ? [
              `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`,
              `<meta name="twitter:card" content="summary_large_image" />`,
              `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`,
            ]
          : [`<meta name="twitter:card" content="summary" />`]),
        `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`,
        `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
      ].join('\n    ');

      patchedHtml = patchedHtml
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`)
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="description" content="${escapeHtmlAttr(description)}" />`,
        )
        .replace(
          /<meta\s+name="theme-color"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="theme-color" content="${escapeHtmlAttr(themeColor)}" />`,
        )
        .replace(/<\/head>/i, `    ${ogTags}\n  </head>`);
    }
  } catch {
    // Keep original HTML if snapshot JSON cannot be parsed
  }

  return new Response(patchedHtml, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      ...SECURITY_HEADERS,
      ...PUBLIC_CORS_HEADERS,
    },
  });
}

async function handleServeStatic(
  env: Env,
  key: string,
  contentTypeFallback: string,
  cacheControl: string,
  extraHeaders: Record<string, string> = {},
): Promise<Response | null> {
  const object = await env.MENU_BUCKET.get(key);
  if (!object) return null;
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': object.httpMetadata?.contentType || contentTypeFallback,
      'Cache-Control': cacheControl,
      ...SECURITY_HEADERS,
      ...PUBLIC_CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const isAdminApiPath = pathname === '/api/v1/admin' || pathname.startsWith('/api/v1/admin/');

    if (request.method === 'OPTIONS') {
      const cors = isAdminApiPath ? buildAdminCorsHeaders(request, env) : PUBLIC_CORS_HEADERS;
      return new Response(null, {
        status: 204,
        headers: {
          ...SECURITY_HEADERS,
          ...cors,
        },
      });
    }

    if (request.method === 'GET' && pathname === '/health') {
      return jsonResponse({ ok: true, service: 'cocinapos-menu-worker' }, 200, {
        'Cache-Control': 'no-store',
      });
    }

    if (request.method === 'POST' && pathname === '/api/v1/publish') {
      return handlePublish(request, env);
    }

    if (request.method === 'GET' && pathname === '/api/v1/slug-availability') {
      return handleCheckSlugAvailability(request, env);
    }

    if (request.method === 'POST' && pathname === '/api/v1/license/slug') {
      return handleRenameLicenseSlug(request, env);
    }

    if (request.method === 'POST' && pathname === '/api/v1/media') {
      return handleUploadMedia(request, env);
    }

    const mediaMatch = pathname.match(/^\/api\/v1\/media\/([^/]+)\/([^/]+)$/);
    if (request.method === 'GET' && mediaMatch) {
      return handleGetMedia(env, mediaMatch[1], mediaMatch[2]);
    }

    const menuMatch = pathname.match(/^\/api\/v1\/menu\/([^/]+)$/);
    if (request.method === 'GET' && menuMatch) {
      return handleGetMenu(request, env, menuMatch[1]);
    }

    if (request.method === 'GET' && pathname === '/api/v1/admin/licenses') {
      return handleListLicenses(request, env);
    }

    if (request.method === 'POST' && pathname === '/api/v1/admin/licenses') {
      return handleUpsertLicense(request, env);
    }

    const adminLicenseMatch = pathname.match(/^\/api\/v1\/admin\/licenses\/([^/]+)$/);
    if (request.method === 'GET' && adminLicenseMatch) {
      return handleGetLicense(request, env, adminLicenseMatch[1]);
    }

    const adminWebMatch = pathname.match(/^\/api\/v1\/admin\/web\/([^/]+)$/);
    if (request.method === 'PUT' && adminWebMatch) {
      return handleAdminUploadStatic(request, env, adminWebMatch[1], 'web');
    }

    const adminDemoMatch = pathname.match(/^\/api\/v1\/admin\/demo\/([^/]+)$/);
    if (request.method === 'PUT' && adminDemoMatch) {
      return handleAdminUploadStatic(request, env, adminDemoMatch[1], 'demo');
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      const demoMatch = pathname.match(/^\/assets\/demo\/([^/]+)$/);
      if (demoMatch) {
        const res = await handleServeStatic(
          env,
          `demo/${demoMatch[1].toLowerCase()}`,
          'image/jpeg',
          'public, max-age=31536000, immutable',
        );
        if (res) return res;
        return errorResponse(404, 'NOT_FOUND', 'Imagen no encontrada.');
      }

      const trimmedName = pathname.slice(1).toLowerCase();
      if (trimmedName === 'admin.html') {
        if (env.ENABLE_ADMIN_UI === 'false') {
          return errorResponse(404, 'NOT_FOUND', 'Ruta no encontrada.');
        }
        const adminRes = await handleServeStatic(
          env,
          'web/admin.html',
          STATIC_ASSET_MIME['admin.html'],
          'no-store',
          {
            'X-Robots-Tag': 'noindex, nofollow',
            'X-Frame-Options': 'DENY',
          },
        );
        if (adminRes) return adminRes;
        return errorResponse(404, 'NOT_FOUND', 'Ruta no encontrada.');
      }

      if (trimmedName in STATIC_ASSET_MIME) {
        const res = await handleServeStatic(
          env,
          `web/${trimmedName}`,
          STATIC_ASSET_MIME[trimmedName],
          'public, max-age=60',
        );
        if (res) return res;
      }

      // SPA fallback for `/` and `/:slug` menu pages with dynamic per-store OG metadata
      if (!pathname.startsWith('/api/')) {
        const indexRes = await handleServeMenuIndexHtml(request, env, pathname);
        if (indexRes) return indexRes;
      }
    }

    return errorResponse(
      404,
      'NOT_FOUND',
      'Ruta no encontrada.',
      isAdminApiPath ? buildAdminCorsHeaders(request, env) : PUBLIC_CORS_HEADERS,
    );
  },
} satisfies ExportedHandler<Env>;
