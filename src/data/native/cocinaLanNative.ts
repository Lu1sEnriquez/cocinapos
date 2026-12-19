import { requireOptionalNativeModule } from 'expo-modules-core';
import { PermissionsAndroid, Platform, type Permission } from 'react-native';

export interface NativeHostStatus {
  ok?: boolean;
  running: boolean;
  port: number;
  ipAddress: string;
  urls: string[];
  clientsCount: number;
  error?: string;
}

export interface NativeTcpPrintResult {
  ok: boolean;
  bytesSent?: number;
  error?: string;
}

export interface NativeDiscoveredPrinter {
  address: string;
  port: number;
  latencyMs: number;
}

export interface NativeDiscoverResult {
  ok: boolean;
  port?: number;
  scannedSubnets: string[];
  printers: NativeDiscoveredPrinter[];
  error?: string;
}

export interface PairedBluetoothPrinter {
  name: string;
  address: string;
}

export interface NativeBluetoothListResult {
  ok: boolean;
  devices: PairedBluetoothPrinter[];
  error?: string;
}

interface CocinaLanNativeInterface {
  startHostServer(port: number): Promise<NativeHostStatus>;
  stopHostServer(): Promise<{ ok: boolean; running: boolean }>;
  getHostStatus(): Promise<NativeHostStatus>;
  sendTcpRaw(
    host: string,
    port: number,
    payloadBase64: string,
    timeoutMs: number
  ): Promise<NativeTcpPrintResult>;
  discoverTcpPrinters(port: number, timeoutMs: number): Promise<NativeDiscoverResult>;
  listPairedBluetoothPrinters(): Promise<NativeBluetoothListResult>;
  sendBluetoothRaw(
    address: string,
    payloadBase64: string
  ): Promise<NativeTcpPrintResult>;
}

const nativeModule =
  Platform.OS === 'web'
    ? null
    : requireOptionalNativeModule<CocinaLanNativeInterface>('CocinaLanNative');

/**
 * True when running inside a native Development Build or Production APK/IPA with
 * the `CocinaLanNative` local Expo module compiled in. False inside Expo Go and Web.
 */
export function isNativeLanModuleAvailable(): boolean {
  return nativeModule !== null;
}

export async function startNativeHostServer(port = 8787): Promise<NativeHostStatus> {
  if (!nativeModule) {
    return {
      ok: false,
      running: false,
      port,
      ipAddress: '127.0.0.1',
      urls: [],
      clientsCount: 0,
      error:
        'El servidor embebido sin PC requiere compilar la app nativa (APK / EAS Build). En Expo Go puedes usar un Hub externo o probar en modo individual.',
    };
  }
  return nativeModule.startHostServer(port);
}

export async function stopNativeHostServer(): Promise<{ ok: boolean; running: boolean }> {
  if (!nativeModule) {
    return { ok: true, running: false };
  }
  return nativeModule.stopHostServer();
}

export async function getNativeHostStatus(): Promise<NativeHostStatus> {
  if (!nativeModule) {
    return {
      running: false,
      port: 8787,
      ipAddress: '127.0.0.1',
      urls: [],
      clientsCount: 0,
    };
  }
  return nativeModule.getHostStatus();
}

export async function sendNativeTcpRaw(params: {
  host: string;
  port: number;
  payloadBase64: string;
  timeoutMs?: number;
}): Promise<NativeTcpPrintResult> {
  if (!nativeModule) {
    return {
      ok: false,
      error: 'Socket TCP nativo no disponible en Expo Go / Web.',
    };
  }
  return nativeModule.sendTcpRaw(
    params.host,
    params.port,
    params.payloadBase64,
    params.timeoutMs ?? 4000
  );
}

export async function discoverNativeTcpPrinters(
  port = 9100,
  timeoutMs = 260
): Promise<NativeDiscoverResult> {
  if (!nativeModule) {
    return {
      ok: false,
      scannedSubnets: [],
      printers: [],
      error: 'Escaneo TCP nativo no disponible en Expo Go / Web.',
    };
  }
  return nativeModule.discoverTcpPrinters(port, timeoutMs);
}

async function ensureAndroidBluetoothPermission(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (Platform.OS !== 'android') return { ok: true };
  const apiLevel =
    typeof Platform.Version === 'number'
      ? Platform.Version
      : Number.parseInt(String(Platform.Version), 10) || 0;
  if (apiLevel < 31) return { ok: true };

  const connectPerm = (PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT ??
    'android.permission.BLUETOOTH_CONNECT') as Permission;
  const scanPerm = (PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN ??
    'android.permission.BLUETOOTH_SCAN') as Permission;

  try {
    const alreadyGranted = await PermissionsAndroid.check(connectPerm);
    if (alreadyGranted) return { ok: true };

    const results = await PermissionsAndroid.requestMultiple([connectPerm, scanPerm]);
    if (results[connectPerm] === PermissionsAndroid.RESULTS.GRANTED) {
      return { ok: true };
    }
    return {
      ok: false,
      error:
        'Permite el acceso a Dispositivos cercanos (Bluetooth) para buscar e imprimir en tiqueteras.',
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo verificar el permiso de Bluetooth en Android.',
    };
  }
}

export async function listNativeBluetoothPrinters(): Promise<NativeBluetoothListResult> {
  if (!nativeModule) {
    return {
      ok: false,
      devices: [],
      error:
        'Bluetooth directo requiere la app compilada (APK nativo / Play Store).',
    };
  }
  const perm = await ensureAndroidBluetoothPermission();
  if (!perm.ok) {
    return {
      ok: false,
      devices: [],
      error: perm.error,
    };
  }
  return nativeModule.listPairedBluetoothPrinters();
}

export async function sendNativeBluetoothRaw(params: {
  address: string;
  payloadBase64: string;
}): Promise<NativeTcpPrintResult> {
  if (!nativeModule) {
    return {
      ok: false,
      error:
        'Impresión Bluetooth directa requiere la app compilada (APK nativo / Play Store).',
    };
  }
  const perm = await ensureAndroidBluetoothPermission();
  if (!perm.ok) {
    return {
      ok: false,
      error: perm.error,
    };
  }
  return nativeModule.sendBluetoothRaw(params.address, params.payloadBase64);
}
