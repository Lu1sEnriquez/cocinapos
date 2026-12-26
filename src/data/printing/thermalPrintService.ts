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

const bluetoothQueueByAddress = new Map<string, Promise<unknown>>();

/**
 * Serializes rapid back-to-back Bluetooth print calls per normalized device address
 * so concurrent jobs from the UI never collide on the same SPP socket.
 */
function enqueueBluetoothPrint<T>(
  address: string,
  task: () => Promise<T>
): Promise<T> {
  const key = address.trim().toUpperCase() || '__DEFAULT_BT__';
  const previous = bluetoothQueueByAddress.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  const settled = next.then(
    () => undefined,
    () => undefined
  );
  bluetoothQueueByAddress.set(key, settled);
  void settled.then(() => {
    if (bluetoothQueueByAddress.get(key) === settled) {
      bluetoothQueueByAddress.delete(key);
    }
  });
  return next;
}

async function sendBluetoothViaHost(params: {
  address: string;
  payloadBase64: string;
  hubWsUrl: string;
}): Promise<LanPrintResult> {
  if (typeof fetch === 'undefined') {
    return { ok: false, error: 'Fetch no disponible en este entorno.' };
  }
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
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo conectar al Anfitrión LAN para imprimir por Bluetooth.',
    };
  }
}

/**
 * Prints raw ESC/POS bytes to a Classic Bluetooth printer:
 * - Serializes calls per normalized address using an in-process promise queue.
 * - When `preferHostRelay` is true and LAN is configured, forwards directly to the Host's
 *   `/print/bluetooth` endpoint without trying local Bluetooth on the client device first.
 * - Otherwise tries direct native Bluetooth SPP first (Android APK / Play Store) with
 *   optional fallback to the Android Host when LAN is enabled.
 */
export async function printViaBluetoothOrHost(params: {
  address: string;
  payloadBase64: string;
  hubWsUrl?: string;
  lanEnabled?: boolean;
  preferHostRelay?: boolean;
}): Promise<LanPrintResult> {
  return enqueueBluetoothPrint(params.address, async () => {
    if (params.preferHostRelay && params.lanEnabled && params.hubWsUrl) {
      return sendBluetoothViaHost({
        address: params.address,
        payloadBase64: params.payloadBase64,
        hubWsUrl: params.hubWsUrl,
      });
    }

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
      const relayed = await sendBluetoothViaHost({
        address: params.address,
        payloadBase64: params.payloadBase64,
        hubWsUrl: params.hubWsUrl,
      });
      if (relayed.ok || relayed.error) {
        return relayed;
      }
    }

    return {
      ok: false,
      error:
        'Impresión Bluetooth directa requiere compilar el APK nativo (Play Store / EAS) o conectarte a una tablet Android Anfitrión.',
    };
  });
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
