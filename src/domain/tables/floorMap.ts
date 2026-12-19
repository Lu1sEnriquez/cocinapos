import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';

export const MIN_FLOOR_COLS = 8;
export const MAX_FLOOR_COLS = 28;
export const MIN_FLOOR_ROWS = 6;
export const MAX_FLOOR_ROWS = 24;
export const DEFAULT_FLOOR_COLS = 12;
export const DEFAULT_FLOOR_ROWS = 10;

export const MIN_TABLE_SPAN = 1;
export const MAX_TABLE_SPAN = 12;

export const MIN_FLOOR_ZOOM = 0.55;
export const MAX_FLOOR_ZOOM = 1.85;

export const TABLE_COLOR_PRESETS = [
  '#0F4C5C',
  '#256D43',
  '#C2410C',
  '#6D28D9',
  '#B91C1C',
  '#0284C7',
  '#D97706',
  '#334155',
] as const;

export interface FitUnitSizeParams {
  containerWidth: number;
  containerHeight?: number;
  cols: number;
  rows: number;
  boardPadding?: number;
  bottomReserved?: number;
  editable?: boolean;
  fillHeight?: boolean;
  minBaseUnit?: number;
  maxBaseUnit?: number;
}

export function computeFitUnitSize({
  containerWidth,
  containerHeight = 0,
  cols,
  rows,
  boardPadding = 16,
  bottomReserved = 0,
  editable = false,
  fillHeight = false,
  minBaseUnit,
  maxBaseUnit = 72,
}: FitUnitSizeParams): number {
  const safeCols = Math.max(4, cols);
  const safeRows = Math.max(4, rows);
  const availableWidth = Math.max(120, containerWidth - boardPadding * 2);
  const fitWidth = Math.floor(availableWidth / safeCols);

  let fitUnit = fitWidth;
  if (fillHeight && containerHeight > 0) {
    const availableHeight = Math.max(
      120,
      containerHeight - boardPadding * 2 - bottomReserved
    );
    const fitHeight = Math.floor(availableHeight / safeRows);
    fitUnit = Math.min(fitWidth, fitHeight);
  }

  const effectiveMin = minBaseUnit ?? (editable ? 26 : 16);
  return Math.max(effectiveMin, Math.min(maxBaseUnit, fitUnit));
}

export type FloorElementType = 'WALL' | 'BAR' | 'DOOR' | 'STAIRS' | 'PILLAR';

export interface FloorElement {
  id: string;
  roomId: string;
  type: FloorElementType;
  label?: string;
  x: number;
  y: number;
  spanW: number;
  spanH: number;
  rotationDeg?: number;
  color?: string;
}

export interface FloorRoom {
  id: string;
  name: string;
  sortOrder: number;
  cols: number;
  rows: number;
  elements: FloorElement[];
}

export interface FloorGridConfig {
  cols: number;
  rows: number;
}

export interface TableGridRect {
  tableId: string;
  x: number;
  y: number;
  spanW: number;
  spanH: number;
}

export interface ChairAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
  angleDeg: number;
}

export function normalizeTableShape(shape?: string | null): TableShape {
  switch (shape) {
    case 'ROUND':
    case 'OVAL':
    case 'RECTANGLE':
    case 'SQUARE':
      return shape;
    default:
      return 'SQUARE';
  }
}

export function getDefaultTableSpan(shape?: TableShape): {
  spanW: number;
  spanH: number;
} {
  if (shape === 'RECTANGLE' || shape === 'OVAL') {
    return { spanW: 4, spanH: 2 };
  }
  return { spanW: 2, spanH: 2 };
}

export function getDefaultElementSpan(type: FloorElementType): {
  spanW: number;
  spanH: number;
  defaultLabel: string;
} {
  switch (type) {
    case 'WALL':
      return { spanW: 4, spanH: 1, defaultLabel: '' };
    case 'BAR':
      return { spanW: 4, spanH: 2, defaultLabel: 'Barra' };
    case 'DOOR':
      return { spanW: 2, spanH: 1, defaultLabel: 'Entrada' };
    case 'STAIRS':
      return { spanW: 2, spanH: 2, defaultLabel: 'Escaleras' };
    case 'PILLAR':
      return { spanW: 1, spanH: 1, defaultLabel: '' };
  }
}

export function clampFloorGridConfig(
  cols?: number,
  rows?: number
): FloorGridConfig {
  const safeCols = Math.max(
    MIN_FLOOR_COLS,
    Math.min(MAX_FLOOR_COLS, Math.round(cols ?? DEFAULT_FLOOR_COLS))
  );
  const safeRows = Math.max(
    MIN_FLOOR_ROWS,
    Math.min(MAX_FLOOR_ROWS, Math.round(rows ?? DEFAULT_FLOOR_ROWS))
  );
  return { cols: safeCols, rows: safeRows };
}

export interface TightRoomSizeOptions {
  minCols?: number;
  minRows?: number;
  maxCols?: number;
  maxRows?: number;
}

/**
 * Computes the tightest grid dimensions containing all tables and architectural
 * elements, clamped to [MIN_FLOOR_COLS, MAX_FLOOR_COLS] and
 * [MIN_FLOOR_ROWS, MAX_FLOOR_ROWS] (or caller-provided overrides within them).
 */
export function computeTightRoomSize(
  tables: readonly SeedDiningTable[],
  elements: readonly FloorElement[] = [],
  options: TightRoomSizeOptions = {}
): FloorGridConfig {
  const minCols = Math.max(
    MIN_FLOOR_COLS,
    Math.min(MAX_FLOOR_COLS, Math.round(options.minCols ?? MIN_FLOOR_COLS))
  );
  const minRows = Math.max(
    MIN_FLOOR_ROWS,
    Math.min(MAX_FLOOR_ROWS, Math.round(options.minRows ?? MIN_FLOOR_ROWS))
  );
  const maxCols = Math.max(
    minCols,
    Math.min(MAX_FLOOR_COLS, Math.round(options.maxCols ?? MAX_FLOOR_COLS))
  );
  const maxRows = Math.max(
    minRows,
    Math.min(MAX_FLOOR_ROWS, Math.round(options.maxRows ?? MAX_FLOOR_ROWS))
  );

  let maxRight = 0;
  let maxBottom = 0;

  for (const tbl of tables) {
    const shape = normalizeTableShape(tbl.shape);
    const defaults = getDefaultTableSpan(shape);
    const spanW = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(tbl.spanW ?? defaults.spanW))
    );
    const spanH = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(tbl.spanH ?? defaults.spanH))
    );
    const x =
      typeof tbl.gridX === 'number' ? Math.max(0, Math.round(tbl.gridX)) : 0;
    const y =
      typeof tbl.gridY === 'number' ? Math.max(0, Math.round(tbl.gridY)) : 0;
    maxRight = Math.max(maxRight, x + spanW);
    maxBottom = Math.max(maxBottom, y + spanH);
  }

  for (const el of elements) {
    const spanW = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(el.spanW))
    );
    const spanH = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(el.spanH))
    );
    const x = Math.max(0, Math.round(el.x));
    const y = Math.max(0, Math.round(el.y));
    maxRight = Math.max(maxRight, x + spanW);
    maxBottom = Math.max(maxBottom, y + spanH);
  }

  return {
    cols: Math.max(minCols, Math.min(maxCols, maxRight)),
    rows: Math.max(minRows, Math.min(maxRows, maxBottom)),
  };
}

/**
 * Returns a room updated with tight cols/rows bounds enclosing its tables and
 * elements, preserving the original reference when dimensions already match.
 */
export function recalculateRoomBounds(
  room: FloorRoom,
  roomTables: readonly SeedDiningTable[],
  options?: TightRoomSizeOptions
): FloorRoom {
  const tight = computeTightRoomSize(roomTables, room.elements, options);
  if (room.cols === tight.cols && room.rows === tight.rows) return room;
  return { ...room, cols: tight.cols, rows: tight.rows };
}

/**
 * Suggests the next sequential table name (e.g. "Mesa 5" when "Mesa 1".."Mesa 4" exist).
 */
export function buildNextTableName(
  existingNames: readonly string[],
  prefix = 'Mesa'
): string {
  const cleanPrefix = prefix.trim() || 'Mesa';
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const escaped = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}\\s+(\\d+)$`, 'i');
  let maxNum = 0;
  for (const raw of existingNames) {
    const match = pattern.exec(raw.trim());
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]));
    }
  }
  let candidateNum = maxNum + 1;
  while (candidateNum < 10000) {
    const candidate = `${cleanPrefix} ${candidateNum}`;
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
    candidateNum += 1;
  }
  return `${cleanPrefix} ${existingNames.length + 1}`;
}

/**
 * Generates a unique duplicate table name, incrementing a trailing number when
 * present (e.g. "Mesa 1" -> "Mesa 5" if 1-4 exist) or appending " (copia)".
 */
export function buildDuplicateTableName(
  sourceName: string,
  existingNames: readonly string[]
): string {
  const trimmed = sourceName.trim() || 'Mesa';
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));

  const numberMatch = /^(.*?)(\d+)$/.exec(trimmed);
  if (numberMatch) {
    const prefix = numberMatch[1];
    let nextNum = Number(numberMatch[2]) + 1;
    while (nextNum < 10000) {
      const candidate = `${prefix}${nextNum}`;
      if (!taken.has(candidate.trim().toLowerCase())) {
        return candidate;
      }
      nextNum += 1;
    }
  }

  const baseCopy = `${trimmed} (copia)`;
  if (!taken.has(baseCopy.toLowerCase())) return baseCopy;
  let suffix = 2;
  while (suffix < 10000) {
    const candidate = `${trimmed} (copia ${suffix})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
    suffix += 1;
  }
  return `${trimmed} (${Date.now()})`;
}

function normalizeRoomKey(name: string): string {
  return name.trim().toLowerCase() || 'salón';
}

function buildStableRoomId(name: string, index: number): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `room-${slug}` : `room-${index + 1}`;
}

/**
 * Ensures every table belongs to a concrete FloorRoom (matching `roomId` first,
 * then `zone` name), creating default rooms for legacy tables automatically.
 */
export function reconcileFloorRoomsAndTables(
  tables: readonly SeedDiningTable[],
  existingRooms: readonly FloorRoom[],
  fallbackCols = DEFAULT_FLOOR_COLS,
  fallbackRows = DEFAULT_FLOOR_ROWS
): { rooms: FloorRoom[]; tables: SeedDiningTable[] } {
  const rooms: FloorRoom[] = existingRooms.map((r, idx) => {
    const clamped = clampFloorGridConfig(r.cols, r.rows);
    return {
      ...r,
      sortOrder: r.sortOrder || idx + 1,
      cols: clamped.cols,
      rows: clamped.rows,
      elements: Array.isArray(r.elements) ? r.elements : [],
    };
  });

  const byId = new Map(rooms.map((r) => [r.id, r]));
  const byName = new Map(rooms.map((r) => [normalizeRoomKey(r.name), r]));

  const ensureRoomForName = (rawName: string): FloorRoom => {
    const cleanName = rawName.trim() || 'Salón';
    const key = normalizeRoomKey(cleanName);
    const existing = byName.get(key);
    if (existing) return existing;

    let candidateId = buildStableRoomId(cleanName, rooms.length);
    while (byId.has(candidateId)) {
      candidateId = `${candidateId}-${rooms.length + 1}`;
    }
    const clamped = clampFloorGridConfig(fallbackCols, fallbackRows);
    const created: FloorRoom = {
      id: candidateId,
      name: cleanName,
      sortOrder: rooms.length + 1,
      cols: clamped.cols,
      rows: clamped.rows,
      elements: [],
    };
    rooms.push(created);
    byId.set(created.id, created);
    byName.set(key, created);
    return created;
  };

  if (rooms.length === 0 && tables.length === 0) {
    ensureRoomForName('Salón');
  }

  const nextTables = tables.map((tbl) => {
    const matchedById = tbl.roomId ? byId.get(tbl.roomId) : undefined;
    const room = matchedById ?? ensureRoomForName(tbl.zone || 'Salón');
    return {
      ...tbl,
      roomId: room.id,
      zone: room.name,
    };
  });

  // Resolve non-overlapping positions independently inside each room
  const updatedRooms: FloorRoom[] = [];
  const tableRectMap = new Map<string, TableGridRect>();

  for (const room of rooms) {
    const roomTables = nextTables.filter((t) => t.roomId === room.id);
    const resolved = resolveFloorTableRectsWithBounds(roomTables, {
      cols: room.cols,
      rows: room.rows,
    });
    for (const rect of resolved.rects) {
      tableRectMap.set(rect.tableId, rect);
    }
    updatedRooms.push({
      ...room,
      cols: resolved.cols,
      rows: resolved.rows,
    });
  }

  return {
    rooms: updatedRooms.sort((a, b) => a.sortOrder - b.sortOrder),
    tables: nextTables.map((t) => {
      const r = tableRectMap.get(t.id);
      return r
        ? { ...t, gridX: r.x, gridY: r.y, spanW: r.spanW, spanH: r.spanH }
        : t;
    }),
  };
}

function rectsOverlap(a: TableGridRect, b: TableGridRect): boolean {
  return (
    a.x < b.x + b.spanW &&
    a.x + a.spanW > b.x &&
    a.y < b.y + b.spanH &&
    a.y + a.spanH > b.y
  );
}

function canPlaceRect(
  candidate: TableGridRect,
  occupied: readonly TableGridRect[],
  cols: number,
  rows: number
): boolean {
  if (
    candidate.x < 0 ||
    candidate.y < 0 ||
    candidate.x + candidate.spanW > cols ||
    candidate.y + candidate.spanH > rows
  ) {
    return false;
  }
  return !occupied.some(
    (other) => other.tableId !== candidate.tableId && rectsOverlap(candidate, other)
  );
}

/**
 * Resolves non-overlapping floor-grid rectangles for tables in one room,
 * automatically growing `rows` if needed.
 */
export function resolveFloorTableRectsWithBounds(
  tables: readonly SeedDiningTable[],
  grid: FloorGridConfig
): { rects: TableGridRect[]; cols: number; rows: number } {
  let { cols, rows } = clampFloorGridConfig(grid.cols, grid.rows);
  const placed: TableGridRect[] = [];
  const pending: SeedDiningTable[] = [];

  for (const tbl of tables) {
    const shape = normalizeTableShape(tbl.shape);
    const defaults = getDefaultTableSpan(shape);
    const spanW = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(tbl.spanW ?? defaults.spanW))
    );
    const spanH = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(tbl.spanH ?? defaults.spanH))
    );

    if (spanW > cols) cols = Math.min(MAX_FLOOR_COLS, spanW);

    if (typeof tbl.gridX === 'number' && typeof tbl.gridY === 'number') {
      const clampedX = Math.max(0, Math.min(cols - spanW, Math.round(tbl.gridX)));
      const clampedY = Math.max(0, Math.round(tbl.gridY));
      if (clampedY + spanH > rows) {
        rows = Math.min(MAX_FLOOR_ROWS, clampedY + spanH);
      }
      const candidate: TableGridRect = {
        tableId: tbl.id,
        x: clampedX,
        y: Math.min(rows - spanH, clampedY),
        spanW,
        spanH,
      };
      if (canPlaceRect(candidate, placed, cols, rows)) {
        placed.push(candidate);
        continue;
      }
    }
    pending.push(tbl);
  }

  for (const tbl of pending) {
    const shape = normalizeTableShape(tbl.shape);
    const defaults = getDefaultTableSpan(shape);
    const spanW = Math.min(
      cols,
      Math.max(MIN_TABLE_SPAN, Math.round(tbl.spanW ?? defaults.spanW))
    );
    const spanH = Math.min(
      MAX_TABLE_SPAN,
      Math.max(MIN_TABLE_SPAN, Math.round(tbl.spanH ?? defaults.spanH))
    );

    let assigned: TableGridRect | null = null;
    for (let y = 0; y <= rows - spanH && !assigned; y += 1) {
      for (let x = 0; x <= cols - spanW; x += 1) {
        const candidate: TableGridRect = { tableId: tbl.id, x, y, spanW, spanH };
        if (canPlaceRect(candidate, placed, cols, rows)) {
          assigned = candidate;
          break;
        }
      }
    }

    if (!assigned) {
      let extraY = Math.max(0, rows - spanH + 1);
      while (!assigned) {
        for (let x = 0; x <= cols - spanW; x += 1) {
          const candidate: TableGridRect = {
            tableId: tbl.id,
            x,
            y: extraY,
            spanW,
            spanH,
          };
          if (
            !placed.some(
              (other) => other.tableId !== candidate.tableId && rectsOverlap(candidate, other)
            )
          ) {
            assigned = candidate;
            rows = Math.min(MAX_FLOOR_ROWS, Math.max(rows, extraY + spanH));
            break;
          }
        }
        extraY += 1;
        if (extraY > MAX_FLOOR_ROWS) break;
      }
    }

    if (assigned) {
      placed.push(assigned);
    } else {
      placed.push({ tableId: tbl.id, x: 0, y: 0, spanW, spanH });
    }
  }

  const byId = new Map(placed.map((r) => [r.tableId, r]));
  return {
    rects: tables.map((t) => byId.get(t.id)!),
    cols,
    rows,
  };
}

export function resolveFloorTableRects(
  tables: readonly SeedDiningTable[],
  grid: FloorGridConfig
): TableGridRect[] {
  return resolveFloorTableRectsWithBounds(tables, grid).rects;
}

export function moveTableOnFloorGrid(
  tables: readonly SeedDiningTable[],
  tableId: string,
  targetX: number,
  targetY: number,
  grid: FloorGridConfig
): { tables: SeedDiningTable[]; cols: number; rows: number } {
  const resolved = resolveFloorTableRectsWithBounds(tables, grid);
  const currentRects = resolved.rects;
  let { cols, rows } = resolved;
  const moving = currentRects.find((r) => r.tableId === tableId);
  if (!moving) return { tables: [...tables], cols, rows };

  const desiredX = Math.max(0, Math.round(targetX));
  const desiredY = Math.max(0, Math.round(targetY));

  if (desiredX + moving.spanW > cols) {
    cols = Math.min(MAX_FLOOR_COLS, desiredX + moving.spanW);
  }
  if (desiredY + moving.spanH > rows) {
    rows = Math.min(MAX_FLOOR_ROWS, desiredY + moving.spanH);
  }

  const boundedX = Math.min(cols - moving.spanW, desiredX);
  const boundedY = Math.min(rows - moving.spanH, desiredY);

  const candidate: TableGridRect = {
    ...moving,
    x: boundedX,
    y: boundedY,
  };
  const others = currentRects.filter((r) => r.tableId !== tableId);
  const collisions = others.filter((r) => rectsOverlap(candidate, r));

  const nextRectMap = new Map(currentRects.map((r) => [r.tableId, r]));

  if (collisions.length === 0) {
    nextRectMap.set(tableId, candidate);
  } else if (collisions.length === 1) {
    const collider = collisions[0];
    const swappedCollider: TableGridRect = {
      ...collider,
      x: Math.max(0, Math.min(cols - collider.spanW, moving.x)),
      y: Math.max(0, Math.min(rows - collider.spanH, moving.y)),
    };
    const remainingOthers = others.filter((r) => r.tableId !== collider.tableId);
    if (
      canPlaceRect(swappedCollider, [candidate, ...remainingOthers], cols, rows) &&
      !rectsOverlap(candidate, swappedCollider)
    ) {
      nextRectMap.set(tableId, candidate);
      nextRectMap.set(collider.tableId, swappedCollider);
    }
  }

  if (nextRectMap.get(tableId) === moving) {
    let bestRect: TableGridRect | null = null;
    let bestDist = Infinity;
    for (let y = 0; y <= rows - moving.spanH; y += 1) {
      for (let x = 0; x <= cols - moving.spanW; x += 1) {
        const probe: TableGridRect = { ...moving, x, y };
        if (canPlaceRect(probe, others, cols, rows)) {
          const dist = Math.hypot(x - boundedX, y - boundedY);
          if (dist < bestDist) {
            bestDist = dist;
            bestRect = probe;
          }
        }
      }
    }
    if (bestRect) {
      nextRectMap.set(tableId, bestRect);
    }
  }

  return {
    tables: tables.map((tbl) => {
      const rect = nextRectMap.get(tbl.id);
      if (!rect) return tbl;
      return {
        ...tbl,
        gridX: rect.x,
        gridY: rect.y,
        spanW: rect.spanW,
        spanH: rect.spanH,
      };
    }),
    cols,
    rows,
  };
}

export function resizeTableOnFloorGrid(
  tables: readonly SeedDiningTable[],
  tableId: string,
  nextSpanW: number,
  nextSpanH: number,
  grid: FloorGridConfig
): { tables: SeedDiningTable[]; cols: number; rows: number } {
  const resolved = resolveFloorTableRectsWithBounds(tables, grid);
  let { cols, rows } = resolved;
  const targetRect = resolved.rects.find((r) => r.tableId === tableId);
  if (!targetRect) return { tables: [...tables], cols, rows };

  const spanW = Math.max(MIN_TABLE_SPAN, Math.min(MAX_TABLE_SPAN, Math.round(nextSpanW)));
  const spanH = Math.max(MIN_TABLE_SPAN, Math.min(MAX_TABLE_SPAN, Math.round(nextSpanH)));

  if (targetRect.x + spanW > cols) {
    cols = Math.min(MAX_FLOOR_COLS, targetRect.x + spanW);
  }
  if (targetRect.y + spanH > rows) {
    rows = Math.min(MAX_FLOOR_ROWS, targetRect.y + spanH);
  }

  const nextX = Math.max(0, Math.min(cols - spanW, targetRect.x));
  const nextY = Math.max(0, Math.min(rows - spanH, targetRect.y));
  const candidate: TableGridRect = { tableId, x: nextX, y: nextY, spanW, spanH };
  const others = resolved.rects.filter((r) => r.tableId !== tableId);

  const adaptedTables = tables.map((tbl) => {
    if (tbl.id !== tableId) return tbl;
    const currentShape = normalizeTableShape(tbl.shape);
    let nextShape: TableShape = currentShape;
    if (currentShape === 'SQUARE' && spanW !== spanH) {
      nextShape = 'RECTANGLE';
    } else if (currentShape === 'RECTANGLE' && spanW === spanH) {
      nextShape = 'SQUARE';
    } else if (currentShape === 'ROUND' && spanW !== spanH) {
      nextShape = 'OVAL';
    } else if (currentShape === 'OVAL' && spanW === spanH) {
      nextShape = 'ROUND';
    }
    return {
      ...tbl,
      shape: nextShape,
      spanW,
      spanH,
      gridX: canPlaceRect(candidate, others, cols, rows) ? nextX : tbl.gridX,
      gridY: canPlaceRect(candidate, others, cols, rows) ? nextY : tbl.gridY,
    };
  });

  const finalResolved = resolveFloorTableRectsWithBounds(adaptedTables, { cols, rows });
  const finalById = new Map(finalResolved.rects.map((r) => [r.tableId, r]));

  return {
    tables: adaptedTables.map((t) => {
      const r = finalById.get(t.id);
      return r ? { ...t, gridX: r.x, gridY: r.y, spanW: r.spanW, spanH: r.spanH } : t;
    }),
    cols: finalResolved.cols,
    rows: finalResolved.rows,
  };
}

/**
 * Rotates a table 90 degrees by swapping spanW <-> spanH when asymmetric,
 * or toggling a 45-degree diamond angle when square.
 */
export function rotateTableOnFloorGrid(
  tables: readonly SeedDiningTable[],
  tableId: string,
  grid: FloorGridConfig
): { tables: SeedDiningTable[]; cols: number; rows: number } {
  const resolved = resolveFloorTableRectsWithBounds(tables, grid);
  const rect = resolved.rects.find((r) => r.tableId === tableId);
  const target = tables.find((t) => t.id === tableId);
  if (!rect || !target) return { tables: [...tables], cols: resolved.cols, rows: resolved.rows };

  if (rect.spanW !== rect.spanH) {
    return resizeTableOnFloorGrid(tables, tableId, rect.spanH, rect.spanW, {
      cols: resolved.cols,
      rows: resolved.rows,
    });
  }

  const nextDeg = target.rotationDeg === 45 ? 0 : 45;
  return {
    tables: tables.map((t) =>
      t.id === tableId ? { ...t, rotationDeg: nextDeg } : t
    ),
    cols: resolved.cols,
    rows: resolved.rows,
  };
}

export function computeChairPositions(params: {
  shape: TableShape;
  capacity: number;
  viewWidth: number;
  viewHeight: number;
  tableWidth: number;
  tableHeight: number;
}): ChairAnchor[] {
  const count = Math.max(0, Math.min(24, Math.round(params.capacity)));
  if (count === 0) return [];

  const cx = params.viewWidth / 2;
  const cy = params.viewHeight / 2;
  const halfW = params.tableWidth / 2;
  const halfH = params.tableHeight / 2;
  const chairW = Math.max(8, Math.min(16, Math.min(params.tableWidth, params.tableHeight) * 0.28));
  const chairH = Math.max(5, chairW * 0.52);
  const gap = Math.max(4, chairH * 0.72);

  if (params.shape === 'ROUND' || params.shape === 'OVAL') {
    const rx = halfW + gap + chairH / 2;
    const ry = halfH + gap + chairH / 2;
    const anchors: ChairAnchor[] = [];
    for (let i = 0; i < count; i += 1) {
      const theta = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      const x = cx + Math.cos(theta) * rx;
      const y = cy + Math.sin(theta) * ry;
      const angleDeg = (theta * 180) / Math.PI + 90;
      anchors.push({ x, y, width: chairW, height: chairH, angleDeg });
    }
    return anchors;
  }

  const isWide = params.tableWidth >= params.tableHeight * 1.3;
  const isTall = params.tableHeight >= params.tableWidth * 1.3;

  let top = 0;
  let bottom = 0;
  let left = 0;
  let right = 0;

  if (count === 1) {
    top = 1;
  } else if (count === 2) {
    if (isTall) {
      left = 1;
      right = 1;
    } else {
      top = 1;
      bottom = 1;
    }
  } else if (count === 3) {
    top = 1;
    bottom = 1;
    right = 1;
  } else {
    const longPairs = isWide
      ? Math.max(2, Math.round((count * params.tableWidth) / (params.tableWidth + params.tableHeight)))
      : isTall
        ? Math.max(0, count - Math.max(2, Math.round((count * params.tableHeight) / (params.tableWidth + params.tableHeight))))
        : Math.ceil(count / 2);

    const tbTotal = Math.min(count, Math.max(isWide ? 2 : 0, longPairs));
    const lrTotal = Math.max(0, count - tbTotal);
    top = Math.ceil(tbTotal / 2);
    bottom = tbTotal - top;
    right = Math.ceil(lrTotal / 2);
    left = lrTotal - right;
  }

  const anchors: ChairAnchor[] = [];
  const offsetV = halfH + gap + chairH / 2;
  const offsetH = halfW + gap + chairH / 2;

  for (let i = 0; i < top; i += 1) {
    const x = cx - halfW + (params.tableWidth * (i + 1)) / (top + 1);
    anchors.push({ x, y: cy - offsetV, width: chairW, height: chairH, angleDeg: 0 });
  }
  for (let i = 0; i < bottom; i += 1) {
    const x = cx - halfW + (params.tableWidth * (i + 1)) / (bottom + 1);
    anchors.push({ x, y: cy + offsetV, width: chairW, height: chairH, angleDeg: 180 });
  }
  for (let i = 0; i < right; i += 1) {
    const y = cy - halfH + (params.tableHeight * (i + 1)) / (right + 1);
    anchors.push({ x: cx + offsetH, y, width: chairW, height: chairH, angleDeg: 90 });
  }
  for (let i = 0; i < left; i += 1) {
    const y = cy - halfH + (params.tableHeight * (i + 1)) / (left + 1);
    anchors.push({ x: cx - offsetH, y, width: chairW, height: chairH, angleDeg: 270 });
  }

  return anchors;
}
