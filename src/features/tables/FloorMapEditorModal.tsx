import { Check, Minus, Pencil, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';
import {
  clampFloorGridConfig,
  normalizeTableShape,
} from '@/domain/tables/floorMap';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { FloorMapView } from './FloorMapView';

const SPAN_PRESETS: { spanW: number; spanH: number; label: string }[] = [
  { spanW: 1, spanH: 1, label: '1×1' },
  { spanW: 2, spanH: 1, label: '2×1' },
  { spanW: 1, spanH: 2, label: '1×2' },
  { spanW: 2, spanH: 2, label: '2×2' },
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
  onClose: () => void;
  onChangeGridSize: (cols: number, rows: number) => void;
  onToggleChairs: (next: boolean) => void;
  onMoveTable: (tableId: string, gridX: number, gridY: number) => void;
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
  onClose,
  onChangeGridSize,
  onToggleChairs,
  onMoveTable,
  onUpdateTableQuick,
  onOpenNewTable,
  onOpenEditTable,
}: FloorMapEditorModalProps) {
  const { colors } = useAppTheme();
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  if (!visible) return null;

  const selectedTable = selectedTableId
    ? (tables.find((t) => t.id === selectedTableId) ?? null)
    : null;
  const currentSpanW = selectedTable?.spanW ?? 1;
  const currentSpanH = selectedTable?.spanH ?? 1;
  const currentShape = selectedTable ? normalizeTableShape(selectedTable.shape) : 'SQUARE';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <ModalSafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]}>
        {/* Top Bar */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <Pressable
            onPress={onClose}
            style={[
              styles.doneBtn,
              { backgroundColor: colors.primary },
            ]}>
            <Check size={16} color="#FFFFFF" />
            <Text style={styles.doneBtnText}>Listo</Text>
          </Pressable>

          <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
            Editor de croquis
          </Text>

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
        </View>

        {/* Compact Scale & Options Toolbar */}
        <View
          style={[
            styles.toolbar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.toolbarScroll}>
            <View style={styles.scaleGroup}>
              <Text style={[styles.scaleLabel, { color: colors.inkSecondary }]}>
                Ancho X:
              </Text>
              <Pressable
                onPress={() => {
                  const next = clampFloorGridConfig(gridCols - 1, gridRows);
                  onChangeGridSize(next.cols, next.rows);
                }}
                style={[
                  styles.stepBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Minus size={13} color={colors.ink} />
              </Pressable>
              <Text style={[styles.scaleValue, { color: colors.ink }]}>{gridCols}</Text>
              <Pressable
                onPress={() => {
                  const next = clampFloorGridConfig(gridCols + 1, gridRows);
                  onChangeGridSize(next.cols, next.rows);
                }}
                style={[
                  styles.stepBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Plus size={13} color={colors.ink} />
              </Pressable>
            </View>

            <View style={[styles.vSep, { backgroundColor: colors.border }]} />

            <View style={styles.scaleGroup}>
              <Text style={[styles.scaleLabel, { color: colors.inkSecondary }]}>
                Largo Y:
              </Text>
              <Pressable
                onPress={() => {
                  const next = clampFloorGridConfig(gridCols, gridRows - 1);
                  onChangeGridSize(next.cols, next.rows);
                }}
                style={[
                  styles.stepBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Minus size={13} color={colors.ink} />
              </Pressable>
              <Text style={[styles.scaleValue, { color: colors.ink }]}>{gridRows}</Text>
              <Pressable
                onPress={() => {
                  const next = clampFloorGridConfig(gridCols, gridRows + 1);
                  onChangeGridSize(next.cols, next.rows);
                }}
                style={[
                  styles.stepBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Plus size={13} color={colors.ink} />
              </Pressable>
            </View>

            <View style={[styles.vSep, { backgroundColor: colors.border }]} />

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
          </ScrollView>
        </View>

        {/* Full-screen Drag Canvas */}
        <View style={styles.canvasWrap}>
          <FloorMapView
            tables={tables}
            gridCols={gridCols}
            gridRows={gridRows}
            editable
            fillHeight
            showChairs={showChairs}
            showZoneAndCapacity
            selectedTableId={selectedTableId}
            onMoveTable={onMoveTable}
            onPressTable={(tableId) => {
              setSelectedTableId((prev) => (prev === tableId ? null : tableId));
            }}
          />
        </View>

        {/* Quick-Resize / Shape Bottom Inspector or Drag Hint */}
        {selectedTable ? (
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
                (p) => p.spanW <= gridCols && p.spanH <= gridRows
              ).map((preset) => {
                const active =
                  currentSpanW === preset.spanW && currentSpanH === preset.spanH;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() =>
                      onUpdateTableQuick(selectedTable.id, {
                        name: selectedTable.name,
                        spanW: preset.spanW,
                        spanH: preset.spanH,
                      })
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
        ) : (
          <View
            style={[
              styles.hintBar,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}>
            <Text style={[styles.hintText, { color: colors.inkSecondary }]}>
              Arrastra una mesa para moverla · Toca una mesa para agrandarla (2×1, 2×2) o
              editarla
            </Text>
          </View>
        )}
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
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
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
  toolbar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  toolbarScroll: {
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 12,
  },
  scaleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scaleLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleValue: {
    fontSize: 14,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
  },
  vSep: {
    width: 1,
    height: 20,
  },
  chairsTogglePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chairsToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  canvasWrap: {
    flex: 1,
  },
  hintBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  hintText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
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
