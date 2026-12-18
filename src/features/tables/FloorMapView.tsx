import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  clampFloorGridConfig,
  resolveFloorTableRects,
  type TableGridRect,
} from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';
import {
  TableShapeSvg,
  type FloorTableVisualStatus,
} from './TableShapeSvg';

const CELL_GAP = 6;
const BOARD_PADDING = 10;

interface FloorMapViewProps {
  tables: readonly SeedDiningTable[];
  gridCols: number;
  gridRows: number;
  editable?: boolean;
  zoomScale?: number;
  selectedTableId?: string | null;
  dimmedTableIds?: ReadonlySet<string>;
  statusByTableId?: ReadonlyMap<string, FloorTableVisualStatus>;
  showZoneAndCapacity?: boolean;
  onPressTable?: (tableId: string) => void;
  onMoveTable?: (tableId: string, gridX: number, gridY: number) => void;
}

interface DraggableFloorTableItemProps {
  table: SeedDiningTable;
  rect: TableGridRect;
  cols: number;
  rows: number;
  cellSize: number;
  step: number;
  editable: boolean;
  isSelected: boolean;
  dimmed: boolean;
  status?: FloorTableVisualStatus;
  showZoneAndCapacity: boolean;
  onPress: () => void;
  onDragPreview: (preview: TableGridRect | null) => void;
  onDropAt: (gridX: number, gridY: number) => void;
}

function DraggableFloorTableItem({
  table,
  rect,
  cols,
  rows,
  cellSize,
  step,
  editable,
  isSelected,
  dimmed,
  status,
  showZoneAndCapacity,
  onPress,
  onDragPreview,
  onDropAt,
}: DraggableFloorTableItemProps) {
  const [dragging, setDragging] = useState(false);

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const scale = useSharedValue(1);
  const isDraggingSv = useSharedValue(0);
  const lastPreviewKey = useSharedValue('');

  const itemW = rect.spanW * cellSize + (rect.spanW - 1) * CELL_GAP;
  const itemH = rect.spanH * cellSize + (rect.spanH - 1) * CELL_GAP;
  const baseLeft = BOARD_PADDING + rect.x * step;
  const baseTop = BOARD_PADDING + rect.y * step;

  const updatePreview = (dx: number, dy: number) => {
    const col = Math.max(
      0,
      Math.min(cols - rect.spanW, rect.x + Math.round(dx / step))
    );
    const row = Math.max(
      0,
      Math.min(rows - rect.spanH, rect.y + Math.round(dy / step))
    );
    onDragPreview({
      tableId: table.id,
      x: col,
      y: row,
      spanW: rect.spanW,
      spanH: rect.spanH,
    });
  };

  const commitDrop = (dx: number, dy: number) => {
    setDragging(false);
    onDragPreview(null);
    const col = Math.max(
      0,
      Math.min(cols - rect.spanW, rect.x + Math.round(dx / step))
    );
    const row = Math.max(
      0,
      Math.min(rows - rect.spanH, rect.y + Math.round(dy / step))
    );
    if (col !== rect.x || row !== rect.y) {
      onDropAt(col, row);
    }
  };

  const panGesture = Gesture.Pan()
    .enabled(editable)
    .minDistance(8)
    .onStart(() => {
      isDraggingSv.value = 1;
      scale.value = withSpring(1.06, { damping: 16 });
      lastPreviewKey.value = '';
      runOnJS(setDragging)(true);
    })
    .onUpdate((evt) => {
      tx.value = evt.translationX;
      ty.value = evt.translationY;
      const col = Math.max(
        0,
        Math.min(cols - rect.spanW, rect.x + Math.round(evt.translationX / step))
      );
      const row = Math.max(
        0,
        Math.min(rows - rect.spanH, rect.y + Math.round(evt.translationY / step))
      );
      const key = `${col}:${row}`;
      if (key !== lastPreviewKey.value) {
        lastPreviewKey.value = key;
        runOnJS(updatePreview)(evt.translationX, evt.translationY);
      }
    })
    .onEnd((evt) => {
      const dx = evt.translationX;
      const dy = evt.translationY;
      tx.value = 0;
      ty.value = 0;
      scale.value = 1;
      isDraggingSv.value = 0;
      runOnJS(commitDrop)(dx, dy);
    })
    .onFinalize((_evt, success) => {
      if (!success) {
        tx.value = withSpring(0);
        ty.value = withSpring(0);
        scale.value = withSpring(1);
        isDraggingSv.value = 0;
        runOnJS(setDragging)(false);
        runOnJS(onDragPreview)(null);
      }
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { scale: scale.value },
    ],
    zIndex: isDraggingSv.value === 1 ? 40 : 10,
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        style={[
          styles.tableSlotAbs,
          {
            left: baseLeft,
            top: baseTop,
            width: itemW,
            height: itemH,
          },
          animatedStyle,
        ]}>
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [
            styles.tableHitbox,
            pressed && !dragging && { opacity: 0.84 },
          ]}>
          <TableShapeSvg
            table={table}
            width={itemW}
            height={itemH}
            status={status}
            showZoneAndCapacity={showZoneAndCapacity}
            isSelected={isSelected}
            isDragging={dragging}
            dimmed={dimmed}
          />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

export function FloorMapView({
  tables,
  gridCols,
  gridRows,
  editable = false,
  zoomScale = 1,
  selectedTableId = null,
  dimmedTableIds,
  statusByTableId,
  showZoneAndCapacity = true,
  onPressTable,
  onMoveTable,
}: FloorMapViewProps) {
  const { colors, isDark } = useAppTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [dragPreview, setDragPreview] = useState<TableGridRect | null>(null);

  const clamped = useMemo(
    () => clampFloorGridConfig(gridCols, gridRows),
    [gridCols, gridRows]
  );

  const rects = useMemo(
    () => resolveFloorTableRects(tables, clamped),
    [tables, clamped]
  );

  // If extra tables overflow rows automatically, grow vertical canvas cleanly
  const effectiveRows = useMemo(() => {
    let maxBottom = clamped.rows;
    for (const r of rects) {
      maxBottom = Math.max(maxBottom, r.y + r.spanH);
    }
    return maxBottom;
  }, [rects, clamped.rows]);

  const handleLayout = (evt: LayoutChangeEvent) => {
    const nextWidth = Math.floor(evt.nativeEvent.layout.width);
    if (nextWidth > 0 && Math.abs(nextWidth - containerWidth) > 2) {
      setContainerWidth(nextWidth);
    }
  };

  const baseAvailable = Math.max(300, containerWidth || 360);
  const fitCellSize = Math.floor(
    (baseAvailable - BOARD_PADDING * 2 - (clamped.cols - 1) * CELL_GAP) /
      clamped.cols
  );
  const minReadableCell = editable ? 64 : 74;
  const cellSize = Math.round(
    Math.max(minReadableCell, Math.min(138, fitCellSize)) * zoomScale
  );
  const step = cellSize + CELL_GAP;
  const boardWidth =
    BOARD_PADDING * 2 + clamped.cols * cellSize + (clamped.cols - 1) * CELL_GAP;
  const boardHeight =
    BOARD_PADDING * 2 + effectiveRows * cellSize + (effectiveRows - 1) * CELL_GAP;

  const rectByTableId = useMemo(
    () => new Map(rects.map((r) => [r.tableId, r])),
    [rects]
  );

  const gridLineColor = isDark
    ? 'rgba(148, 163, 184, 0.16)'
    : 'rgba(100, 116, 139, 0.18)';

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.outerFrame,
        {
          backgroundColor: isDark ? '#0B1220' : '#F8FAFC',
          borderColor: colors.border,
        },
      ]}>
      <ScrollView
        horizontal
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
          {/* Blueprint grid cells */}
          {Array.from({ length: effectiveRows }).map((_, rowIdx) =>
            Array.from({ length: clamped.cols }).map((__, colIdx) => (
              <View
                key={`cell-${colIdx}-${rowIdx}`}
                pointerEvents="none"
                style={[
                  styles.gridCell,
                  {
                    left: BOARD_PADDING + colIdx * step,
                    top: BOARD_PADDING + rowIdx * step,
                    width: cellSize,
                    height: cellSize,
                    borderColor: gridLineColor,
                    borderStyle: editable ? 'dashed' : 'solid',
                    backgroundColor: editable
                      ? isDark
                        ? 'rgba(30, 41, 59, 0.35)'
                        : 'rgba(255, 255, 255, 0.55)'
                      : 'transparent',
                  },
                ]}>
                {editable ? (
                  <Text
                    style={[styles.coordLabel, { color: colors.inkMuted }]}
                    numberOfLines={1}>
                    {colIdx + 1},{rowIdx + 1}
                  </Text>
                ) : null}
              </View>
            ))
          )}

          {/* Snap target preview while dragging */}
          {editable && dragPreview ? (
            <View
              pointerEvents="none"
              style={[
                styles.snapPreviewBox,
                {
                  left: BOARD_PADDING + dragPreview.x * step,
                  top: BOARD_PADDING + dragPreview.y * step,
                  width:
                    dragPreview.spanW * cellSize + (dragPreview.spanW - 1) * CELL_GAP,
                  height:
                    dragPreview.spanH * cellSize + (dragPreview.spanH - 1) * CELL_GAP,
                  borderColor: colors.primary,
                  backgroundColor: colors.primarySoft,
                },
              ]}
            />
          ) : null}

          {/* Tables */}
          {tables.map((tbl) => {
            const rect = rectByTableId.get(tbl.id);
            if (!rect) return null;
            return (
              <DraggableFloorTableItem
                key={tbl.id}
                table={tbl}
                rect={rect}
                cols={clamped.cols}
                rows={effectiveRows}
                cellSize={cellSize}
                step={step}
                editable={editable}
                isSelected={selectedTableId === tbl.id}
                dimmed={dimmedTableIds ? dimmedTableIds.has(tbl.id) : false}
                status={statusByTableId?.get(tbl.id)}
                showZoneAndCapacity={showZoneAndCapacity}
                onPress={() => onPressTable?.(tbl.id)}
                onDragPreview={setDragPreview}
                onDropAt={(gx, gy) => onMoveTable?.(tbl.id, gx, gy)}
              />
            );
          })}
        </View>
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
  hScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  boardCanvas: {
    position: 'relative',
  },
  gridCell: {
    position: 'absolute',
    borderWidth: 1,
    borderRadius: 10,
    padding: 4,
  },
  coordLabel: {
    fontSize: 9,
    fontWeight: '600',
    opacity: 0.65,
  },
  snapPreviewBox: {
    position: 'absolute',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 12,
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
});
