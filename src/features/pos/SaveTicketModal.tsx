import {
  Check,
  MessageSquare,
  Send,
  Tag,
  User,
  UserPlus,
  Utensils,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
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
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedCustomer, SeedDiningTable } from '@/data/seed/taqueriaSeed';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import {
  CustomerPickerContent,
  type CreateCustomerInput,
} from './CustomerModal';

export type SaveTicketModalMode = 'SAVE_AND_SEND' | 'EDIT_META';

interface SaveTicketModalProps {
  visible: boolean;
  mode: SaveTicketModalMode;
  order: PersistedOrderRecord | null;
  diningOptionLabel?: string;
  showTableZoneAndCapacity?: boolean;
  initialTableId: string | null;
  initialOrderName: string;
  initialNotes: string;
  initialCustomerId: string | null;
  tables: readonly SeedDiningTable[];
  openOrders: readonly PersistedOrderRecord[];
  customers: readonly SeedCustomer[];
  onClose: () => void;
  onCreateCustomer: (input: CreateCustomerInput) => SeedCustomer;
  onConfirm: (params: {
    tableId: string | null;
    orderName: string;
    notes: string | null;
    customerId: string | null;
    clearActiveAfterSave: boolean;
    sendDraftsToKitchen: boolean;
  }) => Promise<void>;
}

type SaveTicketContentProps = Omit<SaveTicketModalProps, 'visible'>;

function SaveTicketContent({
  mode,
  order,
  diningOptionLabel,
  showTableZoneAndCapacity = false,
  initialTableId,
  initialOrderName,
  initialNotes,
  initialCustomerId,
  tables,
  openOrders,
  customers,
  onClose,
  onCreateCustomer,
  onConfirm,
}: SaveTicketContentProps) {
  const { colors } = useAppTheme();

  const isDefaultAutoName =
    initialOrderName.trim().startsWith('Mostrador ') ||
    initialOrderName.trim().startsWith('Ticket · ') ||
    initialOrderName.trim().startsWith('Ticket ');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(initialTableId);
  const [orderName, setOrderName] = useState<string>(
    isDefaultAutoName ? '' : initialOrderName
  );
  const [nameEditedManually, setNameEditedManually] = useState<boolean>(
    Boolean(initialOrderName.trim()) &&
      !isDefaultAutoName &&
      !tables.some((t) => t.name === initialOrderName.trim())
  );
  const [notes, setNotes] = useState<string>(initialNotes);
  const [customerId, setCustomerId] = useState<string | null>(initialCustomerId);
  const [pickingCustomer, setPickingCustomer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [clockPreview] = useState(() =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );

  const occupiedByTableId = useMemo(() => {
    const map = new Map<string, PersistedOrderRecord>();
    for (const o of openOrders) {
      if (o.tableId && o.id !== order?.id) {
        map.set(o.tableId, o);
      }
    }
    return map;
  }, [openOrders, order?.id]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? null,
    [tables, selectedTableId]
  );

  const autoPreviewName = useMemo(() => {
    const isChannelNamed =
      diningOptionLabel &&
      diningOptionLabel !== 'Aquí' &&
      diningOptionLabel.trim().length > 0;
    if (selectedTable && selectedCustomer) {
      return `${selectedTable.name} · ${selectedCustomer.name}`;
    }
    if (selectedTable) return selectedTable.name;
    if (selectedCustomer) {
      return isChannelNamed
        ? `${diningOptionLabel} · ${selectedCustomer.name}`
        : selectedCustomer.name;
    }
    return isChannelNamed
      ? `${diningOptionLabel} · ${clockPreview}`
      : `Ticket · ${clockPreview}`;
  }, [selectedTable, selectedCustomer, diningOptionLabel, clockPreview]);

  const handleSelectTable = (tbl: SeedDiningTable | null) => {
    setSelectedTableId(tbl?.id ?? null);
    if (!nameEditedManually) {
      if (tbl && selectedCustomer) {
        setOrderName(`${tbl.name} · ${selectedCustomer.name}`);
      } else if (tbl) {
        setOrderName(tbl.name);
      } else {
        setOrderName(selectedCustomer ? selectedCustomer.name : '');
      }
    }
  };

  if (pickingCustomer) {
    return (
      <CustomerPickerContent
        key={`inline-cust-${customerId ?? 'none'}`}
        customers={customers}
        selectedCustomerId={customerId}
        title="Asignar cliente al ticket"
        showBackArrow
        onBackOrClose={() => setPickingCustomer(false)}
        onSelectCustomer={(nextId) => {
          setCustomerId(nextId);
          if (!nameEditedManually) {
            const cust = nextId ? customers.find((c) => c.id === nextId) : null;
            if (selectedTable && cust) {
              setOrderName(`${selectedTable.name} · ${cust.name}`);
            } else if (selectedTable) {
              setOrderName(selectedTable.name);
            } else {
              setOrderName(cust ? cust.name : '');
            }
          }
        }}
        onCreateCustomer={(input) => {
          const created = onCreateCustomer(input);
          setCustomerId(created.id);
          if (!nameEditedManually) {
            setOrderName(
              selectedTable ? `${selectedTable.name} · ${created.name}` : created.name
            );
          }
          return created;
        }}
      />
    );
  }

  const handleConfirm = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onConfirm({
        tableId: selectedTableId,
        orderName: orderName.trim(),
        notes: notes.trim() || null,
        customerId,
        clearActiveAfterSave: mode === 'SAVE_AND_SEND',
        sendDraftsToKitchen: mode === 'SAVE_AND_SEND',
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const draftItemsCount = order
    ? order.items.filter((i) => i.prepStatus === 'DRAFT' && !i.parentItemId).length
    : 0;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.headerLeft}>
          <Text style={[styles.title, { color: colors.ink }]}>
            {mode === 'SAVE_AND_SEND'
              ? 'Guardar ticket abierto'
              : 'Personalizar ticket'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
            {order
              ? `${order.displayNumber} · Total ${formatCurrencyCents(order.totalCents)}${
                  draftItemsCount > 0 ? ` · ${draftItemsCount} artículo(s) nuevos` : ''
                }`
              : 'Asigna una mesa, nombre personalizado o cliente (opcional)'}
          </Text>
        </View>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <X size={20} color={colors.inkSecondary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Section 1: Predefined tables */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Utensils size={15} color={colors.primary} />
            <Text style={[styles.sectionLabel, { color: colors.ink }]}>
              Asignar a mesa predefinida (opcional)
            </Text>
          </View>

          <View style={styles.tablesGrid}>
            <Pressable
              onPress={() => handleSelectTable(null)}
              style={[
                styles.tableCard,
                {
                  borderColor:
                    selectedTableId === null ? colors.primary : colors.border,
                  backgroundColor:
                    selectedTableId === null
                      ? colors.primarySoft
                      : colors.surfaceSubtle,
                },
              ]}>
              <View style={styles.tableCardTop}>
                <Text
                  style={[
                    styles.tableName,
                    {
                      color:
                        selectedTableId === null ? colors.primary : colors.ink,
                    },
                  ]}>
                  Sin mesa
                </Text>
                {selectedTableId === null ? (
                  <Check size={14} color={colors.primary} />
                ) : null}
              </View>
              <Text style={[styles.tableSub, { color: colors.inkMuted }]}>
                {diningOptionLabel && diningOptionLabel !== 'Aquí'
                  ? diningOptionLabel
                  : 'Para llevar / Directo'}
              </Text>
            </Pressable>

            {tables.map((tbl) => {
              const occupiedOrder = occupiedByTableId.get(tbl.id);
              const isOccupied = Boolean(occupiedOrder);
              const isSelected = selectedTableId === tbl.id;
              const accent = tbl.color ?? colors.primary;
              const isRound = tbl.shape === 'ROUND';

              return (
                <Pressable
                  key={tbl.id}
                  disabled={isOccupied}
                  onPress={() => handleSelectTable(tbl)}
                  style={[
                    styles.tableCard,
                    {
                      borderColor: isSelected
                        ? colors.primary
                        : isOccupied
                          ? colors.warningBorder
                          : colors.border,
                      backgroundColor: isSelected
                        ? colors.primarySoft
                        : isOccupied
                          ? colors.warningSoft
                          : colors.surfaceSubtle,
                    },
                    isOccupied && styles.occupiedCard,
                  ]}>
                  <View style={styles.tableCardTop}>
                    <View style={styles.tableNameRow}>
                      <View
                        style={[
                          styles.tableColorMarker,
                          isRound && styles.tableColorRound,
                          { backgroundColor: isOccupied ? colors.warning : accent },
                        ]}
                      />
                      <Text
                        style={[
                          styles.tableName,
                          {
                            color: isSelected
                              ? colors.primary
                              : isOccupied
                                ? colors.warning
                                : colors.ink,
                          },
                        ]}
                        numberOfLines={1}>
                        {tbl.name}
                      </Text>
                    </View>
                    {isSelected ? <Check size={14} color={colors.primary} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.tableSub,
                      {
                        color: isOccupied
                          ? colors.warning
                          : isSelected
                            ? colors.primary
                            : colors.success,
                      },
                    ]}
                    numberOfLines={1}>
                    {isOccupied
                      ? `Ocupada`
                      : showTableZoneAndCapacity && tbl.zone
                        ? `Libre · ${tbl.zone}`
                        : 'Libre'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Section 2: Custom ticket name */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Tag size={15} color={colors.primary} />
            <Text style={[styles.sectionLabel, { color: colors.ink }]}>
              Nombre del ticket (opcional)
            </Text>
          </View>
          <View style={styles.inputWrap}>
            <TextInput
              value={orderName}
              onChangeText={(txt) => {
                setOrderName(txt);
                setNameEditedManually(txt.trim().length > 0);
              }}
              placeholder={`Automático: ${autoPreviewName}`}
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            {orderName.length > 0 ? (
              <Pressable
                onPress={() => {
                  setOrderName('');
                  setNameEditedManually(false);
                }}
                style={styles.clearInputBtn}
                hitSlop={8}>
                <X size={15} color={colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Section 3: Optional Customer assignment / creation */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <User size={15} color={colors.primary} />
            <Text style={[styles.sectionLabel, { color: colors.ink }]}>
              Cliente (opcional)
            </Text>
          </View>

          {selectedCustomer ? (
            <View
              style={[
                styles.customerSummaryCard,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <View style={styles.customerSummaryLeft}>
                <Text style={[styles.customerSummaryName, { color: colors.ink }]}>
                  {selectedCustomer.name}
                </Text>
                {selectedCustomer.phone ? (
                  <Text style={[styles.customerSummarySub, { color: colors.inkSecondary }]}>
                    {selectedCustomer.phone}
                  </Text>
                ) : null}
              </View>
              <View style={styles.customerSummaryActions}>
                <Pressable
                  onPress={() => setPickingCustomer(true)}
                  style={[
                    styles.miniActionBtn,
                    { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
                  ]}>
                  <Text style={[styles.miniActionText, { color: colors.primary }]}>
                    Cambiar
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setCustomerId(null)}
                  style={[
                    styles.miniActionBtn,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <X size={14} color={colors.danger} />
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => setPickingCustomer(true)}
              style={({ pressed }) => [
                styles.customerPickerBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
                pressed && { backgroundColor: colors.surfaceMuted },
              ]}>
              <UserPlus size={16} color={colors.primary} />
              <Text style={[styles.customerPickerText, { color: colors.primary }]}>
                Asignar cliente existente o crear nuevo
              </Text>
            </Pressable>
          )}
        </View>

        {/* Section 4: Ticket comment */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <MessageSquare size={15} color={colors.primary} />
            <Text style={[styles.sectionLabel, { color: colors.ink }]}>
              Comentario del ticket (opcional)
            </Text>
          </View>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Ej. Traer bebidas primero, cuenta junta..."
            placeholderTextColor={colors.inkMuted}
            multiline
            numberOfLines={2}
            style={[
              styles.input,
              styles.notesInput,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <Pressable
          onPress={onClose}
          style={[
            styles.cancelBtn,
            { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Text style={[styles.cancelBtnText, { color: colors.ink }]}>Cancelar</Text>
        </Pressable>

        <Pressable
          disabled={isSaving}
          onPress={() => void handleConfirm()}
          style={({ pressed }) => [
            styles.confirmBtn,
            { backgroundColor: colors.primary },
            pressed && { backgroundColor: colors.primaryPressed },
            isSaving && { opacity: 0.6 },
          ]}>
          {mode === 'SAVE_AND_SEND' ? (
            <Send size={16} color="#FFFFFF" />
          ) : (
            <Check size={16} color="#FFFFFF" />
          )}
          <Text style={styles.confirmBtnText}>
            {mode === 'SAVE_AND_SEND'
              ? 'Guardar y enviar a cocina'
              : 'Guardar cambios'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function SaveTicketModal({
  visible,
  mode,
  order,
  diningOptionLabel,
  showTableZoneAndCapacity = false,
  initialTableId,
  initialOrderName,
  initialNotes,
  initialCustomerId,
  tables,
  openOrders,
  customers,
  onClose,
  onCreateCustomer,
  onConfirm,
}: SaveTicketModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <SaveTicketContent
            key={`${mode}-${order?.id ?? 'draft'}-${initialTableId ?? 'none'}-${initialCustomerId ?? 'none'}`}
            mode={mode}
            order={order}
            diningOptionLabel={diningOptionLabel}
            showTableZoneAndCapacity={showTableZoneAndCapacity}
            initialTableId={initialTableId}
            initialOrderName={initialOrderName}
            initialNotes={initialNotes}
            initialCustomerId={initialCustomerId}
            tables={tables}
            openOrders={openOrders}
            customers={customers}
            onClose={onClose}
            onCreateCustomer={onCreateCustomer}
            onConfirm={onConfirm}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 580,
    height: '86%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  container: {
    width: '100%',
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    padding: 18,
    gap: 18,
  },
  section: {
    gap: 9,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  tablesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tableCard: {
    width: '31.5%',
    minWidth: 130,
    flexGrow: 1,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1.5,
    gap: 3,
  },
  occupiedCard: {
    opacity: 0.6,
  },
  tableCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  tableNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  tableColorMarker: {
    width: 11,
    height: 11,
    borderRadius: 3,
  },
  tableColorRound: {
    borderRadius: 999,
  },
  tableName: {
    fontSize: 14,
    fontWeight: '800',
  },
  tableSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  inputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  clearInputBtn: {
    position: 'absolute',
    right: 10,
    padding: 4,
  },
  notesInput: {
    minHeight: 62,
    textAlignVertical: 'top',
  },
  customerPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  customerPickerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  customerSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 11,
    borderWidth: 1,
  },
  customerSummaryLeft: {
    flex: 1,
    gap: 2,
  },
  customerSummaryName: {
    fontSize: 14,
    fontWeight: '800',
  },
  customerSummarySub: {
    fontSize: 12,
  },
  customerSummaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniActionBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 11,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
