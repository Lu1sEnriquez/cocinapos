import type {
  ComboSlot,
  ComboSlotOption,
  Modifier,
  ModifierGroup,
  Product,
  ProductVariant,
  VariantStoreOverride,
} from '@/domain/types';

export interface SeedCategory {
  id: string;
  organizationId: string;
  name: string;
  color: string;
  sortOrder: number;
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

export type TableShape = 'SQUARE' | 'ROUND';

export interface SeedDiningTable {
  id: string;
  storeId: string;
  zone: string;
  name: string;
  capacity: number;
  sortOrder: number;
  color?: string;
  shape?: TableShape;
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
  tileForm: 'SQUARE' | 'CIRCLE' | 'HEXAGON';
  imageUrl: string | null;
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
  catCombos: '30000000-0000-4000-8000-000000000001',
  catTacos: '30000000-0000-4000-8000-000000000002',
  catAntojitos: '30000000-0000-4000-8000-000000000003',
  catBebidas: '30000000-0000-4000-8000-000000000004',
  prodCombo3Tacos: '40000000-0000-4000-8000-000000000001',
  prodTaco: '40000000-0000-4000-8000-000000000002',
  prodQuesadilla: '40000000-0000-4000-8000-000000000003',
  prodGringa: '40000000-0000-4000-8000-000000000004',
  prodPapas: '40000000-0000-4000-8000-000000000005',
  prodAgua: '40000000-0000-4000-8000-000000000006',
  prodRefresco: '40000000-0000-4000-8000-000000000007',
  varCombo3Tacos: '41000000-0000-4000-8000-000000000001',
  varTaco: '41000000-0000-4000-8000-000000000002',
  varQuesadilla: '41000000-0000-4000-8000-000000000003',
  varGringa: '41000000-0000-4000-8000-000000000004',
  varPapas: '41000000-0000-4000-8000-000000000005',
  varAguaMed: '41000000-0000-4000-8000-000000000006',
  varAguaLitro: '41000000-0000-4000-8000-000000000007',
  varRefresco: '41000000-0000-4000-8000-000000000008',
  grpTortilla: '50000000-0000-4000-8000-000000000001',
  grpCarne: '50000000-0000-4000-8000-000000000002',
  grpVerdura: '50000000-0000-4000-8000-000000000003',
  grpSaborAgua: '50000000-0000-4000-8000-000000000004',
  grpEndulzante: '50000000-0000-4000-8000-000000000005',
  grpHielo: '50000000-0000-4000-8000-000000000006',
  slotTacos: '60000000-0000-4000-8000-000000000001',
  slotAgua: '60000000-0000-4000-8000-000000000002',
} as const;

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
      { id: TAQUERIA_IDS.catCombos, organizationId: org, name: 'Combos', color: '#16A34A', sortOrder: 1 },
      { id: TAQUERIA_IDS.catTacos, organizationId: org, name: 'Tacos', color: '#EA580C', sortOrder: 2 },
      { id: TAQUERIA_IDS.catAntojitos, organizationId: org, name: 'Antojitos', color: '#D97706', sortOrder: 3 },
      { id: TAQUERIA_IDS.catBebidas, organizationId: org, name: 'Bebidas', color: '#2563EB', sortOrder: 4 },
    ],
    diningOptions: [
      { id: TAQUERIA_IDS.doDineIn, storeId: store, name: 'Aquí', code: 'DINE_IN', isDefault: true, sortOrder: 1, isActive: true, priceMarkupBps: 0, commissionBps: 0, fixedFeeCents: 0 },
      { id: TAQUERIA_IDS.doTakeout, storeId: store, name: 'Para llevar', code: 'TAKEOUT', isDefault: false, sortOrder: 2, isActive: true, priceMarkupBps: 0, commissionBps: 0, fixedFeeCents: 0 },
      { id: TAQUERIA_IDS.doDelivery, storeId: store, name: 'Domicilio', code: 'DELIVERY', isDefault: false, sortOrder: 3, isActive: true, priceMarkupBps: 0, commissionBps: 0, fixedFeeCents: 0 },
    ],
    tables: [
      { id: '23000000-0000-4000-8000-000000000001', storeId: store, zone: 'Salón', name: 'Mesa 1', capacity: 4, sortOrder: 1, color: '#0F4C5C', shape: 'SQUARE' },
      { id: '23000000-0000-4000-8000-000000000002', storeId: store, zone: 'Salón', name: 'Mesa 2', capacity: 4, sortOrder: 2, color: '#0F4C5C', shape: 'SQUARE' },
      { id: '23000000-0000-4000-8000-000000000003', storeId: store, zone: 'Salón', name: 'Mesa 3', capacity: 6, sortOrder: 3, color: '#256D43', shape: 'SQUARE' },
      { id: '23000000-0000-4000-8000-000000000004', storeId: store, zone: 'Terraza', name: 'Mesa 4', capacity: 4, sortOrder: 4, color: '#C2410C', shape: 'ROUND' },
      { id: '23000000-0000-4000-8000-000000000005', storeId: store, zone: 'Barra', name: 'Barra 1', capacity: 2, sortOrder: 5, color: '#6D28D9', shape: 'ROUND' },
    ],
    paymentMethods: [
      { id: TAQUERIA_IDS.pmCash, storeId: store, name: 'Efectivo', methodType: 'CASH', opensCashDrawer: true, sortOrder: 1, isActive: true, commissionBps: 0, surchargeBps: 0, passFeeToCustomer: false },
      { id: TAQUERIA_IDS.pmCard, storeId: store, name: 'Tarjeta', methodType: 'CARD', opensCashDrawer: false, sortOrder: 2, isActive: true, commissionBps: 360, surchargeBps: 0, passFeeToCustomer: false },
      { id: TAQUERIA_IDS.pmTransfer, storeId: store, name: 'Transferencia', methodType: 'TRANSFER', opensCashDrawer: false, sortOrder: 3, isActive: true, commissionBps: 0, surchargeBps: 0, passFeeToCustomer: false },
    ],
    products: [
      {
        product: {
          id: TAQUERIA_IDS.prodCombo3Tacos,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catCombos,
          name: 'Combo 3 Tacos + Agua',
          productType: 'COMBO',
          prepMinutes: 7,
          sellStandalone: true,
        },
        tileColor: '#E7F2F5',
        tileForm: 'SQUARE',
        imageUrl: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=480&q=80',
      },
      {
        product: {
          id: TAQUERIA_IDS.prodTaco,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catTacos,
          name: 'Taco',
          productType: 'SINGLE',
          prepMinutes: 5,
          sellStandalone: true,
        },
        tileColor: '#F6ECE4',
        tileForm: 'SQUARE',
        imageUrl: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=480&q=80',
      },
      {
        product: {
          id: TAQUERIA_IDS.prodQuesadilla,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catAntojitos,
          name: 'Quesadilla',
          productType: 'SINGLE',
          prepMinutes: 6,
          sellStandalone: true,
        },
        tileColor: '#F5F0E3',
        tileForm: 'SQUARE',
        imageUrl: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?auto=format&fit=crop&w=480&q=80',
      },
      {
        product: {
          id: TAQUERIA_IDS.prodGringa,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catAntojitos,
          name: 'Gringa de Pastor',
          productType: 'SINGLE',
          prepMinutes: 7,
          sellStandalone: true,
        },
        tileColor: '#F4EAE2',
        tileForm: 'SQUARE',
        imageUrl: 'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=480&q=80',
      },
      {
        product: {
          id: TAQUERIA_IDS.prodPapas,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catAntojitos,
          name: 'Orden de Papas',
          productType: 'SINGLE',
          prepMinutes: 4,
          sellStandalone: true,
        },
        tileColor: '#F2EFE6',
        tileForm: 'SQUARE',
        imageUrl: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=480&q=80',
      },
      {
        product: {
          id: TAQUERIA_IDS.prodAgua,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catBebidas,
          name: 'Agua Fresca',
          productType: 'SINGLE',
          prepMinutes: 2,
          sellStandalone: true,
        },
        tileColor: '#E8F1F6',
        tileForm: 'CIRCLE',
        imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=480&q=80',
      },
      {
        product: {
          id: TAQUERIA_IDS.prodRefresco,
          organizationId: org,
          categoryId: TAQUERIA_IDS.catBebidas,
          name: 'Refresco',
          productType: 'SINGLE',
          prepMinutes: 1,
          sellStandalone: true,
        },
        tileColor: '#ECEEF3',
        tileForm: 'CIRCLE',
        imageUrl: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=480&q=80',
      },
    ],
    variants: [
      { id: TAQUERIA_IDS.varCombo3Tacos, productId: TAQUERIA_IDS.prodCombo3Tacos, sku: 'CMB-3T', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 12000, costCents: 4400, isDefault: true },
      { id: TAQUERIA_IDS.varTaco, productId: TAQUERIA_IDS.prodTaco, sku: 'TAC-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3000, costCents: 1100, isDefault: true },
      { id: TAQUERIA_IDS.varQuesadilla, productId: TAQUERIA_IDS.prodQuesadilla, sku: 'QSD-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 4500, costCents: 1600, isDefault: true },
      { id: TAQUERIA_IDS.varGringa, productId: TAQUERIA_IDS.prodGringa, sku: 'GRG-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 6500, costCents: 2400, isDefault: true },
      { id: TAQUERIA_IDS.varPapas, productId: TAQUERIA_IDS.prodPapas, sku: 'PAP-01', option1Value: null, option2Value: null, pricingType: 'FIXED', defaultPriceCents: 5500, costCents: 1800, isDefault: true },
      { id: TAQUERIA_IDS.varAguaMed, productId: TAQUERIA_IDS.prodAgua, sku: 'AGU-M', option1Value: 'Mediana 500ml', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3000, costCents: 600, isDefault: true },
      { id: TAQUERIA_IDS.varAguaLitro, productId: TAQUERIA_IDS.prodAgua, sku: 'AGU-L', option1Value: 'Litro 1L', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 4500, costCents: 1000, isDefault: false },
      { id: TAQUERIA_IDS.varRefresco, productId: TAQUERIA_IDS.prodRefresco, sku: 'REF-01', option1Value: '600ml', option2Value: null, pricingType: 'FIXED', defaultPriceCents: 3200, costCents: 1500, isDefault: true },
    ],
    overrides: [
      { id: '42000000-0000-4000-8000-000000000001', variantId: TAQUERIA_IDS.varCombo3Tacos, storeId: store, diningOptionId: null, stationId: null, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000002', variantId: TAQUERIA_IDS.varTaco, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000003', variantId: TAQUERIA_IDS.varQuesadilla, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000004', variantId: TAQUERIA_IDS.varGringa, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000005', variantId: TAQUERIA_IDS.varPapas, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationPlancha, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000006', variantId: TAQUERIA_IDS.varAguaMed, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000007', variantId: TAQUERIA_IDS.varAguaLitro, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
      { id: '42000000-0000-4000-8000-000000000008', variantId: TAQUERIA_IDS.varRefresco, storeId: store, diningOptionId: null, stationId: TAQUERIA_IDS.stationBarra, priceCents: null, isAvailable: true, remainingQty: null },
    ],
    modifierGroups: [
      { id: TAQUERIA_IDS.grpTortilla, organizationId: org, name: 'Tortilla', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.grpCarne, organizationId: org, name: 'Carne', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 2 },
      { id: TAQUERIA_IDS.grpVerdura, organizationId: org, name: 'Verdura y Salsa', minSelect: 0, maxSelect: 4, isRequired: false, sortOrder: 3 },
      { id: TAQUERIA_IDS.grpSaborAgua, organizationId: org, name: 'Sabor de Agua', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.grpEndulzante, organizationId: org, name: 'Endulzante', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 2 },
      { id: TAQUERIA_IDS.grpHielo, organizationId: org, name: 'Hielo', minSelect: 0, maxSelect: 1, isRequired: false, sortOrder: 3 },
    ],
    modifiers: [
      // Tortilla
      { id: '51000000-0000-4000-8000-000000000001', groupId: TAQUERIA_IDS.grpTortilla, name: 'Maíz', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000002', groupId: TAQUERIA_IDS.grpTortilla, name: 'Maíz dorado', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000003', groupId: TAQUERIA_IDS.grpTortilla, name: 'Harina', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      // Carne
      { id: '51000000-0000-4000-8000-000000000004', groupId: TAQUERIA_IDS.grpCarne, name: 'Asada', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000005', groupId: TAQUERIA_IDS.grpCarne, name: 'Pastor', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000006', groupId: TAQUERIA_IDS.grpCarne, name: 'Tripa', priceDeltaCents: 1500, costDeltaCents: 650, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      { id: '51000000-0000-4000-8000-000000000007', groupId: TAQUERIA_IDS.grpCarne, name: 'Cabeza', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 4 },
      // Verdura (0-tap defaults: Cebolla & Cilantro)
      { id: '51000000-0000-4000-8000-000000000008', groupId: TAQUERIA_IDS.grpVerdura, name: 'Cebolla', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000009', groupId: TAQUERIA_IDS.grpVerdura, name: 'Cilantro', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000010', groupId: TAQUERIA_IDS.grpVerdura, name: 'Salsa roja', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 3 },
      { id: '51000000-0000-4000-8000-000000000011', groupId: TAQUERIA_IDS.grpVerdura, name: 'Salsa verde', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 4 },
      // Sabor de Agua
      { id: '51000000-0000-4000-8000-000000000012', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Horchata', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: true, isAvailable: true, triggersGroupId: null, sortOrder: 1 },
      { id: '51000000-0000-4000-8000-000000000013', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Jamaica', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: null, sortOrder: 2 },
      { id: '51000000-0000-4000-8000-000000000014', groupId: TAQUERIA_IDS.grpSaborAgua, name: 'Limón', priceDeltaCents: 0, costDeltaCents: 0, isAllergy: false, isDefault: false, isAvailable: true, triggersGroupId: TAQUERIA_IDS.grpEndulzante, sortOrder: 3 },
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
      { id: '52000000-0000-4000-8000-000000000003', productId: TAQUERIA_IDS.prodTaco, modifierGroupId: TAQUERIA_IDS.grpVerdura, sortOrder: 3 },
      { id: '52000000-0000-4000-8000-000000000004', productId: TAQUERIA_IDS.prodQuesadilla, modifierGroupId: TAQUERIA_IDS.grpTortilla, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000005', productId: TAQUERIA_IDS.prodQuesadilla, modifierGroupId: TAQUERIA_IDS.grpCarne, sortOrder: 2 },
      { id: '52000000-0000-4000-8000-000000000006', productId: TAQUERIA_IDS.prodQuesadilla, modifierGroupId: TAQUERIA_IDS.grpVerdura, sortOrder: 3 },
      { id: '52000000-0000-4000-8000-000000000007', productId: TAQUERIA_IDS.prodGringa, modifierGroupId: TAQUERIA_IDS.grpVerdura, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000008', productId: TAQUERIA_IDS.prodAgua, modifierGroupId: TAQUERIA_IDS.grpSaborAgua, sortOrder: 1 },
      { id: '52000000-0000-4000-8000-000000000009', productId: TAQUERIA_IDS.prodAgua, modifierGroupId: TAQUERIA_IDS.grpHielo, sortOrder: 2 },
    ],
    comboSlots: [
      { id: TAQUERIA_IDS.slotTacos, comboProductId: TAQUERIA_IDS.prodCombo3Tacos, name: 'Tacos', requiredQty: 3, allowGroupIdentical: true, sortOrder: 1 },
      { id: TAQUERIA_IDS.slotAgua, comboProductId: TAQUERIA_IDS.prodCombo3Tacos, name: 'Agua', requiredQty: 1, allowGroupIdentical: true, sortOrder: 2 },
    ],
    comboSlotOptions: [
      { id: '61000000-0000-4000-8000-000000000001', slotId: TAQUERIA_IDS.slotTacos, variantId: TAQUERIA_IDS.varTaco, priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
      { id: '61000000-0000-4000-8000-000000000002', slotId: TAQUERIA_IDS.slotAgua, variantId: TAQUERIA_IDS.varAguaMed, priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
      { id: '61000000-0000-4000-8000-000000000003', slotId: TAQUERIA_IDS.slotAgua, variantId: TAQUERIA_IDS.varAguaLitro, priceDeltaCents: 1500, isDefault: false, sortOrder: 2 },
    ],
    defaultPages: [
      {
        id: 'page-1',
        name: 'Página 1',
        columns: 4,
        rows: 4,
        // Organized by muscle memory with intentional gaps separating food and drinks
        slots: {
          0: TAQUERIA_IDS.prodCombo3Tacos,
          1: TAQUERIA_IDS.prodTaco,
          2: TAQUERIA_IDS.prodQuesadilla,
          3: TAQUERIA_IDS.prodGringa,
          4: TAQUERIA_IDS.prodPapas,
          8: TAQUERIA_IDS.prodAgua,
          9: TAQUERIA_IDS.prodRefresco,
        },
      },
      {
        id: 'page-2',
        name: 'Página 2',
        columns: 4,
        rows: 4,
        slots: {
          0: TAQUERIA_IDS.prodPapas,
          1: TAQUERIA_IDS.prodQuesadilla,
          2: TAQUERIA_IDS.prodGringa,
          4: TAQUERIA_IDS.prodAgua,
          5: TAQUERIA_IDS.prodRefresco,
        },
      },
      {
        id: 'page-combos',
        name: 'Combos',
        columns: 4,
        rows: 4,
        slots: {
          0: TAQUERIA_IDS.prodCombo3Tacos,
        },
      },
    ],
    customers: [
      {
        id: '70000000-0000-4000-8000-000000000001',
        organizationId: org,
        name: 'Carlos Mendoza',
        phone: '662-123-4567',
        defaultAddress: 'Av. Reforma #214, Col. Centro',
        notes: 'Prefiere salsa roja aparte',
      },
      {
        id: '70000000-0000-4000-8000-000000000002',
        organizationId: org,
        name: 'María López',
        phone: '662-987-6543',
        defaultAddress: 'Calle Juárez #88',
        notes: null,
      },
    ],
  };
}
