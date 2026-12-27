import type { LanSyncConnectionState } from './lanSync';
import type { ConnectedLanDevice } from './localHost';

export type LanLiveAlertTone = 'success' | 'warning' | 'danger' | 'info';

export interface LanLiveAlert {
  id: string;
  tone: LanLiveAlertTone;
  message: string;
  createdAt: string;
}

export const DEVICE_STALE_THRESHOLD_MS = 38_000;

const DEVICE_ROLE_SHORT_LABEL: Record<ConnectedLanDevice['role'], string> = {
  POS: 'Caja',
  WAITER: 'Mesero',
  KDS: 'Cocina (KDS)',
  DELIVERY: 'Entrega',
  ADMIN: 'Admin',
};

/**
 * Returns connected devices that have stopped sending heartbeats for longer than
 * `thresholdMs` (default 38s — ~3 missed 12s client heartbeats).
 */
export function getStaleConnectedDevices(
  devices: readonly ConnectedLanDevice[],
  nowMs: number = Date.now(),
  thresholdMs: number = DEVICE_STALE_THRESHOLD_MS
): ConnectedLanDevice[] {
  return devices.filter((device) => {
    const lastSeenMs = Date.parse(device.lastSeenAt);
    if (!Number.isFinite(lastSeenMs)) return false;
    return nowMs - lastSeenMs >= thresholdMs;
  });
}

/**
 * Formats a concise persistent Host banner message when one or more LAN devices go silent.
 */
export function formatStaleDevicesBannerMessage(
  staleDevices: readonly ConnectedLanDevice[],
  nowMs: number = Date.now()
): string {
  if (staleDevices.length === 0) return '';
  if (staleDevices.length === 1) {
    const dev = staleDevices[0]!;
    const roleLabel = DEVICE_ROLE_SHORT_LABEL[dev.role] ?? dev.role;
    const elapsedSec = Math.max(
      1,
      Math.round((nowMs - Date.parse(dev.lastSeenAt)) / 1000)
    );
    const agoLabel =
      elapsedSec < 90
        ? `hace ${elapsedSec} s`
        : `hace ${Math.max(1, Math.round(elapsedSec / 60))} min`;
    const base = `${dev.deviceCode} · ${dev.deviceName} (${roleLabel}) sin señal ${agoLabel}`;
    return dev.role === 'KDS' ? `${base} · revisa la tablet` : base;
  }
  const hasKds = staleDevices.some((d) => d.role === 'KDS');
  const names = staleDevices
    .slice(0, 2)
    .map((d) => `${d.deviceCode} · ${DEVICE_ROLE_SHORT_LABEL[d.role] ?? d.deviceName}`)
    .join(', ');
  const extra = staleDevices.length > 2 ? ` (+${staleDevices.length - 2})` : '';
  return `${staleDevices.length} equipos sin señal: ${names}${extra}${
    hasKds ? ' · revisa Cocina' : ''
  }`;
}

/**
 * Produces a concise user-facing alert when a remote device joins the LAN
 * for the first time or comes back after being unseen past the stale threshold.
 */
export function evaluateDeviceJoinAlert(params: {
  previousDevices: readonly ConnectedLanDevice[];
  incomingDevice: ConnectedLanDevice;
  nowMs?: number;
}): LanLiveAlert | null {
  const { previousDevices, incomingDevice } = params;
  const nowMs = params.nowMs ?? Date.now();
  const prev = previousDevices.find((d) => d.senderId === incomingDevice.senderId);
  const label = `${incomingDevice.deviceCode} · ${incomingDevice.deviceName}`.trim();

  if (!prev) {
    return {
      id: `join-${incomingDevice.senderId}-${nowMs}`,
      tone: 'info',
      message: `${label} se conectó a la red local`,
      createdAt: new Date(nowMs).toISOString(),
    };
  }

  const prevMs = Date.parse(prev.lastSeenAt);
  if (Number.isFinite(prevMs) && nowMs - prevMs >= DEVICE_STALE_THRESHOLD_MS) {
    return {
      id: `rejoin-${incomingDevice.senderId}-${nowMs}`,
      tone: 'success',
      message: `${label} se reconectó`,
      createdAt: new Date(nowMs).toISOString(),
    };
  }

  return null;
}

/**
 * Produces a concise alert when LAN connection state or pending offline outbox changes
 * on a CLIENT device (never noisy during standalone mode).
 */
export function evaluateLanStatusTransitionAlert(params: {
  isClientMode: boolean;
  prevState: LanSyncConnectionState;
  nextState: LanSyncConnectionState;
  prevPending: number;
  nextPending: number;
  nowMs?: number;
}): LanLiveAlert | null {
  const { isClientMode, prevState, nextState, prevPending, nextPending } = params;
  if (!isClientMode) return null;
  const nowMs = params.nowMs ?? Date.now();

  if (prevPending > 0 && nextPending === 0 && nextState === 'CONNECTED') {
    return {
      id: `flushed-${nowMs}`,
      tone: 'success',
      message:
        prevPending === 1
          ? '1 pedido pendiente se sincronizó con Caja'
          : `${prevPending} pedidos pendientes se sincronizaron con Caja`,
      createdAt: new Date(nowMs).toISOString(),
    };
  }

  if (
    prevState !== 'CONNECTED' &&
    nextState === 'CONNECTED' &&
    prevState !== 'OFF'
  ) {
    return {
      id: `connected-${nowMs}`,
      tone: 'success',
      message: 'Reconectado a Caja principal',
      createdAt: new Date(nowMs).toISOString(),
    };
  }

  if (
    prevState === 'CONNECTED' &&
    (nextState === 'DISCONNECTED' || nextState === 'ERROR')
  ) {
    return {
      id: `lost-${nowMs}`,
      tone: 'danger',
      message: 'Se perdió conexión con Caja principal · reconectando...',
      createdAt: new Date(nowMs).toISOString(),
    };
  }

  return null;
}
