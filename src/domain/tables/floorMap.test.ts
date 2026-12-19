import { describe, expect, it } from 'vitest';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  clampFloorGridConfig,
  computeChairPositions,
  getDefaultTableSpan,
  moveTableOnFloorGrid,
  resizeTableOnFloorGrid,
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
  it('assigns non-overlapping rects with 2x2 default square and 4x2 rectangle spans', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { shape: 'SQUARE' }),
      makeTable('t2', { shape: 'RECTANGLE' }),
      makeTable('t3', { shape: 'OVAL' }),
      makeTable('t4', { shape: 'ROUND' }),
    ];

    const rects = resolveFloorTableRects(tables, { cols: 12, rows: 10 });
    expect(rects).toHaveLength(4);
    expect(rects[0].spanW).toBe(2);
    expect(rects[1].spanW).toBe(4);
    expect(rects[2].spanW).toBe(4);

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

  it('clamps grid dimensions inside fine floor-map bounds', () => {
    expect(clampFloorGridConfig(2, 40)).toEqual({ cols: 8, rows: 24 });
    expect(clampFloorGridConfig(14, 10)).toEqual({ cols: 14, rows: 10 });
    expect(getDefaultTableSpan('RECTANGLE')).toEqual({ spanW: 4, spanH: 2 });
    expect(getDefaultTableSpan('OVAL')).toEqual({ spanW: 4, spanH: 2 });
    expect(getDefaultTableSpan('ROUND')).toEqual({ spanW: 2, spanH: 2 });
  });

  it('moves tables flush side-by-side, auto-grows bounds, and swaps on collision', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
      makeTable('t2', { gridX: 4, gridY: 2, spanW: 2, spanH: 2 }),
    ];

    // Place t1 flush next to t2 at (2, 2)
    const flush = moveTableOnFloorGrid(tables, 't1', 2, 2, { cols: 12, rows: 10 });
    expect(flush.tables[0]).toMatchObject({ gridX: 2, gridY: 2 });
    expect(flush.tables[1]).toMatchObject({ gridX: 4, gridY: 2 });

    // Drag past bottom edge -> grows rows automatically
    const grown = moveTableOnFloorGrid(flush.tables, 't1', 2, 10, {
      cols: 12,
      rows: 10,
    });
    expect(grown.rows).toBe(12);
    expect(grown.tables[0]).toMatchObject({ gridX: 2, gridY: 10 });

    // Swap when dragged onto single colliding table
    const swapped = moveTableOnFloorGrid(tables, 't1', 4, 2, { cols: 12, rows: 10 });
    expect(swapped.tables[0]).toMatchObject({ gridX: 4, gridY: 2 });
    expect(swapped.tables[1]).toMatchObject({ gridX: 0, gridY: 0 });
  });

  it('resizes a table interactively and adapts shape proportions automatically', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { shape: 'SQUARE', gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
      makeTable('t2', { shape: 'ROUND', gridX: 6, gridY: 0, spanW: 2, spanH: 2 }),
    ];

    const stretchedRect = resizeTableOnFloorGrid(tables, 't1', 4, 2, {
      cols: 12,
      rows: 10,
    });
    expect(stretchedRect.tables[0]).toMatchObject({
      shape: 'RECTANGLE',
      spanW: 4,
      spanH: 2,
    });

    const stretchedOval = resizeTableOnFloorGrid(stretchedRect.tables, 't2', 3, 2, {
      cols: 12,
      rows: 10,
    });
    expect(stretchedOval.tables[1]).toMatchObject({
      shape: 'OVAL',
      spanW: 3,
      spanH: 2,
    });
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
