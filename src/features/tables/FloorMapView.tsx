import { Image } from 'expo-image';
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
  clampBackgroundOpacity,
  clampTableOverlayOpacity,
  computeFitCanvasSize,
  computeSnapSteps,
  isHexColorDark,
  MAX_CANVAS_ITEM_SIZE,
  MAX_FLOOR_ZOOM,
  MIN_CANVAS_ITEM_SIZE,
  MIN_FLOOR_ZOOM,
  normalizeBackgroundFit,
  normalizeRotationDeg,
  resolveElementCanvasRect,
  resolveRoomAspectRatio,
  resolveTableCanvasRects,
  snapNormalizedValue,
  type CanvasRect,
  type FloorBackgroundFit,
  type FloorElement,
} from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';
import {
  TableShapeSvg,
  type FloorTableVisualStatus,
} from './TableShapeSvg';

const EDIT_BOARD_PADDING = 10;

interface FloorMapViewProps {
  tables: readonly SeedDiningTable[];
  elements?: readonly FloorElement[];
  gridCols: number;
  gridRows: number;
  backgroundColor?: string | null;
  backgroundImageUri?: string | null;
  backgroundOpacity?: number;
  tableOverlayOpacity?: number;
  backgroundFit?: FloorBackgroundFit;
  canvasAspectRatio?: number;
  snapToGrid?: boolean;
  editable?: boolean;
  showChairs?: boolean;
  fillHeight?: boolean;
  showZoomControls?: boolean;
  /** Raises the floating zoom bar without shrinking or shifting the canvas layout. */
  zoomBarBottomOffset?: number;
  selectedTableId?: string | null;
  selectedElementId?: string | null;
  dimmedTableIds?: ReadonlySet<string>;
  statusByTableId?: ReadonlyMap<string, FloorTableVisualStatus>;
  showZoneAndCapacity?: boolean;
  onPressCanvas?: () => void;
  onPressTable?: (tableId: string) => void;
  onPressElement?: (elementId: string) => void;
  onMoveTable?: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable?: (tableId: string, spanW: number, spanH: number) => void;
  onMoveTableFree?: (tableId: string, canvasX: number, canvasY: number) => void;
  onResizeTableFree?: (tableId: string, canvasW: number, canvasH: number) => void;
  onRotateTable?: (tableId: string) => void;
  onSetTableRotation?: (tableId: string, rotationDeg: number) => void;
  onMoveElement?: (elementId: string, x: number, y: number) => void;
  onResizeElement?: (elementId: string, spanW: number, spanH: number) => void;
  onMoveElementFree?: (elementId: string, canvasX: number, canvasY: number) => void;
  onResizeElementFree?: (elementId: string, canvasW: number, canvasH: number) => void;
  onRotateElement?: (elementId: string) => void;
  onSetElementRotation?: (elementId: string, rotationDeg: number) => void;
}

interface BoxInteractionCfg {
  itemId: string;
  rect: CanvasRect;
  rotationDeg: number;
  canvasW: number;
  canvasH: number;
  snapCols: number;
  snapRows: number;
  snapEnabled: boolean;
  editable: boolean;
  onPress: () => void;
  onRotate?: () => void;
  onSetRotation?: (rotationDeg: number) => void;
  onLockScroll: (locked: boolean) => void;
  onHoverPreview: (preview: CanvasRect | null) => void;
  onDropAt: (canvasX: number, canvasY: number) => void;
  onResizeAt: (canvasW: number, canvasH: number) => void;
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

function resolveDropCanvasPos(
  rect: CanvasRect,
  canvasW: number,
  canvasH: number,
  dx: number,
  dy: number,
  snapCols: number,
  snapRows: number,
  snapEnabled: boolean
): { x: number; y: number } {
  const rawX = rect.x + dx / Math.max(1, canvasW);
  const rawY = rect.y + dy / Math.max(1, canvasH);
  const snappedX = snapEnabled ? snapNormalizedValue(rawX, snapCols) : rawX;
  const snappedY = snapEnabled ? snapNormalizedValue(rawY, snapRows) : rawY;
  const x = Math.round(Math.max(0, Math.min(1 - rect.w, snappedX)) * 10000) / 10000;
  const y = Math.round(Math.max(0, Math.min(1 - rect.h, snappedY)) * 10000) / 10000;
  return { x, y };
}

function resolveResizeCanvasSize(
  rect: CanvasRect,
  canvasW: number,
  canvasH: number,
  dx: number,
  dy: number,
  rotationDeg: number,
  snapCols: number,
  snapRows: number,
  snapEnabled: boolean
): { w: number; h: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const localDx = dx * cosA + dy * sinA;
  const localDy = -dx * sinA + dy * cosA;
  const maxW = Math.min(MAX_CANVAS_ITEM_SIZE, 1 - rect.x);
  const maxH = Math.min(MAX_CANVAS_ITEM_SIZE, 1 - rect.y);
  const rawW = rect.w + localDx / Math.max(1, canvasW);
  const rawH = rect.h + localDy / Math.max(1, canvasH);
  const snappedW = snapEnabled ? snapNormalizedValue(rawW, snapCols) : rawW;
  const snappedH = snapEnabled ? snapNormalizedValue(rawH, snapRows) : rawH;
  const w =
    Math.round(Math.max(MIN_CANVAS_ITEM_SIZE, Math.min(maxW, snappedW)) * 10000) /
    10000;
  const h =
    Math.round(Math.max(MIN_CANVAS_ITEM_SIZE, Math.min(maxH, snappedH)) * 10000) /
    10000;
  return { w, h };
}

function createBoxInteractionSession(
  setIsDragging: (dragging: boolean) => void,
  setIsResizing: (resizing: boolean) => void,
  setLiveSize: (size: { w: number; h: number } | null) => void,
  setLiveRotation: (deg: number | null) => void
) {
  const id = Symbol('floor-box');
  const pan = new Animated.ValueXY({ x: 0, y: 0 });
  const scale = new Animated.Value(1);
  let rotateStartDeg = 0;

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
      if (Math.hypot(gesture.dx, gesture.dy) > 5) {
        setIsDragging(true);
        scale.setValue(1.03);
        pan.setValue({ x: gesture.dx, y: gesture.dy });
        if (cfg.snapEnabled) {
          const { x, y } = resolveDropCanvasPos(
            cfg.rect,
            cfg.canvasW,
            cfg.canvasH,
            gesture.dx,
            gesture.dy,
            cfg.snapCols,
            cfg.snapRows,
            cfg.snapEnabled
          );
          cfg.onHoverPreview({
            itemId: cfg.itemId,
            x,
            y,
            w: cfg.rect.w,
            h: cfg.rect.h,
          });
        }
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
      if (Math.hypot(gesture.dx, gesture.dy) <= 5) {
        cfg.onPress();
        return;
      }
      const { x, y } = resolveDropCanvasPos(
        cfg.rect,
        cfg.canvasW,
        cfg.canvasH,
        gesture.dx,
        gesture.dy,
        cfg.snapCols,
        cfg.snapRows,
        cfg.snapEnabled
      );
      if (Math.abs(x - cfg.rect.x) > 0.0005 || Math.abs(y - cfg.rect.y) > 0.0005) {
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
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg) return;
      cfg.onLockScroll(true);
      setIsResizing(true);
      setLiveSize({ w: cfg.rect.w, h: cfg.rect.h });
    },
    onPanResponderMove: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg) return;
      const { w, h } = resolveResizeCanvasSize(
        cfg.rect,
        cfg.canvasW,
        cfg.canvasH,
        gesture.dx,
        gesture.dy,
        cfg.rotationDeg,
        cfg.snapCols,
        cfg.snapRows,
        cfg.snapEnabled
      );
      setLiveSize({ w, h });
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
      setIsResizing(false);
      setLiveSize(null);
      cfg?.onLockScroll(false);
      if (!cfg) return;
      const { w, h } = resolveResizeCanvasSize(
        cfg.rect,
        cfg.canvasW,
        cfg.canvasH,
        gesture.dx,
        gesture.dy,
        cfg.rotationDeg,
        cfg.snapCols,
        cfg.snapRows,
        cfg.snapEnabled
      );
      if (Math.abs(w - cfg.rect.w) > 0.0005 || Math.abs(h - cfg.rect.h) > 0.0005) {
        cfg.onResizeAt(w, h);
      }
    },
    onPanResponderTerminate: () => {
      const cfg = boxCfgRegistry.get(id);
      setIsResizing(false);
      setLiveSize(null);
      cfg?.onLockScroll(false);
    },
  });

  const computeDragAngle = (
    cfg: BoxInteractionCfg,
    dx: number,
    dy: number
  ): number => {
    const hw = Math.max(16, (cfg.rect.w * cfg.canvasW) / 2);
    const hh = Math.max(16, (cfg.rect.h * cfg.canvasH) / 2);
    const startRad = (rotateStartDeg * Math.PI) / 180;
    const cosS = Math.cos(startRad);
    const sinS = Math.sin(startRad);
    // Top-right corner (hw, -hh) rotated into screen coordinates
    const startX = hw * cosS + hh * sinS;
    const startY = hw * sinS - hh * cosS;
    const curX = startX + dx;
    const curY = startY + dy;
    const deltaDeg =
      ((Math.atan2(curY, curX) - Math.atan2(startY, startX)) * 180) / Math.PI;
    const raw = rotateStartDeg + deltaDeg;
    const snapped = cfg.snapEnabled ? Math.round(raw / 15) * 15 : Math.round(raw);
    return normalizeRotationDeg(snapped);
  };

  const rotateResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg) return;
      rotateStartDeg = cfg.rotationDeg;
      cfg.onLockScroll(true);
    },
    onPanResponderMove: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
      if (!cfg || !cfg.onSetRotation) return;
      if (Math.hypot(gesture.dx, gesture.dy) > 6) {
        setLiveRotation(computeDragAngle(cfg, gesture.dx, gesture.dy));
      }
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = boxCfgRegistry.get(id);
      setLiveRotation(null);
      cfg?.onLockScroll(false);
      if (!cfg) return;
      if (Math.hypot(gesture.dx, gesture.dy) <= 6) {
        cfg.onRotate?.();
        return;
      }
      if (cfg.onSetRotation) {
        cfg.onSetRotation(computeDragAngle(cfg, gesture.dx, gesture.dy));
      } else {
        cfg.onRotate?.();
      }
    },
    onPanResponderTerminate: () => {
      const cfg = boxCfgRegistry.get(id);
      setLiveRotation(null);
      cfg?.onLockScroll(false);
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
  rect: CanvasRect;
  rotationDeg: number;
  boardPadding: number;
  canvasW: number;
  canvasH: number;
  snapCols: number;
  snapRows: number;
  snapEnabled: boolean;
  editable: boolean;
  isSelected: boolean;
  baseZIndex: number;
  primaryColor: string;
  onPress: () => void;
  onRotate?: () => void;
  onSetRotation?: (rotationDeg: number) => void;
  onLockScroll: (locked: boolean) => void;
  onHoverPreview: (preview: CanvasRect | null) => void;
  onDropAt: (canvasX: number, canvasY: number) => void;
  onResizeAt: (canvasW: number, canvasH: number) => void;
  renderContent: (dims: {
    width: number;
    height: number;
    isDragging: boolean;
    liveRotationDeg: number | null;
  }) => ReactNode;
}

function DraggableBoxSlot({
  itemId,
  rect,
  rotationDeg,
  boardPadding,
  canvasW,
  canvasH,
  snapCols,
  snapRows,
  snapEnabled,
  editable,
  isSelected,
  baseZIndex,
  primaryColor,
  onPress,
  onRotate,
  onSetRotation,
  onLockScroll,
  onHoverPreview,
  onDropAt,
  onResizeAt,
  renderContent,
}: DraggableBoxSlotProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [liveSize, setLiveSize] = useState<{ w: number; h: number } | null>(null);
  const [liveRotation, setLiveRotation] = useState<number | null>(null);
  const [session] = useState(() =>
    createBoxInteractionSession(
      setIsDragging,
      setIsResizing,
      setLiveSize,
      setLiveRotation
    )
  );

  useEffect(() => {
    boxCfgRegistry.set(session.id, {
      itemId,
      rect,
      rotationDeg,
      canvasW,
      canvasH,
      snapCols,
      snapRows,
      snapEnabled,
      editable,
      onPress,
      onRotate,
      onSetRotation,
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
    rotationDeg,
    canvasW,
    canvasH,
    snapCols,
    snapRows,
    snapEnabled,
    editable,
    onPress,
    onRotate,
    onSetRotation,
    onLockScroll,
    onHoverPreview,
    onDropAt,
    onResizeAt,
  ]);

  const activeW = liveSize ? liveSize.w : rect.w;
  const activeH = liveSize ? liveSize.h : rect.h;
  const activeRotation = normalizeRotationDeg(
    liveRotation !== null ? liveRotation : rotationDeg
  );
  const itemW = Math.max(22, activeW * canvasW);
  const itemH = Math.max(22, activeH * canvasH);
  const baseLeft = boardPadding + rect.x * canvasW;
  const baseTop = boardPadding + rect.y * canvasH;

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
          zIndex:
            isDragging || isResizing || liveRotation !== null
              ? 45
              : isSelected
                ? 30
                : baseZIndex,
          transform: [
            { translateX: session.pan.x },
            { translateY: session.pan.y },
            { scale: session.scale },
            ...(activeRotation ? [{ rotate: `${activeRotation}deg` }] : []),
          ],
        },
      ]}>
      {editable ? (
        <View style={styles.tableHitbox}>
          {renderContent({
            width: itemW,
            height: itemH,
            isDragging,
            liveRotationDeg: liveRotation,
          })}
        </View>
      ) : (
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.tableHitbox, pressed && { opacity: 0.85 }]}>
          {renderContent({
            width: itemW,
            height: itemH,
            isDragging: false,
            liveRotationDeg: null,
          })}
        </Pressable>
      )}

      {liveRotation !== null ? (
        <View
          pointerEvents="none"
          style={[
            styles.liveAngleBadge,
            activeRotation
              ? { transform: [{ rotate: `${-activeRotation}deg` }] }
              : undefined,
          ]}>
          <Text style={styles.liveAngleBadgeText}>{liveRotation}°</Text>
        </View>
      ) : null}

      {editable && isSelected && !isDragging ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.selectionFrame,
              { borderColor: primaryColor },
            ]}
          />
          {onRotate || onSetRotation ? (
            <View {...session.rotateHandlers} style={styles.rotateHandleWrap}>
              <View
                style={[
                  styles.rotateHandleDot,
                  { backgroundColor: '#0F172A', borderColor: primaryColor },
                ]}>
                <RotateCw size={13} color="#FFFFFF" />
              </View>
            </View>
          ) : null}

          <View {...session.resizeHandlers} style={styles.resizeHandleWrap}>
            <View
              style={[styles.resizeHandleDot, { backgroundColor: primaryColor }]}>
              <MoveDiagonal2 size={13} color="#FFFFFF" />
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
  backgroundColor = null,
  backgroundImageUri = null,
  backgroundOpacity,
  tableOverlayOpacity,
  backgroundFit,
  canvasAspectRatio,
  snapToGrid,
  editable = false,
  showChairs = false,
  fillHeight = false,
  showZoomControls = true,
  zoomBarBottomOffset = 0,
  selectedTableId = null,
  selectedElementId = null,
  dimmedTableIds,
  statusByTableId,
  showZoneAndCapacity = true,
  onPressCanvas,
  onPressTable,
  onPressElement,
  onMoveTable,
  onResizeTable,
  onMoveTableFree,
  onResizeTableFree,
  onRotateTable,
  onSetTableRotation,
  onMoveElement,
  onResizeElement,
  onMoveElementFree,
  onResizeElementFree,
  onRotateElement,
  onSetElementRotation,
}: FloorMapViewProps) {
  const { colors, isDark } = useAppTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const [hoverPreview, setHoverPreview] = useState<CanvasRect | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pinchSession] = useState(() => createPinchGestureSession());

  const hasPhoto = Boolean(backgroundImageUri);
  const effectiveSnap = snapToGrid ?? !hasPhoto;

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

  const aspectRatio = useMemo(
    () =>
      resolveRoomAspectRatio({
        cols: gridCols,
        rows: gridRows,
        canvasAspectRatio,
      }),
    [gridCols, gridRows, canvasAspectRatio]
  );

  const snapSteps = useMemo(() => computeSnapSteps(aspectRatio), [aspectRatio]);

  const tableCanvasRects = useMemo(
    () => resolveTableCanvasRects(tables, { cols: gridCols, rows: gridRows }),
    [tables, gridCols, gridRows]
  );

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

  const boardPadding = editable ? EDIT_BOARD_PADDING : 0;
  const isEdgeToEdge = !editable || fillHeight;

  const baseCanvas = computeFitCanvasSize({
    containerWidth: containerWidth > 0 ? containerWidth : 360,
    containerHeight,
    aspectRatio,
    boardPadding,
    bottomReserved: 0,
    fillHeight,
  });

  const canvasW = Math.max(160, Math.round(baseCanvas.width * zoom));
  const canvasH = Math.max(120, Math.round(baseCanvas.height * zoom));

  const handleFitRoom = () => {
    setZoom(1);
  };

  const boardWidth = boardPadding * 2 + canvasW;
  const boardHeight = boardPadding * 2 + canvasH;

  const rectByTableId = useMemo(
    () => new Map(tableCanvasRects.map((r) => [r.itemId, r])),
    [tableCanvasRects]
  );

  const defaultFloorBg = isDark ? '#0B1220' : '#EAEFF5';
  const resolvedCanvasBg = backgroundColor || defaultFloorBg;
  const resolvedSurfaceDark = isHexColorDark(backgroundColor) ?? isDark;
  const resolvedOpacity = clampBackgroundOpacity(backgroundOpacity);
  const resolvedTableOverlayOpacity =
    typeof tableOverlayOpacity === 'number'
      ? clampTableOverlayOpacity(tableOverlayOpacity)
      : undefined;
  const resolvedFit = normalizeBackgroundFit(backgroundFit);
  const bgImageSource = useMemo(
    () => (backgroundImageUri ? { uri: backgroundImageUri } : null),
    [backgroundImageUri]
  );
  const bgScaleX = canvasW / Math.max(1, baseCanvas.width);
  const bgScaleY = canvasH / Math.max(1, baseCanvas.height);

  const subtleGuide = resolvedSurfaceDark
    ? 'rgba(226, 232, 240, 0.14)'
    : 'rgba(15, 23, 42, 0.08)';

  const guideCols = Math.ceil(snapSteps.cols / 2);
  const guideRows = Math.ceil(snapSteps.rows / 2);
  const guideCellW = canvasW / guideCols;
  const guideCellH = canvasH / guideRows;

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.outerFrame,
        isEdgeToEdge && styles.outerEdgeToEdge,
        fillHeight && styles.outerFill,
        {
          backgroundColor:
            isEdgeToEdge && hasPhoto ? resolvedCanvasBg : defaultFloorBg,
          borderColor: colors.border,
        },
      ]}>
      <GestureDetector gesture={pinchSession.gesture}>
        <View style={styles.gestureFlex}>
          <ScrollView
            scrollEnabled={!scrollLocked}
            style={fillHeight ? styles.outerFill : undefined}
            contentContainerStyle={styles.vScrollContent}
            showsVerticalScrollIndicator={fillHeight && zoom > 1.02}>
            <ScrollView
              horizontal
              scrollEnabled={!scrollLocked}
              style={styles.hScroll}
              showsHorizontalScrollIndicator={zoom > 1.02}
              contentContainerStyle={styles.hScrollContent}>
              <View
                style={[
                  styles.boardCanvas,
                  {
                    width: boardWidth,
                    height: boardHeight,
                  },
                ]}>
                {/* Fixed room canvas frame (anchored identically in Edit, POS, and Waiter) */}
                <Pressable
                  disabled={!editable || !onPressCanvas}
                  onPress={onPressCanvas}
                  style={[
                    styles.canvasSurface,
                    !editable && styles.canvasSurfaceFlush,
                    {
                      left: boardPadding,
                      top: boardPadding,
                      width: canvasW,
                      height: canvasH,
                      backgroundColor: resolvedCanvasBg,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  {bgImageSource ? (
                    <Image
                      source={bgImageSource}
                      recyclingKey={backgroundImageUri ?? undefined}
                      contentFit={resolvedFit === 'COVER' ? 'cover' : 'contain'}
                      cachePolicy="memory-disk"
                      allowDownscaling={false}
                      transition={0}
                      style={[
                        styles.bgImageLayer,
                        {
                          width: baseCanvas.width,
                          height: baseCanvas.height,
                          left: (canvasW - baseCanvas.width) / 2,
                          top: (canvasH - baseCanvas.height) / 2,
                          opacity: resolvedOpacity,
                          transform: [
                            { scaleX: bgScaleX },
                            { scaleY: bgScaleY },
                          ],
                        },
                      ]}
                    />
                  ) : null}

                  {editable && effectiveSnap
                    ? Array.from({ length: guideRows }).map((_, rIdx) =>
                        Array.from({ length: guideCols }).map((__, cIdx) => (
                          <View
                            key={`g-${cIdx}-${rIdx}`}
                            pointerEvents="none"
                            style={[
                              styles.gridGuide,
                              {
                                left: cIdx * guideCellW,
                                top: rIdx * guideCellH,
                                width: guideCellW,
                                height: guideCellH,
                                borderColor: subtleGuide,
                              },
                            ]}
                          />
                        ))
                      )
                    : null}
                </Pressable>

                {editable && hoverPreview ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.snapPreviewBox,
                      {
                        left: boardPadding + hoverPreview.x * canvasW,
                        top: boardPadding + hoverPreview.y * canvasH,
                        width: Math.max(24, hoverPreview.w * canvasW),
                        height: Math.max(24, hoverPreview.h * canvasH),
                        borderColor: colors.primary,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}
                  />
                ) : null}

                {elements.map((el) => {
                  const elRect = resolveElementCanvasRect(el, {
                    cols: gridCols,
                    rows: gridRows,
                  });
                  const isSel = selectedElementId === el.id;
                  const elPixelW = Math.max(24, elRect.w * canvasW);
                  const elPixelH = Math.max(24, elRect.h * canvasH);
                  if (!editable) {
                    const elRot = normalizeRotationDeg(el.rotationDeg ?? 0);
                    return (
                      <View
                        key={el.id}
                        pointerEvents="none"
                        style={[
                          styles.tableSlotAbs,
                          {
                            left: boardPadding + elRect.x * canvasW,
                            top: boardPadding + elRect.y * canvasH,
                            width: elPixelW,
                            height: elPixelH,
                            zIndex: 3,
                            ...(elRot
                              ? { transform: [{ rotate: `${elRot}deg` }] }
                              : {}),
                          },
                        ]}>
                        <FloorElementVisual
                          element={el}
                          width={elPixelW}
                          height={elPixelH}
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
                      rotationDeg={el.rotationDeg ?? 0}
                      boardPadding={boardPadding}
                      canvasW={canvasW}
                      canvasH={canvasH}
                      snapCols={snapSteps.cols}
                      snapRows={snapSteps.rows}
                      snapEnabled={effectiveSnap}
                      editable={editable}
                      isSelected={isSel}
                      baseZIndex={4}
                      primaryColor={colors.primary}
                      onPress={() => onPressElement?.(el.id)}
                      onRotate={
                        onRotateElement ? () => onRotateElement(el.id) : undefined
                      }
                      onSetRotation={
                        onSetElementRotation
                          ? (deg) => onSetElementRotation(el.id, deg)
                          : undefined
                      }
                      onLockScroll={setScrollLocked}
                      onHoverPreview={setHoverPreview}
                      onDropAt={(cx, cy) => {
                        if (onMoveElementFree) {
                          onMoveElementFree(el.id, cx, cy);
                        } else {
                          onMoveElement?.(
                            el.id,
                            Math.round(cx * gridCols),
                            Math.round(cy * gridRows)
                          );
                        }
                      }}
                      onResizeAt={(cw, ch) => {
                        if (onResizeElementFree) {
                          onResizeElementFree(el.id, cw, ch);
                        } else {
                          onResizeElement?.(
                            el.id,
                            Math.max(1, Math.round(cw * gridCols)),
                            Math.max(1, Math.round(ch * gridRows))
                          );
                        }
                      }}
                      renderContent={({ width, height, liveRotationDeg }) => (
                        <FloorElementVisual
                          element={
                            liveRotationDeg !== null
                              ? { ...el, rotationDeg: liveRotationDeg }
                              : el
                          }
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
                      rotationDeg={tbl.rotationDeg ?? 0}
                      boardPadding={boardPadding}
                      canvasW={canvasW}
                      canvasH={canvasH}
                      snapCols={snapSteps.cols}
                      snapRows={snapSteps.rows}
                      snapEnabled={effectiveSnap}
                      editable={editable}
                      isSelected={isSel}
                      baseZIndex={12}
                      primaryColor={colors.primary}
                      onPress={() => onPressTable?.(tbl.id)}
                      onRotate={
                        onRotateTable ? () => onRotateTable(tbl.id) : undefined
                      }
                      onSetRotation={
                        onSetTableRotation
                          ? (deg) => onSetTableRotation(tbl.id, deg)
                          : undefined
                      }
                      onLockScroll={setScrollLocked}
                      onHoverPreview={setHoverPreview}
                      onDropAt={(cx, cy) => {
                        if (onMoveTableFree) {
                          onMoveTableFree(tbl.id, cx, cy);
                        } else {
                          onMoveTable?.(
                            tbl.id,
                            Math.round(cx * gridCols),
                            Math.round(cy * gridRows)
                          );
                        }
                      }}
                      onResizeAt={(cw, ch) => {
                        if (onResizeTableFree) {
                          onResizeTableFree(tbl.id, cw, ch);
                        } else {
                          onResizeTable?.(
                            tbl.id,
                            Math.max(1, Math.round(cw * gridCols)),
                            Math.max(1, Math.round(ch * gridRows))
                          );
                        }
                      }}
                      renderContent={({
                        width,
                        height,
                        isDragging,
                        liveRotationDeg,
                      }) => (
                        <TableShapeSvg
                          table={tbl}
                          width={width}
                          height={height}
                          status={statusByTableId?.get(tbl.id)}
                          showChairs={showChairs}
                          showZoneAndCapacity={showZoneAndCapacity}
                          isSelected={isSel}
                          isDragging={isDragging}
                          overPhoto={hasPhoto}
                          overlayOpacity={resolvedTableOverlayOpacity}
                          rotationOverrideDeg={liveRotationDeg ?? undefined}
                          parentRotated
                          baseHeight={rect.h * baseCanvas.height}
                          isDarkSurface={resolvedSurfaceDark}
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
              bottom: 12 + zoomBarBottomOffset,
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
  outerEdgeToEdge: {
    borderRadius: 0,
    borderWidth: 0,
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
  canvasSurface: {
    position: 'absolute',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  canvasSurfaceFlush: {
    borderRadius: 0,
    borderWidth: 0,
  },
  bgImageLayer: {
    position: 'absolute',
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
  selectionFrame: {
    position: 'absolute',
    top: -2,
    right: -2,
    bottom: -2,
    left: -2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 10,
  },
  liveAngleBadge: {
    position: 'absolute',
    top: -32,
    alignSelf: 'center',
    backgroundColor: '#0F172A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    zIndex: 70,
  },
  liveAngleBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  rotateHandleWrap: {
    position: 'absolute',
    right: -16,
    top: -16,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 62,
  },
  rotateHandleDot: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  resizeHandleWrap: {
    position: 'absolute',
    right: -16,
    bottom: -16,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
  },
  resizeHandleDot: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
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
