import {
  buildPublicMenuUrl,
  DEFAULT_ONLINE_MENU_BASE_URL,
  sanitizeMenuSlug,
  type OnlineMenuInlineMediaEntry,
  type OnlineMenuMediaKind,
  type OnlineMenuSnapshot,
} from '@/domain/online-menu/onlineMenu';

export interface PublishOnlineMenuParams {
  endpointBaseUrl: string;
  licenseKey: string;
  slug: string;
  snapshot: OnlineMenuSnapshot;
  timeoutMs?: number;
}

export type PublishOnlineMenuResult =
  | {
      ok: true;
      slug: string;
      publicUrl: string;
      publishedAt: string;
      remainingToday?: number;
    }
  | {
      ok: false;
      error: string;
      code?: string;
    };

interface WorkerPublishResponse {
  ok?: boolean;
  slug?: string;
  publicUrl?: string;
  publishedAt?: string;
  remainingToday?: number;
  error?: string;
  code?: string;
}

const DEFAULT_PUBLISH_TIMEOUT_MS = 15_000;

function isValidHttpUrl(raw: string): boolean {
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(raw);
}

export async function publishOnlineMenuSnapshot(
  params: PublishOnlineMenuParams
): Promise<PublishOnlineMenuResult> {
  const trimmedLicense = params.licenseKey.trim();
  if (!trimmedLicense) {
    return {
      ok: false,
      error: 'Ingresa tu código de licencia para habilitar la publicación del menú.',
      code: 'MISSING_LICENSE',
    };
  }

  const cleanSlug = sanitizeMenuSlug(params.slug);
  if (!cleanSlug) {
    return {
      ok: false,
      error: 'Define un enlace (slug) válido para tu negocio antes de publicar.',
      code: 'INVALID_SLUG',
    };
  }

  const cleanBase = params.endpointBaseUrl.trim().replace(/\/+$/, '');
  if (!isValidHttpUrl(cleanBase)) {
    return {
      ok: false,
      error:
        'La URL del servidor de publicación debe empezar con https:// o http://.',
      code: 'INVALID_ENDPOINT',
    };
  }

  const endpoint = `${cleanBase}/api/v1/publish`;
  const timeoutMs = params.timeoutMs ?? DEFAULT_PUBLISH_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmedLicense}`,
      },
      body: JSON.stringify({
        slug: cleanSlug,
        snapshot: {
          ...params.snapshot,
          slug: cleanSlug,
        },
      }),
      signal: controller.signal,
    });

    let body: WorkerPublishResponse = {};
    try {
      const parsed = (await response.json()) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as WorkerPublishResponse;
      }
    } catch {
      body = {};
    }

    if (!response.ok) {
      if (response.status === 401) {
        return {
          ok: false,
          error:
            'Código de licencia inválido o expirado. Verifica tu licencia e intenta de nuevo.',
          code: body.code ?? 'UNAUTHORIZED',
        };
      }
      if (response.status === 403) {
        return {
          ok: false,
          error:
            body.error?.trim() ||
            'Tu licencia no tiene permiso para publicar en este enlace (slug).',
          code: body.code ?? 'FORBIDDEN',
        };
      }
      if (response.status === 409) {
        return {
          ok: false,
          error:
            body.error?.trim() ||
            'Este enlace (slug) ya está reservado por otro negocio. Elige otro nombre.',
          code: body.code ?? 'SLUG_TAKEN',
        };
      }
      if (response.status === 413) {
        return {
          ok: false,
          error:
            'El tamaño del menú supera el límite permitido por el servidor (500 KB).',
          code: body.code ?? 'PAYLOAD_TOO_LARGE',
        };
      }
      if (response.status === 429) {
        return {
          ok: false,
          error:
            'Alcanzaste el límite diario de publicaciones. Intenta de nuevo mañana.',
          code: body.code ?? 'RATE_LIMITED',
        };
      }
      if (response.status >= 500) {
        return {
          ok: false,
          error:
            'El servidor de publicación tuvo un problema temporal. Intenta en unos minutos.',
          code: body.code ?? 'SERVER_ERROR',
        };
      }
      return {
        ok: false,
        error:
          body.error?.trim() ||
          `No se pudo publicar el menú (HTTP ${response.status}).`,
        code: body.code ?? `HTTP_${response.status}`,
      };
    }

    const resolvedSlug =
      typeof body.slug === 'string' && body.slug.trim().length > 0
        ? sanitizeMenuSlug(body.slug) || cleanSlug
        : cleanSlug;
    const resolvedPublicUrl =
      typeof body.publicUrl === 'string' && body.publicUrl.trim().length > 0
        ? body.publicUrl.trim()
        : buildPublicMenuUrl(DEFAULT_ONLINE_MENU_BASE_URL, resolvedSlug);
    const resolvedPublishedAt =
      typeof body.publishedAt === 'string' && body.publishedAt.trim().length > 0
        ? body.publishedAt.trim()
        : params.snapshot.publishedAt;

    return {
      ok: true,
      slug: resolvedSlug,
      publicUrl: resolvedPublicUrl,
      publishedAt: resolvedPublishedAt,
      ...(typeof body.remainingToday === 'number'
        ? { remainingToday: body.remainingToday }
        : {}),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        error:
          'Tiempo de espera agotado al conectar con el servidor. Verifica tu conexión a internet.',
        code: 'TIMEOUT',
      };
    }
    return {
      ok: false,
      error:
        'No se pudo conectar con el servidor de publicación. Verifica tu conexión a internet.',
      code: 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export interface UploadOnlineMenuMediaParams {
  endpointBaseUrl: string;
  licenseKey: string;
  slug: string;
  kind: OnlineMenuMediaKind;
  assetId?: string;
  dataUri: string;
  timeoutMs?: number;
}

export type UploadOnlineMenuMediaResult =
  | { ok: true; url: string; bytes: number }
  | { ok: false; error: string; code?: string };

export async function uploadOnlineMenuMedia(
  params: UploadOnlineMenuMediaParams
): Promise<UploadOnlineMenuMediaResult> {
  const trimmedLicense = params.licenseKey.trim();
  const cleanSlug = sanitizeMenuSlug(params.slug);
  const cleanBase = params.endpointBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmedLicense || !cleanSlug || !isValidHttpUrl(cleanBase)) {
    return {
      ok: false,
      error: 'Configura tu licencia, slug y servidor antes de subir imágenes a la nube.',
      code: 'MISSING_CONFIG',
    };
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(
    () => controller.abort(),
    params.timeoutMs ?? DEFAULT_PUBLISH_TIMEOUT_MS
  );
  try {
    const response = await fetch(`${cleanBase}/api/v1/media`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmedLicense}`,
      },
      body: JSON.stringify({
        slug: cleanSlug,
        kind: params.kind,
        ...(params.assetId ? { assetId: params.assetId } : {}),
        dataUri: params.dataUri,
      }),
      signal: controller.signal,
    });
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      bytes?: number;
      error?: string;
      code?: string;
    };
    if (!response.ok || !body.ok || !body.url) {
      return {
        ok: false,
        error: body.error?.trim() || `No se pudo subir la imagen (HTTP ${response.status}).`,
        code: body.code,
      };
    }
    return {
      ok: true,
      url: body.url,
      bytes: typeof body.bytes === 'number' ? body.bytes : 0,
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo subir la imagen al servidor. Verifica tu conexión.',
      code: 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

const uploadedMediaCache = new Map<string, string>();
const DEFAULT_MEDIA_UPLOAD_CONCURRENCY = 4;

function hashDataUri(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}-${value.length}`;
}

export function clearUploadedMediaCache(): void {
  uploadedMediaCache.clear();
}

export interface UploadCatalogInlineMediaParams {
  endpointBaseUrl: string;
  licenseKey: string;
  slug: string;
  entries: readonly OnlineMenuInlineMediaEntry[];
  concurrency?: number;
  timeoutMs?: number;
}

export interface UploadCatalogInlineMediaResult {
  overrides: Record<string, string>;
  uploadedCount: number;
  cachedCount: number;
  failedCount: number;
}

export async function uploadCatalogInlineMediaToCloud(
  params: UploadCatalogInlineMediaParams
): Promise<UploadCatalogInlineMediaResult> {
  const overrides: Record<string, string> = {};
  const trimmedLicense = params.licenseKey.trim();
  const cleanSlug = sanitizeMenuSlug(params.slug);
  const cleanBase = params.endpointBaseUrl.trim().replace(/\/+$/, '');

  if (
    !trimmedLicense ||
    !cleanSlug ||
    !isValidHttpUrl(cleanBase) ||
    params.entries.length === 0
  ) {
    return { overrides, uploadedCount: 0, cachedCount: 0, failedCount: 0 };
  }

  let cachedCount = 0;
  let uploadedCount = 0;
  let failedCount = 0;

  const queue: { entry: OnlineMenuInlineMediaEntry; cacheKey: string }[] = [];

  for (const entry of params.entries) {
    const cacheKey = `${cleanBase}|${cleanSlug}|${entry.overrideKey}|${hashDataUri(entry.dataUri)}`;
    const cachedUrl = uploadedMediaCache.get(cacheKey);
    if (cachedUrl) {
      overrides[entry.overrideKey] = cachedUrl;
      cachedCount += 1;
    } else {
      queue.push({ entry, cacheKey });
    }
  }

  if (queue.length === 0) {
    return { overrides, uploadedCount, cachedCount, failedCount };
  }

  const maxWorkers = Math.max(
    1,
    Math.min(
      queue.length,
      Math.trunc(params.concurrency ?? DEFAULT_MEDIA_UPLOAD_CONCURRENCY)
    )
  );
  let cursor = 0;

  const worker = async () => {
    while (cursor < queue.length) {
      const idx = cursor;
      cursor += 1;
      const item = queue[idx];
      if (!item) break;

      const res = await uploadOnlineMenuMedia({
        endpointBaseUrl: cleanBase,
        licenseKey: trimmedLicense,
        slug: cleanSlug,
        kind: item.entry.kind,
        assetId: item.entry.assetId,
        dataUri: item.entry.dataUri,
        timeoutMs: params.timeoutMs,
      });

      if (res.ok) {
        uploadedMediaCache.set(item.cacheKey, res.url);
        overrides[item.entry.overrideKey] = res.url;
        uploadedCount += 1;
      } else {
        failedCount += 1;
      }
    }
  };

  await Promise.all(Array.from({ length: maxWorkers }, () => worker()));

  return { overrides, uploadedCount, cachedCount, failedCount };
}

export type CheckSlugAvailabilityResult =
  | {
      ok: true;
      slug: string;
      available: boolean;
      reason?: 'INVALID_SLUG' | 'RESERVED' | 'SLUG_TAKEN';
      ownedByYou?: boolean;
    }
  | { ok: false; error: string; code?: string };

export async function checkOnlineMenuSlugAvailability(params: {
  endpointBaseUrl: string;
  slug: string;
  licenseKey?: string;
  timeoutMs?: number;
}): Promise<CheckSlugAvailabilityResult> {
  const cleanSlug = sanitizeMenuSlug(params.slug);
  const cleanBase = params.endpointBaseUrl.trim().replace(/\/+$/, '');
  if (!isValidHttpUrl(cleanBase)) {
    return { ok: false, error: 'Servidor de menú inválido.', code: 'INVALID_ENDPOINT' };
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), params.timeoutMs ?? 8_000);
  try {
    const headers: Record<string, string> = {};
    if (params.licenseKey?.trim()) {
      headers.Authorization = `Bearer ${params.licenseKey.trim()}`;
    }
    const response = await fetch(
      `${cleanBase}/api/v1/slug-availability?slug=${encodeURIComponent(cleanSlug)}`,
      { method: 'GET', headers, signal: controller.signal }
    );
    if (response.status === 404) {
      return {
        ok: false,
        error: 'El servidor aún no tiene activa la verificación de enlaces.',
        code: 'ENDPOINT_UNAVAILABLE',
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        error: 'No se pudo verificar disponibilidad del enlace.',
        code: `HTTP_${response.status}`,
      };
    }
    const data = (await response.json()) as {
      slug?: string;
      available?: boolean;
      reason?: 'INVALID_SLUG' | 'RESERVED' | 'SLUG_TAKEN';
      ownedByYou?: boolean;
    };
    return {
      ok: true,
      slug: typeof data.slug === 'string' ? data.slug : cleanSlug,
      available: Boolean(data.available),
      ...(data.reason ? { reason: data.reason } : {}),
      ...(data.ownedByYou ? { ownedByYou: true } : {}),
    };
  } catch {
    return {
      ok: false,
      error: 'Sin conexión para verificar el enlace.',
      code: 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export type RenameOnlineMenuSlugResult =
  | {
      ok: true;
      slug: string;
      previousSlug: string;
      publicUrl: string;
      changed: boolean;
      redirectCreated: boolean;
    }
  | { ok: false; error: string; code?: string };

export async function renameOnlineMenuSlug(params: {
  endpointBaseUrl: string;
  licenseKey: string;
  slug: string;
  timeoutMs?: number;
}): Promise<RenameOnlineMenuSlugResult> {
  const trimmedLicense = params.licenseKey.trim();
  const cleanSlug = sanitizeMenuSlug(params.slug);
  const cleanBase = params.endpointBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmedLicense) {
    return { ok: false, error: 'Falta tu código de licencia.', code: 'MISSING_LICENSE' };
  }
  if (!cleanSlug) {
    return { ok: false, error: 'Elige un enlace válido.', code: 'INVALID_SLUG' };
  }
  if (!isValidHttpUrl(cleanBase)) {
    return { ok: false, error: 'Servidor de menú inválido.', code: 'INVALID_ENDPOINT' };
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), params.timeoutMs ?? DEFAULT_PUBLISH_TIMEOUT_MS);
  try {
    const response = await fetch(`${cleanBase}/api/v1/license/slug`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmedLicense}`,
      },
      body: JSON.stringify({ slug: cleanSlug }),
      signal: controller.signal,
    });
    let body: {
      slug?: string;
      previousSlug?: string;
      publicUrl?: string;
      changed?: boolean;
      redirectCreated?: boolean;
      error?: string;
      code?: string;
    } = {};
    try {
      body = (await response.json()) as typeof body;
    } catch {
      body = {};
    }

    if (response.status === 404) {
      return {
        ok: false,
        error:
          'Para cambiar el enlace de una licencia activa necesitas actualizar el Worker (npx wrangler deploy).',
        code: 'ENDPOINT_UNAVAILABLE',
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        error:
          body.error?.trim() ||
          (response.status === 409
            ? 'Ese enlace ya está ocupado por otro negocio.'
            : 'No se pudo cambiar el enlace en el servidor.'),
        code: body.code ?? `HTTP_${response.status}`,
      };
    }

    return {
      ok: true,
      slug: body.slug ?? cleanSlug,
      previousSlug: body.previousSlug ?? '',
      publicUrl:
        body.publicUrl ?? buildPublicMenuUrl(DEFAULT_ONLINE_MENU_BASE_URL, body.slug ?? cleanSlug),
      changed: Boolean(body.changed),
      redirectCreated: Boolean(body.redirectCreated),
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor para cambiar el enlace.',
      code: 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
