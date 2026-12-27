import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedCustomer } from '@/data/seed/taqueriaSeed';
import { SYSTEM_DELIVERY_FEE_PRODUCT_ID } from '@/domain/pricing/channelFees';
import { formatCurrencyCents } from '@/utils/format';
import { sanitizeWhatsappPhone } from './onlineMenu';

const MAPS_URL_REGEX =
  /https?:\/\/(?:maps\.google\.com|www\.google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)\S*/i;

export function extractCustomerMapsUrl(notes?: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(MAPS_URL_REGEX);
  return match ? match[0].replace(/[),.;]+$/, '') : null;
}

export function stripCustomerMapsUrl(notes?: string | null): string {
  if (!notes) return '';
  return notes
    .replace(/(?:^|\s*·\s*|\n)(?:GPS|Mapa):\s*https?:\/\/\S+/gi, '')
    .replace(MAPS_URL_REGEX, '')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .replace(/^[\s·]+|[\s·]+$/g, '')
    .trim();
}

export function composeCustomerNotesWithMapsUrl(
  cleanNotes?: string | null,
  mapsUrl?: string | null
): string | null {
  const base = stripCustomerMapsUrl(cleanNotes);
  const trimmedUrl = (mapsUrl ?? '').trim();
  const validUrl =
    /^https?:\/\/\S+$/i.test(trimmedUrl) ? trimmedUrl : '';
  const parts: string[] = [];
  if (base) parts.push(base);
  if (validUrl) parts.push(`Mapa: ${validUrl}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function extractOrderMapsUrl(
  orderNotes?: string | null,
  customerNotes?: string | null
): string | null {
  return extractCustomerMapsUrl(orderNotes) ?? extractCustomerMapsUrl(customerNotes);
}

function extractAddressFromOrderNotes(orderNotes?: string | null): string | null {
  if (!orderNotes) return null;
  const match = orderNotes.match(/(?:^|·\s*)(?:Dir|Direcci[oó]n):\s*([^·]+)/i);
  return match ? match[1].trim() : null;
}

function extractColonyFromOrderNotes(orderNotes?: string | null): string | null {
  if (!orderNotes) return null;
  const match = orderNotes.match(/(?:^|·\s*)Col\.?\s*([^·]+)/i);
  return match ? match[1].trim() : null;
}

function extractPaymentHintFromOrderNotes(orderNotes?: string | null): string | null {
  if (!orderNotes) return null;
  const match = orderNotes.match(/(?:^|·\s*)Pago:\s*([^·]+)/i);
  return match ? match[1].trim() : null;
}

export interface BuildCourierMessageParams {
  storeName: string;
  order: PersistedOrderRecord;
  customer?: SeedCustomer | null;
  diningOptionName?: string | null;
}

export function buildCourierWhatsappMessage({
  storeName,
  order,
  customer,
  diningOptionName,
}: BuildCourierMessageParams): string {
  const lines: string[] = [];
  const rawName = (order.orderName ?? '').trim();
  const displayName =
    rawName &&
    !rawName.startsWith(`#${order.displayNumber}`) &&
    rawName !== `Mostrador ${order.displayNumber}` &&
    rawName !== `Ticket ${order.displayNumber}`
      ? rawName
      : customer?.name?.trim() || order.customerNameSnapshot?.trim() || '';
  const typeLabel = (diningOptionName ?? '').trim().toUpperCase() || 'ENTREGA';
  const ticketRef = `#${order.displayNumber}${displayName ? ` · ${displayName}` : ''}`;
  lines.push(`🛵 *${typeLabel} ${ticketRef}* — ${storeName.trim() || 'CocinaPOS'}`);
  lines.push('');

  const customerName =
    customer?.name?.trim() || order.customerNameSnapshot?.trim() || '';
  const customerPhone =
    customer?.phone?.trim() || order.customerPhoneSnapshot?.trim() || '';
  const orderColony = extractColonyFromOrderNotes(order.notes);
  const orderAddress =
    extractAddressFromOrderNotes(order.notes) ||
    customer?.defaultAddress?.trim() ||
    '';
  const mapsUrl = extractOrderMapsUrl(order.notes, customer?.notes);

  if (customerName) lines.push(`*Cliente:* ${customerName}`);
  if (customerPhone) lines.push(`*Tel:* ${customerPhone}`);
  if (orderColony) lines.push(`*Colonia:* ${orderColony}`);
  if (orderAddress) lines.push(`*Dirección:* ${orderAddress}`);
  if (mapsUrl) lines.push(`*Mapa:* ${mapsUrl}`);

  const visibleItems = order.items.filter(
    (item) =>
      item.prepStatus !== 'VOIDED' &&
      item.parentItemId === null &&
      item.productId !== SYSTEM_DELIVERY_FEE_PRODUCT_ID
  );
  const deliveryLine = order.items.find(
    (item) =>
      item.prepStatus !== 'VOIDED' &&
      item.productId === SYSTEM_DELIVERY_FEE_PRODUCT_ID
  );

  if (visibleItems.length > 0) {
    const totalUnits = visibleItems.reduce((s, i) => s + i.quantity, 0);
    lines.push('');
    lines.push(`*Pedido (${totalUnits} art.):*`);
    for (const item of visibleItems) {
      const variantPart = item.variantNameSnapshot
        ? ` (${item.variantNameSnapshot})`
        : '';
      const modSummary = item.modifiers
        .map((m) => m.modifierNameSnapshot)
        .filter(Boolean)
        .join(', ');
      const modPart = modSummary ? ` · ${modSummary}` : '';
      lines.push(`• ${item.quantity}x ${item.productNameSnapshot}${variantPart}${modPart}`);
    }
  }

  lines.push('');
  if (deliveryLine) {
    lines.push(
      `*Envío:* ${
        deliveryLine.totalCents > 0
          ? formatCurrencyCents(deliveryLine.totalCents)
          : 'Gratis / Incluido'
      }`
    );
  }

  const remainingCents = Math.max(0, order.totalCents - order.paidCents);
  const paymentHint = extractPaymentHintFromOrderNotes(order.notes);

  if (remainingCents === 0 && order.totalCents > 0) {
    lines.push(`*Cobro:* YA PAGADO (${formatCurrencyCents(order.totalCents)})`);
  } else {
    lines.push(
      `*Cobrar:* ${formatCurrencyCents(remainingCents)}${
        paymentHint ? ` (${paymentHint})` : ''
      }`
    );
  }

  return lines.join('\n');
}

export function buildCourierWhatsappUrl(
  courierPhone: string | null | undefined,
  message: string
): string {
  const digits = sanitizeWhatsappPhone(courierPhone ?? '');
  const encoded = encodeURIComponent(message);
  if (digits.length >= 7) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
