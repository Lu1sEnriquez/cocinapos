import {
  buildPublicMenuUrl,
  DEFAULT_ONLINE_MENU_BASE_URL,
  sanitizeMenuSlug,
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
  kind: 'banner' | 'logo' | 'promo';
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
