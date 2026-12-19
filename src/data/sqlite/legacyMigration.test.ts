import { describe, expect, it } from 'vitest';
import {
  buildTaqueriaSeedData,
  LEGACY_SEED_PRODUCT_IDS,
  TAQUERIA_IDS,
} from '../seed/taqueriaSeed';
import {
  extractSlimLocalUiPrefs,
  isUntouchedLegacySeedPrefs,
  normalizeLegacyPosPages,
  parseLegacyUiPrefsForMigration,
  type LegacyStoredUiPrefs,
} from './legacyMigration';

describe('legacyMigration helpers', () => {
  it('normalizes legacy posPages productIds arrays into sparse slot maps', () => {
    const normalized = normalizeLegacyPosPages([
      {
        id: 'legacy-p1',
        name: 'Favoritos',
        columns: 4,
        rows: 4,
        slots: undefined as unknown as Record<number, string>,
        productIds: [TAQUERIA_IDS.prodTaco, TAQUERIA_IDS.prodAgua],
      },
      {
        id: 'modern-p2',
        name: 'Combos',
        columns: 4,
        rows: 3,
        slots: { 2: TAQUERIA_IDS.prodCombo3Tacos },
      },
    ]);

    expect(normalized).toEqual([
      {
        id: 'legacy-p1',
        name: 'Favoritos',
        columns: 4,
        rows: 4,
        slots: { 0: TAQUERIA_IDS.prodTaco, 1: TAQUERIA_IDS.prodAgua },
      },
      {
        id: 'modern-p2',
        name: 'Combos',
        columns: 4,
        rows: 3,
        slots: { 2: TAQUERIA_IDS.prodCombo3Tacos },
      },
    ]);
  });

  it('detects untouched legacy seed v1 vs customized catalog', () => {
    const legacyUntouched: LegacyStoredUiPrefs = {
      seedVersion: 1,
      products: LEGACY_SEED_PRODUCT_IDS.map((id) => ({
        product: {
          id,
          organizationId: TAQUERIA_IDS.org,
          categoryId: TAQUERIA_IDS.catTacos,
          name: `Legacy ${id}`,
          productType: 'SINGLE',
          prepMinutes: 4,
          sellStandalone: true,
        },
        tileColor: '#fff',
        tileForm: 'SQUARE',
        imageUrl: 'https://images.unsplash.com/photo-123',
      })),
    };
    expect(isUntouchedLegacySeedPrefs(legacyUntouched)).toBe(true);

    const customized: LegacyStoredUiPrefs = {
      seedVersion: 1,
      products: [
        ...(legacyUntouched.products ?? []),
        {
          product: {
            id: 'custom-prod-1',
            organizationId: TAQUERIA_IDS.org,
            categoryId: TAQUERIA_IDS.catTacos,
            name: 'Taco Especial',
            productType: 'SINGLE',
            prepMinutes: 5,
            sellStandalone: true,
          },
          tileColor: '#123456',
          tileForm: 'STAR',
          imageUrl: null,
        },
      ],
    };
    expect(isUntouchedLegacySeedPrefs(customized)).toBe(false);
    expect(isUntouchedLegacySeedPrefs({ seedVersion: 2 })).toBe(false);
  });

  it('migrates coarse floor grid (< 8 cols) by scaling dimensions and table coords by 2x', () => {
    const base = buildTaqueriaSeedData();
    const raw = JSON.stringify({
      seedVersion: 2,
      brandThemeId: 'TERRACOTTA',
      colorSchemeMode: 'DARK',
      showProductImages: false,
      posViewMode: 'LIST',
      lockedDeviceMode: 'POS',
      kdsMode: 'TWO_STEP',
      storeProfile: {
        organizationName: 'Taquería Sonora',
        storeName: 'Matriz',
        phone: '662-000-1111',
      },
      posLayoutPrefs: {
        floorMapCols: 6,
        floorMapRows: 5,
        mobileColumns: 2,
      },
      tables: [
        {
          id: 'tbl-1',
          storeId: TAQUERIA_IDS.store,
          zone: 'Terraza',
          name: 'T1',
          capacity: 4,
          sortOrder: 1,
          gridX: 1,
          gridY: 2,
          spanW: 2,
          spanH: 1,
          shape: 'RECTANGLE',
        },
      ],
    } satisfies LegacyStoredUiPrefs);

    const plan = parseLegacyUiPrefsForMigration(raw, base);
    expect(plan).not.toBeNull();
    expect(plan!.needsFineScaleMigration).toBe(true);
    expect(plan!.bundle.settings.floorMapGrid).toEqual({ cols: 12, rows: 10 });
    expect(plan!.bundle.settings.kdsMode).toBe('TWO_STEP');
    expect(plan!.bundle.settings.storeProfile.organizationName).toBe('Taquería Sonora');
    expect(plan!.bundle.catalog.tables[0]).toMatchObject({
      id: 'tbl-1',
      gridX: 2,
      gridY: 4,
      spanW: 4,
      spanH: 2,
      zone: 'Terraza',
    });
    expect(plan!.bundle.floorRooms.some((r) => r.name === 'Terraza')).toBe(true);

    // Slim prefs must ONLY contain local-device UI preferences
    expect(Object.keys(plan!.slimLocalPrefs).sort()).toEqual([
      'brandThemeId',
      'colorSchemeMode',
      'lockedDeviceMode',
      'posLayoutPrefs',
      'posViewMode',
      'showProductImages',
    ]);
    expect(plan!.slimLocalPrefs.posLayoutPrefs).toEqual({
      floorMapCols: 12,
      floorMapRows: 10,
      mobileColumns: 2,
    });
  });

  it('extractSlimLocalUiPrefs strips all domain properties', () => {
    const slim = extractSlimLocalUiPrefs({
      brandThemeId: 'GREEN',
      storeProfile: { storeName: 'Should Not Remain' },
      shifts: [],
      refunds: [],
      products: [],
      printers: [],
    });

    expect(slim).toEqual({ brandThemeId: 'GREEN' });
  });

  it('returns null on malformed JSON', () => {
    expect(parseLegacyUiPrefsForMigration('{bad json', buildTaqueriaSeedData())).toBeNull();
  });
});
