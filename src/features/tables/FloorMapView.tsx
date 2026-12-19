import {
  DoorOpen,
  Maximize2,
  Minus,
  MoveDiagonal2,
  Plus,
  RotateCw,
} from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { SeedDiningTable } from '@/data/seed/taqueriaSeed';
import {
  computeFitUnitSize,
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
  MAX_FLOOR_ZOOM,
  MAX_TABLE_SPAN,
  MIN_FLOOR_ZOOM,
  MIN_TABLE_SPAN,
  resolveFloorTableRectsWithBounds,
  type FloorElement,
  type TableGridRect,
} from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';
import {
  TableShapeSvg,
  type FloorTableVisualStatus,
} from './TableShapeSvg';

const BOARD_PADDING = 16;

interface FloorMapViewProps {
  tables: readonly SeedDiningTable[];
  elements?: readonly FloorElement[];
  gridCols: number;
  gridRows: number;
  editable?: boolean;
  showChairs?: boolean;
  fillHeight?: boolean;
  showZoomControls?: boolean;
  selectedTableId?: string | null;
  selectedElementId?: string | null;
  dimmedTableIds?: ReadonlySet<string>;
  statusByTableId?: ReadonlyMap<string, FloorTableVisualStatus>;
  showZoneAndCapacity?: boolean;
  onPressTable?: (tableId: string) => void;
  onPressElement?: (elementId: string) => void;
  onMoveTable?: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable?: (tableId: string, spanW: number, spanH: number) => void;
  onRotateTable?: (tableId: string) => void;
  onMoveElement?: (elementId: string, x: number, y: number) => void;
  onResizeElement?: (elementId: string, spanW: number, spanH: number) => void;
  onRotateElement?: (elementId: string) => void;
}

interface BoxInteractionCfg {
  itemId: string;
  rect: TableGridRect;
  unitSize: number;
  editable: boolean;
  onPress: () => void;
  onRotate?: () => void;
  onLockScroll: (locked: boolean) => void;
  onHoverPreview: (preview: TableGridRect | null) => void;
  onDropAt: (gridX: number, gridY: number) => void;
  onResizeAt: (spanW: number, spanH: number) => void;
}

const boxCfgRegistry = new Map<symbol, BoxInteractionCfg>();

interface PinchSessionCfg {
  zoom: number;
  startZoom: number;
  onChangeZoom: (next: number) => void;
  onLockScroll: (locked: boolean) => void;
}

const pinchCfgRegistry = new Map<symbol, PinchSessionCfg>();

function createPinchGestureSession() {
  const id = Symbol('floor-pinch-rngh');
  const gesture = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      const cfg = pinchCfgRegistry.get(id);
      if (!cfg) return;
      cfg.startZoom = cfg.zoom;
      cfg.onLockScroll(true);
    })
    .onUpdate((evt) => {
      const cfg = pinchCfgRegistry.get(id);
      if (!cfg) return;
      const next = Math.max(
        MIN_FLOOR_ZOOM,
        Math.min(MAX_FLOOR_ZOOM, Number((cfg.startZoom * evt.scale).toFixed(2)))
      );
      cfg.onChangeZoom(next);
    })
    .onFinalize(() => {
      const cfg = pinchCfgRegistry.get(id);
      cfg?.onLockScroll(false);
    });
  return { id, gesture };
}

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

function createBoxInteractionSession(
  setIsDragging: (dragging: boolean) => void,
  setIsResizing: (resizing: boolean) => void
) {
  const id = Symbol('floor-box');
  const pan = new Animated.ValueXY({ x: 0, y: 0 });
  const scale = new Animated.Value(1);

  const dragResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt) => {
      if (evt.nativeEvent.touches.length >= 2) return false;
      const cfg = boxCfgRegistry.get(id);
      return Boolean(cfg?.editable);
    },
    onMoveShouldSetPanResponder: (evt) => {
      if (evt.nativeEvent.touches.length >= 2) return false;
      const cfg = boxCfgRegistry.get(id);
      return Boolean(cfg?.editable);
    },
    onPanResponderGrant: () => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg?.editable) return;
      cfg.onLockScroll(true);
    },
    onPanResponderMove: (evt, gesture) => {
      if (evt.nativeEvent.touches.length >= 2) return;
      const cfg = boxCfgRegistry.get(id);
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
          tableId: cfg.itemId,
          x,
          y,
          spanW: cfg.rect.spanW,
          spanH: cfg.rect.spanH,
        });
      }
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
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
      const cfg = boxCfgRegistry.get(id);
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
      const cfg = boxCfgRegistry.get(id);
      if (!cfg) return;
      cfg.onLockScroll(true);
      setIsResizing(true);
      cfg.onHoverPreview({ ...cfg.rect });
    },
    onPanResponderMove: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg) return;
      const { spanW, spanH } = snapResizeSpan(
        cfg.rect,
        cfg.unitSize,
        gesture.dx,
        gesture.dy
      );
      cfg.onHoverPreview({
        tableId: cfg.itemId,
        x: cfg.rect.x,
        y: cfg.rect.y,
        spanW,
        spanH,
      });
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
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
      const cfg = boxCfgRegistry.get(id);
      setIsResizing(false);
      cfg?.onHoverPreview(null);
      cfg?.onLockScroll(false);
    },
  });

  const rotateResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg) return;
      if (Math.hypot(gesture.dx, gesture.dy) <= 12) {
        cfg.onRotate?.();
      }
    },
  });

  return {
    id,
    pan,
    scale,
    dragHandlers: dragResponder.panHandlers,
    resizeHandlers: resizeResponder.panHandlers,
    rotateHandlers: rotateResponder.panHandlers,
  };
}

interface DraggableBoxSlotProps {
  itemId: string;
  rect: TableGridRect;
  unitSize: number;
  editable: boolean;
  isSelected: boolean;
  baseZIndex: number;
  primaryColor: string;
  onPress: () => void;
  onRotate?: () => void;
  onLockScroll: (locked: boolean) => void;
  onHoverPreview: (preview: TableGridRect | null) => void;
  onDropAt: (gridX: number, gridY: number) => void;
  onResizeAt: (spanW: number, spanH: number) => void;
  renderContent: (dims: {
    width: number;
    height: number;
    isDragging: boolean;
  }) => ReactNode;
}

function DraggableBoxSlot({
  itemId,
  rect,
  unitSize,
  editable,
  isSelected,
  baseZIndex,
  primaryColor,
  onPress,
  onRotate,
  onLockScroll,
  onHoverPreview,
  onDropAt,
  onResizeAt,
  renderContent,
}: DraggableBoxSlotProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [session] = useState(() =>
    createBoxInteractionSession(setIsDragging, setIsResizing)
  );

  useEffect(() => {
    boxCfgRegistry.set(session.id, {
      itemId,
      rect,
      unitSize,
      editable,
      onPress,
      onRotate,
      onLockScroll,
      onHoverPreview,
      onDropAt,
      onResizeAt,
    });
    return () => {
      boxCfgRegistry.delete(session.id);
    };
  }, [
    session.id,
    itemId,
    rect,
    unitSize,
    editable,
    onPress,
    onRotate,
    onLockScroll,
    onHoverPreview,
    onDropAt,
    onResizeAt,
  ]);

  const itemW = rect.spanW * unitSize;
  const itemH = rect.spanH * unitSize;
  const baseLeft = BOARD_PADDING + rect.x * unitSize;
  const baseTop = BOARD_PADDING + rect.y * unitSize;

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
          zIndex: isDragging || isResizing ? 45 : isSelected ? 30 : baseZIndex,
          transform: [
            { translateX: session.pan.x },
            { translateY: session.pan.y },
            { scale: session.scale },
          ],
        },
      ]}>
      {editable ? (
        <View style={styles.tableHitbox}>
          {renderContent({ width: itemW, height: itemH, isDragging })}
        </View>
      ) : (
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.tableHitbox, pressed && { opacity: 0.85 }]}>
          {renderContent({ width: itemW, height: itemH, isDragging: false })}
        </Pressable>
      )}

      {editable && isSelected && !isDragging ? (
        <>
          {onRotate ? (
            <View {...session.rotateHandlers} style={styles.rotateHandleWrap}>
              <View
                style={[
                  styles.rotateHandleDot,
                  { backgroundColor: '#0F172A', borderColor: primaryColor },
                ]}>
                <RotateCw size={12} color="#FFFFFF" />
              </View>
            </View>
          ) : null}

          <View {...session.resizeHandlers} style={styles.resizeHandleWrap}>
            <View
              style={[styles.resizeHandleDot, { backgroundColor: primaryColor }]}>
              <MoveDiagonal2 size={12} color="#FFFFFF" />
            </View>
          </View>
        </>
      ) : null}
    </Animated.View>
  );
}

function FloorElementVisual({
  element,
  width,
  height,
  isSelected,
}: {
  element: FloorElement;
  width: number;
  height: number;
  isSelected: boolean;
}) {
  const { colors, isDark } = useAppTheme();

  if (element.type === 'WALL') {
    const isHorizontal = width >= height;
    return (
      <View style={[styles.elementWrap, { width, height }]}>
        <View
          style={[
            styles.wallBeam,
            isHorizontal
              ? { width: width - 2, height: Math.max(12, Math.min(20, height * 0.48)) }
              : { height: height - 2, width: Math.max(12, Math.min(20, width * 0.48)) },
            {
              backgroundColor:
                element.color ?? (isDark ? '#64748B' : '#334155'),
              borderColor: isSelected ? colors.primary : 'transparent',
              borderWidth: isSelected ? 2 : 0,
            },
          ]}
        />
      </View>
    );
  }

  if (element.type === 'DOOR') {
    return (
      <View
        style={[
          styles.elementWrap,
          styles.doorFrame,
          {
            width: Math.max(24, width - 4),
            height: Math.max(20, height - 4),
            borderColor: isSelected ? colors.primary : colors.borderStrong,
            backgroundColor: isDark
              ? 'rgba(56, 189, 248, 0.12)'
              : 'rgba(14, 165, 233, 0.09)',
          },
        ]}>
        <DoorOpen size={14} color={isSelected ? colors.primary : colors.inkSecondary} />
        {width >= 60 && element.label ? (
          <Text
            style={[styles.elementLabel, { color: colors.inkSecondary }]}
            numberOfLines={1}>
            {element.label}
          </Text>
        ) : null}
      </View>
    );
  }

  if (element.type === 'STAIRS') {
    return (
      <View
        style={[
          styles.elementWrap,
          styles.stairsBox,
          {
            width: Math.max(28, width - 4),
            height: Math.max(28, height - 4),
            borderColor: isSelected ? colors.primary : colors.borderStrong,
            backgroundColor: isDark ? '#1E293B' : '#E2E8F0',
          },
        ]}>
        <View style={styles.stairsSteps}>
          {[0, 1, 2, 3].map((stepIdx) => (
            <View
              key={stepIdx}
              style={[
                styles.stairStepBar,
                { backgroundColor: isDark ? '#475569' : '#94A3B8' },
              ]}
            />
          ))}
        </View>
        {element.label ? (
          <Text
            style={[styles.elementLabel, { color: colors.ink }]}
            numberOfLines={1}>
            {element.label}
          </Text>
        ) : null}
      </View>
    );
  }

  if (element.type === 'PILLAR') {
    const side = Math.max(18, Math.min(width, height) - 8);
    return (
      <View style={[styles.elementWrap, { width, height }]}>
        <View
          style={[
            styles.pillarBlock,
            {
              width: side,
              height: side,
              backgroundColor: '#475569',
              borderColor: isSelected ? colors.primary : '#1E293B',
              borderWidth: isSelected ? 2.5 : 1,
            },
          ]}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.elementWrap,
        styles.barBox,
        {
          width: Math.max(32, width - 4),
          height: Math.max(28, height - 4),
          backgroundColor: element.color ?? (isDark ? '#334155' : '#475569'),
          borderColor: isSelected ? colors.primary : isDark ? '#64748B' : '#1E293B',
          borderWidth: isSelected ? 2.5 : 1,
        },
      ]}>
      <Text style={styles.barText} numberOfLines={1}>
        {element.label || 'Barra'}
      </Text>
    </View>
  );
}

export function FloorMapView({
  tables,
  elements = [],
  gridCols,
  gridRows,
  editable = false,
  showChairs = false,
  fillHeight = false,
  showZoomControls = true,
  selectedTableId = null,
  selectedElementId = null,
  dimmedTableIds,
  statusByTableId,
  showZoneAndCapacity = true,
  onPressTable,
  onPressElement,
  onMoveTable,
  onResizeTable,
  onRotateTable,
  onMoveElement,
  onResizeElement,
  onRotateElement,
}: FloorMapViewProps) {
  const { colors, isDark } = useAppTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const [hoverPreview, setHoverPreview] = useState<TableGridRect | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pinchSession] = useState(() => createPinchGestureSession());

  useEffect(() => {
    const prev = pinchCfgRegistry.get(pinchSession.id);
    pinchCfgRegistry.set(pinchSession.id, {
      zoom,
      startZoom: prev?.startZoom ?? zoom,
      onChangeZoom: setZoom,
      onLockScroll: setScrollLocked,
    });
  }, [pinchSession.id, zoom]);

  useEffect(() => {
    return () => {
      pinchCfgRegistry.delete(pinchSession.id);
    };
  }, [pinchSession.id]);

  const resolved = useMemo(
    () =>
      resolveFloorTableRectsWithBounds(tables, {
        cols: gridCols,
        rows: gridRows,
      }),
    [tables, gridCols, gridRows]
  );

  const contentBounds = useMemo(() => {
    let maxElRight = 0;
    let maxElBottom = 0;
    for (const el of elements) {
      maxElRight = Math.max(maxElRight, el.x + el.spanW);
      maxElBottom = Math.max(maxElBottom, el.y + el.spanH);
    }
    return {
      cols: Math.min(MAX_FLOOR_COLS, Math.max(resolved.cols, maxElRight)),
      rows: Math.min(MAX_FLOOR_ROWS, Math.max(resolved.rows, maxElBottom)),
    };
  }, [resolved.cols, resolved.rows, elements]);

  const displayCols = useMemo(() => {
    const extra = editable ? 2 : 0;
    const previewRight = hoverPreview ? hoverPreview.x + hoverPreview.spanW : 0;
    return Math.min(
      MAX_FLOOR_COLS,
      Math.max(contentBounds.cols + extra, previewRight)
    );
  }, [contentBounds.cols, editable, hoverPreview]);

  const displayRows = useMemo(() => {
    const extra = editable ? 2 : 0;
    const previewBottom = hoverPreview ? hoverPreview.y + hoverPreview.spanH : 0;
    return Math.min(
      MAX_FLOOR_ROWS,
      Math.max(contentBounds.rows + extra, previewBottom)
    );
  }, [contentBounds.rows, editable, hoverPreview]);

  const handleLayout = (evt: LayoutChangeEvent) => {
    const nextWidth = Math.floor(evt.nativeEvent.layout.width);
    const nextHeight = Math.floor(evt.nativeEvent.layout.height);
    if (nextWidth > 0 && Math.abs(nextWidth - containerWidth) > 2) {
      setContainerWidth(nextWidth);
    }
    if (nextHeight > 0 && Math.abs(nextHeight - containerHeight) > 2) {
      setContainerHeight(nextHeight);
    }
  };

  const baseUnitSize = computeFitUnitSize({
    containerWidth: containerWidth > 0 ? containerWidth : 360,
    containerHeight,
    cols: editable ? contentBounds.cols : displayCols,
    rows: editable ? contentBounds.rows : displayRows,
    boardPadding: BOARD_PADDING,
    bottomReserved: showZoomControls ? 54 : 0,
    editable,
    fillHeight,
    minBaseUnit: editable ? 26 : 16,
    maxBaseUnit: 72,
  });
  const unitSize = Math.max(
    12,
    Math.min(120, Math.round(baseUnitSize * zoom))
  );

  const handleFitRoom = () => {
    setZoom(1);
  };

  const boardWidth = BOARD_PADDING * 2 + displayCols * unitSize;
  const boardHeight =
    BOARD_PADDING +
    displayRows * unitSize +
    (showZoomControls ? 62 : BOARD_PADDING);

  const rectByTableId = useMemo(
    () => new Map(resolved.rects.map((r) => [r.tableId, r])),
    [resolved.rects]
  );

  const floorBg = isDark ? '#0B1220' : '#EAEFF5';
  const subtleGuide = isDark
    ? 'rgba(148, 163, 184, 0.08)'
    : 'rgba(15, 23, 42, 0.055)';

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
      <GestureDetector gesture={pinchSession.gesture}>
        <View style={styles.gestureFlex}>
          <ScrollView
            scrollEnabled={!scrollLocked}
            style={fillHeight ? styles.outerFill : undefined}
            contentContainerStyle={styles.vScrollContent}
            showsVerticalScrollIndicator={fillHeight}>
            <ScrollView
              horizontal
              scrollEnabled={!scrollLocked}
              style={styles.hScroll}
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
                              width: Math.min(
                                unitSize * 2,
                                (displayCols - cIdx * 2) * unitSize
                              ),
                              height: Math.min(
                                unitSize * 2,
                                (displayRows - rIdx * 2) * unitSize
                              ),
                              borderColor: subtleGuide,
                            },
                          ]}
                        />
                      ))
                    )
                  : null}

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

                {elements.map((el) => {
                  const elRect: TableGridRect = {
                    tableId: el.id,
                    x: el.x,
                    y: el.y,
                    spanW: el.spanW,
                    spanH: el.spanH,
                  };
                  const isSel = selectedElementId === el.id;
                  if (!editable) {
                    return (
                      <View
                        key={el.id}
                        pointerEvents="none"
                        style={[
                          styles.tableSlotAbs,
                          {
                            left: BOARD_PADDING + el.x * unitSize,
                            top: BOARD_PADDING + el.y * unitSize,
                            width: el.spanW * unitSize,
                            height: el.spanH * unitSize,
                            zIndex: 3,
                          },
                        ]}>
                        <FloorElementVisual
                          element={el}
                          width={el.spanW * unitSize}
                          height={el.spanH * unitSize}
                          isSelected={false}
                        />
                      </View>
                    );
                  }
                  return (
                    <DraggableBoxSlot
                      key={el.id}
                      itemId={el.id}
                      rect={elRect}
                      unitSize={unitSize}
                      editable={editable}
                      isSelected={isSel}
                      baseZIndex={4}
                      primaryColor={colors.primary}
                      onPress={() => onPressElement?.(el.id)}
                      onRotate={
                        onRotateElement ? () => onRotateElement(el.id) : undefined
                      }
                      onLockScroll={setScrollLocked}
                      onHoverPreview={setHoverPreview}
                      onDropAt={(nx, ny) => onMoveElement?.(el.id, nx, ny)}
                      onResizeAt={(sw, sh) => onResizeElement?.(el.id, sw, sh)}
                      renderContent={({ width, height }) => (
                        <FloorElementVisual
                          element={el}
                          width={width}
                          height={height}
                          isSelected={isSel}
                        />
                      )}
                    />
                  );
                })}

                {tables.map((tbl) => {
                  const rect = rectByTableId.get(tbl.id);
                  if (!rect) return null;
                  const isSel = selectedTableId === tbl.id;
                  return (
                    <DraggableBoxSlot
                      key={tbl.id}
                      itemId={tbl.id}
                      rect={rect}
                      unitSize={unitSize}
                      editable={editable}
                      isSelected={isSel}
                      baseZIndex={12}
                      primaryColor={colors.primary}
                      onPress={() => onPressTable?.(tbl.id)}
                      onRotate={
                        onRotateTable ? () => onRotateTable(tbl.id) : undefined
                      }
                      onLockScroll={setScrollLocked}
                      onHoverPreview={setHoverPreview}
                      onDropAt={(gx, gy) => onMoveTable?.(tbl.id, gx, gy)}
                      onResizeAt={(sw, sh) => onResizeTable?.(tbl.id, sw, sh)}
                      renderContent={({ width, height, isDragging }) => (
                        <TableShapeSvg
                          table={tbl}
                          width={width}
                          height={height}
                          status={statusByTableId?.get(tbl.id)}
                          showChairs={showChairs}
                          showZoneAndCapacity={showZoneAndCapacity}
                          isSelected={isSel}
                          isDragging={isDragging}
                          dimmed={dimmedTableIds ? dimmedTableIds.has(tbl.id) : false}
                        />
                      )}
                    />
                  );
                })}
              </View>
            </ScrollView>
          </ScrollView>
        </View>
      </GestureDetector>

      {/* Bottom-right non-overlapping zoom pill */}
      {showZoomControls ? (
        <View
          style={[
            styles.zoomBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            },
          ]}>
          <Pressable
            onPress={() =>
              setZoom((z) =>
                Math.max(MIN_FLOOR_ZOOM, Number((z - 0.15).toFixed(2)))
              )
            }
            hitSlop={6}
            style={styles.zoomIconBtn}>
            <Minus size={14} color={colors.ink} />
          </Pressable>

          <Pressable onPress={() => setZoom(1)} style={styles.zoomLabelBtn}>
            <Text style={[styles.zoomLabelText, { color: colors.ink }]}>
              {Math.round(zoom * 100)}%
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              setZoom((z) =>
                Math.min(MAX_FLOOR_ZOOM, Number((z + 0.15).toFixed(2)))
              )
            }
            hitSlop={6}
            style={styles.zoomIconBtn}>
            <Plus size={14} color={colors.ink} />
          </Pressable>

          <View style={[styles.zoomSep, { backgroundColor: colors.border }]} />

          <Pressable
            onPress={handleFitRoom}
            hitSlop={6}
            style={styles.zoomIconBtn}>
            <Maximize2 size={13} color={colors.primary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outerFrame: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  outerFill: {
    flex: 1,
    borderRadius: 0,
    borderWidth: 0,
  },
  gestureFlex: {
    flex: 1,
  },
  hScroll: {
    width: '100%',
  },
  vScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
  rotateHandleWrap: {
    position: 'absolute',
    right: -10,
    top: -10,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 62,
  },
  rotateHandleDot: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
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
  elementWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  wallBeam: {
    borderRadius: 5,
  },
  doorFrame: {
    borderRadius: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 6,
  },
  stairsBox: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 5,
    gap: 4,
  },
  stairsSteps: {
    width: '100%',
    gap: 3,
  },
  stairStepBar: {
    height: 3,
    borderRadius: 2,
    width: '100%',
  },
  pillarBlock: {
    borderRadius: 5,
  },
  barBox: {
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  barText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  elementLabel: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  zoomBar: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 2,
    elevation: 4,
    zIndex: 55,
  },
  zoomIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomLabelBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  zoomLabelText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  zoomSep: {
    width: 1,
    height: 16,
    marginHorizontal: 2,
  },
});
