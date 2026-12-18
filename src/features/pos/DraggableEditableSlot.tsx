import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface SlotDragConfig {
  slotIndex: number;
  cols: number;
  rows: number;
  gap: number;
  onDragStart: (slotIndex: number) => void;
  onHoverSlot: (targetSlotIndex: number | null) => void;
  onDropSwap: (fromSlotIndex: number, toSlotIndex: number) => void;
  onDragEnd: () => void;
}

interface DraggableEditableSlotProps extends Omit<SlotDragConfig, 'gap'> {
  gap?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const slotConfigRegistry = new Map<symbol, SlotDragConfig>();
const slotSizeRegistry = new Map<symbol, { width: number; height: number }>();

function computeTargetSlot(id: symbol, dx: number, dy: number): number {
  const cfg = slotConfigRegistry.get(id);
  const size = slotSizeRegistry.get(id) ?? { width: 110, height: 102 };
  if (!cfg) return 0;
  const stepX = Math.max(40, size.width + cfg.gap);
  const stepY = Math.max(40, size.height + cfg.gap);
  const baseRow = Math.floor(cfg.slotIndex / cfg.cols);
  const baseCol = cfg.slotIndex % cfg.cols;
  const nextCol = Math.max(0, Math.min(cfg.cols - 1, baseCol + Math.round(dx / stepX)));
  const nextRow = Math.max(0, Math.min(cfg.rows - 1, baseRow + Math.round(dy / stepY)));
  return nextRow * cfg.cols + nextCol;
}

function createSlotDragSession(setIsDragging: (dragging: boolean) => void) {
  const id = Symbol('editable-slot');
  const pan = new Animated.ValueXY({ x: 0, y: 0 });
  const scale = new Animated.Value(1);

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_evt, gesture) =>
      Math.hypot(gesture.dx, gesture.dy) > 8,
    onMoveShouldSetPanResponderCapture: (_evt, gesture) =>
      Math.hypot(gesture.dx, gesture.dy) > 10,
    onPanResponderGrant: () => {
      const cfg = slotConfigRegistry.get(id);
      if (!cfg) return;
      setIsDragging(true);
      cfg.onDragStart(cfg.slotIndex);
      Animated.spring(scale, {
        toValue: 1.05,
        useNativeDriver: false,
        friction: 7,
      }).start();
    },
    onPanResponderMove: (_evt, gesture) => {
      const cfg = slotConfigRegistry.get(id);
      if (!cfg) return;
      pan.setValue({ x: gesture.dx, y: gesture.dy });
      const target = computeTargetSlot(id, gesture.dx, gesture.dy);
      cfg.onHoverSlot(target === cfg.slotIndex ? null : target);
    },
    onPanResponderRelease: (_evt, gesture) => {
      const cfg = slotConfigRegistry.get(id);
      const from = cfg?.slotIndex ?? 0;
      const target = computeTargetSlot(id, gesture.dx, gesture.dy);
      pan.setValue({ x: 0, y: 0 });
      scale.setValue(1);
      setIsDragging(false);
      cfg?.onHoverSlot(null);
      cfg?.onDragEnd();
      if (cfg && target !== from) {
        cfg.onDropSwap(from, target);
      }
    },
    onPanResponderTerminate: () => {
      const cfg = slotConfigRegistry.get(id);
      Animated.parallel([
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: false }),
      ]).start();
      setIsDragging(false);
      cfg?.onHoverSlot(null);
      cfg?.onDragEnd();
    },
  });

  return { id, pan, scale, panHandlers: responder.panHandlers };
}

/**
 * Wraps an editable POS board tile with smooth PanResponder drag-and-drop.
 * Short taps (<= 8px) pass through to children so tap-to-swap and the clear (X) badge still work.
 */
export function DraggableEditableSlot({
  slotIndex,
  cols,
  rows,
  gap = 10,
  style,
  onDragStart,
  onHoverSlot,
  onDropSwap,
  onDragEnd,
  children,
}: DraggableEditableSlotProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [session] = useState(() => createSlotDragSession(setIsDragging));

  useEffect(() => {
    slotConfigRegistry.set(session.id, {
      slotIndex,
      cols,
      rows,
      gap,
      onDragStart,
      onHoverSlot,
      onDropSwap,
      onDragEnd,
    });
  }, [session.id, slotIndex, cols, rows, gap, onDragStart, onHoverSlot, onDropSwap, onDragEnd]);

  useEffect(() => {
    return () => {
      slotConfigRegistry.delete(session.id);
      slotSizeRegistry.delete(session.id);
    };
  }, [session.id]);

  const handleLayout = (evt: LayoutChangeEvent) => {
    const { width, height } = evt.nativeEvent.layout;
    if (width > 20 && height > 20) {
      slotSizeRegistry.set(session.id, { width, height });
    }
  };

  return (
    <Animated.View
      onLayout={handleLayout}
      {...session.panHandlers}
      style={[
        style,
        isDragging && styles.dragging,
        {
          transform: [
            { translateX: session.pan.x },
            { translateY: session.pan.y },
            { scale: session.scale },
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dragging: {
    zIndex: 100,
    elevation: 12,
    opacity: 0.94,
  },
});
