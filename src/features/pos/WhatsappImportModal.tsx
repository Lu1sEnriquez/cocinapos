import * as Clipboard from 'expo-clipboard';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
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
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedCustomer, TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import type { OnlineMenuCoupon } from '@/domain/online-menu/onlineMenu';
import {
  parseWhatsappOrderMessage,
  type ParsedWhatsappImportItem,
  type ParsedWhatsappOrder,
} from '@/domain/online-menu/whatsappImport';
import type { ImportWhatsappOrderParams } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

interface WhatsappImportModalProps {
  visible: boolean;
  catalog: TaqueriaCatalogSnapshot;
  customers: readonly SeedCustomer[];
  orders: readonly PersistedOrderRecord[];
  coupons?: readonly OnlineMenuCoupon[];
  hasActiveOrderWithItems: boolean;
  activeOrderTitle?: string;
  onClose: () => void;
  onImport: (params: ImportWhatsappOrderParams) => Promise<{
    addedCount: number;
    orderDisplayNumber: string;
    customerAction: 'CREATED' | 'UPDATED' | 'MATCHED' | 'NONE';
  }>;
}

const PAYMENT_LABELS: Record<string, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

function WhatsappImportContent({
  catalog,
  customers,
  orders,
  coupons = [],
  hasActiveOrderWithItems,
  activeOrderTitle,
  onClose,
  onImport,
}: Omit<WhatsappImportModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [rawText, setRawText] = useState('');
  const [targetMode, setTargetMode] = useState<'NEW_ORDER' | 'APPEND_ACTIVE'>(
    'NEW_ORDER'
  );
  const [excludedKeys, setExcludedKeys] = useState<Record<string, boolean>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clipboardHint, setClipboardHint] = useState<string | null>(null);

  const parsed: ParsedWhatsappOrder | null = useMemo(
    () => parseWhatsappOrderMessage(rawText, catalog, customers, orders, coupons),
    [rawText, catalog, customers, orders, coupons]
  );

  const effectiveItems = useMemo(() => {
    if (!parsed) return [];
    return parsed.items.map((item) => {
      const qty = Math.max(1, qtyOverrides[item.key] ?? item.quantity);
      const selected = item.status === 'READY' && !excludedKeys[item.key];
      return {
        ...item,
        effectiveQty: qty,
        effectiveTotalCents: item.recalculatedUnitPriceCents * qty,
        selected,
      };
    });
  }, [parsed, qtyOverrides, excludedKeys]);

  const selectedItems = useMemo(
    () => effectiveItems.filter((item) => item.selected),
    [effectiveItems]
  );

  const selectedTotalCents = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.effectiveTotalCents, 0),
    [selectedItems]
  );

  const selectedUnits = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.effectiveQty, 0),
    [selectedItems]
  );

  const handlePasteFromClipboard = async () => {
    setErrorMsg(null);
    setClipboardHint(null);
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
      if (!text || !text.trim()) {
        setClipboardHint('El portapapeles está vacío. Copia primero el mensaje en WhatsApp.');
        return;
      }
      setRawText(text);
      setExcludedKeys({});
      setQtyOverrides({});
    } catch {
      setClipboardHint(
        'No se pudo leer el portapapeles automáticamente. Pega el mensaje directo en el recuadro.'
      );
    }
  };

  const toggleItemSelected = (item: ParsedWhatsappImportItem) => {
    if (item.status !== 'READY') return;
    setExcludedKeys((prev) => ({
      ...prev,
      [item.key]: !prev[item.key],
    }));
  };

  const adjustQty = (key: string, current: number, delta: number) => {
    const next = Math.max(1, Math.min(99, current + delta));
    setQtyOverrides((prev) => ({ ...prev, [key]: next }));
  };

  const handleConfirm = async () => {
    if (!parsed || selectedItems.length === 0) {
      setErrorMsg('Selecciona al menos un producto válido para agregar al TPV.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onImport({
        targetMode: hasActiveOrderWithItems ? targetMode : 'NEW_ORDER',
        orderRef: parsed.orderRef,
        diningOptionId: parsed.diningOptionId,
        tableId: parsed.matchedTableId,
        customer: {
          name: parsed.customer.name,
          phone: parsed.customer.phone,
          address: parsed.customer.address,
          references: parsed.customer.references,
        },
        paymentMethod: parsed.paymentMethod,
        cashChangeFor: parsed.cashChangeFor,
        scheduledTime: parsed.scheduledTime,
        deliveryZoneName: parsed.deliveryZoneName,
        deliveryFeeCents: parsed.deliveryFeeCents,
        gpsUrl: parsed.gpsUrl,
        promoLabel: parsed.promo
          ? `${parsed.promo.source === 'wheel' ? 'Ruleta' : 'Cupón'}: ${parsed.promo.codeOrLabel}${parsed.promo.estimatedDiscountCents > 0 ? ` (-${formatCurrencyCents(parsed.promo.estimatedDiscountCents)})` : ''}`
          : null,
        generalNotes: parsed.generalNotes,
        items: selectedItems
          .filter((i) => i.productId && i.variantId)
          .map((i) => ({
            productId: i.productId!,
            variantId: i.variantId!,
            quantity: i.effectiveQty,
            notes: i.notes,
            isCombo: i.isCombo,
            modifierInputs: i.modifierInputs,
            comboSlotSelections: i.comboSlotSelections,
          })),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo importar el pedido.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType={isFullScreen ? 'slide' : 'fade'}
      onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        avoidKeyboard
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <View
            style={[
              styles.header,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
              },
            ]}>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}
              hitSlop={8}>
              <X size={18} color={colors.ink} />
            </Pressable>
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                Importar pedido de WhatsApp
              </Text>
              <Text
                style={[styles.subtitle, { color: colors.inkMuted }]}
                numberOfLines={1}>
                Pega el mensaje del cliente para revisar y cargar al TPV
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.scrollFlex}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled">
            {/* Paste controls */}
            <View style={styles.pasteActionsRow}>
              <Pressable
                onPress={() => void handlePasteFromClipboard()}
                style={[styles.pastePrimaryBtn, { backgroundColor: '#16A34A' }]}>
                <ClipboardPaste size={16} color="#FFFFFF" />
                <Text style={styles.pastePrimaryText}>Pegar del portapapeles</Text>
              </Pressable>

              {rawText.trim().length > 0 ? (
                <Pressable
                  onPress={() => {
                    setRawText('');
                    setExcludedKeys({});
                    setQtyOverrides({});
                    setErrorMsg(null);
                    setClipboardHint(null);
                  }}
                  style={[
                    styles.clearBtn,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Trash2 size={15} color={colors.inkSecondary} />
                  <Text style={[styles.clearBtnText, { color: colors.inkSecondary }]}>
                    Limpiar
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <TextInput
              value={rawText}
              onChangeText={(txt) => {
                setRawText(txt);
                setErrorMsg(null);
                setClipboardHint(null);
              }}
              multiline
              textAlignVertical="top"
              placeholder="Pega aquí el mensaje de WhatsApp del menú web (incluyendo [POS:...])..."
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.pasteInput,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />

            {clipboardHint ? (
              <Text style={[styles.hintText, { color: colors.inkSecondary }]}>
                {clipboardHint}
              </Text>
            ) : null}

            {/* Empty parse error */}
            {rawText.trim().length > 0 && !parsed ? (
              <View
                style={[
                  styles.alertCard,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}>
                <AlertTriangle size={16} color={colors.danger} />
                <Text style={[styles.alertText, { color: colors.danger }]}>
                  No pudimos reconocer artículos en ese texto. Asegúrate de copiar el
                  mensaje completo del pedido.
                </Text>
              </View>
            ) : null}

            {/* Parsed preview */}
            {parsed ? (
              <>
                {/* Mode badge & Ref */}
                <View style={styles.metaStrip}>
                  <View
                    style={[
                      styles.modeBadge,
                      {
                        backgroundColor:
                          parsed.mode === 'PAYLOAD'
                            ? 'rgba(22, 163, 74, 0.14)'
                            : 'rgba(217, 119, 6, 0.16)',
                      },
                    ]}>
                    {parsed.mode === 'PAYLOAD' ? (
                      <CheckCircle2 size={14} color="#15803D" />
                    ) : (
                      <AlertTriangle size={14} color="#B45309" />
                    )}
                    <Text
                      style={[
                        styles.modeBadgeText,
                        {
                          color: parsed.mode === 'PAYLOAD' ? '#15803D' : '#B45309',
                        },
                      ]}>
                      {parsed.mode === 'PAYLOAD'
                        ? 'Código POS verificado'
                        : 'Lectura por texto (respaldo)'}
                    </Text>
                  </View>

                  {parsed.orderRef ? (
                    <View
                      style={[
                        styles.refPill,
                        {
                          backgroundColor: colors.primarySoft,
                          borderColor: colors.primaryBorder,
                        },
                      ]}>
                      <Text style={[styles.refPillText, { color: colors.primary }]}>
                        #{parsed.orderRef}
                      </Text>
                    </View>
                  ) : null}

                  {parsed.scheduledTime ? (
                    <View
                      style={[
                        styles.refPill,
                        {
                          backgroundColor: 'rgba(234, 88, 12, 0.14)',
                          borderColor: 'rgba(234, 88, 12, 0.35)',
                        },
                      ]}>
                      <Text style={[styles.refPillText, { color: '#C2410C' }]}>
                        AGENDADO · {parsed.scheduledTime}
                      </Text>
                    </View>
                  ) : null}

                  <View
                    style={[
                      styles.refPill,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}>
                    <ShoppingBag size={12} color={colors.inkSecondary} />
                    <Text
                      style={[styles.refPillText, { color: colors.inkSecondary }]}>
                      {parsed.diningOptionName}
                      {parsed.tableName ? ` · ${parsed.tableName}` : ''}
                    </Text>
                  </View>
                </View>

                {/* Warnings (including duplicate order alert) */}
                {parsed.warnings.map((warn, idx) => (
                  <View
                    key={`w-${idx}`}
                    style={[
                      styles.alertCard,
                      {
                        backgroundColor: parsed.duplicateOrderDisplayNumber && idx === 0
                          ? colors.dangerSoft
                          : 'rgba(217, 119, 6, 0.12)',
                        borderColor: parsed.duplicateOrderDisplayNumber && idx === 0
                          ? colors.dangerBorder
                          : 'rgba(217, 119, 6, 0.32)',
                      },
                    ]}>
                    <AlertTriangle
                      size={16}
                      color={
                        parsed.duplicateOrderDisplayNumber && idx === 0
                          ? colors.danger
                          : '#B45309'
                      }
                    />
                    <Text
                      style={[
                        styles.alertText,
                        {
                          color:
                            parsed.duplicateOrderDisplayNumber && idx === 0
                              ? colors.danger
                              : '#92400E',
                        },
                      ]}>
                      {warn}
                    </Text>
                  </View>
                ))}

                {/* Customer summary */}
                <View
                  style={[
                    styles.summaryCard,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}>
                  <View style={styles.summaryCardHeader}>
                    <View style={styles.summaryTitleRow}>
                      <User size={15} color={colors.primary} />
                      <Text style={[styles.summaryTitle, { color: colors.ink }]}>
                        {parsed.customer.name || 'Cliente sin nombre'}
                      </Text>
                    </View>
                    {parsed.customer.name || parsed.customer.phone ? (
                      <View
                        style={[
                          styles.customerStatusPill,
                          {
                            backgroundColor: parsed.customer.matchedCustomer
                              ? 'rgba(22, 163, 74, 0.14)'
                              : colors.primarySoft,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.customerStatusText,
                            {
                              color: parsed.customer.matchedCustomer
                                ? '#15803D'
                                : colors.primary,
                            },
                          ]}>
                          {parsed.customer.matchedCustomer
                            ? parsed.customer.willUpdateExisting
                              ? 'Cliente existente · actualiza datos'
                              : 'Cliente existente'
                            : 'Cliente nuevo'}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {parsed.customer.phone ? (
                    <View style={styles.detailRow}>
                      <Phone size={13} color={colors.inkMuted} />
                      <Text style={[styles.detailText, { color: colors.inkSecondary }]}>
                        {parsed.customer.phone}
                      </Text>
                    </View>
                  ) : null}

                  {parsed.customer.address ? (
                    <View style={styles.detailRow}>
                      <MapPin size={13} color={colors.inkMuted} />
                      <Text style={[styles.detailText, { color: colors.inkSecondary }]}>
                        {parsed.customer.address}
                        {parsed.customer.references
                          ? ` (${parsed.customer.references})`
                          : ''}
                      </Text>
                    </View>
                  ) : null}

                  {parsed.deliveryZoneName ? (
                    <Text style={[styles.detailMeta, { color: colors.inkSecondary }]}>
                      Colonia:{' '}
                      <Text style={{ fontWeight: '800', color: colors.ink }}>
                        {parsed.deliveryZoneName}
                      </Text>
                      {parsed.deliveryFeeCents > 0
                        ? ` · Envío ${formatCurrencyCents(parsed.deliveryFeeCents)}`
                        : ' · Envío gratis'}
                    </Text>
                  ) : null}

                  {parsed.gpsUrl ? (
                    <Text style={[styles.detailMeta, { color: '#15803D', fontWeight: '700' }]}>
                      📍 Ubicación GPS adjunta en el pedido
                    </Text>
                  ) : null}

                  {parsed.promo ? (
                    <Text
                      style={[
                        styles.detailMeta,
                        {
                          color: parsed.promo.verifiedInCatalog ? '#15803D' : '#B45309',
                          fontWeight: '800',
                        },
                      ]}>
                      {parsed.promo.source === 'wheel'
                        ? `🎁 Premio ruleta: ${parsed.promo.label}`
                        : parsed.promo.verifiedInCatalog
                          ? `🏷️ Cupón verificado: ${parsed.promo.codeOrLabel} (${parsed.promo.label})`
                          : `⚠️ Cupón no encontrado en TPV: ${parsed.promo.codeOrLabel}`}
                      {parsed.promo.estimatedDiscountCents > 0
                        ? ` · -${formatCurrencyCents(parsed.promo.estimatedDiscountCents)}`
                        : ''}
                    </Text>
                  ) : null}

                  {parsed.paymentMethod ? (
                    <Text style={[styles.detailMeta, { color: colors.inkSecondary }]}>
                      Pago preferido:{' '}
                      <Text style={{ fontWeight: '800', color: colors.ink }}>
                        {PAYMENT_LABELS[parsed.paymentMethod] ?? parsed.paymentMethod}
                        {parsed.cashChangeFor ? ` (paga con ${parsed.cashChangeFor})` : ''}
                      </Text>
                    </Text>
                  ) : null}

                  {parsed.generalNotes ? (
                    <Text style={[styles.detailMeta, { color: colors.inkSecondary }]}>
                      Notas:{' '}
                      <Text style={{ color: colors.ink }}>{parsed.generalNotes}</Text>
                    </Text>
                  ) : null}
                </View>

                {/* Target ticket selector if an active order already has items */}
                {hasActiveOrderWithItems ? (
                  <View style={styles.targetRow}>
                    <Pressable
                      onPress={() => setTargetMode('NEW_ORDER')}
                      style={[
                        styles.targetPill,
                        {
                          borderColor:
                            targetMode === 'NEW_ORDER'
                              ? colors.primary
                              : colors.borderStrong,
                          backgroundColor:
                            targetMode === 'NEW_ORDER'
                              ? colors.primarySoft
                              : colors.surface,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.targetPillText,
                          {
                            color:
                              targetMode === 'NEW_ORDER'
                                ? colors.primary
                                : colors.inkSecondary,
                          },
                        ]}>
                        Crear ticket nuevo
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setTargetMode('APPEND_ACTIVE')}
                      style={[
                        styles.targetPill,
                        {
                          borderColor:
                            targetMode === 'APPEND_ACTIVE'
                              ? colors.primary
                              : colors.borderStrong,
                          backgroundColor:
                            targetMode === 'APPEND_ACTIVE'
                              ? colors.primarySoft
                              : colors.surface,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.targetPillText,
                          {
                            color:
                              targetMode === 'APPEND_ACTIVE'
                                ? colors.primary
                                : colors.inkSecondary,
                          },
                        ]}
                        numberOfLines={1}>
                        Sumar a {activeOrderTitle || 'ticket actual'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {/* Items review list */}
                <View style={styles.itemsSection}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                    Productos detectados ({effectiveItems.length}) · precios recalculados
                    en TPV
                  </Text>

                  {effectiveItems.map((item) => {
                    const isReady = item.status === 'READY';
                    return (
                      <View
                        key={item.key}
                        style={[
                          styles.itemCard,
                          {
                            backgroundColor: isReady
                              ? item.selected
                                ? colors.surface
                                : colors.surfaceSubtle
                              : colors.dangerSoft,
                            borderColor: isReady
                              ? item.selected
                                ? colors.primaryBorder
                                : colors.border
                              : colors.dangerBorder,
                            opacity: isReady && !item.selected ? 0.6 : 1,
                          },
                        ]}>
                        <View style={styles.itemTopRow}>
                          <Pressable
                            disabled={!isReady}
                            onPress={() => toggleItemSelected(item)}
                            style={styles.itemLead}>
                            <View
                              style={[
                                styles.checkbox,
                                {
                                  borderColor: isReady
                                    ? item.selected
                                      ? colors.primary
                                      : colors.borderStrong
                                    : colors.danger,
                                  backgroundColor:
                                    isReady && item.selected
                                      ? colors.primary
                                      : colors.surface,
                                },
                              ]}>
                              {isReady && item.selected ? (
                                <Check size={13} color="#FFFFFF" />
                              ) : null}
                            </View>

                            <View style={styles.itemCopy}>
                              <View style={styles.itemNameRow}>
                                <Text
                                  style={[styles.itemName, { color: colors.ink }]}
                                  numberOfLines={2}>
                                  {item.productName}
                                  {item.variantName ? ` (${item.variantName})` : ''}
                                </Text>
                                {item.isCombo ? (
                                  <View
                                    style={[
                                      styles.comboChip,
                                      { backgroundColor: colors.primarySoft },
                                    ]}>
                                    <Sparkles size={10} color={colors.primary} />
                                    <Text
                                      style={[
                                        styles.comboChipText,
                                        { color: colors.primary },
                                      ]}>
                                      Combo
                                    </Text>
                                  </View>
                                ) : null}
                              </View>

                              {item.modifierSummaryLines.map((line, mIdx) => (
                                <Text
                                  key={`${item.key}-m-${mIdx}`}
                                  style={[
                                    styles.itemMeta,
                                    { color: colors.inkSecondary },
                                  ]}>
                                  {item.isCombo ? `· ${line}` : `+ ${line}`}
                                </Text>
                              ))}

                              {item.notes ? (
                                <Text
                                  style={[
                                    styles.itemMeta,
                                    { color: colors.inkSecondary },
                                  ]}>
                                  Nota: {item.notes}
                                </Text>
                              ) : null}

                              {item.warnings.map((w, wIdx) => (
                                <Text
                                  key={`${item.key}-w-${wIdx}`}
                                  style={[styles.itemWarn, { color: colors.danger }]}>
                                  ⚠ {w}
                                </Text>
                              ))}
                            </View>
                          </Pressable>

                          <View style={styles.itemRight}>
                            <Text
                              style={[
                                styles.itemPrice,
                                {
                                  color: isReady ? colors.ink : colors.danger,
                                },
                              ]}>
                              {isReady
                                ? formatCurrencyCents(item.effectiveTotalCents)
                                : item.status === 'UNAVAILABLE'
                                  ? 'Agotado'
                                  : 'Sin match'}
                            </Text>

                            {isReady ? (
                              <View
                                style={[
                                  styles.qtyRow,
                                  {
                                    backgroundColor: colors.surfaceSubtle,
                                    borderColor: colors.border,
                                  },
                                ]}>
                                <Pressable
                                  onPress={() =>
                                    adjustQty(item.key, item.effectiveQty, -1)
                                  }
                                  style={styles.qtyBtn}
                                  hitSlop={6}>
                                  <Minus size={13} color={colors.ink} />
                                </Pressable>
                                <Text style={[styles.qtyVal, { color: colors.ink }]}>
                                  {item.effectiveQty}
                                </Text>
                                <Pressable
                                  onPress={() =>
                                    adjustQty(item.key, item.effectiveQty, 1)
                                  }
                                  style={styles.qtyBtn}
                                  hitSlop={6}>
                                  <Plus size={13} color={colors.ink} />
                                </Pressable>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            ) : null}

            {errorMsg ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {errorMsg}
              </Text>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.footer,
              {
                borderTopColor: colors.border,
                backgroundColor: colors.surfaceSubtle,
              },
            ]}>
            <View style={styles.footerTotals}>
              <Text style={[styles.footerLabel, { color: colors.inkMuted }]}>
                Total recalculado TPV
              </Text>
              <Text style={[styles.footerAmount, { color: colors.ink }]}>
                {formatCurrencyCents(selectedTotalCents)}
              </Text>
            </View>
            <Pressable
              disabled={submitting || selectedItems.length === 0}
              onPress={() => void handleConfirm()}
              style={[
                styles.confirmBtn,
                {
                  backgroundColor:
                    selectedItems.length > 0 ? colors.primary : colors.borderStrong,
                  opacity: submitting ? 0.7 : 1,
                },
              ]}>
              <Text style={styles.confirmBtnText}>
                {submitting
                  ? 'Agregando...'
                  : selectedUnits > 0
                    ? `Agregar al TPV (${selectedUnits})`
                    : 'Agregar al TPV'}
              </Text>
            </Pressable>
          </View>
        </View>
      </ModalSafeBackdrop>
    </Modal>
  );
}

export function WhatsappImportModal(props: WhatsappImportModalProps) {
  if (!props.visible) return null;
  const { visible: _visible, ...rest } = props;
  return <WhatsappImportContent {...rest} />;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 620,
    height: '88%',
    borderRadius: 18,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  scrollFlex: {
    flex: 1,
  },
  body: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  pasteActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pastePrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  pastePrimaryText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13.5,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pasteInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    minHeight: 84,
    maxHeight: 150,
    fontSize: 13,
  },
  hintText: {
    fontSize: 12,
    marginTop: -4,
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modeBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  refPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  refPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  alertText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
  },
  summaryCard: {
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    gap: 6,
  },
  summaryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  summaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  customerStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  customerStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: 12.5,
    flex: 1,
  },
  detailMeta: {
    fontSize: 12.5,
  },
  targetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  targetPill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  targetPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  itemsSection: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  itemCard: {
    padding: 11,
    borderRadius: 13,
    borderWidth: 1.2,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemLead: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    minWidth: 0,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  itemCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  itemName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  comboChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  comboChipText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  itemMeta: {
    fontSize: 12,
    lineHeight: 16,
  },
  itemWarn: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  itemRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  itemPrice: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 3,
    paddingVertical: 2,
    gap: 6,
  },
  qtyBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyVal: {
    fontSize: 12.5,
    fontWeight: '800',
    minWidth: 16,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerTotals: {
    gap: 1,
  },
  footerLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  footerAmount: {
    fontSize: 18,
    fontWeight: '900',
  },
  confirmBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
