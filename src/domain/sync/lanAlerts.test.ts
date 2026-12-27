import { describe, expect, it } from 'vitest';
import {
  DEVICE_STALE_THRESHOLD_MS,
  evaluateDeviceJoinAlert,
  evaluateLanStatusTransitionAlert,
  formatStaleDevicesBannerMessage,
  getStaleConnectedDevices,
} from './lanAlerts';
import type { ConnectedLanDevice } from './localHost';

const makeDevice = (overrides: Partial<ConnectedLanDevice> = {}): ConnectedLanDevice => ({
  senderId: 'dev-m1',
  deviceCode: 'M1',
  deviceName: 'Mesero Juan',
  role: 'WAITER',
  stationIds: [],
  lastSeenAt: '2026-12-26T18:00:00.000Z',
  ipAddress: '192.168.100.14',
  ...overrides,
});

describe('lanAlerts', () => {
  it('emits an info alert when a brand new device joins and stays quiet on routine heartbeats', () => {
    const dev = makeDevice();
    const joinAlert = evaluateDeviceJoinAlert({
      previousDevices: [],
      incomingDevice: dev,
      nowMs: Date.parse('2026-12-26T18:00:10.000Z'),
    });
    expect(joinAlert?.tone).toBe('info');
    expect(joinAlert?.message).toContain('M1 · Mesero Juan');

    const heartbeatAlert = evaluateDeviceJoinAlert({
      previousDevices: [dev],
      incomingDevice: makeDevice({ lastSeenAt: '2026-12-26T18:00:25.000Z' }),
      nowMs: Date.parse('2026-12-26T18:00:25.000Z'),
    });
    expect(heartbeatAlert).toBeNull();
  });

  it('emits a reconnect alert when a previously seen device returns after > 90s', () => {
    const prev = makeDevice({ lastSeenAt: '2026-12-26T18:00:00.000Z' });
    const rejoin = evaluateDeviceJoinAlert({
      previousDevices: [prev],
      incomingDevice: makeDevice({ lastSeenAt: '2026-12-26T18:02:00.000Z' }),
      nowMs: Date.parse('2026-12-26T18:02:00.000Z'),
    });
    expect(rejoin?.tone).toBe('success');
    expect(rejoin?.message).toContain('reconectó');
  });

  it('emits disconnect, reconnect, and flushed-pending alerts in CLIENT mode only', () => {
    const lost = evaluateLanStatusTransitionAlert({
      isClientMode: true,
      prevState: 'CONNECTED',
      nextState: 'DISCONNECTED',
      prevPending: 0,
      nextPending: 0,
    });
    expect(lost?.tone).toBe('danger');

    const flushed = evaluateLanStatusTransitionAlert({
      isClientMode: true,
      prevState: 'CONNECTING',
      nextState: 'CONNECTED',
      prevPending: 2,
      nextPending: 0,
    });
    expect(flushed?.tone).toBe('success');
    expect(flushed?.message).toContain('2 pedidos pendientes');

    const standalone = evaluateLanStatusTransitionAlert({
      isClientMode: false,
      prevState: 'CONNECTED',
      nextState: 'DISCONNECTED',
      prevPending: 0,
      nextPending: 0,
    });
    expect(standalone).toBeNull();
  });

  it('detects stale devices after missed heartbeats and formats Host banner warning', () => {
    const nowMs = Date.parse('2026-12-26T18:02:00.000Z');
    const freshKds = makeDevice({
      senderId: 'kds-1',
      deviceCode: 'K1',
      deviceName: 'Plancha',
      role: 'KDS',
      lastSeenAt: new Date(nowMs - 10_000).toISOString(),
    });
    const staleKds = makeDevice({
      senderId: 'kds-2',
      deviceCode: 'K2',
      deviceName: 'Barra',
      role: 'KDS',
      lastSeenAt: new Date(nowMs - (DEVICE_STALE_THRESHOLD_MS + 12_000)).toISOString(),
    });

    const stale = getStaleConnectedDevices([freshKds, staleKds], nowMs);
    expect(stale.map((d) => d.senderId)).toEqual(['kds-2']);

    const msg = formatStaleDevicesBannerMessage(stale, nowMs);
    expect(msg).toContain('K2 · Barra');
    expect(msg).toContain('Cocina (KDS)');
    expect(msg).toContain('sin señal');
  });
});
