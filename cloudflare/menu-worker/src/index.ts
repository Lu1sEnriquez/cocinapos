/**
 * CocinaPOS Online Menu Worker (V2.1)
 *
 * Handles authenticated menu snapshot publishing (R2), public menu reads
 * with ETag and Cache-Control, daily publish rate limiting (KV), and
 * admin license management (KV).
 */

export interface Env {
  MENU_BUCKET: R2Bucket;
  LICENSES_KV: KVNamespace;
  PUBLIC_MENU_BASE_URL?: string;
  ADMIN_SECRET?: string;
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
  promoBannerText?: string;
  featuredPromo?: {
    enabled: boolean;
    productId: string | null;
    badgeText: string;
    originalPriceCents: number | null;
    imageUrl: string | null;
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

export interface OnlineMenuProduct {
  id: string;
  categoryId: string;
  name: string;
  description?: string;
  productType: string;
  imageUrl?: string;
  tileColor?: string;
  variants: OnlineMenuVariant[];
  modifierGroupIds: string[];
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
  maxBytes: number;
  ownerNote?: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminLicenseBody {
  licenseKey: string;
  slug: string;
  active?: boolean;
  maxProducts?: number;
  maxDailyPublishes?: number;
  maxBytes?: number;
  ownerNote?: string;
}

const PROTOCOL_VERSION = 'COCINA_WEB_MENU_V1';
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,47}$/;
const DEFAULT_PUBLIC_BASE_URL = 'https://cocinapos-menu-worker.luis-lavz-2300.workers.dev';
const DEFAULT_MAX_PRODUCTS = 120;
const DEFAULT_MAX_DAILY_PUBLISHES = 10;
const DEFAULT_MAX_BYTES = 500_000;
const USAGE_TTL_SECONDS = 172_800; // 48 hours
const ENVELOPE_OVERHEAD_ALLOWANCE_BYTES = 16_384;
const MAX_ADMIN_BODY_BYTES = 16_384;
const MAX_MEDIA_BYTES = 1_200_000;
const MEDIA_FILENAME_REGEX = /^(banner|logo|promo)\.(jpg|png|webp)$/;
const STATIC_ASSET_MIME: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'admin.html': 'text/html; charset=utf-8',
  'styles.css': 'text/css; charset=utf-8',
  'app.js': 'application/javascript; charset=utf-8',
  'config.js': 'application/javascript; charset=utf-8',
};
const DEMO_PHOTO_REGEX = /^[a-z0-9-]+\.(jpg|jpeg|png|webp)$/;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-License-Key, If-None-Match',
  'Access-Control-Max-Age': '86400',
};

const MENU_CACHE_CONTROL = 'public, max-age=60, s-maxage=300';

const textEncoder = new TextEncoder();

function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function errorResponse(status: number, code: string, error: string): Response {
  return jsonResponse({ ok: false, code, error }, status, {
    'Cache-Control': 'no-store',
  });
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

async function authorizeAdmin(request: Request, env: Env): Promise<Response | null> {
  if (!env.ADMIN_SECRET || env.ADMIN_SECRET.trim().length === 0) {
    return errorResponse(
      500,
      'ADMIN_NOT_CONFIGURED',
      'El servidor no tiene configurado el secreto de administración.',
    );
  }
  const token = extractBearerToken(request);
  if (!token) {
    return errorResponse(
      401,
      'ADMIN_UNAUTHORIZED',
      'Falta el token de autorización de administrador.',
    );
  }
  const matches = await timingSafeStringEqual(token, env.ADMIN_SECRET);
  if (!matches) {
    return errorResponse(
      401,
      'ADMIN_UNAUTHORIZED',
      'El token de administrador no es válido.',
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

function buildPublicUrl(baseUrl: string | undefined, slug: string): string {
  const normalizedBase = (baseUrl || DEFAULT_PUBLIC_BASE_URL).trim().replace(/\/+$/, '');
  return `${normalizedBase}/${slug}`;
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

  if (!isRecord(snapshot.store) || typeof snapshot.store.name !== 'string' || snapshot.store.name.trim().length === 0) {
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
      error: 'El menú debe incluir listas válidas de categorías, productos, modificadores y tipos de servicio.',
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
    ...CORS_HEADERS,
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

async function handlePublish(request: Request, env: Env): Promise<Response> {
  const licenseKey = extractLicenseKey(request);
  if (!licenseKey) {
    return errorResponse(
      401,
      'MISSING_LICENSE',
      'Falta la clave de licencia en la solicitud.',
    );
  }

  const license = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!license) {
    return errorResponse(
      401,
      'INVALID_LICENSE',
      'La clave de licencia no existe o no es válida.',
    );
  }

  if (license.active !== true) {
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
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes + ENVELOPE_OVERHEAD_ALLOWANCE_BYTES) {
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
  const publicUrl = buildPublicUrl(env.PUBLIC_MENU_BASE_URL, rawSlug);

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
  const authError = await authorizeAdmin(request, env);
  if (authError) return authError;

  const rawBuffer = await request.arrayBuffer();
  if (rawBuffer.byteLength > MAX_ADMIN_BODY_BYTES) {
    return errorResponse(
      413,
      'PAYLOAD_TOO_LARGE',
      'La solicitud de licencia supera el tamaño máximo permitido.',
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
    );
  }

  if (!isRecord(body)) {
    return errorResponse(400, 'INVALID_BODY', 'Se esperaba un objeto JSON.');
  }

  const input = body as Partial<AdminLicenseBody>;
  const licenseKey = typeof input.licenseKey === 'string' ? input.licenseKey.trim() : '';
  if (licenseKey.length < 8 || /\s/.test(licenseKey)) {
    return errorResponse(
      400,
      'INVALID_LICENSE_KEY',
      'La clave de licencia debe tener al menos 8 caracteres y no contener espacios.',
    );
  }

  const slug = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : '';
  if (!SLUG_REGEX.test(slug)) {
    return errorResponse(
      400,
      'INVALID_SLUG',
      'El slug debe usar solo letras minúsculas, números y guiones (2 a 48 caracteres).',
    );
  }

  if (input.maxProducts !== undefined && !isPositiveInteger(input.maxProducts)) {
    return errorResponse(
      400,
      'INVALID_MAX_PRODUCTS',
      'maxProducts debe ser un número entero positivo.',
    );
  }

  if (input.maxDailyPublishes !== undefined && !isPositiveInteger(input.maxDailyPublishes)) {
    return errorResponse(
      400,
      'INVALID_MAX_DAILY_PUBLISHES',
      'maxDailyPublishes debe ser un número entero positivo.',
    );
  }

  if (input.maxBytes !== undefined && !isPositiveInteger(input.maxBytes)) {
    return errorResponse(
      400,
      'INVALID_MAX_BYTES',
      'maxBytes debe ser un número entero positivo.',
    );
  }

  const kvKey = `license:${licenseKey}`;
  const existing = await env.LICENSES_KV.get<LicenseRecord>(kvKey, 'json');
  const nowIso = new Date().toISOString();

  const record: LicenseRecord = {
    licenseKey,
    slug,
    active: typeof input.active === 'boolean' ? input.active : (existing?.active ?? true),
    maxProducts: input.maxProducts ?? existing?.maxProducts ?? DEFAULT_MAX_PRODUCTS,
    maxDailyPublishes:
      input.maxDailyPublishes ?? existing?.maxDailyPublishes ?? DEFAULT_MAX_DAILY_PUBLISHES,
    maxBytes: input.maxBytes ?? existing?.maxBytes ?? DEFAULT_MAX_BYTES,
    ownerNote:
      typeof input.ownerNote === 'string'
        ? input.ownerNote.trim()
        : existing?.ownerNote,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await env.LICENSES_KV.put(kvKey, JSON.stringify(record));

  return jsonResponse(
    {
      ok: true,
      license: record,
      publicUrl: buildPublicUrl(env.PUBLIC_MENU_BASE_URL, record.slug),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

async function handleGetLicense(request: Request, env: Env, rawKey: string): Promise<Response> {
  const authError = await authorizeAdmin(request, env);
  if (authError) return authError;

  let licenseKey: string;
  try {
    licenseKey = decodeURIComponent(rawKey).trim();
  } catch {
    return errorResponse(400, 'INVALID_LICENSE_KEY', 'La clave de licencia está mal formada.');
  }

  if (!licenseKey) {
    return errorResponse(400, 'INVALID_LICENSE_KEY', 'Falta la clave de licencia.');
  }

  const record = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!record) {
    return errorResponse(
      404,
      'LICENSE_NOT_FOUND',
      'No existe una licencia registrada con esa clave.',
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
  );
}

async function handleUploadMedia(request: Request, env: Env): Promise<Response> {
  const licenseKey = extractLicenseKey(request);
  if (!licenseKey) {
    return errorResponse(401, 'MISSING_LICENSE', 'Falta la clave de licencia en la solicitud.');
  }

  const license = await env.LICENSES_KV.get<LicenseRecord>(`license:${licenseKey}`, 'json');
  if (!license || license.active !== true) {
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
  const kind =
    body.kind === 'banner' || body.kind === 'logo' || body.kind === 'promo'
      ? body.kind
      : null;
  const dataUri = typeof body.dataUri === 'string' ? body.dataUri.trim() : '';

  if (!SLUG_REGEX.test(slug) || license.slug !== slug) {
    return errorResponse(403, 'SLUG_MISMATCH', 'Esta licencia no corresponde al negocio indicado.');
  }
  if (!kind) {
    return errorResponse(400, 'INVALID_KIND', 'Tipo de imagen inválido (usa banner, logo o promo).');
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
  const ext = rawSubtype === 'png' ? 'png' : rawSubtype === 'webp' ? 'webp' : 'jpg';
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

  if (binary.byteLength > MAX_MEDIA_BYTES) {
    return errorResponse(413, 'MEDIA_TOO_LARGE', 'La imagen supera el límite máximo de 1.2 MB.');
  }

  const filename = `${kind}.${ext}`;
  const objectKey = `media/${slug}/${filename}`;
  await env.MENU_BUCKET.put(objectKey, binary, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  const origin = new URL(request.url).origin;
  const publicMediaUrl = `${origin}/api/v1/media/${slug}/${filename}?v=${Date.now()}`;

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
      ...CORS_HEADERS,
    },
  });
}

async function handleAdminUploadStatic(
  request: Request,
  env: Env,
  rawName: string,
  prefix: 'web' | 'demo'
): Promise<Response> {
  const authError = await authorizeAdmin(request, env);
  if (authError) return authError;

  const name = rawName.trim().toLowerCase();
  let contentType = 'application/octet-stream';
  if (prefix === 'web') {
    if (!(name in STATIC_ASSET_MIME)) {
      return errorResponse(400, 'INVALID_ASSET_NAME', 'Archivo web no permitido.');
    }
    contentType = STATIC_ASSET_MIME[name];
  } else {
    if (!DEMO_PHOTO_REGEX.test(name)) {
      return errorResponse(400, 'INVALID_DEMO_NAME', 'Nombre de imagen demo inválido.');
    }
    contentType = name.endsWith('.png')
      ? 'image/png'
      : name.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';
  }

  const body = await request.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > 2_000_000) {
    return errorResponse(400, 'INVALID_ASSET_SIZE', 'Tamaño de archivo inválido.');
  }

  await env.MENU_BUCKET.put(`${prefix}/${name}`, body, {
    httpMetadata: {
      contentType,
      cacheControl:
        prefix === 'demo'
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=60',
    },
  });

  return jsonResponse({ ok: true, key: `${prefix}/${name}`, bytes: body.byteLength });
}

async function handleServeStatic(
  env: Env,
  key: string,
  contentTypeFallback: string,
  cacheControl: string
): Promise<Response | null> {
  const object = await env.MENU_BUCKET.get(key);
  if (!object) return null;
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': object.httpMetadata?.contentType || contentTypeFallback,
      'Cache-Control': cacheControl,
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'GET' && pathname === '/health') {
      return jsonResponse({ ok: true, service: 'cocinapos-menu-worker' }, 200, {
        'Cache-Control': 'no-store',
      });
    }

    if (request.method === 'POST' && pathname === '/api/v1/publish') {
      return handlePublish(request, env);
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
          'public, max-age=31536000, immutable'
        );
        if (res) return res;
        return errorResponse(404, 'NOT_FOUND', 'Imagen no encontrada.');
      }

      const trimmedName = pathname.slice(1).toLowerCase();
      if (trimmedName in STATIC_ASSET_MIME) {
        const res = await handleServeStatic(
          env,
          `web/${trimmedName}`,
          STATIC_ASSET_MIME[trimmedName],
          'public, max-age=60'
        );
        if (res) return res;
      }

      // SPA fallback for `/` and `/:slug` menu pages
      if (!pathname.startsWith('/api/')) {
        const indexRes = await handleServeStatic(
          env,
          'web/index.html',
          'text/html; charset=utf-8',
          'public, max-age=60'
        );
        if (indexRes) return indexRes;
      }
    }

    return errorResponse(404, 'NOT_FOUND', 'Ruta no encontrada.');
  },
};
