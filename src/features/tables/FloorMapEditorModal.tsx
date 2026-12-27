import { Image } from 'expo-image';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Image as ImageIcon,
  Magnet,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';
import {
  clampBackgroundOpacity,
  clampCanvasAspectRatio,
  clampTableOverlayOpacity,
  DEFAULT_BACKGROUND_OPACITY,
  DEFAULT_TABLE_OVERLAY_OPACITY,
  FLOOR_ASPECT_RATIO_PRESETS,
  FLOOR_BACKGROUND_COLOR_PRESETS,
  FLOOR_BACKGROUND_OPACITY_PRESETS,
  FLOOR_TABLE_OVERLAY_OPACITY_PRESETS,
  normalizeBackgroundFit,
  normalizeRotationDeg,
  normalizeTableShape,
  resolveRoomAspectRatio,
  resolveTableCanvasRects,
  TABLE_COLOR_PRESETS,
  type FloorBackgroundFit,
  type FloorCanvasExpandDirection,
  type FloorElementType,
  type FloorRoom,
} from '@/domain/tables/floorMap';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { pickImageWithDimensionsAsDataUri } from '@/utils/imagePicker';
import { ColorPickerControl } from './ColorPickerControl';
import { FloorMapView } from './FloorMapView';

const TABLE_SIZE_PRESETS: {
  id: string;
  label: string;
  baseH: number;
  ratio: number;
}[] = [
  { id: 'SM', label: 'Chica', baseH: 0.12, ratio: 1 },
  { id: 'MD', label: 'Normal', baseH: 0.17, ratio: 1 },
  { id: 'WIDE', label: 'Ancha', baseH: 0.16, ratio: 1.85 },
  { id: 'LONG', label: 'Larga', baseH: 0.16, ratio: 2.7 },
  { id: 'TALL', label: 'Vertical', baseH: 0.3, ratio: 0.54 },
  { id: 'LG', label: 'Grande', baseH: 0.28, ratio: 1 },
];

const SHAPE_PRESETS: { id: TableShape; label: string }[] = [
  { id: 'SQUARE', label: 'Cuadrada' },
  { id: 'RECTANGLE', label: 'Rect.' },
  { id: 'ROUND', label: 'Redonda' },
  { id: 'OVAL', label: 'Óvalo' },
];

const ELEMENT_TYPE_LABELS: Record<FloorElementType, string> = {
  WALL: 'Pared',
  BAR: 'Barra',
  DOOR: 'Puerta',
  STAIRS: 'Escaleras',
  PILLAR: 'Pilar',
};

const WALL_SIZE_PRESETS: { w: number; h: number; label: string }[] = [
  { w: 0.25, h: 0.06, label: 'Horizontal' },
  { w: 0.5, h: 0.06, label: 'Larga H' },
  { w: 0.06, h: 0.3, label: 'Vertical' },
  { w: 0.06, h: 0.55, label: 'Larga V' },
];

export interface DeleteRoomOptions {
  mode?: 'MOVE_TABLES' | 'DELETE_TABLES';
  targetRoomId?: string;
}

interface ConfirmDialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  buttons: ConfirmDialogButton[];
}

interface FloorMapEditorModalProps {
  visible: boolean;
  rooms: readonly FloorRoom[];
  tables: readonly SeedDiningTable[];
  showChairs: boolean;
  initialEditMode?: boolean;
  initialRoomId?: string | null;
  initialSelectedTableId?: string | null;
  onClose: () => void;
  onToggleChairs: (next: boolean) => void;
  onAddRoom: (name: string) => FloorRoom | null;
  onRenameRoom: (roomId: string, name: string) => void;
  onUpdateRoomAppearance: (
    roomId: string,
    patch: {
      backgroundColor?: string | null;
      backgroundImageUri?: string | null;
      backgroundOpacity?: number;
      tableOverlayOpacity?: number;
      backgroundFit?: FloorBackgroundFit;
      canvasAspectRatio?: number;
    }
  ) => void;
  onExpandRoomCanvas: (
    roomId: string,
    direction: FloorCanvasExpandDirection
  ) => boolean;
  onDeleteRoom: (roomId: string, options?: DeleteRoomOptions) => void;
  onDeleteTable: (tableId: string) => void;
  onMoveTable: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable: (tableId: string, spanW: number, spanH: number) => void;
  onRotateTable: (tableId: string) => void;
  onMoveTableFree: (
    tableId: string,
    canvasX: number,
    canvasY: number,
    options?: { snap?: boolean }
  ) => void;
  onResizeTableFree: (
    tableId: string,
    canvasW: number,
    canvasH: number,
    options?: { snap?: boolean }
  ) => void;
  onRotateTableFree: (tableId: string) => void;
  onSetTableRotation: (tableId: string, rotationDeg: number) => void;
  onDuplicateTable?: (tableId: string) => string | null;
  onCreateTableDirect?: (roomId: string) => string | null;
  onUpdateTableQuick: (
    tableId: string,
    patch: {
      name: string;
      zone?: string;
      roomId?: string;
      capacity?: number;
      shape?: TableShape;
      spanW?: number;
      spanH?: number;
      color?: string;
    }
  ) => void;
  onAddElement: (roomId: string, type: FloorElementType) => string | null;
  onDuplicateElement?: (roomId: string, elementId: string) => string | null;
  onUpdateElement: (
    roomId: string,
    elementId: string,
    patch: { label?: string }
  ) => void;
  onMoveElement: (roomId: string, elementId: string, x: number, y: number) => void;
  onResizeElement: (
    roomId: string,
    elementId: string,
    spanW: number,
    spanH: number
  ) => void;
  onRotateElement: (roomId: string, elementId: string) => void;
  onMoveElementFree: (
    roomId: string,
    elementId: string,
    canvasX: number,
    canvasY: number,
    options?: { snap?: boolean }
  ) => void;
  onResizeElementFree: (
    roomId: string,
    elementId: string,
    canvasW: number,
    canvasH: number,
    options?: { snap?: boolean }
  ) => void;
  onRotateElementFree: (roomId: string, elementId: string) => void;
  onSetElementRotation: (
    roomId: string,
    elementId: string,
    rotationDeg: number
  ) => void;
  onDeleteElement: (roomId: string, elementId: string) => void;
  onOpenNewTable: (roomId: string) => void;
  onOpenEditTable?: (tableId: string) => void;
  onToast: (message: string) => void;
}

export function FloorMapEditorModal({
  visible,
  rooms,
  tables,
  showChairs,
  initialEditMode = false,
  initialRoomId = null,
  initialSelectedTableId = null,
  onClose,
  onToggleChairs,
  onAddRoom,
  onRenameRoom,
  onUpdateRoomAppearance,
  onExpandRoomCanvas,
  onDeleteRoom,
  onDeleteTable,
  onMoveTableFree,
  onResizeTableFree,
  onRotateTableFree,
  onSetTableRotation,
  onDuplicateTable,
  onCreateTableDirect,
  onUpdateTableQuick,
  onDuplicateElement,
  onUpdateElement,
  onMoveElementFree,
  onResizeElementFree,
  onRotateElementFree,
  onSetElementRotation,
  onDeleteElement,
  onOpenNewTable,
  onToast,
}: FloorMapEditorModalProps) {
  const { colors } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const isTablet = windowWidth >= 820;
  const [editMode, setEditMode] = useState(initialEditMode);
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);
  const [backgroundSheetOpen, setBackgroundSheetOpen] = useState(false);
  const [stylePopoverOpen, setStylePopoverOpen] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);
  const [draftBgColor, setDraftBgColor] = useState<string | null>(null);
  const [draftBgImageUri, setDraftBgImageUri] = useState<string | null>(null);
  const [draftBgOpacity, setDraftBgOpacity] = useState<number>(
    DEFAULT_BACKGROUND_OPACITY
  );
  const [draftTableOverlayOpacity, setDraftTableOverlayOpacity] =
    useState<number>(DEFAULT_TABLE_OVERLAY_OPACITY);
  const [draftBgFit, setDraftBgFit] = useState<FloorBackgroundFit>('CONTAIN');
  const [draftAspectRatio, setDraftAspectRatio] = useState<number>(1.2);
  const [draftPhotoNaturalRatio, setDraftPhotoNaturalRatio] = useState<
    number | null
  >(null);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    () => initialRoomId ?? rooms[0]?.id ?? ''
  );
  const [snapToGrid, setSnapToGrid] = useState<boolean>(() => {
    const startRoom = rooms.find((r) => r.id === (initialRoomId ?? rooms[0]?.id));
    return !startRoom?.backgroundImageUri;
  });
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [tableNameEdit, setTableNameEdit] = useState<{
    tableId: string;
    value: string;
  } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(
    null
  );
  const [roomFormMode, setRoomFormMode] = useState<'ADD' | 'RENAME' | null>(null);
  const [roomFormTargetId, setRoomFormTargetId] = useState<string | null>(null);
  const [roomNameInput, setRoomNameInput] = useState('');
  const [localToast, setLocalToast] = useState<string | null>(null);

  const wasVisibleRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = (message: string) => {
    onToast(message);
    setLocalToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setLocalToast(null), 2400);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      const preselected = initialSelectedTableId
        ? tables.find((t) => t.id === initialSelectedTableId) ?? null
        : null;
      const targetId =
        preselected?.roomId ?? initialRoomId ?? rooms[0]?.id ?? '';
      const targetRoom = rooms.find((r) => r.id === targetId) ?? rooms[0];
      setEditMode(Boolean(preselected) || initialEditMode);
      setActiveRoomId(targetId);
      setSnapToGrid(!targetRoom?.backgroundImageUri);
      setRoomPickerOpen(false);
      setBackgroundSheetOpen(false);
      setStylePopoverOpen(Boolean(preselected));
      setSelectedTableId(preselected?.id ?? null);
      setTableNameEdit(null);
      setSelectedElementId(null);
      setConfirmDialog(null);
      setRoomFormMode(null);
      setRoomFormTargetId(null);
      setRoomNameInput('');
      setLocalToast(null);
    }
    wasVisibleRef.current = visible;
  }, [visible, initialEditMode, initialRoomId, initialSelectedTableId, rooms, tables]);

  if (!visible) return null;

  const activeRoom =
    rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;

  if (!activeRoom) return null;

  const roomTables = tables.filter((t) => t.roomId === activeRoom.id);
  const roomAspectRatio = resolveRoomAspectRatio(activeRoom);
  const roomHasBackground = Boolean(
    activeRoom.backgroundImageUri || activeRoom.backgroundColor
  );
  const selectedTable =
    editMode && selectedTableId
      ? (roomTables.find((t) => t.id === selectedTableId) ?? null)
      : null;
  const selectedElement =
    editMode && selectedElementId
      ? (activeRoom.elements.find((e) => e.id === selectedElementId) ?? null)
      : null;

  const selectedTableRect = selectedTable
    ? (resolveTableCanvasRects(roomTables, activeRoom).find(
        (r) => r.itemId === selectedTable.id
      ) ?? null)
    : null;
  const currentShape = selectedTable
    ? normalizeTableShape(selectedTable.shape)
    : 'SQUARE';
  const currentColor = selectedTable?.color ?? TABLE_COLOR_PRESETS[0];
  const currentTableRotation = normalizeRotationDeg(
    selectedTable?.rotationDeg ?? 0
  );
  const currentElementRotation = normalizeRotationDeg(
    selectedElement?.rotationDeg ?? 0
  );

  const openBackgroundSheet = () => {
    setRoomPickerOpen(false);
    setStylePopoverOpen(false);
    setDraftBgColor(activeRoom.backgroundColor ?? null);
    setDraftBgImageUri(activeRoom.backgroundImageUri ?? null);
    setDraftBgOpacity(clampBackgroundOpacity(activeRoom.backgroundOpacity));
    setDraftTableOverlayOpacity(
      clampTableOverlayOpacity(activeRoom.tableOverlayOpacity)
    );
    setDraftBgFit(normalizeBackgroundFit(activeRoom.backgroundFit));
    setDraftAspectRatio(resolveRoomAspectRatio(activeRoom));
    setDraftPhotoNaturalRatio(
      activeRoom.backgroundImageUri ? resolveRoomAspectRatio(activeRoom) : null
    );
    setBackgroundSheetOpen(true);
  };

  const handlePickBackgroundImage = async () => {
    if (pickingImage) return;
    setPickingImage(true);
    try {
      const picked = await pickImageWithDimensionsAsDataUri(null, {
        allowsEditing: false,
        quality: 0.55,
        dialogTitle: 'Imagen de fondo del croquis',
      });
      if (!picked) return;
      const nextRatio =
        picked.width > 0 && picked.height > 0
          ? clampCanvasAspectRatio(picked.width / picked.height)
          : draftAspectRatio;
      setDraftBgImageUri(picked.dataUri);
      setDraftBgFit('CONTAIN');
      setDraftAspectRatio(nextRatio);
      setDraftPhotoNaturalRatio(nextRatio);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'No se pudo cargar la imagen.'
      );
    } finally {
      setPickingImage(false);
    }
  };

  const handleSaveBackgroundSheet = () => {
    const addedPhotoNow =
      Boolean(draftBgImageUri) && !activeRoom.backgroundImageUri;
    onUpdateRoomAppearance(activeRoom.id, {
      backgroundColor: draftBgColor,
      backgroundImageUri: draftBgImageUri,
      backgroundOpacity: draftBgOpacity,
      tableOverlayOpacity: draftTableOverlayOpacity,
      backgroundFit: draftBgFit,
      canvasAspectRatio: draftAspectRatio,
    });
    if (addedPhotoNow) {
      setSnapToGrid(false);
    }
    setBackgroundSheetOpen(false);
    notify(
      draftBgImageUri
        ? 'Fondo guardado · arrastra o gira las mesas encima'
        : 'Fondo guardado'
    );
  };

  const handleAddTableInCanvas = () => {
    setRoomPickerOpen(false);
    setBackgroundSheetOpen(false);
    if (onCreateTableDirect) {
      const createdId = onCreateTableDirect(activeRoom.id);
      if (createdId) {
        setEditMode(true);
        setSelectedElementId(null);
        setSelectedTableId(createdId);
        setStylePopoverOpen(true);
        notify('Mesa agregada · arrástrala o edítala aquí');
      }
      return;
    }
    setStylePopoverOpen(false);
    onOpenNewTable(activeRoom.id);
  };

  const handleScaleSelectedTable = (factor: number) => {
    if (!selectedTable || !selectedTableRect) return;
    onResizeTableFree(
      selectedTable.id,
      selectedTableRect.w * factor,
      selectedTableRect.h * factor,
      { snap: false }
    );
  };

  const closeRoomPicker = () => {
    setRoomPickerOpen(false);
    setRoomFormMode(null);
    setRoomFormTargetId(null);
    setRoomNameInput('');
  };

  const handleSubmitRoomForm = () => {
    const clean = roomNameInput.trim();
    if (!clean) {
      notify('Escribe el nombre de la sala.');
      return;
    }
    if (roomFormMode === 'ADD') {
      const created = onAddRoom(clean);
      if (created) {
        setActiveRoomId(created.id);
        setSelectedTableId(null);
        setSelectedElementId(null);
        notify(`Sala "${created.name}" creada`);
        closeRoomPicker();
      }
      return;
    }
    if (roomFormMode === 'RENAME' && roomFormTargetId) {
      onRenameRoom(roomFormTargetId, clean);
      notify('Sala renombrada');
      setRoomFormMode(null);
      setRoomFormTargetId(null);
      setRoomNameInput('');
    }
  };

  const handleConfirmDeleteRoom = (
    targetRoom: FloorRoom,
    options?: DeleteRoomOptions
  ) => {
    try {
      onDeleteRoom(targetRoom.id, options);
      if (targetRoom.id === activeRoom.id) {
        const nextRoom = rooms.find((r) => r.id !== targetRoom.id);
        if (nextRoom) setActiveRoomId(nextRoom.id);
      }
      setSelectedTableId(null);
      setSelectedElementId(null);
      notify(
        options?.mode === 'MOVE_TABLES'
          ? 'Mesas movidas y sala eliminada'
          : 'Sala eliminada'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo eliminar la sala.');
    }
  };

  const promptDeleteRoom = (targetRoom: FloorRoom) => {
    const count = tables.filter((t) => t.roomId === targetRoom.id).length;
    const fallbackRoom = rooms.find((r) => r.id !== targetRoom.id) ?? null;

    if (count === 0) {
      setConfirmDialog({
        title: `¿Eliminar sala «${targetRoom.name}»?`,
        message: 'Esta sala no tiene mesas asignadas.',
        buttons: [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Eliminar sala',
            style: 'destructive',
            onPress: () => handleConfirmDeleteRoom(targetRoom),
          },
        ],
      });
      return;
    }

    const buttons: ConfirmDialogButton[] = [];
    if (fallbackRoom) {
      buttons.push({
        text: `Mover mesas a «${fallbackRoom.name}» y eliminar`,
        style: 'default',
        onPress: () =>
          handleConfirmDeleteRoom(targetRoom, {
            mode: 'MOVE_TABLES',
            targetRoomId: fallbackRoom.id,
          }),
      });
    }
    buttons.push({
      text: `Eliminar sala y sus ${count} ${count === 1 ? 'mesa' : 'mesas'}`,
      style: 'destructive',
      onPress: () =>
        handleConfirmDeleteRoom(targetRoom, { mode: 'DELETE_TABLES' }),
    });
    buttons.push({ text: 'Cancelar', style: 'cancel' });

    setConfirmDialog({
      title: `Eliminar sala «${targetRoom.name}»`,
      message: `Esta sala tiene ${count} ${count === 1 ? 'mesa' : 'mesas'}. Elige cómo deseas continuar.`,
      buttons,
    });
  };

  const promptDeleteTable = (target: SeedDiningTable) => {
    setConfirmDialog({
      title: `¿Eliminar «${target.name}»?`,
      message: 'Se quitará la mesa del croquis de esta sala.',
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            try {
              onDeleteTable(target.id);
              setStylePopoverOpen(false);
              setSelectedTableId(null);
              notify('Mesa eliminada');
            } catch (err) {
              notify(
                err instanceof Error
                  ? err.message
                  : 'No se pudo eliminar la mesa.'
              );
            }
          },
        },
      ],
    });
  };

  const promptDeleteElement = (elementId: string, label: string) => {
    setConfirmDialog({
      title: `¿Eliminar «${label}»?`,
      message: 'Se quitará este elemento del croquis.',
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            setStylePopoverOpen(false);
            onDeleteElement(activeRoom.id, elementId);
            setSelectedElementId(null);
            notify('Elemento eliminado');
          },
        },
      ],
    });
  };

  const promptRemoveBackgroundImage = () => {
    setConfirmDialog({
      title: '¿Quitar imagen de fondo?',
      message: 'Se quitará la foto de esta sala al guardar el fondo.',
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Quitar imagen',
          style: 'destructive',
          onPress: () => {
            setDraftBgImageUri(null);
            setDraftPhotoNaturalRatio(null);
          },
        },
      ],
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (confirmDialog) {
          setConfirmDialog(null);
        } else if (backgroundSheetOpen) {
          setBackgroundSheetOpen(false);
        } else if (roomPickerOpen) {
          closeRoomPicker();
        } else {
          onClose();
        }
      }}>
      <GestureHandlerRootView style={styles.root}>
        <ModalSafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]}>
          {/* Clean 1-Row Header */}
          <View
            style={[
              styles.header,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <Pressable
              onPress={onClose}
              hitSlop={6}
              style={[styles.closeIconBtn, { backgroundColor: colors.surfaceSubtle }]}>
              <X size={18} color={colors.ink} />
            </Pressable>

            <Pressable
              onPress={() => {
                setRoomFormMode(null);
                setRoomFormTargetId(null);
                setRoomNameInput('');
                setRoomPickerOpen(true);
              }}
              style={[
                styles.salaSelectBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[styles.salaSelectText, { color: colors.ink }]}
                numberOfLines={1}>
                {activeRoom.name} ({roomTables.length})
              </Text>
              <ChevronDown size={15} color={colors.inkSecondary} />
            </Pressable>

            <View style={styles.headerRight}>
              {editMode ? (
                <>
                  <Pressable
                    onPress={() => {
                      const next = !snapToGrid;
                      setSnapToGrid(next);
                      notify(
                        next
                          ? 'Imán activado · ajuste a cuadrícula'
                          : 'Lienzo libre · posición exacta'
                      );
                    }}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={
                      snapToGrid ? 'Desactivar imán' : 'Activar imán'
                    }
                    style={[
                      styles.headerIconToggleBtn,
                      {
                        borderColor: snapToGrid
                          ? colors.primaryBorder
                          : colors.borderStrong,
                        backgroundColor: snapToGrid
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Magnet
                      size={15}
                      color={snapToGrid ? colors.primary : colors.inkSecondary}
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      if (backgroundSheetOpen) {
                        setBackgroundSheetOpen(false);
                      } else {
                        openBackgroundSheet();
                      }
                    }}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Fondo del croquis"
                    style={[
                      styles.headerIconToggleBtn,
                      {
                        borderColor:
                          backgroundSheetOpen || roomHasBackground
                            ? colors.primaryBorder
                            : colors.borderStrong,
                        backgroundColor: backgroundSheetOpen
                          ? colors.primary
                          : roomHasBackground
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                      },
                    ]}>
                    <ImageIcon
                      size={15}
                      color={
                        backgroundSheetOpen
                          ? '#FFFFFF'
                          : roomHasBackground
                            ? colors.primary
                            : colors.ink
                      }
                    />
                  </Pressable>

                  <Pressable
                    onPress={handleAddTableInCanvas}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Agregar nueva mesa"
                    style={[
                      styles.headerIconToggleBtn,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Plus size={17} color={colors.primary} strokeWidth={2.5} />
                  </Pressable>
                </>
              ) : null}

              <Pressable
                onPress={() => {
                  setEditMode((prev) => !prev);
                  setBackgroundSheetOpen(false);
                  setStylePopoverOpen(false);
                  setSelectedTableId(null);
                  setSelectedElementId(null);
                }}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={editMode ? 'Terminar edición' : 'Editar croquis'}
                style={[
                  editMode ? styles.headerDoneIconBtn : styles.modeBtn,
                  {
                    backgroundColor: editMode ? colors.primary : colors.surfaceSubtle,
                    borderColor: editMode ? colors.primary : colors.borderStrong,
                  },
                ]}>
                {editMode ? (
                  <Check size={17} color="#FFFFFF" strokeWidth={2.8} />
                ) : (
                  <>
                    <Pencil size={14} color={colors.ink} />
                    <Text style={[styles.modeBtnText, { color: colors.ink }]}>
                      Editar
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>

          {/* Full-screen Map Canvas (NEVER resizes when selecting a table) */}
          <View style={styles.canvasWrap}>
            <FloorMapView
              key={activeRoom.id}
              tables={roomTables}
              elements={activeRoom.elements}
              gridCols={activeRoom.cols}
              gridRows={activeRoom.rows}
              backgroundColor={activeRoom.backgroundColor}
              backgroundImageUri={activeRoom.backgroundImageUri}
              backgroundOpacity={activeRoom.backgroundOpacity}
              tableOverlayOpacity={activeRoom.tableOverlayOpacity}
              backgroundFit={activeRoom.backgroundFit}
              canvasAspectRatio={activeRoom.canvasAspectRatio}
              snapToGrid={snapToGrid}
              editable={editMode}
              fillHeight
              showZoomControls
              zoomBarBottomOffset={
                !isTablet && editMode && (selectedTable || selectedElement)
                  ? 68
                  : 0
              }
              showChairs={showChairs}
              showZoneAndCapacity
              selectedTableId={selectedTableId}
              selectedElementId={selectedElementId}
              onPressCanvas={() => {
                setSelectedTableId(null);
                setSelectedElementId(null);
                setStylePopoverOpen(false);
              }}
              onMoveTableFree={(tableId, cx, cy) =>
                onMoveTableFree(tableId, cx, cy, { snap: snapToGrid })
              }
              onResizeTableFree={(tableId, cw, ch) =>
                onResizeTableFree(tableId, cw, ch, { snap: snapToGrid })
              }
              onRotateTable={onRotateTableFree}
              onSetTableRotation={onSetTableRotation}
              onMoveElementFree={(elId, cx, cy) =>
                onMoveElementFree(activeRoom.id, elId, cx, cy, {
                  snap: snapToGrid,
                })
              }
              onResizeElementFree={(elId, cw, ch) =>
                onResizeElementFree(activeRoom.id, elId, cw, ch, {
                  snap: snapToGrid,
                })
              }
              onRotateElement={(elId) =>
                onRotateElementFree(activeRoom.id, elId)
              }
              onSetElementRotation={(elId, deg) =>
                onSetElementRotation(activeRoom.id, elId, deg)
              }
              onPressTable={(tableId) => {
                setBackgroundSheetOpen(false);
                if (!editMode) {
                  setEditMode(true);
                }
                setSelectedElementId(null);
                setSelectedTableId((prev) => {
                  if (prev === tableId) {
                    setStylePopoverOpen(false);
                    return null;
                  }
                  return tableId;
                });
              }}
              onPressElement={(elId) => {
                setBackgroundSheetOpen(false);
                if (!editMode) return;
                setSelectedTableId(null);
                setSelectedElementId((prev) => {
                  if (prev === elId) {
                    setStylePopoverOpen(false);
                    return null;
                  }
                  return elId;
                });
              }}
            />

            {/* Empty room state overlay */}
            {roomTables.length === 0 ? (
              <View pointerEvents="box-none" style={styles.emptyRoomOverlay}>
                <View
                  style={[
                    styles.emptyRoomCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.emptyRoomTitle, { color: colors.ink }]}>
                    {activeRoom.name} aún no tiene mesas
                  </Text>
                  <Text
                    style={[
                      styles.emptyRoomSub,
                      { color: colors.inkSecondary },
                    ]}>
                    {activeRoom.backgroundImageUri
                      ? 'Agrega tus mesas y arrástralas encima de la foto.'
                      : 'Agrega mesas o sube una foto cenital de tu local como fondo.'}
                  </Text>
                  <View style={styles.emptyRoomActions}>
                    <Pressable
                      onPress={handleAddTableInCanvas}
                      style={[
                        styles.emptyRoomPrimaryBtn,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Plus size={15} color="#FFFFFF" strokeWidth={2.5} />
                      <Text style={styles.emptyRoomPrimaryText}>
                        Nueva mesa
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setEditMode(true);
                        openBackgroundSheet();
                      }}
                      style={[
                        styles.emptyRoomSecondaryBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <ImageIcon size={14} color={colors.ink} />
                      <Text
                        style={[
                          styles.emptyRoomSecondaryText,
                          { color: colors.ink },
                        ]}>
                        {activeRoom.backgroundImageUri
                          ? 'Cambiar fondo'
                          : 'Subir fondo'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ) : null}

            {/* Single Unified Floating Inspector (side card on tablet, compact expandable bottom card on phone — zero canvas shift!) */}
            {editMode && selectedTable ? (
              <View
                pointerEvents="box-none"
                style={
                  isTablet
                    ? styles.tabletInspectorAnchor
                    : styles.floatingDockAnchor
                }>
                <View
                  style={[
                    isTablet
                      ? styles.tabletUnifiedCard
                      : styles.phoneUnifiedCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <View style={styles.unifiedDockRow}>
                    <View style={styles.floatingDockIdentity}>
                      <View
                        style={[
                          styles.dockColorDot,
                          { backgroundColor: currentColor },
                        ]}
                      />
                      <Text
                        style={[styles.inspectorTitle, { color: colors.ink }]}
                        numberOfLines={1}>
                        {selectedTable.name}
                      </Text>
                    </View>

                    <View style={styles.inspectorHeaderActions}>
                      {!isTablet ? (
                        <Pressable
                          onPress={() => setStylePopoverOpen((p) => !p)}
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityLabel="Editar mesa"
                          style={[
                            styles.dockStyleBtn,
                            {
                              borderColor: stylePopoverOpen
                                ? colors.primary
                                : colors.primaryBorder,
                              backgroundColor: stylePopoverOpen
                                ? colors.primary
                                : colors.primarySoft,
                            },
                          ]}>
                          <Pencil
                            size={13}
                            color={
                              stylePopoverOpen ? '#FFFFFF' : colors.primary
                            }
                          />
                          <Text
                            style={[
                              styles.dockStyleBtnText,
                              {
                                color: stylePopoverOpen
                                  ? '#FFFFFF'
                                  : colors.primary,
                              },
                            ]}>
                            {stylePopoverOpen ? 'Listo' : 'Editar'}
                          </Text>
                        </Pressable>
                      ) : null}

                      {onDuplicateTable ? (
                        <Pressable
                          onPress={() => {
                            const createdId = onDuplicateTable(
                              selectedTable.id
                            );
                            if (createdId) {
                              setSelectedElementId(null);
                              setSelectedTableId(createdId);
                              notify('Mesa duplicada');
                            }
                          }}
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityLabel="Duplicar"
                          style={[
                            styles.inspectorIconBtn,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surfaceSubtle,
                            },
                          ]}>
                          <Copy size={14} color={colors.ink} />
                        </Pressable>
                      ) : null}

                      <Pressable
                        onPress={() => promptDeleteTable(selectedTable)}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel="Eliminar"
                        style={[
                          styles.inspectorIconBtn,
                          {
                            borderColor: colors.dangerBorder,
                            backgroundColor: colors.dangerSoft,
                          },
                        ]}>
                        <Trash2 size={14} color={colors.danger} />
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setStylePopoverOpen(false);
                          setSelectedTableId(null);
                        }}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="Cerrar"
                        style={[
                          styles.deselectBtn,
                          { backgroundColor: colors.surfaceSubtle },
                        ]}>
                        <X size={15} color={colors.inkSecondary} />
                      </Pressable>
                    </View>
                  </View>

                    {isTablet || stylePopoverOpen ? (
                      <ScrollView
                        style={styles.unifiedStyleScroll}
                        contentContainerStyle={styles.unifiedStyleBody}
                        keyboardShouldPersistTaps="handled">
                        <View
                          style={[
                            styles.sheetHairline,
                            { backgroundColor: colors.border },
                          ]}
                        />

                        {/* Inline Name Edit (directly on the floor map) */}
                        <View style={styles.inspectorSectionRow}>
                          <Text
                            style={[
                              styles.sectionRowLabel,
                              { color: colors.inkMuted },
                            ]}>
                            Nombre
                          </Text>
                          <TextInput
                            value={
                              tableNameEdit?.tableId === selectedTable.id
                                ? tableNameEdit.value
                                : selectedTable.name
                            }
                            onChangeText={(txt) => {
                              setTableNameEdit({
                                tableId: selectedTable.id,
                                value: txt,
                              });
                              const trimmed = txt.trim();
                              if (trimmed) {
                                onUpdateTableQuick(selectedTable.id, {
                                  name: trimmed,
                                });
                              }
                            }}
                            onBlur={() => {
                              setTableNameEdit(null);
                            }}
                            placeholder="Ej. Mesa 1"
                            placeholderTextColor={colors.inkMuted}
                            returnKeyType="done"
                            style={[
                              styles.elLabelInput,
                              {
                                flex: 1,
                                borderColor: colors.borderStrong,
                                backgroundColor: colors.surfaceSubtle,
                                color: colors.ink,
                              },
                            ]}
                          />
                        </View>

                        {/* Inline Capacity / Sillas */}
                        <View style={styles.inspectorSectionRow}>
                          <Text
                            style={[
                              styles.sectionRowLabel,
                              { color: colors.inkMuted },
                            ]}>
                            Sillas
                          </Text>
                          <View style={styles.inspectorWrapGroup}>
                            <Pressable
                              onPress={() =>
                                onUpdateTableQuick(selectedTable.id, {
                                  name: selectedTable.name,
                                  capacity: Math.max(1, selectedTable.capacity - 1),
                                })
                              }
                              style={[
                                styles.fineStepBtn,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                },
                              ]}>
                              <Minus size={14} color={colors.ink} />
                            </Pressable>
                            <View
                              style={[
                                styles.angleReadoutPill,
                                {
                                  backgroundColor: colors.primarySoft,
                                  borderColor: colors.primaryBorder,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.angleReadoutText,
                                  { color: colors.primary },
                                ]}>
                                {selectedTable.capacity}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() =>
                                onUpdateTableQuick(selectedTable.id, {
                                  name: selectedTable.name,
                                  capacity: Math.min(24, selectedTable.capacity + 1),
                                })
                              }
                              style={[
                                styles.fineStepBtn,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                },
                              ]}>
                              <Plus size={14} color={colors.ink} />
                            </Pressable>
                            {[2, 4, 6, 8].map((cap) => {
                              const active = selectedTable.capacity === cap;
                              return (
                                <Pressable
                                  key={cap}
                                  onPress={() =>
                                    onUpdateTableQuick(selectedTable.id, {
                                      name: selectedTable.name,
                                      capacity: cap,
                                    })
                                  }
                                  style={[
                                    styles.inspectorChip,
                                    {
                                      borderColor: active
                                        ? colors.primary
                                        : colors.borderStrong,
                                      backgroundColor: active
                                        ? colors.primary
                                        : colors.surfaceSubtle,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.inspectorChipText,
                                      {
                                        color: active ? '#FFFFFF' : colors.ink,
                                      },
                                    ]}>
                                    {cap}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>

                        {/* Inline Room Switcher when multiple rooms exist */}
                        {rooms.length > 1 ? (
                          <View style={styles.inspectorSectionRow}>
                            <Text
                              style={[
                                styles.sectionRowLabel,
                                { color: colors.inkMuted },
                              ]}>
                              Sala
                            </Text>
                            <View style={styles.inspectorWrapGroup}>
                              {rooms.map((rm) => {
                                const active = selectedTable.roomId === rm.id;
                                return (
                                  <Pressable
                                    key={rm.id}
                                    onPress={() => {
                                      if (active) return;
                                      onUpdateTableQuick(selectedTable.id, {
                                        name: selectedTable.name,
                                        roomId: rm.id,
                                        zone: rm.name,
                                      });
                                      setActiveRoomId(rm.id);
                                      notify(`Movida a «${rm.name}»`);
                                    }}
                                    style={[
                                      styles.inspectorChip,
                                      {
                                        borderColor: active
                                          ? colors.primary
                                          : colors.borderStrong,
                                        backgroundColor: active
                                          ? colors.primarySoft
                                          : colors.surfaceSubtle,
                                      },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.inspectorChipText,
                                        {
                                          color: active
                                            ? colors.primary
                                            : colors.ink,
                                        },
                                      ]}>
                                      {rm.name}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                        ) : null}

                        <View style={styles.inspectorSectionRow}>
                          <Text
                            style={[
                              styles.sectionRowLabel,
                              { color: colors.inkMuted },
                            ]}>
                            Escala
                          </Text>
                          <View style={styles.inspectorWrapGroup}>
                            <Pressable
                              onPress={() => handleScaleSelectedTable(0.86)}
                              style={[
                                styles.fineStepBtn,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                },
                              ]}>
                              <Minus size={14} color={colors.ink} />
                            </Pressable>
                            <Pressable
                              onPress={() => handleScaleSelectedTable(1.16)}
                              style={[
                                styles.fineStepBtn,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                },
                              ]}>
                              <Plus size={14} color={colors.ink} />
                            </Pressable>
                            {TABLE_SIZE_PRESETS.map((preset) => {
                              const targetH = preset.baseH;
                              const targetW = Math.min(
                                0.68,
                                Math.max(
                                  0.05,
                                  (preset.baseH * preset.ratio) /
                                    roomAspectRatio
                                )
                              );
                              const active = selectedTableRect
                                ? Math.abs(selectedTableRect.w - targetW) <
                                    0.022 &&
                                  Math.abs(selectedTableRect.h - targetH) <
                                    0.022
                                : false;
                              return (
                                <Pressable
                                  key={preset.id}
                                  onPress={() =>
                                    onResizeTableFree(
                                      selectedTable.id,
                                      targetW,
                                      targetH,
                                      { snap: false }
                                    )
                                  }
                                  style={[
                                    styles.inspectorChip,
                                    {
                                      borderColor: active
                                        ? colors.primary
                                        : colors.borderStrong,
                                      backgroundColor: active
                                        ? colors.primary
                                        : colors.surfaceSubtle,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.inspectorChipText,
                                      {
                                        color: active ? '#FFFFFF' : colors.ink,
                                      },
                                    ]}>
                                    {preset.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>

                        <View style={styles.inspectorSectionRow}>
                          <Text
                            style={[
                              styles.sectionRowLabel,
                              { color: colors.inkMuted },
                            ]}>
                            Rotar
                          </Text>
                          <View style={styles.inspectorWrapGroup}>
                            <Pressable
                              onPress={() =>
                                onSetTableRotation(
                                  selectedTable.id,
                                  currentTableRotation - 15
                                )
                              }
                              style={[
                                styles.inspectorChip,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 3,
                                },
                              ]}>
                              <RotateCcw size={12} color={colors.ink} />
                              <Text
                                style={[
                                  styles.inspectorChipText,
                                  { color: colors.ink },
                                ]}>
                                -15°
                              </Text>
                            </Pressable>

                            <View
                              style={[
                                styles.angleReadoutPill,
                                {
                                  backgroundColor: colors.primarySoft,
                                  borderColor: colors.primaryBorder,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.angleReadoutText,
                                  { color: colors.primary },
                                ]}>
                                {currentTableRotation}°
                              </Text>
                            </View>

                            <Pressable
                              onPress={() =>
                                onSetTableRotation(
                                  selectedTable.id,
                                  currentTableRotation + 15
                                )
                              }
                              style={[
                                styles.inspectorChip,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 3,
                                },
                              ]}>
                              <RotateCw size={12} color={colors.ink} />
                              <Text
                                style={[
                                  styles.inspectorChipText,
                                  { color: colors.ink },
                                ]}>
                                +15°
                              </Text>
                            </Pressable>

                            <Pressable
                              onPress={() =>
                                onRotateTableFree(selectedTable.id)
                              }
                              style={[
                                styles.inspectorChip,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.inspectorChipText,
                                  { color: colors.ink },
                                ]}>
                                90°
                              </Text>
                            </Pressable>

                            {currentTableRotation !== 0 ? (
                              <Pressable
                                onPress={() =>
                                  onSetTableRotation(selectedTable.id, 0)
                                }
                                style={[
                                  styles.inspectorChip,
                                  {
                                    borderColor: colors.borderStrong,
                                    backgroundColor: colors.surfaceSubtle,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.inspectorChipText,
                                    { color: colors.inkSecondary },
                                  ]}>
                                  0°
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.inspectorSectionRow}>
                          <Text
                            style={[
                              styles.sectionRowLabel,
                              { color: colors.inkMuted },
                            ]}>
                            Forma
                          </Text>
                          <View style={styles.inspectorWrapGroup}>
                            {SHAPE_PRESETS.map((sh) => {
                              const active = currentShape === sh.id;
                              return (
                                <Pressable
                                  key={sh.id}
                                  onPress={() =>
                                    onUpdateTableQuick(selectedTable.id, {
                                      name: selectedTable.name,
                                      shape: sh.id,
                                    })
                                  }
                                  style={[
                                    styles.inspectorChip,
                                    {
                                      borderColor: active
                                        ? colors.primary
                                        : colors.borderStrong,
                                      backgroundColor: active
                                        ? colors.primarySoft
                                        : colors.surfaceSubtle,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.inspectorChipText,
                                      {
                                        color: active
                                          ? colors.primary
                                          : colors.ink,
                                      },
                                    ]}>
                                    {sh.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>

                        <View style={styles.inspectorSectionRowTop}>
                          <Text
                            style={[
                              styles.sectionRowLabel,
                              { color: colors.inkMuted, paddingTop: 5 },
                            ]}>
                            Color
                          </Text>
                          <ColorPickerControl
                            value={currentColor}
                            presets={TABLE_COLOR_PRESETS}
                            swatchSize={28}
                            onChange={(hex) => {
                              if (!hex) return;
                              onUpdateTableQuick(selectedTable.id, {
                                name: selectedTable.name,
                                color: hex,
                              });
                            }}
                          />
                        </View>
                      </ScrollView>
                    ) : null}
                </View>
              </View>
            ) : editMode && selectedElement ? (
              <View pointerEvents="box-none" style={styles.floatingDockAnchor}>
                {stylePopoverOpen ? (
                  <View
                    style={[
                      styles.floatingStyleCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <View style={styles.elementInspectorRow}>
                      <TextInput
                        value={selectedElement.label ?? ''}
                        onChangeText={(txt) =>
                          onUpdateElement(activeRoom.id, selectedElement.id, {
                            label: txt,
                          })
                        }
                        placeholder="Etiqueta opcional (Barra, Cocina, WC...)"
                        placeholderTextColor={colors.inkMuted}
                        style={[
                          styles.elLabelInput,
                          {
                            borderColor: colors.borderStrong,
                            backgroundColor: colors.surfaceSubtle,
                            color: colors.ink,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.inspectorSectionRow}>
                      <Text
                        style={[styles.sectionRowLabel, { color: colors.inkMuted }]}>
                        Rotar
                      </Text>
                      <View style={styles.inspectorWrapGroup}>
                        <Pressable
                          onPress={() =>
                            onSetElementRotation(
                              activeRoom.id,
                              selectedElement.id,
                              currentElementRotation - 15
                            )
                          }
                          style={[
                            styles.inspectorChip,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.inspectorChipText,
                              { color: colors.ink },
                            ]}>
                            -15°
                          </Text>
                        </Pressable>
                        <View
                          style={[
                            styles.angleReadoutPill,
                            {
                              backgroundColor: colors.primarySoft,
                              borderColor: colors.primaryBorder,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.angleReadoutText,
                              { color: colors.primary },
                            ]}>
                            {currentElementRotation}°
                          </Text>
                        </View>
                        <Pressable
                          onPress={() =>
                            onSetElementRotation(
                              activeRoom.id,
                              selectedElement.id,
                              currentElementRotation + 15
                            )
                          }
                          style={[
                            styles.inspectorChip,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.inspectorChipText,
                              { color: colors.ink },
                            ]}>
                            +15°
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            onSetElementRotation(
                              activeRoom.id,
                              selectedElement.id,
                              0
                            )
                          }
                          style={[
                            styles.inspectorChip,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.inspectorChipText,
                              { color: colors.inkSecondary },
                            ]}>
                            0°
                          </Text>
                        </Pressable>
                      </View>
                    </View>

                    {selectedElement.type === 'WALL' ? (
                      <View style={styles.inspectorSectionRow}>
                        <Text
                          style={[
                            styles.sectionRowLabel,
                            { color: colors.inkMuted },
                          ]}>
                          Tamaño
                        </Text>
                        <View style={styles.inspectorWrapGroup}>
                          {WALL_SIZE_PRESETS.map((wp) => {
                            const active =
                              typeof selectedElement.canvasW === 'number' &&
                              typeof selectedElement.canvasH === 'number' &&
                              Math.abs(selectedElement.canvasW - wp.w) < 0.03 &&
                              Math.abs(selectedElement.canvasH - wp.h) < 0.03;
                            return (
                              <Pressable
                                key={wp.label}
                                onPress={() =>
                                  onResizeElementFree(
                                    activeRoom.id,
                                    selectedElement.id,
                                    wp.w,
                                    wp.h,
                                    { snap: false }
                                  )
                                }
                                style={[
                                  styles.inspectorChip,
                                  {
                                    borderColor: active
                                      ? colors.primary
                                      : colors.borderStrong,
                                    backgroundColor: active
                                      ? colors.primary
                                      : colors.surfaceSubtle,
                                  },
                                ]}>
                                <Text
                                  style={[
                                    styles.inspectorChipText,
                                    { color: active ? '#FFFFFF' : colors.ink },
                                  ]}>
                                  {wp.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                <View
                  style={[
                    styles.floatingDockBar,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[styles.inspectorTitle, { color: colors.ink }]}
                    numberOfLines={1}>
                    {selectedElement.label ||
                      ELEMENT_TYPE_LABELS[selectedElement.type]}
                  </Text>

                  <View style={styles.inspectorHeaderActions}>
                    <Pressable
                      onPress={() => setStylePopoverOpen((p) => !p)}
                      hitSlop={4}
                      style={[
                        styles.dockStyleBtn,
                        {
                          borderColor: stylePopoverOpen
                            ? colors.primary
                            : colors.primaryBorder,
                          backgroundColor: stylePopoverOpen
                            ? colors.primary
                            : colors.primarySoft,
                        },
                      ]}>
                      <Pencil
                        size={13}
                        color={stylePopoverOpen ? '#FFFFFF' : colors.primary}
                      />
                      <Text
                        style={[
                          styles.dockStyleBtnText,
                          {
                            color: stylePopoverOpen
                              ? '#FFFFFF'
                              : colors.primary,
                          },
                        ]}>
                        Ajustes
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() =>
                        onRotateElementFree(activeRoom.id, selectedElement.id)
                      }
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel="Rotar"
                      style={[
                        styles.inspectorIconBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <RotateCw size={15} color={colors.ink} />
                    </Pressable>

                    {onDuplicateElement ? (
                      <Pressable
                        onPress={() => {
                          const createdId = onDuplicateElement(
                            activeRoom.id,
                            selectedElement.id
                          );
                          if (createdId) {
                            setSelectedTableId(null);
                            setSelectedElementId(createdId);
                            notify('Elemento duplicado');
                          }
                        }}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel="Duplicar"
                        style={[
                          styles.inspectorIconBtn,
                          {
                            borderColor: colors.borderStrong,
                            backgroundColor: colors.surfaceSubtle,
                          },
                        ]}>
                        <Copy size={15} color={colors.ink} />
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={() =>
                        promptDeleteElement(
                          selectedElement.id,
                          selectedElement.label ||
                            ELEMENT_TYPE_LABELS[selectedElement.type]
                        )
                      }
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel="Eliminar"
                      style={[
                        styles.inspectorIconBtn,
                        {
                          borderColor: colors.dangerBorder,
                          backgroundColor: colors.dangerSoft,
                        },
                      ]}>
                      <Trash2 size={14} color={colors.danger} />
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setStylePopoverOpen(false);
                        setSelectedElementId(null);
                      }}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="Cerrar"
                      style={[
                        styles.deselectBtn,
                        { backgroundColor: colors.surfaceSubtle },
                      ]}>
                      <X size={15} color={colors.inkSecondary} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ) : null}
          </View>

          {!editMode ? (
            <View
              style={[
                styles.viewFooter,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}>
              <Eye size={14} color={colors.inkMuted} />
              <Text style={[styles.viewFooterText, { color: colors.inkSecondary }]}>
                {roomTables.length} {roomTables.length === 1 ? 'mesa' : 'mesas'} · Pellizca con 2 dedos para zoom
              </Text>
            </View>
          ) : null}
        </ModalSafeAreaView>

        {/* Salas Select Sheet Overlay */}
        {roomPickerOpen ? (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetOverlay}>
            <Pressable style={styles.sheetBackdrop} onPress={closeRoomPicker} />
            <View
              style={[
                styles.sheetCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <View
                style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>Salas</Text>
                <Pressable
                  onPress={closeRoomPicker}
                  hitSlop={8}
                  style={[styles.closeIconBtn, { backgroundColor: colors.surfaceSubtle }]}>
                  <X size={16} color={colors.ink} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.sheetList}
                contentContainerStyle={styles.sheetListContent}
                keyboardShouldPersistTaps="handled">
                {rooms.map((rm) => {
                  const isActive = rm.id === activeRoom.id;
                  const count = tables.filter((t) => t.roomId === rm.id).length;
                  return (
                    <View
                      key={rm.id}
                      style={[
                        styles.salaRow,
                        {
                          borderColor: isActive ? colors.primary : colors.border,
                          backgroundColor: isActive
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Pressable
                        onPress={() => {
                          setActiveRoomId(rm.id);
                          setSnapToGrid(!rm.backgroundImageUri);
                          setSelectedTableId(null);
                          setSelectedElementId(null);
                          closeRoomPicker();
                        }}
                        style={styles.salaRowMain}>
                        <View style={styles.salaRowTitleRow}>
                          {isActive ? (
                            <Check size={15} color={colors.primary} strokeWidth={2.6} />
                          ) : null}
                          <Text
                            style={[
                              styles.salaRowName,
                              { color: isActive ? colors.primary : colors.ink },
                            ]}
                            numberOfLines={1}>
                            {rm.name}
                          </Text>
                        </View>
                        <Text
                          style={[styles.salaRowMeta, { color: colors.inkSecondary }]}>
                          {count} {count === 1 ? 'mesa' : 'mesas'}
                        </Text>
                      </Pressable>

                      <View style={styles.salaRowActions}>
                        <Pressable
                          onPress={() => {
                            setRoomFormMode('RENAME');
                            setRoomFormTargetId(rm.id);
                            setRoomNameInput(rm.name);
                          }}
                          hitSlop={4}
                          accessibilityLabel={`Renombrar sala ${rm.name}`}
                          style={[
                            styles.salaIconBtn,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surface,
                            },
                          ]}>
                          <Pencil size={14} color={colors.inkSecondary} />
                        </Pressable>

                        {rooms.length > 1 ? (
                          <Pressable
                            onPress={() => {
                              setRoomFormMode(null);
                              setRoomFormTargetId(null);
                              setRoomNameInput('');
                              promptDeleteRoom(rm);
                            }}
                            hitSlop={4}
                            accessibilityLabel={`Eliminar sala ${rm.name}`}
                            style={[
                              styles.salaIconBtn,
                              {
                                borderColor: colors.dangerBorder,
                                backgroundColor: colors.dangerSoft,
                              },
                            ]}>
                            <Trash2 size={14} color={colors.danger} />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </ScrollView>

              {/* Inline Create / Rename Sala Form */}
              {roomFormMode ? (
                <View
                  style={[
                    styles.sheetFormBox,
                    {
                      borderTopColor: colors.border,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Text style={[styles.sheetFormLabel, { color: colors.ink }]}>
                    {roomFormMode === 'ADD' ? 'Nueva sala' : 'Renombrar sala'}
                  </Text>
                  <TextInput
                    value={roomNameInput}
                    onChangeText={setRoomNameInput}
                    placeholder="Ej. Sala principal, Terraza, Piso 2..."
                    placeholderTextColor={colors.inkMuted}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={handleSubmitRoomForm}
                    style={[
                      styles.sheetInput,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surface,
                        color: colors.ink,
                      },
                    ]}
                  />
                  <View style={styles.sheetFormActions}>
                    <Pressable
                      onPress={() => {
                        setRoomFormMode(null);
                        setRoomFormTargetId(null);
                        setRoomNameInput('');
                      }}
                      style={[
                        styles.sheetSecondaryBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      <Text
                        style={[styles.sheetSecondaryBtnText, { color: colors.ink }]}>
                        Cancelar
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleSubmitRoomForm}
                      style={[
                        styles.sheetPrimaryBtn,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Text style={styles.sheetPrimaryBtnText}>Guardar</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View
                  style={[styles.sheetFooter, { borderTopColor: colors.border }]}>
                  <Pressable
                    onPress={() => {
                      setRoomFormMode('ADD');
                      setRoomFormTargetId(null);
                      setRoomNameInput('');
                    }}
                    style={[
                      styles.newSalaBtn,
                      { backgroundColor: colors.primary },
                    ]}>
                    <Plus size={16} color="#FFFFFF" />
                    <Text style={styles.newSalaBtnText}>Nueva sala</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </KeyboardAvoidingView>
        ) : null}

        {/* Background & Overlay Sheet (draft + explicit Save button) */}
        {editMode && backgroundSheetOpen ? (
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setBackgroundSheetOpen(false)}
            />
            <View
              style={[
                styles.sheetCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <View
                style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                  Fondo y overlay · {activeRoom.name}
                </Text>
                <Pressable
                  onPress={() => setBackgroundSheetOpen(false)}
                  hitSlop={8}
                  style={[
                    styles.closeIconBtn,
                    { backgroundColor: colors.surfaceSubtle },
                  ]}>
                  <X size={16} color={colors.ink} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.bgSheetScroll}
                contentContainerStyle={styles.addSheetBody}
                keyboardShouldPersistTaps="handled">
                <Text
                  style={[styles.addSectionLabel, { color: colors.inkMuted }]}>
                  Imagen de fondo (plano / foto cenital)
                </Text>

                {draftBgImageUri ? (
                  <View style={styles.bgImageBlock}>
                    <View
                      style={[
                        styles.bgPreviewFrame,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor:
                            draftBgColor ?? colors.surfaceSubtle,
                        },
                      ]}>
                      <Image
                        source={{ uri: draftBgImageUri }}
                        contentFit={draftBgFit === 'COVER' ? 'cover' : 'contain'}
                        style={[
                          StyleSheet.absoluteFill,
                          { opacity: draftBgOpacity },
                        ]}
                      />
                    </View>

                    <View style={styles.bgImageActionsRow}>
                      <Pressable
                        disabled={pickingImage}
                        onPress={() => void handlePickBackgroundImage()}
                        style={[
                          styles.bgActionBtn,
                          {
                            borderColor: colors.primaryBorder,
                            backgroundColor: colors.primarySoft,
                          },
                        ]}>
                        <ImageIcon size={14} color={colors.primary} />
                        <Text
                          style={[
                            styles.bgActionBtnText,
                            { color: colors.primary },
                          ]}>
                          {pickingImage ? 'Cargando...' : 'Cambiar imagen'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={promptRemoveBackgroundImage}
                        style={[
                          styles.bgRemoveBtn,
                          {
                            borderColor: colors.dangerBorder,
                            backgroundColor: colors.dangerSoft,
                          },
                        ]}>
                        <Trash2 size={14} color={colors.danger} />
                        <Text
                          style={[
                            styles.bgActionBtnText,
                            { color: colors.danger },
                          ]}>
                          Quitar
                        </Text>
                      </Pressable>
                    </View>

                    <View style={styles.bgSubSection}>
                      <Text
                        style={[styles.bgSubLabel, { color: colors.inkSecondary }]}>
                        Opacidad de la foto de fondo
                      </Text>
                      <View style={styles.inspectorWrapGroup}>
                        {FLOOR_BACKGROUND_OPACITY_PRESETS.map((op) => {
                          const isSelected = Math.abs(draftBgOpacity - op) < 0.06;
                          return (
                            <Pressable
                              key={op}
                              onPress={() => setDraftBgOpacity(op)}
                              style={[
                                styles.inspectorChip,
                                {
                                  borderColor: isSelected
                                    ? colors.primary
                                    : colors.borderStrong,
                                  backgroundColor: isSelected
                                    ? colors.primary
                                    : colors.surfaceSubtle,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.inspectorChipText,
                                  { color: isSelected ? '#FFFFFF' : colors.ink },
                                ]}>
                                {Math.round(op * 100)}%
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View style={styles.bgSubSection}>
                      <Text
                        style={[styles.bgSubLabel, { color: colors.inkSecondary }]}>
                        Encuadre de imagen
                      </Text>
                      <View style={styles.inspectorWrapGroup}>
                        {(
                          [
                            { id: 'CONTAIN', label: 'Completa' },
                            { id: 'COVER', label: 'Llenar' },
                          ] as const
                        ).map((opt) => {
                          const isSelected = draftBgFit === opt.id;
                          return (
                            <Pressable
                              key={opt.id}
                              onPress={() => setDraftBgFit(opt.id)}
                              style={[
                                styles.inspectorChip,
                                {
                                  borderColor: isSelected
                                    ? colors.primary
                                    : colors.borderStrong,
                                  backgroundColor: isSelected
                                    ? colors.primary
                                    : colors.surfaceSubtle,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.inspectorChipText,
                                  { color: isSelected ? '#FFFFFF' : colors.ink },
                                ]}>
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={styles.bgImageBlock}>
                    <Pressable
                      disabled={pickingImage}
                      onPress={() => void handlePickBackgroundImage()}
                      style={[
                        styles.addTablePrimaryBtn,
                        { backgroundColor: colors.primary },
                      ]}>
                      <ImageIcon size={16} color="#FFFFFF" />
                      <Text style={styles.addTablePrimaryText}>
                        {pickingImage ? 'Cargando...' : 'Cargar foto o plano'}
                      </Text>
                    </Pressable>
                    <Text
                      style={[styles.bgHintText, { color: colors.inkMuted }]}>
                      Sube una foto vista desde arriba o plano de tu local y coloca
                      las mesas encima como overlay.
                    </Text>
                  </View>
                )}

                <View
                  style={[styles.sheetHairline, { backgroundColor: colors.border }]}
                />

                <View style={styles.bgSubSection}>
                  <Text
                    style={[styles.addSectionLabel, { color: colors.inkMuted }]}>
                    Transparencia de las mesas (overlay)
                  </Text>
                  <View style={styles.inspectorWrapGroup}>
                    {FLOOR_TABLE_OVERLAY_OPACITY_PRESETS.map((op) => {
                      const isSelected =
                        Math.abs(draftTableOverlayOpacity - op) < 0.06;
                      return (
                        <Pressable
                          key={op}
                          onPress={() => setDraftTableOverlayOpacity(op)}
                          style={[
                            styles.inspectorChip,
                            {
                              borderColor: isSelected
                                ? colors.primary
                                : colors.borderStrong,
                              backgroundColor: isSelected
                                ? colors.primary
                                : colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.inspectorChipText,
                              { color: isSelected ? '#FFFFFF' : colors.ink },
                            ]}>
                            {Math.round(op * 100)}%
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View
                  style={[styles.sheetHairline, { backgroundColor: colors.border }]}
                />

                <Text
                  style={[styles.addSectionLabel, { color: colors.inkMuted }]}>
                  Color de fondo
                </Text>

                <ColorPickerControl
                  value={draftBgColor}
                  presets={FLOOR_BACKGROUND_COLOR_PRESETS}
                  allowAuto
                  swatchSize={28}
                  onChange={setDraftBgColor}
                />

                <View
                  style={[styles.sheetHairline, { backgroundColor: colors.border }]}
                />

                <Text
                  style={[styles.addSectionLabel, { color: colors.inkMuted }]}>
                  Proporción del lienzo
                </Text>

                <View style={styles.inspectorWrapGroup}>
                  {draftPhotoNaturalRatio ? (
                    <Pressable
                      onPress={() => setDraftAspectRatio(draftPhotoNaturalRatio)}
                      style={[
                        styles.inspectorChip,
                        {
                          borderColor:
                            Math.abs(draftAspectRatio - draftPhotoNaturalRatio) <
                            0.04
                              ? colors.primary
                              : colors.borderStrong,
                          backgroundColor:
                            Math.abs(draftAspectRatio - draftPhotoNaturalRatio) <
                            0.04
                              ? colors.primary
                              : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.inspectorChipText,
                          {
                            color:
                              Math.abs(
                                draftAspectRatio - draftPhotoNaturalRatio
                              ) < 0.04
                                ? '#FFFFFF'
                                : colors.ink,
                          },
                        ]}>
                        Foto
                      </Text>
                    </Pressable>
                  ) : null}

                  {FLOOR_ASPECT_RATIO_PRESETS.map((preset) => {
                    const active =
                      Math.abs(draftAspectRatio - preset.ratio) < 0.06;
                    return (
                      <Pressable
                        key={preset.id}
                        onPress={() => setDraftAspectRatio(preset.ratio)}
                        style={[
                          styles.inspectorChip,
                          {
                            borderColor: active
                              ? colors.primary
                              : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primary
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.inspectorChipText,
                            { color: active ? '#FFFFFF' : colors.ink },
                          ]}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {!draftBgImageUri && !activeRoom.backgroundImageUri ? (
                  <>
                    <View
                      style={[
                        styles.sheetHairline,
                        { backgroundColor: colors.border },
                      ]}
                    />

                    <Text
                      style={[
                        styles.addSectionLabel,
                        { color: colors.inkMuted },
                      ]}>
                      Ampliar espacio (+20% sin mover mesas)
                    </Text>

                    <View style={styles.inspectorWrapGroup}>
                      <Pressable
                        onPress={() => {
                          const ok = onExpandRoomCanvas(activeRoom.id, 'RIGHT');
                          if (ok) {
                            setDraftAspectRatio((prev) =>
                              Math.min(2.4, Number((prev * 1.2).toFixed(4)))
                            );
                            notify('Espacio ampliado a la derecha');
                          } else {
                            notify('Límite horizontal alcanzado');
                          }
                        }}
                        style={[
                          styles.inspectorChip,
                          {
                            borderColor: colors.primaryBorder,
                            backgroundColor: colors.primarySoft,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.inspectorChipText,
                            { color: colors.primary },
                          ]}>
                          + Derecha
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          const ok = onExpandRoomCanvas(activeRoom.id, 'BOTTOM');
                          if (ok) {
                            setDraftAspectRatio((prev) =>
                              Math.max(0.45, Number((prev / 1.2).toFixed(4)))
                            );
                            notify('Espacio ampliado abajo');
                          } else {
                            notify('Límite vertical alcanzado');
                          }
                        }}
                        style={[
                          styles.inspectorChip,
                          {
                            borderColor: colors.primaryBorder,
                            backgroundColor: colors.primarySoft,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.inspectorChipText,
                            { color: colors.primary },
                          ]}>
                          + Abajo
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : null}

                <View
                  style={[styles.sheetHairline, { backgroundColor: colors.border }]}
                />

                <Pressable
                  onPress={() => onToggleChairs(!showChairs)}
                  style={[
                    styles.chairsToggleRow,
                    {
                      borderColor: showChairs
                        ? colors.primaryBorder
                        : colors.borderStrong,
                      backgroundColor: showChairs
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chairsToggleText,
                      { color: showChairs ? colors.primary : colors.ink },
                    ]}>
                    {showChairs ? 'Ocultar sillas' : 'Mostrar sillas'}
                  </Text>
                  {showChairs ? (
                    <Check size={15} color={colors.primary} strokeWidth={2.5} />
                  ) : null}
                </Pressable>
              </ScrollView>

              <View
                style={[
                  styles.bgSheetFooter,
                  {
                    borderTopColor: colors.border,
                    backgroundColor: colors.surface,
                  },
                ]}>
                <Pressable
                  onPress={() => setBackgroundSheetOpen(false)}
                  style={[
                    styles.sheetSecondaryBtn,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.sheetSecondaryBtnText,
                      { color: colors.ink },
                    ]}>
                    Cancelar
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveBackgroundSheet}
                  style={[
                    styles.bgSavePrimaryBtn,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Check size={15} color="#FFFFFF" />
                  <Text style={styles.sheetPrimaryBtnText}>Guardar fondo</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        {/* Uniform Destructive Confirmation Dialog (safe inside fullScreen Modal on iOS/Android/Web) */}
        {confirmDialog ? (
          <View style={styles.alertDialogOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setConfirmDialog(null)}
            />
            <View
              style={[
                styles.alertDialogCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <View
                style={[
                  styles.alertIconWrap,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}>
                <AlertTriangle size={22} color={colors.danger} />
              </View>
              <Text style={[styles.alertTitle, { color: colors.ink }]}>
                {confirmDialog.title}
              </Text>
              <Text
                style={[styles.alertMessage, { color: colors.inkSecondary }]}>
                {confirmDialog.message}
              </Text>
              <View
                style={[
                  styles.alertActions,
                  confirmDialog.buttons.length >= 3 &&
                    styles.alertActionsStacked,
                ]}>
                {confirmDialog.buttons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';
                  return (
                    <Pressable
                      key={`${btn.text}-${idx}`}
                      onPress={() => {
                        setConfirmDialog(null);
                        btn.onPress?.();
                      }}
                      style={[
                        styles.alertBtn,
                        confirmDialog.buttons.length < 3 && styles.alertBtnFlex,
                        {
                          backgroundColor: isDestructive
                            ? colors.danger
                            : isCancel
                              ? colors.surfaceSubtle
                              : colors.primary,
                          borderColor: isDestructive
                            ? colors.danger
                            : isCancel
                              ? colors.borderStrong
                              : colors.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.alertBtnText,
                          { color: isCancel ? colors.ink : '#FFFFFF' },
                        ]}>
                        {btn.text}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ) : null}

        {localToast ? (
          <View pointerEvents="none" style={styles.toastAnchor}>
            <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
              <Text style={[styles.toastText, { color: colors.canvas }]}>
                {localToast}
              </Text>
            </View>
          </View>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaSelectBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  salaSelectText: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconToggleBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerDoneIconBtn: {
    width: 36,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  addBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  modeBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  canvasWrap: {
    flex: 1,
    position: 'relative',
  },
  emptyRoomOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 40,
  },
  emptyRoomCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 8,
    alignItems: 'center',
    elevation: 6,
  },
  emptyRoomTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyRoomSub: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  emptyRoomActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    width: '100%',
  },
  emptyRoomPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  emptyRoomPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyRoomSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  emptyRoomSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  floatingDockAnchor: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    zIndex: 65,
    alignItems: 'center',
    gap: 8,
  },
  tabletInspectorAnchor: {
    position: 'absolute',
    top: 12,
    right: 12,
    bottom: 58,
    width: 286,
    zIndex: 65,
    justifyContent: 'flex-start',
  },
  phoneUnifiedCard: {
    width: '100%',
    maxWidth: 540,
    maxHeight: 340,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 8,
    elevation: 8,
  },
  tabletUnifiedCard: {
    width: '100%',
    maxHeight: '100%',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    elevation: 8,
  },
  unifiedDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  unifiedStyleScroll: {
    maxHeight: 270,
  },
  unifiedStyleBody: {
    gap: 8,
    paddingBottom: 2,
  },
  inspectorSectionRowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  floatingStyleCard: {
    width: '100%',
    maxWidth: 540,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    elevation: 8,
  },
  floatingDockBar: {
    width: '100%',
    maxWidth: 540,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
    elevation: 8,
  },
  floatingDockIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  dockColorDot: {
    width: 11,
    height: 11,
    borderRadius: 999,
  },
  dockStyleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  dockStyleBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  fineStepBtn: {
    width: 30,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  angleReadoutPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 42,
    alignItems: 'center',
  },
  angleReadoutText: {
    fontSize: 12,
    fontWeight: '800',
  },
  viewFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  viewFooterText: {
    fontSize: 12,
    fontWeight: '600',
  },
  inspectorBar: {
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  inspectorHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inspectorTitle: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
    minWidth: 96,
  },
  inspectorHeaderActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  inspectorIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deselectBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineConfirmBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inlineConfirmText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  inlineConfirmActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineConfirmBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  inlineConfirmBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  inlineConfirmDangerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  inspectorSections: {
    gap: 7,
  },
  inspectorSectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionRowLabel: {
    width: 48,
    fontSize: 11.5,
    fontWeight: '700',
  },
  inspectorWrapGroup: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  inspectorChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  inspectorChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  elementInspectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  elLabelInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
    fontSize: 13,
  },
  sheetOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '82%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  addSheetCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 8,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
  },
  sheetList: {
    maxHeight: 300,
  },
  sheetListContent: {
    padding: 12,
    gap: 8,
  },
  salaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 9,
    gap: 8,
  },
  salaRowMain: {
    flex: 1,
    gap: 2,
  },
  salaRowTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  salaRowName: {
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  salaRowMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  salaRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  salaIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetFooter: {
    padding: 12,
    borderTopWidth: 1,
  },
  newSalaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 11,
  },
  newSalaBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  sheetFormBox: {
    padding: 14,
    borderTopWidth: 1,
    gap: 10,
  },
  sheetFormLabel: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  sheetInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  sheetFormActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  sheetSecondaryBtn: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  sheetSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  sheetPrimaryBtn: {
    borderRadius: 9,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  sheetPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  sheetDeleteBox: {
    padding: 14,
    borderTopWidth: 1,
    gap: 12,
  },
  sheetDeleteTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
  },
  sheetDeleteStack: {
    gap: 8,
  },
  sheetStackBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSheetBody: {
    padding: 14,
    gap: 12,
  },
  addTablePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 11,
  },
  addTablePrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  addSectionLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  addTileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: '46%',
    flexGrow: 1,
  },
  addTileText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sheetHairline: {
    height: 1,
  },
  chairsToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  chairsToggleText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  toastAnchor: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    zIndex: 100,
    alignItems: 'center',
  },
  toastPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    maxWidth: 400,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  colorSwatch: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: {
    borderWidth: 2.5,
  },
  bgSheetScroll: {
    maxHeight: 440,
  },
  bgSheetFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  bgSavePrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  bgImageBlock: {
    gap: 10,
  },
  bgPreviewFrame: {
    width: '100%',
    height: 118,
    borderRadius: 11,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bgImageActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bgActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  bgRemoveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  bgActionBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  bgSubSection: {
    gap: 6,
  },
  bgSubLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  bgHintText: {
    fontSize: 12,
    lineHeight: 17,
  },
  bgColorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  bgColorSwatch: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertDialogOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 95,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  alertDialogCard: {
    width: '100%',
    maxWidth: 376,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 10,
    elevation: 12,
  },
  alertIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  alertTitle: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  alertMessage: {
    fontSize: 14,
    lineHeight: 20,
  },
  alertActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  alertActionsStacked: {
    flexDirection: 'column',
    gap: 8,
  },
  alertBtn: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBtnFlex: {
    flex: 1,
  },
  alertBtnText: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
});
