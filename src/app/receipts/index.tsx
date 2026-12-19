import { Image } from 'expo-image';
import { router } from 'expo-router';
import {
  ArrowLeft,
  Check,
  Moon,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  Sun,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PersistedOrderRecord } from '@/data/repository';
import { canRolePerformAction } from '@/domain/auth/pinAuth';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { ThermalTicketModal } from '@/features/pos/ThermalTicketModal';
import { useDirectOrderPrint } from '@/features/pos/useDirectOrderPrint';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

type ReceiptsFilter = 'ALL' | 'PAID' | 'REFUNDED';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString([], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getReceiptLabel(order: PersistedOrderRecord): string {
  const raw = order.orderName?.trim() ?? '';
  if (
    !raw ||
    raw === `Mostrador ${order.displayNumber}` ||
    raw === `Ticket ${order.displayNumber}`
  ) {
    return 'Mostrador';
  }
  return raw;
}

export default function ReceiptsScreen() {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const {
    isReady,
    catalog,
    orders,
    refunds,
    paymentInfoByOrderId,
    storeProfile,
    posLayoutPrefs,
    setColorSchemeMode,
    staffMembers,
    activeStaffId,
    pinSecurity,
    bootstrap,
    refundOrder,
    updatePosLayoutPrefs,
  } = usePosStore();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ReceiptsFilter>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);

  // Refund panel state
  const [refundMode, setRefundMode] = useState(false);
  const [refundItemIds, setRefundItemIds] = useState<string[]>([]);
  const [refundMethod, setRefundMethod] = useState<'CASH' | 'CARD' | 'TRANSFER'>('CASH');
  const [refundReason, setRefundReason] = useState('');
  const [refundPinOpen, setRefundPinOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const { requestDirectPrint, reprintDialog } = useDirectOrderPrint({
    onToast: setToast,
    onOpenPreview: () => setTicketModalOpen(true),
  });

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const paidOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'PAID')
        .sort((a, b) =>
          (b.closedAt ?? b.updatedAt).localeCompare(a.closedAt ?? a.updatedAt)
        ),
    [orders]
  );

  const refundedCentsByOrder = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of refunds) {
      map.set(r.orderId, (map.get(r.orderId) ?? 0) + r.amountCents);
    }
    return map;
  }, [refunds]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return paidOrders.filter((o) => {
      const refundedAmt = refundedCentsByOrder.get(o.id) ?? 0;
      if (filter === 'REFUNDED' && refundedAmt <= 0) return false;
      if (filter === 'PAID' && refundedAmt >= o.totalCents) return false;
      if (!q) return true;
      const hay =
        `${o.displayNumber} ${o.orderName ?? ''} ${o.customerNameSnapshot ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [paidOrders, refundedCentsByOrder, filter, query]);

  const activeOrder = useMemo(() => {
    if (selectedOrderId) {
      const found = paidOrders.find((o) => o.id === selectedOrderId);
      if (found) return found;
    }
    return isWide ? (filteredOrders[0] ?? null) : null;
  }, [selectedOrderId, paidOrders, filteredOrders, isWide]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const selectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    setRefundMode(false);
    setRefundItemIds([]);
    setRefundReason('');
  };

  const renderListPane = () => (
    <View
      style={[
        styles.listPane,
        isWide && styles.listPaneWide,
        isWide && { borderRightWidth: 1, borderRightColor: colors.border },
        { backgroundColor: colors.surface },
      ]}>
      <View
        style={[
          styles.searchToolbar,
          { backgroundColor: colors.surfaceSubtle, borderBottomColor: colors.border },
        ]}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Search size={15} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar folio, mesa o cliente..."
            placeholderTextColor={colors.inkMuted}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={15} color={colors.inkMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { id: 'ALL', label: `Todos (${paidOrders.length})` },
              { id: 'PAID', label: 'Vigentes' },
              { id: 'REFUNDED', label: 'Reembolsados' },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                style={[
                  styles.filterPill,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primary : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterPillText,
                    { color: active ? '#FFFFFF' : colors.inkSecondary },
                  ]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.listScroll}>
        {filteredOrders.length === 0 ? (
          <View style={styles.emptyBox}>
            <ReceiptText size={32} color={colors.inkMuted} />
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              Sin recibos cobrados
            </Text>
            <Text style={[styles.emptySub, { color: colors.inkMuted }]}>
              Los cobros que realices en Ventas aparecerán aquí.
            </Text>
          </View>
        ) : (
          filteredOrders.map((order) => {
            const isSelected = activeOrder?.id === order.id;
            const refundedAmt = refundedCentsByOrder.get(order.id) ?? 0;
            const payInfo = paymentInfoByOrderId[order.id];

            return (
              <Pressable
                key={order.id}
                onPress={() => selectOrder(order.id)}
                style={({ pressed }) => [
                  styles.receiptRow,
                  {
                    borderBottomColor: colors.border,
                    backgroundColor: isSelected ? colors.primarySoft : colors.surface,
                  },
                  pressed && !isSelected && { backgroundColor: colors.surfaceSubtle },
                ]}>
                <View style={styles.rowLeft}>
                  <Text style={[styles.rowAmount, { color: colors.ink }]}>
                    {formatCurrencyCents(order.totalCents)}
                  </Text>
                  <Text style={[styles.rowMeta, { color: colors.inkMuted }]}>
                    {formatTime(order.closedAt ?? order.updatedAt)} · #{order.displayNumber}{' '}
                    · {getReceiptLabel(order)}
                  </Text>
                </View>

                <View style={styles.rowRight}>
                  {refundedAmt > 0 ? (
                    <View
                      style={[
                        styles.refundBadge,
                        { backgroundColor: colors.dangerSoft },
                      ]}>
                      <Text style={[styles.refundBadgeText, { color: colors.danger }]}>
                        {refundedAmt >= order.totalCents ? 'Reembolsado' : 'Parcial'}
                      </Text>
                    </View>
                  ) : payInfo ? (
                    <Text style={[styles.methodTag, { color: colors.inkSecondary }]}>
                      {payInfo.methodName}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );

  const renderDetailPane = () => {
    if (!activeOrder) {
      return (
        <View style={[styles.detailEmpty, { backgroundColor: colors.canvas }]}>
          <ReceiptText size={36} color={colors.inkMuted} />
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>
            Selecciona un recibo
          </Text>
          <Text style={[styles.emptySub, { color: colors.inkMuted }]}>
            Aquí verás el detalle completo, podrás reimprimir o hacer reembolsos.
          </Text>
        </View>
      );
    }

    const orderRefunds = refunds.filter((r) => r.orderId === activeOrder.id);
    const totalRefunded = orderRefunds.reduce((s, r) => s + r.amountCents, 0);
    const remainingRefundable = Math.max(0, activeOrder.totalCents - totalRefunded);
    const payInfo = paymentInfoByOrderId[activeOrder.id] ?? null;
    const diningOpt = catalog.diningOptions.find(
      (d) => d.id === activeOrder.diningOptionId
    );
    const rootItems = activeOrder.items.filter(
      (i) => i.parentItemId === null && i.prepStatus !== 'VOIDED'
    );

    const getRootItemTotal = (itemId: string) => {
      const item = rootItems.find((i) => i.id === itemId);
      if (!item) return 0;
      const children = activeOrder.items.filter(
        (c) => c.parentItemId === item.id && c.prepStatus !== 'VOIDED'
      );
      if (children.length === 0) return item.totalCents;
      return Math.max(
        0,
        item.unitPriceCents * item.quantity -
          item.discountCents +
          children.reduce((s, c) => s + c.totalCents, 0)
      );
    };

    const selectedRefundCents =
      refundItemIds.length === 0
        ? remainingRefundable
        : Math.min(
            remainingRefundable,
            refundItemIds.reduce((s, id) => s + getRootItemTotal(id), 0)
          );

    const toggleRefundItem = (itemId: string) => {
      setRefundItemIds((prev) =>
        prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
      );
    };

    const activeStaff =
      staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;

    const executeRefund = () => {
      try {
        refundOrder({
          orderId: activeOrder.id,
          amountCents: selectedRefundCents,
          reason: refundReason.trim() || 'Reembolso a cliente',
          itemIds: refundItemIds,
          methodType: refundMethod,
        });
        setRefundMode(false);
        setRefundItemIds([]);
        setRefundReason('');
        setToast(
          `Reembolso de ${formatCurrencyCents(selectedRefundCents)} registrado`
        );
      } catch (err) {
        setToast(err instanceof Error ? err.message : 'No se pudo reembolsar');
      }
    };

    const handleConfirmRefund = () => {
      if (
        pinSecurity.pinLockEnabled &&
        pinSecurity.requirePinForVoidAndRefund &&
        (!activeStaff || !canRolePerformAction(activeStaff.role, 'ISSUE_REFUND'))
      ) {
        setRefundPinOpen(true);
        return;
      }
      executeRefund();
    };

    return (
      <View style={[styles.detailPane, { backgroundColor: colors.canvas }]}>
        {!isWide ? (
          <View
            style={[
              styles.mobileBackStrip,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <Pressable
              onPress={() => setSelectedOrderId(null)}
              style={styles.mobileBackLink}>
              <ArrowLeft size={16} color={colors.primary} />
              <Text style={[styles.mobileBackText, { color: colors.primary }]}>
                Volver a la lista de recibos
              </Text>
            </Pressable>
          </View>
        ) : null}

        <ScrollView contentContainerStyle={styles.detailScroll}>
          <View
            style={[
              styles.detailCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.detailHero}>
              {storeProfile.logoUrl ? (
                <Image
                  source={{ uri: storeProfile.logoUrl }}
                  style={styles.detailStoreLogo}
                  contentFit="cover"
                />
              ) : null}
              <Text style={[styles.detailStoreName, { color: colors.inkSecondary }]}>
                {storeProfile.organizationName}
                {storeProfile.storeName ? ` · ${storeProfile.storeName}` : ''}
              </Text>
              <Text style={[styles.detailTotal, { color: colors.ink }]}>
                {formatCurrencyCents(activeOrder.totalCents)}
              </Text>
              <Text style={[styles.detailSub, { color: colors.inkSecondary }]}>
                Recibo #{activeOrder.displayNumber} · {getReceiptLabel(activeOrder)} ·{' '}
                {diningOpt?.name ?? 'Aquí'}
              </Text>
              <Text style={[styles.detailDate, { color: colors.inkMuted }]}>
                {formatTime(activeOrder.closedAt ?? activeOrder.updatedAt)}
                {activeOrder.customerNameSnapshot
                  ? ` · Cliente: ${activeOrder.customerNameSnapshot}`
                  : ''}
              </Text>
            </View>

            <View style={styles.actionBtnsRow}>
              <Pressable
                onPress={() =>
                  void requestDirectPrint({
                    order: activeOrder,
                    kind: 'RECEIPT',
                    payment: payInfo ?? null,
                  })
                }
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Printer size={16} color={colors.primary} />
                <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                  Imprimir ticket
                </Text>
              </Pressable>

              {remainingRefundable > 0 ? (
                <Pressable
                  onPress={() => {
                    setRefundMode((v) => !v);
                    setRefundItemIds([]);
                  }}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                    },
                  ]}>
                  <RotateCcw size={16} color={colors.danger} />
                  <Text style={[styles.actionBtnText, { color: colors.danger }]}>
                    {refundMode ? 'Cancelar reembolso' : 'Reembolsar'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.hairline, { backgroundColor: colors.border }]} />

            {refundMode ? (
              <View
                style={[
                  styles.refundBox,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}>
                <Text style={[styles.refundTitle, { color: colors.danger }]}>
                  Reembolso ({formatCurrencyCents(selectedRefundCents)})
                </Text>
                <Text style={[styles.refundHint, { color: colors.inkSecondary }]}>
                  Toca artículos abajo para reembolso parcial, o déjalos sin marcar para
                  reembolso total del saldo restante ({formatCurrencyCents(remainingRefundable)}).
                </Text>

                <View style={styles.refundMethodsRow}>
                  {(
                    [
                      { id: 'CASH', label: 'Efectivo (sale de caja)' },
                      { id: 'CARD', label: 'Tarjeta' },
                      { id: 'TRANSFER', label: 'Transferencia' },
                    ] as const
                  ).map((m) => {
                    const active = refundMethod === m.id;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => setRefundMethod(m.id)}
                        style={[
                          styles.filterPill,
                          {
                            borderColor: active ? colors.danger : colors.borderStrong,
                            backgroundColor: active ? colors.danger : colors.surface,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: active ? '#FFFFFF' : colors.ink },
                          ]}>
                          {m.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={refundReason}
                  onChangeText={setRefundReason}
                  placeholder="Motivo del reembolso (ej. Error de cobro, devolución)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.refundInput,
                    {
                      borderColor: colors.dangerBorder,
                      backgroundColor: colors.surface,
                      color: colors.ink,
                    },
                  ]}
                />

                <Pressable
                  onPress={handleConfirmRefund}
                  style={[styles.confirmRefundBtn, { backgroundColor: colors.danger }]}>
                  <Text style={styles.confirmRefundText}>
                    Confirmar reembolso {formatCurrencyCents(selectedRefundCents)}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Itemized Lines */}
            <View style={styles.itemsSection}>
              {rootItems.map((item) => {
                const children = activeOrder.items.filter(
                  (c) => c.parentItemId === item.id && c.prepStatus !== 'VOIDED'
                );
                const itemTotal = getRootItemTotal(item.id);
                const isChecked = refundItemIds.includes(item.id);

                return (
                  <Pressable
                    key={item.id}
                    disabled={!refundMode}
                    onPress={() => toggleRefundItem(item.id)}
                    style={[
                      styles.itemRow,
                      { borderBottomColor: colors.border },
                      refundMode &&
                        isChecked && {
                          backgroundColor: colors.dangerSoft,
                          paddingHorizontal: 8,
                          borderRadius: 8,
                        },
                    ]}>
                    {refundMode ? (
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: isChecked ? colors.danger : colors.borderStrong,
                            backgroundColor: isChecked ? colors.danger : colors.surface,
                          },
                        ]}>
                        {isChecked ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                      </View>
                    ) : null}

                    <View style={styles.itemMain}>
                      <Text style={[styles.itemName, { color: colors.ink }]}>
                        {item.quantity}× {item.productNameSnapshot}
                        {item.variantNameSnapshot ? ` (${item.variantNameSnapshot})` : ''}
                      </Text>
                      {children.length === 0 && item.modifiers.length > 0 ? (
                        <Text style={[styles.itemMods, { color: colors.inkMuted }]}>
                          {item.modifiers.map((m) => m.modifierNameSnapshot).join(', ')}
                        </Text>
                      ) : null}
                      {children.map((ch) => (
                        <Text
                          key={ch.id}
                          style={[styles.itemMods, { color: colors.inkSecondary }]}>
                          • {ch.quantity}× {ch.productNameSnapshot}
                          {ch.modifiers.length > 0
                            ? ` (${ch.modifiers.map((m) => m.modifierNameSnapshot).join(', ')})`
                            : ''}
                        </Text>
                      ))}
                    </View>
                    <Text style={[styles.itemPrice, { color: colors.ink }]}>
                      {formatCurrencyCents(itemTotal)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Totals & Payment summary */}
            <View style={styles.totalsBox}>
              {activeOrder.discountCents > 0 ? (
                <View style={styles.totalLine}>
                  <Text style={[styles.totalLabel, { color: colors.inkSecondary }]}>
                    Descuentos
                  </Text>
                  <Text style={[styles.totalVal, { color: colors.success }]}>
                    -{formatCurrencyCents(activeOrder.discountCents)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.totalLine}>
                <Text style={[styles.totalLabelBold, { color: colors.ink }]}>Total</Text>
                <Text style={[styles.totalValBold, { color: colors.ink }]}>
                  {formatCurrencyCents(activeOrder.totalCents)}
                </Text>
              </View>
              {payInfo ? (
                <>
                  <View style={styles.totalLine}>
                    <Text style={[styles.totalLabel, { color: colors.inkSecondary }]}>
                      Pagado ({payInfo.methodName})
                    </Text>
                    <Text style={[styles.totalVal, { color: colors.ink }]}>
                      {formatCurrencyCents(payInfo.tenderedCents)}
                    </Text>
                  </View>
                  {payInfo.changeCents > 0 ? (
                    <View style={styles.totalLine}>
                      <Text style={[styles.totalLabel, { color: colors.inkSecondary }]}>
                        Cambio
                      </Text>
                      <Text style={[styles.totalVal, { color: colors.inkSecondary }]}>
                        {formatCurrencyCents(payInfo.changeCents)}
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>

            {/* Refund history on this receipt */}
            {orderRefunds.length > 0 ? (
              <View
                style={[
                  styles.refundHistoryBox,
                  {
                    borderTopColor: colors.border,
                  },
                ]}>
                <Text style={[styles.refundHistHeading, { color: colors.danger }]}>
                  Reembolsos aplicados (-{formatCurrencyCents(totalRefunded)})
                </Text>
                {orderRefunds.map((rf) => (
                  <View key={rf.id} style={styles.totalLine}>
                    <Text style={[styles.itemMods, { color: colors.inkSecondary }]}>
                      {formatTime(rf.createdAt)} · {rf.reason}
                    </Text>
                    <Text style={[styles.itemPrice, { color: colors.danger }]}>
                      -{formatCurrencyCents(rf.amountCents)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </ScrollView>

        <ThermalTicketModal
          key={activeOrder.id}
          visible={ticketModalOpen}
          order={activeOrder}
          store={storeProfile}
          diningOptionName={diningOpt?.name}
          payment={payInfo}
          initialKind="RECEIPT"
          defaultPaperWidth={posLayoutPrefs.thermalPaperWidth}
          onChangePaperWidth={(w) => updatePosLayoutPrefs({ thermalPaperWidth: w })}
          onClose={() => setTicketModalOpen(false)}
        />
        {reprintDialog}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable
          onPress={() => router.replace('/pos')}
          style={styles.backBtn}
          hitSlop={8}>
          <ArrowLeft size={19} color="#FFFFFF" />
          <Text style={styles.backText}>Ventas</Text>
        </Pressable>
        <Text style={styles.topTitle}>Recibos</Text>
        <View style={styles.topRight}>
          <View style={styles.countBadgeTop}>
            <Text style={styles.countBadgeText}>{paidOrders.length}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Tema claro' : 'Tema oscuro'}
            onPress={() => setColorSchemeMode(isDark ? 'LIGHT' : 'DARK')}
            style={styles.themeIconBtn}
            hitSlop={8}>
            {isDark ? (
              <Sun size={16} color="#FFFFFF" />
            ) : (
              <Moon size={16} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </View>

      <View style={styles.workspace}>
        {isWide ? (
          <>
            {renderListPane()}
            {renderDetailPane()}
          </>
        ) : activeOrder ? (
          renderDetailPane()
        ) : (
          renderListPane()
        )}
      </View>

      {toast ? (
        <View pointerEvents="none" style={styles.toastAnchor}>
          <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
            <Text style={[styles.toastText, { color: colors.canvas }]}>{toast}</Text>
          </View>
        </View>
      ) : null}

      <PinPadModal
        visible={refundPinOpen}
        title="Autorizar reembolso"
        subtitle="Ingresa PIN de Dueño o Gerente para confirmar la devolución."
        requiredAction="ISSUE_REFUND"
        staffMembers={staffMembers}
        onClose={() => setRefundPinOpen(false)}
        onAuthorized={() => {
          setRefundPinOpen(false);
          if (!activeOrder) return;
          try {
            const orderRefunds = refunds.filter((r) => r.orderId === activeOrder.id);
            const totalRefunded = orderRefunds.reduce((s, r) => s + r.amountCents, 0);
            const remainingRefundable = Math.max(0, activeOrder.totalCents - totalRefunded);
            const rootItems = activeOrder.items.filter(
              (i) => i.parentItemId === null && i.prepStatus !== 'VOIDED'
            );
            const getRootTotal = (itemId: string) => {
              const item = rootItems.find((i) => i.id === itemId);
              if (!item) return 0;
              const children = activeOrder.items.filter(
                (c) => c.parentItemId === item.id && c.prepStatus !== 'VOIDED'
              );
              if (children.length === 0) return item.totalCents;
              return Math.max(
                0,
                item.unitPriceCents * item.quantity -
                  item.discountCents +
                  children.reduce((s, c) => s + c.totalCents, 0)
              );
            };
            const amt =
              refundItemIds.length === 0
                ? remainingRefundable
                : Math.min(
                    remainingRefundable,
                    refundItemIds.reduce((s, id) => s + getRootTotal(id), 0)
                  );
            refundOrder({
              orderId: activeOrder.id,
              amountCents: amt,
              reason: refundReason.trim() || 'Reembolso a cliente',
              itemIds: refundItemIds,
              methodType: refundMethod,
            });
            setRefundMode(false);
            setRefundItemIds([]);
            setRefundReason('');
            setToast(`Reembolso de ${formatCurrencyCents(amt)} registrado`);
          } catch (err) {
            setToast(err instanceof Error ? err.message : 'No se pudo reembolsar');
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  countBadgeTop: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  workspace: {
    flex: 1,
    flexDirection: 'row',
  },
  listPane: {
    flex: 1,
    minWidth: 0,
  },
  listPaneWide: {
    maxWidth: 420,
  },
  searchToolbar: {
    padding: 12,
    gap: 10,
    borderBottomWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listScroll: {
    flexGrow: 1,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  rowLeft: {
    flex: 1,
    gap: 2,
  },
  rowAmount: {
    fontSize: 16,
    fontWeight: '800',
  },
  rowMeta: {
    fontSize: 12,
  },
  rowRight: {
    alignItems: 'flex-end',
  },
  methodTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  refundBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  refundBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
  },
  detailPane: {
    flex: 1.5,
    minWidth: 0,
  },
  detailEmpty: {
    flex: 1.5,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  mobileBackStrip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  mobileBackLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mobileBackText: {
    fontSize: 13,
    fontWeight: '700',
  },
  detailScroll: {
    padding: 16,
  },
  detailCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  detailHero: {
    alignItems: 'center',
    gap: 4,
  },
  detailStoreLogo: {
    width: 56,
    height: 56,
    borderRadius: 12,
    marginBottom: 4,
  },
  detailStoreName: {
    fontSize: 13,
    fontWeight: '700',
  },
  detailTotal: {
    fontSize: 30,
    fontWeight: '800',
  },
  detailSub: {
    fontSize: 14,
    fontWeight: '700',
  },
  detailDate: {
    fontSize: 12,
  },
  actionBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    minWidth: 170,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  hairline: {
    height: 1,
  },
  refundBox: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  refundTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  refundHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  refundMethodsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  refundInput: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  confirmRefundBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmRefundText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  itemsSection: {
    gap: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemMain: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemMods: {
    fontSize: 12,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '800',
  },
  totalsBox: {
    gap: 6,
    paddingTop: 4,
  },
  totalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 13,
  },
  totalVal: {
    fontSize: 14,
    fontWeight: '700',
  },
  totalLabelBold: {
    fontSize: 16,
    fontWeight: '800',
  },
  totalValBold: {
    fontSize: 18,
    fontWeight: '800',
  },
  refundHistoryBox: {
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 6,
  },
  refundHistHeading: {
    fontSize: 13,
    fontWeight: '800',
  },
  toastAnchor: {
    position: 'absolute',
    top: 66,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
