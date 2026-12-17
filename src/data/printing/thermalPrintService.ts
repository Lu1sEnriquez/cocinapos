import {
  discoverNativeTcpPrinters,
  isNativeLanModuleAvailable,
  listNativeBluetoothPrinters,
  sendNativeBluetoothRaw,
  sendNativeTcpRaw,
  type NativeBluetoothListResult,
} from '@/data/native/cocinaLanNative';
import { hubWsUrlToHttpUrl } from '@/domain/sync/lanSync';

export interface LanPrintResult {
  ok: boolean;
  bytesSent?: number;
  via?: 'DIRECT_NATIVE' | 'LAN_HOST';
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
  via?: 'DIRECT_NATIVE' | 'LAN_HOST';
  error?: string;
}

/**
 * Sends raw Base64-encoded ESC/POS bytes to a TCP:9100 thermal printer.
 * - In native builds (APK / Play Store / iOS), connects DIRECTLY from the phone/tablet
 *   to the printer IP without needing any PC or intermediary.
 * - In Expo Go / Web, routes through the local LAN Hub's `/print/tcp` bridge.
 */
export async function printViaLanHub(params: {
  hubWsUrl: string;
  host: string;
  port: number;
  payloadBase64: string;
  timeoutMs?: number;
  allowHubFallback?: boolean;
}): Promise<LanPrintResult> {
  if (isNativeLanModuleAvailable()) {
    const direct = await sendNativeTcpRaw({
      host: params.host,
      port: params.port,
      payloadBase64: params.payloadBase64,
      timeoutMs: params.timeoutMs ?? 4000,
    });
    if (direct.ok || params.allowHubFallback === false) {
      return { ...direct, via: 'DIRECT_NATIVE' };
    }
  }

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
    return { ok: true, bytesSent: data.bytesSent, via: 'LAN_HOST' };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo conectar a la impresora ni al Anfitrión LAN.',
    };
  }
}

/**
 * Prints raw ESC/POS bytes to a Classic Bluetooth printer:
 * - Tries direct native Bluetooth SPP first (Android APK / Play Store).
 * - If direct Bluetooth is unavailable (e.g. waiter phone sharing Host's BT printer or iPhone),
 *   forwards the job to the Android Host's `/print/bluetooth` endpoint.
 */
export async function printViaBluetoothOrHost(params: {
  address: string;
  payloadBase64: string;
  hubWsUrl?: string;
  lanEnabled?: boolean;
}): Promise<LanPrintResult> {
  if (isNativeLanModuleAvailable()) {
    const direct = await sendNativeBluetoothRaw({
      address: params.address,
      payloadBase64: params.payloadBase64,
    });
    if (direct.ok) {
      return { ...direct, via: 'DIRECT_NATIVE' };
    }
    if (!params.lanEnabled || !params.hubWsUrl) {
      return { ...direct, via: 'DIRECT_NATIVE' };
    }
  }

  if (params.lanEnabled && params.hubWsUrl && typeof fetch !== 'undefined') {
    try {
      const httpUrl = hubWsUrlToHttpUrl(params.hubWsUrl);
      const res = await fetch(`${httpUrl}/print/bluetooth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: params.address,
          payloadBase64: params.payloadBase64,
        }),
      });
      const data = (await res.json()) as LanPrintResult;
      if (res.ok && data.ok) {
        return { ok: true, bytesSent: data.bytesSent, via: 'LAN_HOST' };
      }
      return {
        ok: false,
        error:
          data.error ||
          'No se pudo imprimir por Bluetooth en el dispositivo Anfitrión.',
      };
    } catch {
      // Fall through to informative message below
    }
  }

  return {
    ok: false,
    error:
      'Impresión Bluetooth directa requiere compilar el APK nativo (Play Store / EAS) o conectarte a una tablet Android Anfitrión.',
  };
}

export async function listPairedBluetoothPrinters(): Promise<NativeBluetoothListResult> {
  return listNativeBluetoothPrinters();
}

/**
 * Scans the local Wi-Fi subnets on TCP port 9100 to auto-discover network thermal printers.
 * Uses native device scanning directly in APK/IPA builds, or the LAN Hub in Expo Go/Web.
 */
export async function discoverLanPrintersViaHub(
  hubWsUrl: string,
  port = 9100
): Promise<LanDiscoverResult> {
  if (isNativeLanModuleAvailable()) {
    const direct = await discoverNativeTcpPrinters(port, 260);
    if (direct.ok) {
      return { ...direct, via: 'DIRECT_NATIVE' };
    }
  }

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
      via: 'LAN_HOST',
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
          : 'No se pudo escanear la red. En Expo Go activa el Hub LAN o compila el APK nativo.',
    };
  }
}
