import type {
  SeedProductMeta,
  TaqueriaCatalogSnapshot,
} from '@/data/seed/taqueriaSeed';
import type {
  ComboSlot,
  ComboSlotOption,
  ProductVariant,
  VariantStoreOverride,
} from '@/domain/types';

export interface ComboSlotOptionDraftInput {
  variantId: string;
  priceDeltaCents: number;
  isDefault?: boolean;
}

export interface ComboSlotDraftInput {
  id?: string;
  name: string;
  requiredQty: number;
  allowGroupIdentical: boolean;
  options: readonly ComboSlotOptionDraftInput[];
}

export interface SaveComboProductInput {
  productId?: string;
  name: string;
  basePriceCents: number;
  categoryId: string | null;
  tileColor: string;
  imageUrl: string | null;
  slots: readonly ComboSlotDraftInput[];
}

export interface ValidatedComboCatalogResult {
  savedProductId: string;
  products: SeedProductMeta[];
  variants: ProductVariant[];
  overrides: VariantStoreOverride[];
  comboSlots: ComboSlot[];
  comboSlotOptions: ComboSlotOption[];
}

/**
 * Validates and builds updated catalog arrays when creating or editing a COMBO product
 * along with its step slots (`comboSlots`) and selectable options (`comboSlotOptions`).
 */
export function buildValidatedComboCatalogEntries(params: {
  input: SaveComboProductInput;
  catalog: TaqueriaCatalogSnapshot;
  idGenerator: () => string;
}): ValidatedComboCatalogResult {
  const { input, catalog, idGenerator } = params;
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Escribe el nombre del combo.');
  }
  const safeBasePrice = Math.max(0, Math.round(input.basePriceCents));
  if (!Number.isFinite(safeBasePrice)) {
    throw new Error('Ingresa un precio base válido para el combo.');
  }
  if (input.slots.length === 0) {
    throw new Error('Agrega al menos un paso de selección al combo.');
  }

  const productsById = new Map(
    catalog.products.map((m) => [m.product.id, m.product])
  );
  const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));

  const isEditing = Boolean(input.productId);
  const savedProductId = input.productId ?? idGenerator();

  if (isEditing) {
    const existing = productsById.get(savedProductId);
    if (!existing || existing.productType !== 'COMBO') {
      throw new Error('El combo seleccionado no existe.');
    }
  }

  const newSlots: ComboSlot[] = [];
  const newOptions: ComboSlotOption[] = [];

  input.slots.forEach((slotInput, slotIdx) => {
    const slotName = slotInput.name.trim();
    if (!slotName) {
      throw new Error(`El paso #${slotIdx + 1} necesita un nombre.`);
    }
    if (slotInput.options.length === 0) {
      throw new Error(`El paso "${slotName}" debe incluir al menos una opción.`);
    }

    const requiredQty = Math.max(1, Math.min(20, Math.trunc(slotInput.requiredQty) || 1));
    const slotId = slotInput.id ?? idGenerator();

    newSlots.push({
      id: slotId,
      comboProductId: savedProductId,
      name: slotName,
      requiredQty,
      allowGroupIdentical: slotInput.allowGroupIdentical,
      sortOrder: slotIdx + 1,
    });

    let hasDefault = false;
    const seenVariants = new Set<string>();
    const pendingSlotOptions: ComboSlotOption[] = [];

    slotInput.options.forEach((optInput, optIdx) => {
      const variant = variantsById.get(optInput.variantId);
      if (!variant) {
        throw new Error(`Una variante en el paso "${slotName}" ya no existe.`);
      }
      const ownerProduct = productsById.get(variant.productId);
      if (!ownerProduct || ownerProduct.productType === 'COMBO') {
        throw new Error(
          `El paso "${slotName}" solo puede contener productos individuales (no combos).`
        );
      }
      if (seenVariants.has(variant.id)) {
        return;
      }
      seenVariants.add(variant.id);

      const isDefault = Boolean(optInput.isDefault) && !hasDefault;
      if (isDefault) hasDefault = true;

      pendingSlotOptions.push({
        id: idGenerator(),
        slotId,
        variantId: variant.id,
        priceDeltaCents: Math.max(0, Math.round(optInput.priceDeltaCents)),
        isDefault,
        sortOrder: optIdx + 1,
      });
    });

    if (pendingSlotOptions.length === 0) {
      throw new Error(`El paso "${slotName}" debe incluir al menos una opción válida.`);
    }
    if (!hasDefault) {
      pendingSlotOptions[0] = { ...pendingSlotOptions[0], isDefault: true };
    }
    newOptions.push(...pendingSlotOptions);
  });

  // Update products, variants, overrides
  let nextProducts: SeedProductMeta[];
  let nextVariants: ProductVariant[];
  let nextOverrides: VariantStoreOverride[];

  if (isEditing) {
    nextProducts = catalog.products.map((meta) => {
      if (meta.product.id !== savedProductId) return meta;
      return {
        ...meta,
        tileColor: input.tileColor,
        imageUrl: input.imageUrl?.trim() || null,
        product: {
          ...meta.product,
          name: trimmedName,
          categoryId: input.categoryId,
        },
      };
    });
    nextVariants = catalog.variants.map((v) =>
      v.productId === savedProductId && v.isDefault
        ? { ...v, defaultPriceCents: safeBasePrice }
        : v
    );
    nextOverrides = catalog.overrides;
  } else {
    const newMeta: SeedProductMeta = {
      product: {
        id: savedProductId,
        organizationId: catalog.organizationId,
        categoryId: input.categoryId,
        name: trimmedName,
        productType: 'COMBO',
        prepMinutes: 6,
        sellStandalone: true,
      },
      tileForm: 'SQUARE',
      tileColor: input.tileColor,
      imageUrl: input.imageUrl?.trim() || null,
    };

    const variantId = idGenerator();
    const newVariant: ProductVariant = {
      id: variantId,
      productId: savedProductId,
      sku: `CMB-${savedProductId.slice(0, 6).toUpperCase()}`,
      option1Value: null,
      option2Value: null,
      pricingType: 'FIXED',
      defaultPriceCents: safeBasePrice,
      costCents: Math.round(safeBasePrice * 0.38),
      isDefault: true,
    };

    const newOverride: VariantStoreOverride = {
      id: idGenerator(),
      variantId,
      storeId: catalog.storeId,
      diningOptionId: null,
      stationId: catalog.stations[0]?.id ?? null,
      priceCents: null,
      isAvailable: true,
      remainingQty: null,
    };

    nextProducts = [...catalog.products, newMeta];
    nextVariants = [...catalog.variants, newVariant];
    nextOverrides = [...catalog.overrides, newOverride];
  }

  const oldSlotIds = new Set(
    catalog.comboSlots
      .filter((s) => s.comboProductId === savedProductId)
      .map((s) => s.id)
  );
  const keptSlots = catalog.comboSlots.filter(
    (s) => s.comboProductId !== savedProductId
  );
  const keptOptions = catalog.comboSlotOptions.filter(
    (o) => !oldSlotIds.has(o.slotId)
  );

  return {
    savedProductId,
    products: nextProducts,
    variants: nextVariants,
    overrides: nextOverrides,
    comboSlots: [...keptSlots, ...newSlots],
    comboSlotOptions: [...keptOptions, ...newOptions],
  };
}
