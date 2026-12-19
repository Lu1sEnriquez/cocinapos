import { Check, Minus, Plus, Trash2, Utensils, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { SeedDiningTable, TableShape } from '@/data/seed/taqueriaSeed';
import {
  getDefaultTableSpan,
  normalizeTableShape,
  TABLE_COLOR_PRESETS,
} from '@/domain/tables/floorMap';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { TableShapeSvg } from './TableShapeSvg';

const SHAPE_OPTIONS: { id: TableShape; label: string }[] = [
  { id: 'SQUARE', label: 'Cuadrada' },
  { id: 'RECTANGLE', label: 'Rectangular' },
  { id: 'ROUND', label: 'Redonda' },
  { id: 'OVAL', label: 'Óvalo' },
];

const SPAN_OPTIONS: { spanW: number; spanH: number; label: string }[] = [
  { spanW: 2, spanH: 2, label: 'Normal (1)' },
  { spanW: 4, spanH: 2, label: 'Ancha (2)' },
  { spanW: 6, spanH: 2, label: 'Larga (3)' },
  { spanW: 2, spanH: 4, label: 'Vertical' },
  { spanW: 4, spanH: 4, label: 'Grande (4)' },
];

const QUICK_CAPACITIES = [2, 4, 6, 8, 10, 12];

interface TableEditorModalProps {
  visible: boolean;
  table: SeedDiningTable | null;
  defaultZone?: string;
  existingZones: readonly string[];
  maxCols: number;
  maxRows: number;
  suggestedName?: string;
  showChairs?: boolean;
  onClose: () => void;
  onSave: (input: {
    tableId?: string;
    name: string;
    zone: string;
    capacity: number;
    color: string;
    shape: TableShape;
    spanW: number;
    spanH: number;
  }) => void;
  onDelete?: (tableId: string) => void;
  onToast: (message: string) => void;
}

function TableEditorForm({
  table,
  defaultZone,
  existingZones,
  maxCols,
  maxRows,
  suggestedName,
  showChairs = false,
  onClose,
  onSave,
  onDelete,
  onToast,
}: Omit<TableEditorModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const initialShape = normalizeTableShape(table?.shape);
  const initialDefaults = getDefaultTableSpan(initialShape);

  const [name, setName] = useState(table?.name ?? '');
  const [zone, setZone] = useState(table?.zone ?? defaultZone ?? 'Salón');
  const [capacity, setCapacity] = useState(table?.capacity ?? 4);
  const [color, setColor] = useState(table?.color ?? TABLE_COLOR_PRESETS[0]);
  const [shape, setShape] = useState<TableShape>(initialShape);
  const [spanW, setSpanW] = useState(
    Math.min(maxCols, table?.spanW ?? initialDefaults.spanW)
  );
  const [spanH, setSpanH] = useState(
    Math.min(maxRows, table?.spanH ?? initialDefaults.spanH)
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fallbackName = (suggestedName ?? '').trim() || 'Mesa 1';

  const handleSelectShape = (nextShape: TableShape) => {
    setShape(nextShape);
    const defaults = getDefaultTableSpan(nextShape);
    setSpanW(Math.min(maxCols, defaults.spanW));
    setSpanH(Math.min(maxRows, defaults.spanH));
  };

  const handleConfirm = (keepOpenForAnother = false) => {
    const resolvedName = name.trim() || (!table ? fallbackName : '');
    if (!resolvedName) {
      const msg = 'Escribe el nombre de la mesa (ej. Mesa 1)';
      setValidationError(msg);
      onToast(msg);
      return;
    }
    setValidationError(null);
    onSave({
      tableId: table?.id,
      name: resolvedName,
      zone: zone.trim(),
      capacity: Math.max(1, Math.min(24, capacity)),
      color,
      shape,
      spanW: Math.min(maxCols, Math.max(1, spanW)),
      spanH: Math.min(maxRows, Math.max(1, spanH)),
    });
    if (keepOpenForAnother && !table) {
      setName('');
      setConfirmingDelete(false);
      return;
    }
    onClose();
  };

  const previewW = spanW > spanH ? 196 : spanH > spanW ? 116 : 136;
  const previewH = spanH > spanW ? 176 : spanW > spanH ? 106 : 136;

  const sheetBody = (
    <View
      style={[
        styles.sheet,
        isFullScreen
          ? [styles.sheetFull, { backgroundColor: colors.canvas }]
          : [
              styles.sheetCard,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ],
      ]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.headerTitleRow}>
          <Utensils size={18} color={colors.primary} />
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            {table ? `Editar ${table.name}` : 'Nueva mesa'}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
          <X size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {/* Live Preview */}
        <View
          style={[
            styles.previewBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          <TableShapeSvg
            table={{
              name: name.trim() || (!table ? fallbackName : 'Mesa'),
              zone: zone.trim(),
              capacity,
              color,
              shape,
              spanW,
              spanH,
            }}
            width={previewW}
            height={previewH}
            showChairs={showChairs}
            showZoneAndCapacity
          />
          <Text style={[styles.previewHint, { color: colors.inkMuted }]}>
            Vista previa · {capacity} {capacity === 1 ? 'silla' : 'sillas'}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Nombre</Text>
            <TextInput
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (validationError) setValidationError(null);
              }}
              placeholder={!table ? fallbackName : 'Ej. Mesa 1, Terraza 2...'}
              placeholderTextColor={colors.inkMuted}
              returnKeyType="done"
              style={[
                styles.input,
                {
                  borderColor: validationError ? colors.danger : colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            {!table && !name.trim() ? (
              <Text style={[styles.helperHint, { color: colors.inkMuted }]}>
                Si lo dejas vacío se creará como «{fallbackName}».
              </Text>
            ) : null}
          </View>

          {validationError ? (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
              ]}>
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {validationError}
              </Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Sala</Text>
            <TextInput
              value={zone}
              onChangeText={setZone}
              placeholder="Ej. Salón, Terraza, Barra..."
              placeholderTextColor={colors.inkMuted}
              returnKeyType="done"
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            {existingZones.length > 0 ? (
              <View style={styles.chipRow}>
                {existingZones.map((z) => {
                  const active = zone.trim().toLowerCase() === z.toLowerCase();
                  return (
                    <Pressable
                      key={z}
                      onPress={() => setZone(z)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.primary : colors.inkSecondary },
                        ]}>
                        {z}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Forma de mesa</Text>
            <View style={styles.chipRow}>
              {SHAPE_OPTIONS.map((opt) => {
                const active = shape === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => handleSelectShape(opt.id)}
                    style={[
                      styles.chip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Sillas / Comensales
            </Text>
            <View style={styles.stepperRow}>
              <Pressable
                onPress={() => setCapacity((c) => Math.max(1, c - 1))}
                style={[
                  styles.stepBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Minus size={16} color={colors.ink} />
              </Pressable>
              <Text style={[styles.stepValue, { color: colors.ink }]}>
                {capacity} {capacity === 1 ? 'persona' : 'personas'}
              </Text>
              <Pressable
                onPress={() => setCapacity((c) => Math.min(24, c + 1))}
                style={[
                  styles.stepBtn,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
                ]}>
                <Plus size={16} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.chipRow}>
              {QUICK_CAPACITIES.map((num) => {
                const active = capacity === num;
                return (
                  <Pressable
                    key={num}
                    onPress={() => setCapacity(num)}
                    style={[
                      styles.chip,
                      {
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.primary : colors.inkSecondary },
                      ]}>
                      {num}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Tamaño en el croquis
            </Text>
            <View style={styles.chipRow}>
              {SPAN_OPTIONS.filter(
                (opt) => opt.spanW <= maxCols && opt.spanH <= maxRows
              ).map((opt) => {
                const active = spanW === opt.spanW && spanH === opt.spanH;
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => {
                      setSpanW(opt.spanW);
                      setSpanH(opt.spanH);
                    }}
                    style={[
                      styles.chip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Color</Text>
            <View style={styles.swatchRow}>
              {TABLE_COLOR_PRESETS.map((hex) => (
                <Pressable
                  key={hex}
                  onPress={() => setColor(hex)}
                  style={[
                    styles.colorDot,
                    { backgroundColor: hex },
                    color === hex && styles.colorDotSelected,
                  ]}>
                  {color === hex ? (
                    <Check size={14} color="#FFFFFF" strokeWidth={3} />
                  ) : null}
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        {table && onDelete && confirmingDelete ? (
          <View style={styles.confirmDeleteRow}>
            <Text style={[styles.confirmDeleteText, { color: colors.danger }]}>
              ¿Eliminar mesa?
            </Text>
            <Pressable
              onPress={() => setConfirmingDelete(false)}
              style={[
                styles.cancelBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
              ]}>
              <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>
                Cancelar
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setConfirmingDelete(false);
                onDelete(table.id);
              }}
              style={[styles.confirmDeleteBtn, { backgroundColor: colors.danger }]}>
              <Trash2 size={14} color="#FFFFFF" />
              <Text style={styles.saveText}>Eliminar</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {table && onDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Eliminar mesa"
                onPress={() => setConfirmingDelete(true)}
                style={[
                  styles.deleteBtn,
                  { borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft },
                ]}>
                <Trash2 size={16} color={colors.danger} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={onClose}
              style={[
                styles.cancelBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
              ]}>
              <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>Cancelar</Text>
            </Pressable>
            {!table ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Crear mesa y agregar otra"
                onPress={() => handleConfirm(true)}
                style={[
                  styles.addAnotherBtn,
                  { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
                ]}>
                <Plus size={15} color={colors.primary} />
                <Text style={[styles.addAnotherText, { color: colors.primary }]}>
                  Otra
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => handleConfirm(false)}
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
              <Check size={16} color="#FFFFFF" />
              <Text style={styles.saveText}>
                {table ? 'Guardar' : 'Crear mesa'}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );

  if (isFullScreen) {
    return (
      <ModalSafeAreaView
        avoidKeyboard
        style={[styles.fullRoot, { backgroundColor: colors.surface }]}>
        {sheetBody}
      </ModalSafeAreaView>
    );
  }

  return (
    <ModalSafeBackdrop isFullScreen={false} avoidKeyboard style={styles.backdrop}>
      {sheetBody}
    </ModalSafeBackdrop>
  );
}

export function TableEditorModal({
  visible,
  table,
  defaultZone,
  existingZones,
  maxCols,
  maxRows,
  suggestedName,
  showChairs = false,
  onClose,
  onSave,
  onDelete,
  onToast,
}: TableEditorModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={onClose}>
      <TableEditorForm
        key={`${table?.id ?? 'new-table'}-${defaultZone ?? 'default'}`}
        table={table}
        defaultZone={defaultZone}
        existingZones={existingZones}
        maxCols={maxCols}
        maxRows={maxRows}
        suggestedName={suggestedName}
        showChairs={showChairs}
        onClose={onClose}
        onSave={onSave}
        onDelete={onDelete}
        onToast={onToast}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    overflow: 'hidden',
  },
  sheetFull: {
    flex: 1,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '90%',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexShrink: 1,
  },
  body: {
    padding: 16,
    gap: 12,
  },
  previewBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
  },
  previewHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontSize: 15,
    fontWeight: '800',
    minWidth: 96,
    textAlign: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  deleteBtn: {
    width: 44,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 11,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  helperHint: {
    fontSize: 12,
    marginTop: 2,
  },
  confirmDeleteRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  confirmDeleteText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  confirmDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 11,
  },
  addAnotherBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
  },
  addAnotherText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
});
