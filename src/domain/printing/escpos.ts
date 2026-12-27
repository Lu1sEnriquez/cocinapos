import type { PersistedOrderRecord } from '../../data/repository';
import type { StoreProfile } from '../../store/usePosStore';
import { formatCurrencyCents } from '../../utils/format';
import { isSystemChargeItem } from '../pricing/taxCharges';
import { decodeBase64ToBytes, type ThermalLogoRaster } from './thermalLogo';

export type ThermalPaperWidth = 58 | 80;
export type ThermalTicketKind = 'RECEIPT' | 'PREBILL' | 'KITCHEN';
export type KitchenRoundPrintMode = 'NEW_ONLY' | 'FULL_SEPARATED';

export const ESC_POS_CASH_DRAWER_KICK = '\x1B\x70\x00\x19\xFA';

export interface ThermalTicketPaymentInfo {
  methodName: string;
  tenderedCents: number;
  changeCents: number;
}

export interface ThermalTicketBuildInput {
  kind: ThermalTicketKind;
  paperWidth: ThermalPaperWidth;
  order: PersistedOrderRecord;
  store: StoreProfile;
  diningOptionName?: string;
  payment?: ThermalTicketPaymentInfo | null;
  employeeName?: string | null;
  deviceName?: string | null;
}

export interface ThermalReceiptFormattedItem {
  id: string;
  label: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  modifiersText: string | null;
  comboChildren: { id: string; quantity: number; name: string }[];
  discountCents: number;
}

export interface ThermalReceiptData {
  kind: Exclude<ThermalTicketKind, 'KITCHEN'>;
  organizationName: string;
  storeName: string | null;
  infoLines: string[];
  receiptNumber: string;
  dateStr: string;
  employeeName: string | null;
  deviceName: string | null;
  orderName: string | null;
  customerName: string | null;
  diningOptionName: string | null;
  items: ThermalReceiptFormattedItem[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  tipCents: number;
  totalCents: number;
  showSubtotal: boolean;
  payment: ThermalTicketPaymentInfo | null;
  paidCents: number;
  orderNotes: string | null;
  footerLines: string[];
}

function getCharsPerLine(paperWidth: ThermalPaperWidth): number {
  return paperWidth === 58 ? 32 : 48;
}

function divider(width: number, char = '-'): string {
  return char.repeat(width);
}

function centerText(text: string, width: number): string {
  const clean = text.trim();
  if (clean.length >= width) return clean.slice(0, width);
  const pad = Math.floor((width - clean.length) / 2);
  return ' '.repeat(pad) + clean;
}

function wrapCenteredBlock(text: string, width: number): string[] {
  const result: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of paragraphs) {
    const line = rawLine.trim();
    if (!line) continue;
    const words = line.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word.length > width ? word.slice(0, width) : word;
      } else if (current.length + 1 + word.length <= width) {
        current = `${current} ${word}`;
      } else {
        result.push(centerText(current, width));
        current = word.length > width ? word.slice(0, width) : word;
      }
    }
    if (current) result.push(centerText(current, width));
  }
  return result;
}

function leftRight(left: string, right: string, width: number): string {
  const maxLeft = Math.max(4, width - right.length - 1);
  const clippedLeft =
    left.length > maxLeft ? `${left.slice(0, Math.max(1, maxLeft - 1))}.` : left;
  const spaces = Math.max(1, width - clippedLeft.length - right.length);
  return `${clippedLeft}${' '.repeat(spaces)}${right}`;
}

function appendKitchenItemLines(
  lines: string[],
  items: PersistedOrderRecord['items'],
  w: number
): void {
  const seats = Array.from(new Set(items.map((i) => i.seatNumber))).sort(
    (a, b) => {
      if (a === 0) return 1;
      if (b === 0) return -1;
      return a - b;
    }
  );
  const groupByPlate = seats.length > 1 || seats.some((s) => s !== 1);

  for (const seat of groupByPlate ? seats : [null]) {
    const subset =
      seat === null ? items : items.filter((i) => i.seatNumber === seat);

    if (seat !== null) {
      lines.push(
        centerText(
          seat === 0 ? '-- CENTRO / COMPARTIR --' : `-- PLATO ${seat} --`,
          w
        )
      );
    }

    for (const item of subset) {
      const variantSuffix = item.variantNameSnapshot
        ? ` (${item.variantNameSnapshot})`
        : '';
      const courseSuffix =
        item.courseNumber > 1 ? ` [T${item.courseNumber}]` : '';
      lines.push(
        `${item.quantity}x ${item.productNameSnapshot}${variantSuffix}${courseSuffix}`
      );
      for (const mod of item.modifiers) {
        lines.push(
          mod.isAllergy
            ? `  !! ALERGIA: ${mod.modifierNameSnapshot}`
            : `  - ${mod.modifierNameSnapshot}`
        );
      }
      if (item.notes) {
        lines.push(`  NOTA: ${item.notes}`);
      }
    }
  }
}

function formatKitchenTicketLines(params: {
  order: PersistedOrderRecord;
  paperWidth: ThermalPaperWidth;
  diningOptionName?: string;
  headerTitle: string;
  headerSubtitle?: string | null;
  newSectionLabel?: string | null;
  dateStr: string;
  printableItems: PersistedOrderRecord['items'];
  previousItems?: PersistedOrderRecord['items'];
}): string[] {
  const {
    order,
    paperWidth,
    diningOptionName,
    headerTitle,
    headerSubtitle = null,
    newSectionLabel = null,
    dateStr,
    printableItems,
    previousItems = [],
  } = params;
  const w = getCharsPerLine(paperWidth);
  const lines: string[] = [];

  lines.push(centerText(headerTitle, w));
  if (headerSubtitle) {
    lines.push(centerText(headerSubtitle, w));
  }
  lines.push(centerText(order.orderName ?? `#${order.displayNumber}`, w));
  lines.push(
    centerText(
      `#${order.displayNumber} · ${diningOptionName ?? 'Aquí'} · ${dateStr}`,
      w
    )
  );
  lines.push(divider(w, '='));

  if (previousItems.length > 0 && newSectionLabel) {
    lines.push(centerText(newSectionLabel, w));
  }

  appendKitchenItemLines(lines, printableItems, w);

  if (previousItems.length > 0) {
    lines.push(divider(w));
    lines.push(centerText('--- YA ENVIADO ---', w));
    appendKitchenItemLines(lines, previousItems, w);
  }

  if (order.notes) {
    lines.push(divider(w));
    lines.push(`NOTA TICKET: ${order.notes}`);
  }
  lines.push(divider(w, '='));
  return lines;
}

function groupIdenticalKitchenSubset(
  items: PersistedOrderRecord['items']
): PersistedOrderRecord['items'] {
  const byKey = new Map<string, PersistedOrderRecord['items'][number]>();
  const ordered: PersistedOrderRecord['items'] = [];
  for (const item of items) {
    const modSig = item.modifiers
      .map((m) => `${m.modifierId}:${m.quantity}:${m.isAllergy ? '1' : '0'}`)
      .sort()
      .join('|');
    const key = [
      item.productId,
      item.variantId,
      item.courseNumber,
      (item.notes ?? '').trim().toLowerCase(),
      modSig,
    ].join('::');
    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      const clone = { ...item };
      byKey.set(key, clone);
      ordered.push(clone);
    }
  }
  return ordered;
}

export function buildStationKitchenTickets(params: {
  order: PersistedOrderRecord;
  store: StoreProfile;
  paperWidth: ThermalPaperWidth;
  diningOptionName?: string;
  stationId?: string | null;
  stationIds?: readonly string[];
  stationName?: string | null;
  batchId?: string | null;
  singleItemPerTicket?: boolean;
  groupIdenticalItems?: boolean;
  roundPrintMode?: KitchenRoundPrintMode;
  isReprint?: boolean;
}): string[][] {
  const {
    order,
    paperWidth,
    diningOptionName,
    stationId = null,
    stationIds,
    stationName = null,
    batchId = null,
    singleItemPerTicket = false,
    groupIdenticalItems = false,
    roundPrintMode = 'NEW_ONLY',
    isReprint = false,
  } = params;

  const targetStationIds =
    stationIds && stationIds.length > 0
      ? stationIds
      : stationId
        ? [stationId]
        : [];

  const comboParentIds = new Set(
    order.items
      .map((i) => i.parentItemId)
      .filter((id): id is string => Boolean(id))
  );

  const matchesStationAndActive = (i: PersistedOrderRecord['items'][number]) => {
    if (
      comboParentIds.has(i.id) ||
      i.prepStatus === 'VOIDED' ||
      isSystemChargeItem(i.productId)
    ) {
      return false;
    }
    if (targetStationIds.length > 0) {
      if (!i.stationId || !targetStationIds.includes(i.stationId)) return false;
    }
    return true;
  };

  const printableItems = order.items.filter((i) => {
    if (!matchesStationAndActive(i)) return false;
    if (batchId && i.kitchenBatchId !== batchId) return false;
    return true;
  });

  if (printableItems.length === 0) {
    return [];
  }

  const batchNumber = batchId
    ? (order.batches.find((b) => b.id === batchId)?.batchNumber ?? null)
    : null;

  const includePreviousSeparated =
    Boolean(batchId) && roundPrintMode === 'FULL_SEPARATED' && !singleItemPerTicket;

  const rawPreviousItems = includePreviousSeparated
    ? order.items.filter(
        (i) =>
          matchesStationAndActive(i) &&
          i.kitchenBatchId !== batchId &&
          i.prepStatus !== 'DRAFT'
      )
    : [];

  const dateStr = new Date(order.updatedAt).toLocaleString([], {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const headerTitle = stationName
    ? `*** COMANDA ${stationName.toUpperCase()} ***`
    : '*** COMANDA COCINA ***';

  const headerSubtitle = isReprint
    ? 'REIMPRESION COMPLETA'
    : batchNumber && batchNumber > 1
      ? `AGREGADO / RONDA #${batchNumber}`
      : batchNumber === 1
        ? 'RONDA #1'
        : null;

  const newSectionLabel =
    rawPreviousItems.length > 0
      ? batchNumber
        ? `*** NUEVO (RONDA #${batchNumber}) ***`
        : '*** NUEVO ***'
      : null;

  const maybeGroupItems = (list: PersistedOrderRecord['items']) =>
    groupIdenticalItems
      ? (() => {
          const seats = Array.from(new Set(list.map((i) => i.seatNumber))).sort(
            (a, b) => a - b
          );
          return seats.flatMap((seat) =>
            groupIdenticalKitchenSubset(list.filter((i) => i.seatNumber === seat))
          );
        })()
      : list;

  if (singleItemPerTicket) {
    const tickets: string[][] = [];
    for (const item of printableItems) {
      const copies = Math.max(1, Math.trunc(item.quantity));
      for (let c = 0; c < copies; c += 1) {
        tickets.push(
          formatKitchenTicketLines({
            order,
            paperWidth,
            diningOptionName,
            headerTitle,
            headerSubtitle,
            dateStr,
            printableItems: [{ ...item, quantity: 1 }],
          })
        );
      }
    }
    return tickets;
  }

  return [
    formatKitchenTicketLines({
      order,
      paperWidth,
      diningOptionName,
      headerTitle,
      headerSubtitle,
      newSectionLabel,
      dateStr,
      printableItems: maybeGroupItems(printableItems),
      previousItems: maybeGroupItems(rawPreviousItems),
    }),
  ];
}

export function buildStationKitchenTicketLines(params: {
  order: PersistedOrderRecord;
  store: StoreProfile;
  paperWidth: ThermalPaperWidth;
  diningOptionName?: string;
  stationId?: string | null;
  stationIds?: readonly string[];
  stationName?: string | null;
  batchId?: string | null;
  groupIdenticalItems?: boolean;
}): string[] {
  const tickets = buildStationKitchenTickets({
    ...params,
    singleItemPerTicket: false,
  });
  return tickets[0] ?? [];
}

function formatReceiptDate(iso: string): string {
  return new Date(iso).toLocaleString([], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function splitNonEmptyLines(text?: string | null): string[] {
  if (!text) return [];
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Single source of truth for receipt/pre-bill data used by ESC/POS text,
 * React Native paper preview, and HTML web printing.
 */
export function extractThermalReceiptData(
  input: Omit<ThermalTicketBuildInput, 'kind' | 'paperWidth'> & {
    kind: Exclude<ThermalTicketKind, 'KITCHEN'>;
  }
): ThermalReceiptData {
  const { kind, order, store, diningOptionName, payment, employeeName, deviceName } =
    input;

  const infoLines: string[] = [];
  if (store.receiptShowAddress !== false && store.address.trim()) {
    infoLines.push(...splitNonEmptyLines(store.address));
  }
  if (store.receiptShowPhone !== false && store.phone.trim()) {
    infoLines.push(`Tel: ${store.phone.trim()}`);
  }
  if (store.receiptHeader && store.receiptHeader.trim()) {
    infoLines.push(...splitNonEmptyLines(store.receiptHeader));
  }

  const rootItems = order.items.filter(
    (i) => i.parentItemId === null && i.prepStatus !== 'VOIDED'
  );

  const items: ThermalReceiptFormattedItem[] = rootItems.map((item) => {
    const children = order.items.filter(
      (c) => c.parentItemId === item.id && c.prepStatus !== 'VOIDED'
    );
    const isCombo = children.length > 0;
    const itemTotal = isCombo
      ? Math.max(
          0,
          item.unitPriceCents * item.quantity -
            item.discountCents +
            children.reduce((s, c) => s + c.totalCents, 0)
        )
      : item.totalCents;
    const grossCents = itemTotal + item.discountCents;
    const unitPriceCents =
      item.quantity > 0 ? Math.round(grossCents / item.quantity) : item.unitPriceCents;
    const label = `${item.productNameSnapshot}${
      item.variantNameSnapshot ? ` (${item.variantNameSnapshot})` : ''
    }`;
    const modifiersText =
      !isCombo && item.modifiers.length > 0
        ? item.modifiers.map((m) => m.modifierNameSnapshot).join(', ')
        : null;

    return {
      id: item.id,
      label,
      quantity: item.quantity,
      unitPriceCents,
      totalCents: itemTotal,
      modifiersText,
      comboChildren: isCombo
        ? children.map((c) => ({
            id: c.id,
            quantity: c.quantity,
            name: c.productNameSnapshot,
          }))
        : [],
      discountCents: item.discountCents,
    };
  });

  const showSubtotal =
    order.discountCents > 0 || order.taxCents > 0 || order.tipCents > 0;

  return {
    kind,
    organizationName: store.organizationName.trim(),
    storeName:
      store.receiptShowStoreName !== false && store.storeName.trim()
        ? store.storeName.trim()
        : null,
    infoLines,
    receiptNumber: order.displayNumber,
    dateStr: formatReceiptDate(order.closedAt ?? order.updatedAt),
    employeeName: employeeName?.trim() || null,
    deviceName: deviceName?.trim() || null,
    orderName: order.orderName?.trim() || null,
    customerName: order.customerNameSnapshot?.trim() || null,
    diningOptionName: diningOptionName?.trim() || null,
    items,
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    taxCents: order.taxCents,
    tipCents: order.tipCents,
    totalCents: order.totalCents,
    showSubtotal,
    payment: payment ?? null,
    paidCents: order.paidCents,
    orderNotes:
      store.receiptShowOrderNotes === true && order.notes?.trim()
        ? order.notes.trim()
        : null,
    footerLines: splitNonEmptyLines(store.receiptFooter),
  };
}

export function buildThermalTicketLines(input: ThermalTicketBuildInput): string[] {
  const { kind, paperWidth, order, diningOptionName } = input;
  const w = getCharsPerLine(paperWidth);

  if (kind === 'KITCHEN') {
    const dateStr = new Date(order.closedAt ?? order.updatedAt).toLocaleString([], {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const comboParentIds = new Set(
      order.items
        .map((i) => i.parentItemId)
        .filter((id): id is string => Boolean(id))
    );
    const printableItems = order.items.filter(
      (i) =>
        !comboParentIds.has(i.id) &&
        i.prepStatus !== 'VOIDED' &&
        !isSystemChargeItem(i.productId)
    );
    return formatKitchenTicketLines({
      order,
      paperWidth,
      diningOptionName,
      headerTitle: '*** COMANDA COCINA ***',
      dateStr,
      printableItems,
    });
  }

  const data = extractThermalReceiptData({ ...input, kind });
  const lines: string[] = [];
  const dotted = divider(w, '.');

  // Store identity (clean natural casing + whitespace instead of heavy dashed bars)
  if (data.organizationName) {
    lines.push(...wrapCenteredBlock(data.organizationName, w));
  }
  if (data.storeName) {
    lines.push(...wrapCenteredBlock(data.storeName, w));
  }
  if (data.infoLines.length > 0) {
    lines.push('');
    for (const infoLine of data.infoLines) {
      lines.push(...wrapCenteredBlock(infoLine, w));
    }
  }

  lines.push('');
  if (kind === 'PREBILL') {
    lines.push(centerText('PRE-CUENTA (NO ES RECIBO)', w));
    lines.push('');
  }

  // Metadata rows
  lines.push(`Recibo #: ${data.receiptNumber}`);
  lines.push(`Fecha: ${data.dateStr}`);
  if (data.employeeName) lines.push(`Empleado: ${data.employeeName}`);
  if (data.deviceName) lines.push(`TPV: ${data.deviceName}`);
  if (data.orderName) lines.push(`Cuenta: ${data.orderName}`);
  if (data.customerName) lines.push(`Cliente: ${data.customerName}`);

  lines.push(dotted);
  if (data.diningOptionName) {
    lines.push(data.diningOptionName);
    lines.push(dotted);
  }

  // Items (2 lines per item: name + total, then qty x unit price)
  data.items.forEach((item, idx) => {
    lines.push(leftRight(item.label, formatCurrencyCents(item.totalCents), w));
    lines.push(`${item.quantity} x ${formatCurrencyCents(item.unitPriceCents)}`);
    if (item.modifiersText) {
      lines.push(`  ${item.modifiersText}`);
    }
    for (const child of item.comboChildren) {
      lines.push(`  ${child.quantity}x ${child.name}`);
    }
    if (item.discountCents > 0) {
      lines.push(
        leftRight('  Descuento', `-${formatCurrencyCents(item.discountCents)}`, w)
      );
    }
    if (idx < data.items.length - 1) {
      lines.push('');
    }
  });

  lines.push(dotted);
  if (data.showSubtotal) {
    lines.push(leftRight('Subtotal', formatCurrencyCents(data.subtotalCents), w));
  }
  if (data.discountCents > 0) {
    lines.push(
      leftRight('Descuentos', `-${formatCurrencyCents(data.discountCents)}`, w)
    );
  }
  if (data.taxCents > 0) {
    lines.push(
      leftRight('Impuestos y cargos', formatCurrencyCents(data.taxCents), w)
    );
  }
  if (data.tipCents > 0) {
    lines.push(leftRight('Propina', formatCurrencyCents(data.tipCents), w));
  }
  lines.push(leftRight('Total', formatCurrencyCents(data.totalCents), w));

  if (kind === 'RECEIPT') {
    if (data.payment) {
      lines.push('');
      lines.push(
        leftRight(
          data.payment.methodName,
          formatCurrencyCents(data.payment.tenderedCents),
          w
        )
      );
      if (data.payment.changeCents > 0) {
        lines.push(
          leftRight('Cambio', formatCurrencyCents(data.payment.changeCents), w)
        );
      }
    } else if (data.paidCents > 0) {
      lines.push('');
      lines.push(leftRight('Pagado', formatCurrencyCents(data.paidCents), w));
    }
  }

  if (data.orderNotes) {
    lines.push('');
    lines.push(...wrapCenteredBlock(`Nota: ${data.orderNotes}`, w));
  }

  if (data.footerLines.length > 0) {
    lines.push('');
    for (const footerLine of data.footerLines) {
      lines.push(...wrapCenteredBlock(footerLine, w));
    }
  }

  return lines;
}

/**
 * Returns the line indices that should be emphasized in bold (`ESC E 1`) on physical printers.
 */
export function findReceiptBoldLineIndices(
  lines: readonly string[],
  kind: ThermalTicketKind
): Set<number> {
  const bold = new Set<number>();
  if (kind === 'KITCHEN' || lines.length === 0) return bold;
  bold.add(0); // Business name
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('Total ') || trimmed === 'PRE-CUENTA (NO ES RECIBO)') {
      bold.add(idx);
    }
  });
  return bold;
}

const ASCII_TRANSLIT: Readonly<Record<string, string>> = {
  á: 'a',
  é: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  ü: 'u',
  ñ: 'n',
  Á: 'A',
  É: 'E',
  Í: 'I',
  Ó: 'O',
  Ú: 'U',
  Ü: 'U',
  Ñ: 'N',
  '¡': '!',
  '¿': '?',
  '·': '-',
  '×': 'x',
  'º': 'o',
  'ª': 'a',
};

function sanitizeEscPosLine(line: string): string {
  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    const mapped = ASCII_TRANSLIT[ch];
    if (mapped !== undefined) {
      out += mapped;
    } else {
      out += line.charCodeAt(i) <= 0x7f ? ch : '?';
    }
  }
  return out;
}

/**
 * Encodes a 1-bit packed monochrome raster into centered ESC/POS `GS v 0` normal-mode bytes.
 */
export function buildEscPosRasterImageCommand(raster: ThermalLogoRaster): string {
  const widthBytes = Math.ceil(raster.width / 8);
  const height = Math.max(0, Math.trunc(raster.height));
  if (widthBytes <= 0 || height <= 0 || !raster.dataBase64) return '';

  const bytes = decodeBase64ToBytes(raster.dataBase64);
  const expected = widthBytes * height;
  if (bytes.length < expected) return '';

  const xL = widthBytes & 0xff;
  const xH = (widthBytes >> 8) & 0xff;
  const yL = height & 0xff;
  const yH = (height >> 8) & 0xff;

  let binary = '';
  for (let i = 0; i < expected; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  const ESC_ALIGN_CENTER = '\x1B\x61\x01';
  const ESC_ALIGN_LEFT = '\x1B\x61\x00';
  const GS_V_0_HEADER = `\x1D\x76\x30\x00${String.fromCharCode(xL, xH, yL, yH)}`;
  return `${ESC_ALIGN_CENTER}${GS_V_0_HEADER}${binary}\n${ESC_ALIGN_LEFT}`;
}

/**
 * Encodes a native centered ESC/POS QR code (`GS ( k`, Model 2, ECC level M)
 * supported by Epson, Xprinter, Linmeng, and Loyverse-compatible 58mm/80mm thermal printers.
 */
export function buildEscPosQrCodeCommand(
  data: string,
  options?: {
    moduleSize?: number;
    errorCorrection?: 'L' | 'M' | 'Q' | 'H';
    label?: string;
  }
): string {
  const cleanData = data.trim();
  if (!cleanData) return '';

  // Encode UTF-8 bytes safely into byte string (0..255)
  const utf8Bytes =
    typeof TextEncoder !== 'undefined'
      ? Array.from(new TextEncoder().encode(cleanData))
      : Array.from(cleanData, (ch) => {
          const code = ch.charCodeAt(0);
          return code <= 0x7f ? code : 0x3f;
        });

  if (utf8Bytes.length === 0 || utf8Bytes.length > 700) return '';

  const moduleSize = Math.max(3, Math.min(8, Math.trunc(options?.moduleSize ?? 5)));
  const eccMap: Readonly<Record<'L' | 'M' | 'Q' | 'H', number>> = {
    L: 48,
    M: 49,
    Q: 50,
    H: 51,
  };
  const eccByte = eccMap[options?.errorCorrection ?? 'M'];

  // Store length = payload bytes + 3 (cn, fn, m)
  const storeLen = utf8Bytes.length + 3;
  const pL = storeLen & 0xff;
  const pH = (storeLen >> 8) & 0xff;

  const ESC_ALIGN_CENTER = '\x1B\x61\x01';
  const ESC_ALIGN_LEFT = '\x1B\x61\x00';
  const labelLine = options?.label?.trim()
    ? `${sanitizeEscPosLine(options.label.trim())}\n`
    : '';

  // Select Model 2: GS ( k 04 00 31 41 32 00
  const selectModel = '\x1D\x28\x6B\x04\x00\x31\x41\x32\x00';
  // Set module size: GS ( k 03 00 31 43 n
  const setSize = `\x1D\x28\x6B\x03\x00\x31\x43${String.fromCharCode(moduleSize)}`;
  // Set error correction level: GS ( k 03 00 31 45 n
  const setEcc = `\x1D\x28\x6B\x03\x00\x31\x45${String.fromCharCode(eccByte)}`;
  // Store data in symbol storage area: GS ( k pL pH 31 50 30 d1...dk
  let storePayload = '';
  for (let i = 0; i < utf8Bytes.length; i += 1) {
    storePayload += String.fromCharCode(utf8Bytes[i]);
  }
  const storeCmd = `\x1D\x28\x6B${String.fromCharCode(pL, pH)}\x31\x50\x30${storePayload}`;
  // Print stored QR symbol: GS ( k 03 00 31 51 30
  const printCmd = '\x1D\x28\x6B\x03\x00\x31\x51\x30';

  return `\n${ESC_ALIGN_CENTER}${labelLine}${selectModel}${setSize}${setEcc}${storeCmd}${printCmd}\n${ESC_ALIGN_LEFT}`;
}

/**
 * Generates standard ESC/POS command payload (ESC @ init + optional drawer kick +
 * optional centered raster logo + lines + optional QR code + GS V partial cut)
 * ready for Bluetooth / LAN printers.
 */
export function buildEscPosPayload(
  lines: readonly string[],
  options?: {
    openCashDrawer?: boolean;
    autoCut?: boolean;
    feedLines?: number;
    logoRaster?: ThermalLogoRaster | null;
    boldLineIndices?: ReadonlySet<number>;
    qrData?: string | null;
    qrLabel?: string | null;
    qrModuleSize?: number;
  }
): string {
  const ESC_INIT = '\x1B\x40';
  const ESC_BOLD_ON = '\x1B\x45\x01';
  const ESC_BOLD_OFF = '\x1B\x45\x00';
  const drawerKick = options?.openCashDrawer ? ESC_POS_CASH_DRAWER_KICK : '';
  const logoCmd = options?.logoRaster
    ? buildEscPosRasterImageCommand(options.logoRaster)
    : '';
  const qrCmd = options?.qrData
    ? buildEscPosQrCodeCommand(options.qrData, {
        moduleSize: options.qrModuleSize,
        label: options.qrLabel ?? undefined,
      })
    : '';
  const feedCount = Math.max(0, Math.min(8, Math.trunc(options?.feedLines ?? 3)));
  const feed = '\n'.repeat(feedCount);
  const cut = options?.autoCut === false ? '' : '\x1D\x56\x41\x03';
  const boldSet = options?.boldLineIndices;
  const cleanLines = lines
    .map((line, idx) => {
      const sanitized = sanitizeEscPosLine(line);
      return boldSet?.has(idx) ? `${ESC_BOLD_ON}${sanitized}${ESC_BOLD_OFF}` : sanitized;
    })
    .join('\n');
  return `${ESC_INIT}${drawerKick}${logoCmd}${cleanLines}${qrCmd}${feed}${cut}`;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Encodes a binary ESC/POS command string (bytes 0..255) to standard Base64.
 */
export function encodeEscPosPayloadBase64(payload: string): string {
  const bytes = new Uint8Array(payload.length);
  for (let i = 0; i < payload.length; i += 1) {
    const code = payload.charCodeAt(i);
    bytes[i] = code <= 0xff ? code : 0x3f;
  }

  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triplet >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triplet >> 12) & 0x3f];
    out += hasB1 ? BASE64_ALPHABET[(triplet >> 6) & 0x3f] : '=';
    out += hasB2 ? BASE64_ALPHABET[triplet & 0x3f] : '=';
  }
  return out;
}
