import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  Pencil,
  Plus,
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
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';
import {
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
  normalizeTableShape,
  TABLE_COLOR_PRESETS,
  type FloorElementType,
  type FloorRoom,
} from '@/domain/tables/floorMap';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { FloorMapView } from './FloorMapView';

const SPAN_PRESETS: { spanW: number; spanH: number; label: string }[] = [
  { spanW: 2, spanH: 2, label: 'Normal' },
  { spanW: 4, spanH: 2, label: 'Ancha (2)' },
  { spanW: 6, spanH: 2, label: 'Larga (3)' },
  { spanW: 2, spanH: 4, label: 'Vertical' },
  { spanW: 4, spanH: 4, label: 'Grande (4)' },
];

const SHAPE_PRESETS: { id: TableShape; label: string }[] = [
  { id: 'SQUARE', label: 'Cuadrada' },
  { id: 'RECTANGLE', label: 'Rect.' },
  { id: 'ROUND', label: 'Redonda' },
  { id: 'OVAL', label: 'Óvalo' },
];

const ELEMENT_ADD_OPTIONS: { type: FloorElementType; label: string }[] = [
  { type: 'WALL', label: 'Pared' },
  { type: 'BAR', label: 'Barra' },
  { type: 'DOOR', label: 'Puerta' },
  { type: 'STAIRS', label: 'Escaleras' },
  { type: 'PILLAR', label: 'Pilar' },
];

const ELEMENT_TYPE_LABELS: Record<FloorElementType, string> = {
  WALL: 'Pared',
  BAR: 'Barra',
  DOOR: 'Puerta',
  STAIRS: 'Escaleras',
  PILLAR: 'Pilar',
};

const WALL_SPAN_PRESETS: { spanW: number; spanH: number; label: string }[] = [
  { spanW: 4, spanH: 1, label: '4×1' },
  { spanW: 8, spanH: 1, label: '8×1' },
  { spanW: 1, spanH: 4, label: '1×4' },
  { spanW: 1, spanH: 8, label: '1×8' },
];

export interface DeleteRoomOptions {
  mode?: 'MOVE_TABLES' | 'DELETE_TABLES';
  targetRoomId?: string;
}

interface FloorMapEditorModalProps {
  visible: boolean;
  rooms: readonly FloorRoom[];
  tables: readonly SeedDiningTable[];
  showChairs: boolean;
  initialEditMode?: boolean;
  initialRoomId?: string | null;
  onClose: () => void;
  onToggleChairs: (next: boolean) => void;
  onAddRoom: (name: string) => FloorRoom | null;
  onRenameRoom: (roomId: string, name: string) => void;
  onDeleteRoom: (roomId: string, options?: DeleteRoomOptions) => void;
  onDeleteTable: (tableId: string) => void;
  onMoveTable: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable: (tableId: string, spanW: number, spanH: number) => void;
  onRotateTable: (tableId: string) => void;
  onDuplicateTable?: (tableId: string) => string | null;
  onUpdateTableQuick: (
    tableId: string,
    patch: {
      name: string;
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
  onDeleteElement: (roomId: string, elementId: string) => void;
  onOpenNewTable: (roomId: string) => void;
  onOpenEditTable: (tableId: string) => void;
  onToast: (message: string) => void;
}

export function FloorMapEditorModal({
  visible,
  rooms,
  tables,
  showChairs,
  initialEditMode = false,
  initialRoomId = null,
  onClose,
  onToggleChairs,
  onAddRoom,
  onRenameRoom,
  onDeleteRoom,
  onDeleteTable,
  onMoveTable,
  onResizeTable,
  onRotateTable,
  onDuplicateTable,
  onUpdateTableQuick,
  onAddElement,
  onDuplicateElement,
  onUpdateElement,
  onMoveElement,
  onResizeElement,
  onRotateElement,
  onDeleteElement,
  onOpenNewTable,
  onOpenEditTable,
  onToast,
}: FloorMapEditorModalProps) {
  const { colors } = useAppTheme();
  const [editMode, setEditMode] = useState(initialEditMode);
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    () => initialRoomId ?? rooms[0]?.id ?? ''
  );
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [confirmDeleteTableId, setConfirmDeleteTableId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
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
      setEditMode(initialEditMode);
      setActiveRoomId(initialRoomId ?? rooms[0]?.id ?? '');
      setRoomPickerOpen(false);
      setAddMenuOpen(false);
      setSelectedTableId(null);
      setSelectedElementId(null);
      setConfirmDeleteTableId(null);
      setConfirmDeleteRoomId(null);
      setRoomFormMode(null);
      setRoomFormTargetId(null);
      setRoomNameInput('');
      setLocalToast(null);
    }
    wasVisibleRef.current = visible;
  }, [visible, initialEditMode, initialRoomId, rooms]);

  if (!visible) return null;

  const activeRoom =
    rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;

  if (!activeRoom) return null;

  const roomTables = tables.filter((t) => t.roomId === activeRoom.id);
  const selectedTable =
    editMode && selectedTableId
      ? (roomTables.find((t) => t.id === selectedTableId) ?? null)
      : null;
  const selectedElement =
    editMode && selectedElementId
      ? (activeRoom.elements.find((e) => e.id === selectedElementId) ?? null)
      : null;

  const currentSpanW = selectedTable?.spanW ?? 2;
  const currentSpanH = selectedTable?.spanH ?? 2;
  const currentShape = selectedTable
    ? normalizeTableShape(selectedTable.shape)
    : 'SQUARE';
  const currentColor = selectedTable?.color ?? TABLE_COLOR_PRESETS[0];

  const roomToDelete = confirmDeleteRoomId
    ? (rooms.find((r) => r.id === confirmDeleteRoomId) ?? null)
    : null;
  const roomToDeleteTableCount = roomToDelete
    ? tables.filter((t) => t.roomId === roomToDelete.id).length
    : 0;
  const fallbackTargetRoom = roomToDelete
    ? (rooms.find((r) => r.id !== roomToDelete.id) ?? null)
    : null;

  const closeRoomPicker = () => {
    setRoomPickerOpen(false);
    setRoomFormMode(null);
    setRoomFormTargetId(null);
    setRoomNameInput('');
    setConfirmDeleteRoomId(null);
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
        setConfirmDeleteTableId(null);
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
      setConfirmDeleteTableId(null);
      setConfirmDeleteRoomId(null);
      notify(
        options?.mode === 'MOVE_TABLES'
          ? 'Mesas movidas y sala eliminada'
          : 'Sala eliminada'
      );
    } catch (err) {
      setConfirmDeleteRoomId(null);
      notify(err instanceof Error ? err.message : 'No se pudo eliminar la sala.');
    }
  };

  const handleConfirmDeleteTable = (tableId: string) => {
    try {
      onDeleteTable(tableId);
      setConfirmDeleteTableId(null);
      setSelectedTableId(null);
      notify('Mesa eliminada');
    } catch (err) {
      setConfirmDeleteTableId(null);
      notify(err instanceof Error ? err.message : 'No se pudo eliminar la mesa.');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (roomPickerOpen) {
          closeRoomPicker();
        } else if (addMenuOpen) {
          setAddMenuOpen(false);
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
                setAddMenuOpen(false);
                setRoomFormMode(null);
                setRoomFormTargetId(null);
                setRoomNameInput('');
                setConfirmDeleteRoomId(null);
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
                <Pressable
                  onPress={() => {
                    setRoomPickerOpen(false);
                    setAddMenuOpen((prev) => !prev);
                  }}
                  style={[
                    styles.addBtn,
                    {
                      borderColor: colors.primaryBorder,
                      backgroundColor: addMenuOpen
                        ? colors.primary
                        : colors.primarySoft,
                    },
                  ]}>
                  <Plus
                    size={15}
                    color={addMenuOpen ? '#FFFFFF' : colors.primary}
                  />
                  <Text
                    style={[
                      styles.addBtnText,
                      { color: addMenuOpen ? '#FFFFFF' : colors.primary },
                    ]}>
                    Agregar
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  setEditMode((prev) => !prev);
                  setAddMenuOpen(false);
                  setSelectedTableId(null);
                  setSelectedElementId(null);
                  setConfirmDeleteTableId(null);
                }}
                style={[
                  styles.modeBtn,
                  {
                    backgroundColor: editMode ? colors.primary : colors.surfaceSubtle,
                    borderColor: editMode ? colors.primary : colors.borderStrong,
                  },
                ]}>
                {editMode ? (
                  <Check size={15} color="#FFFFFF" />
                ) : (
                  <Pencil size={14} color={colors.ink} />
                )}
                <Text
                  style={[
                    styles.modeBtnText,
                    { color: editMode ? '#FFFFFF' : colors.ink },
                  ]}>
                  {editMode ? 'Listo' : 'Editar'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Full-screen Map Canvas */}
          <View style={styles.canvasWrap}>
            <FloorMapView
              key={activeRoom.id}
              tables={roomTables}
              elements={activeRoom.elements}
              gridCols={activeRoom.cols}
              gridRows={activeRoom.rows}
              editable={editMode}
              fillHeight
              showZoomControls
              showChairs={showChairs}
              showZoneAndCapacity
              selectedTableId={selectedTableId}
              selectedElementId={selectedElementId}
              onMoveTable={onMoveTable}
              onResizeTable={onResizeTable}
              onRotateTable={onRotateTable}
              onMoveElement={(elId, x, y) => onMoveElement(activeRoom.id, elId, x, y)}
              onResizeElement={(elId, sw, sh) =>
                onResizeElement(activeRoom.id, elId, sw, sh)
              }
              onRotateElement={(elId) => onRotateElement(activeRoom.id, elId)}
              onPressTable={(tableId) => {
                setAddMenuOpen(false);
                if (!editMode) {
                  setEditMode(true);
                }
                setSelectedElementId(null);
                setConfirmDeleteTableId(null);
                setSelectedTableId((prev) => (prev === tableId ? null : tableId));
              }}
              onPressElement={(elId) => {
                setAddMenuOpen(false);
                if (!editMode) return;
                setSelectedTableId(null);
                setConfirmDeleteTableId(null);
                setSelectedElementId((prev) => (prev === elId ? null : elId));
              }}
            />
          </View>

          {/* Bottom Inspector */}
          {editMode && selectedTable ? (
            <View
              style={[
                styles.inspectorBar,
                { backgroundColor: colors.surface, borderTopColor: colors.borderStrong },
              ]}>
              <View style={styles.inspectorHeader}>
                <Text
                  style={[styles.inspectorTitle, { color: colors.ink }]}
                  numberOfLines={1}>
                  {selectedTable.name} · {selectedTable.capacity}p
                </Text>
                <View style={styles.inspectorHeaderActions}>
                  <Pressable
                    onPress={() => onRotateTable(selectedTable.id)}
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

                  {onDuplicateTable ? (
                    <Pressable
                      onPress={() => {
                        const createdId = onDuplicateTable(selectedTable.id);
                        if (createdId) {
                          setConfirmDeleteTableId(null);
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
                      <Copy size={15} color={colors.ink} />
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => onOpenEditTable(selectedTable.id)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Detalle"
                    style={[
                      styles.inspectorIconBtn,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Pencil size={15} color={colors.primary} />
                  </Pressable>

                  <Pressable
                    onPress={() => setConfirmDeleteTableId(selectedTable.id)}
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
                    <Trash2 size={15} color={colors.danger} />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setConfirmDeleteTableId(null);
                      setSelectedTableId(null);
                    }}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar"
                    style={[styles.deselectBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <X size={15} color={colors.inkSecondary} />
                  </Pressable>
                </View>
              </View>

              {confirmDeleteTableId === selectedTable.id ? (
                <View
                  style={[
                    styles.inlineConfirmBox,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                    },
                  ]}>
                  <Text
                    style={[styles.inlineConfirmText, { color: colors.ink }]}
                    numberOfLines={2}>
                    ¿Eliminar &ldquo;{selectedTable.name}&rdquo;?
                  </Text>
                  <View style={styles.inlineConfirmActions}>
                    <Pressable
                      onPress={() => setConfirmDeleteTableId(null)}
                      style={[
                        styles.inlineConfirmBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      <Text
                        style={[styles.inlineConfirmBtnText, { color: colors.ink }]}>
                        Cancelar
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleConfirmDeleteTable(selectedTable.id)}
                      style={[
                        styles.inlineConfirmBtn,
                        {
                          borderColor: colors.danger,
                          backgroundColor: colors.danger,
                        },
                      ]}>
                      <Text style={styles.inlineConfirmDangerText}>Eliminar</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.inspectorSections}>
                  <View style={styles.inspectorSectionRow}>
                    <Text style={[styles.sectionRowLabel, { color: colors.inkMuted }]}>
                      Tamaño
                    </Text>
                    <View style={styles.inspectorWrapGroup}>
                      {SPAN_PRESETS.filter(
                        (p) => p.spanW <= MAX_FLOOR_COLS && p.spanH <= MAX_FLOOR_ROWS
                      ).map((preset) => {
                        const active =
                          currentSpanW === preset.spanW && currentSpanH === preset.spanH;
                        return (
                          <Pressable
                            key={preset.label}
                            onPress={() =>
                              onResizeTable(selectedTable.id, preset.spanW, preset.spanH)
                            }
                            style={[
                              styles.inspectorChip,
                              {
                                borderColor: active ? colors.primary : colors.borderStrong,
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
                  </View>

                  <View style={styles.inspectorSectionRow}>
                    <Text style={[styles.sectionRowLabel, { color: colors.inkMuted }]}>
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
                                borderColor: active ? colors.primary : colors.borderStrong,
                                backgroundColor: active
                                  ? colors.primarySoft
                                  : colors.surfaceSubtle,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.inspectorChipText,
                                { color: active ? colors.primary : colors.ink },
                              ]}>
                              {sh.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.inspectorSectionRow}>
                    <Text style={[styles.sectionRowLabel, { color: colors.inkMuted }]}>
                      Color
                    </Text>
                    <View style={styles.inspectorWrapGroup}>
                      {TABLE_COLOR_PRESETS.map((hex) => {
                        const active = currentColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <Pressable
                            key={hex}
                            accessibilityRole="button"
                            accessibilityLabel={`Color ${hex}`}
                            onPress={() =>
                              onUpdateTableQuick(selectedTable.id, {
                                name: selectedTable.name,
                                color: hex,
                              })
                            }
                            style={[
                              styles.colorSwatch,
                              { backgroundColor: hex },
                              active && [
                                styles.colorSwatchActive,
                                { borderColor: colors.ink },
                              ],
                            ]}>
                            {active ? (
                              <Check size={12} color="#FFFFFF" strokeWidth={3} />
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              )}
            </View>
          ) : editMode && selectedElement ? (
            <View
              style={[
                styles.inspectorBar,
                { backgroundColor: colors.surface, borderTopColor: colors.borderStrong },
              ]}>
              <View style={styles.inspectorHeader}>
                <Text
                  style={[styles.inspectorTitle, { color: colors.ink }]}
                  numberOfLines={1}>
                  {ELEMENT_TYPE_LABELS[selectedElement.type]} ({selectedElement.spanW}×
                  {selectedElement.spanH})
                </Text>
                <View style={styles.inspectorHeaderActions}>
                  <Pressable
                    onPress={() =>
                      onRotateElement(activeRoom.id, selectedElement.id)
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
                          setConfirmDeleteTableId(null);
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
                    onPress={() => {
                      onDeleteElement(activeRoom.id, selectedElement.id);
                      setSelectedElementId(null);
                    }}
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
                    <Trash2 size={15} color={colors.danger} />
                  </Pressable>

                  <Pressable
                    onPress={() => setSelectedElementId(null)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar"
                    style={[styles.deselectBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <X size={15} color={colors.inkSecondary} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.inspectorSections}>
                <View style={styles.elementInspectorRow}>
                  <TextInput
                    value={selectedElement.label ?? ''}
                    onChangeText={(txt) =>
                      onUpdateElement(activeRoom.id, selectedElement.id, { label: txt })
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

                {selectedElement.type === 'WALL' ? (
                  <View style={styles.inspectorSectionRow}>
                    <Text style={[styles.sectionRowLabel, { color: colors.inkMuted }]}>
                      Tamaño
                    </Text>
                    <View style={styles.inspectorWrapGroup}>
                      {WALL_SPAN_PRESETS.map((wp) => {
                        const active =
                          selectedElement.spanW === wp.spanW &&
                          selectedElement.spanH === wp.spanH;
                        return (
                          <Pressable
                            key={wp.label}
                            onPress={() =>
                              onResizeElement(
                                activeRoom.id,
                                selectedElement.id,
                                wp.spanW,
                                wp.spanH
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
            </View>
          ) : !editMode ? (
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
                          setSelectedTableId(null);
                          setSelectedElementId(null);
                          setConfirmDeleteTableId(null);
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
                            setConfirmDeleteRoomId(null);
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
                              setConfirmDeleteRoomId(rm.id);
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
              ) : roomToDelete ? (
                /* Inline Themed Delete Sala Confirmation */
                <View
                  style={[
                    styles.sheetDeleteBox,
                    {
                      borderTopColor: colors.dangerBorder,
                      backgroundColor: colors.dangerSoft,
                    },
                  ]}>
                  {roomToDeleteTableCount === 0 ? (
                    <>
                      <Text style={[styles.sheetDeleteTitle, { color: colors.ink }]}>
                        ¿Eliminar la sala «{roomToDelete.name}»?
                      </Text>
                      <View style={styles.sheetFormActions}>
                        <Pressable
                          onPress={() => setConfirmDeleteRoomId(null)}
                          style={[
                            styles.sheetSecondaryBtn,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surface,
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
                          onPress={() => handleConfirmDeleteRoom(roomToDelete)}
                          style={[
                            styles.sheetPrimaryBtn,
                            { backgroundColor: colors.danger },
                          ]}>
                          <Text style={styles.sheetPrimaryBtnText}>
                            Eliminar sala
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={[styles.sheetDeleteTitle, { color: colors.ink }]}>
                        La sala «{roomToDelete.name}» tiene {roomToDeleteTableCount}{' '}
                        {roomToDeleteTableCount === 1 ? 'mesa' : 'mesas'}. ¿Qué deseas
                        hacer?
                      </Text>
                      <View style={styles.sheetDeleteStack}>
                        {fallbackTargetRoom ? (
                          <Pressable
                            onPress={() =>
                              handleConfirmDeleteRoom(roomToDelete, {
                                mode: 'MOVE_TABLES',
                                targetRoomId: fallbackTargetRoom.id,
                              })
                            }
                            style={[
                              styles.sheetStackBtn,
                              { backgroundColor: colors.primary },
                            ]}>
                            <Text style={styles.sheetPrimaryBtnText}>
                              Mover mesas a «{fallbackTargetRoom.name}» y eliminar
                            </Text>
                          </Pressable>
                        ) : null}

                        <Pressable
                          onPress={() =>
                            handleConfirmDeleteRoom(roomToDelete, {
                              mode: 'DELETE_TABLES',
                            })
                          }
                          style={[
                            styles.sheetStackBtn,
                            { backgroundColor: colors.danger },
                          ]}>
                          <Text style={styles.sheetPrimaryBtnText}>
                            Eliminar sala y sus {roomToDeleteTableCount}{' '}
                            {roomToDeleteTableCount === 1 ? 'mesa' : 'mesas'}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setConfirmDeleteRoomId(null)}
                          style={[
                            styles.sheetStackBtn,
                            {
                              borderWidth: 1,
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surface,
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
                      </View>
                    </>
                  )}
                </View>
              ) : (
                <View
                  style={[styles.sheetFooter, { borderTopColor: colors.border }]}>
                  <Pressable
                    onPress={() => {
                      setConfirmDeleteRoomId(null);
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

        {/* "+ Agregar" Sheet Overlay */}
        {editMode && addMenuOpen ? (
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setAddMenuOpen(false)}
            />
            <View
              style={[
                styles.addSheetCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}>
              <View
                style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                  Agregar a {activeRoom.name}
                </Text>
                <Pressable
                  onPress={() => setAddMenuOpen(false)}
                  hitSlop={8}
                  style={[styles.closeIconBtn, { backgroundColor: colors.surfaceSubtle }]}>
                  <X size={16} color={colors.ink} />
                </Pressable>
              </View>

              <View style={styles.addSheetBody}>
                <Pressable
                  onPress={() => {
                    setAddMenuOpen(false);
                    onOpenNewTable(activeRoom.id);
                  }}
                  style={[
                    styles.addTablePrimaryBtn,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.addTablePrimaryText}>Nueva mesa</Text>
                </Pressable>

                <Text
                  style={[styles.addSectionLabel, { color: colors.inkMuted }]}>
                  Elementos del croquis
                </Text>

                <View style={styles.addTileGrid}>
                  {ELEMENT_ADD_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt.type}
                      onPress={() => {
                        const createdId = onAddElement(activeRoom.id, opt.type);
                        setAddMenuOpen(false);
                        if (createdId) {
                          setSelectedTableId(null);
                          setConfirmDeleteTableId(null);
                          setSelectedElementId(createdId);
                        }
                      }}
                      style={[
                        styles.addTile,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <Plus size={14} color={colors.primary} />
                      <Text style={[styles.addTileText, { color: colors.ink }]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View
                  style={[styles.sheetHairline, { backgroundColor: colors.border }]}
                />

                <Pressable
                  onPress={() => onToggleChairs(!showChairs)}
                  style={[
                    styles.chairsToggleRow,
                    {
                      borderColor: showChairs ? colors.primaryBorder : colors.borderStrong,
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
    width: 26,
    height: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: {
    borderWidth: 2.5,
  },
});
