import { describe, expect, it } from 'vitest';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  buildDuplicateTableName,
  buildNextTableName,
  clampBackgroundOpacity,
  clampCanvasAspectRatio,
  clampFloorGridConfig,
  clampTableOverlayOpacity,
  computeChairPositions,
  computeFitCanvasSize,
  computeFitUnitSize,
  computeSnapSteps,
  computeTightRoomSize,
  expandRoomCanvas,
  getDefaultElementSpan,
  getDefaultTableSpan,
  isHexColorDark,
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
  MIN_FLOOR_COLS,
  MIN_FLOOR_ROWS,
  moveElementOnFreeCanvas,
  moveTableOnFloorGrid,
  moveTableOnFreeCanvas,
  recalculateRoomBounds,
  reconcileFloorRoomsAndTables,
  resizeTableOnFloorGrid,
  resizeTableOnFreeCanvas,
  resolveFloorTableRects,
  resolveRoomAspectRatio,
  resolveTableCanvasRects,
  rotateTableOnFloorGrid,
  rotateTableOnFreeCanvas,
  setTableRotationOnFreeCanvas,
  TABLE_COLOR_PRESETS,
  type FloorElement,
  type FloorRoom,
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

  it('reconciles rooms independently per floor/zone without cross-room collisions', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { zone: 'Salón', gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
      makeTable('t2', { zone: 'Piso 2', gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
      makeTable('t3', { zone: 'Terraza', gridX: 0, gridY: 0, spanW: 4, spanH: 2 }),
    ];

    const reconciled = reconcileFloorRoomsAndTables(tables, []);
    expect(reconciled.rooms.map((r) => r.name)).toEqual(['Salón', 'Piso 2', 'Terraza']);
    // All three tables keep (0, 0) in their own independent rooms
    expect(reconciled.tables.every((t) => t.gridX === 0 && t.gridY === 0)).toBe(true);
    expect(new Set(reconciled.tables.map((t) => t.roomId)).size).toBe(3);
  });

  it('clamps grid dimensions inside fine floor-map bounds and provides element defaults', () => {
    expect(clampFloorGridConfig(2, 40)).toEqual({ cols: 8, rows: 24 });
    expect(clampFloorGridConfig(14, 10)).toEqual({ cols: 14, rows: 10 });
    expect(getDefaultTableSpan('RECTANGLE')).toEqual({ spanW: 4, spanH: 2 });
    expect(getDefaultTableSpan('OVAL')).toEqual({ spanW: 4, spanH: 2 });
    expect(getDefaultTableSpan('ROUND')).toEqual({ spanW: 2, spanH: 2 });
    expect(getDefaultElementSpan('WALL')).toMatchObject({ spanW: 4, spanH: 1 });
    expect(getDefaultElementSpan('STAIRS')).toMatchObject({ spanW: 2, spanH: 2 });
  });

  it('moves tables flush side-by-side, auto-grows bounds, and swaps on collision', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
      makeTable('t2', { gridX: 4, gridY: 2, spanW: 2, spanH: 2 }),
    ];

    const flush = moveTableOnFloorGrid(tables, 't1', 2, 2, { cols: 12, rows: 10 });
    expect(flush.tables[0]).toMatchObject({ gridX: 2, gridY: 2 });
    expect(flush.tables[1]).toMatchObject({ gridX: 4, gridY: 2 });

    const grown = moveTableOnFloorGrid(flush.tables, 't1', 2, 10, {
      cols: 12,
      rows: 10,
    });
    expect(grown.rows).toBe(12);
    expect(grown.tables[0]).toMatchObject({ gridX: 2, gridY: 10 });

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

    const rotatedRect = rotateTableOnFloorGrid(stretchedRect.tables, 't1', {
      cols: 12,
      rows: 10,
    });
    expect(rotatedRect.tables[0]).toMatchObject({
      spanW: 2,
      spanH: 4,
    });
  });

  it('toggles 45-degree rotation when rotating a square table', () => {
    const tables: SeedDiningTable[] = [
      makeTable('t1', { shape: 'SQUARE', gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
    ];
    const tilted = rotateTableOnFloorGrid(tables, 't1', { cols: 12, rows: 10 });
    expect(tilted.tables[0].rotationDeg).toBe(45);
    const reset = rotateTableOnFloorGrid(tilted.tables, 't1', { cols: 12, rows: 10 });
    expect(reset.tables[0].rotationDeg).toBe(0);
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

  it('places tables moved from a deleted room into a target room without overlapping existing tables', () => {
    const initial = reconcileFloorRoomsAndTables(
      [
        makeTable('t1', { zone: 'Sala principal', gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
        makeTable('t2', { zone: 'Terraza', gridX: 0, gridY: 0, spanW: 2, spanH: 2 }),
        makeTable('t3', { zone: 'Terraza', gridX: 2, gridY: 0, spanW: 4, spanH: 2 }),
      ],
      []
    );
    const targetRoom = initial.rooms.find((r) => r.name === 'Sala principal')!;
    const removedRoom = initial.rooms.find((r) => r.name === 'Terraza')!;

    const reassigned = initial.tables.map((t) =>
      t.roomId === removedRoom.id
        ? { ...t, roomId: targetRoom.id, zone: targetRoom.name, gridX: undefined, gridY: undefined }
        : t
    );
    const afterDelete = reconcileFloorRoomsAndTables(
      reassigned,
      initial.rooms.filter((r) => r.id !== removedRoom.id)
    );

    expect(afterDelete.rooms).toHaveLength(1);
    expect(afterDelete.tables.every((t) => t.roomId === targetRoom.id)).toBe(true);
    // Existing table t1 retains its original (0, 0) slot
    expect(afterDelete.tables.find((t) => t.id === 't1')).toMatchObject({
      gridX: 0,
      gridY: 0,
    });
    // No pair of tables overlaps in targetRoom
    for (let i = 0; i < afterDelete.tables.length; i += 1) {
      for (let j = i + 1; j < afterDelete.tables.length; j += 1) {
        const a = afterDelete.tables[i];
        const b = afterDelete.tables[j];
        const overlap =
          (a.gridX ?? 0) < (b.gridX ?? 0) + (b.spanW ?? 2) &&
          (a.gridX ?? 0) + (a.spanW ?? 2) > (b.gridX ?? 0) &&
          (a.gridY ?? 0) < (b.gridY ?? 0) + (b.spanH ?? 2) &&
          (a.gridY ?? 0) + (a.spanH ?? 2) > (b.gridY ?? 0);
        expect(overlap).toBe(false);
      }
    }
  });

  it('fits a 12x10 room completely inside a 360x500 phone viewport without overflowing', () => {
    expect(TABLE_COLOR_PRESETS.length).toBeGreaterThanOrEqual(8);

    const boardPadding = 16;
    const unit = computeFitUnitSize({
      containerWidth: 360,
      containerHeight: 500,
      cols: 12,
      rows: 10,
      boardPadding,
      bottomReserved: 54,
      editable: false,
      fillHeight: true,
    });

    expect(unit).toBe(27);
    expect(boardPadding * 2 + 12 * unit).toBeLessThanOrEqual(360);
    expect(boardPadding + 10 * unit + 62).toBeLessThanOrEqual(500);

    // Tall room constrains vertically when fillHeight is enabled
    const tallUnit = computeFitUnitSize({
      containerWidth: 360,
      containerHeight: 500,
      cols: 10,
      rows: 18,
      boardPadding,
      bottomReserved: 54,
      editable: false,
      fillHeight: true,
    });
    expect(tallUnit).toBe(23);
    expect(boardPadding + 18 * tallUnit + 62).toBeLessThanOrEqual(500);

    // Very wide room in read-only mode drops below legacy 44px floor down to min 16px
    const widePhoneUnit = computeFitUnitSize({
      containerWidth: 360,
      containerHeight: 500,
      cols: 18,
      rows: 10,
      boardPadding,
      bottomReserved: 54,
      editable: false,
      fillHeight: true,
    });
    expect(widePhoneUnit).toBe(18);
    expect(boardPadding * 2 + 18 * widePhoneUnit).toBeLessThanOrEqual(360);

    // Edit mode keeps a comfortable minimum dragging unit size
    const editUnit = computeFitUnitSize({
      containerWidth: 360,
      containerHeight: 500,
      cols: 20,
      rows: 10,
      boardPadding,
      editable: true,
      fillHeight: true,
    });
    expect(editUnit).toBe(26);

    // Large tablet caps cleanly at maxBaseUnit = 72
    const tabletUnit = computeFitUnitSize({
      containerWidth: 1280,
      containerHeight: 900,
      cols: 10,
      rows: 8,
      boardPadding,
      editable: false,
      fillHeight: true,
    });
    expect(tabletUnit).toBe(72);
  });

  it('grows and shrinks tight room bounds across tables and elements within min/max limits', () => {
    const baseTables: SeedDiningTable[] = [
      makeTable('t1', { gridX: 1, gridY: 1, spanW: 2, spanH: 2 }),
    ];
    const farElement: FloorElement = {
      id: 'el-wall',
      roomId: 'room-1',
      type: 'WALL',
      x: 12,
      y: 9,
      spanW: 4,
      spanH: 1,
    };

    // Single compact table clamps to floor minimums
    expect(computeTightRoomSize(baseTables, [])).toEqual({
      cols: MIN_FLOOR_COLS,
      rows: MIN_FLOOR_ROWS,
    });

    // Moving a table outward grows cols and rows tightly
    const movedOut: SeedDiningTable[] = [
      ...baseTables,
      makeTable('t2', { gridX: 14, gridY: 10, spanW: 2, spanH: 2 }),
    ];
    expect(computeTightRoomSize(movedOut, [])).toEqual({
      cols: 16,
      rows: 12,
    });

    // Deleting or moving that table back inward shrinks bounds back to minimums
    const movedIn: SeedDiningTable[] = [
      ...baseTables,
      makeTable('t2', { gridX: 3, gridY: 1, spanW: 2, spanH: 2 }),
    ];
    expect(computeTightRoomSize(movedIn, [])).toEqual({
      cols: MIN_FLOOR_COLS,
      rows: MIN_FLOOR_ROWS,
    });

    // Elements also drive room bounds (grow on add/move, shrink on delete)
    expect(computeTightRoomSize(baseTables, [farElement])).toEqual({
      cols: 16,
      rows: 10,
    });

    // Oversized coordinates clamp to MAX_FLOOR_COLS / MAX_FLOOR_ROWS
    const oversized: SeedDiningTable[] = [
      makeTable('t-max', { gridX: 40, gridY: 40, spanW: 4, spanH: 4 }),
    ];
    expect(computeTightRoomSize(oversized, [])).toEqual({
      cols: MAX_FLOOR_COLS,
      rows: MAX_FLOOR_ROWS,
    });

    // recalculateRoomBounds shrinks an oversized room and preserves reference when unchanged
    const oversizedRoom: FloorRoom = {
      id: 'room-1',
      name: 'Salón',
      sortOrder: 1,
      cols: 18,
      rows: 14,
      elements: [],
    };
    const shrunkRoom = recalculateRoomBounds(oversizedRoom, baseTables);
    expect(shrunkRoom.cols).toBe(MIN_FLOOR_COLS);
    expect(shrunkRoom.rows).toBe(MIN_FLOOR_ROWS);
    expect(recalculateRoomBounds(shrunkRoom, baseTables)).toBe(shrunkRoom);
  });

  it('generates collision-free duplicate table names', () => {
    expect(
      buildDuplicateTableName('Mesa 1', ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4'])
    ).toBe('Mesa 5');
    expect(buildDuplicateTableName('Mesa 1', ['Mesa 1'])).toBe('Mesa 2');
    expect(buildDuplicateTableName('VIP', ['VIP'])).toBe('VIP (copia)');
    expect(buildDuplicateTableName('VIP', ['VIP', 'VIP (copia)'])).toBe(
      'VIP (copia 2)'
    );
  });

  it('suggests the next sequential table name', () => {
    expect(buildNextTableName([])).toBe('Mesa 1');
    expect(buildNextTableName(['Mesa 1', 'Mesa 2', 'Mesa 4'])).toBe('Mesa 5');
    expect(buildNextTableName(['Barra 1', 'VIP'])).toBe('Mesa 1');
    expect(buildNextTableName(['mesa 3', 'Mesa 7'])).toBe('Mesa 8');
  });

  it('converts legacy grid tables into normalized free-canvas rects and supports smooth vs snapped movement', () => {
    const room: FloorRoom = {
      id: 'room-1',
      name: 'Salón',
      sortOrder: 1,
      cols: 12,
      rows: 10,
      elements: [],
      backgroundImageUri: 'data:image/jpeg;base64,abc',
      canvasAspectRatio: 1.5,
    };
    const tables: SeedDiningTable[] = [
      makeTable('t1', { gridX: 3, gridY: 2, spanW: 2, spanH: 2 }),
    ];

    const initialRects = resolveTableCanvasRects(tables, room);
    expect(initialRects[0]).toMatchObject({
      itemId: 't1',
      x: 0.25,
      y: 0.2,
    });

    // Free drag without snap preserves sub-grid precision
    const movedFree = moveTableOnFreeCanvas(tables, 't1', 0.373, 0.418, room, {
      snap: false,
    });
    expect(movedFree[0].canvasX).toBe(0.373);
    expect(movedFree[0].canvasY).toBe(0.418);

    // Drag with snap aligns to snap steps
    const snapSteps = computeSnapSteps(resolveRoomAspectRatio(room));
    const movedSnapped = moveTableOnFreeCanvas(
      movedFree,
      't1',
      0.373,
      0.418,
      room,
      { snap: true }
    );
    expect(movedSnapped[0].canvasX).toBeCloseTo(
      Math.round(0.373 * snapSteps.cols) / snapSteps.cols,
      4
    );

    // Resizing wide adapts shape to RECTANGLE; rotating swaps visual aspect ratio
    const wide = resizeTableOnFreeCanvas(movedFree, 't1', 0.3, 0.14, room, {
      snap: false,
    });
    expect(wide[0].shape).toBe('RECTANGLE');
    const rotated = rotateTableOnFreeCanvas(wide, 't1', room);
    expect(rotated[0].canvasH!).toBeGreaterThan(rotated[0].canvasW!);

    // Arbitrary fine angle rotation and hex color luminance
    const angled = setTableRotationOnFreeCanvas(wide, 't1', -15, room);
    expect(angled[0].rotationDeg).toBe(345);
    expect(isHexColorDark('#0B1220')).toBe(true);
    expect(isHexColorDark('#F8FAFC')).toBe(false);
  });

  it('locks room bounds when a background image or free-canvas coordinates are present', () => {
    const roomWithPhoto: FloorRoom = {
      id: 'room-photo',
      name: 'Terraza',
      sortOrder: 1,
      cols: 16,
      rows: 12,
      elements: [],
      backgroundImageUri: 'data:image/jpeg;base64,xyz',
      backgroundColor: '#F5EFE6',
      backgroundOpacity: 0.65,
      backgroundFit: 'CONTAIN',
      canvasAspectRatio: 1.3333,
    };
    const tables: SeedDiningTable[] = [
      makeTable('t1', {
        roomId: 'room-photo',
        zone: 'Terraza',
        canvasX: 0.1,
        canvasY: 0.1,
        canvasW: 0.15,
        canvasH: 0.15,
      }),
    ];

    expect(recalculateRoomBounds(roomWithPhoto, tables)).toBe(roomWithPhoto);

    const reconciled = reconcileFloorRoomsAndTables(tables, [roomWithPhoto]);
    expect(reconciled.rooms[0]).toMatchObject({
      backgroundImageUri: 'data:image/jpeg;base64,xyz',
      backgroundColor: '#F5EFE6',
      backgroundOpacity: 0.65,
      backgroundFit: 'CONTAIN',
      canvasAspectRatio: 1.3333,
    });
    expect(reconciled.tables[0]).toMatchObject({
      canvasX: 0.1,
      canvasY: 0.1,
      canvasW: 0.15,
      canvasH: 0.15,
    });

    // Free element move and canvas fit clamping
    const el: FloorElement = {
      id: 'el-1',
      roomId: 'room-photo',
      type: 'BAR',
      x: 0,
      y: 0,
      spanW: 4,
      spanH: 2,
    };
    const movedEls = moveElementOnFreeCanvas([el], 'el-1', 0.52, 0.33, roomWithPhoto, {
      snap: false,
    });
    expect(movedEls[0]).toMatchObject({ canvasX: 0.52, canvasY: 0.33 });

    expect(clampBackgroundOpacity(0.02)).toBe(0.15);
    expect(clampBackgroundOpacity(1.5)).toBe(1);
    expect(clampTableOverlayOpacity(0.01)).toBe(0.1);
    expect(clampTableOverlayOpacity(1.8)).toBe(1);
    expect(clampCanvasAspectRatio(5)).toBe(2.4);
    const fit = computeFitCanvasSize({
      containerWidth: 360,
      containerHeight: 520,
      aspectRatio: 1.5,
      fillHeight: true,
      bottomReserved: 54,
    });
    expect(fit.width).toBeLessThanOrEqual(340);
    expect(fit.height).toBeLessThanOrEqual(446);
  });

  it('expands a photo-free room canvas right or bottom without moving existing tables relative to top-left', () => {
    const room: FloorRoom = {
      id: 'room-plain',
      name: 'Salón',
      sortOrder: 1,
      cols: 12,
      rows: 10,
      elements: [],
      canvasAspectRatio: 1.2,
    };
    const tables: SeedDiningTable[] = [
      makeTable('t1', {
        roomId: 'room-plain',
        canvasX: 0.1,
        canvasY: 0.15,
        canvasW: 0.2,
        canvasH: 0.2,
      }),
    ];

    const right = expandRoomCanvas(room, tables, 'RIGHT', 1.2);
    expect(right.expanded).toBe(true);
    expect(right.room.canvasAspectRatio).toBeCloseTo(1.44, 3);
    expect(right.tables[0].canvasX).toBeCloseTo(0.1 / 1.2, 3);
    expect(right.tables[0].canvasW).toBeCloseTo(0.2 / 1.2, 3);
    expect(right.tables[0].canvasY).toBe(0.15);
    expect(right.tables[0].canvasH).toBe(0.2);

    const bottom = expandRoomCanvas(right.room, right.tables, 'BOTTOM', 1.2);
    expect(bottom.expanded).toBe(true);
    expect(bottom.room.canvasAspectRatio).toBeCloseTo(1.2, 3);
    expect(bottom.tables[0].canvasY).toBeCloseTo(0.15 / 1.2, 3);
    expect(bottom.tables[0].canvasH).toBeCloseTo(0.2 / 1.2, 3);

    // Refuses to expand when a background photo is present
    const blocked = expandRoomCanvas(
      { ...room, backgroundImageUri: 'data:image/jpeg;base64,abc' },
      tables,
      'RIGHT',
      1.2
    );
    expect(blocked.expanded).toBe(false);
  });
});
