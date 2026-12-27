import type {
  ComboSlot,
  ComboSlotOption,
  Modifier,
  ModifierGroup,
  Product,
  ProductVariant,
  VariantStoreOverride,
} from '@/domain/types';

export type ProductTileForm = 'SQUARE' | 'CIRCLE' | 'HEXAGON' | 'STAR';

export interface SeedCategory {
  id: string;
  organizationId: string;
  name: string;
  color: string;
  sortOrder: number;
  imageUrl?: string | null;
}

export interface SeedStation {
  id: string;
  storeId: string;
  name: string;
  color: string;
  sortOrder: number;
}

export interface SeedDiningOption {
  id: string;
  storeId: string;
  name: string;
  code: 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';
  isDefault: boolean;
  sortOrder: number;
  /** Whether this order type is active in POS/Waiter (defaults to true). */
  isActive?: boolean;
  /** Automatic percentage markup on menu prices for this channel in basis points (e.g. 2500 = +25%). */
  priceMarkupBps?: number;
  /** Internal platform commission in basis points (e.g. 2800 = 28%) for net profit reports. */
  commissionBps?: number;
  /** Optional fixed fee in cents for this channel (0 by default). */
  fixedFeeCents?: number;
}

export type TableShape = 'SQUARE' | 'RECTANGLE' | 'ROUND' | 'OVAL';

export interface SeedDiningTable {
  id: string;
  storeId: string;
  roomId?: string;
  zone: string;
  name: string;
  capacity: number;
  sortOrder: number;
  color?: string;
  shape?: TableShape;
  gridX?: number;
  gridY?: number;
  spanW?: number;
  spanH?: number;
  rotationDeg?: number;
  /** Normalized free-canvas left coordinate (0..1 of room canvas width). */
  canvasX?: number;
  /** Normalized free-canvas top coordinate (0..1 of room canvas height). */
  canvasY?: number;
  /** Normalized free-canvas width fraction (0..1 of room canvas width). */
  canvasW?: number;
  /** Normalized free-canvas height fraction (0..1 of room canvas height). */
  canvasH?: number;
}

export interface SeedPaymentMethod {
  id: string;
  storeId: string;
  name: string;
  methodType: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
  opensCashDrawer: boolean;
  sortOrder: number;
  /** Whether this payment method is enabled in Checkout (defaults to true). */
  isActive?: boolean;
  /** Internal terminal/processor commission in basis points (e.g. 360 = 3.6%) for reports. */
  commissionBps?: number;
  /** Optional customer-facing surcharge in basis points (e.g. 350 = +3.5%). */
  surchargeBps?: number;
  /** Disabled by default. When true and surchargeBps > 0, adds surcharge to customer checkout total. */
  passFeeToCustomer?: boolean;
}

export interface SeedProductMeta {
  product: Product;
  tileColor: string;
  tileForm: ProductTileForm;
  imageUrl: string | null;
  galleryUrls?: string[];
}

export interface PosPageConfig {
  id: string;
  name: string;
  columns: number;
  rows: number;
  /** Sparse map of slotIndex (0..columns*rows-1) -> productId. Omitted keys = intentional gap. */
  slots: Record<number, string>;
}

export interface SeedCustomer {
  id: string;
  organizationId: string;
  name: string;
  phone: string | null;
  defaultAddress: string | null;
  notes: string | null;
}

export interface TaqueriaCatalogSnapshot {
  organizationId: string;
  organizationName: string;
  storeId: string;
  storeName: string;
  deviceId: string;
  deviceCode: string;
  defaultUserId: string;
  defaultUserName: string;
  stations: SeedStation[];
  categories: SeedCategory[];
  diningOptions: SeedDiningOption[];
  tables: SeedDiningTable[];
  paymentMethods: SeedPaymentMethod[];
  products: SeedProductMeta[];
  variants: ProductVariant[];
  overrides: VariantStoreOverride[];
  modifierGroups: ModifierGroup[];
  modifiers: Modifier[];
  productModifierGroups: { id: string; productId: string; modifierGroupId: string; sortOrder: number }[];
  comboSlots: ComboSlot[];
  comboSlotOptions: ComboSlotOption[];
  defaultPages: PosPageConfig[];
  customers: SeedCustomer[];
}

export const TAQUERIA_IDS = {
  org: '10000000-0000-4000-8000-000000000001',
  store: '10000000-0000-4000-8000-000000000010',
  device: '10000000-0000-4000-8000-000000000020',
  userOwner: '10000000-0000-4000-8000-000000000030',
  stationPlancha: '20000000-0000-4000-8000-000000000001',
  stationBarra: '20000000-0000-4000-8000-000000000002',
  doDineIn: '21000000-0000-4000-8000-000000000001',
  doTakeout: '21000000-0000-4000-8000-000000000002',
  doDelivery: '21000000-0000-4000-8000-000000000003',
  pmCash: '22000000-0000-4000-8000-000000000001',
  pmCard: '22000000-0000-4000-8000-000000000002',
  pmTransfer: '22000000-0000-4000-8000-000000000003',
  // Categories
  catCombos: '30000000-0000-4000-8000-000000000001',
  catTacos: '30000000-0000-4000-8000-000000000002',
  catAntojitos: '30000000-0000-4000-8000-000000000003', // Papas y Snacks
  catBebidas: '30000000-0000-4000-8000-000000000004',
  catBurros: '30000000-0000-4000-8000-000000000005',
  catHamburguesas: '30000000-0000-4000-8000-000000000006',
  catExtras: '30000000-0000-4000-8000-000000000007',
  // Products (legacy keys preserved for backward compatibility with tests and persisted orders)
  prodCombo3Tacos: '40000000-0000-4000-8000-000000000001',
  prodTaco: '40000000-0000-4000-8000-000000000002',
  prodQuesadilla: '40000000-0000-4000-8000-000000000003',
  prodGringa: '40000000-0000-4000-8000-000000000004', // Caramelo
  prodPapas: '40000000-0000-4000-8000-000000000005', // Orden de Papas (Francesas / Sazonadas)
  prodAgua: '40000000-0000-4000-8000-000000000006',
  prodRefresco: '40000000-0000-4000-8000-000000000007',
  prodOrdenTacos: '40000000-0000-4000-8000-000000000008',
  prodVampiro: '40000000-0000-4000-8000-000000000009',
  prodBurroTrad: '40000000-0000-4000-8000-000000000010',
  prodBurroEsp: '40000000-0000-4000-8000-000000000011',
  prodPapaAsada: '40000000-0000-4000-8000-000000000012',
  prodHamburguesa: '40000000-0000-4000-8000-000000000013',
  prodNachos: '40000000-0000-4000-8000-000000000014',
  prodBoneless: '40000000-0000-4000-8000-000000000015',
  prodFrijoles: '40000000-0000-4000-8000-000000000016',
  prodExtraVerdura: '40000000-0000-4000-8000-000000000017',
  prodComboBurro: '40000000-0000-4000-8000-000000000018',
  // Variants
  varCombo3Tacos: '41000000-0000-4000-8000-000000000001',
  varTaco: '41000000-0000-4000-8000-000000000002',
  varQuesadilla: '41000000-0000-4000-8000-000000000003',
  varGringa: '41000000-0000-4000-8000-000000000004',
  varPapas: '41000000-0000-4000-8000-000000000005', // Francesas
  varAguaMed: '41000000-0000-4000-8000-000000000006',
  varAguaLitro: '41000000-0000-4000-8000-000000000007',
  varRefresco: '41000000-0000-4000-8000-000000000008', // 600ml
  varPapasSazonadas: '41000000-0000-4000-8000-000000000009',
  varRefrescoLata: '41000000-0000-4000-8000-000000000010',
  varOrdenTacos: '41000000-0000-4000-8000-000000000011',
  varVampiro: '41000000-0000-4000-8000-000000000012',
  varBurroTrad: '41000000-0000-4000-8000-000000000013',
  varBurroEsp: '41000000-0000-4000-8000-000000000014',
  varPapaAsada: '41000000-0000-4000-8000-000000000015',
  varHamburguesaSencilla: '41000000-0000-4000-8000-000000000016',
  varHamburguesaDoble: '41000000-0000-4000-8000-000000000017',
  varNachos: '41000000-0000-4000-8000-000000000018',
  varBoneless: '41000000-0000-4000-8000-000000000019',
  varFrijoles: '41000000-0000-4000-8000-000000000020',
  varExtraVerdura: '41000000-0000-4000-8000-000000000021',
  varComboBurro: '41000000-0000-4000-8000-000000000022',
  // Modifier groups
  grpTortilla: '50000000-0000-4000-8000-000000000001',
  grpCarne: '50000000-0000-4000-8000-000000000002',
  grpVerdura: '50000000-0000-4000-8000-000000000003', // Unused in Sonoran default menu (kept for legacy ref safety)
  grpSaborAgua: '50000000-0000-4000-8000-000000000004',
  grpEndulzante: '50000000-0000-4000-8000-000000000005',
  grpHielo: '50000000-0000-4000-8000-000000000006',
  grpTipoPapas: '50000000-0000-4000-8000-000000000007',
  grpExtras: '50000000-0000-4000-8000-000000000008',
  grpCarnesMixtas: '50000000-0000-4000-8000-000000000009',
  // Combo slots
  slotTacos: '60000000-0000-4000-8000-000000000001',
  slotAgua: '60000000-0000-4000-8000-000000000002',
  slotBurro: '60000000-0000-4000-8000-000000000003',
  slotBebidaBurro: '60000000-0000-4000-8000-000000000004',
} as const;

export const LEGACY_SEED_PRODUCT_IDS: readonly string[] = [
  TAQUERIA_IDS.prodCombo3Tacos,
  TAQUERIA_IDS.prodTaco,
  TAQUERIA_IDS.prodQuesadilla,
  TAQUERIA_IDS.prodGringa,
  TAQUERIA_IDS.prodPapas,
  TAQUERIA_IDS.prodAgua,
  TAQUERIA_IDS.prodRefresco,
];

export function buildTaqueriaSeedData(): TaqueriaCatalogSnapshot {
  const { org, store } = TAQUERIA_IDS;

  return {
    organizationId: org,
    organizationName: 'Taquería El Buen Sabor',
    storeId: store,
    storeName: 'Sucursal Centro',
    deviceId: TAQUERIA_IDS.device,
    deviceCode: 'A',
    defaultUserId: TAQUERIA_IDS.userOwner,
    defaultUserName: 'Caja Principal',
    stations: [
      { id: TAQUERIA_IDS.stationPlancha, storeId: store, name: 'Plancha', color: '#EA580C', sortOrder: 1 },
      { id: TAQUERIA_IDS.stationBarra, storeId: store, name: 'Barra', color: '#2563EB', sortOrder: 2 },
    ],
    categories: [
      { id: TAQUERIA_IDS.catTacos, organizationId: org, name: 'Tacos y Plancha', color: '#EA580C', sortOrder: 1, imageUrl: 'asset://taco-asada' },
      { id: TAQUERIA_IDS.catBurros, organizationId: org, name: 'Burros', color: '#B45309', sortOrder: 2, imageUrl: 'asset://burro-tradicional' },
      { id: TAQUERIA_IDS.catAntojitos, organizationId: org, name: 'Papas y Snacks', color: '#D97706', sortOrder: 3, imageUrl: 'asset://papa-asada' },
      { id: TAQUERIA_IDS.catHamburguesas, organizationId: org, name: 'Hamburguesas', color: '#DC2626', sortOrder: 4, imageUrl: 'asset://hamburguesa' },
      { id: TAQUERIA_IDS.catCombos, organizationId: org, name: 'Combos', color: '#16A34A', sortOrder: 5, imageUrl: 'asset://combo-3-tacos' },
      { id: TAQUERIA_IDS.catExtras, organizationId: org, name: 'Extras', color: '#64748B', sortOrder: 6, imageUrl: 'asset://extra-verdura' },
      { id: TAQUERIA_IDS.catBebidas, organizationId: org, name: 'Bebidas', color: '#2563EB', sortOrder: 7, imageUrl: 'asset://agua-horchata' },
    ],
    diningOptions: [
      { id: TAQUERIA_IDS.doDineIn, storeId: store, name: 'Aquí', code: 'DINE_IN', isDefault: true, sortOrder: 1, isActive: true, priceMarkupBps: 0, commissionBps: 0, fixedFeeCents: 0 },
      { id: TAQUERIA_IDS.doTakeout, storeId: store, name: 'Para llevar', code: 'TAKEOUT', isDefault: false, sortOrder: 2, isActive: true, priceMarkupBps: 0, commissionBps: 0, fixedFeeCents: 0 },
      { id: TAQUERIA_IDS.doDelivery, storeId: store, name: 'Domicilio', code: 'DELIVERY', isDefault: false, sortOrder: 3, isActive: true, priceMarkupBps: 0, commissionBps: 0, fixedFeeCents: 0 },
    ],
    tables: [
      { id: '23000000-0000-4000-8000-000000000001', storeId: store, zone: 'Salón', name: 'Mesa 1', capacity: 4, sortOrder: 1, color: '#0F4C5C', shape: 'SQUARE', gridX: 0, gridY: 0, spanW: 2, spanH: 2 },
      { id: '23000000-0000-4000-8000-000000000002', storeId: store, zone: 'Salón', name: 'Mesa 2', capacity: 4, sortOrder: 2, color: '#0F4C5C', shape: 'SQUARE', gridX: 3, gridY: 0, spanW: 2, spanH: 2 },
      { id: '23000000-0000-4000-8000-000000000003', storeId: store, zone: 'Salón', name: 'Mesa 3', capacity: 6, sortOrder: 3, color: '#256D43', shape: 'RECTANGLE', gridX: 6, gridY: 0, spanW: 4, spanH: 2 },
      { id: '23000000-0000-4000-8000-000000000004', storeId: store, zone: 'Terraza', name: 'Mesa 4', capacity: 4, sortOrder: 4, color: '#C2410C', shape: 'ROUND', gridX: 1, gridY: 3, spanW: 2, spanH: 2 },
      { id: '23000000-0000-4000-8000-000000000005', storeId: store, zone: 'Barra', name: 'Barra 1', capacity: 4, sortOrder: 5, color: '#6D28D9', shape: 'OVAL', gridX: 5, gridY: 3, spanW: 4, spanH: 2 },
    ],
    paymentMethods: [
      { id: TAQUERIA_IDS.pmCash, storeId: store, name: 'Efectivo', methodType: 'CASH', opensCashDrawer: true, sortOrder: 1, isActive: true, commissionBps: 0, surchargeBps: 0, passFeeToCustomer: false },
      { id: TAQUERIA_IDS.pmCard, storeId: store, name: 'Tarjeta', methodType: 'CARD', opensCashDrawer: false, sortOrder: 2, isActive: true, commissionBps: 360, surchargeBps: 0, passFeeToCustomer: false },
      { id: TAQUERIA_IDS.pmTransfer, storeId: store, name: 'Transferencia', methodType: 'TRANSFER', opensCashDrawer: false, sortOrder: 3, isActive: true, commissionBps: 0, surchargeBps: 0, passFeeToCustomer: false },
    ],
    products: [
      {
        product: { id: TAQUERIA_IDS.prodTaco, organizationId: org, categoryId: TAQUERIA_IDS.catTacos, name: 'Taco', productType: 'SINGLE', prepMinutes: 4, sellStandalone: true },
        tileColor: '#F6ECE4',
        tileForm: 'SQUARE',
        imageUrl: 'asset://taco-asada',
      },
      {
        product: { id: TAQUERIA_IDS.prodOrdenTacos, organizationId: org, categoryId: TAQUERIA_IDS.catTacos, name: 'Orden de Tacos', productType: 'SINGLE', prepMinutes: 6, sellStandalone: true },
        tileColor: '#F6ECE4',
        tileForm: 'SQUARE',
        imageUrl: 'asset://orden-tacos',
      },
      {
        product: { id: TAQUERIA_IDS.prodQuesadilla, organizationId: org, categoryId: TAQUERIA_IDS.catTacos, name: 'Quesadilla', productType: 'SINGLE', prepMinutes: 5, sellStandalone: true },
        tileColor: '#F5F0E3',
        tileForm: 'SQUARE',
        imageUrl: 'asset://quesadilla',
      },
      {
        product: { id: TAQUERIA_IDS.prodGringa, organizationId: org, categoryId: TAQUERIA_IDS.catTacos, name: 'Caramelo', productType: 'SINGLE', prepMinutes: 6, sellStandalone: true },
        tileColor: '#F4EAE2',
        tileForm: 'SQUARE',
        imageUrl: 'asset://caramelo',
      },
      {
        product: { id: TAQUERIA_IDS.prodVampiro, organizationId: org, categoryId: TAQUERIA_IDS.catTacos, name: 'Vampiro', productType: 'SINGLE', prepMinutes: 6, sellStandalone: true },
        tileColor: '#F4EAE2',
        tileForm: 'SQUARE',
        imageUrl: 'asset://vampiro',
      },
      {
        product: { id: TAQUERIA_IDS.prodBurroTrad, organizationId: org, categoryId: TAQUERIA_IDS.catBurros, name: 'Burro Tradicional', productType: 'SINGLE', prepMinutes: 6, sellStandalone: true },
        tileColor: '#F5ECE0',
        tileForm: 'SQUARE',
        imageUrl: 'asset://burro-tradicional',
      },
      {
        product: { id: TAQUERIA_IDS.prodBurroEsp, organizationId: org, categoryId: TAQUERIA_IDS.catBurros, name: 'Burro Especial', productType: 'SINGLE', prepMinutes: 8, sellStandalone: true },
        tileColor: '#F5ECE0',
        tileForm: 'SQUARE',
        imageUrl: 'asset://burro-especial',
      },
      {
        product: { id: TAQUERIA_IDS.prodPapaAsada, organizationId: org, categoryId: TAQUERIA_IDS.catAntojitos, name: 'Papa Asada', productType: 'SINGLE', prepMinutes: 8, sellStandalone: true },
        tileColor: '#F2EFE6',
        tileForm: 'SQUARE',
        imageUrl: 'asset://papa-asada',
      },
      {
        product: { id: TAQUERIA_IDS.prodPapas, organizationId: org, categoryId: TAQUERIA_IDS.catAntojitos, name: 'Orden de Papas', productType: 'SINGLE', prepMinutes: 5, sellStandalone: true },
        tileColor: '#F2EFE6',
        tileForm: 'SQUARE',
        imageUrl: 'asset://papas-francesas',
      },
      {
        product: { id: TAQUERIA_IDS.prodNachos, organizationId: org, categoryId: TAQUERIA_IDS.catAntojitos, name: 'Nachos con Carne', productType: 'SINGLE', prepMinutes: 7, sellStandalone: true },
        tileColor: '#F2EFE6',
        tileForm: 'SQUARE',
        imageUrl: 'asset://nachos',
      },
      {
        product: { id: TAQUERIA_IDS.prodBoneless, organizationId: org, categoryId: TAQUERIA_IDS.catAntojitos, name: 'Boneless con Papa', productType: 'SINGLE', prepMinutes: 9, sellStandalone: true },
        tileColor: '#F2EFE6',
        tileForm: 'SQUARE',
        imageUrl: 'asset://boneless',
      },
      {
        product: { id: TAQUERIA_IDS.prodHamburguesa, organizationId: org, categoryId: TAQUERIA_IDS.catHamburguesas, name: 'Hamburguesa', productType: 'SINGLE', prepMinutes: 9, sellStandalone: true },
        tileColor: '#F8E7E7',
        tileForm: 'SQUARE',
        imageUrl: 'asset://hamburguesa',
      },
      {
        product: { id: TAQUERIA_IDS.prodCombo3Tacos, organizationId: org, categoryId: TAQUERIA_IDS.catCombos, name: 'Combo 3 Tacos + Agua', productType: 'COMBO', prepMinutes: 7, sellStandalone: true },
        tileColor: '#E7F2F5',
        tileForm: 'SQUARE',
        imageUrl: 'asset://combo-3-tacos',
      },
      {
        product: { id: TAQUERIA_IDS.prodComboBurro, organizationId: org, categoryId: TAQUERIA_IDS.catCombos, name: 'Combo Burro + Bebida', productType: 'COMBO', prepMinutes: 7, sellStandalone: true },
        tileColor: '#F5ECE0',
        tileForm: 'SQUARE',
        imageUrl: 'asset://burro-tradicional',
      },
      {
        product: { id: TAQUERIA_IDS.prodFrijoles, organizationId: org, categoryId: TAQUERIA_IDS.catExtras, name: 'Frijoles', productType: 'SINGLE', prepMinutes: 2, sellStandalone: true },
        tileColor: '#ECEEF3',
        tileForm: 'SQUARE',
        imageUrl: 'asset://frijoles',
      },
      {
        product: { id: TAQUERIA_IDS.prodExtraVerdura, organizationId: org, categoryId: TAQUERIA_IDS.catExtras, name: 'Servicio de Verdura', productType: 'SINGLE', prepMinutes: 1, sellStandalone: true },
        tileColor: '#E9F4EC',
        tileForm: 'SQUARE',
        imageUrl: 'asset://extra-verdura',
      },
      {
        product: { id: TAQUERIA_IDS.prodAgua, organizationId: org, categoryId: TAQUERIA_IDS.catBebidas, name: 'Agua Fresca', productType: 'SINGLE', prepMinutes: 2, sellStandalone: true },
        tileColor: '#E8F1F6',
        tileForm: 'CIRCLE',
        imageUrl: 'asset://agua-horchata',
      },
      {
        product: { id: TAQUERIA_IDS.prodRefresco, organizationId: org, categoryId: TAQUERIA_IDS.catBebidas, name: 'Refresco', productType: 'SINGLE', prepMinutes: 1, sellStandalone: true },
        tileColor: '#ECEEF3',
        tileForm: 'CIRCLE',
        imageUrl: 'asset://refresco-600',
      },
    ],
    variants: [
      { id: TAQUERIA_IDS.varTaco, productId: TAQUERIA_IDS.prodTaco, sku: 'TAC-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3000, costCents: 1100, isDefault: true },
      { id: TAQUERIA_IDS.varOrdenTacos, productId: TAQUERIA_IDS.prodOrdenTacos, sku: 'ORD-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 11000, costCents: 4200, isDefault: true },
      { id: TAQUERIA_IDS.varQuesadilla, productId: TAQUERIA_IDS.prodQuesadilla, sku: 'QSD-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 4500, costCents: 1600, isDefault: true },
      { id: TAQUERIA_IDS.varGringa, productId: TAQUERIA_IDS.prodGringa, sku: 'CRM-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 6500, costCents: 2400, isDefault: true },
      { id: TAQUERIA_IDS.varVampiro, productId: TAQUERIA_IDS.prodVampiro, sku: 'VMP-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 5500, costCents: 2000, isDefault: true },
      { id: TAQUERIA_IDS.varBurroTrad, productId: TAQUERIA_IDS.prodBurroTrad, sku: 'BUR-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 8500, costCents: 3200, isDefault: true },
      { id: TAQUERIA_IDS.varBurroEsp, productId: TAQUERIA_IDS.prodBurroEsp, sku: 'BUR-02', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 11500, costCents: 4500, isDefault: true },
      { id: TAQUERIA_IDS.varPapaAsada, productId: TAQUERIA_IDS.prodPapaAsada, sku: 'PAPA-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 10500, costCents: 3800, isDefault: true },
      { id: TAQUERIA_IDS.varPapas, productId: TAQUERIA_IDS.prodPapas, sku: 'PAP-FR', option1Value: 'Francesas', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 5500, costCents: 1600, isDefault: true },
      { id: TAQUERIA_IDS.varPapasSazonadas, productId: TAQUERIA_IDS.prodPapas, sku: 'PAP-SZ', option1Value: 'Sazonadas', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 7000, costCents: 2200, isDefault: false },
      { id: TAQUERIA_IDS.varNachos, productId: TAQUERIA_IDS.prodNachos, sku: 'NAC-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 9500, costCents: 3400, isDefault: true },
      { id: TAQUERIA_IDS.varBoneless, productId: TAQUERIA_IDS.prodBoneless, sku: 'BNL-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 12500, costCents: 4800, isDefault: true },
      { id: TAQUERIA_IDS.varHamburguesaSencilla, productId: TAQUERIA_IDS.prodHamburguesa, sku: 'HAM-S', option1Value: 'Sencilla', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 9500, costCents: 3600, isDefault: true },
      { id: TAQUERIA_IDS.varHamburguesaDoble, productId: TAQUERIA_IDS.prodHamburguesa, sku: 'HAM-D', option1Value: 'Doble carne', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 13000, costCents: 5200, isDefault: false },
      { id: TAQUERIA_IDS.varCombo3Tacos, productId: TAQUERIA_IDS.prodCombo3Tacos, sku: 'CMB-3T', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 12000, costCents: 4400, isDefault: true },
      { id: TAQUERIA_IDS.varComboBurro, productId: TAQUERIA_IDS.prodComboBurro, sku: 'CMB-BUR', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 10500, costCents: 3800, isDefault: true },
      { id: TAQUERIA_IDS.varFrijoles, productId: TAQUERIA_IDS.prodFrijoles, sku: 'EXT-FR', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3000, costCents: 800, isDefault: true },
      { id: TAQUERIA_IDS.varExtraVerdura, productId: TAQUERIA_IDS.prodExtraVerdura, sku: 'EXT-VR', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 1500, costCents: 400, isDefault: true },
      { id: TAQUERIA_IDS.varAguaMed, productId: TAQUERIA_IDS.prodAgua, sku: 'AGU-M', option1Value: 'Mediana 500ml', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3000, costCents: 600, isDefault: true },
      { id: TAQUERIA_IDS.varAguaLitro, productId: TAQUERIA_IDS.prodAgua, sku: 'AGU-L', option1Value: 'Litro 1L', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 4500, costCents: 1000, isDefault: false },
      { id: TAQUERIA_IDS.varRefresco, productId: TAQUERIA_IDS.prodRefresco, sku: 'REF-600', option1Value: '600ml', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3200, costCents: 1500, isDefault: true },
      { id: TAQUERIA_IDS.varRefrescoLata, productId: TAQUERIA_IDS.prodRefresco, sku: 'REF-LAT', option1Value: 'Lata', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 2500, costCents: 1200, isDefault: false },
    ],
    overrides: [
      { id: '42000000-0000-4000-8000-000000000001', variantId: TAQUERIA_IDS.varCombo3Tacos, storeId: store, diningOptionId: null, stationId: null, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000022', variantId: TAQUERIA_IDS.varComboBurro, storeId: store, diningOptionId: null, stationId: null, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000002', variantId: TAQUERIA_IDS.varTaco, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000003', variantId: TAQUERIA_IDS.varQuesadilla, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000004', variantId: TAQUERIA_IDS.varGringa, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000005', variantId: TAQUERIA_IDS.varPapas, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000006', variantId: TAQUERIA_IDS.varAguaMed, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000007', variantId: TAQUERIA_IDS.varAguaLitro, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000008', variantId: TAQUERIA_IDS.varRefresco, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000009', variantId: TAQUERIA_IDS.varPapasSazonadas, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000010', variantId: TAQUERIA_IDS.varRefrescoLata, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000011', variantId: TAQUERIA_IDS.varOrdenTacos, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000012', variantId: TAQUERIA_IDS.varVampiro, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000013', variantId: TAQUERIA_IDS.varBurroTrad, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000014', variantId: TAQUERIA_IDS.varBurroEsp, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000015', variantId: TAQUERIA_IDS.varPapaAsada, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000016', variantId: TAQUERIA_IDS.varHamburguesaSencilla, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000017', variantId: TAQUERIA_IDS.varHamburguesaDoble, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000018', variantId: TAQUERIA_IDS.varNachos, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000019', variantId: TAQUERIA_IDS.varBoneless, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000020', variantId: TAQUERIA_IDS.varFrijoles, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000021', variantId: TAQUERIA_IDS.varExtraVerdura, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
    ],
    modifierGroups: [
      { id: TAQUERIA_IDS.grpTortilla, organizationId: org, name: 'Tortilla', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.grpCarne, organizationId: org, name: 'Carne', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 2 },
      { id: TAQUERIA_IDS.grpCarnesMixtas, organizationId: org, name: 'Carnes mixtas', minSelect: 2, maxSelect: 2, isRequired: true, sortOrder: 3 },
      { id: TAQUERIA_IDS.grpTipoPapas, organizationId: org, name: 'Tipo de papas', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 4 },
      { id: TAQUERIA_IDS.grpExtras, organizationId: org, name: 'Extras opcionales', minSelect: 0, maxSelect: 3, isRequired: false, sortOrder: 5 },
      { id: TAQUERIA_IDS.grpSaborAgua, organizationId: org, name: 'Sabor de Agua', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.grpEndulzante, organizationId: org, name: 'Endulzante', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 2 },
      { id: TAQUERIA_IDS.grpHielo, organizationId: org, name: 'Hielo', minSelect: 0, maxSelect: 1, isRequired: false, sortOrder: 3 },
    ],
    modifiers: [
      // Tortilla
      { id: '51000000-0000-4000-8000-000000000001', groupId: TAQUERIA_IDS.grpTortilla, name: 'Maíz', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000002', groupId: TAQUERIA_IDS.grpTortilla, name: 'Maíz dorado', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000003', groupId: TAQUERIA_IDS.grpTortilla, name: 'Harina', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      // Carne (tacos served plain with meat; veggies & salsa are self-serve at the bar)
      { id: '51000000-0000-4000-8000-000000000004', groupId: TAQUERIA_IDS.grpCarne, name: 'Asada', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000005', groupId: TAQUERIA_IDS.grpCarne, name: 'Adobada', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000019', groupId: TAQUERIA_IDS.grpCarne, name: 'Mixta', priceDeltaCents: 500, costDeltaCents: 200, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: TAQUERIA_IDS.grpCarnesMixtas, sortOrder: 3 },
      { id: '51000000-0000-4000-8000-000000000006', groupId: TAQUERIA_IDS.grpCarne, name: 'Tripa', priceDeltaCents: 1500, costDeltaCents: 650, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 4 },
      { id: '51000000-0000-4000-8000-000000000007', groupId: TAQUERIA_IDS.grpCarne, name: 'Cabeza', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 5 },
      // Carnes mixtas (nested under Mixta: choose exactly 2; Mixta +500 + Tripa +1000 = +1500)
      { id: '51000000-0000-4000-8000-000000000028', groupId: TAQUERIA_IDS.grpCarnesMixtas, name: 'Asada', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000029', groupId: TAQUERIA_IDS.grpCarnesMixtas, name: 'Adobada', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000030', groupId: TAQUERIA_IDS.grpCarnesMixtas, name: 'Cabeza', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      { id: '51000000-0000-4000-8000-000000000031', groupId: TAQUERIA_IDS.grpCarnesMixtas, name: 'Tripa', priceDeltaCents: 1000, costDeltaCents: 450, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 4 },
      // Tipo de papas (for Hamburguesa & Boneless)
      { id: '51000000-0000-4000-8000-000000000020', groupId: TAQUERIA_IDS.grpTipoPapas, name: 'Papas a la francesa', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000021', groupId: TAQUERIA_IDS.grpTipoPapas, name: 'Papas sazonadas', priceDeltaCents: 1500, costDeltaCents: 500, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000022', groupId: TAQUERIA_IDS.grpTipoPapas, name: 'Sin papas', priceDeltaCents: -1500, costDeltaCents: -600, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      // Extras opcionales
      { id: '51000000-0000-4000-8000-000000000023', groupId: TAQUERIA_IDS.grpExtras, name: 'Extra queso', priceDeltaCents: 1500, costDeltaCents: 500, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000024', groupId: TAQUERIA_IDS.grpExtras, name: 'Guacamole', priceDeltaCents: 2000, costDeltaCents: 700, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000025', groupId: TAQUERIA_IDS.grpExtras, name: 'Tocino', priceDeltaCents: 1500, costDeltaCents: 600, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      // Sabor de Agua
      { id: '51000000-0000-4000-8000-000000000012', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Horchata', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000013', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Jamaica', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000026', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Cebada', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      { id: '51000000-0000-4000-8000-000000000027', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Piña', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 4 },
      { id: '51000000-0000-4000-8000-000000000014', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Limón', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: TAQUERIA_IDS.grpEndulzante, sortOrder: 5 },
      // Endulzante (nested under Limón)
      { id: '51000000-0000-4000-8000-000000000015', groupId: TAQUERIA_IDS.grpEndulzante, name: 'Con azúcar', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000016', groupId: TAQUERIA_IDS.grpEndulzante, name: 'Sin azúcar', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      // Hielo
      { id: '51000000-0000-4000-8000-000000000017', groupId: TAQUERIA_IDS.grpHielo, name: 'Con hielo', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000018', groupId: TAQUERIA_IDS.grpHielo, name: 'Sin hielo', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
    ],
    productModifierGroups: [
      { id: '52000000-0000-4000-8000-000000000001', productId: TAQUERIA_IDS.prodTaco, modifierGroupId: TAQUERIA_IDS.grpTortilla, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000002', productId: TAQUERIA_IDS.prodTaco, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000003', productId: TAQUERIA_IDS.prodOrdenTacos, modifierGroupId: TAQUERIA_IDS.grpTortilla, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000004', productId: TAQUERIA_IDS.prodOrdenTacos, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000005', productId: TAQUERIA_IDS.prodQuesadilla, modifierGroupId: TAQUERIA_IDS.grpTortilla, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000006', productId: TAQUERIA_IDS.prodQuesadilla, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000007', productId: TAQUERIA_IDS.prodGringa, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000010', productId: TAQUERIA_IDS.prodVampiro, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000011', productId: TAQUERIA_IDS.prodBurroTrad, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000012', productId: TAQUERIA_IDS.prodBurroEsp, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000013', productId: TAQUERIA_IDS.prodBurroEsp, modifierGroupId: TAQUERIA_IDS.grpExtras, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000014', productId: TAQUERIA_IDS.prodPapaAsada, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000015', productId: TAQUERIA_IDS.prodPapaAsada, modifierGroupId: TAQUERIA_IDS.grpExtras, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000016', productId: TAQUERIA_IDS.prodNachos, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000017', productId: TAQUERIA_IDS.prodHamburguesa, modifierGroupId: TAQUERIA_IDS.grpTipoPapas, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000018', productId: TAQUERIA_IDS.prodHamburguesa, modifierGroupId: TAQUERIA_IDS.grpExtras, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000019', productId: TAQUERIA_IDS.prodBoneless, modifierGroupId: TAQUERIA_IDS.grpTipoPapas, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000008', productId: TAQUERIA_IDS.prodAgua, modifierGroupId: TAQUERIA_IDS.grpSaborAgua, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000009', productId: TAQUERIA_IDS.prodAgua, modifierGroupId: TAQUERIA_IDS.grpHielo, sortOrder: 2 },
    ],
    comboSlots: [
      { id: TAQUERIA_IDS.slotTacos, comboProductId: TAQUERIA_IDS.prodCombo3Tacos, name: 'Tacos', requiredQty: 3, allowGroupIdentical: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.slotAgua, comboProductId: TAQUERIA_IDS.prodCombo3Tacos, name: 'Bebida', requiredQty: 1, allowGroupIdentical: true, sortOrder: 2 },
      { id: TAQUERIA_IDS.slotBurro, comboProductId: TAQUERIA_IDS.prodComboBurro, name: 'Burro', requiredQty: 1, allowGroupIdentical: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.slotBebidaBurro, comboProductId: TAQUERIA_IDS.prodComboBurro, name: 'Bebida', requiredQty: 1, allowGroupIdentical: true, sortOrder: 2 },
    ],
    comboSlotOptions: [
      // Combo 3 Tacos + Agua
      { id: '61000000-0000-4000-8000-000000000001', slotId: TAQUERIA_IDS.slotTacos, variantId: TAQUERIA_IDS.varTaco, priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
      { id: '61000000-0000-4000-8000-000000000002', slotId: TAQUERIA_IDS.slotAgua, variantId: TAQUERIA_IDS.varAguaMed, priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
      { id: '61000000-0000-4000-8000-000000000003', slotId: TAQUERIA_IDS.slotAgua, variantId: TAQUERIA_IDS.varAguaLitro, priceDeltaCents: 1500, isDefault: false, sortOrder: 2 },
      { id: '61000000-0000-4000-8000-000000000004', slotId: TAQUERIA_IDS.slotAgua, variantId: TAQUERIA_IDS.varRefrescoLata, priceDeltaCents: 0, isDefault: false, sortOrder: 3 },
      { id: '61000000-0000-4000-8000-000000000005', slotId: TAQUERIA_IDS.slotAgua, variantId: TAQUERIA_IDS.varRefresco, priceDeltaCents: 500, isDefault: false, sortOrder: 4 },
      // Combo Burro + Bebida
      { id: '61000000-0000-4000-8000-000000000006', slotId: TAQUERIA_IDS.slotBurro, variantId: TAQUERIA_IDS.varBurroTrad, priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
      { id: '61000000-0000-4000-8000-000000000007', slotId: TAQUERIA_IDS.slotBurro, variantId: TAQUERIA_IDS.varBurroEsp, priceDeltaCents: 3000, isDefault: false, sortOrder: 2 },
      { id: '61000000-0000-4000-8000-000000000008', slotId: TAQUERIA_IDS.slotBebidaBurro, variantId: TAQUERIA_IDS.varAguaMed, priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
      { id: '61000000-0000-4000-8000-000000000009', slotId: TAQUERIA_IDS.slotBebidaBurro, variantId: TAQUERIA_IDS.varAguaLitro, priceDeltaCents: 1500, isDefault: false, sortOrder: 2 },
      { id: '61000000-0000-4000-8000-000000000010', slotId: TAQUERIA_IDS.slotBebidaBurro, variantId: TAQUERIA_IDS.varRefrescoLata, priceDeltaCents: 0, isDefault: false, sortOrder: 3 },
      { id: '61000000-0000-4000-8000-000000000011', slotId: TAQUERIA_IDS.slotBebidaBurro, variantId: TAQUERIA_IDS.varRefresco, priceDeltaCents: 500, isDefault: false, sortOrder: 4 },
    ],
    defaultPages: [
      {
        id: 'page-1',
        name: 'Página 1',
        columns: 4,
        rows: 4,
        slots: {
          0: TAQUERIA_IDS.prodTaco,
          1: TAQUERIA_IDS.prodOrdenTacos,
          2: TAQUERIA_IDS.prodQuesadilla,
          3: TAQUERIA_IDS.prodGringa,
          4: TAQUERIA_IDS.prodVampiro,
          5: TAQUERIA_IDS.prodBurroTrad,
          6: TAQUERIA_IDS.prodBurroEsp,
          7: TAQUERIA_IDS.prodCombo3Tacos,
          8: TAQUERIA_IDS.prodPapaAsada,
          9: TAQUERIA_IDS.prodPapas,
          10: TAQUERIA_IDS.prodHamburguesa,
          11: TAQUERIA_IDS.prodNachos,
          12: TAQUERIA_IDS.prodAgua,
          13: TAQUERIA_IDS.prodRefresco,
          14: TAQUERIA_IDS.prodFrijoles,
          15: TAQUERIA_IDS.prodExtraVerdura,
        },
      },
      {
        id: 'page-2',
        name: 'Snacks y Bebidas',
        columns: 4,
        rows: 4,
        slots: {
          0: TAQUERIA_IDS.prodHamburguesa,
          1: TAQUERIA_IDS.prodBoneless,
          2: TAQUERIA_IDS.prodPapas,
          3: TAQUERIA_IDS.prodNachos,
          4: TAQUERIA_IDS.prodPapaAsada,
          8: TAQUERIA_IDS.prodAgua,
          9: TAQUERIA_IDS.prodRefresco,
          10: TAQUERIA_IDS.prodFrijoles,
          11: TAQUERIA_IDS.prodExtraVerdura,
        },
      },
      {
        id: 'page-combos',
        name: 'Combos',
        columns: 4,
        rows: 4,
        slots: {
          0: TAQUERIA_IDS.prodCombo3Tacos,
          1: TAQUERIA_IDS.prodComboBurro,
        },
      },
    ],
    customers: [
      {
        id: '70000000-0000-4000-8000-000000000001',
        organizationId: org,
        name: 'Carlos Mendoza',
        phone: '642-123-4567',
        defaultAddress: 'Av. Reforma #214, Col. Centro',
        notes: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000002',
        organizationId: org,
        name: 'María López',
        phone: '642-987-6543',
        defaultAddress: 'Calle Juárez #88',
        notes: null,
      },
    ],
  };
}
