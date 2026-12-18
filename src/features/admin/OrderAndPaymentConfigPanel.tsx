import {
  Banknote,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Info,
  Landmark,
  Percent,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  Utensils,
  Wallet,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Switch } from 'react-native-paper';
import type {
  SeedDiningOption,
  SeedPaymentMethod,
} from '@/data/seed/taqueriaSeed';
import {
  formatBpsPercent,
  parsePercentToBps,
} from '@/domain/pricing/channelFees';
import { useAppTheme } from '@/ui/useAppTheme';

interface OrderAndPaymentConfigPanelProps {
  diningOptions: readonly SeedDiningOption[];
  paymentMethods: readonly SeedPaymentMethod[];
  onAddDiningOption: (input: {
    name: string;
    code: 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';
    priceMarkupBps?: number;
    commissionBps?: number;
  }) => void;
  onUpdateDiningOption: (
    id: string,
    patch: Partial<
      Pick<
        SeedDiningOption,
        | 'name'
        | 'code'
        | 'isActive'
        | 'isDefault'
        | 'priceMarkupBps'
        | 'commissionBps'
      >
    >
  ) => void;
  onDeleteDiningOption: (id: string) => void;
  onAddPaymentMethod: (input: {
    name: string;
    methodType: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
    commissionBps?: number;
    surchargeBps?: number;
    passFeeToCustomer?: boolean;
  }) => void;
  onUpdatePaymentMethod: (
    id: string,
    patch: Partial<
      Pick<
        SeedPaymentMethod,
        | 'name'
        | 'methodType'
        | 'isActive'
        | 'commissionBps'
        | 'surchargeBps'
        | 'passFeeToCustomer'
      >
    >
  ) => void;
  onDeletePaymentMethod: (id: string) => void;
  onToast: (message: string) => void;
}

const CHANNEL_TEMPLATES: {
  name: string;
  code: 'DINE_IN' | 'TAKEOUT' | 'DELIVERY';
  priceMarkupBps: number;
  commissionBps: number;
}[] = [
  { name: 'DiDi Food', code: 'DELIVERY', priceMarkupBps: 2500, commissionBps: 2800 },
  { name: 'Uber Eats', code: 'DELIVERY', priceMarkupBps: 2500, commissionBps: 3000 },
  { name: 'Rappi', code: 'DELIVERY', priceMarkupBps: 2500, commissionBps: 2800 },
  { name: 'En línea', code: 'TAKEOUT', priceMarkupBps: 0, commissionBps: 0 },
];

const PAYMENT_TEMPLATES: {
  name: string;
  methodType: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
  commissionBps: number;
}[] = [
  { name: 'Clip', methodType: 'CARD', commissionBps: 360 },
  { name: 'MercadoPago', methodType: 'CARD', commissionBps: 350 },
  { name: 'Vales', methodType: 'OTHER', commissionBps: 400 },
];

const CHANNEL_CODE_LABELS: Record<'DINE_IN' | 'TAKEOUT' | 'DELIVERY', string> = {
  DINE_IN: 'En local',
  TAKEOUT: 'Para llevar',
  DELIVERY: 'Reparto / App',
};

const PAYMENT_TYPE_LABELS: Record<
  'CASH' | 'CARD' | 'TRANSFER' | 'OTHER',
  string
> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  OTHER: 'Otro',
};

function getChannelIcon(code: SeedDiningOption['code']) {
  if (code === 'DELIVERY') return Truck;
  if (code === 'TAKEOUT') return ShoppingBag;
  return Utensils;
}

function getPaymentIcon(methodType: SeedPaymentMethod['methodType']) {
  if (methodType === 'CASH') return Banknote;
  if (methodType === 'CARD') return CreditCard;
  if (methodType === 'TRANSFER') return Landmark;
  return Wallet;
}

function bpsToInput(bps?: number): string {
  const safe = Math.max(0, Math.round(bps ?? 0));
  if (safe === 0) return '0';
  return String(Number((safe / 100).toFixed(2)));
}

export function OrderAndPaymentConfigPanel({
  diningOptions,
  paymentMethods,
  onAddDiningOption,
  onUpdateDiningOption,
  onDeleteDiningOption,
  onAddPaymentMethod,
  onUpdatePaymentMethod,
  onDeletePaymentMethod,
  onToast,
}: OrderAndPaymentConfigPanelProps) {
  const { colors } = useAppTheme();

  // New dining option state
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelCode, setNewChannelCode] = useState<
    'DINE_IN' | 'TAKEOUT' | 'DELIVERY'
  >('DELIVERY');
  const [newChannelMarkup, setNewChannelMarkup] = useState('0');
  const [newChannelCommission, setNewChannelCommission] = useState('0');

  // Edit dining option state
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editChannelName, setEditChannelName] = useState('');
  const [editChannelCode, setEditChannelCode] = useState<
    'DINE_IN' | 'TAKEOUT' | 'DELIVERY'
  >('DELIVERY');
  const [editChannelMarkup, setEditChannelMarkup] = useState('0');
  const [editChannelCommission, setEditChannelCommission] = useState('0');

  // New payment method state
  const [showNewPayment, setShowNewPayment] = useState(false);
  const [newPaymentName, setNewPaymentName] = useState('');
  const [newPaymentType, setNewPaymentType] = useState<
    'CASH' | 'CARD' | 'TRANSFER' | 'OTHER'
  >('CARD');
  const [newPaymentCommission, setNewPaymentCommission] = useState('3.6');

  // Edit payment method state
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [editPaymentName, setEditPaymentName] = useState('');
  const [editPaymentType, setEditPaymentType] = useState<
    'CASH' | 'CARD' | 'TRANSFER' | 'OTHER'
  >('CARD');
  const [editPaymentCommission, setEditPaymentCommission] = useState('0');
  const [editPaymentPassFee, setEditPaymentPassFee] = useState(false);
  const [editPaymentSurcharge, setEditPaymentSurcharge] = useState('0');

  const openChannelEditor = (opt: SeedDiningOption) => {
    if (editingChannelId === opt.id) {
      setEditingChannelId(null);
      return;
    }
    setEditingChannelId(opt.id);
    setEditChannelName(opt.name);
    setEditChannelCode(opt.code);
    setEditChannelMarkup(bpsToInput(opt.priceMarkupBps));
    setEditChannelCommission(bpsToInput(opt.commissionBps));
  };

  const openPaymentEditor = (pm: SeedPaymentMethod) => {
    if (editingPaymentId === pm.id) {
      setEditingPaymentId(null);
      return;
    }
    setEditingPaymentId(pm.id);
    setEditPaymentName(pm.name);
    setEditPaymentType(pm.methodType);
    setEditPaymentCommission(bpsToInput(pm.commissionBps));
    setEditPaymentPassFee(Boolean(pm.passFeeToCustomer));
    setEditPaymentSurcharge(bpsToInput(pm.surchargeBps));
  };

  const handleSafeUpdateChannel = (
    id: string,
    patch: Parameters<OrderAndPaymentConfigPanelProps['onUpdateDiningOption']>[1],
    msg?: string
  ) => {
    try {
      onUpdateDiningOption(id, patch);
      if (msg) onToast(msg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo actualizar.');
    }
  };

  const handleSafeDeleteChannel = (id: string) => {
    try {
      onDeleteDiningOption(id);
      if (editingChannelId === id) setEditingChannelId(null);
      onToast('Tipo de pedido eliminado');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  const handleSafeUpdatePayment = (
    id: string,
    patch: Parameters<OrderAndPaymentConfigPanelProps['onUpdatePaymentMethod']>[1],
    msg?: string
  ) => {
    try {
      onUpdatePaymentMethod(id, patch);
      if (msg) onToast(msg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo actualizar.');
    }
  };

  const handleSafeDeletePayment = (id: string) => {
    try {
      onDeletePaymentMethod(id);
      if (editingPaymentId === id) setEditingPaymentId(null);
      onToast('Método de pago eliminado');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  return (
    <View style={styles.root}>
      {/* SECTION 1: TIPOS DE PEDIDO (CANALES) */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleCol}>
            <Text style={[styles.cardTitle, { color: colors.ink }]}>
              Tipos de pedido y plataformas
            </Text>
            <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
              Activa o agrega canales (DiDi, Uber, En línea) y asigna su % extra automático
              en el menú y su comisión para reportes.
            </Text>
          </View>
          <Pressable
            onPress={() => setShowNewChannel((v) => !v)}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Agregar</Text>
          </Pressable>
        </View>

        {/* Quick add platform templates */}
        <View style={styles.quickTemplatesRow}>
          {CHANNEL_TEMPLATES.map((tpl) => {
            const exists = diningOptions.some(
              (d) => d.name.trim().toLowerCase() === tpl.name.toLowerCase()
            );
            return (
              <Pressable
                key={tpl.name}
                disabled={exists}
                onPress={() => {
                  onAddDiningOption({
                    name: tpl.name,
                    code: tpl.code,
                    priceMarkupBps: tpl.priceMarkupBps,
                    commissionBps: tpl.commissionBps,
                  });
                  onToast(`${tpl.name} agregado`);
                }}
                style={[
                  styles.templateChip,
                  {
                    borderColor: exists ? colors.border : colors.primaryBorder,
                    backgroundColor: exists
                      ? colors.surfaceMuted
                      : colors.primarySoft,
                    opacity: exists ? 0.55 : 1,
                  },
                ]}>
                <Plus size={12} color={exists ? colors.inkMuted : colors.primary} />
                <Text
                  style={[
                    styles.templateChipText,
                    { color: exists ? colors.inkMuted : colors.primary },
                  ]}>
                  {tpl.name}
                  {tpl.priceMarkupBps > 0
                    ? ` (+${formatBpsPercent(tpl.priceMarkupBps)})`
                    : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {showNewChannel ? (
          <View
            style={[
              styles.formBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderStrong },
            ]}>
            <Text style={[styles.formTitle, { color: colors.ink }]}>
              Nuevo tipo de pedido
            </Text>
            <TextInput
              value={newChannelName}
              onChangeText={setNewChannelName}
              placeholder="Ej. DiDi Food, WhatsApp, Reparto propio"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surface,
                  color: colors.ink,
                },
              ]}
            />
            <View style={styles.pillRow}>
              {(['DINE_IN', 'TAKEOUT', 'DELIVERY'] as const).map((code) => {
                const active = newChannelCode === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setNewChannelCode(code)}
                    style={[
                      styles.codeChip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surface,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.codeChipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {CHANNEL_CODE_LABELS[code]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.twoColRow}>
              <View style={styles.fieldCol}>
                <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                  % extra al menú
                </Text>
                <View
                  style={[
                    styles.percentInputWrap,
                    { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                  ]}>
                  <TextInput
                    value={newChannelMarkup}
                    onChangeText={setNewChannelMarkup}
                    keyboardType="decimal-pad"
                    style={[styles.percentInput, { color: colors.ink }]}
                  />
                  <Percent size={14} color={colors.inkMuted} />
                </View>
              </View>
              <View style={styles.fieldCol}>
                <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                  % comisión app (reportes)
                </Text>
                <View
                  style={[
                    styles.percentInputWrap,
                    { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                  ]}>
                  <TextInput
                    value={newChannelCommission}
                    onChangeText={setNewChannelCommission}
                    keyboardType="decimal-pad"
                    style={[styles.percentInput, { color: colors.ink }]}
                  />
                  <Percent size={14} color={colors.inkMuted} />
                </View>
              </View>
            </View>
            <View style={styles.formActions}>
              <Pressable
                onPress={() => setShowNewChannel(false)}
                style={[styles.secondaryBtn, { borderColor: colors.borderStrong }]}>
                <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!newChannelName.trim()) {
                    onToast('Escribe un nombre para el tipo de pedido.');
                    return;
                  }
                  onAddDiningOption({
                    name: newChannelName,
                    code: newChannelCode,
                    priceMarkupBps: parsePercentToBps(newChannelMarkup),
                    commissionBps: parsePercentToBps(newChannelCommission),
                  });
                  setNewChannelName('');
                  setNewChannelMarkup('0');
                  setNewChannelCommission('0');
                  setShowNewChannel(false);
                  onToast('Tipo de pedido creado');
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.primaryBtnText}>Guardar canal</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Existing dining options list */}
        <View style={styles.listStack}>
          {diningOptions.map((opt) => {
            const Icon = getChannelIcon(opt.code);
            const isActive = opt.isActive !== false;
            const isExpanded = editingChannelId === opt.id;
            return (
              <View
                key={opt.id}
                style={[
                  styles.itemCard,
                  {
                    borderColor: isExpanded ? colors.primary : colors.border,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <View style={styles.itemRowTop}>
                  <Pressable
                    onPress={() => openChannelEditor(opt)}
                    style={styles.itemLeftPress}>
                    <View
                      style={[
                        styles.iconBubble,
                        {
                          backgroundColor: isActive
                            ? colors.primarySoft
                            : colors.surfaceMuted,
                        },
                      ]}>
                      <Icon
                        size={16}
                        color={isActive ? colors.primary : colors.inkMuted}
                      />
                    </View>
                    <View style={styles.itemInfoCol}>
                      <View style={styles.itemTitleLine}>
                        <Text
                          style={[
                            styles.itemTitle,
                            { color: isActive ? colors.ink : colors.inkMuted },
                          ]}>
                          {opt.name}
                        </Text>
                        {opt.isDefault ? (
                          <View
                            style={[
                              styles.miniBadge,
                              { backgroundColor: colors.primarySoft },
                            ]}>
                            <Text
                              style={[
                                styles.miniBadgeText,
                                { color: colors.primary },
                              ]}>
                              Por defecto
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.badgeMetaRow}>
                        <Text style={[styles.itemMeta, { color: colors.inkSecondary }]}>
                          {CHANNEL_CODE_LABELS[opt.code]}
                        </Text>
                        {(opt.priceMarkupBps ?? 0) > 0 ? (
                          <Text style={[styles.itemMetaAccent, { color: colors.primary }]}>
                            · +{formatBpsPercent(opt.priceMarkupBps)} menú
                          </Text>
                        ) : null}
                        {(opt.commissionBps ?? 0) > 0 ? (
                          <Text style={[styles.itemMetaWarn, { color: colors.warning }]}>
                            · Com. {formatBpsPercent(opt.commissionBps)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>

                  <View style={styles.itemRightControls}>
                    <Switch
                      value={isActive}
                      onValueChange={(val) =>
                        handleSafeUpdateChannel(
                          opt.id,
                          { isActive: val },
                          val ? `${opt.name} activado` : `${opt.name} desactivado`
                        )
                      }
                      color={colors.primary}
                    />
                    <Pressable
                      onPress={() => openChannelEditor(opt)}
                      style={[styles.expandBtn, { borderColor: colors.borderStrong }]}
                      hitSlop={6}>
                      {isExpanded ? (
                        <ChevronUp size={16} color={colors.ink} />
                      ) : (
                        <ChevronDown size={16} color={colors.ink} />
                      )}
                    </Pressable>
                  </View>
                </View>

                {isExpanded ? (
                  <View
                    style={[
                      styles.editorBody,
                      { borderTopColor: colors.border },
                    ]}>
                    <TextInput
                      value={editChannelName}
                      onChangeText={setEditChannelName}
                      placeholder="Nombre del canal"
                      placeholderTextColor={colors.inkMuted}
                      style={[
                        styles.input,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                          color: colors.ink,
                        },
                      ]}
                    />

                    <View style={styles.pillRow}>
                      {(['DINE_IN', 'TAKEOUT', 'DELIVERY'] as const).map((code) => {
                        const active = editChannelCode === code;
                        return (
                          <Pressable
                            key={code}
                            onPress={() => setEditChannelCode(code)}
                            style={[
                              styles.codeChip,
                              {
                                borderColor: active
                                  ? colors.primary
                                  : colors.borderStrong,
                                backgroundColor: active
                                  ? colors.primary
                                  : colors.surface,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.codeChipText,
                                { color: active ? '#FFFFFF' : colors.ink },
                              ]}>
                              {CHANNEL_CODE_LABELS[code]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.twoColRow}>
                      <View style={styles.fieldCol}>
                        <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                          % extra al menú
                        </Text>
                        <View
                          style={[
                            styles.percentInputWrap,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surface,
                            },
                          ]}>
                          <TextInput
                            value={editChannelMarkup}
                            onChangeText={setEditChannelMarkup}
                            keyboardType="decimal-pad"
                            style={[styles.percentInput, { color: colors.ink }]}
                          />
                          <Percent size={14} color={colors.inkMuted} />
                        </View>
                      </View>
                      <View style={styles.fieldCol}>
                        <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                          % comisión app (reportes)
                        </Text>
                        <View
                          style={[
                            styles.percentInputWrap,
                            {
                              borderColor: colors.borderStrong,
                              backgroundColor: colors.surface,
                            },
                          ]}>
                          <TextInput
                            value={editChannelCommission}
                            onChangeText={setEditChannelCommission}
                            keyboardType="decimal-pad"
                            style={[styles.percentInput, { color: colors.ink }]}
                          />
                          <Percent size={14} color={colors.inkMuted} />
                        </View>
                      </View>
                    </View>

                    <View style={styles.editorFooter}>
                      <View style={styles.editorFooterLeft}>
                        {!opt.isDefault ? (
                          <Pressable
                            onPress={() =>
                              handleSafeUpdateChannel(
                                opt.id,
                                { isDefault: true, isActive: true },
                                `${opt.name} ahora es el predeterminado`
                              )
                            }
                            style={[
                              styles.secondaryBtn,
                              { borderColor: colors.primaryBorder },
                            ]}>
                            <Text
                              style={[
                                styles.secondaryBtnText,
                                { color: colors.primary },
                              ]}>
                              Hacer por defecto
                            </Text>
                          </Pressable>
                        ) : null}
                        {diningOptions.length > 1 ? (
                          <Pressable
                            onPress={() => handleSafeDeleteChannel(opt.id)}
                            style={[
                              styles.dangerIconBtn,
                              { borderColor: colors.dangerBorder },
                            ]}>
                            <Trash2 size={15} color={colors.danger} />
                          </Pressable>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => {
                          handleSafeUpdateChannel(
                            opt.id,
                            {
                              name: editChannelName,
                              code: editChannelCode,
                              priceMarkupBps: parsePercentToBps(editChannelMarkup),
                              commissionBps: parsePercentToBps(editChannelCommission),
                            },
                            'Cambios guardados'
                          );
                          setEditingChannelId(null);
                        }}
                        style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                        <Text style={styles.primaryBtnText}>Guardar</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {/* SECTION 2: TIPOS DE PAGO (COMISIONES Y RECARGO) */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleCol}>
            <Text style={[styles.cardTitle, { color: colors.ink }]}>
              Métodos de pago y comisiones
            </Text>
            <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
              Configura qué formas de pago aparecen al cobrar, el % de comisión de tu
              terminal para reportes y si deseas aplicar un % extra opcional.
            </Text>
          </View>
          <Pressable
            onPress={() => setShowNewPayment((v) => !v)}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Agregar</Text>
          </Pressable>
        </View>

        <View style={styles.quickTemplatesRow}>
          {PAYMENT_TEMPLATES.map((tpl) => {
            const exists = paymentMethods.some(
              (m) => m.name.trim().toLowerCase() === tpl.name.toLowerCase()
            );
            return (
              <Pressable
                key={tpl.name}
                disabled={exists}
                onPress={() => {
                  onAddPaymentMethod({
                    name: tpl.name,
                    methodType: tpl.methodType,
                    commissionBps: tpl.commissionBps,
                    surchargeBps: 0,
                    passFeeToCustomer: false,
                  });
                  onToast(`${tpl.name} agregado`);
                }}
                style={[
                  styles.templateChip,
                  {
                    borderColor: exists ? colors.border : colors.primaryBorder,
                    backgroundColor: exists
                      ? colors.surfaceMuted
                      : colors.primarySoft,
                    opacity: exists ? 0.55 : 1,
                  },
                ]}>
                <Plus size={12} color={exists ? colors.inkMuted : colors.primary} />
                <Text
                  style={[
                    styles.templateChipText,
                    { color: exists ? colors.inkMuted : colors.primary },
                  ]}>
                  {tpl.name} ({formatBpsPercent(tpl.commissionBps)})
                </Text>
              </Pressable>
            );
          })}
        </View>

        {showNewPayment ? (
          <View
            style={[
              styles.formBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderStrong },
            ]}>
            <Text style={[styles.formTitle, { color: colors.ink }]}>
              Nuevo método de pago
            </Text>
            <TextInput
              value={newPaymentName}
              onChangeText={setNewPaymentName}
              placeholder="Ej. Clip, Terminal BBVA, Vales"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surface,
                  color: colors.ink,
                },
              ]}
            />
            <View style={styles.pillRow}>
              {(['CASH', 'CARD', 'TRANSFER', 'OTHER'] as const).map((type) => {
                const active = newPaymentType === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => setNewPaymentType(type)}
                    style={[
                      styles.codeChip,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surface,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.codeChipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {PAYMENT_TYPE_LABELS[type]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.fieldCol}>
              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                % comisión interna de terminal (para reportes)
              </Text>
              <View
                style={[
                  styles.percentInputWrap,
                  { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                ]}>
                <TextInput
                  value={newPaymentCommission}
                  onChangeText={setNewPaymentCommission}
                  keyboardType="decimal-pad"
                  style={[styles.percentInput, { color: colors.ink }]}
                />
                <Percent size={14} color={colors.inkMuted} />
              </View>
            </View>
            <View style={styles.formActions}>
              <Pressable
                onPress={() => setShowNewPayment(false)}
                style={[styles.secondaryBtn, { borderColor: colors.borderStrong }]}>
                <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!newPaymentName.trim()) {
                    onToast('Escribe un nombre para el método de pago.');
                    return;
                  }
                  onAddPaymentMethod({
                    name: newPaymentName,
                    methodType: newPaymentType,
                    commissionBps: parsePercentToBps(newPaymentCommission),
                    surchargeBps: 0,
                    passFeeToCustomer: false,
                  });
                  setNewPaymentName('');
                  setNewPaymentCommission('3.6');
                  setShowNewPayment(false);
                  onToast('Método de pago creado');
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.primaryBtnText}>Guardar método</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.listStack}>
          {paymentMethods.map((pm) => {
            const Icon = getPaymentIcon(pm.methodType);
            const isActive = pm.isActive !== false;
            const isExpanded = editingPaymentId === pm.id;
            return (
              <View
                key={pm.id}
                style={[
                  styles.itemCard,
                  {
                    borderColor: isExpanded ? colors.primary : colors.border,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <View style={styles.itemRowTop}>
                  <Pressable
                    onPress={() => openPaymentEditor(pm)}
                    style={styles.itemLeftPress}>
                    <View
                      style={[
                        styles.iconBubble,
                        {
                          backgroundColor: isActive
                            ? colors.primarySoft
                            : colors.surfaceMuted,
                        },
                      ]}>
                      <Icon
                        size={16}
                        color={isActive ? colors.primary : colors.inkMuted}
                      />
                    </View>
                    <View style={styles.itemInfoCol}>
                      <Text
                        style={[
                          styles.itemTitle,
                          { color: isActive ? colors.ink : colors.inkMuted },
                        ]}>
                        {pm.name}
                      </Text>
                      <View style={styles.badgeMetaRow}>
                        <Text style={[styles.itemMeta, { color: colors.inkSecondary }]}>
                          {PAYMENT_TYPE_LABELS[pm.methodType]}
                        </Text>
                        {(pm.commissionBps ?? 0) > 0 ? (
                          <Text style={[styles.itemMetaWarn, { color: colors.warning }]}>
                            · Com. {formatBpsPercent(pm.commissionBps)}
                          </Text>
                        ) : null}
                        {pm.passFeeToCustomer && (pm.surchargeBps ?? 0) > 0 ? (
                          <Text style={[styles.itemMetaAccent, { color: colors.primary }]}>
                            · Cargo cliente +{formatBpsPercent(pm.surchargeBps)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>

                  <View style={styles.itemRightControls}>
                    <Switch
                      value={isActive}
                      onValueChange={(val) =>
                        handleSafeUpdatePayment(
                          pm.id,
                          { isActive: val },
                          val ? `${pm.name} activado` : `${pm.name} desactivado`
                        )
                      }
                      color={colors.primary}
                    />
                    <Pressable
                      onPress={() => openPaymentEditor(pm)}
                      style={[styles.expandBtn, { borderColor: colors.borderStrong }]}
                      hitSlop={6}>
                      {isExpanded ? (
                        <ChevronUp size={16} color={colors.ink} />
                      ) : (
                        <ChevronDown size={16} color={colors.ink} />
                      )}
                    </Pressable>
                  </View>
                </View>

                {isExpanded ? (
                  <View
                    style={[
                      styles.editorBody,
                      { borderTopColor: colors.border },
                    ]}>
                    <TextInput
                      value={editPaymentName}
                      onChangeText={setEditPaymentName}
                      placeholder="Nombre del método"
                      placeholderTextColor={colors.inkMuted}
                      style={[
                        styles.input,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                          color: colors.ink,
                        },
                      ]}
                    />

                    <View style={styles.pillRow}>
                      {(['CASH', 'CARD', 'TRANSFER', 'OTHER'] as const).map((type) => {
                        const active = editPaymentType === type;
                        return (
                          <Pressable
                            key={type}
                            onPress={() => setEditPaymentType(type)}
                            style={[
                              styles.codeChip,
                              {
                                borderColor: active
                                  ? colors.primary
                                  : colors.borderStrong,
                                backgroundColor: active
                                  ? colors.primary
                                  : colors.surface,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.codeChipText,
                                { color: active ? '#FFFFFF' : colors.ink },
                              ]}>
                              {PAYMENT_TYPE_LABELS[type]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.fieldCol}>
                      <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                        % comisión interna de terminal (se descuenta solo en Reportes)
                      </Text>
                      <View
                        style={[
                          styles.percentInputWrap,
                          {
                            borderColor: colors.borderStrong,
                            backgroundColor: colors.surface,
                          },
                        ]}>
                        <TextInput
                          value={editPaymentCommission}
                          onChangeText={setEditPaymentCommission}
                          keyboardType="decimal-pad"
                          style={[styles.percentInput, { color: colors.ink }]}
                        />
                        <Percent size={14} color={colors.inkMuted} />
                      </View>
                    </View>

                    <View
                      style={[
                        styles.passFeeBox,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}>
                      <View style={styles.passFeeHeader}>
                        <View style={styles.passFeeTitleCol}>
                          <Text style={[styles.passFeeTitle, { color: colors.ink }]}>
                            Cobrar % extra al cliente al elegir este método
                          </Text>
                          <Text style={[styles.passFeeHint, { color: colors.inkMuted }]}>
                            Apagado por defecto. Se suma al total en el modal de cobro.
                          </Text>
                        </View>
                        <Switch
                          value={editPaymentPassFee}
                          onValueChange={(v) => {
                            setEditPaymentPassFee(v);
                            if (v && parsePercentToBps(editPaymentSurcharge) === 0) {
                              setEditPaymentSurcharge(editPaymentCommission || '3.6');
                            }
                          }}
                          color={colors.primary}
                        />
                      </View>

                      {editPaymentPassFee ? (
                        <View style={styles.passFeeExtra}>
                          <View style={styles.fieldCol}>
                            <Text
                              style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                              % extra a sumar al ticket
                            </Text>
                            <View
                              style={[
                                styles.percentInputWrap,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                },
                              ]}>
                              <TextInput
                                value={editPaymentSurcharge}
                                onChangeText={setEditPaymentSurcharge}
                                keyboardType="decimal-pad"
                                style={[styles.percentInput, { color: colors.ink }]}
                              />
                              <Percent size={14} color={colors.inkMuted} />
                            </View>
                          </View>
                          <View
                            style={[
                              styles.legalNotice,
                              {
                                backgroundColor: colors.warningSoft,
                                borderColor: colors.warningBorder,
                              },
                            ]}>
                            <Info size={14} color={colors.warning} />
                            <Text style={[styles.legalNoticeText, { color: colors.warning }]}>
                              En México, cobrar recargo adicional por pago con tarjeta está
                              prohibido por la LFPC (PROFECO). Úsalo bajo tu criterio.
                            </Text>
                          </View>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.editorFooter}>
                      <View style={styles.editorFooterLeft}>
                        {paymentMethods.length > 1 ? (
                          <Pressable
                            onPress={() => handleSafeDeletePayment(pm.id)}
                            style={[
                              styles.dangerIconBtn,
                              { borderColor: colors.dangerBorder },
                            ]}>
                            <Trash2 size={15} color={colors.danger} />
                          </Pressable>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => {
                          handleSafeUpdatePayment(
                            pm.id,
                            {
                              name: editPaymentName,
                              methodType: editPaymentType,
                              commissionBps: parsePercentToBps(editPaymentCommission),
                              passFeeToCustomer: editPaymentPassFee,
                              surchargeBps: editPaymentPassFee
                                ? parsePercentToBps(editPaymentSurcharge)
                                : 0,
                            },
                            'Método actualizado'
                          );
                          setEditingPaymentId(null);
                        }}
                        style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                        <Text style={styles.primaryBtnText}>Guardar</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 16,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitleCol: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  quickTemplatesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  templateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  templateChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  formBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  formTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '600',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  codeChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  codeChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldCol: {
    flex: 1,
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  percentInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    minHeight: 40,
    gap: 6,
  },
  percentInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    paddingVertical: 6,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 2,
  },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listStack: {
    gap: 8,
  },
  itemCard: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  itemRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 11,
    gap: 10,
  },
  itemLeftPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBubble: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfoCol: {
    flex: 1,
    gap: 2,
  },
  itemTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  miniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    alignItems: 'center',
  },
  itemMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemMetaAccent: {
    fontSize: 12,
    fontWeight: '800',
  },
  itemMetaWarn: {
    fontSize: 12,
    fontWeight: '700',
  },
  itemRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  expandBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorBody: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 10,
  },
  passFeeBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 10,
  },
  passFeeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  passFeeTitleCol: {
    flex: 1,
    gap: 2,
  },
  passFeeTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  passFeeHint: {
    fontSize: 11,
  },
  passFeeExtra: {
    gap: 8,
  },
  legalNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  legalNoticeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },
  editorFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  editorFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dangerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
