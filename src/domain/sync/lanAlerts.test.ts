import { describe, expect, it } from 'vitest';
import {
  evaluateDeviceJoinAlert,
  evaluateLanStatusTransitionAlert,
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
});
