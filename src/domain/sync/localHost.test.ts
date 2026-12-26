import { describe, expect, it } from 'vitest';
import {
  buildPairingQrPayload,
  parsePairingQrPayload,
  pruneStaleConnectedDevices,
  upsertConnectedDevice,
  type ConnectedLanDevice,
} from './localHost';

describe('localHost QR pairing', () => {
  it('encodes and decodes cocina://pair QR payloads cleanly', () => {
    const qr = buildPairingQrPayload({
      hubUrl: '192.168.100.12',
      storeName: 'Taquería El Buen Sabor',
      hostDeviceName: 'Tablet Caja 1',
    });

    expect(qr).toContain('cocina://pair?');
    const parsed = parsePairingQrPayload(qr);
    expect(parsed).toEqual({
      hubUrl: 'ws://192.168.100.12:8787',
      storeName: 'Taquería El Buen Sabor',
      hostDeviceName: 'Tablet Caja 1',
    });
  });

  it('accepts bare LAN IPv4 addresses and ws:// URLs while rejecting unrelated web URLs', () => {
    expect(parsePairingQrPayload('192.168.1.50')).toEqual({
      hubUrl: 'ws://192.168.1.50:8787',
      storeName: null,
      hostDeviceName: null,
    });

    expect(parsePairingQrPayload('ws://10.0.0.4:9000')).toEqual({
      hubUrl: 'ws://10.0.0.4:9000',
      storeName: null,
      hostDeviceName: null,
    });

    expect(parsePairingQrPayload('https://example.com/menu')).toBeNull();
    expect(parsePairingQrPayload('')).toBeNull();
  });
});

describe('connected devices registry', () => {
  it('upserts by senderId sorted by deviceCode and prunes stale entries', () => {
    const base: ConnectedLanDevice[] = [
      {
        senderId: 's-2',
        deviceCode: 'M1',
        deviceName: 'Cel Mesero 1',
        role: 'WAITER',
        stationIds: [],
        lastSeenAt: '2026-12-17T15:00:00.000Z',
      },
    ];

    const updated = upsertConnectedDevice(base, {
      senderId: 's-1',
      deviceCode: 'k1',
      deviceName: 'Tablet Plancha',
      role: 'KDS',
      stationIds: ['st-plancha'],
      lastSeenAt: '2026-12-17T15:04:00.000Z',
    });

    expect(updated.map((d) => d.deviceCode)).toEqual(['K1', 'M1']);

    const activeOnly = pruneStaleConnectedDevices(
      updated,
      Date.parse('2026-12-17T15:05:00.000Z'),
      120_000
    );
    expect(activeOnly.map((d) => d.deviceCode)).toEqual(['K1']);
  });

  it('preserves previous ipAddress when subsequent updates omit it and overwrites on new ipAddress', () => {
    const first = upsertConnectedDevice([], {
      senderId: 's-1',
      deviceCode: 'M1',
      deviceName: 'Cel Mesero 1',
      role: 'WAITER',
      stationIds: [],
      lastSeenAt: '2026-12-17T15:00:00.000Z',
      ipAddress: '192.168.1.42',
    });
    expect(first[0]?.ipAddress).toBe('192.168.1.42');

    // Update without ipAddress preserves previous known IP
    const preservedMissing = upsertConnectedDevice(first, {
      senderId: 's-1',
      deviceCode: 'M1',
      deviceName: 'Cel Mesero 1',
      role: 'WAITER',
      stationIds: [],
      lastSeenAt: '2026-12-17T15:01:00.000Z',
    });
    expect(preservedMissing[0]?.ipAddress).toBe('192.168.1.42');

    // Update with null/blank ipAddress still preserves previous known IP
    const preservedBlank = upsertConnectedDevice(preservedMissing, {
      senderId: 's-1',
      deviceCode: 'M1',
      deviceName: 'Cel Mesero 1',
      role: 'WAITER',
      stationIds: [],
      lastSeenAt: '2026-12-17T15:02:00.000Z',
      ipAddress: '   ',
    });
    expect(preservedBlank[0]?.ipAddress).toBe('192.168.1.42');

    // Update with a new valid ipAddress replaces the old IP
    const replaced = upsertConnectedDevice(preservedBlank, {
      senderId: 's-1',
      deviceCode: 'M1',
      deviceName: 'Cel Mesero 1',
      role: 'WAITER',
      stationIds: [],
      lastSeenAt: '2026-12-17T15:03:00.000Z',
      ipAddress: '192.168.1.99',
    });
    expect(replaced[0]?.ipAddress).toBe('192.168.1.99');
  });
});
