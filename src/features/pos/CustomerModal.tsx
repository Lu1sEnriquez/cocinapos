import * as Clipboard from 'expo-clipboard';
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  ExternalLink,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  User,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Linking,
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
import type { SeedCustomer } from '@/data/seed/taqueriaSeed';
import {
  composeCustomerNotesWithMapsUrl,
  extractCustomerMapsUrl,
  stripCustomerMapsUrl,
} from '@/domain/online-menu/courierDispatch';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

export interface CreateCustomerInput {
  name: string;
  phone?: string;
  defaultAddress?: string;
  notes?: string;
}

interface CustomerPickerContentProps {
  customers: readonly SeedCustomer[];
  selectedCustomerId: string | null;
  title?: string;
  onBackOrClose: () => void;
  showBackArrow?: boolean;
  onSelectCustomer: (customerId: string | null) => void | Promise<void>;
  onCreateCustomer: (input: CreateCustomerInput) => SeedCustomer;
  onUpdateCustomer?: (
    customerId: string,
    patch: {
      name: string;
      phone?: string | null;
      defaultAddress?: string | null;
      notes?: string | null;
    }
  ) => SeedCustomer | null;
  onDeleteCustomer?: (customerId: string) => void;
}

export function CustomerPickerContent({
  customers,
  selectedCustomerId,
  title = 'Cliente del ticket',
  onBackOrClose,
  showBackArrow = false,
  onSelectCustomer,
  onCreateCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
}: CustomerPickerContentProps) {
  const { colors } = useAppTheme();
  const [view, setView] = useState<'LIST' | 'CREATE' | 'EDIT'>('LIST');
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Create / Edit customer form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [mapsUrl, setMapsUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.defaultAddress && c.defaultAddress.toLowerCase().includes(q))
    );
  }, [customers, query]);

  const openCreateForm = (initialName = '') => {
    setEditingCustomerId(null);
    setName(initialName);
    setPhone('');
    setAddress('');
    setMapsUrl('');
    setNotes('');
    setFormError(null);
    setView('CREATE');
  };

  const openEditForm = (customer: SeedCustomer) => {
    setEditingCustomerId(customer.id);
    setName(customer.name);
    setPhone(customer.phone ?? '');
    setAddress(customer.defaultAddress ?? '');
    setMapsUrl(extractCustomerMapsUrl(customer.notes) ?? '');
    setNotes(stripCustomerMapsUrl(customer.notes));
    setFormError(null);
    setView('EDIT');
  };

  const handleOpenMaps = async (url: string) => {
    const trimmed = url.trim();
    if (!/^https?:\/\/\S+$/i.test(trimmed)) return;
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(trimmed, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(trimmed);
      }
    } catch {
      // Ignore launch errors
    }
  };

  const handlePasteMapsUrl = async () => {
    try {
      let text = '';
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.readText
      ) {
        text = await navigator.clipboard.readText();
      } else {
        text = await Clipboard.getStringAsync();
      }
      const extracted = extractCustomerMapsUrl(text) ?? text.trim();
      if (extracted) {
        setMapsUrl(extracted);
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleFormSubmit = async (alsoAssign: boolean) => {
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Escribe el nombre del cliente.');
      return;
    }
    setFormError(null);
    const composedNotes = composeCustomerNotesWithMapsUrl(notes, mapsUrl) ?? undefined;

    if (view === 'EDIT' && editingCustomerId && onUpdateCustomer) {
      onUpdateCustomer(editingCustomerId, {
        name: trimmed,
        phone: phone.trim() || null,
        defaultAddress: address.trim() || null,
        notes: composedNotes ?? null,
      });
      if (alsoAssign) {
        await onSelectCustomer(editingCustomerId);
        onBackOrClose();
      } else {
        setView('LIST');
      }
      return;
    }

    const created = onCreateCustomer({
      name: trimmed,
      phone: phone.trim() || undefined,
      defaultAddress: address.trim() || undefined,
      notes: composedNotes,
    });
    if (alsoAssign) {
      await onSelectCustomer(created.id);
      onBackOrClose();
    } else {
      setView('LIST');
    }
  };

  if (view === 'CREATE' || view === 'EDIT') {
    const isEdit = view === 'EDIT';
    const hasValidMapsUrl = /^https?:\/\/\S+$/i.test(mapsUrl.trim());
    return (
      <View style={styles.container}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <View style={styles.titleRow}>
            <Pressable
              onPress={() => {
                setView('LIST');
                setFormError(null);
              }}
              style={[
                styles.iconActionBtn,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}>
              <ArrowLeft size={18} color={colors.inkSecondary} />
            </Pressable>
            <View>
              <Text style={[styles.title, { color: colors.ink }]}>
                {isEdit ? 'Editar cliente' : 'Nuevo cliente'}
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                {isEdit
                  ? 'Actualiza datos, dirección o link de Google Maps'
                  : 'Se guarda en tu directorio local y se sincroniza por LAN'}
              </Text>
            </View>
          </View>
          <Pressable onPress={onBackOrClose} style={styles.closeBtn}>
            <X size={20} color={colors.inkSecondary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.formBody}>
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Nombre completo *
            </Text>
            <TextInput
              value={name}
              onChangeText={(txt) => {
                setName(txt);
                if (formError) setFormError(null);
              }}
              placeholder="Ej. Roberto Ramírez"
              placeholderTextColor={colors.inkMuted}
              autoFocus
              style={[
                styles.input,
                {
                  borderColor: formError ? colors.danger : colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            {formError ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {formError}
              </Text>
            ) : null}
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Teléfono / WhatsApp (opcional)
            </Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="Ej. 642-555-0192"
              placeholderTextColor={colors.inkMuted}
              keyboardType="phone-pad"
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Dirección de entrega (opcional)
            </Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder="Ej. Calle Reforma #420, Col. Centro (Portón negro)"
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
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Ubicación / Link de Google Maps (opcional)
            </Text>
            <TextInput
              value={mapsUrl}
              onChangeText={setMapsUrl}
              placeholder="https://maps.google.com/?q=27.0540,-109.4304"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
            <View style={styles.mapsActionsRow}>
              <Pressable
                onPress={() => void handlePasteMapsUrl()}
                style={[
                  styles.mapsMiniBtn,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.borderStrong,
                  },
                ]}>
                <ClipboardPaste size={13} color={colors.primary} />
                <Text style={[styles.mapsMiniBtnText, { color: colors.primary }]}>
                  Pegar link de Maps
                </Text>
              </Pressable>
              {hasValidMapsUrl ? (
                <Pressable
                  onPress={() => void handleOpenMaps(mapsUrl)}
                  style={[
                    styles.mapsMiniBtn,
                    {
                      backgroundColor: 'rgba(22, 163, 74, 0.12)',
                      borderColor: 'rgba(22, 163, 74, 0.35)',
                    },
                  ]}>
                  <ExternalLink size={13} color="#15803D" />
                  <Text style={[styles.mapsMiniBtnText, { color: '#15803D' }]}>
                    Abrir mapa
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Notas / preferencias (opcional)
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Ej. Pide factura, salsa verde aparte..."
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
          </View>

          {isEdit && editingCustomerId && onDeleteCustomer ? (
            <Pressable
              onPress={() => {
                onDeleteCustomer(editingCustomerId);
                setView('LIST');
              }}
              style={[
                styles.deleteCustomerBtn,
                {
                  borderColor: colors.dangerBorder,
                  backgroundColor: colors.dangerSoft,
                },
              ]}>
              <Trash2 size={14} color={colors.danger} />
              <Text style={[styles.deleteCustomerText, { color: colors.danger }]}>
                Eliminar cliente del directorio
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <Pressable
            onPress={() => void handleFormSubmit(false)}
            style={[
              styles.secondaryBtn,
              { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
            ]}>
            <Save size={15} color={colors.ink} />
            <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
              Solo guardar
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void handleFormSubmit(true)}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.primary },
              pressed && { backgroundColor: colors.primaryPressed },
            ]}>
            <UserPlus size={16} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>
              {isEdit ? 'Guardar y asignar' : 'Guardar y asignar'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.titleRow}>
          {showBackArrow ? (
            <Pressable
              onPress={onBackOrClose}
              style={[
                styles.iconActionBtn,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}>
              <ArrowLeft size={18} color={colors.inkSecondary} />
            </Pressable>
          ) : (
            <UserPlus size={19} color={colors.primary} />
          )}
          <View>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
              Opcional · busca un cliente existente o crea uno nuevo
            </Text>
          </View>
        </View>
        <Pressable onPress={onBackOrClose} style={styles.closeBtn}>
          <X size={20} color={colors.inkSecondary} />
        </Pressable>
      </View>

      <View style={[styles.toolbar, { borderBottomColor: colors.border }]}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          <Search size={16} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar por nombre o teléfono..."
            placeholderTextColor={colors.inkMuted}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={15} color={colors.inkMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => openCreateForm(query.trim())}
          style={({ pressed }) => [
            styles.createBtn,
            { backgroundColor: colors.primary },
            pressed && { backgroundColor: colors.primaryPressed },
          ]}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.createBtnText}>Crear cliente</Text>
        </Pressable>
      </View>

      {selectedCustomer ? (
        <View
          style={[
            styles.assignedBanner,
            {
              backgroundColor: colors.primarySoft,
              borderBottomColor: colors.primaryBorder,
            },
          ]}>
          <View style={styles.assignedInfo}>
            <User size={15} color={colors.primary} />
            <Text
              style={[styles.assignedText, { color: colors.primary }]}
              numberOfLines={1}>
              Asignado: {selectedCustomer.name}
              {selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ''}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              void Promise.resolve(onSelectCustomer(null)).then(onBackOrClose);
            }}
            style={[
              styles.unassignBtn,
              { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
            ]}>
            <UserMinus size={14} color={colors.danger} />
            <Text style={[styles.unassignText, { color: colors.danger }]}>Quitar</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.listBody}>
        {filteredCustomers.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              No se encontraron clientes
            </Text>
            <Text style={[styles.emptySub, { color: colors.inkMuted }]}>
              Puedes registrar a &ldquo;{query.trim() || 'un nuevo cliente'}&rdquo; en un
              toque.
            </Text>
            <Pressable
              onPress={() => openCreateForm(query.trim())}
              style={[
                styles.emptyCreateBtn,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <UserPlus size={15} color={colors.primary} />
              <Text style={[styles.emptyCreateText, { color: colors.primary }]}>
                Crear &ldquo;{query.trim() || 'cliente nuevo'}&rdquo;
              </Text>
            </Pressable>
          </View>
        ) : (
          filteredCustomers.map((customer) => {
            const isSelected = customer.id === selectedCustomerId;
            const customerMapsUrl = extractCustomerMapsUrl(customer.notes);
            const cleanNotes = stripCustomerMapsUrl(customer.notes);
            const initials = customer.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <Pressable
                key={customer.id}
                onPress={() => {
                  void Promise.resolve(onSelectCustomer(customer.id)).then(onBackOrClose);
                }}
                style={({ pressed }) => [
                  styles.customerCard,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected
                      ? colors.primarySoft
                      : colors.surfaceSubtle,
                  },
                  pressed && { opacity: 0.85 },
                ]}>
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: isSelected ? colors.primary : colors.surfaceMuted,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.avatarText,
                      { color: isSelected ? '#FFFFFF' : colors.inkSecondary },
                    ]}>
                    {initials || 'CL'}
                  </Text>
                </View>

                <View style={styles.customerMain}>
                  <Text style={[styles.customerName, { color: colors.ink }]}>
                    {customer.name}
                  </Text>
                  <View style={styles.customerMetaRow}>
                    {customer.phone ? (
                      <View style={styles.metaChip}>
                        <Phone size={12} color={colors.inkMuted} />
                        <Text style={[styles.metaText, { color: colors.inkSecondary }]}>
                          {customer.phone}
                        </Text>
                      </View>
                    ) : null}
                    {customer.defaultAddress ? (
                      <View style={styles.metaChip}>
                        <MapPin size={12} color={colors.inkMuted} />
                        <Text
                          style={[styles.metaText, { color: colors.inkSecondary }]}
                          numberOfLines={1}>
                          {customer.defaultAddress}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {cleanNotes ? (
                    <Text
                      style={[styles.customerNotes, { color: colors.inkMuted }]}
                      numberOfLines={1}>
                      {cleanNotes}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.cardRightActions}>
                  {customerMapsUrl ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        void handleOpenMaps(customerMapsUrl);
                      }}
                      hitSlop={6}
                      style={[
                        styles.rowIconBtn,
                        {
                          backgroundColor: 'rgba(22, 163, 74, 0.14)',
                          borderColor: 'rgba(22, 163, 74, 0.35)',
                        },
                      ]}>
                      <MapPin size={13} color="#15803D" />
                    </Pressable>
                  ) : null}

                  {onUpdateCustomer ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        openEditForm(customer);
                      }}
                      hitSlop={6}
                      style={[
                        styles.rowIconBtn,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.borderStrong,
                        },
                      ]}>
                      <Pencil size={13} color={colors.inkSecondary} />
                    </Pressable>
                  ) : null}

                  {isSelected ? (
                    <View
                      style={[
                        styles.selectedBadge,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Check size={14} color="#FFFFFF" />
                    </View>
                  ) : (
                    <Text style={[styles.assignLink, { color: colors.primary }]}>
                      Asignar
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

interface CustomerModalProps {
  visible: boolean;
  customers: readonly SeedCustomer[];
  selectedCustomerId: string | null;
  onClose: () => void;
  onSelectCustomer: (customerId: string | null) => void | Promise<void>;
  onCreateCustomer: (input: CreateCustomerInput) => SeedCustomer;
  onUpdateCustomer?: (
    customerId: string,
    patch: {
      name: string;
      phone?: string | null;
      defaultAddress?: string | null;
      notes?: string | null;
    }
  ) => SeedCustomer | null;
  onDeleteCustomer?: (customerId: string) => void;
}

export function CustomerModal({
  visible,
  customers,
  selectedCustomerId,
  onClose,
  onSelectCustomer,
  onCreateCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
}: CustomerModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <CustomerPickerContent
            key={`cust-${selectedCustomerId ?? 'none'}`}
            customers={customers}
            selectedCustomerId={selectedCustomerId}
            onBackOrClose={onClose}
            onSelectCustomer={onSelectCustomer}
            onCreateCustomer={onCreateCustomer}
            onUpdateCustomer={onUpdateCustomer}
            onDeleteCustomer={onDeleteCustomer}
          />
        </View>
      </ModalSafeBackdrop>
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
    maxWidth: 560,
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
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mapsActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  mapsMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  mapsMiniBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  deleteCustomerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 6,
  },
  deleteCustomerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  cardRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  assignedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  assignedInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  assignedText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  unassignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  unassignText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listBody: {
    padding: 16,
    gap: 10,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
  },
  emptyCreateBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  emptyCreateText: {
    fontSize: 13,
    fontWeight: '700',
  },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
  },
  customerMain: {
    flex: 1,
    gap: 3,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '700',
  },
  customerMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
  },
  customerNotes: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  selectedBadge: {
    width: 26,
    height: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignLink: {
    fontSize: 13,
    fontWeight: '700',
  },
  formBody: {
    padding: 18,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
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
  errorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  secondaryBtn: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
