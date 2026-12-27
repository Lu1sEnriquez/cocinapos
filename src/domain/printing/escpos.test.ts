import { describe, expect, it } from 'vitest';
import type { PersistedOrderRecord } from '@/data/repository';
import { SYSTEM_DELIVERY_FEE_PRODUCT_ID } from '../pricing/channelFees';
import {
  buildEscPosPayload,
  buildEscPosQrCodeCommand,
  buildThermalTicketLines,
  findReceiptBoldLineIndices,
} from './escpos';

const sampleStore = {
  organizationName: 'Taqueria El Asador',
  storeName: 'Sucursal Centro',
  logoUrl: null,
  phone: '662-123-4567',
  address: 'Blvd. Kino #340',
  receiptFooter: 'Gracias por su preferencia!',
};

const sampleOrder: PersistedOrderRecord = {
  id: 'ord-1',
  storeId: 'store-1',
  deviceId: 'dev-1',
  businessDate: '2026-12-07',
  displayNumber: 'A-010',
  source: 'POS',
  approvalStatus: 'APPROVED',
  status: 'PAID',
  diningOptionId: 'do-1',
  tableId: 'tbl-1',
  orderName: 'Mesa 1',
  subtotalCents: 10500,
  discountCents: 0,
  taxCents: 0,
  tipCents: 0,
  totalCents: 10500,
  paidCents: 10500,
  notes: null,
  createdBy: 'user-1',
  createdAt: '2026-12-07T18:00:00.000Z',
  updatedAt: '2026-12-07T18:10:00.000Z',
  closedAt: '2026-12-07T18:10:00.000Z',
  batches: [],
  items: [
    {
      id: 'it-1',
      orderId: 'ord-1',
      kitchenBatchId: 'b-1',
      parentItemId: null,
      comboSlotId: null,
      productId: 'p-1',
      variantId: 'v-1',
      stationId: 'st-1',
      productNameSnapshot: 'Quesadilla',
      variantNameSnapshot: null,
      seatNumber: 1,
      courseNumber: 1,
      quantity: 1,
      unitPriceCents: 4500,
      allocatedPriceCents: 4500,
      unitCostCents: 1500,
      discountCents: 0,
      taxCents: 0,
      totalCents: 4500,
      prepMinutes: 5,
      prepStatus: 'SERVED',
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
    },
    {
      id: 'it-2',
      orderId: 'ord-1',
      kitchenBatchId: 'b-1',
      parentItemId: null,
      comboSlotId: null,
      productId: 'p-2',
      variantId: 'v-2',
      stationId: 'st-1',
      productNameSnapshot: 'Taco',
      variantNameSnapshot: null,
      seatNumber: 2,
      courseNumber: 1,
      quantity: 2,
      unitPriceCents: 3000,
      allocatedPriceCents: 6000,
      unitCostCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 6000,
      prepMinutes: 5,
      prepStatus: 'SERVED',
      fireAt: null,
      startedAt: null,
      readyAt: null,
      servedAt: null,
      notes: null,
      hasAllergy: true,
      voidReason: null,
      voidedBy: null,
      voidedAt: null,
      modifiers: [
        {
          id: 'm-1',
          orderItemId: 'it-2',
          parentItemModifierId: null,
          modifierId: 'mod-1',
          groupNameSnapshot: 'Tortilla',
          modifierNameSnapshot: 'Harina (gluten)',
          quantity: 1,
          unitPriceDeltaCents: 0,
          totalPriceDeltaCents: 0,
          costDeltaCents: 0,
          isAllergy: true,
        },
      ],
    },
  ],
};

describe('Thermal ticket & ESC/POS formatter', () => {
  it('formats 58mm receipt in clean style with dotted dividers, 2-line items, and change', () => {
    const lines = buildThermalTicketLines({
      kind: 'RECEIPT',
      paperWidth: 58,
      order: sampleOrder,
      store: sampleStore,
      diningOptionName: 'Comer dentro',
      employeeName: 'Propietario',
      deviceName: 'Cocina taquería',
      payment: {
        methodName: 'Efectivo',
        tenderedCents: 20000,
        changeCents: 9500,
      },
    });

    expect(lines.some((l) => l.includes('Taqueria El Asador'))).toBe(true);
    expect(lines.some((l) => l.includes('Recibo #: A-010'))).toBe(true);
    expect(lines.some((l) => l.includes('Empleado: Propietario'))).toBe(true);
    expect(lines.some((l) => l.includes('TPV: Cocina taquería'))).toBe(true);
    expect(lines.some((l) => l === '.'.repeat(32))).toBe(true);
    expect(lines.some((l) => l === '-'.repeat(32))).toBe(false);
    expect(lines.some((l) => l.includes('Taco') && l.includes('$60.00'))).toBe(true);
    expect(lines.some((l) => l === '2 x $30.00')).toBe(true);
    expect(lines.some((l) => l.includes('Total') && l.includes('$105.00'))).toBe(true);
    expect(lines.some((l) => l.includes('Cambio') && l.includes('$95.00'))).toBe(true);
    expect(lines.every((l) => l.length <= 36)).toBe(true);
  });

  it('groups multi-seat kitchen ticket by PLATO 1 / PLATO 2 and highlights allergies', () => {
    const lines = buildThermalTicketLines({
      kind: 'KITCHEN',
      paperWidth: 80,
      order: sampleOrder,
      store: sampleStore,
      diningOptionName: 'Aquí',
    });

    const fullText = lines.join('\n');
    expect(fullText).toContain('-- PLATO 1 --');
    expect(fullText).toContain('-- PLATO 2 --');
    expect(fullText).toContain('!! ALERGIA: Harina (gluten)');
  });

  it('wraps lines with ESC/POS init and cut commands', () => {
    const payload = buildEscPosPayload(['LINEA 1', 'LINEA 2']);
    expect(payload.startsWith('\x1B\x40')).toBe(true);
    expect(payload).toContain('LINEA 1\nLINEA 2');
    expect(payload.endsWith('\x1D\x56\x41\x03')).toBe(true);
  });

  it('respects receiptHeader, visibility toggles, and order notes', () => {
    const lines = buildThermalTicketLines({
      kind: 'RECEIPT',
      paperWidth: 58,
      order: { ...sampleOrder, notes: 'Sin cubiertos' },
      store: {
        ...sampleStore,
        receiptHeader: 'RFC: TEA010101ABC\nHorario: 8am a 11pm',
        receiptShowStoreName: false,
        receiptShowAddress: false,
        receiptShowPhone: false,
        receiptShowOrderNotes: true,
      },
      diningOptionName: 'Aquí',
    });
    const text = lines.join('\n');
    expect(text).toContain('Taqueria El Asador');
    expect(text).not.toContain('Sucursal Centro');
    expect(text).not.toContain('Blvd. Kino');
    expect(text).not.toContain('662-123-4567');
    expect(text).toContain('RFC: TEA010101ABC');
    expect(text).toContain('Horario: 8am a 11pm');
    expect(text).toContain('Nota: Sin cubiertos');
  });

  it('embeds centered GS v 0 raster command when logoRaster is provided', () => {
    // 8x2 raster => 2 bytes (0xFF, 0x81) => base64 "/4E="
    const payload = buildEscPosPayload(['OK'], {
      logoRaster: { width: 8, height: 2, dataBase64: '/4E=' },
    });
    expect(payload).toContain('\x1B\x61\x01\x1D\x76\x30\x00\x01\x00\x02\x00\xFF\x81\n\x1B\x61\x00');
  });

  it('wraps bold receipt lines with ESC E 1/0 when boldLineIndices is provided', () => {
    const lines = ['Taqueria El Asador', 'Recibo #: A-010', 'Total                    $105.00'];
    const bold = findReceiptBoldLineIndices(lines, 'RECEIPT');
    expect(bold.has(0)).toBe(true);
    expect(bold.has(1)).toBe(false);
    expect(bold.has(2)).toBe(true);

    const payload = buildEscPosPayload(lines, { boldLineIndices: bold });
    expect(payload).toContain('\x1B\x45\x01Taqueria El Asador\x1B\x45\x00');
    expect(payload).toContain('\x1B\x45\x01Total                    $105.00\x1B\x45\x00');
  });

  it('encodes centered native ESC/POS GS ( k QR command when qrData is provided', () => {
    const url = 'https://tumenu.app/taqueria?mesa=1';
    const cmd = buildEscPosQrCodeCommand(url, {
      moduleSize: 4,
      label: 'Escanea para pedir',
    });
    expect(cmd).toContain('\x1B\x61\x01'); // Center align
    expect(cmd).toContain('Escanea para pedir\n');
    expect(cmd).toContain('\x1D\x28\x6B\x04\x00\x31\x41\x32\x00'); // Model 2
    expect(cmd).toContain('\x1D\x28\x6B\x03\x00\x31\x43\x04'); // Size 4
    expect(cmd).toContain('\x1D\x28\x6B\x03\x00\x31\x45\x31'); // ECC M
    expect(cmd).toContain(`\x31\x50\x30${url}`); // Store payload
    expect(cmd).toContain('\x1D\x28\x6B\x03\x00\x31\x51\x30'); // Print QR
    expect(cmd.endsWith('\x1B\x61\x00')).toBe(true); // Left align restore

    const payload = buildEscPosPayload(['Gracias'], { qrData: url });
    expect(payload).toContain(url);
    expect(payload.endsWith('\x1D\x56\x41\x03')).toBe(true);
  });

  it('returns empty string for blank QR data', () => {
    expect(buildEscPosQrCodeCommand('   ')).toBe('');
  });

  it('excludes system delivery fee lines from kitchen tickets while keeping them on receipts', () => {
    const orderWithDelivery: PersistedOrderRecord = {
      ...sampleOrder,
      totalCents: 14000,
      items: [
        ...sampleOrder.items,
        {
          id: 'item-delivery-1',
          orderId: sampleOrder.id,
          kitchenBatchId: null,
          parentItemId: null,
          comboSlotId: null,
          productId: SYSTEM_DELIVERY_FEE_PRODUCT_ID,
          variantId: SYSTEM_DELIVERY_FEE_PRODUCT_ID,
          stationId: null,
          productNameSnapshot: 'Envío a domicilio (Bahuises)',
          variantNameSnapshot: null,
          seatNumber: 0,
          courseNumber: 1,
          quantity: 1,
          unitPriceCents: 3500,
          allocatedPriceCents: 3500,
          unitCostCents: 0,
          discountCents: 0,
          taxCents: 0,
          totalCents: 3500,
          prepMinutes: 0,
          prepStatus: 'SERVED',
          fireAt: sampleOrder.createdAt,
          startedAt: null,
          readyAt: sampleOrder.createdAt,
          servedAt: sampleOrder.createdAt,
          notes: null,
          hasAllergy: false,
          voidReason: null,
          voidedBy: null,
          voidedAt: null,
          modifiers: [],
        },
      ],
    };

    const kitchenLines = buildThermalTicketLines({
      kind: 'KITCHEN',
      paperWidth: 80,
      order: orderWithDelivery,
      store: sampleStore,
      diningOptionName: 'Domicilio',
    }).join('\n');
    expect(kitchenLines).toContain('Quesadilla');
    expect(kitchenLines).not.toContain('Envío a domicilio');

    const receiptLines = buildThermalTicketLines({
      kind: 'RECEIPT',
      paperWidth: 80,
      order: orderWithDelivery,
      store: sampleStore,
      diningOptionName: 'Domicilio',
    }).join('\n');
    expect(receiptLines).toContain('Envío a domicilio (Bahuises)');
    expect(receiptLines).toContain('$35.00');
  });
});
