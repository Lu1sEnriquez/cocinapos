import { describe, expect, it } from 'vitest';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  clampFloorGridConfig,
  computeChairPositions,
  getDefaultTableSpan,
  moveTableOnFloorGrid,
  resolveFloorTableRects,
} from './floorMap';

function makeTable(
  id: string,
  overrides: Partial<SeedDiningTable> = {}
): SeedDiningTable {
  return {
    id,
    storeId: 'store-1',
    zone: 'Salón',
    name: `Mesa ${id}`,
    capacity: 4,
    sortOrder: 1,
    shape: 'SQUARE',
    ...overrides,
  };
}

describe('floorMap domain helpers', () => {
  it('assigns non-overlapping rects automatically when coordinates are unset', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { shape: 'SQUARE' }),
      makeTable('t2', { shape: 'RECTANGLE' }),
      makeTable('t3', { shape: 'OVAL' }),
      makeTable('t4', { shape: 'ROUND' }),
    ];

    const rects = resolveFloorTableRects(tables, { cols: 4, rows: 3 });
    expect(rects).toHaveLength(4);
    // Rectangle & Oval default to 2x1 spans
    expect(rects[1].spanW).toBe(2);
    expect(rects[2].spanW).toBe(2);

    // Check zero overlaps across all pairs
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const overlap =
          a.x < b.x + b.spanW &&
          a.x + a.spanW > b.x &&
          a.y < b.y + b.spanH &&
          a.y + a.spanH > b.y;
        expect(overlap).toBe(false);
      }
    }
  });

  it('clamps grid dimensions inside supported floor-map bounds', () => {
    expect(clampFloorGridConfig(1, 20)).toEqual({ cols: 4, rows: 10 });
    expect(clampFloorGridConfig(8, 6)).toEqual({ cols: 8, rows: 6 });
    expect(getDefaultTableSpan('RECTANGLE')).toEqual({ spanW: 2, spanH: 1 });
    expect(getDefaultTableSpan('OVAL')).toEqual({ spanW: 2, spanH: 1 });
    expect(getDefaultTableSpan('ROUND')).toEqual({ spanW: 1, spanH: 1 });
  });

  it('moves a table onto an empty cell and swaps cleanly on direct collision', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { gridX: 0, gridY: 0, spanW: 1, spanH: 1 }),
      makeTable('t2', { gridX: 2, gridY: 1, spanW: 1, spanH: 1 }),
    ];

    // Move t1 onto empty (3, 2)
    const movedEmpty = moveTableOnFloorGrid(tables, 't1', 3, 2, { cols: 6, rows: 5 });
    expect(movedEmpty[0]).toMatchObject({ gridX: 3, gridY: 2 });
    expect(movedEmpty[1]).toMatchObject({ gridX: 2, gridY: 1 });

    // Move t1 onto t2 (2, 1) -> should swap coordinates cleanly
    const swapped = moveTableOnFloorGrid(tables, 't1', 2, 1, { cols: 6, rows: 5 });
    expect(swapped[0]).toMatchObject({ gridX: 2, gridY: 1 });
    expect(swapped[1]).toMatchObject({ gridX: 0, gridY: 0 });
  });

  it('distributes exact chair count around every table shape', () => {
    const round4 = computeChairPositions({
      shape: 'ROUND',
      capacity: 4,
      viewWidth: 100,
      viewHeight: 100,
      tableWidth: 50,
      tableHeight: 50,
    });
    expect(round4).toHaveLength(4);

    const rect6 = computeChairPositions({
      shape: 'RECTANGLE',
      capacity: 6,
      viewWidth: 160,
      viewHeight: 90,
      tableWidth: 110,
      tableHeight: 48,
    });
    expect(rect6).toHaveLength(6);

    const oval8 = computeChairPositions({
      shape: 'OVAL',
      capacity: 8,
      viewWidth: 160,
      viewHeight: 90,
      tableWidth: 110,
      tableHeight: 48,
    });
    expect(oval8).toHaveLength(8);
  });
});
