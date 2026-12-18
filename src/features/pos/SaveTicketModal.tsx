import {
  ArrowLeft,
  Search,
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
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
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
    initialOrderName.trim().startsWith('Ticket - ') ||
    initialOrderName.trim().startsWith('Ticket ');

  const [step, setStep] = useState<'PICK_TABLE' | 'CUSTOM_FORM'>(() =>
    mode === 'SAVE_AND_SEND' && tables.length > 0 ? 'PICK_TABLE' : 'CUSTOM_FORM'
  );
  const [tableQuery, setTableQuery] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(initialTableId);
  const [clockPreview] = useState(() =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );

  const defaultCustomLabel = useMemo(() => {
    const isChannelNamed =
      diningOptionLabel &&
      diningOptionLabel !== 'Aquí' &&
      diningOptionLabel.trim().length > 0;
    return isChannelNamed
      ? `${diningOptionLabel} - ${clockPreview}`
      : `Ticket - ${clockPreview}`;
  }, [diningOptionLabel, clockPreview]);

  const [orderName, setOrderName] = useState<string>(() =>
    isDefaultAutoName || !initialOrderName.trim()
      ? defaultCustomLabel
      : initialOrderName
  );
  const [notes, setNotes] = useState<string>(initialNotes);
  const [customerId, setCustomerId] = useState<string | null>(initialCustomerId);
  const [pickingCustomer, setPickingCustomer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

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

  const filteredTables = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.zone && t.zone.toLowerCase().includes(q))
    );
  }, [tables, tableQuery]);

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
          const cust = nextId ? customers.find((c) => c.id === nextId) : null;
          if (cust && orderName === defaultCustomLabel) {
            setOrderName(cust.name);
          }
        }}
        onCreateCustomer={(input) => {
          const created = onCreateCustomer(input);
          setCustomerId(created.id);
          if (orderName === defaultCustomLabel) {
            setOrderName(created.name);
          }
          return created;
        }}
      />
    );
  }

  const handleQuickSaveToTable = async (tbl: SeedDiningTable) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const label = selectedCustomer ? `${tbl.name} · ${selectedCustomer.name}` : tbl.name;
      await onConfirm({
        tableId: tbl.id,
        orderName: label,
        notes: notes.trim() || null,
        customerId,
        clearActiveAfterSave: true,
        sendDraftsToKitchen: true,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmCustomForm = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const cleanName = orderName.trim() || defaultCustomLabel;
      await onConfirm({
        tableId: mode === 'SAVE_AND_SEND' ? null : selectedTableId,
        orderName: cleanName,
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

  if (step === 'PICK_TABLE') {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <View style={styles.headerLeftRow}>
            <Pressable onPress={onClose} style={styles.iconHit} hitSlop={8}>
              <X size={21} color={colors.ink} />
            </Pressable>
            <Text style={[styles.title, { color: colors.ink }]}>Guardar ticket</Text>
          </View>
          {order ? (
            <Text style={[styles.headerTotal, { color: colors.primary }]}>
              {formatCurrencyCents(order.totalCents)}
            </Text>
          ) : null}
        </View>

        <View
          style={[
            styles.searchRow,
            {
              backgroundColor: colors.surfaceSubtle,
              borderBottomColor: colors.border,
            },
          ]}>
          <Search size={17} color={colors.inkMuted} />
          <TextInput
            value={tableQuery}
            onChangeText={setTableQuery}
            placeholder="Buscar mesa..."
            placeholderTextColor={colors.inkMuted}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {tableQuery.length > 0 ? (
            <Pressable onPress={() => setTableQuery('')} hitSlop={8}>
              <X size={16} color={colors.inkMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView style={styles.scrollFlex}>
          <Pressable
            onPress={() => {
              setSelectedTableId(null);
              setStep('CUSTOM_FORM');
            }}
            style={({ pressed }) => [
              styles.customTicketRow,
              { borderBottomColor: colors.border },
              pressed && { backgroundColor: colors.primarySoft },
            ]}>
            <Text style={[styles.customTicketText, { color: colors.primary }]}>
              TICKET PERSONALIZADO
            </Text>
          </Pressable>

          {filteredTables.map((tbl) => {
            const occupied = occupiedByTableId.get(tbl.id);
            const isOccupied = Boolean(occupied);
            return (
              <Pressable
                key={tbl.id}
                disabled={isOccupied || isSaving}
                onPress={() => void handleQuickSaveToTable(tbl)}
                style={({ pressed }) => [
                  styles.tableListRow,
                  { borderBottomColor: colors.border },
                  pressed && !isOccupied && { backgroundColor: colors.surfaceMuted },
                  isOccupied && styles.tableListRowDisabled,
                ]}>
                <View style={styles.tableRowMain}>
                  <Text style={[styles.tableRowTitle, { color: colors.ink }]}>
                    {tbl.name.toUpperCase()}
                  </Text>
                  {showTableZoneAndCapacity && (tbl.zone || tbl.capacity) ? (
                    <Text style={[styles.tableRowMeta, { color: colors.inkMuted }]}>
                      {[tbl.zone || null, tbl.capacity ? `${tbl.capacity} pers.` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}
                </View>

                {occupied ? (
                  <Text style={[styles.occupiedText, { color: colors.warning }]}>
                    Ocupada · {formatCurrencyCents(occupied.totalCents)}
                  </Text>
                ) : (
                  <Text style={[styles.freeHintText, { color: colors.success }]}>
                    Tocar para guardar
                  </Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.headerLeftRow}>
          <Pressable
            onPress={() => {
              if (mode === 'SAVE_AND_SEND' && tables.length > 0) {
                setStep('PICK_TABLE');
              } else {
                onClose();
              }
            }}
            style={styles.iconHit}
            hitSlop={8}>
            {mode === 'SAVE_AND_SEND' && tables.length > 0 ? (
              <ArrowLeft size={21} color={colors.ink} />
            ) : (
              <X size={21} color={colors.ink} />
            )}
          </Pressable>
          <Text style={[styles.title, { color: colors.ink }]}>
            {mode === 'SAVE_AND_SEND' ? 'Guardar ticket' : 'Editar ticket'}
          </Text>
        </View>

        <Pressable
          disabled={isSaving}
          onPress={() => void handleConfirmCustomForm()}
          style={({ pressed }) => [
            styles.headerSaveBtn,
            pressed && { opacity: 0.7 },
          ]}
          hitSlop={8}>
          <Text style={[styles.headerSaveText, { color: colors.primary }]}>
            {isSaving ? 'GUARDANDO...' : 'GUARDAR'}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollFlex}
        contentContainerStyle={styles.customFormBody}
        keyboardShouldPersistTaps="handled">
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: colors.primary }]}>Nombre</Text>
          <TextInput
            value={orderName}
            onChangeText={setOrderName}
            selectTextOnFocus
            autoFocus={mode === 'SAVE_AND_SEND'}
            placeholder={defaultCustomLabel}
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.underlineInput,
              { borderBottomColor: colors.primary, color: colors.ink },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
            Comentario
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Ej. Sin cebolla, recoger en 15 min..."
            placeholderTextColor={colors.inkMuted}
            multiline
            style={[
              styles.underlineInput,
              styles.commentInput,
              { borderBottomColor: colors.borderStrong, color: colors.ink },
            ]}
          />
        </View>

        {mode === 'EDIT_META' ? (
          <>
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                Cliente
              </Text>
              <Pressable
                onPress={() => setPickingCustomer(true)}
                style={[
                  styles.pickerRowBtn,
                  {
                    borderColor: selectedCustomer
                      ? colors.primaryBorder
                      : colors.borderStrong,
                    backgroundColor: selectedCustomer
                      ? colors.primarySoft
                      : colors.surfaceSubtle,
                  },
                ]}>
                {selectedCustomer ? (
                  <User size={16} color={colors.primary} />
                ) : (
                  <UserPlus size={16} color={colors.inkSecondary} />
                )}
                <Text
                  style={[
                    styles.pickerRowText,
                    { color: selectedCustomer ? colors.primary : colors.ink },
                  ]}
                  numberOfLines={1}>
                  {selectedCustomer
                    ? selectedCustomer.name
                    : 'Asignar o crear cliente'}
                </Text>
              </Pressable>
            </View>

            {tables.length > 0 ? (
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                  Mesa asignada
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tableChipsRow}>
                  <Pressable
                    onPress={() => setSelectedTableId(null)}
                    style={[
                      styles.tableChip,
                      {
                        borderColor:
                          selectedTableId === null
                            ? colors.primary
                            : colors.borderStrong,
                        backgroundColor:
                          selectedTableId === null
                            ? colors.primary
                            : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.tableChipText,
                        { color: selectedTableId === null ? '#FFFFFF' : colors.ink },
                      ]}>
                      Sin mesa
                    </Text>
                  </Pressable>
                  {tables.map((tbl) => {
                    const active = selectedTableId === tbl.id;
                    const isOccupied = occupiedByTableId.has(tbl.id);
                    return (
                      <Pressable
                        key={tbl.id}
                        disabled={isOccupied}
                        onPress={() => {
                          setSelectedTableId(tbl.id);
                          setOrderName(tbl.name);
                        }}
                        style={[
                          styles.tableChip,
                          {
                            borderColor: active
                              ? colors.primary
                              : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primary
                              : colors.surfaceSubtle,
                          },
                          isOccupied && { opacity: 0.42 },
                        ]}>
                        <Utensils
                          size={12}
                          color={active ? '#FFFFFF' : colors.inkSecondary}
                        />
                        <Text
                          style={[
                            styles.tableChipText,
                            { color: active ? '#FFFFFF' : colors.ink },
                          ]}>
                          {tbl.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function SaveTicketModal(props: SaveTicketModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  if (!props.visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={props.onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <SaveTicketContent
            key={`${props.mode}-${props.order?.id ?? 'draft'}-${props.initialTableId ?? 'none'}`}
            mode={props.mode}
            order={props.order}
            diningOptionLabel={props.diningOptionLabel}
            showTableZoneAndCapacity={props.showTableZoneAndCapacity}
            initialTableId={props.initialTableId}
            initialOrderName={props.initialOrderName}
            initialNotes={props.initialNotes}
            initialCustomerId={props.initialCustomerId}
            tables={props.tables}
            openOrders={props.openOrders}
            customers={props.customers}
            onClose={props.onClose}
            onCreateCustomer={props.onCreateCustomer}
            onConfirm={props.onConfirm}
          />
        </View>
      </ModalSafeBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 500,
    height: '82%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconHit: {
    padding: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerTotal: {
    fontSize: 15,
    fontWeight: '800',
  },
  headerSaveBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  headerSaveText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    padding: 0,
  },
  scrollFlex: {
    flex: 1,
  },
  customTicketRow: {
    paddingVertical: 17,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  customTicketText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tableListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    gap: 10,
  },
  tableListRowDisabled: {
    opacity: 0.55,
  },
  tableRowMain: {
    flex: 1,
    gap: 2,
  },
  tableRowTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  tableRowMeta: {
    fontSize: 12,
  },
  occupiedText: {
    fontSize: 12,
    fontWeight: '700',
  },
  freeHintText: {
    fontSize: 12,
    fontWeight: '600',
  },
  customFormBody: {
    padding: 20,
    gap: 22,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  underlineInput: {
    fontSize: 16,
    fontWeight: '500',
    paddingVertical: 8,
    borderBottomWidth: 1.5,
  },
  commentInput: {
    minHeight: 44,
  },
  pickerRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  pickerRowText: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  tableChipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  tableChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  tableChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
