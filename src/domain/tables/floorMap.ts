import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';

export const MIN_FLOOR_COLS = 8;
export const MAX_FLOOR_COLS = 28;
export const MIN_FLOOR_ROWS = 6;
export const MAX_FLOOR_ROWS = 24;
export const DEFAULT_FLOOR_COLS = 12;
export const DEFAULT_FLOOR_ROWS = 10;

export const MIN_TABLE_SPAN = 1;
export const MAX_TABLE_SPAN = 10;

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

/**
 * Default footprint in fine grid units (where 2x2 units = 1 standard table,
 * allowing tables to sit flush together or leave 1-unit half-table walkways).
 */
export function getDefaultTableSpan(shape?: TableShape): {
  spanW: number;
  spanH: number;
} {
  if (shape === 'RECTANGLE' || shape === 'OVAL') {
    return { spanW: 4, spanH: 2 };
  }
  return { spanW: 2, spanH: 2 };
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
 * Resolves non-overlapping floor-grid rectangles for all tables, growing `rows`
 * automatically if needed when tables exceed current bounds.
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
      // Automatically grow floor height so newly added tables always fit cleanly.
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
            rows = Math.max(rows, extraY + spanH);
            break;
          }
        }
        extraY += 1;
      }
    }

    placed.push(assigned);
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

/**
 * Moves a table to (targetX, targetY) on the floor grid, auto-growing grid bounds
 * if the user drags past the current right or bottom edge.
 */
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

/**
 * Resizes a table interactively to draw its exact span on the floor grid.
 * Adapts SQUARE <-> RECTANGLE and ROUND <-> OVAL naturally with proportions,
 * and grows grid bounds if needed.
 */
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
 * Computes visual chair coordinates distributed around a table SVG viewport
 * (`viewWidth` x `viewHeight`). Chairs sit just outside the tabletop perimeter.
 */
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
