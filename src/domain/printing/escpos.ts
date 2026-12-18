import type { PersistedOrderRecord } from '../../data/repository';
import type { StoreProfile } from '../../store/usePosStore';
import { formatCurrencyCents } from '../../utils/format';
import { decodeBase64ToBytes, type ThermalLogoRaster } from './thermalLogo';

export type ThermalPaperWidth = 58 | 80;
export type ThermalTicketKind = 'RECEIPT' | 'PREBILL' | 'KITCHEN';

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

function formatKitchenTicketLines(params: {
  order: PersistedOrderRecord;
  paperWidth: ThermalPaperWidth;
  diningOptionName?: string;
  headerTitle: string;
  dateStr: string;
  printableItems: PersistedOrderRecord['items'];
}): string[] {
  const { order, paperWidth, diningOptionName, headerTitle, dateStr, printableItems } =
    params;
  const w = getCharsPerLine(paperWidth);
  const lines: string[] = [];

  lines.push(centerText(headerTitle, w));
  lines.push(centerText(order.orderName ?? `#${order.displayNumber}`, w));
  lines.push(
    centerText(
      `#${order.displayNumber} · ${diningOptionName ?? 'Aquí'} · ${dateStr}`,
      w
    )
  );
  lines.push(divider(w, '='));

  const seats = Array.from(new Set(printableItems.map((i) => i.seatNumber))).sort(
    (a, b) => {
      if (a === 0) return 1;
      if (b === 0) return -1;
      return a - b;
    }
  );
  const groupByPlate = seats.length > 1 || seats.some((s) => s !== 1);

  for (const seat of groupByPlate ? seats : [null]) {
    const subset =
      seat === null
        ? printableItems
        : printableItems.filter((i) => i.seatNumber === seat);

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

  if (order.notes) {
    lines.push(divider(w));
    lines.push(`NOTA TICKET: ${order.notes}`);
  }
  lines.push(divider(w, '='));
  return lines;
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
}): string[] {
  const {
    order,
    paperWidth,
    diningOptionName,
    stationId = null,
    stationIds,
    stationName = null,
    batchId = null,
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

  const printableItems = order.items.filter((i) => {
    if (comboParentIds.has(i.id) || i.prepStatus === 'VOIDED') return false;
    if (batchId && i.kitchenBatchId !== batchId) return false;
    if (targetStationIds.length > 0) {
      if (!i.stationId || !targetStationIds.includes(i.stationId)) return false;
    }
    return true;
  });

  if (printableItems.length === 0) {
    return [];
  }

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

  return formatKitchenTicketLines({
    order,
    paperWidth,
    diningOptionName,
    headerTitle,
    dateStr,
    printableItems,
  });
}

export function buildThermalTicketLines(input: ThermalTicketBuildInput): string[] {
  const { kind, paperWidth, order, store, diningOptionName, payment } = input;
  const w = getCharsPerLine(paperWidth);
  const lines: string[] = [];

  const dateStr = new Date(order.closedAt ?? order.updatedAt).toLocaleString([], {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (kind === 'KITCHEN') {
    const comboParentIds = new Set(
      order.items
        .map((i) => i.parentItemId)
        .filter((id): id is string => Boolean(id))
    );
    const printableItems = order.items.filter(
      (i) => !comboParentIds.has(i.id) && i.prepStatus !== 'VOIDED'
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

  // Customer Receipt or Pre-bill
  lines.push(centerText(store.organizationName.toUpperCase(), w));
  if (store.receiptShowStoreName !== false && store.storeName.trim()) {
    lines.push(centerText(store.storeName, w));
  }
  if (store.receiptShowAddress !== false && store.address.trim()) {
    lines.push(...wrapCenteredBlock(store.address, w));
  }
  if (store.receiptShowPhone !== false && store.phone.trim()) {
    lines.push(centerText(`Tel: ${store.phone.trim()}`, w));
  }
  if (store.receiptHeader && store.receiptHeader.trim()) {
    lines.push(...wrapCenteredBlock(store.receiptHeader, w));
  }
  lines.push(divider(w));

  lines.push(
    centerText(kind === 'PREBILL' ? 'PRE-CUENTA (NO ES RECIBO)' : 'TICKET DE VENTA', w)
  );
  lines.push(leftRight(`Folio: #${order.displayNumber}`, dateStr, w));
  if (order.orderName) {
    lines.push(`Cuenta: ${order.orderName}`);
  }
  if (order.customerNameSnapshot) {
    lines.push(`Cliente: ${order.customerNameSnapshot}`);
  }
  if (diningOptionName) {
    lines.push(`Servicio: ${diningOptionName}`);
  }
  lines.push(divider(w));

  const rootItems = order.items.filter(
    (i) => i.parentItemId === null && i.prepStatus !== 'VOIDED'
  );

  for (const item of rootItems) {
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

    const label = `${item.quantity}x ${item.productNameSnapshot}${
      item.variantNameSnapshot ? ` (${item.variantNameSnapshot})` : ''
    }`;
    lines.push(leftRight(label, formatCurrencyCents(itemTotal), w));

    if (!isCombo && item.modifiers.length > 0) {
      lines.push(`  ${item.modifiers.map((m) => m.modifierNameSnapshot).join(', ')}`);
    }
    if (isCombo) {
      for (const child of children) {
        lines.push(`  * ${child.quantity}x ${child.productNameSnapshot}`);
      }
    }
    if (item.discountCents > 0) {
      lines.push(
        leftRight('  Descuento', `-${formatCurrencyCents(item.discountCents)}`, w)
      );
    }
  }

  lines.push(divider(w));
  if (order.discountCents > 0) {
    lines.push(
      leftRight('Subtotal', formatCurrencyCents(order.subtotalCents), w)
    );
    lines.push(
      leftRight('Descuentos', `-${formatCurrencyCents(order.discountCents)}`, w)
    );
  }
  if (order.tipCents > 0) {
    lines.push(leftRight('Propina', formatCurrencyCents(order.tipCents), w));
  }
  lines.push(leftRight('TOTAL', formatCurrencyCents(order.totalCents), w));

  if (kind === 'RECEIPT') {
    lines.push(divider(w));
    if (payment) {
      lines.push(
        leftRight(
          `Pago (${payment.methodName})`,
          formatCurrencyCents(payment.tenderedCents),
          w
        )
      );
      if (payment.changeCents > 0) {
        lines.push(
          leftRight('Cambio', formatCurrencyCents(payment.changeCents), w)
        );
      }
    } else if (order.paidCents > 0) {
      lines.push(leftRight('Pagado', formatCurrencyCents(order.paidCents), w));
    }
  }

  if (store.receiptShowOrderNotes === true && order.notes && order.notes.trim()) {
    lines.push(divider(w));
    lines.push(...wrapCenteredBlock(`Nota: ${order.notes.trim()}`, w));
  }

  lines.push(divider(w));
  if (store.receiptFooter.trim()) {
    lines.push(...wrapCenteredBlock(store.receiptFooter, w));
  }
  return lines;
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
 * Generates standard ESC/POS command payload (ESC @ init + optional drawer kick +
 * optional centered raster logo + lines + GS V partial cut) ready for Bluetooth / LAN printers.
 */
export function buildEscPosPayload(
  lines: readonly string[],
  options?: {
    openCashDrawer?: boolean;
    autoCut?: boolean;
    feedLines?: number;
    logoRaster?: ThermalLogoRaster | null;
  }
): string {
  const ESC_INIT = '\x1B\x40';
  const drawerKick = options?.openCashDrawer ? ESC_POS_CASH_DRAWER_KICK : '';
  const logoCmd = options?.logoRaster
    ? buildEscPosRasterImageCommand(options.logoRaster)
    : '';
  const feedCount = Math.max(0, Math.min(8, Math.trunc(options?.feedLines ?? 3)));
  const feed = '\n'.repeat(feedCount);
  const cut = options?.autoCut === false ? '' : '\x1D\x56\x41\x03';
  const cleanLines = lines.map(sanitizeEscPosLine).join('\n');
  return `${ESC_INIT}${drawerKick}${logoCmd}${cleanLines}${feed}${cut}`;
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
