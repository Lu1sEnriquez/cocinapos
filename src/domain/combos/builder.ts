import {
  allocateComboPriceCents,
  calculateModifierLineCents,
  resolveVariantConfig,
} from '../pricing/calculator';
import type {
  ComboSlot,
  ComboSlotOption,
  Modifier,
  ModifierGroup,
  OrderItemDraft,
  OrderItemModifierDraft,
  Product,
  ProductVariant,
  VariantStoreOverride,
} from '../types';

export interface ModifierSelectionInput {
  modifierId: string;
  quantity?: number;
  /** Optional nested selections triggered by this modifier (e.g. Milk -> Oat Milk) */
  nestedSelections?: readonly ModifierSelectionInput[];
}

export interface GroupModifierInput {
  groupId: string;
  /**
   * When true, default modifiers (`isDefault: true`) in this group are suppressed unless
   * explicitly included in `selections` (e.g., "Sin cebolla" / "Sin cilantro").
   */
  overrideDefaults?: boolean;
  /** Modifier IDs explicitly removed from default inclusions (0-tap removal support). */
  removedDefaultModifierIds?: readonly string[];
  selections: readonly ModifierSelectionInput[];
}

export interface ResolveModifiersParams {
  orderItemId: string;
  itemQuantity: number;
  attachedGroupIds: readonly string[];
  modifierGroups: readonly ModifierGroup[];
  modifiers: readonly Modifier[];
  groupInputs: readonly GroupModifierInput[];
  idGenerator: () => string;
}

/**
 * Returns true if linking a modifier in `sourceGroupId` to trigger `targetGroupId`
 * would introduce a cycle in the modifier-group DAG (1-hop self-loop or N-hop cycle).
 * Multiple distinct parents pointing to the same target (diamond DAG) are allowed.
 */
export function wouldCreateModifierCycle(
  modifiers: readonly Pick<Modifier, 'groupId' | 'triggersGroupId'>[],
  sourceGroupId: string,
  targetGroupId: string | null | undefined
): boolean {
  if (!targetGroupId) return false;
  if (sourceGroupId === targetGroupId) return true;

  const outgoingByGroup = new Map<string, string[]>();
  for (const mod of modifiers) {
    if (!mod.triggersGroupId) continue;
    const list = outgoingByGroup.get(mod.groupId);
    if (list) {
      list.push(mod.triggersGroupId);
    } else {
      outgoingByGroup.set(mod.groupId, [mod.triggersGroupId]);
    }
  }

  const visited = new Set<string>([targetGroupId]);
  const queue: string[] = [targetGroupId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = outgoingByGroup.get(current);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (next === sourceGroupId) {
        return true;
      }
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return false;
}

function validateAndBuildGroupModifiers(
  group: ModifierGroup,
  groupModifiers: readonly Modifier[],
  input: GroupModifierInput | undefined,
  allGroupsById: ReadonlyMap<string, ModifierGroup>,
  modifiersByGroupId: ReadonlyMap<string, readonly Modifier[]>,
  orderItemId: string,
  itemQuantity: number,
  parentItemModifierId: string | null,
  idGenerator: () => string,
  allInputsByGroupId: ReadonlyMap<string, GroupModifierInput>,
  visitedGroupIds: ReadonlySet<string> = new Set()
): OrderItemModifierDraft[] {
  if (visitedGroupIds.has(group.id)) {
    throw new Error(
      `Se detectó una referencia circular en el grupo de modificadores "${group.name}".`
    );
  }
  const nextVisited = new Set(visitedGroupIds);
  nextVisited.add(group.id);
  const removedSet = new Set(input?.removedDefaultModifierIds ?? []);
  const explicitSelections = input?.selections ?? [];

  let effectiveSelections: ModifierSelectionInput[];

  if (explicitSelections.length > 0) {
    // Combine unremoved defaults if not overriding defaults, avoiding duplicate modifier IDs
    if (input?.overrideDefaults) {
      effectiveSelections = [...explicitSelections];
    } else {
      const explicitIds = new Set(explicitSelections.map((s) => s.modifierId));
      const keptDefaults = groupModifiers
        .filter(
          (m) => m.isDefault && m.isAvailable && !removedSet.has(m.id) && !explicitIds.has(m.id)
        )
        .map((m) => ({ modifierId: m.id, quantity: 1 }));
      effectiveSelections = [...keptDefaults, ...explicitSelections];
    }
  } else if (input?.overrideDefaults) {
    effectiveSelections = [];
  } else {
    // 0-tap defaults: auto-apply available default modifiers unless explicitly removed
    effectiveSelections = groupModifiers
      .filter((m) => m.isDefault && m.isAvailable && !removedSet.has(m.id))
      .map((m) => ({ modifierId: m.id, quantity: 1 }));
  }

  const totalSelectedCount = effectiveSelections.reduce(
    (sum, sel) => sum + (sel.quantity ?? 1),
    0
  );

  if (group.isRequired && totalSelectedCount === 0) {
    throw new Error(`El grupo de modificadores "${group.name}" es obligatorio.`);
  }
  if (totalSelectedCount < group.minSelect) {
    throw new Error(
      `El grupo "${group.name}" requiere al menos ${group.minSelect} selección(es).`
    );
  }
  if (group.maxSelect > 0 && totalSelectedCount > group.maxSelect) {
    throw new Error(
      `El grupo "${group.name}" permite máximo ${group.maxSelect} selección(es).`
    );
  }

  const results: OrderItemModifierDraft[] = [];

  for (const sel of effectiveSelections) {
    const mod = groupModifiers.find((m) => m.id === sel.modifierId);
    if (!mod) {
      throw new Error(
        `Modificador "${sel.modifierId}" no pertenece al grupo "${group.name}".`
      );
    }
    if (!mod.isAvailable) {
      throw new Error(`El modificador "${mod.name}" está agotado.`);
    }

    const qty = sel.quantity ?? 1;
    if (qty <= 0) {
      throw new Error(`La cantidad del modificador "${mod.name}" debe ser mayor a 0.`);
    }

    const draftId = idGenerator();
    results.push({
      id: draftId,
      orderItemId,
      parentItemModifierId,
      modifierId: mod.id,
      groupNameSnapshot: group.name,
      modifierNameSnapshot: mod.name,
      quantity: qty,
      unitPriceDeltaCents: mod.priceDeltaCents,
      totalPriceDeltaCents: calculateModifierLineCents(
        mod.priceDeltaCents,
        qty,
        itemQuantity
      ),
      costDeltaCents: mod.costDeltaCents * qty * itemQuantity,
      isAllergy: mod.isAllergy,
    });

    if (mod.triggersGroupId) {
      const nestedGroup = allGroupsById.get(mod.triggersGroupId);
      if (!nestedGroup) {
        throw new Error(
          `Grupo anidado "${mod.triggersGroupId}" no encontrado para "${mod.name}".`
        );
      }
      const nestedGroupMods = modifiersByGroupId.get(nestedGroup.id) ?? [];
      const nestedInput: GroupModifierInput | undefined = sel.nestedSelections
        ? {
            groupId: nestedGroup.id,
            overrideDefaults: true,
            selections: sel.nestedSelections,
          }
        : allInputsByGroupId.get(nestedGroup.id);

      const nestedDrafts = validateAndBuildGroupModifiers(
        nestedGroup,
        nestedGroupMods,
        nestedInput,
        allGroupsById,
        modifiersByGroupId,
        orderItemId,
        itemQuantity,
        draftId,
        idGenerator,
        allInputsByGroupId,
        nextVisited
      );
      results.push(...nestedDrafts);
    }
  }

  return results;
}

/**
 * Resolves effective modifiers for an order item:
 * - Auto-applies 0-tap defaults (`isDefault: true`) unless removed/overridden
 * - Enforces `isRequired`, `minSelect`, `maxSelect`, and availability
 * - Validates and flattens nested modifier groups (`triggersGroupId`)
 */
export function resolveEffectiveModifiers(
  params: ResolveModifiersParams
): OrderItemModifierDraft[] {
  const {
    orderItemId,
    itemQuantity,
    attachedGroupIds,
    modifierGroups,
    modifiers,
    groupInputs,
    idGenerator,
  } = params;

  const groupsById = new Map(modifierGroups.map((g) => [g.id, g]));
  const modifiersByGroupId = new Map<string, Modifier[]>();
  for (const mod of modifiers) {
    const list = modifiersByGroupId.get(mod.groupId) ?? [];
    list.push(mod);
    modifiersByGroupId.set(mod.groupId, list);
  }
  const inputsByGroupId = new Map(groupInputs.map((i) => [i.groupId, i]));

  const drafts: OrderItemModifierDraft[] = [];

  for (const groupId of attachedGroupIds) {
    const group = groupsById.get(groupId);
    if (!group) {
      throw new Error(`Grupo de modificadores "${groupId}" no encontrado.`);
    }
    const groupMods = modifiersByGroupId.get(groupId) ?? [];
    const input = inputsByGroupId.get(groupId);

    const resolved = validateAndBuildGroupModifiers(
      group,
      groupMods,
      input,
      groupsById,
      modifiersByGroupId,
      orderItemId,
      itemQuantity,
      null,
      idGenerator,
      inputsByGroupId
    );
    drafts.push(...resolved);
  }

  return drafts;
}

export type ComboSlotSelectionMode = 'GROUPED_IDENTICAL' | 'INDIVIDUAL';

export interface ComboComponentPick {
  variantId: string;
  quantity: number;
  modifierInputs?: readonly GroupModifierInput[];
  notes?: string | null;
}

export interface ComboSlotSelection {
  slotId: string;
  mode: ComboSlotSelectionMode;
  picks: readonly ComboComponentPick[];
}

export interface BuildComboOrderItemsParams {
  orderId: string;
  storeId: string;
  diningOptionId: string | null;
  comboProduct: Product;
  comboVariant: ProductVariant;
  comboQuantity?: number;
  seatNumber?: number;
  courseNumber?: number;
  notes?: string | null;
  slots: readonly ComboSlot[];
  slotOptions: readonly ComboSlotOption[];
  slotSelections: readonly ComboSlotSelection[];
  productsById: ReadonlyMap<string, Product>;
  variantsById: ReadonlyMap<string, ProductVariant>;
  overrides: readonly VariantStoreOverride[];
  modifierGroupIdsByProductId: ReadonlyMap<string, readonly string[]>;
  modifierGroups: readonly ModifierGroup[];
  modifiers: readonly Modifier[];
  idGenerator: () => string;
}

export interface BuiltComboResult {
  parentItem: OrderItemDraft;
  childItems: OrderItemDraft[];
  allItems: OrderItemDraft[];
}

/**
 * Builds a combo parent OrderItemDraft plus its station-routed child OrderItemDrafts.
 * Supports:
 * - `GROUPED_IDENTICAL`: e.g., 3 identical tacos -> 1 child row with quantity = 3
 * - `INDIVIDUAL`: e.g., 3 different tacos -> 3 child rows with quantity = 1 each
 * Combo base price lives on the parent; children hold only upgrade deltas in `unitPriceCents`
 * plus an accounting `allocatedPriceCents` split summing strictly to parent price.
 */
export function buildComboOrderItems(
  params: BuildComboOrderItemsParams
): BuiltComboResult {
  const {
    orderId,
    storeId,
    diningOptionId,
    comboProduct,
    comboVariant,
    comboQuantity = 1,
    seatNumber = 1,
    courseNumber = 1,
    notes = null,
    slots,
    slotOptions,
    slotSelections,
    productsById,
    variantsById,
    overrides,
    modifierGroupIdsByProductId,
    modifierGroups,
    modifiers,
    idGenerator,
  } = params;

  if (comboProduct.productType !== 'COMBO') {
    throw new Error(`El producto "${comboProduct.name}" no es de tipo COMBO.`);
  }
  if (comboQuantity <= 0) {
    throw new Error('La cantidad del combo debe ser mayor a 0.');
  }

  const comboConfig = resolveVariantConfig(
    comboVariant,
    overrides,
    storeId,
    diningOptionId
  );
  if (
    !comboConfig.isAvailable ||
    (comboConfig.remainingQty !== null && comboConfig.remainingQty < comboQuantity)
  ) {
    throw new Error(`El combo "${comboProduct.name}" está agotado.`);
  }

  const parentId = idGenerator();
  const selectionsBySlotId = new Map(slotSelections.map((s) => [s.slotId, s]));
  const optionsBySlotId = new Map<string, ComboSlotOption[]>();
  for (const opt of slotOptions) {
    const list = optionsBySlotId.get(opt.slotId) ?? [];
    list.push(opt);
    optionsBySlotId.set(opt.slotId, list);
  }

  const childItems: OrderItemDraft[] = [];
  const childWeightsCents: number[] = [];

  const sortedSlots = [...slots]
    .filter((s) => s.comboProductId === comboProduct.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const slot of sortedSlots) {
    const selection = selectionsBySlotId.get(slot.id);
    if (!selection) {
      throw new Error(`Falta seleccionar opciones para "${slot.name}".`);
    }

    if (selection.mode === 'GROUPED_IDENTICAL' && !slot.allowGroupIdentical) {
      throw new Error(`El bloque "${slot.name}" requiere preparación individual.`);
    }

    const totalPickedQty = selection.picks.reduce((sum, p) => sum + p.quantity, 0);
    const expectedQty = slot.requiredQty * comboQuantity;
    if (totalPickedQty !== expectedQty) {
      throw new Error(
        `"${slot.name}" requiere ${expectedQty} pieza(s), se seleccionaron ${totalPickedQty}.`
      );
    }

    const allowedOptions = optionsBySlotId.get(slot.id) ?? [];

    for (const pick of selection.picks) {
      if (pick.quantity <= 0) {
        throw new Error('Cada selección dentro del combo debe tener cantidad positiva.');
      }
      if (selection.mode === 'INDIVIDUAL' && pick.quantity !== 1) {
        throw new Error(
          `En modo individual cada pieza de "${slot.name}" debe registrarse por separado (quantity = 1).`
        );
      }

      const slotOption = allowedOptions.find((o) => o.variantId === pick.variantId);
      if (!slotOption) {
        throw new Error(
          `La variante "${pick.variantId}" no está permitida en "${slot.name}".`
        );
      }

      const childVariant = variantsById.get(pick.variantId);
      if (!childVariant) {
        throw new Error(`Variante "${pick.variantId}" no encontrada.`);
      }
      const childProduct = productsById.get(childVariant.productId);
      if (!childProduct) {
        throw new Error(`Producto "${childVariant.productId}" no encontrado.`);
      }

      const childConfig = resolveVariantConfig(
        childVariant,
        overrides,
        storeId,
        diningOptionId
      );
      if (
        !childConfig.isAvailable ||
        (childConfig.remainingQty !== null && childConfig.remainingQty < pick.quantity)
      ) {
        throw new Error(`"${childProduct.name}" está agotado.`);
      }

      const childId = idGenerator();
      const attachedGroupIds = modifierGroupIdsByProductId.get(childProduct.id) ?? [];
      const resolvedModifiers = resolveEffectiveModifiers({
        orderItemId: childId,
        itemQuantity: pick.quantity,
        attachedGroupIds,
        modifierGroups,
        modifiers,
        groupInputs: pick.modifierInputs ?? [],
        idGenerator,
      });

      const modifierCostSum = resolvedModifiers.reduce(
        (sum, m) => sum + m.costDeltaCents,
        0
      );
      const modifierPriceSum = resolvedModifiers.reduce(
        (sum, m) => sum + m.totalPriceDeltaCents,
        0
      );
      const upgradeUnitDelta = slotOption.priceDeltaCents;
      const childTotalCents = upgradeUnitDelta * pick.quantity + modifierPriceSum;
      const variantLabel = [childVariant.option1Value, childVariant.option2Value]
        .filter(Boolean)
        .join(' / ');

      childItems.push({
        id: childId,
        orderId,
        kitchenBatchId: null,
        parentItemId: parentId,
        comboSlotId: slot.id,
        productId: childProduct.id,
        variantId: childVariant.id,
        stationId: childConfig.stationId,
        productNameSnapshot: childProduct.name,
        variantNameSnapshot: variantLabel || null,
        seatNumber,
        courseNumber,
        quantity: pick.quantity,
        unitPriceCents: upgradeUnitDelta,
        allocatedPriceCents: 0, // Populated right below
        unitCostCents: childVariant.costCents + Math.round(modifierCostSum / pick.quantity),
        discountCents: 0,
        taxCents: 0,
        totalCents: childTotalCents,
        prepMinutes: childProduct.prepMinutes,
        prepStatus: 'DRAFT',
        fireAt: null,
        startedAt: null,
        readyAt: null,
        servedAt: null,
        notes: pick.notes ?? null,
        hasAllergy: resolvedModifiers.some((m) => m.isAllergy),
        voidReason: null,
        voidedBy: null,
        voidedAt: null,
        modifiers: resolvedModifiers,
      });

      childWeightsCents.push(childConfig.priceCents * pick.quantity);
    }
  }

  const comboTotalBaseCents = comboConfig.priceCents * comboQuantity;
  const allocatedShares = allocateComboPriceCents(comboTotalBaseCents, childWeightsCents);
  childItems.forEach((child, idx) => {
    child.allocatedPriceCents = allocatedShares[idx];
  });

  const parentCostCents = childItems.reduce(
    (sum, child) => sum + child.unitCostCents * child.quantity,
    0
  );
  const comboVariantLabel = [comboVariant.option1Value, comboVariant.option2Value]
    .filter(Boolean)
    .join(' / ');

  const parentItem: OrderItemDraft = {
    id: parentId,
    orderId,
    kitchenBatchId: null,
    parentItemId: null,
    comboSlotId: null,
    productId: comboProduct.id,
    variantId: comboVariant.id,
    stationId: null, // Parent combo wrapper is not routed to a single station; children are
    productNameSnapshot: comboProduct.name,
    variantNameSnapshot: comboVariantLabel || null,
    seatNumber,
    courseNumber,
    quantity: comboQuantity,
    unitPriceCents: comboConfig.priceCents,
    allocatedPriceCents: comboTotalBaseCents,
    unitCostCents: Math.round(parentCostCents / comboQuantity),
    discountCents: 0,
    taxCents: 0,
    totalCents: comboTotalBaseCents,
    prepMinutes: comboProduct.prepMinutes,
    prepStatus: 'DRAFT',
    fireAt: null,
    startedAt: null,
    readyAt: null,
    servedAt: null,
    notes,
    hasAllergy: childItems.some((c) => c.hasAllergy),
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    modifiers: [],
  };

  return {
    parentItem,
    childItems,
    allItems: [parentItem, ...childItems],
  };
}

/**
 * Returns true when tapping a product tile can safely add 1 unit directly (applying any
 * optional default modifiers) without forcing the customization modal.
 * Products that are combos, have multiple variants, or have any required modifier group
 * always open their selector modal on tap so kitchen never receives guessed choices.
 */
export function canQuickAddProduct(params: {
  product: Pick<Product, 'id' | 'productType'>;
  variantsCount: number;
  defaultVariantPricingType?: 'FIXED' | 'VARIABLE';
  attachedGroupIds: readonly string[];
  modifierGroups: readonly ModifierGroup[];
}): boolean {
  if (
    params.product.productType === 'COMBO' ||
    params.variantsCount !== 1 ||
    params.defaultVariantPricingType === 'VARIABLE'
  ) {
    return false;
  }
  if (params.attachedGroupIds.length === 0) {
    return true;
  }
  const groupsById = new Map(params.modifierGroups.map((g) => [g.id, g]));
  for (const gid of params.attachedGroupIds) {
    const group = groupsById.get(gid);
    if (group && (group.isRequired || group.minSelect > 0)) {
      return false;
    }
  }
  return true;
}
