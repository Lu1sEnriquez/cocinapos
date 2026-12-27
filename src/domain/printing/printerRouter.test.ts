import { describe, expect, it } from 'vitest';
import type { PrinterConfig } from '../../data/device-config/schemas';
import type { PersistedOrderRecord } from '../../data/repository';
import type { OrderItemDraft } from '../types';
import {
  buildEscPosPayload,
  encodeEscPosPayloadBase64,
  ESC_POS_CASH_DRAWER_KICK,
} from './escpos';
import {
  buildKitchenPrintJobs,
  buildTestTicketLines,
  mergeRemoteSharedPrinters,
  resolvePrintersForDevice,
  validatePrinterInput,
} from './printerRouter';

function makeOrderItem(
  id: string,
  stationId: string | null,
  name: string,
  kitchenBatchId: string | null = 'b1'
): OrderItemDraft {
  return {
    id,
    orderId: 'o1',
    kitchenBatchId,
    parentItemId: null,
    comboSlotId: null,
    productId: 'p1',
    variantId: 'v1',
    stationId,
    productNameSnapshot: name,
    variantNameSnapshot: null,
    seatNumber: 1,
    courseNumber: 1,
    quantity: 1,
    unitPriceCents: 2500,
    allocatedPriceCents: 2500,
    unitCostCents: 800,
    discountCents: 0,
    taxCents: 0,
    totalCents: 2500,
    prepMinutes: 5,
    prepStatus: 'COOKING',
    fireAt: null,
    startedAt: null,
    readyAt: null,
    servedAt: null,
    notes: null,
    hasAllergy: false,
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    modifiers: [],
  };
}

const BASE_ORDER: PersistedOrderRecord = {
  id: 'o1',
  storeId: 's1',
  deviceId: 'd1',
  businessDate: '2026-12-14',
  displayNumber: 'A-001',
  source: 'POS',
  approvalStatus: 'APPROVED',
  status: 'OPEN',
  diningOptionId: 'do1',
  tableId: null,
  orderName: 'Mesa 3',
  subtotalCents: 5000,
  discountCents: 0,
  taxCents: 0,
  tipCents: 0,
  totalCents: 5000,
  paidCents: 0,
  notes: null,
  createdBy: 'u1',
  createdAt: '2026-12-14T10:00:00.000Z',
  updatedAt: '2026-12-14T10:00:00.000Z',
  closedAt: null,
  batches: [{ id: 'b1', orderId: 'o1', batchNumber: 1, sentBy: 'u1', sentAt: '2026-12-14T10:00:00.000Z', recallCount: 0 }],
  items: [
    makeOrderItem('i1', 'st-plancha', 'Taco al Pastor', 'b1'),
    makeOrderItem('i2', 'st-plancha', 'Gringa de Asada', 'b2'),
  ],
};

describe('printerRouter and ESC/POS binary encoding', () => {
  it('preserves cash drawer kick raw bytes 0x1B 0x70 0x00 0x19 0xFA through Base64 encoding', () => {
    const payload = buildEscPosPayload(['¡Gracias! Peña'], { openCashDrawer: true });
    const b64 = encodeEscPosPayloadBase64(payload);
    const decoded = atob(b64);

    // Starts with ESC @ (0x1B 0x40) followed by drawer kick bytes
    expect(decoded.charCodeAt(0)).toBe(0x1b);
    expect(decoded.charCodeAt(1)).toBe(0x40);
    expect(decoded.slice(2, 2 + ESC_POS_CASH_DRAWER_KICK.length)).toBe(
      ESC_POS_CASH_DRAWER_KICK
    );
    expect(decoded).toContain('!Gracias! Pena');
  });

  it('routes kitchen tickets to matching stations and skips printers with zero matching items', () => {
    const printers: PrinterConfig[] = [
      {
        id: 'pr-plancha',
        name: 'Tiquetera Plancha',
        connectionType: 'TCP_LAN',
        address: '192.168.1.201',
        port: 9100,
        paperWidthMm: 80,
        printsReceipts: false,
        printsKitchen: true,
        opensCashDrawer: false,
        stationIds: ['st-plancha'],
        isEnabled: true,
      },
      {
        id: 'pr-barra',
        name: 'Tiquetera Barra',
        connectionType: 'TCP_LAN',
        address: '192.168.1.202',
        port: 9100,
        paperWidthMm: 58,
        printsReceipts: false,
        printsKitchen: true,
        opensCashDrawer: false,
        stationIds: ['st-barra'],
        isEnabled: true,
      },
    ];

    const jobs = buildKitchenPrintJobs({
      printers,
      order: BASE_ORDER,
      stations: [
        { id: 'st-plancha', name: 'Plancha' },
        { id: 'st-barra', name: 'Barra' },
      ],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: 'b1',
    });

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.printer.id).toBe('pr-plancha');
    expect(jobs[0]?.lines.join('\n')).toContain('Taco al Pastor');
    expect(jobs[0]?.lines.join('\n')).not.toContain('Gringa de Asada');
  });

  it('routes to BLUETOOTH kitchen printers and supports grouping and single-item tickets', () => {
    const orderWithDupes: PersistedOrderRecord = {
      ...BASE_ORDER,
      items: [
        makeOrderItem('i1', 'st-plancha', 'Taco al Pastor', 'b1'),
        makeOrderItem('i2', 'st-plancha', 'Taco al Pastor', 'b1'),
      ],
    };

    const groupedJobs = buildKitchenPrintJobs({
      printers: [
        {
          id: 'pr-bt',
          name: 'BT Cocina',
          connectionType: 'BLUETOOTH',
          address: 'AA:BB:CC:DD:EE:FF',
          port: 9100,
          paperWidthMm: 58,
          printsReceipts: false,
          printsKitchen: true,
          groupIdenticalKitchenItems: true,
          opensCashDrawer: false,
          stationIds: ['st-plancha'],
          isEnabled: true,
        },
      ],
      order: orderWithDupes,
      stations: [{ id: 'st-plancha', name: 'Plancha' }],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: 'b1',
    });
    expect(groupedJobs).toHaveLength(1);
    expect(groupedJobs[0]?.lines.join('\n')).toContain('2x Taco al Pastor');

    const singleItemJobs = buildKitchenPrintJobs({
      printers: [
        {
          id: 'pr-single',
          name: 'Etiquetas',
          connectionType: 'BLUETOOTH',
          address: 'AA:BB:CC:DD:EE:FF',
          port: 9100,
          paperWidthMm: 58,
          printsReceipts: false,
          printsKitchen: true,
          printSingleItemPerTicket: true,
          opensCashDrawer: false,
          stationIds: ['st-plancha'],
          isEnabled: true,
        },
      ],
      order: orderWithDupes,
      stations: [{ id: 'st-plancha', name: 'Plancha' }],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: 'b1',
    });
    expect(singleItemJobs).toHaveLength(2);
    expect(singleItemJobs[0]?.lines.join('\n')).toContain('1x Taco al Pastor');
    expect(singleItemJobs[1]?.lines.join('\n')).toContain('1x Taco al Pastor');
  });

  it('emits one separate print job per active group when a printer handles 2 groups', () => {
    const mixedOrder: PersistedOrderRecord = {
      ...BASE_ORDER,
      items: [
        makeOrderItem('i1', 'st-plancha', 'Taco de Asada', 'b1'),
        makeOrderItem('i2', 'st-barra', 'Agua de Horchata', 'b1'),
      ],
    };

    const jobs = buildKitchenPrintJobs({
      printers: [
        {
          id: 'pr-shared',
          name: 'Tiquetera Única',
          connectionType: 'TCP_LAN',
          address: '192.168.1.210',
          port: 9100,
          paperWidthMm: 80,
          printsReceipts: false,
          printsKitchen: true,
          opensCashDrawer: false,
          stationIds: ['st-plancha', 'st-barra'],
          isEnabled: true,
        },
      ],
      order: mixedOrder,
      stations: [
        { id: 'st-plancha', name: 'Plancha' },
        { id: 'st-barra', name: 'Barra' },
      ],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: 'b1',
    });

    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.lines.join('\n')).toContain('COMANDA PLANCHA');
    expect(jobs[0]?.lines.join('\n')).toContain('Taco de Asada');
    expect(jobs[0]?.lines.join('\n')).not.toContain('Agua de Horchata');
    expect(jobs[1]?.lines.join('\n')).toContain('COMANDA BARRA');
    expect(jobs[1]?.lines.join('\n')).toContain('Agua de Horchata');
    expect(jobs[1]?.lines.join('\n')).not.toContain('Taco de Asada');
  });

  it('validates printer input and builds test ticket lines', () => {
    expect(() =>
      validatePrinterInput({ name: '  ', address: '192.168.1.200', port: 9100 })
    ).toThrow(/nombre/i);
    expect(() =>
      validatePrinterInput({ name: 'Caja', address: '192.168.1.200', port: 70000 })
    ).toThrow(/puerto/i);

    const valid = validatePrinterInput({
      name: ' Caja ',
      address: ' 192.168.1.200 ',
      port: 9100,
    });
    expect(valid).toEqual({ name: 'Caja', address: '192.168.1.200', port: 9100 });

    const lines = buildTestTicketLines(
      {
        id: 'p1',
        name: 'Caja',
        connectionType: 'TCP_LAN',
        address: '192.168.1.200',
        port: 9100,
        paperWidthMm: 58,
        printsReceipts: true,
        printsKitchen: false,
        opensCashDrawer: true,
        stationIds: [],
        isEnabled: true,
      },
      'Sucursal Centro'
    );
    expect(lines.join('\n')).toContain('192.168.1.200:9100');
  });

  it('resolves device-aware receipt/prebill printers with LOCAL_ONLY priority, hiding other devices, and SHARED fallback', () => {
    const sharedReceipt: PrinterConfig = {
      id: 'pr-shared',
      name: 'Caja Principal',
      connectionType: 'TCP_LAN',
      printerScope: 'SHARED',
      ownerDeviceCode: null,
      address: '192.168.1.100',
      port: 9100,
      paperWidthMm: 80,
      printsReceipts: true,
      printsKitchen: false,
      opensCashDrawer: true,
      stationIds: [],
      isEnabled: true,
    };
    const m1Belt: PrinterConfig = {
      id: 'pr-m1-belt',
      name: 'Portátil Mesero 1',
      connectionType: 'BLUETOOTH',
      printerScope: 'LOCAL_ONLY',
      ownerDeviceCode: 'M1',
      address: '11:22:33:44:55:66',
      port: 9100,
      paperWidthMm: 58,
      printsReceipts: true,
      printsKitchen: false,
      opensCashDrawer: false,
      stationIds: [],
      isEnabled: true,
    };
    const m2Belt: PrinterConfig = {
      id: 'pr-m2-belt',
      name: 'Portátil Mesero 2',
      connectionType: 'BLUETOOTH',
      printerScope: 'LOCAL_ONLY',
      ownerDeviceCode: 'm2',
      address: 'AA:BB:CC:DD:EE:11',
      port: 9100,
      paperWidthMm: 58,
      printsReceipts: true,
      printsKitchen: false,
      opensCashDrawer: false,
      stationIds: [],
      isEnabled: true,
    };
    const disabledLocal: PrinterConfig = {
      ...m1Belt,
      id: 'pr-m1-disabled',
      isEnabled: false,
    };

    const all = [sharedReceipt, m1Belt, m2Belt, disabledLocal];

    // M1 gets its own LOCAL_ONLY first, then SHARED, never M2's LOCAL_ONLY
    const forM1Receipt = resolvePrintersForDevice(all, ' m1 ', 'RECEIPT');
    expect(forM1Receipt.map((p) => p.id)).toEqual(['pr-m1-belt', 'pr-shared']);

    const forM1Prebill = resolvePrintersForDevice(all, 'M1', 'PREBILL');
    expect(forM1Prebill.map((p) => p.id)).toEqual(['pr-m1-belt', 'pr-shared']);

    // Device A (no local printer) falls back cleanly to SHARED only
    const forAReceipt = resolvePrintersForDevice(all, 'A', 'RECEIPT');
    expect(forAReceipt.map((p) => p.id)).toEqual(['pr-shared']);
  });

  it('combines matching LOCAL_ONLY and SHARED kitchen printers and respects currentDeviceCode in buildKitchenPrintJobs', () => {
    const sharedKitchen: PrinterConfig = {
      id: 'pr-kitchen-shared',
      name: 'Plancha Compartida',
      connectionType: 'TCP_LAN',
      printerScope: 'SHARED',
      address: '192.168.1.201',
      port: 9100,
      paperWidthMm: 80,
      printsReceipts: false,
      printsKitchen: true,
      opensCashDrawer: false,
      stationIds: ['st-plancha'],
      isEnabled: true,
    };
    const localKitchenA: PrinterConfig = {
      id: 'pr-kitchen-a',
      name: 'Comandera Local A',
      connectionType: 'BLUETOOTH',
      printerScope: 'LOCAL_ONLY',
      ownerDeviceCode: 'A',
      address: 'AA:AA:AA:AA:AA:01',
      port: 9100,
      paperWidthMm: 58,
      printsReceipts: false,
      printsKitchen: true,
      opensCashDrawer: false,
      stationIds: ['st-plancha'],
      isEnabled: true,
    };
    const localKitchenB: PrinterConfig = {
      id: 'pr-kitchen-b',
      name: 'Comandera Local B',
      connectionType: 'BLUETOOTH',
      printerScope: 'LOCAL_ONLY',
      ownerDeviceCode: 'B',
      address: 'BB:BB:BB:BB:BB:02',
      port: 9100,
      paperWidthMm: 58,
      printsReceipts: false,
      printsKitchen: true,
      opensCashDrawer: false,
      stationIds: ['st-plancha'],
      isEnabled: true,
    };

    const kitchenResolved = resolvePrintersForDevice(
      [sharedKitchen, localKitchenA, localKitchenB],
      'A',
      'KITCHEN'
    );
    expect(kitchenResolved.map((p) => p.id)).toEqual([
      'pr-kitchen-a',
      'pr-kitchen-shared',
    ]);

    const jobs = buildKitchenPrintJobs({
      printers: [sharedKitchen, localKitchenA, localKitchenB],
      order: BASE_ORDER,
      stations: [{ id: 'st-plancha', name: 'Plancha' }],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: 'b1',
      currentDeviceCode: 'A',
    });
    expect(jobs.map((j) => j.printer.id)).toEqual([
      'pr-kitchen-a',
      'pr-kitchen-shared',
    ]);
  });

  it('merges remote SHARED printers while keeping all local LOCAL_ONLY printers intact', () => {
    const localSharedOld: PrinterConfig = {
      id: 'pr-shared-old',
      name: 'Vieja Compartida',
      connectionType: 'TCP_LAN',
      printerScope: 'SHARED',
      ownerDeviceCode: null,
      address: '192.168.1.50',
      port: 9100,
      paperWidthMm: 80,
      printsReceipts: true,
      printsKitchen: false,
      opensCashDrawer: false,
      stationIds: [],
      isEnabled: true,
    };
    const localBelt: PrinterConfig = {
      id: 'pr-local-belt',
      name: 'Mi Portátil BT',
      connectionType: 'BLUETOOTH',
      printerScope: 'LOCAL_ONLY',
      ownerDeviceCode: 'M1',
      address: '10:20:30:40:50:60',
      port: 9100,
      paperWidthMm: 58,
      printsReceipts: true,
      printsKitchen: false,
      opensCashDrawer: false,
      stationIds: [],
      isEnabled: true,
    };
    const incomingSharedNew: PrinterConfig = {
      id: 'pr-shared-new',
      name: 'Nueva Barra',
      connectionType: 'TCP_LAN',
      printerScope: 'SHARED',
      ownerDeviceCode: null,
      address: '192.168.1.210',
      port: 9100,
      paperWidthMm: 80,
      printsReceipts: false,
      printsKitchen: true,
      opensCashDrawer: false,
      stationIds: [],
      isEnabled: true,
    };
    const incomingStrayLocal: PrinterConfig = {
      ...localBelt,
      id: 'pr-host-private',
      ownerDeviceCode: 'HOST',
    };

    const merged = mergeRemoteSharedPrinters(
      [localSharedOld, localBelt],
      [incomingSharedNew, incomingStrayLocal]
    );

    expect(merged.map((p) => p.id)).toEqual(['pr-shared-new', 'pr-local-belt']);
    expect(merged.find((p) => p.id === 'pr-local-belt')?.ownerDeviceCode).toBe('M1');
    expect(merged.find((p) => p.id === 'pr-shared-new')?.printerScope).toBe('SHARED');
  });

  it('prints FULL_SEPARATED kitchen ticket with new round on top and previous items under YA ENVIADO', () => {
    const orderTwoRounds: PersistedOrderRecord = {
      ...BASE_ORDER,
      batches: [
        {
          id: 'b1',
          orderId: 'o1',
          batchNumber: 1,
          sentBy: 'u1',
          sentAt: '2026-12-14T10:00:00.000Z',
          recallCount: 0,
        },
        {
          id: 'b2',
          orderId: 'o1',
          batchNumber: 2,
          sentBy: 'u1',
          sentAt: '2026-12-14T10:05:00.000Z',
          recallCount: 0,
        },
      ],
    };

    const printers: PrinterConfig[] = [
      {
        id: 'pr-plancha',
        name: 'Tiquetera Plancha',
        connectionType: 'TCP_LAN',
        address: '192.168.1.201',
        port: 9100,
        paperWidthMm: 80,
        printsReceipts: false,
        printsKitchen: true,
        opensCashDrawer: false,
        stationIds: ['st-plancha'],
        isEnabled: true,
      },
    ];

    const jobs = buildKitchenPrintJobs({
      printers,
      order: orderTwoRounds,
      stations: [{ id: 'st-plancha', name: 'Plancha' }],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: 'b2',
      roundPrintMode: 'FULL_SEPARATED',
    });

    expect(jobs).toHaveLength(1);
    const text = jobs[0]!.lines.join('\n');
    expect(text).toContain('AGREGADO / RONDA #2');
    expect(text).toContain('*** NUEVO (RONDA #2) ***');
    expect(text).toContain('--- YA ENVIADO ---');
    expect(text.indexOf('Gringa de Asada')).toBeLessThan(text.indexOf('--- YA ENVIADO ---'));
    expect(text.indexOf('Taco al Pastor')).toBeGreaterThan(text.indexOf('--- YA ENVIADO ---'));
  });

  it('marks manual full kitchen reprints with REIMPRESION COMPLETA header', () => {
    const printers: PrinterConfig[] = [
      {
        id: 'pr-plancha',
        name: 'Tiquetera Plancha',
        connectionType: 'TCP_LAN',
        address: '192.168.1.201',
        port: 9100,
        paperWidthMm: 80,
        printsReceipts: false,
        printsKitchen: true,
        opensCashDrawer: false,
        stationIds: ['st-plancha'],
        isEnabled: true,
      },
    ];

    const jobs = buildKitchenPrintJobs({
      printers,
      order: BASE_ORDER,
      stations: [{ id: 'st-plancha', name: 'Plancha' }],
      store: {
        organizationName: 'Taqueria',
        storeName: 'Centro',
        logoUrl: null,
        phone: '',
        address: '',
        receiptFooter: '',
      },
      batchId: null,
      isReprint: true,
    });

    expect(jobs).toHaveLength(1);
    const text = jobs[0]!.lines.join('\n');
    expect(text).toContain('REIMPRESION COMPLETA');
    expect(text).toContain('Taco al Pastor');
    expect(text).toContain('Gringa de Asada');
  });
});
