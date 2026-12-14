import { describe, expect, it } from 'vitest';
import { buildTaqueriaSeedData, TAQUERIA_IDS } from '../../data/seed/taqueriaSeed';
import { buildValidatedComboCatalogEntries } from './comboCatalog';

function makeSequentialIdGen() {
  let n = 1;
  return () => `gen-${n++}`;
}

describe('comboCatalog builder helpers', () => {
  it('creates a new COMBO product, variant, override, slots, and enforces default option', () => {
    const catalog = buildTaqueriaSeedData();
    const result = buildValidatedComboCatalogEntries({
      input: {
        name: 'Combo Pareja',
        basePriceCents: 18500,
        categoryId: TAQUERIA_IDS.catCombos,
        tileColor: '#0F4C5C',
        imageUrl: null,
        slots: [
          {
            name: 'Quesadillas',
            requiredQty: 2,
            allowGroupIdentical: true,
            options: [
              { variantId: TAQUERIA_IDS.varQuesadilla, priceDeltaCents: 0 },
              { variantId: TAQUERIA_IDS.varGringa, priceDeltaCents: 1000 },
            ],
          },
          {
            name: 'Bebidas',
            requiredQty: 2,
            allowGroupIdentical: true,
            options: [
              { variantId: TAQUERIA_IDS.varAguaMed, priceDeltaCents: 0, isDefault: true },
              { variantId: TAQUERIA_IDS.varRefresco, priceDeltaCents: 500 },
            ],
          },
        ],
      },
      catalog,
      idGenerator: makeSequentialIdGen(),
    });

    const createdMeta = result.products.find((p) => p.product.id === result.savedProductId);
    expect(createdMeta?.product.name).toBe('Combo Pareja');
    expect(createdMeta?.product.productType).toBe('COMBO');

    const createdVar = result.variants.find((v) => v.productId === result.savedProductId);
    expect(createdVar?.defaultPriceCents).toBe(18500);

    const createdSlots = result.comboSlots.filter((s) => s.comboProductId === result.savedProductId);
    expect(createdSlots).toHaveLength(2);

    const firstSlotOpts = result.comboSlotOptions.filter((o) => o.slotId === createdSlots[0]?.id);
    expect(firstSlotOpts[0]?.isDefault).toBe(true);
    expect(firstSlotOpts[1]?.priceDeltaCents).toBe(1000);
  });

  it('edits an existing COMBO product and replaces its slots cleanly', () => {
    const catalog = buildTaqueriaSeedData();
    const result = buildValidatedComboCatalogEntries({
      input: {
        productId: TAQUERIA_IDS.prodCombo3Tacos,
        name: 'Combo 4 Tacos + Agua',
        basePriceCents: 12900,
        categoryId: TAQUERIA_IDS.catCombos,
        tileColor: '#C2410C',
        imageUrl: null,
        slots: [
          {
            name: 'Tacos',
            requiredQty: 4,
            allowGroupIdentical: true,
            options: [{ variantId: TAQUERIA_IDS.varTaco, priceDeltaCents: 0, isDefault: true }],
          },
        ],
      },
      catalog,
      idGenerator: makeSequentialIdGen(),
    });

    const updatedMeta = result.products.find(
      (p) => p.product.id === TAQUERIA_IDS.prodCombo3Tacos
    );
    expect(updatedMeta?.product.name).toBe('Combo 4 Tacos + Agua');

    const updatedVar = result.variants.find(
      (v) => v.productId === TAQUERIA_IDS.prodCombo3Tacos && v.isDefault
    );
    expect(updatedVar?.defaultPriceCents).toBe(12900);

    const comboSlots = result.comboSlots.filter(
      (s) => s.comboProductId === TAQUERIA_IDS.prodCombo3Tacos
    );
    expect(comboSlots).toHaveLength(1);
    expect(comboSlots[0]?.requiredQty).toBe(4);
  });

  it('rejects empty slots and combo-inside-combo options', () => {
    const catalog = buildTaqueriaSeedData();

    expect(() =>
      buildValidatedComboCatalogEntries({
        input: {
          name: 'Combo vacío',
          basePriceCents: 10000,
          categoryId: null,
          tileColor: '#0F4C5C',
          imageUrl: null,
          slots: [],
        },
        catalog,
        idGenerator: makeSequentialIdGen(),
      })
    ).toThrow(/al menos un paso/i);

    expect(() =>
      buildValidatedComboCatalogEntries({
        input: {
          name: 'Combo recursivo',
          basePriceCents: 10000,
          categoryId: null,
          tileColor: '#0F4C5C',
          imageUrl: null,
          slots: [
            {
              name: 'Paso inválido',
              requiredQty: 1,
              allowGroupIdentical: true,
              options: [{ variantId: TAQUERIA_IDS.varCombo3Tacos, priceDeltaCents: 0 }],
            },
          ],
        },
        catalog,
        idGenerator: makeSequentialIdGen(),
      })
    ).toThrow(/productos individuales/i);
  });
});
