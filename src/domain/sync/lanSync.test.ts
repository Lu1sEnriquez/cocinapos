import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  computeLanReconnectDelayMs,
  countOutboxEntries,
  createEmptyLanOutbox,
  enqueueOfflineCatalog,
  enqueueOfflineOrder,
  formatHubDisplayAddress,
  hubWsUrlToHttpUrl,
  mergeOrderLists,
  mergeOrderRecord,
  normalizeHubWsUrl,
  removeDeliveredFromOutbox,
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

  it('formats hub display addresses by stripping schemes, paths, and default port only', () => {
    expect(formatHubDisplayAddress('')).toBe('');
    expect(formatHubDisplayAddress('   ')).toBe('');
    expect(formatHubDisplayAddress('ws://192.168.1.50:8787')).toBe('192.168.1.50');
    expect(formatHubDisplayAddress('wss://192.168.1.50:8787/ws')).toBe('192.168.1.50');
    expect(formatHubDisplayAddress('http://192.168.1.50:8787/')).toBe('192.168.1.50');
    expect(formatHubDisplayAddress('https://hub.local:8787/sync')).toBe('hub.local');
    expect(formatHubDisplayAddress('ws://192.168.1.50:9000')).toBe('192.168.1.50:9000');
    expect(formatHubDisplayAddress('192.168.1.50:8787')).toBe('192.168.1.50');
    expect(formatHubDisplayAddress('192.168.1.50')).toBe('192.168.1.50');
    expect(formatHubDisplayAddress('ws://192.168.1.50:9000', 9000)).toBe('192.168.1.50');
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

  it('computes capped exponential backoff delays from 1s to 15s', () => {
    expect(computeLanReconnectDelayMs(-1)).toBe(1000);
    expect(computeLanReconnectDelayMs(0)).toBe(1000);
    expect(computeLanReconnectDelayMs(1)).toBe(2000);
    expect(computeLanReconnectDelayMs(2)).toBe(4000);
    expect(computeLanReconnectDelayMs(3)).toBe(8000);
    expect(computeLanReconnectDelayMs(4)).toBe(15000);
    expect(computeLanReconnectDelayMs(12)).toBe(15000);
  });

  it('coalesces offline outbox orders/catalog and preserves newer in-flight edits on ack', () => {
    let outbox = createEmptyLanOutbox();
    expect(countOutboxEntries(outbox)).toBe(0);

    const v1 = makeOrder({
      id: 'o1',
      displayNumber: 'M1-001',
      totalCents: 6000,
      updatedAt: '2026-12-18T14:00:00.000Z',
    });
    const v2 = makeOrder({
      id: 'o1',
      displayNumber: 'M1-001',
      totalCents: 9000,
      updatedAt: '2026-12-18T14:01:00.000Z',
    });
    outbox = enqueueOfflineOrder(outbox, v1);
    outbox = enqueueOfflineOrder(outbox, v2);
    expect(countOutboxEntries(outbox)).toBe(1);
    expect(outbox.ordersById.o1.totalCents).toBe(9000);

    // If an older version (v1) acks while v2 is queued, v2 stays in the outbox
    outbox = removeDeliveredFromOutbox(outbox, {
      orderId: 'o1',
      orderUpdatedAt: v1.updatedAt,
    });
    expect(countOutboxEntries(outbox)).toBe(1);

    // When v2 acks, the order clears cleanly
    outbox = removeDeliveredFromOutbox(outbox, {
      orderId: 'o1',
      orderUpdatedAt: v2.updatedAt,
    });
    expect(countOutboxEntries(outbox)).toBe(0);

    const cat1 = { updatedAt: '2026-12-18T14:00:00.000Z' } as SharedCatalogOverlay;
    const cat2 = { updatedAt: '2026-12-18T14:02:00.000Z' } as SharedCatalogOverlay;
    outbox = enqueueOfflineCatalog(outbox, cat2);
    outbox = enqueueOfflineCatalog(outbox, cat1); // older ignored
    expect(outbox.catalogOverlay?.updatedAt).toBe(cat2.updatedAt);

    outbox = removeDeliveredFromOutbox(outbox, {
      catalogUpdatedAt: cat2.updatedAt,
    });
    expect(countOutboxEntries(outbox)).toBe(0);
  });
});
