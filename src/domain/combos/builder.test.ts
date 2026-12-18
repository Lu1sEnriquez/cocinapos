import { describe, expect, it } from 'vitest';
import {
  buildComboOrderItems,
  canQuickAddProduct,
  resolveEffectiveModifiers,
  wouldCreateModifierCycle,
} from './builder';
import { calculateOrderTotals } from '../pricing/calculator';
import type {
  ComboSlot,
  ComboSlotOption,
  Modifier,
  ModifierGroup,
  Product,
  ProductVariant,
  VariantStoreOverride,
} from '../types';

function createSeqIdGenerator(prefix = 'id') {
  let seq = 0;
  return () => `${prefix}-${++seq}`;
}

function createTaqueriaFixture() {
  const orgId = 'org-1';
  const storeId = 'store-1';

  const products: Product[] = [
    {
      id: 'prod-combo',
      organizationId: orgId,
      categoryId: 'cat-combos',
      name: 'Combo 3 Tacos + Agua',
      productType: 'COMBO',
      prepMinutes: 8,
      sellStandalone: true,
    },
    {
      id: 'prod-taco',
      organizationId: orgId,
      categoryId: 'cat-tacos',
      name: 'Taco',
      productType: 'SINGLE',
      prepMinutes: 6,
      sellStandalone: true,
    },
    {
      id: 'prod-agua',
      organizationId: orgId,
      categoryId: 'cat-bebidas',
      name: 'Agua Fresca',
      productType: 'SINGLE',
      prepMinutes: 2,
      sellStandalone: true,
    },
  ];

  const variants: ProductVariant[] = [
    {
      id: 'var-combo',
      productId: 'prod-combo',
      sku: 'CMB-3T',
      option1Value: null,
      option2Value: null,
      pricingType: 'FIXED',
      defaultPriceCents: 12000, // $120.00
      costCents: 4500,
      isDefault: true,
    },
    {
      id: 'var-taco',
      productId: 'prod-taco',
      sku: 'TAC-UNI',
      option1Value: null,
      option2Value: null,
      pricingType: 'FIXED',
      defaultPriceCents: 3000, // $30.00 standalone
      costCents: 1100,
      isDefault: true,
    },
    {
      id: 'var-agua',
      productId: 'prod-agua',
      sku: 'AGU-MED',
      option1Value: 'Mediana',
      option2Value: null,
      pricingType: 'FIXED',
      defaultPriceCents: 3000, // $30.00 standalone
      costCents: 600,
      isDefault: true,
    },
  ];

  const overrides: VariantStoreOverride[] = [
    {
      id: 'ov-taco',
      variantId: 'var-taco',
      storeId,
      diningOptionId: null,
      stationId: 'st-plancha',
      priceCents: null,
      isAvailable: true,
      remainingQty: null,
    },
    {
      id: 'ov-agua',
      variantId: 'var-agua',
      storeId,
      diningOptionId: null,
      stationId: 'st-barra',
      priceCents: null,
      isAvailable: true,
      remainingQty: null,
    },
  ];

  const modifierGroups: ModifierGroup[] = [
    {
      id: 'grp-tortilla',
      organizationId: orgId,
      name: 'Tortilla',
      minSelect: 1,
      maxSelect: 1,
      isRequired: true,
      sortOrder: 1,
    },
    {
      id: 'grp-carne',
      organizationId: orgId,
      name: 'Carne',
      minSelect: 1,
      maxSelect: 1,
      isRequired: true,
      sortOrder: 2,
    },
    {
      id: 'grp-verdura',
      organizationId: orgId,
      name: 'Verdura',
      minSelect: 0,
      maxSelect: 3,
      isRequired: false,
      sortOrder: 3,
    },
    {
      id: 'grp-sabor-agua',
      organizationId: orgId,
      name: 'Sabor de Agua',
      minSelect: 1,
      maxSelect: 1,
      isRequired: true,
      sortOrder: 1,
    },
    {
      id: 'grp-endulzante',
      organizationId: orgId,
      name: 'Endulzante',
      minSelect: 1,
      maxSelect: 1,
      isRequired: true,
      sortOrder: 2,
    },
  ];

  const modifiers: Modifier[] = [
    {
      id: 'mod-maiz',
      groupId: 'grp-tortilla',
      name: 'Maíz',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: true,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 1,
    },
    {
      id: 'mod-maiz-dorado',
      groupId: 'grp-tortilla',
      name: 'Maíz dorado',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: false,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 2,
    },
    {
      id: 'mod-harina',
      groupId: 'grp-tortilla',
      name: 'Harina',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: true, // gluten allergy tag for test verification
      isDefault: false,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 3,
    },
    {
      id: 'mod-asada',
      groupId: 'grp-carne',
      name: 'Asada',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: false,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 1,
    },
    {
      id: 'mod-tripa',
      groupId: 'grp-carne',
      name: 'Tripa',
      priceDeltaCents: 1500, // +$15.00 extra
      costDeltaCents: 700,
      isAllergy: false,
      isDefault: false,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 2,
    },
    {
      id: 'mod-cebolla',
      groupId: 'grp-verdura',
      name: 'Cebolla',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: true,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 1,
    },
    {
      id: 'mod-cilantro',
      groupId: 'grp-verdura',
      name: 'Cilantro',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: true,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 2,
    },
    {
      id: 'mod-horchata',
      groupId: 'grp-sabor-agua',
      name: 'Horchata',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: false,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 1,
    },
    {
      id: 'mod-limon',
      groupId: 'grp-sabor-agua',
      name: 'Limón',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: false,
      isAvailable: true,
      triggersGroupId: 'grp-endulzante',
      sortOrder: 2,
    },
    {
      id: 'mod-azucar-normal',
      groupId: 'grp-endulzante',
      name: 'Con azúcar',
      priceDeltaCents: 0,
      costDeltaCents: 0,
      isAllergy: false,
      isDefault: false,
      isAvailable: true,
      triggersGroupId: null,
      sortOrder: 1,
    },
  ];

  const slots: ComboSlot[] = [
    {
      id: 'slot-tacos',
      comboProductId: 'prod-combo',
      name: 'Tacos',
      requiredQty: 3,
      allowGroupIdentical: true,
      sortOrder: 1,
    },
    {
      id: 'slot-agua',
      comboProductId: 'prod-combo',
      name: 'Agua',
      requiredQty: 1,
      allowGroupIdentical: true,
      sortOrder: 2,
    },
  ];

  const slotOptions: ComboSlotOption[] = [
    {
      id: 'opt-taco',
      slotId: 'slot-tacos',
      variantId: 'var-taco',
      priceDeltaCents: 0,
      isDefault: true,
      sortOrder: 1,
    },
    {
      id: 'opt-agua',
      slotId: 'slot-agua',
      variantId: 'var-agua',
      priceDeltaCents: 0,
      isDefault: true,
      sortOrder: 1,
    },
  ];

  const modifierGroupIdsByProductId = new Map<string, readonly string[]>([
    ['prod-taco', ['grp-tortilla', 'grp-carne', 'grp-verdura']],
    ['prod-agua', ['grp-sabor-agua']],
  ]);

  return {
    storeId,
    productsById: new Map(products.map((p) => [p.id, p])),
    variantsById: new Map(variants.map((v) => [v.id, v])),
    overrides,
    modifierGroups,
    modifiers,
    slots,
    slotOptions,
    modifierGroupIdsByProductId,
    comboProduct: products[0],
    comboVariant: variants[0],
  };
}

describe('buildComboOrderItems (Taquería Combo 3 Tacos + Agua)', () => {
  it('builds GROUPED_IDENTICAL mode (3 identical tacos of Harina + Tripa + Horchata = $165)', () => {
    const f = createTaqueriaFixture();
    const result = buildComboOrderItems({
      orderId: 'ord-1',
      storeId: f.storeId,
      diningOptionId: null,
      comboProduct: f.comboProduct,
      comboVariant: f.comboVariant,
      slots: f.slots,
      slotOptions: f.slotOptions,
      slotSelections: [
        {
          slotId: 'slot-tacos',
          mode: 'GROUPED_IDENTICAL',
          picks: [
            {
              variantId: 'var-taco',
              quantity: 3,
              modifierInputs: [
                {
                  groupId: 'grp-tortilla',
                  overrideDefaults: true,
                  selections: [{ modifierId: 'mod-harina' }],
                },
                {
                  groupId: 'grp-carne',
                  selections: [{ modifierId: 'mod-tripa' }],
                },
                // grp-verdura omitted -> 0-tap defaults (Cebolla + Cilantro) auto-applied!
              ],
            },
          ],
        },
        {
          slotId: 'slot-agua',
          mode: 'GROUPED_IDENTICAL',
          picks: [
            {
              variantId: 'var-agua',
              quantity: 1,
              modifierInputs: [
                {
                  groupId: 'grp-sabor-agua',
                  selections: [{ modifierId: 'mod-horchata' }],
                },
              ],
            },
          ],
        },
      ],
      productsById: f.productsById,
      variantsById: f.variantsById,
      overrides: f.overrides,
      modifierGroupIdsByProductId: f.modifierGroupIdsByProductId,
      modifierGroups: f.modifierGroups,
      modifiers: f.modifiers,
      idGenerator: createSeqIdGenerator('g'),
    });

    expect(result.childItems).toHaveLength(2);
    const [tacosChild, aguaChild] = result.childItems;
    expect(tacosChild.quantity).toBe(3);
    expect(tacosChild.stationId).toBe('st-plancha');
    expect(tacosChild.hasAllergy).toBe(true); // Harina flagged allergy
    expect(tacosChild.modifiers.map((m) => m.modifierNameSnapshot)).toEqual([
      'Harina',
      'Tripa',
      'Cebolla',
      'Cilantro',
    ]);
    // +$15 * 3 = +$45 (4500 cents)
    const tripaMod = tacosChild.modifiers.find((m) => m.modifierId === 'mod-tripa');
    expect(tripaMod?.totalPriceDeltaCents).toBe(4500);

    expect(aguaChild.quantity).toBe(1);
    expect(aguaChild.stationId).toBe('st-barra');

    // Accounting allocation sums strictly to combo base price $120.00 (12000)
    const allocatedSum = result.childItems.reduce((s, c) => s + c.allocatedPriceCents, 0);
    expect(allocatedSum).toBe(12000);

    // Order total: $120 base + $45 tripa = $165 (16500)
    const totals = calculateOrderTotals({ items: result.allItems });
    expect(totals.subtotalCents).toBe(16500);
    expect(totals.totalCents).toBe(16500);
  });

  it('builds INDIVIDUAL mode (Taco 1 maíz dorado tripa, Taco 2 harina tripa, Taco 3 maíz asada sin cebolla = $150)', () => {
    const f = createTaqueriaFixture();
    const result = buildComboOrderItems({
      orderId: 'ord-2',
      storeId: f.storeId,
      diningOptionId: null,
      comboProduct: f.comboProduct,
      comboVariant: f.comboVariant,
      slots: f.slots,
      slotOptions: f.slotOptions,
      slotSelections: [
        {
          slotId: 'slot-tacos',
          mode: 'INDIVIDUAL',
          picks: [
            {
              variantId: 'var-taco',
              quantity: 1,
              modifierInputs: [
                {
                  groupId: 'grp-tortilla',
                  overrideDefaults: true,
                  selections: [{ modifierId: 'mod-maiz-dorado' }],
                },
                { groupId: 'grp-carne', selections: [{ modifierId: 'mod-tripa' }] },
              ],
            },
            {
              variantId: 'var-taco',
              quantity: 1,
              modifierInputs: [
                {
                  groupId: 'grp-tortilla',
                  overrideDefaults: true,
                  selections: [{ modifierId: 'mod-harina' }],
                },
                { groupId: 'grp-carne', selections: [{ modifierId: 'mod-tripa' }] },
              ],
            },
            {
              variantId: 'var-taco',
              quantity: 1,
              modifierInputs: [
                // Tortilla defaults to Maíz automatically (0-tap)
                { groupId: 'grp-carne', selections: [{ modifierId: 'mod-asada' }] },
                {
                  groupId: 'grp-verdura',
                  removedDefaultModifierIds: ['mod-cebolla'], // Sin cebolla -> keeps Cilantro only
                  selections: [],
                },
              ],
            },
          ],
        },
        {
          slotId: 'slot-agua',
          mode: 'INDIVIDUAL',
          picks: [
            {
              variantId: 'var-agua',
              quantity: 1,
              modifierInputs: [
                { groupId: 'grp-sabor-agua', selections: [{ modifierId: 'mod-horchata' }] },
              ],
            },
          ],
        },
      ],
      productsById: f.productsById,
      variantsById: f.variantsById,
      overrides: f.overrides,
      modifierGroupIdsByProductId: f.modifierGroupIdsByProductId,
      modifierGroups: f.modifierGroups,
      modifiers: f.modifiers,
      idGenerator: createSeqIdGenerator('ind'),
    });

    expect(result.childItems).toHaveLength(4);
    expect(result.childItems[0].modifiers.map((m) => m.modifierNameSnapshot)).toContain(
      'Maíz dorado'
    );
    expect(result.childItems[1].modifiers.map((m) => m.modifierNameSnapshot)).toContain(
      'Harina'
    );
    expect(result.childItems[2].modifiers.map((m) => m.modifierNameSnapshot)).toEqual([
      'Maíz',
      'Asada',
      'Cilantro',
    ]);

    const allocatedSum = result.childItems.reduce((s, c) => s + c.allocatedPriceCents, 0);
    expect(allocatedSum).toBe(12000);

    // $120 base + 2x $15 tripa = $150 (15000)
    const totals = calculateOrderTotals({ items: result.allItems });
    expect(totals.totalCents).toBe(15000);
  });

  it('rejects 86 (unavailable) components', () => {
    const f = createTaqueriaFixture();
    f.overrides[1].isAvailable = false; // Agua Fresca 86'd

    expect(() =>
      buildComboOrderItems({
        orderId: 'ord-86',
        storeId: f.storeId,
        diningOptionId: null,
        comboProduct: f.comboProduct,
        comboVariant: f.comboVariant,
        slots: f.slots,
        slotOptions: f.slotOptions,
        slotSelections: [
          {
            slotId: 'slot-tacos',
            mode: 'GROUPED_IDENTICAL',
            picks: [
              {
                variantId: 'var-taco',
                quantity: 3,
                modifierInputs: [
                  { groupId: 'grp-carne', selections: [{ modifierId: 'mod-asada' }] },
                ],
              },
            ],
          },
          {
            slotId: 'slot-agua',
            mode: 'GROUPED_IDENTICAL',
            picks: [
              {
                variantId: 'var-agua',
                quantity: 1,
                modifierInputs: [
                  { groupId: 'grp-sabor-agua', selections: [{ modifierId: 'mod-horchata' }] },
                ],
              },
            ],
          },
        ],
        productsById: f.productsById,
        variantsById: f.variantsById,
        overrides: f.overrides,
        modifierGroupIdsByProductId: f.modifierGroupIdsByProductId,
        modifierGroups: f.modifierGroups,
        modifiers: f.modifiers,
        idGenerator: createSeqIdGenerator('x'),
      })
    ).toThrow(/agotado/i);
  });
});

describe('resolveEffectiveModifiers nested triggers', () => {
  it('requires nested group selection when triggering modifier is picked and links parentItemModifierId', () => {
    const f = createTaqueriaFixture();

    expect(() =>
      resolveEffectiveModifiers({
        orderItemId: 'item-agua',
        itemQuantity: 1,
        attachedGroupIds: ['grp-sabor-agua'],
        modifierGroups: f.modifierGroups,
        modifiers: f.modifiers,
        groupInputs: [
          {
            groupId: 'grp-sabor-agua',
            selections: [{ modifierId: 'mod-limon' }], // missing nested Endulzante
          },
        ],
        idGenerator: createSeqIdGenerator('m'),
      })
    ).toThrow(/Endulzante/i);

    const resolved = resolveEffectiveModifiers({
      orderItemId: 'item-agua',
      itemQuantity: 1,
      attachedGroupIds: ['grp-sabor-agua'],
      modifierGroups: f.modifierGroups,
      modifiers: f.modifiers,
      groupInputs: [
        {
          groupId: 'grp-sabor-agua',
          selections: [
            {
              modifierId: 'mod-limon',
              nestedSelections: [{ modifierId: 'mod-azucar-normal' }],
            },
          ],
        },
      ],
      idGenerator: createSeqIdGenerator('m'),
    });

    expect(resolved).toHaveLength(2);
    expect(resolved[0].modifierNameSnapshot).toBe('Limón');
    expect(resolved[1].modifierNameSnapshot).toBe('Con azúcar');
    expect(resolved[1].parentItemModifierId).toBe(resolved[0].id);
  });

  it('detects 1-hop and multi-hop modifier cycles while allowing shared DAG targets', () => {
    const mods = [
      { groupId: 'g-carne', triggersGroupId: 'g-mixta' },
      { groupId: 'g-mixta', triggersGroupId: 'g-termino' },
      { groupId: 'g-sabor', triggersGroupId: 'g-hielo' },
    ];
    // Direct self-loop
    expect(wouldCreateModifierCycle(mods, 'g-carne', 'g-carne')).toBe(true);
    // 2-hop cycle: g-mixta -> g-carne (when g-carne -> g-mixta exists)
    expect(wouldCreateModifierCycle(mods, 'g-mixta', 'g-carne')).toBe(true);
    // 3-hop cycle: g-termino -> g-carne (g-carne -> g-mixta -> g-termino -> g-carne)
    expect(wouldCreateModifierCycle(mods, 'g-termino', 'g-carne')).toBe(true);
    // Multiple parents pointing to same leaf (diamond DAG) is valid
    expect(wouldCreateModifierCycle(mods, 'g-otro', 'g-hielo')).toBe(false);
    expect(wouldCreateModifierCycle(mods, 'g-sabor', 'g-hielo')).toBe(false);
  });

  it('throws a clear error instead of overflowing if persisted modifiers contain a cycle', () => {
    const f = createTaqueriaFixture();
    const cyclicModifiers: Modifier[] = f.modifiers.map((m) =>
      m.id === 'mod-azucar-normal'
        ? { ...m, triggersGroupId: 'grp-sabor-agua' }
        : m
    );
    expect(() =>
      resolveEffectiveModifiers({
        orderItemId: 'item-agua',
        itemQuantity: 1,
        attachedGroupIds: ['grp-sabor-agua'],
        modifierGroups: f.modifierGroups,
        modifiers: cyclicModifiers,
        groupInputs: [
          {
            groupId: 'grp-sabor-agua',
            selections: [
              {
                modifierId: 'mod-limon',
                nestedSelections: [{ modifierId: 'mod-azucar-normal' }],
              },
            ],
          },
        ],
        idGenerator: createSeqIdGenerator('m'),
      })
    ).toThrow(/circular/i);
  });
});

describe('canQuickAddProduct', () => {
  it('allows 1-tap quick-add for single-variant items with zero or optional-only modifier groups', () => {
    const f = createTaqueriaFixture();

    // No modifier groups (e.g. Refresco / Papas)
    expect(
      canQuickAddProduct({
        product: { id: 'prod-refresco', productType: 'SINGLE' },
        variantsCount: 1,
        attachedGroupIds: [],
        modifierGroups: f.modifierGroups,
      })
    ).toBe(true);

    // Optional-only modifier group (Verdura: isRequired=false, minSelect=0)
    expect(
      canQuickAddProduct({
        product: { id: 'prod-gringa', productType: 'SINGLE' },
        variantsCount: 1,
        attachedGroupIds: ['grp-verdura'],
        modifierGroups: f.modifierGroups,
      })
    ).toBe(true);

    // Required modifier group (Carne: isRequired=true) -> must open modal
    expect(
      canQuickAddProduct({
        product: { id: 'prod-taco', productType: 'SINGLE' },
        variantsCount: 1,
        attachedGroupIds: ['grp-carne', 'grp-verdura'],
        modifierGroups: f.modifierGroups,
      })
    ).toBe(false);

    // Multiple variants -> must open modal
    expect(
      canQuickAddProduct({
        product: { id: 'prod-agua', productType: 'SINGLE' },
        variantsCount: 2,
        attachedGroupIds: [],
        modifierGroups: f.modifierGroups,
      })
    ).toBe(false);

    // Combo -> must open modal
    expect(
      canQuickAddProduct({
        product: { id: 'prod-combo', productType: 'COMBO' },
        variantsCount: 1,
        attachedGroupIds: [],
        modifierGroups: f.modifierGroups,
      })
    ).toBe(false);
  });
});
