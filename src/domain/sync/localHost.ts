import type { DeviceMode } from '../../data/device-config/schemas';
import { normalizeHubWsUrl, sanitizeDeviceCode } from './lanSync';

export type LanNetworkRole = 'STANDALONE' | 'HOST' | 'CLIENT';

export interface PairingQrData {
  hubUrl: string;
  storeName: string | null;
  hostDeviceName: string | null;
}

export interface ConnectedLanDevice {
  senderId: string;
  deviceCode: string;
  deviceName: string;
  role: DeviceMode;
  stationIds: string[];
  lastSeenAt: string;
  ipAddress?: string | null;
}

const PRIVATE_IP_OR_LOCAL_RE =
  /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d{1,5})?$/i;

/**
 * Encodes local host connection details into a compact URI suitable for QR scanning.
 */
export function buildPairingQrPayload(params: {
  hubUrl: string;
  storeName?: string | null;
  hostDeviceName?: string | null;
}): string {
  const normalizedHub = normalizeHubWsUrl(params.hubUrl);
  const queryParts: string[] = [`hub=${encodeURIComponent(normalizedHub)}`];
  const cleanStore = params.storeName?.trim();
  if (cleanStore) {
    queryParts.push(`store=${encodeURIComponent(cleanStore.slice(0, 48))}`);
  }
  const cleanHost = params.hostDeviceName?.trim();
  if (cleanHost) {
    queryParts.push(`host=${encodeURIComponent(cleanHost.slice(0, 40))}`);
  }
  return `cocina://pair?${queryParts.join('&')}`;
}

/**
 * Parses a scanned QR string or pasted address into a validated PairingQrData object.
 * Supports `cocina://pair?...`, JSON `{ hubUrl }`, `ws://...`, or bare LAN IP addresses.
 */
export function parsePairingQrPayload(raw: string): PairingQrData | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase().startsWith('cocina://pair')) {
    const queryIdx = trimmed.indexOf('?');
    if (queryIdx === -1) return null;
    const queryString = trimmed.slice(queryIdx + 1);
    const params = new URLSearchParams(queryString);
    const hubRaw = params.get('hub')?.trim();
    if (!hubRaw) return null;
    return {
      hubUrl: normalizeHubWsUrl(hubRaw),
      storeName: params.get('store')?.trim() || null,
      hostDeviceName: params.get('host')?.trim() || null,
    };
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        hubUrl?: unknown;
        storeName?: unknown;
        hostDeviceName?: unknown;
      };
      if (typeof parsed.hubUrl === 'string' && parsed.hubUrl.trim().length > 0) {
        return {
          hubUrl: normalizeHubWsUrl(parsed.hubUrl),
          storeName:
            typeof parsed.storeName === 'string' && parsed.storeName.trim()
              ? parsed.storeName.trim()
              : null,
          hostDeviceName:
            typeof parsed.hostDeviceName === 'string' && parsed.hostDeviceName.trim()
              ? parsed.hostDeviceName.trim()
              : null,
        };
      }
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return {
      hubUrl: normalizeHubWsUrl(trimmed),
      storeName: null,
      hostDeviceName: null,
    };
  }

  const strippedHttp = trimmed.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (PRIVATE_IP_OR_LOCAL_RE.test(strippedHttp)) {
    return {
      hubUrl: normalizeHubWsUrl(strippedHttp),
      storeName: null,
      hostDeviceName: null,
    };
  }

  return null;
}

export function upsertConnectedDevice(
  list: readonly ConnectedLanDevice[],
  incoming: ConnectedLanDevice
): ConnectedLanDevice[] {
  const existing = list.find((d) => d.senderId === incoming.senderId);
  const incomingIp = incoming.ipAddress?.trim() || null;
  const resolvedIp = incomingIp ?? existing?.ipAddress ?? null;

  const normalized: ConnectedLanDevice = {
    ...incoming,
    deviceCode: sanitizeDeviceCode(incoming.deviceCode),
    deviceName: incoming.deviceName.trim() || 'Terminal POS',
    ipAddress: resolvedIp,
  };
  const next = list.filter((d) => d.senderId !== normalized.senderId);
  next.push(normalized);
  return next.sort((a, b) => a.deviceCode.localeCompare(b.deviceCode));
}

export function pruneStaleConnectedDevices(
  list: readonly ConnectedLanDevice[],
  nowMs: number,
  maxAgeMs = 120_000
): ConnectedLanDevice[] {
  return list.filter((d) => {
    const ts = Date.parse(d.lastSeenAt);
    if (Number.isNaN(ts)) return false;
    return nowMs - ts <= maxAgeMs;
  });
}

export function formatDeviceRoleLabel(role: DeviceMode): string {
  switch (role) {
    case 'POS':
      return 'Caja / TPV';
    case 'WAITER':
      return 'Mesero';
    case 'KDS':
      return 'Cocina (KDS)';
    case 'DELIVERY':
      return 'Pantalla Entrega';
    case 'ADMIN':
      return 'Administración';
  }
}
