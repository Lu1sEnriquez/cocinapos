import { describe, expect, it } from 'vitest';
import {
  buildStarterStationsForPreset,
  BUSINESS_PRESETS,
  getBusinessPreset,
} from './presets';

describe('onboarding business presets', () => {
  it('defines four distinct restaurant operation presets', () => {
    expect(BUSINESS_PRESETS.map((p) => p.id)).toEqual([
      'TAQUERIA',
      'RESTAURANT',
      'QUICK_SERVICE',
      'CAFE_BAR',
    ]);
  });

  it('enables courses and seat selection for full-service restaurants', () => {
    const rest = getBusinessPreset('RESTAURANT');
    expect(rest.layoutPatch.operationMode).toBe('RESTAURANT');
    expect(rest.layoutPatch.enableWaiterMode).toBe(true);
    expect(rest.layoutPatch.enableFloorMap).toBe(true);
    expect(rest.layoutPatch.enableCourses).toBe(true);
    expect(rest.layoutPatch.enableSeatSelection).toBe(true);
  });

  it('simplifies quick-service and cafe presets to basic POS without waiter/floor map', () => {
    for (const id of ['QUICK_SERVICE', 'CAFE_BAR'] as const) {
      const preset = getBusinessPreset(id);
      expect(preset.layoutPatch.operationMode).toBe('BASIC_POS');
      expect(preset.layoutPatch.enableWaiterMode).toBe(false);
      expect(preset.layoutPatch.enableFloorMap).toBe(false);
      expect(preset.layoutPatch.enableDeliveryBoard).toBe(true);
    }
  });

  it('falls back to TAQUERIA and builds ordered starter stations', () => {
    expect(getBusinessPreset(undefined).id).toBe('TAQUERIA');
    const stations = buildStarterStationsForPreset('CAFE_BAR', 'store-1');
    expect(stations).toHaveLength(2);
    expect(stations[0]).toMatchObject({
      storeId: 'store-1',
      name: 'Barra',
      sortOrder: 1,
    });
    expect(stations[1]).toMatchObject({
      storeId: 'store-1',
      name: 'Cocina',
      sortOrder: 2,
    });
  });
});
