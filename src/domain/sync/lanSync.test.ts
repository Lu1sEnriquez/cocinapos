import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  hubWsUrlToHttpUrl,
  mergeOrderLists,
  mergeOrderRecord,
  normalizeHubWsUrl,
  sanitizeDeviceCode,
  shouldAcceptCatalogOverlay,
  type SharedCatalogOverlay,
} from './lanSync';

function makeOrder(
  overrides: Partial<PersistedOrderRecord> & { id: string; displayNumber: string }
): PersistedOrderRecord {
  const { id, displayNumber, ...rest } = overrides;
  return {
    id,
    storeId: 's1',
    deviceId: 'd1',
    businessDate: '2026-12-14',
    displayNumber,
    source: 'POS',
    approvalStatus: 'APPROVED',
    status: 'OPEN',
    diningOptionId: 'do-1',
    tableId: null,
    customerId: null,
    customerNameSnapshot: null,
    customerPhoneSnapshot: null,
    orderName: `Mostrador ${displayNumber}`,
    subtotalCents: 10000,
    discountCents: 0,
    taxCents: 0,
    tipCents: 0,
    totalCents: 10000,
    paidCents: 0,
    notes: null,
    createdBy: 'u1',
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
    closedAt: null,
    batches: [],
    items: [],
    ...rest,
  };
}

describe('lanSync domain helpers', () => {
  it('normalizes hub WebSocket and HTTP URLs cleanly', () => {
    expect(normalizeHubWsUrl('')).toBe('ws://localhost:8787');
    expect(normalizeHubWsUrl('', '192.168.1.50')).toBe('ws://192.168.1.50:8787');
    expect(normalizeHubWsUrl('192.168.1.25')).toBe('ws://192.168.1.25:8787');
    expect(normalizeHubWsUrl('http://10.0.0.5:9000/')).toBe('ws://10.0.0.5:9000');
    expect(normalizeHubWsUrl('https://hub.local/ws')).toBe('wss://hub.local:8787');
    expect(hubWsUrlToHttpUrl('ws://192.168.1.25:8787')).toBe('http://192.168.1.25:8787');
    expect(hubWsUrlToHttpUrl('wss://hub.local:8787')).toBe('https://hub.local:8787');
  });

  it('sanitizes terminal device codes to uppercase alphanumeric max 6 chars', () => {
    expect(sanitizeDeviceCode(' m-1 ')).toBe('M1');
    expect(sanitizeDeviceCode('caja12345')).toBe('CAJA12');
    expect(sanitizeDeviceCode('---')).toBe('A');
  });

  it('merges orders by updatedAt and preserves PAID status against newer OPEN KDS updates', () => {
    const localPaid = makeOrder({
      id: 'o1',
      displayNumber: 'A-001',
      status: 'PAID',
      paidCents: 10000,
      tipCents: 1500,
      updatedAt: '2026-12-14T10:05:00.000Z',
      closedAt: '2026-12-14T10:05:00.000Z',
    });
    const incomingKdsReady = makeOrder({
      id: 'o1',
      displayNumber: 'A-001',
      status: 'OPEN',
      paidCents: 0,
      notes: 'Listo en plancha',
      updatedAt: '2026-12-14T10:06:00.000Z',
    });

    const merged = mergeOrderRecord(localPaid, incomingKdsReady);
    expect(merged.status).toBe('PAID');
    expect(merged.paidCents).toBe(10000);
    expect(merged.tipCents).toBe(1500);
    expect(merged.notes).toBe('Listo en plancha');
    expect(merged.closedAt).toBe('2026-12-14T10:05:00.000Z');
  });

  it('merges order lists and reports changed orders sorted newest-first', () => {
    const local = [
      makeOrder({ id: 'o1', displayNumber: 'A-001', createdAt: '2026-12-14T10:00:00.000Z' }),
    ];
    const incoming = [
      makeOrder({ id: 'o1', displayNumber: 'A-001', createdAt: '2026-12-14T10:00:00.000Z' }),
      makeOrder({ id: 'o2', displayNumber: 'M1-001', createdAt: '2026-12-14T10:10:00.000Z' }),
    ];

    const res = mergeOrderLists(local, incoming);
    expect(res.merged.map((o) => o.id)).toEqual(['o2', 'o1']);
    expect(res.changedOrders.map((o) => o.id)).toEqual(['o2']);
  });

  it('accepts catalog overlay only when incoming updatedAt is strictly newer', () => {
    const overlay = { updatedAt: '2026-12-14T10:05:00.000Z' } as SharedCatalogOverlay;
    expect(shouldAcceptCatalogOverlay(null, overlay)).toBe(true);
    expect(shouldAcceptCatalogOverlay('2026-12-14T10:04:00.000Z', overlay)).toBe(true);
    expect(shouldAcceptCatalogOverlay('2026-12-14T10:05:00.000Z', overlay)).toBe(false);
    expect(shouldAcceptCatalogOverlay('2026-12-14T10:06:00.000Z', overlay)).toBe(false);
  });
});
