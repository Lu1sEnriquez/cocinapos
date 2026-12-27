import type { LanSyncConnectionState } from './lanSync';
import type { ConnectedLanDevice } from './localHost';

export type LanLiveAlertTone = 'success' | 'warning' | 'danger' | 'info';

export interface LanLiveAlert {
  id: string;
  tone: LanLiveAlertTone;
  message: string;
  createdAt: string;
}

/**
 * Produces a concise user-facing alert when a remote device joins the LAN
 * for the first time or comes back after being unseen for > 90 seconds.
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
  if (Number.isFinite(prevMs) && nowMs - prevMs >= 90_000) {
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
