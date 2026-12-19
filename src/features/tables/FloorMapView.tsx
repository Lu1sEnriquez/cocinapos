import { MoveDiagonal2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
  MAX_TABLE_SPAN,
  MIN_TABLE_SPAN,
  resolveFloorTableRectsWithBounds,
  type TableGridRect,
} from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';
import {
  TableShapeSvg,
  type FloorTableVisualStatus,
} from './TableShapeSvg';

const BOARD_PADDING = 14;

interface FloorMapViewProps {
  tables: readonly SeedDiningTable[];
  gridCols: number;
  gridRows: number;
  editable?: boolean;
  showChairs?: boolean;
  fillHeight?: boolean;
  zoomScale?: number;
  selectedTableId?: string | null;
  dimmedTableIds?: ReadonlySet<string>;
  statusByTableId?: ReadonlyMap<string, FloorTableVisualStatus>;
  showZoneAndCapacity?: boolean;
  onPressTable?: (tableId: string) => void;
  onMoveTable?: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable?: (tableId: string, spanW: number, spanH: number) => void;
}

interface TableInteractionCfg {
  tableId: string;
  rect: TableGridRect;
  unitSize: number;
  editable: boolean;
  onPress: () => void;
  onLockScroll: (locked: boolean) => void;
  onHoverPreview: (preview: TableGridRect | null) => void;
  onDropAt: (gridX: number, gridY: number) => void;
  onResizeAt: (spanW: number, spanH: number) => void;
}

const tableCfgRegistry = new Map<symbol, TableInteractionCfg>();

function snapDropCoord(
  rect: TableGridRect,
  unitSize: number,
  dx: number,
  dy: number
): { x: number; y: number } {
  const x = Math.max(
    0,
    Math.min(MAX_FLOOR_COLS - rect.spanW, rect.x + Math.round(dx / unitSize))
  );
  const y = Math.max(
    0,
    Math.min(MAX_FLOOR_ROWS - rect.spanH, rect.y + Math.round(dy / unitSize))
  );
  return { x, y };
}

function snapResizeSpan(
  rect: TableGridRect,
  unitSize: number,
  dx: number,
  dy: number
): { spanW: number; spanH: number } {
  const maxW = Math.min(MAX_TABLE_SPAN, MAX_FLOOR_COLS - rect.x);
  const maxH = Math.min(MAX_TABLE_SPAN, MAX_FLOOR_ROWS - rect.y);
  const spanW = Math.max(
    MIN_TABLE_SPAN,
    Math.min(maxW, rect.spanW + Math.round(dx / unitSize))
  );
  const spanH = Math.max(
    MIN_TABLE_SPAN,
    Math.min(maxH, rect.spanH + Math.round(dy / unitSize))
  );
  return { spanW, spanH };
}

function createTableInteractionSession(
  setIsDragging: (dragging: boolean) => void,
  setIsResizing: (resizing: boolean) => void
) {
  const id = Symbol('floor-table');
  const pan = new Animated.ValueXY({ x: 0, y: 0 });
  const scale = new Animated.Value(1);

  const dragResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => {
      const cfg = tableCfgRegistry.get(id);
      return Boolean(cfg?.editable);
    },
    onMoveShouldSetPanResponder: () => {
      const cfg = tableCfgRegistry.get(id);
      return Boolean(cfg?.editable);
    },
    onPanResponderGrant: () => {
      const cfg = tableCfgRegistry.get(id);
      if (!cfg?.editable) return;
      cfg.onLockScroll(true);
    },
    onPanResponderMove: (_evt, gesture) => {
      const cfg = tableCfgRegistry.get(id);
      if (!cfg?.editable) return;
      if (Math.hypot(gesture.dx, gesture.dy) > 6) {
        setIsDragging(true);
        scale.setValue(1.04);
        pan.setValue({ x: gesture.dx, y: gesture.dy });
        const { x, y } = snapDropCoord(
          cfg.rect,
          cfg.unitSize,
          gesture.dx,
          gesture.dy
        );
        cfg.onHoverPreview({
          tableId: cfg.tableId,
          x,
          y,
          spanW: cfg.rect.spanW,
          spanH: cfg.rect.spanH,
        });
      }
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = tableCfgRegistry.get(id);
      pan.setValue({ x: 0, y: 0 });
      scale.setValue(1);
      setIsDragging(false);
      cfg?.onHoverPreview(null);
      cfg?.onLockScroll(false);
      if (!cfg) return;
      if (Math.hypot(gesture.dx, gesture.dy) <= 6) {
        cfg.onPress();
        return;
      }
      const { x, y } = snapDropCoord(
        cfg.rect,
        cfg.unitSize,
        gesture.dx,
        gesture.dy
      );
      if (x !== cfg.rect.x || y !== cfg.rect.y) {
        cfg.onDropAt(x, y);
      }
    },
    onPanResponderTerminate: () => {
      const cfg = tableCfgRegistry.get(id);
      pan.setValue({ x: 0, y: 0 });
      scale.setValue(1);
      setIsDragging(false);
      cfg?.onHoverPreview(null);
      cfg?.onLockScroll(false);
    },
  });

  const resizeResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderGrant: () => {
      const cfg = tableCfgRegistry.get(id);
      if (!cfg) return;
      cfg.onLockScroll(true);
      setIsResizing(true);
      cfg.onHoverPreview({ ...cfg.rect });
    },
    onPanResponderMove: (_evt, gesture) => {
      const cfg = tableCfgRegistry.get(id);
      if (!cfg) return;
      const { spanW, spanH } = snapResizeSpan(
        cfg.rect,
        cfg.unitSize,
        gesture.dx,
        gesture.dy
      );
      cfg.onHoverPreview({
        tableId: cfg.tableId,
        x: cfg.rect.x,
        y: cfg.rect.y,
        spanW,
        spanH,
      });
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = tableCfgRegistry.get(id);
      setIsResizing(false);
      cfg?.onHoverPreview(null);
      cfg?.onLockScroll(false);
      if (!cfg) return;
      const { spanW, spanH } = snapResizeSpan(
        cfg.rect,
        cfg.unitSize,
        gesture.dx,
        gesture.dy
      );
      if (spanW !== cfg.rect.spanW || spanH !== cfg.rect.spanH) {
        cfg.onResizeAt(spanW, spanH);
      }
    },
    onPanResponderTerminate: () => {
      const cfg = tableCfgRegistry.get(id);
      setIsResizing(false);
      cfg?.onHoverPreview(null);
      cfg?.onLockScroll(false);
    },
  });

  return {
    id,
    pan,
    scale,
    dragHandlers: dragResponder.panHandlers,
    resizeHandlers: resizeResponder.panHandlers,
  };
}

interface FloorTableSlotProps {
  table: SeedDiningTable;
  rect: TableGridRect;
  unitSize: number;
  editable: boolean;
  showChairs: boolean;
  isSelected: boolean;
  dimmed: boolean;
  status?: FloorTableVisualStatus;
  showZoneAndCapacity: boolean;
  primaryColor: string;
  onPress: () => void;
  onLockScroll: (locked: boolean) => void;
  onHoverPreview: (preview: TableGridRect | null) => void;
  onDropAt: (gridX: number, gridY: number) => void;
  onResizeAt: (spanW: number, spanH: number) => void;
}

function FloorTableSlot({
  table,
  rect,
  unitSize,
  editable,
  showChairs,
  isSelected,
  dimmed,
  status,
  showZoneAndCapacity,
  primaryColor,
  onPress,
  onLockScroll,
  onHoverPreview,
  onDropAt,
  onResizeAt,
}: FloorTableSlotProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [session] = useState(() =>
    createTableInteractionSession(setIsDragging, setIsResizing)
  );

  useEffect(() => {
    tableCfgRegistry.set(session.id, {
      tableId: table.id,
      rect,
      unitSize,
      editable,
      onPress,
      onLockScroll,
      onHoverPreview,
      onDropAt,
      onResizeAt,
    });
    return () => {
      tableCfgRegistry.delete(session.id);
    };
  }, [
    session.id,
    table.id,
    rect,
    unitSize,
    editable,
    onPress,
    onLockScroll,
    onHoverPreview,
    onDropAt,
    onResizeAt,
  ]);

  const itemW = rect.spanW * unitSize;
  const itemH = rect.spanH * unitSize;
  const baseLeft = BOARD_PADDING + rect.x * unitSize;
  const baseTop = BOARD_PADDING + rect.y * unitSize;

  const innerContent = (
    <TableShapeSvg
      table={table}
      width={itemW}
      height={itemH}
      status={status}
      showChairs={showChairs}
      showZoneAndCapacity={showZoneAndCapacity}
      isSelected={isSelected}
      isDragging={isDragging}
      dimmed={dimmed}
    />
  );

  return (
    <Animated.View
      {...(editable ? session.dragHandlers : undefined)}
      style={[
        styles.tableSlotAbs,
        {
          left: baseLeft,
          top: baseTop,
          width: itemW,
          height: itemH,
          zIndex: isDragging || isResizing ? 40 : isSelected ? 25 : 10,
          transform: [
            { translateX: session.pan.x },
            { translateY: session.pan.y },
            { scale: session.scale },
          ],
        },
      ]}>
      {editable ? (
        <View style={styles.tableHitbox}>{innerContent}</View>
      ) : (
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.tableHitbox, pressed && { opacity: 0.85 }]}>
          {innerContent}
        </Pressable>
      )}

      {editable && isSelected && !isDragging ? (
        <View
          {...session.resizeHandlers}
          style={[styles.resizeHandleWrap]}>
          <View
            style={[
              styles.resizeHandleDot,
              { backgroundColor: primaryColor },
            ]}>
            <MoveDiagonal2 size={12} color="#FFFFFF" />
          </View>
        </View>
      ) : null}
    </Animated.View>
  );
}

export function FloorMapView({
  tables,
  gridCols,
  gridRows,
  editable = false,
  showChairs = false,
  fillHeight = false,
  zoomScale = 1,
  selectedTableId = null,
  dimmedTableIds,
  statusByTableId,
  showZoneAndCapacity = true,
  onPressTable,
  onMoveTable,
  onResizeTable,
}: FloorMapViewProps) {
  const { colors, isDark } = useAppTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [hoverPreview, setHoverPreview] = useState<TableGridRect | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);

  const resolved = useMemo(
    () =>
      resolveFloorTableRectsWithBounds(tables, {
        cols: gridCols,
        rows: gridRows,
      }),
    [tables, gridCols, gridRows]
  );

  // Give extra breathing room at bottom/right while editing so dragging grows easily
  const displayCols = useMemo(() => {
    const extra = editable ? 2 : 0;
    const previewRight = hoverPreview ? hoverPreview.x + hoverPreview.spanW : 0;
    return Math.min(MAX_FLOOR_COLS, Math.max(resolved.cols + extra, previewRight));
  }, [resolved.cols, editable, hoverPreview]);

  const displayRows = useMemo(() => {
    const extra = editable ? 2 : 0;
    const previewBottom = hoverPreview ? hoverPreview.y + hoverPreview.spanH : 0;
    return Math.min(MAX_FLOOR_ROWS, Math.max(resolved.rows + extra, previewBottom));
  }, [resolved.rows, editable, hoverPreview]);

  const handleLayout = (evt: LayoutChangeEvent) => {
    const nextWidth = Math.floor(evt.nativeEvent.layout.width);
    if (nextWidth > 0 && Math.abs(nextWidth - containerWidth) > 2) {
      setContainerWidth(nextWidth);
    }
  };

  const baseAvailable = Math.max(320, containerWidth || 380);
  const fitUnitSize = Math.floor(
    (baseAvailable - BOARD_PADDING * 2) / Math.max(8, resolved.cols)
  );
  const unitSize = Math.round(
    Math.max(46, Math.min(68, fitUnitSize)) * zoomScale
  );

  const boardWidth = BOARD_PADDING * 2 + displayCols * unitSize;
  const boardHeight = BOARD_PADDING * 2 + displayRows * unitSize;

  const rectByTableId = useMemo(
    () => new Map(resolved.rects.map((r) => [r.tableId, r])),
    [resolved.rects]
  );

  const floorBg = isDark ? '#0B1220' : '#EAEFF5';
  const subtleGuide = isDark
    ? 'rgba(148, 163, 184, 0.08)'
    : 'rgba(15, 23, 42, 0.05)';

  // Major 2-unit blocks keep the editor grid ultra-calm while preserving 1-unit snapping
  const majorCols = Math.ceil(displayCols / 2);
  const majorRows = Math.ceil(displayRows / 2);

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.outerFrame,
        fillHeight && styles.outerFill,
        {
          backgroundColor: floorBg,
          borderColor: colors.border,
        },
      ]}>
      <ScrollView
        scrollEnabled={!scrollLocked}
        style={fillHeight ? styles.outerFill : undefined}
        contentContainerStyle={styles.vScrollContent}
        showsVerticalScrollIndicator={fillHeight}>
        <ScrollView
          horizontal
          scrollEnabled={!scrollLocked}
          showsHorizontalScrollIndicator
          contentContainerStyle={styles.hScrollContent}>
          <View
            style={[
              styles.boardCanvas,
              {
                width: boardWidth,
                height: boardHeight,
              },
            ]}>
            {/* Ultra-subtle 2-unit alignment lines shown ONLY in edit mode */}
            {editable
              ? Array.from({ length: majorRows }).map((_, rIdx) =>
                  Array.from({ length: majorCols }).map((__, cIdx) => (
                    <View
                      key={`g-${cIdx}-${rIdx}`}
                      pointerEvents="none"
                      style={[
                        styles.gridGuide,
                        {
                          left: BOARD_PADDING + cIdx * unitSize * 2,
                          top: BOARD_PADDING + rIdx * unitSize * 2,
                          width: Math.min(unitSize * 2, (displayCols - cIdx * 2) * unitSize),
                          height: Math.min(unitSize * 2, (displayRows - rIdx * 2) * unitSize),
                          borderColor: subtleGuide,
                        },
                      ]}
                    />
                  ))
                )
              : null}

            {/* Snap/Resize target outline while dragging or resizing */}
            {editable && hoverPreview ? (
              <View
                pointerEvents="none"
                style={[
                  styles.snapPreviewBox,
                  {
                    left: BOARD_PADDING + hoverPreview.x * unitSize,
                    top: BOARD_PADDING + hoverPreview.y * unitSize,
                    width: hoverPreview.spanW * unitSize,
                    height: hoverPreview.spanH * unitSize,
                    borderColor: colors.primary,
                    backgroundColor: colors.primarySoft,
                  },
                ]}
              />
            ) : null}

            {tables.map((tbl) => {
              const rect = rectByTableId.get(tbl.id);
              if (!rect) return null;
              return (
                <FloorTableSlot
                  key={tbl.id}
                  table={tbl}
                  rect={rect}
                  unitSize={unitSize}
                  editable={editable}
                  showChairs={showChairs}
                  isSelected={selectedTableId === tbl.id}
                  dimmed={dimmedTableIds ? dimmedTableIds.has(tbl.id) : false}
                  status={statusByTableId?.get(tbl.id)}
                  showZoneAndCapacity={showZoneAndCapacity}
                  primaryColor={colors.primary}
                  onPress={() => onPressTable?.(tbl.id)}
                  onLockScroll={setScrollLocked}
                  onHoverPreview={setHoverPreview}
                  onDropAt={(gx, gy) => onMoveTable?.(tbl.id, gx, gy)}
                  onResizeAt={(sw, sh) => onResizeTable?.(tbl.id, sw, sh)}
                />
              );
            })}
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  outerFrame: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  outerFill: {
    flex: 1,
    borderRadius: 0,
    borderWidth: 0,
  },
  vScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  hScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boardCanvas: {
    position: 'relative',
  },
  gridGuide: {
    position: 'absolute',
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  snapPreviewBox: {
    position: 'absolute',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 10,
    zIndex: 5,
  },
  tableSlotAbs: {
    position: 'absolute',
  },
  tableHitbox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resizeHandleWrap: {
    position: 'absolute',
    right: -10,
    bottom: -10,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
  },
  resizeHandleDot: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});
