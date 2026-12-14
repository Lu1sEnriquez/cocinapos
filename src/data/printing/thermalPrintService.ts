import { hubWsUrlToHttpUrl } from '@/domain/sync/lanSync';

export interface LanPrintResult {
  ok: boolean;
  bytesSent?: number;
  error?: string;
}

/**
 * Sends raw Base64-encoded ESC/POS bytes to a TCP:9100 thermal printer
 * through the local LAN Hub's `/print/tcp` bridge.
 */
export async function printViaLanHub(params: {
  hubWsUrl: string;
  host: string;
  port: number;
  payloadBase64: string;
  timeoutMs?: number;
}): Promise<LanPrintResult> {
  if (typeof fetch === 'undefined') {
    return { ok: false, error: 'Fetch no disponible en este entorno.' };
  }

  try {
    const httpUrl = hubWsUrlToHttpUrl(params.hubWsUrl);
    const res = await fetch(`${httpUrl}/print/tcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        host: params.host,
        port: params.port,
        payloadBase64: params.payloadBase64,
        timeoutMs: params.timeoutMs ?? 4000,
      }),
    });
    const data = (await res.json()) as LanPrintResult;
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || `Error de impresión (HTTP ${res.status})`,
      };
    }
    return { ok: true, bytesSent: data.bytesSent };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo contactar al Hub LAN para imprimir.',
    };
  }
}
