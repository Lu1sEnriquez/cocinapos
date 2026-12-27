import type { PrinterConfig } from '../../data/device-config/schemas';
import type { PersistedOrderRecord } from '../../data/repository';
import type { StoreProfile } from '../../store/usePosStore';
import {
  buildEscPosPayload,
  buildStationKitchenTickets,
  encodeEscPosPayloadBase64,
  type KitchenRoundPrintMode,
} from './escpos';

export interface KitchenPrintJob {
  printer: PrinterConfig;
  lines: string[];
  payloadBase64: string;
}

function normalizeDeviceCode(code: string | null | undefined): string {
  return (code ?? '').trim().toUpperCase();
}

export function isPrinterVisibleToDevice(
  printer: PrinterConfig,
  currentDeviceCode: string
): boolean {
  const scope = printer.printerScope ?? 'SHARED';
  if (scope !== 'LOCAL_ONLY') {
    return true;
  }
  const cleanCode = normalizeDeviceCode(currentDeviceCode);
  const cleanOwner = normalizeDeviceCode(printer.ownerDeviceCode);
  return cleanCode.length > 0 && cleanOwner === cleanCode;
}

/**
 * Resolves enabled printers visible to the given device for a ticket kind.
 * - Keeps SHARED printers and LOCAL_ONLY printers owned by `currentDeviceCode`.
 * - Prioritizes the device's own LOCAL_ONLY printers ahead of SHARED printers
 *   so receipts/prebills hit a local belt or register printer first with SHARED fallback,
 *   and kitchen jobs include local + shared kitchen printers (LOCAL_ONLY first).
 */
export function resolvePrintersForDevice(
  printers: readonly PrinterConfig[],
  currentDeviceCode: string,
  kind: 'RECEIPT' | 'PREBILL' | 'KITCHEN'
): PrinterConfig[] {
  const cleanCode = normalizeDeviceCode(currentDeviceCode);
  const localMatches: PrinterConfig[] = [];
  const sharedMatches: PrinterConfig[] = [];

  for (const printer of printers) {
    if (!printer.isEnabled) continue;
    const matchesKind =
      kind === 'KITCHEN' ? printer.printsKitchen : printer.printsReceipts;
    if (!matchesKind) continue;

    const scope = printer.printerScope ?? 'SHARED';
    if (scope === 'LOCAL_ONLY') {
      const ownerCode = normalizeDeviceCode(printer.ownerDeviceCode);
      if (cleanCode.length > 0 && ownerCode === cleanCode) {
        localMatches.push(printer);
      }
    } else {
      sharedMatches.push(printer);
    }
  }

  return [...localMatches, ...sharedMatches];
}

/**
 * Merges incoming SHARED printers from a remote LAN Host while keeping all
 * local LOCAL_ONLY printers untouched.
 */
export function mergeRemoteSharedPrinters(
  localPrinters: readonly PrinterConfig[],
  incomingSharedPrinters: readonly PrinterConfig[]
): PrinterConfig[] {
  const localOnly = localPrinters.filter(
    (p) => (p.printerScope ?? 'SHARED') === 'LOCAL_ONLY'
  );
  const localOnlyIds = new Set(localOnly.map((p) => p.id));
  const incomingShared = incomingSharedPrinters
    .filter(
      (p) =>
        (p.printerScope ?? 'SHARED') !== 'LOCAL_ONLY' && !localOnlyIds.has(p.id)
    )
    .map((p) => ({
      ...p,
      printerScope: 'SHARED' as const,
      ownerDeviceCode: null,
    }));

  return [...incomingShared, ...localOnly];
}

export function validatePrinterInput(input: {
  name: string;
  address: string;
  port: number;
}): { name: string; address: string; port: number } {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Escribe un nombre para identificar la impresora.');
  }
  const address = input.address.trim();
  if (!address) {
    throw new Error('Escribe la dirección IP o identificador de la impresora.');
  }
  const port = Math.trunc(input.port);
  if (!Number.isFinite(port) || port < 1 || port > 65535) {
    throw new Error('El puerto TCP debe estar entre 1 y 65535.');
  }
  return { name, address, port };
}

/**
 * Builds ESC/POS print jobs for all enabled kitchen printers (both TCP_LAN and BLUETOOTH),
 * filtering items by each printer's assigned stationIds and respecting single-item and grouping flags.
 * When `currentDeviceCode` is provided, resolves device-visible printers via `resolvePrintersForDevice`.
 */
export function buildKitchenPrintJobs(params: {
  printers: readonly PrinterConfig[];
  order: PersistedOrderRecord;
  stations: readonly { id: string; name: string }[];
  store: StoreProfile;
  diningOptionName?: string;
  batchId?: string | null;
  currentDeviceCode?: string;
  roundPrintMode?: KitchenRoundPrintMode;
  isReprint?: boolean;
}): KitchenPrintJob[] {
  const {
    printers,
    order,
    stations,
    store,
    diningOptionName,
    batchId = null,
    currentDeviceCode,
    roundPrintMode = 'NEW_ONLY',
    isReprint = false,
  } = params;
  const stationNameById = new Map(stations.map((s) => [s.id, s.name]));
  const eligiblePrinters =
    currentDeviceCode !== undefined
      ? resolvePrintersForDevice(printers, currentDeviceCode, 'KITCHEN')
      : printers.filter((p) => p.isEnabled && p.printsKitchen);
  const jobs: KitchenPrintJob[] = [];

  for (const printer of eligiblePrinters) {

    const uniqueStationIds = Array.from(new Set(printer.stationIds.filter(Boolean)));
    const groupSlices: { stationIds: string[]; stationName: string | null }[] =
      uniqueStationIds.length > 0
        ? uniqueStationIds.map((id) => ({
            stationIds: [id],
            stationName: stationNameById.get(id) ?? printer.name,
          }))
        : [{ stationIds: [], stationName: null }];

    for (const slice of groupSlices) {
      const tickets = buildStationKitchenTickets({
        order,
        store,
        paperWidth: printer.paperWidthMm,
        diningOptionName,
        stationIds: slice.stationIds,
        stationName: slice.stationName,
        batchId,
        singleItemPerTicket: printer.printSingleItemPerTicket === true,
        groupIdenticalItems: printer.groupIdenticalKitchenItems === true,
        roundPrintMode,
        isReprint,
      });

      for (const lines of tickets) {
        if (lines.length === 0) continue;
        const payload = buildEscPosPayload(lines, {
          autoCut: printer.autoCut,
          feedLines: printer.feedLines,
        });
        const payloadBase64 = encodeEscPosPayloadBase64(payload);
        jobs.push({ printer, lines, payloadBase64 });
      }
    }
  }

  return jobs;
}

export function buildTestTicketLines(
  printer: PrinterConfig,
  storeName: string
): string[] {
  const w = printer.paperWidthMm === 58 ? 32 : 48;
  const line = '-'.repeat(w);
  return [
    storeName.toUpperCase().slice(0, w),
    'PRUEBA DE IMPRESORA TERMICA',
    line,
    `Impresora: ${printer.name}`,
    `Conexion: ${printer.connectionType}`,
    `Destino: ${printer.address}:${printer.port}`,
    `Ancho: ${printer.paperWidthMm}mm`,
    `Cajon: ${printer.opensCashDrawer ? 'Activado' : 'No'}`,
    line,
    'Si lees esto, tu tiquetera',
    'esta lista para imprimir.',
  ];
}
