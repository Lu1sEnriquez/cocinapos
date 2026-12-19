import {
  Check,
  Eye,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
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

const WALL_SPAN_PRESETS: { spanW: number; spanH: number; label: string }[] = [
  { spanW: 4, spanH: 1, label: 'Muro 4' },
  { spanW: 8, spanH: 1, label: 'Muro 8' },
  { spanW: 1, spanH: 4, label: 'Alto 4' },
  { spanW: 1, spanH: 8, label: 'Alto 8' },
];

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
  onDeleteRoom: (roomId: string) => void;
  onMoveTable: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable: (tableId: string, spanW: number, spanH: number) => void;
  onRotateTable: (tableId: string) => void;
  onUpdateTableQuick: (
    tableId: string,
    patch: {
      name: string;
      shape?: TableShape;
      spanW?: number;
      spanH?: number;
    }
  ) => void;
  onAddElement: (roomId: string, type: FloorElementType) => string | null;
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
  onMoveTable,
  onResizeTable,
  onRotateTable,
  onUpdateTableQuick,
  onAddElement,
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
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    () => initialRoomId ?? rooms[0]?.id ?? ''
  );
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [roomPromptMode, setRoomPromptMode] = useState<'ADD' | 'RENAME' | null>(
    null
  );
  const [roomNameInput, setRoomNameInput] = useState('');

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

  const handleSubmitRoomPrompt = () => {
    const clean = roomNameInput.trim();
    if (!clean) {
      onToast('Escribe el nombre del salón o piso.');
      return;
    }
    if (roomPromptMode === 'ADD') {
      const created = onAddRoom(clean);
      if (created) {
        setActiveRoomId(created.id);
        setSelectedTableId(null);
        setSelectedElementId(null);
        onToast(`Salón "${created.name}" creado`);
      }
    } else if (roomPromptMode === 'RENAME') {
      onRenameRoom(activeRoom.id, clean);
      onToast('Salón renombrado');
    }
    setRoomPromptMode(null);
    setRoomNameInput('');
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        <ModalSafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]}>
          {/* Clean 1-row Header */}
          <View
            style={[
              styles.header,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <Pressable
              onPress={onClose}
              style={[styles.closeIconBtn, { backgroundColor: colors.surfaceSubtle }]}>
              <X size={18} color={colors.ink} />
            </Pressable>

            <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
              {activeRoom.name}
            </Text>

            <View style={styles.headerRight}>
              {editMode ? (
                <Pressable
                  onPress={() => setAddMenuOpen((prev) => !prev)}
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
                  setRoomPromptMode(null);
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

          {/* Rooms / Floors Tabs (Single compact row) */}
          <View
            style={[
              styles.roomBar,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.roomScroll}>
              {rooms.map((rm) => {
                const active = rm.id === activeRoom.id;
                const count = tables.filter((t) => t.roomId === rm.id).length;
                return (
                  <Pressable
                    key={rm.id}
                    onPress={() => {
                      setActiveRoomId(rm.id);
                      setSelectedTableId(null);
                      setSelectedElementId(null);
                    }}
                    style={[
                      styles.roomPill,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active
                          ? colors.primary
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.roomPillText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {rm.name} ({count})
                    </Text>
                  </Pressable>
                );
              })}

              {editMode ? (
                <>
                  <Pressable
                    onPress={() => {
                      setRoomNameInput('');
                      setRoomPromptMode('ADD');
                      setAddMenuOpen(false);
                    }}
                    style={[
                      styles.roomAddChip,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Plus size={13} color={colors.primary} />
                    <Text style={[styles.roomAddText, { color: colors.primary }]}>
                      Salón
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setRoomNameInput(activeRoom.name);
                      setRoomPromptMode('RENAME');
                      setAddMenuOpen(false);
                    }}
                    style={[
                      styles.roomIconChip,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Pencil size={12} color={colors.inkSecondary} />
                  </Pressable>

                  {rooms.length > 1 && roomTables.length === 0 ? (
                    <Pressable
                      onPress={() => {
                        try {
                          onDeleteRoom(activeRoom.id);
                          const nextRoom = rooms.find((r) => r.id !== activeRoom.id);
                          if (nextRoom) setActiveRoomId(nextRoom.id);
                          onToast('Salón eliminado');
                        } catch (err) {
                          onToast(
                            err instanceof Error ? err.message : 'No se pudo eliminar.'
                          );
                        }
                      }}
                      style={[
                        styles.roomIconChip,
                        {
                          borderColor: colors.dangerBorder,
                          backgroundColor: colors.dangerSoft,
                        },
                      ]}>
                      <Trash2 size={12} color={colors.danger} />
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </ScrollView>
          </View>

          {/* Collapsible "+ Agregar" Tray (only when user taps Agregar) */}
          {editMode && addMenuOpen ? (
            <View
              style={[
                styles.addDrawer,
                { backgroundColor: colors.surface, borderBottomColor: colors.border },
              ]}>
              <View style={styles.addDrawerGrid}>
                <Pressable
                  onPress={() => {
                    setAddMenuOpen(false);
                    onOpenNewTable(activeRoom.id);
                  }}
                  style={[
                    styles.addOptionPrimary,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={styles.addOptionPrimaryText}>Nueva mesa</Text>
                </Pressable>

                {ELEMENT_ADD_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.type}
                    onPress={() => {
                      const createdId = onAddElement(activeRoom.id, opt.type);
                      setAddMenuOpen(false);
                      if (createdId) {
                        setSelectedTableId(null);
                        setSelectedElementId(createdId);
                      }
                    }}
                    style={[
                      styles.addOptionChip,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Plus size={13} color={colors.inkSecondary} />
                    <Text style={[styles.addOptionText, { color: colors.ink }]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}

                <Pressable
                  onPress={() => onToggleChairs(!showChairs)}
                  style={[
                    styles.addOptionChip,
                    {
                      borderColor: showChairs ? colors.primary : colors.borderStrong,
                      backgroundColor: showChairs
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.addOptionText,
                      { color: showChairs ? colors.primary : colors.inkSecondary },
                    ]}>
                    {showChairs ? 'Ocultar sillas' : 'Mostrar sillas'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Inline Room Create / Rename Strip */}
          {roomPromptMode ? (
            <View
              style={[
                styles.roomPromptRow,
                { backgroundColor: colors.surface, borderBottomColor: colors.border },
              ]}>
              <TextInput
                value={roomNameInput}
                onChangeText={setRoomNameInput}
                placeholder="Ej. Piso 2, Terraza, VIP..."
                placeholderTextColor={colors.inkMuted}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleSubmitRoomPrompt}
                style={[
                  styles.roomInput,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
              <Pressable
                onPress={handleSubmitRoomPrompt}
                style={[styles.roomSaveBtn, { backgroundColor: colors.primary }]}>
                <Check size={15} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => {
                  setRoomPromptMode(null);
                  setRoomNameInput('');
                }}
                style={[
                  styles.roomCancelBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <X size={15} color={colors.inkSecondary} />
              </Pressable>
            </View>
          ) : null}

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
                setSelectedTableId((prev) => (prev === tableId ? null : tableId));
              }}
              onPressElement={(elId) => {
                setAddMenuOpen(false);
                if (!editMode) return;
                setSelectedTableId(null);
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
                <Text style={[styles.inspectorTitle, { color: colors.ink }]} numberOfLines={1}>
                  {selectedTable.name} · {selectedTable.capacity}p
                </Text>
                <View style={styles.inspectorHeaderActions}>
                  <Pressable
                    onPress={() => onRotateTable(selectedTable.id)}
                    style={[
                      styles.iconActionBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <RotateCw size={14} color={colors.ink} />
                    <Text style={[styles.iconActionText, { color: colors.ink }]}>
                      Rotar
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onOpenEditTable(selectedTable.id)}
                    style={[
                      styles.editFullBtn,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Pencil size={13} color={colors.primary} />
                    <Text style={[styles.editFullText, { color: colors.primary }]}>
                      Detalle
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setSelectedTableId(null)}
                    hitSlop={8}
                    style={[styles.deselectBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <X size={15} color={colors.inkSecondary} />
                  </Pressable>
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.inspectorControls}>
                <Text style={[styles.miniLabel, { color: colors.inkMuted }]}>Tamaño:</Text>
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

                <View style={[styles.vSep, { backgroundColor: colors.border }]} />

                <Text style={[styles.miniLabel, { color: colors.inkMuted }]}>Forma:</Text>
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
              </ScrollView>
            </View>
          ) : editMode && selectedElement ? (
            <View
              style={[
                styles.inspectorBar,
                { backgroundColor: colors.surface, borderTopColor: colors.borderStrong },
              ]}>
              <View style={styles.inspectorHeader}>
                <Text style={[styles.inspectorTitle, { color: colors.ink }]} numberOfLines={1}>
                  Elemento ({selectedElement.spanW}×{selectedElement.spanH})
                </Text>
                <View style={styles.inspectorHeaderActions}>
                  <Pressable
                    onPress={() =>
                      onRotateElement(activeRoom.id, selectedElement.id)
                    }
                    style={[
                      styles.iconActionBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <RotateCw size={14} color={colors.ink} />
                    <Text style={[styles.iconActionText, { color: colors.ink }]}>
                      Rotar
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      onDeleteElement(activeRoom.id, selectedElement.id);
                      setSelectedElementId(null);
                    }}
                    style={[
                      styles.editFullBtn,
                      {
                        borderColor: colors.dangerBorder,
                        backgroundColor: colors.dangerSoft,
                      },
                    ]}>
                    <Trash2 size={13} color={colors.danger} />
                    <Text style={[styles.editFullText, { color: colors.danger }]}>
                      Quitar
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setSelectedElementId(null)}
                    hitSlop={8}
                    style={[styles.deselectBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <X size={15} color={colors.inkSecondary} />
                  </Pressable>
                </View>
              </View>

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
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.inspectorControls}>
                  {WALL_SPAN_PRESETS.map((wp) => (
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
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}>
                      <Text style={[styles.inspectorChipText, { color: colors.ink }]}>
                        {wp.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </View>
          ) : !editMode ? (
            <View
              style={[
                styles.viewFooter,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}>
              <Eye size={14} color={colors.inkMuted} />
              <Text style={[styles.viewFooterText, { color: colors.inkSecondary }]}>
                {roomTables.length} mesa(s) · Pellizca con 2 dedos para zoom
              </Text>
            </View>
          ) : null}
        </ModalSafeAreaView>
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  roomBar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  roomScroll: {
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
  },
  roomPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  roomPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  roomAddChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roomAddText: {
    fontSize: 12,
    fontWeight: '800',
  },
  roomIconChip: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addDrawer: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  addDrawerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addOptionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  addOptionPrimaryText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  addOptionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  addOptionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  roomPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  roomInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
    fontSize: 13.5,
  },
  roomSaveBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomCancelBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderTopWidth: 1,
    gap: 9,
  },
  inspectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 8,
  },
  inspectorTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  inspectorHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  iconActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  editFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  editFullText: {
    fontSize: 12,
    fontWeight: '800',
  },
  deselectBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inspectorControls: {
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 7,
  },
  vSep: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  inspectorChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  inspectorChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  elementInspectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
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
});
