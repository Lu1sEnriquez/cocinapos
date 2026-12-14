import type { PersistedOrderRecord } from '../../data/repository';
import type { StoreProfile } from '../../store/usePosStore';
import { formatCurrencyCents } from '../../utils/format';

export type ThermalPaperWidth = 58 | 80;
export type ThermalTicketKind = 'RECEIPT' | 'PREBILL' | 'KITCHEN';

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

function leftRight(left: string, right: string, width: number): string {
  const maxLeft = Math.max(4, width - right.length - 1);
  const clippedLeft =
    left.length > maxLeft ? `${left.slice(0, Math.max(1, maxLeft - 1))}.` : left;
  const spaces = Math.max(1, width - clippedLeft.length - right.length);
  return `${clippedLeft}${' '.repeat(spaces)}${right}`;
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
    lines.push(centerText('*** COMANDA COCINA ***', w));
    lines.push(centerText(order.orderName ?? `#${order.displayNumber}`, w));
    lines.push(
      centerText(
        `#${order.displayNumber} · ${diningOptionName ?? 'Aquí'} · ${dateStr}`,
        w
      )
    );
    lines.push(divider(w, '='));

    const comboParentIds = new Set(
      order.items
        .map((i) => i.parentItemId)
        .filter((id): id is string => Boolean(id))
    );
    const printableItems = order.items.filter(
      (i) => !comboParentIds.has(i.id) && i.prepStatus !== 'VOIDED'
    );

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
        lines.push(`${item.quantity}x ${item.productNameSnapshot}${variantSuffix}`);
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

  // Customer Receipt or Pre-bill
  lines.push(centerText(store.organizationName.toUpperCase(), w));
  if (store.storeName) lines.push(centerText(store.storeName, w));
  if (store.address) lines.push(centerText(store.address, w));
  if (store.phone) lines.push(centerText(`Tel: ${store.phone}`, w));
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

  lines.push(divider(w));
  if (store.receiptFooter.trim()) {
    lines.push(centerText(store.receiptFooter, w));
  }
  return lines;
}

/**
 * Generates standard ESC/POS command payload (ESC @ init + UTF-8 lines + GS V partial cut)
 * ready for Bluetooth / LAN 58mm & 80mm thermal printers.
 */
export function buildEscPosPayload(lines: readonly string[]): string {
  const ESC_INIT = '\x1B\x40';
  const FEED_AND_CUT = '\n\n\n\x1D\x56\x41\x03';
  return `${ESC_INIT}${lines.join('\n')}${FEED_AND_CUT}`;
}
