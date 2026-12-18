import type { PrinterConfig } from '../../data/device-config/schemas';
import type { PersistedOrderRecord } from '../../data/repository';
import type { StoreProfile } from '../../store/usePosStore';
import {
  buildEscPosPayload,
  buildStationKitchenTickets,
  encodeEscPosPayloadBase64,
} from './escpos';

export interface KitchenPrintJob {
  printer: PrinterConfig;
  lines: string[];
  payloadBase64: string;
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
 */
export function buildKitchenPrintJobs(params: {
  printers: readonly PrinterConfig[];
  order: PersistedOrderRecord;
  stations: readonly { id: string; name: string }[];
  store: StoreProfile;
  diningOptionName?: string;
  batchId?: string | null;
}): KitchenPrintJob[] {
  const { printers, order, stations, store, diningOptionName, batchId = null } =
    params;
  const stationNameById = new Map(stations.map((s) => [s.id, s.name]));
  const jobs: KitchenPrintJob[] = [];

  for (const printer of printers) {
    if (!printer.isEnabled || !printer.printsKitchen) {
      continue;
    }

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
