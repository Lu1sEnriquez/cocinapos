import { Check, Eye, Pencil, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';
import {
  MAX_FLOOR_COLS,
  MAX_FLOOR_ROWS,
  normalizeTableShape,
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

interface FloorMapEditorModalProps {
  visible: boolean;
  tables: readonly SeedDiningTable[];
  gridCols: number;
  gridRows: number;
  showChairs: boolean;
  initialEditMode?: boolean;
  onClose: () => void;
  onToggleChairs: (next: boolean) => void;
  onMoveTable: (tableId: string, gridX: number, gridY: number) => void;
  onResizeTable: (tableId: string, spanW: number, spanH: number) => void;
  onUpdateTableQuick: (
    tableId: string,
    patch: {
      name: string;
      shape?: TableShape;
      spanW?: number;
      spanH?: number;
    }
  ) => void;
  onOpenNewTable: () => void;
  onOpenEditTable: (tableId: string) => void;
}

export function FloorMapEditorModal({
  visible,
  tables,
  gridCols,
  gridRows,
  showChairs,
  initialEditMode = false,
  onClose,
  onToggleChairs,
  onMoveTable,
  onResizeTable,
  onUpdateTableQuick,
  onOpenNewTable,
  onOpenEditTable,
}: FloorMapEditorModalProps) {
  const { colors } = useAppTheme();
  const [editMode, setEditMode] = useState(initialEditMode);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  if (!visible) return null;

  const selectedTable =
    editMode && selectedTableId
      ? (tables.find((t) => t.id === selectedTableId) ?? null)
      : null;
  const currentSpanW = selectedTable?.spanW ?? 2;
  const currentSpanH = selectedTable?.spanH ?? 2;
  const currentShape = selectedTable ? normalizeTableShape(selectedTable.shape) : 'SQUARE';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <ModalSafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]}>
        {/* Clean Header: View Mode vs Edit Mode */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <Pressable
            onPress={onClose}
            style={[
              styles.closeIconBtn,
              { backgroundColor: colors.surfaceSubtle },
            ]}>
            <X size={18} color={colors.ink} />
          </Pressable>

          <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
            {editMode ? 'Editando croquis' : 'Mapa del salón'}
          </Text>

          <View style={styles.headerRight}>
            {editMode ? (
              <Pressable
                onPress={onOpenNewTable}
                style={[
                  styles.addBtn,
                  {
                    borderColor: colors.primaryBorder,
                    backgroundColor: colors.primarySoft,
                  },
                ]}>
                <Plus size={15} color={colors.primary} />
                <Text style={[styles.addBtnText, { color: colors.primary }]}>Mesa</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                setEditMode((prev) => !prev);
                setSelectedTableId(null);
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

        {/* Secondary minimal options strip only when editing */}
        {editMode ? (
          <View
            style={[
              styles.editStrip,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <Text style={[styles.editStripHint, { color: colors.inkSecondary }]} numberOfLines={1}>
              Arrastra mesas para moverlas o juntarlas · Toca una para estirar su forma
            </Text>
            <Pressable
              onPress={() => onToggleChairs(!showChairs)}
              style={[
                styles.chairsTogglePill,
                {
                  borderColor: showChairs ? colors.primary : colors.borderStrong,
                  backgroundColor: showChairs
                    ? colors.primarySoft
                    : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.chairsToggleText,
                  { color: showChairs ? colors.primary : colors.inkSecondary },
                ]}>
                {showChairs ? 'Con sillas' : 'Sin sillas'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Full-screen Map Canvas */}
        <View style={styles.canvasWrap}>
          <FloorMapView
            tables={tables}
            gridCols={gridCols}
            gridRows={gridRows}
            editable={editMode}
            fillHeight
            showChairs={showChairs}
            showZoneAndCapacity
            selectedTableId={selectedTableId}
            onMoveTable={onMoveTable}
            onResizeTable={onResizeTable}
            onPressTable={(tableId) => {
              if (!editMode) {
                setEditMode(true);
              }
              setSelectedTableId((prev) => (prev === tableId ? null : tableId));
            }}
          />
        </View>

        {/* Selected table quick shape/size bar in edit mode */}
        {editMode && selectedTable ? (
          <View
            style={[
              styles.inspectorBar,
              { backgroundColor: colors.surface, borderTopColor: colors.borderStrong },
            ]}>
            <View style={styles.inspectorHeader}>
              <Text style={[styles.inspectorTitle, { color: colors.ink }]} numberOfLines={1}>
                {selectedTable.name} · {selectedTable.capacity}p · ({currentSpanW}×{currentSpanH})
              </Text>
              <View style={styles.inspectorHeaderActions}>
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
                    Editar detalle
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
        ) : !editMode ? (
          <View
            style={[
              styles.viewFooter,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}>
            <Eye size={14} color={colors.inkMuted} />
            <Text style={[styles.viewFooterText, { color: colors.inkSecondary }]}>
              Vista previa ({tables.length} mesas) · Toca Editar para mover, unir o agregar
            </Text>
          </View>
        ) : null}
      </ModalSafeAreaView>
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
  editStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 10,
  },
  editStripHint: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  chairsTogglePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  chairsToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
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
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    gap: 9,
  },
  inspectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inspectorTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  inspectorHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
});
