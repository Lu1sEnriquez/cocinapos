import type { PersistedOrderRecord } from '../../data/repository';
import type { ThermalTicketKind } from './escpos';

export interface PrintRecord {
  key: string;
  fingerprint: string;
  printedAtIso: string;
  count: number;
  printerName: string | null;
}

export type PrintGuardDecision =
  | { status: 'ALLOW' }
  | { status: 'IN_FLIGHT'; message: string }
  | {
      status: 'ALREADY_PRINTED';
      previousRecord: PrintRecord;
      elapsedLabel: string;
      message: string;
    };

export type FingerprintableOrder = Pick<
  PersistedOrderRecord,
  'id' | 'totalCents' | 'paidCents' | 'batches' | 'items'
>;

export function buildPrintJobKey(orderId: string, kind: ThermalTicketKind): string {
  return `${orderId}::${kind}`;
}

/**
 * Builds a deterministic fingerprint of the ticket content so unchanged re-prints are
 * detected as duplicates, while modified orders (e.g. new items added before a new pre-bill)
 * are allowed without false-positive duplicate warnings.
 */
export function buildPrintContentFingerprint(
  order: FingerprintableOrder,
  kind: ThermalTicketKind
): string {
  const itemsSig = order.items
    .map(
      (i) =>
        `${i.id}:${i.quantity}:${i.prepStatus}:${i.totalCents}:${i.notes?.trim() ?? ''}`
    )
    .sort()
    .join(',');

  return [
    order.id,
    kind,
    order.totalCents,
    order.paidCents,
    order.batches.length,
    itemsSig,
  ].join('|');
}

export function formatPrintElapsedLabel(printedAtIso: string, nowMs: number): string {
  const printedMs = Date.parse(printedAtIso);
  if (Number.isNaN(printedMs)) {
    return 'recién';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - printedMs) / 1000));
  if (diffSec < 15) {
    return 'hace unos segundos';
  }
  if (diffSec < 60) {
    return `hace ${diffSec}s`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `hace ${diffMin} min`;
  }
  const diffHours = Math.floor(diffMin / 60);
  return `hace ${diffHours} h`;
}

export function evaluatePrintGuard(params: {
  key: string;
  fingerprint: string;
  inFlightKeys: Readonly<Record<string, boolean>>;
  history: Readonly<Record<string, PrintRecord>>;
  nowMs?: number;
}): PrintGuardDecision {
  const { key, fingerprint, inFlightKeys, history, nowMs = Date.now() } = params;

  if (inFlightKeys[key]) {
    return {
      status: 'IN_FLIGHT',
      message: 'Ya se está imprimiendo este ticket. Espera un momento...',
    };
  }

  const prev = history[key];
  if (prev && prev.fingerprint === fingerprint) {
    const elapsedLabel = formatPrintElapsedLabel(prev.printedAtIso, nowMs);
    const timesSuffix = prev.count > 1 ? ` (${prev.count} veces)` : '';
    const printerSuffix = prev.printerName ? ` en ${prev.printerName}` : '';
    return {
      status: 'ALREADY_PRINTED',
      previousRecord: prev,
      elapsedLabel,
      message: `Este ticket ya se imprimió ${elapsedLabel}${printerSuffix}${timesSuffix}. ¿Deseas imprimir una copia?`,
    };
  }

  return { status: 'ALLOW' };
}

export function recordCompletedPrint(
  history: Readonly<Record<string, PrintRecord>>,
  params: {
    key: string;
    fingerprint: string;
    nowIso: string;
    printerName: string | null;
  }
): Record<string, PrintRecord> {
  const prev = history[params.key];
  const nextCount = prev && prev.fingerprint === params.fingerprint ? prev.count + 1 : 1;
  return {
    ...history,
    [params.key]: {
      key: params.key,
      fingerprint: params.fingerprint,
      printedAtIso: params.nowIso,
      count: nextCount,
      printerName: params.printerName,
    },
  };
}
