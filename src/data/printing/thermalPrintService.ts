import { hubWsUrlToHttpUrl } from '@/domain/sync/lanSync';

export interface LanPrintResult {
  ok: boolean;
  bytesSent?: number;
  error?: string;
}

export interface DiscoveredLanPrinter {
  address: string;
  port: number;
  latencyMs: number;
}

export interface LanDiscoverResult {
  ok: boolean;
  printers: DiscoveredLanPrinter[];
  scannedSubnets: string[];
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

/**
 * Scans the local LAN subnets on TCP port 9100 via the LAN Hub to auto-discover
 * network thermal printers (Epson, Star, Bixolon, generic ESC/POS).
 */
export async function discoverLanPrintersViaHub(
  hubWsUrl: string,
  port = 9100
): Promise<LanDiscoverResult> {
  if (typeof fetch === 'undefined') {
    return {
      ok: false,
      printers: [],
      scannedSubnets: [],
      error: 'Fetch no disponible en este entorno.',
    };
  }

  try {
    const httpUrl = hubWsUrlToHttpUrl(hubWsUrl);
    const res = await fetch(`${httpUrl}/print/discover?port=${port}`, {
      method: 'GET',
    });
    const data = (await res.json()) as Partial<LanDiscoverResult>;
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        printers: [],
        scannedSubnets: data.scannedSubnets ?? [],
        error: data.error || `No se pudo escanear la red (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      printers: Array.isArray(data.printers) ? data.printers : [],
      scannedSubnets: Array.isArray(data.scannedSubnets) ? data.scannedSubnets : [],
    };
  } catch (err) {
    return {
      ok: false,
      printers: [],
      scannedSubnets: [],
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo contactar al Hub LAN. Verifica que `npm run lan-hub` esté activo.',
    };
  }
}
