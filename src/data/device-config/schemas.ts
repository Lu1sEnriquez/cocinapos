import { z } from 'zod';

export const KdsModeSchema = z.enum(['ONE_TAP', 'TWO_STEP']);

export const ReceiptTemplateSchema = z.object({
  headerLines: z.array(z.string()).default([]),
  footerLines: z.array(z.string()).default(['¡Gracias por su preferencia!']),
  showStorePhone: z.boolean().default(true),
  showWhatsappPhone: z.boolean().default(false),
  showTableName: z.boolean().default(true),
  showWaiterName: z.boolean().default(true),
  showItemNotes: z.boolean().default(true),
  logoUrl: z.string().nullable().default(null),
});

export const StoreSettingsSchema = z.object({
  kdsMode: KdsModeSchema.default('ONE_TAP'),
  slaWarnMin: z.number().int().min(1).default(8),
  slaDangerMin: z.number().int().min(2).default(15),
  requirePinVoid: z.boolean().default(true),
  tipPresetsBps: z.array(z.number().int().min(0)).default([1000, 1500, 2000]),
  enableTables: z.boolean().default(true),
  enableCourses: z.boolean().default(true),
  receiptTemplate: ReceiptTemplateSchema.default({
    headerLines: [],
    footerLines: ['¡Gracias por su preferencia!'],
    showStorePhone: true,
    showWhatsappPhone: false,
    showTableName: true,
    showWaiterName: true,
    showItemNotes: true,
    logoUrl: null,
  }),
});

export const DeviceModeSchema = z.enum(['POS', 'WAITER', 'KDS', 'ADMIN', 'DELIVERY']);
export const PosViewModeSchema = z.enum(['GRID', 'LIST']);

export const PrinterConnectionTypeSchema = z.enum(['TCP_LAN', 'BLUETOOTH']);
export const PrinterDriverProtocolSchema = z.enum(['ESC_POS', 'STAR_PRNT']);
export const PrinterScopeSchema = z.enum(['SHARED', 'LOCAL_ONLY']);
export type PrinterScope = z.infer<typeof PrinterScopeSchema>;

export const PrinterConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  modelId: z.string().optional(),
  modelName: z.string().optional(),
  driverProtocol: PrinterDriverProtocolSchema.optional(),
  connectionType: PrinterConnectionTypeSchema,
  printerScope: PrinterScopeSchema.default('SHARED').optional(),
  ownerDeviceCode: z.string().nullable().optional(),
  address: z.string().min(1), // IP address for TCP_LAN or MAC/identifier for BLUETOOTH
  port: z.number().int().min(1).max(65535).default(9100),
  paperWidthMm: z.union([z.literal(58), z.literal(80)]).default(80),
  autoCut: z.boolean().optional(),
  feedLines: z.number().int().min(0).max(8).optional(),
  printsReceipts: z.boolean().default(true),
  printsKitchen: z.boolean().default(false),
  autoPrintReceipts: z.boolean().optional(),
  printSingleItemPerTicket: z.boolean().optional(),
  groupIdenticalKitchenItems: z.boolean().optional(),
  opensCashDrawer: z.boolean().default(false),
  stationIds: z.array(z.string()).default([]),
  isEnabled: z.boolean().default(true),
});

export const LocalDeviceConfigSchema = z.object({
  deviceId: z.string().min(1),
  deviceCode: z.string().min(1).max(6),
  storeId: z.string().min(1),
  mode: DeviceModeSchema.default('POS'),
  posViewMode: PosViewModeSchema.default('GRID'),
  assignedStationIds: z.array(z.string()).default([]),
  printers: z.array(PrinterConfigSchema).default([]),
  soundAlertsEnabled: z.boolean().default(true),
});

export type StoreSettings = z.infer<typeof StoreSettingsSchema>;
export type ReceiptTemplate = z.infer<typeof ReceiptTemplateSchema>;
export type DeviceMode = z.infer<typeof DeviceModeSchema>;
export type PosViewMode = z.infer<typeof PosViewModeSchema>;
export type PrinterConfig = z.infer<typeof PrinterConfigSchema>;
export type LocalDeviceConfig = z.infer<typeof LocalDeviceConfigSchema>;
