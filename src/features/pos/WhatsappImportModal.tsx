import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  Minus,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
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
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedCustomer, TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import {
  buildComboOrderItems,
  resolveEffectiveModifiers,
  type ComboSlotSelection,
  type GroupModifierInput,
} from '@/domain/combos/builder';
import {
  sanitizeWhatsappPhone,
  type OnlineMenuCoupon,
  type OnlineMenuDeliveryFeeMode,
  type OnlineMenuDeliveryZone,
} from '@/domain/online-menu/onlineMenu';
import {
  buildWhatsappCorrectionReplyMessage,
  buildWhatsappImportAudit,
  buildWhatsappReplyUrl,
  parseWhatsappOrderMessage,
  type ParsedWhatsappImportItem,
  type ParsedWhatsappOrder,
} from '@/domain/online-menu/whatsappImport';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import { applyChannelPriceMarkupCents } from '@/domain/pricing/channelFees';
import type { OrderItemDraft } from '@/domain/types';
import type { ImportWhatsappOrderParams } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { resolveProductImageSource } from '@/utils/productImage';
import { ComboBuilderModal } from './ComboBuilderModal';
import { EditOrderItemModal } from './EditOrderItemModal';

interface WhatsappImportModalProps {
  visible: boolean;
  catalog: TaqueriaCatalogSnapshot;
  customers: readonly SeedCustomer[];
  orders: readonly PersistedOrderRecord[];
  coupons?: readonly OnlineMenuCoupon[];
  deliveryZones?: readonly OnlineMenuDeliveryZone[];
  deliveryFeeMode?: OnlineMenuDeliveryFeeMode;
  freeDeliveryOverCents?: number | null;
  storeName?: string;
  hasActiveOrderWithItems: boolean;
  activeOrderTitle?: string;
  onClose: () => void;
  onImport: (params: ImportWhatsappOrderParams) => Promise<{
    addedCount: number;
    orderDisplayNumber: string;
    customerAction: 'CREATED' | 'UPDATED' | 'MATCHED' | 'NONE';
  }>;
}

interface ItemDetailEditOverride {
  variantId: string;
  variantName: string | null;
  quantity: number;
  notes: string | null;
  modifierInputs: GroupModifierInput[];
  comboSlotSelections: ComboSlotSelection[] | null;
  modifierSummaryLines: string[];
  unitPriceCents: number;
}

function buildVariantLabelFromVariant(
  option1?: string | null,
  option2?: string | null
): string | null {
  const parts = [option1, option2]
    .map((p) => (p ?? '').trim())
    .filter((p) => p.length > 0 && p.toLowerCase() !== 'estándar');
  return parts.length > 0 ? parts.join(' / ') : null;
}

function buildComboSummaryLinesFromSelections(
  catalog: TaqueriaCatalogSnapshot,
  comboProductId: string,
  slotSelections: readonly ComboSlotSelection[]
): string[] {
  const slots = catalog.comboSlots
    .filter((s) => s.comboProductId === comboProductId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const productsById = new Map(catalog.products.map((p) => [p.product.id, p]));
  const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));
  const modsById = new Map(catalog.modifiers.map((m) => [m.id, m]));
  const selBySlot = new Map(slotSelections.map((s) => [s.slotId, s]));
  const lines: string[] = [];

  for (const slot of slots) {
    const sel = selBySlot.get(slot.id);
    if (!sel || sel.picks.length === 0) continue;
    const summarizePick = (pick: ComboSlotSelection['picks'][number]) => {
      const variant = variantsById.get(pick.variantId);
      const prod = variant ? productsById.get(variant.productId) : undefined;
      const vLabel = variant
        ? buildVariantLabelFromVariant(variant.option1Value, variant.option2Value)
        : null;
      const baseName = prod?.product.name ?? 'Opción';
      const optName = vLabel ? `${baseName} (${vLabel})` : baseName;
      const modNames = (pick.modifierInputs ?? [])
        .flatMap((g) => g.selections)
        .map((s) => modsById.get(s.modifierId)?.name)
        .filter((n): n is string => Boolean(n));
      return modNames.length > 0 ? `${optName} (${modNames.join(', ')})` : optName;
    };

    if (sel.mode === 'GROUPED_IDENTICAL') {
      const qtyPrefix = slot.requiredQty > 1 ? `${slot.requiredQty}x ` : '';
      lines.push(`${slot.name}: ${qtyPrefix}${summarizePick(sel.picks[0])}`);
    } else {
      const parts = sel.picks.map((p, idx) => `#${idx + 1} ${summarizePick(p)}`);
      lines.push(`${slot.name}: ${parts.join(' · ')}`);
    }
  }
  return lines;
}

function buildDraftOrderItemForSingleEdit(
  item: ParsedWhatsappImportItem & { effectiveQty: number },
  catalog: TaqueriaCatalogSnapshot
): OrderItemDraft | null {
  if (!item.productId || !item.variantId) return null;
  const attachedGroupIds = catalog.productModifierGroups
    .filter((l) => l.productId === item.productId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => l.modifierGroupId);
  let seq = 0;
  const modifiers = resolveEffectiveModifiers({
    orderItemId: item.key,
    itemQuantity: item.effectiveQty,
    attachedGroupIds,
    modifierGroups: catalog.modifierGroups,
    modifiers: catalog.modifiers,
    groupInputs: item.modifierInputs,
    idGenerator: () => `wa-mod-${++seq}`,
  });
  return {
    id: item.key,
    orderId: 'wa-preview',
    kitchenBatchId: null,
    parentItemId: null,
    comboSlotId: null,
    productId: item.productId,
    variantId: item.variantId,
    stationId: null,
    productNameSnapshot: item.productName,
    variantNameSnapshot: item.variantName,
    seatNumber: 1,
    courseNumber: 1,
    quantity: item.effectiveQty,
    unitPriceCents: item.recalculatedUnitPriceCents,
    allocatedPriceCents: item.recalculatedUnitPriceCents * item.effectiveQty,
    unitCostCents: 0,
    discountCents: 0,
    taxCents: 0,
    totalCents: item.recalculatedUnitPriceCents * item.effectiveQty,
    prepMinutes: 0,
    prepStatus: 'DRAFT',
    fireAt: null,
    startedAt: null,
    readyAt: null,
    servedAt: null,
    notes: item.notes,
    hasAllergy: modifiers.some((m) => m.isAllergy),
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    modifiers,
  };
}

function buildDraftOrderItemsForComboEdit(
  item: ParsedWhatsappImportItem & { effectiveQty: number },
  catalog: TaqueriaCatalogSnapshot,
  diningOptionId: string | null
): { parent: OrderItemDraft; children: OrderItemDraft[] } | null {
  if (!item.productId || !item.variantId || !item.comboSlotSelections) return null;
  const comboMeta = catalog.products.find((p) => p.product.id === item.productId);
  const comboVariant = catalog.variants.find((v) => v.id === item.variantId);
  if (!comboMeta || !comboVariant) return null;

  const productsById = new Map(catalog.products.map((p) => [p.product.id, p.product]));
  const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));
  const modGroupsByProduct = new Map<string, string[]>();
  for (const link of catalog.productModifierGroups) {
    const list = modGroupsByProduct.get(link.productId) ?? [];
    list.push(link.modifierGroupId);
    modGroupsByProduct.set(link.productId, list);
  }
  let seq = 0;
  try {
    const built = buildComboOrderItems({
      orderId: 'wa-preview',
      storeId: catalog.storeId,
      diningOptionId,
      comboProduct: comboMeta.product,
      comboVariant,
      comboQuantity: item.effectiveQty,
      notes: item.notes,
      slots: catalog.comboSlots.filter((s) => s.comboProductId === item.productId),
      slotOptions: catalog.comboSlotOptions,
      slotSelections: item.comboSlotSelections,
      productsById,
      variantsById,
      overrides: catalog.overrides,
      modifierGroupIdsByProductId: modGroupsByProduct,
      modifierGroups: catalog.modifierGroups,
      modifiers: catalog.modifiers,
      idGenerator: () => `wa-cmb-${++seq}`,
    });
    return { parent: built.parentItem, children: built.childItems };
  } catch {
    return null;
  }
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
  deliveryZones = [],
  deliveryFeeMode = 'ZONES_OR_FIXED',
  freeDeliveryOverCents = null,
  storeName,
  hasActiveOrderWithItems,
  activeOrderTitle,
  onClose,
  onImport,
}: Omit<WhatsappImportModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [rawText, setRawText] = useState('');
  const [showRawEditor, setShowRawEditor] = useState(false);
  const [autoDetectedFromClipboard, setAutoDetectedFromClipboard] = useState(false);
  const [targetMode, setTargetMode] = useState<'NEW_ORDER' | 'APPEND_ACTIVE'>(
    'NEW_ORDER'
  );
  const [excludedKeys, setExcludedKeys] = useState<Record<string, boolean>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [itemDetailEdits, setItemDetailEdits] = useState<
    Record<string, ItemDetailEditOverride>
  >({});
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [deliveryFeeOverrideInput, setDeliveryFeeOverrideInput] = useState<string | null>(null);
  const [externalCourierOverride, setExternalCourierOverride] = useState<boolean | null>(null);
  const [manualFreeDeliveryOverride, setManualFreeDeliveryOverride] = useState<boolean | null>(null);
  const [selectedZoneOverrideId, setSelectedZoneOverrideId] = useState<string | null>(null);
  const [manualPhoneInput, setManualPhoneInput] = useState<string | null>(null);
  const [editingPhone, setEditingPhone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clipboardHint, setClipboardHint] = useState<string | null>(null);

  const resetLocalOverrides = () => {
    setExcludedKeys({});
    setQtyOverrides({});
    setItemDetailEdits({});
    setEditingItemKey(null);
    setDeliveryFeeOverrideInput(null);
    setExternalCourierOverride(null);
    setManualFreeDeliveryOverride(null);
    setSelectedZoneOverrideId(null);
    setManualPhoneInput(null);
    setEditingPhone(false);
  };

  // Auto-read clipboard on modal mount when it looks like a WhatsApp order
  useEffect(() => {
    let cancelled = false;
    const tryAutoPaste = async () => {
      try {
        let clipText = '';
        if (Platform.OS === 'web') {
          if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
            clipText = await navigator.clipboard.readText();
          }
        } else {
          clipText = await Clipboard.getStringAsync();
        }
        if (cancelled || !clipText || !clipText.trim()) return;
        const looksLikeOrder =
          /PEDIDO\s+WEB\s+#/i.test(clipText) ||
          /\[POS:/i.test(clipText) ||
          /Ref:\s*#[A-Z0-9_-]+\s*[·•\-]\s*[A-Z0-9]{4,10}/i.test(clipText) ||
          /(?:^|\n)[•*\-]?\s*\d+\s*[xX×]\s+\S+/m.test(clipText);
        if (looksLikeOrder) {
          setRawText(clipText);
          setAutoDetectedFromClipboard(true);
          setShowRawEditor(false);
        }
      } catch {
        // Silent — user can tap "Pegar del portapapeles" manually
      }
    };
    void tryAutoPaste();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeDeliveryZones = useMemo(
    () =>
      deliveryZones.filter(
        (z) => (z as OnlineMenuDeliveryZone & { isActive?: boolean }).isActive !== false
      ),
    [deliveryZones]
  );

  const parsed: ParsedWhatsappOrder | null = useMemo(
    () =>
      parseWhatsappOrderMessage(rawText, catalog, customers, orders, coupons, {
        deliveryZones: activeDeliveryZones,
        deliveryFeeMode,
        freeDeliveryOverCents,
      }),
    [
      rawText,
      catalog,
      customers,
      orders,
      coupons,
      activeDeliveryZones,
      deliveryFeeMode,
      freeDeliveryOverCents,
    ]
  );

  const productMetaById = useMemo(
    () => new Map(catalog.products.map((p) => [p.product.id, p])),
    [catalog.products]
  );

  const parsedDiningOptionId = parsed?.diningOptionId ?? null;

  const channelMarkupBps = useMemo(() => {
    if (!parsedDiningOptionId) return 0;
    const opt = catalog.diningOptions.find((d) => d.id === parsedDiningOptionId);
    return opt?.priceMarkupBps ?? 0;
  }, [catalog.diningOptions, parsedDiningOptionId]);

  const effectiveItems = useMemo(() => {
    if (!parsed) return [];
    const mapped = parsed.items.map((item) => {
      const edited = itemDetailEdits[item.key];
      const baseItem = edited
        ? {
            ...item,
            variantId: edited.variantId,
            variantName: edited.variantName,
            quantity: edited.quantity,
            notes: edited.notes,
            modifierInputs: edited.modifierInputs,
            comboSlotSelections: edited.comboSlotSelections,
            modifierSummaryLines: edited.modifierSummaryLines,
            recalculatedUnitPriceCents: edited.unitPriceCents,
            recalculatedLineTotalCents: edited.unitPriceCents * edited.quantity,
          }
        : item;
      const qty = Math.max(1, qtyOverrides[item.key] ?? baseItem.quantity);
      const selected = baseItem.status === 'READY' && !excludedKeys[item.key];
      const product = baseItem.productId
        ? productMetaById.get(baseItem.productId) ?? null
        : null;
      return {
        ...baseItem,
        isEdited: Boolean(edited),
        product,
        effectiveQty: qty,
        effectiveTotalCents: baseItem.recalculatedUnitPriceCents * qty,
        selected,
      };
    });
    // Pin unmatched/unavailable items to the top so cashier never misses them
    return mapped.sort((a, b) => {
      const aProblem = a.status !== 'READY' ? 0 : 1;
      const bProblem = b.status !== 'READY' ? 0 : 1;
      return aProblem - bProblem;
    });
  }, [parsed, qtyOverrides, excludedKeys, itemDetailEdits, productMetaById]);

  const editingItem = useMemo(
    () =>
      editingItemKey
        ? effectiveItems.find((i) => i.key === editingItemKey) ?? null
        : null,
    [editingItemKey, effectiveItems]
  );

  const editingSingleDraft = useMemo(
    () =>
      editingItem && !editingItem.isCombo
        ? buildDraftOrderItemForSingleEdit(editingItem, catalog)
        : null,
    [editingItem, catalog]
  );

  const editingComboDraft = useMemo(
    () =>
      editingItem && editingItem.isCombo
        ? buildDraftOrderItemsForComboEdit(editingItem, catalog, parsedDiningOptionId)
        : null,
    [editingItem, catalog, parsedDiningOptionId]
  );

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

  const isDeliveryOrder = parsed?.channel === 'delivery';
  const selectedZoneOverride = useMemo(
    () =>
      selectedZoneOverrideId
        ? activeDeliveryZones.find((z) => z.id === selectedZoneOverrideId) ?? null
        : null,
    [selectedZoneOverrideId, activeDeliveryZones]
  );
  const effectiveDeliveryZoneName =
    selectedZoneOverride?.name ?? parsed?.deliveryZoneName ?? null;

  const isExternalCourier =
    externalCourierOverride !== null
      ? externalCourierOverride
      : Boolean(
          isDeliveryOrder &&
            parsed?.deliveryFeeStatus === 'EXTERNAL_COURIER'
        );

  const matchedActiveCoupon = useMemo(() => {
    if (!parsed?.promo?.verifiedInCatalog || parsed.promo.source !== 'coupon') {
      return null;
    }
    return (
      coupons.find(
        (c) =>
          c.active !== false &&
          c.code.toUpperCase() === parsed.promo!.codeOrLabel.toUpperCase()
      ) ?? null
    );
  }, [parsed, coupons]);

  const couponMeetsCurrentSubtotal = Boolean(
    matchedActiveCoupon &&
      (!matchedActiveCoupon.minOrderCents ||
        selectedTotalCents >= matchedActiveCoupon.minOrderCents)
  );

  const couponGrantsFreeDeliveryNow = Boolean(
    couponMeetsCurrentSubtotal && matchedActiveCoupon?.type === 'FREE_DELIVERY'
  );

  const hasFreeDeliveryThreshold =
    deliveryFeeMode !== 'EXTERNAL_COURIER' &&
    typeof freeDeliveryOverCents === 'number' &&
    freeDeliveryOverCents > 0;

  const meetsFreeDeliveryThresholdNow = Boolean(
    hasFreeDeliveryThreshold && selectedTotalCents >= freeDeliveryOverCents!
  );

  const isDeliveryFree = useMemo(() => {
    if (!isDeliveryOrder || isExternalCourier) return false;
    if (manualFreeDeliveryOverride !== null) return manualFreeDeliveryOverride;
    if (couponGrantsFreeDeliveryNow || meetsFreeDeliveryThresholdNow) return true;
    if (selectedZoneOverride) return selectedZoneOverride.feeCents === 0;
    if (deliveryFeeOverrideInput !== null) return false;
    // If free delivery originally came from threshold or promo, re-evaluate against live subtotal
    if (
      parsed?.deliveryFeeSource === 'FREE_THRESHOLD' ||
      parsed?.deliveryFeeSource === 'PROMO_FREE'
    ) {
      return false;
    }
    return Boolean(parsed?.deliveryFeeStatus === 'FREE');
  }, [
    isDeliveryOrder,
    isExternalCourier,
    manualFreeDeliveryOverride,
    couponGrantsFreeDeliveryNow,
    meetsFreeDeliveryThresholdNow,
    selectedZoneOverride,
    deliveryFeeOverrideInput,
    parsed?.deliveryFeeSource,
    parsed?.deliveryFeeStatus,
  ]);

  const effectiveDeliveryFeeCents = useMemo(() => {
    if (!isDeliveryOrder || isDeliveryFree || isExternalCourier) return 0;
    if (selectedZoneOverride) return selectedZoneOverride.feeCents;
    if (deliveryFeeOverrideInput !== null) {
      const trimmed = deliveryFeeOverrideInput.trim();
      if (!trimmed) return 0;
      const val = Number.parseFloat(trimmed.replace(',', '.'));
      return Number.isFinite(val) && val > 0 ? Math.round(val * 100) : 0;
    }
    if (
      parsed?.matchedDeliveryZone &&
      (parsed.deliveryFeeSource === 'FREE_THRESHOLD' ||
        parsed.deliveryFeeSource === 'PROMO_FREE')
    ) {
      return parsed.matchedDeliveryZone.feeCents;
    }
    return parsed?.deliveryFeeCents ?? 0;
  }, [
    isDeliveryOrder,
    isDeliveryFree,
    isExternalCourier,
    selectedZoneOverride,
    deliveryFeeOverrideInput,
    parsed,
  ]);

  const hasExplicitDeliveryResolution = Boolean(
    isDeliveryFree ||
      isExternalCourier ||
      selectedZoneOverride !== null ||
      effectiveDeliveryFeeCents > 0
  );

  const needsDeliveryFeeInput = Boolean(
    isDeliveryOrder &&
      !hasExplicitDeliveryResolution &&
      (parsed?.deliveryFeeStatus === 'PENDING_CONFIRM' ||
        parsed?.deliveryFeeSource === 'UNRECOGNIZED_ZONE' ||
        parsed?.deliveryFeeSource === 'NEEDS_MANUAL' ||
        parsed?.deliveryFeeSource === 'FREE_THRESHOLD' ||
        parsed?.deliveryFeeSource === 'PROMO_FREE' ||
        deliveryFeeMode === 'CONFIRM_AT_POS' ||
        !effectiveDeliveryZoneName)
  );

  const verifiedCouponDiscountCents = useMemo(() => {
    if (!matchedActiveCoupon || !couponMeetsCurrentSubtotal) return 0;
    if (matchedActiveCoupon.type === 'PERCENT') {
      return Math.min(
        selectedTotalCents,
        Math.round((selectedTotalCents * matchedActiveCoupon.value) / 100)
      );
    }
    if (matchedActiveCoupon.type === 'FIXED_CENTS') {
      return Math.min(selectedTotalCents, matchedActiveCoupon.value);
    }
    return 0;
  }, [matchedActiveCoupon, couponMeetsCurrentSubtotal, selectedTotalCents]);

  const finalImportTotalCents = Math.max(
    0,
    selectedTotalCents - verifiedCouponDiscountCents + effectiveDeliveryFeeCents
  );

  const effectiveCustomerPhone = useMemo(() => {
    if (manualPhoneInput !== null) {
      const sanitized = sanitizeWhatsappPhone(manualPhoneInput);
      return sanitized.length >= 7 ? sanitized : null;
    }
    return parsed?.customer.phone ?? parsed?.customer.matchedCustomer?.phone ?? null;
  }, [manualPhoneInput, parsed?.customer.phone, parsed?.customer.matchedCustomer?.phone]);

  const audit = useMemo(() => {
    if (!parsed) return null;
    return buildWhatsappImportAudit({
      parsed,
      items: effectiveItems.map((i) => ({
        productName: i.productName,
        variantName: i.variantName,
        quantity: i.effectiveQty,
        status: i.status,
        selected: i.selected,
        claimedLineTotalCents: i.claimedLineTotalCents,
        effectiveTotalCents: i.effectiveTotalCents,
      })),
      effectiveDeliveryFeeCents,
      isExternalCourier,
      verifiedCouponDiscountCents,
      finalTotalCents: finalImportTotalCents,
    });
  }, [
    parsed,
    effectiveItems,
    effectiveDeliveryFeeCents,
    isExternalCourier,
    verifiedCouponDiscountCents,
    finalImportTotalCents,
  ]);

  const handleOpenExternalUrl = async (url: string, failMsg: string) => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(url);
      }
    } catch {
      setErrorMsg(failMsg);
    }
  };

  const handleOpenGpsMap = async (url: string) => {
    await handleOpenExternalUrl(url, 'No se pudo abrir el mapa en este dispositivo.');
  };

  const handleReplyViaWhatsapp = async () => {
    if (!parsed || !audit) return;
    const replyMessage = buildWhatsappCorrectionReplyMessage({
      storeName,
      customerName: parsed.customer.name,
      orderRef: parsed.orderRef,
      diffs: audit.diffs,
      subtotalCents: selectedTotalCents,
      deliveryFeeCents: effectiveDeliveryFeeCents,
      deliveryZoneName: effectiveDeliveryZoneName,
      isDeliveryOrder,
      isExternalCourier,
      couponLabel:
        parsed.promo && parsed.promo.verifiedInCatalog
          ? `Cupón ${parsed.promo.codeOrLabel}`
          : null,
      discountCents: verifiedCouponDiscountCents,
      finalTotalCents: finalImportTotalCents,
    });
    const url = buildWhatsappReplyUrl(effectiveCustomerPhone, replyMessage);
    await handleOpenExternalUrl(
      url,
      'No se pudo abrir WhatsApp en este dispositivo.'
    );
  };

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
      setAutoDetectedFromClipboard(false);
      setShowRawEditor(false);
      resetLocalOverrides();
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
      setErrorMsg('Selecciona al menos un producto válido para cargar al pedido.');
      return;
    }
    if (needsDeliveryFeeInput) {
      setErrorMsg(
        'Falta confirmar el costo de envío: elige una colonia, captura el monto o marca Gratis / Repartidor.'
      );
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
          phone: effectiveCustomerPhone,
          address: parsed.customer.address,
          references: parsed.customer.references,
        },
        paymentMethod: parsed.paymentMethod,
        cashChangeFor: parsed.cashChangeFor,
        scheduledTime: parsed.scheduledTime,
        deliveryZoneName: effectiveDeliveryZoneName,
        deliveryFeeCents: effectiveDeliveryFeeCents,
        includeDeliveryLine: isDeliveryOrder && !isExternalCourier,
        deliveryLineLabel:
          effectiveDeliveryFeeCents === 0 && isDeliveryFree
            ? effectiveDeliveryZoneName
              ? `Envío a domicilio (${effectiveDeliveryZoneName} · Gratis)`
              : 'Envío a domicilio (Gratis)'
            : effectiveDeliveryFeeCents > 0
              ? effectiveDeliveryZoneName
                ? `Envío a domicilio (${effectiveDeliveryZoneName})`
                : 'Envío a domicilio'
              : 'Envío a domicilio (Por confirmar)',
        gpsUrl: parsed.gpsUrl,
        promoLabel:
          parsed.promo && parsed.promo.verifiedInCatalog
            ? `Cupón ${parsed.promo.codeOrLabel}${verifiedCouponDiscountCents > 0 ? ` (-${formatCurrencyCents(verifiedCouponDiscountCents)})` : ` (${parsed.promo.label})`}`
            : null,
        verifiedCouponDiscountCents,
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
                Revisa el pedido del cliente antes de cargarlo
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
                <Text style={styles.pastePrimaryText}>
                  {parsed ? 'Pegar otro' : 'Pegar del portapapeles'}
                </Text>
              </Pressable>

              {parsed ? (
                <Pressable
                  onPress={() => setShowRawEditor((prev) => !prev)}
                  style={[
                    styles.clearBtn,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <FileText size={14} color={colors.inkSecondary} />
                  <Text style={[styles.clearBtnText, { color: colors.inkSecondary }]}>
                    {showRawEditor ? 'Ocultar texto' : 'Ver texto'}
                  </Text>
                </Pressable>
              ) : null}

              {rawText.trim().length > 0 ? (
                <Pressable
                  onPress={() => {
                    setRawText('');
                    setAutoDetectedFromClipboard(false);
                    setShowRawEditor(true);
                    resetLocalOverrides();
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

            {autoDetectedFromClipboard && parsed && !showRawEditor ? (
              <Text style={[styles.autoClipBanner, { color: '#15803D' }]}>
                ✓ Pedido detectado automáticamente del portapapeles
              </Text>
            ) : null}

            {!parsed || showRawEditor ? (
              <TextInput
                value={rawText}
                onChangeText={(txt) => {
                  setRawText(txt);
                  setAutoDetectedFromClipboard(false);
                  resetLocalOverrides();
                  setErrorMsg(null);
                  setClipboardHint(null);
                }}
                multiline
                textAlignVertical="top"
                placeholder="Copia el pedido en WhatsApp y toca «Pegar del portapapeles» (o pégalo aquí)..."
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
            ) : null}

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
                          parsed.integrity === 'VERIFIED' ||
                          parsed.integrity === 'LEGACY_PAYLOAD'
                            ? 'rgba(22, 163, 74, 0.14)'
                            : parsed.integrity === 'MODIFIED'
                              ? colors.dangerSoft
                              : 'rgba(217, 119, 6, 0.16)',
                      },
                    ]}>
                    {parsed.integrity === 'VERIFIED' ||
                    parsed.integrity === 'LEGACY_PAYLOAD' ? (
                      <CheckCircle2 size={14} color="#15803D" />
                    ) : (
                      <AlertTriangle
                        size={14}
                        color={parsed.integrity === 'MODIFIED' ? colors.danger : '#B45309'}
                      />
                    )}
                    <Text
                      style={[
                        styles.modeBadgeText,
                        {
                          color:
                            parsed.integrity === 'VERIFIED' ||
                            parsed.integrity === 'LEGACY_PAYLOAD'
                              ? '#15803D'
                              : parsed.integrity === 'MODIFIED'
                                ? colors.danger
                                : '#B45309',
                        },
                      ]}>
                      {parsed.integrity === 'VERIFIED'
                        ? 'Pedido íntegro verificado'
                        : parsed.integrity === 'LEGACY_PAYLOAD'
                          ? 'Pedido verificado'
                          : parsed.integrity === 'MODIFIED'
                            ? 'MODIFICADO · Revísalo'
                            : 'Sin formato web · Revísalo'}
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

                  {effectiveCustomerPhone && !editingPhone ? (
                    <View style={styles.detailRow}>
                      <Phone size={13} color={colors.inkMuted} />
                      <Text style={[styles.detailText, { color: colors.inkSecondary }]}>
                        {effectiveCustomerPhone}
                      </Text>
                      <Pressable
                        onPress={() => {
                          setManualPhoneInput(effectiveCustomerPhone);
                          setEditingPhone(true);
                        }}
                        style={styles.inlineLinkBtn}
                        hitSlop={6}>
                        <Pencil size={12} color={colors.primary} />
                        <Text
                          style={[
                            styles.inlineLinkBtnText,
                            { color: colors.primary },
                          ]}>
                          Editar
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.phoneInputRow}>
                      <Phone size={13} color={colors.inkMuted} />
                      <TextInput
                        value={manualPhoneInput ?? ''}
                        onChangeText={(val) => setManualPhoneInput(val)}
                        keyboardType="phone-pad"
                        placeholder="Teléfono WhatsApp del cliente (opcional)"
                        placeholderTextColor={colors.inkMuted}
                        style={[
                          styles.inlinePhoneInput,
                          {
                            borderColor: colors.borderStrong,
                            backgroundColor: colors.surface,
                            color: colors.ink,
                          },
                        ]}
                      />
                      {editingPhone ? (
                        <Pressable
                          onPress={() => setEditingPhone(false)}
                          style={[
                            styles.inlineDoneBtn,
                            { backgroundColor: colors.primarySoft },
                          ]}>
                          <Text
                            style={[
                              styles.inlineDoneBtnText,
                              { color: colors.primary },
                            ]}>
                            Listo
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  )}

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

                  {effectiveDeliveryZoneName ? (
                    <Text style={[styles.detailMeta, { color: colors.inkSecondary }]}>
                      Colonia:{' '}
                      <Text style={{ fontWeight: '800', color: colors.ink }}>
                        {effectiveDeliveryZoneName}
                      </Text>
                      {isExternalCourier
                        ? ' · Lo cobra repartidor'
                        : effectiveDeliveryFeeCents > 0
                          ? ` · Envío ${formatCurrencyCents(effectiveDeliveryFeeCents)}`
                          : isDeliveryFree
                            ? ' · Envío gratis'
                            : ' · Envío por confirmar'}
                    </Text>
                  ) : null}

                  {parsed.gpsUrl ? (
                    <Pressable
                      onPress={() => void handleOpenGpsMap(parsed.gpsUrl!)}
                      style={[
                        styles.gpsMapBtn,
                        {
                          backgroundColor: 'rgba(22, 163, 74, 0.12)',
                          borderColor: 'rgba(22, 163, 74, 0.35)',
                        },
                      ]}>
                      <MapPin size={14} color="#15803D" />
                      <Text style={styles.gpsMapBtnText}>
                        Abrir ubicación en Google Maps
                      </Text>
                      <ExternalLink size={13} color="#15803D" />
                    </Pressable>
                  ) : null}

                  {isDeliveryOrder ? (
                    <View
                      style={[
                        styles.deliveryBox,
                        {
                          backgroundColor: needsDeliveryFeeInput
                            ? 'rgba(234, 88, 12, 0.10)'
                            : colors.surface,
                          borderColor: needsDeliveryFeeInput
                            ? 'rgba(234, 88, 12, 0.45)'
                            : colors.border,
                        },
                      ]}>
                      <View style={styles.deliveryBoxHeader}>
                        <View style={styles.deliveryBoxTitleRow}>
                          <Truck
                            size={14}
                            color={needsDeliveryFeeInput ? '#C2410C' : colors.primary}
                          />
                          <Text
                            style={[
                              styles.deliveryBoxTitle,
                              { color: needsDeliveryFeeInput ? '#C2410C' : colors.ink },
                            ]}>
                            {isDeliveryFree
                              ? 'Envío GRATIS ($0.00)'
                              : isExternalCourier
                                ? 'Envío externo (lo cobra repartidor · $0 en ticket)'
                                : needsDeliveryFeeInput
                                  ? 'Falta confirmar costo de envío'
                                  : `Costo de envío: ${formatCurrencyCents(effectiveDeliveryFeeCents)}`}
                          </Text>
                        </View>
                      </View>

                      {!isDeliveryFree ||
                      manualFreeDeliveryOverride !== null ||
                      selectedZoneOverrideId !== null ||
                      needsDeliveryFeeInput ? (
                        <>
                          {activeDeliveryZones.length > 0 ? (
                            <View style={styles.deliveryQuickRow}>
                              {activeDeliveryZones.map((zone) => {
                                const isActiveZone =
                                  !isExternalCourier &&
                                  manualFreeDeliveryOverride !== true &&
                                  (selectedZoneOverrideId === zone.id ||
                                    (selectedZoneOverrideId === null &&
                                      deliveryFeeOverrideInput === null &&
                                      parsed.matchedDeliveryZone?.id === zone.id));
                                return (
                                  <Pressable
                                    key={zone.id}
                                    onPress={() => {
                                      setExternalCourierOverride(false);
                                      setManualFreeDeliveryOverride(null);
                                      setDeliveryFeeOverrideInput(null);
                                      setSelectedZoneOverrideId(zone.id);
                                      setErrorMsg(null);
                                    }}
                                    style={[
                                      styles.deliveryQuickChip,
                                      {
                                        borderColor: isActiveZone
                                          ? colors.primary
                                          : colors.borderStrong,
                                        backgroundColor: isActiveZone
                                          ? colors.primarySoft
                                          : colors.surfaceSubtle,
                                      },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.deliveryQuickChipText,
                                        {
                                          color: isActiveZone
                                            ? colors.primary
                                            : colors.ink,
                                        },
                                      ]}>
                                      {zone.name} (
                                      {zone.feeCents === 0
                                        ? 'Gratis'
                                        : formatCurrencyCents(zone.feeCents)}
                                      )
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          ) : null}

                          <View style={styles.deliveryFeeControlsRow}>
                            <TextInput
                              value={
                                isExternalCourier || isDeliveryFree
                                  ? '0'
                                  : deliveryFeeOverrideInput !== null
                                    ? deliveryFeeOverrideInput
                                    : effectiveDeliveryFeeCents > 0
                                      ? (effectiveDeliveryFeeCents / 100).toFixed(0)
                                      : ''
                              }
                              onChangeText={(val) => {
                                setExternalCourierOverride(false);
                                setManualFreeDeliveryOverride(false);
                                setSelectedZoneOverrideId(null);
                                setDeliveryFeeOverrideInput(val);
                                setErrorMsg(null);
                              }}
                              keyboardType="decimal-pad"
                              placeholder="$0 (o captura envío)"
                              placeholderTextColor={colors.inkMuted}
                              style={[
                                styles.deliveryFeeInput,
                                {
                                  borderColor: colors.borderStrong,
                                  backgroundColor: colors.surfaceSubtle,
                                  color: colors.ink,
                                },
                              ]}
                            />
                            <Pressable
                              onPress={() => {
                                const next = !isExternalCourier;
                                setExternalCourierOverride(next);
                                if (next) {
                                  setManualFreeDeliveryOverride(false);
                                  setSelectedZoneOverrideId(null);
                                  setDeliveryFeeOverrideInput('0');
                                  setErrorMsg(null);
                                }
                              }}
                              style={[
                                styles.deliveryQuickChip,
                                {
                                  borderColor: isExternalCourier
                                    ? colors.primary
                                    : colors.borderStrong,
                                  backgroundColor: isExternalCourier
                                    ? colors.primarySoft
                                    : colors.surfaceSubtle,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.deliveryQuickChipText,
                                  {
                                    color: isExternalCourier
                                      ? colors.primary
                                      : colors.inkSecondary,
                                  },
                                ]}>
                                Repartidor ($0)
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                const next = !isDeliveryFree;
                                setExternalCourierOverride(false);
                                setSelectedZoneOverrideId(null);
                                setDeliveryFeeOverrideInput(next ? '0' : null);
                                setManualFreeDeliveryOverride(next);
                                setErrorMsg(null);
                              }}
                              style={[
                                styles.deliveryQuickChip,
                                {
                                  borderColor: isDeliveryFree
                                    ? '#16A34A'
                                    : colors.borderStrong,
                                  backgroundColor: isDeliveryFree
                                    ? 'rgba(22, 163, 74, 0.14)'
                                    : colors.surfaceSubtle,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.deliveryQuickChipText,
                                  {
                                    color: isDeliveryFree
                                      ? '#15803D'
                                      : colors.inkSecondary,
                                  },
                                ]}>
                                Gratis ($0)
                              </Text>
                            </Pressable>
                          </View>

                          <View style={styles.deliveryQuickRow}>
                            {[25, 35, 45, 60].map((pesos) => {
                              const active =
                                !isExternalCourier &&
                                !isDeliveryFree &&
                                effectiveDeliveryFeeCents === pesos * 100;
                              return (
                                <Pressable
                                  key={pesos}
                                  onPress={() => {
                                    setExternalCourierOverride(false);
                                    setManualFreeDeliveryOverride(false);
                                    setSelectedZoneOverrideId(null);
                                    setDeliveryFeeOverrideInput(String(pesos));
                                    setErrorMsg(null);
                                  }}
                                  style={[
                                    styles.deliveryQuickChip,
                                    {
                                      borderColor: active
                                        ? colors.primary
                                        : colors.borderStrong,
                                      backgroundColor: active
                                        ? colors.primarySoft
                                        : colors.surfaceSubtle,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.deliveryQuickChipText,
                                      { color: active ? colors.primary : colors.ink },
                                    ]}>
                                    +${pesos}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </>
                      ) : null}
                    </View>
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
                          : `⚠️ Cupón no activo en tu catálogo: ${parsed.promo.codeOrLabel}`}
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

                {/* Price & total audit card + WhatsApp reply action */}
                {audit ? (
                  audit.allGood && parsed.integrity !== 'MODIFIED' ? (
                    <View
                      style={[
                        styles.auditOkCard,
                        {
                          backgroundColor: 'rgba(22, 163, 74, 0.10)',
                          borderColor: 'rgba(22, 163, 74, 0.35)',
                        },
                      ]}>
                      <CheckCircle2 size={16} color="#15803D" />
                      <Text style={styles.auditOkText}>
                        Todo cuadra con tus precios y envío reales
                      </Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.auditWarnCard,
                        {
                          backgroundColor: 'rgba(217, 119, 6, 0.11)',
                          borderColor: 'rgba(217, 119, 6, 0.38)',
                        },
                      ]}>
                      <View style={styles.auditWarnHeader}>
                        <AlertTriangle size={16} color="#B45309" />
                        <Text style={styles.auditWarnTitle}>
                          {audit.diffs.length > 0
                            ? 'Diferencias detectadas respecto al mensaje'
                            : 'Mensaje modificado — confirma con el cliente'}
                        </Text>
                      </View>

                      {audit.claimedTotalCents !== null &&
                      audit.totalDeltaCents !== 0 ? (
                        <Text style={styles.auditTotalDiff}>
                          Cliente indicó{' '}
                          {formatCurrencyCents(audit.claimedTotalCents)} → Total
                          real {formatCurrencyCents(audit.finalTotalCents)}
                        </Text>
                      ) : null}

                      {audit.diffs.map((diff, dIdx) => (
                        <Text key={`diff-${dIdx}`} style={styles.auditDiffLine}>
                          • {diff}
                        </Text>
                      ))}

                      <Pressable
                        onPress={() => void handleReplyViaWhatsapp()}
                        style={[
                          styles.whatsappReplyBtn,
                          {
                            backgroundColor:
                              audit.allGood && parsed.integrity === 'MODIFIED'
                                ? 'rgba(22, 163, 74, 0.14)'
                                : '#16A34A',
                            borderColor: '#16A34A',
                            borderWidth:
                              audit.allGood && parsed.integrity === 'MODIFIED'
                                ? 1
                                : 0,
                          },
                        ]}>
                        <MessageCircle
                          size={15}
                          color={
                            audit.allGood && parsed.integrity === 'MODIFIED'
                              ? '#15803D'
                              : '#FFFFFF'
                          }
                        />
                        <Text
                          style={[
                            styles.whatsappReplyBtnText,
                            {
                              color:
                                audit.allGood && parsed.integrity === 'MODIFIED'
                                  ? '#15803D'
                                  : '#FFFFFF',
                            },
                          ]}>
                          {audit.allGood && parsed.integrity === 'MODIFIED'
                            ? 'Responder por WhatsApp'
                            : effectiveCustomerPhone
                              ? 'Responder ajuste por WhatsApp'
                              : 'Responder en WhatsApp (elegir chat)'}
                        </Text>
                      </Pressable>
                    </View>
                  )
                ) : null}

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
                    Productos del pedido ({effectiveItems.length}) · toca uno para editarlo
                  </Text>

                  {effectiveItems.map((item) => {
                    const isReady = item.status === 'READY';
                    const imageSource = resolveProductImageSource(item.product?.imageUrl);
                    const hasClaimedPriceDiff =
                      isReady &&
                      item.claimedLineTotalCents !== undefined &&
                      item.claimedLineTotalCents !== null &&
                      item.claimedLineTotalCents !== item.effectiveTotalCents;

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
                            hitSlop={8}
                            style={styles.checkboxHit}>
                            <View
                              style={[
                                styles.checkbox,
                                {
                                  borderColor: isReady
                                    ? item.selected
                                      ? '#16A34A'
                                      : colors.borderStrong
                                    : colors.danger,
                                  backgroundColor:
                                    isReady && item.selected
                                      ? '#16A34A'
                                      : colors.surface,
                                },
                              ]}>
                              {isReady && item.selected ? (
                                <Check size={13} color="#FFFFFF" strokeWidth={3} />
                              ) : null}
                            </View>
                          </Pressable>

                          <Pressable
                            disabled={!isReady}
                            onPress={() => setEditingItemKey(item.key)}
                            style={styles.itemLead}>
                            {imageSource ? (
                              <Image
                                source={imageSource}
                                style={styles.itemThumb}
                                contentFit="cover"
                              />
                            ) : (
                              <View
                                style={[
                                  styles.itemThumbFallback,
                                  {
                                    backgroundColor:
                                      item.product?.tileColor || colors.surfaceSubtle,
                                  },
                                ]}>
                                <UtensilsCrossed
                                  size={16}
                                  color={
                                    item.product?.tileColor
                                      ? '#FFFFFF'
                                      : colors.inkMuted
                                  }
                                />
                              </View>
                            )}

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
                                {item.isEdited ? (
                                  <View
                                    style={[
                                      styles.comboChip,
                                      { backgroundColor: 'rgba(22, 163, 74, 0.14)' },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.comboChipText,
                                        { color: '#15803D' },
                                      ]}>
                                      Editado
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

                              {hasClaimedPriceDiff ? (
                                <Text style={styles.itemPriceDiffTag}>
                                  Mensaje:{' '}
                                  {formatCurrencyCents(item.claimedLineTotalCents!)} →
                                  Real: {formatCurrencyCents(item.effectiveTotalCents)}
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
                Total real
                {effectiveDeliveryFeeCents > 0 ? ' (+envío)' : ''}
                {verifiedCouponDiscountCents > 0 ? ' (-cupón)' : ''}
              </Text>
              <Text style={[styles.footerAmount, { color: colors.ink }]}>
                {formatCurrencyCents(finalImportTotalCents)}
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
                  ? 'Cargando...'
                  : selectedUnits > 0
                    ? `Cargar al pedido (${selectedUnits})`
                    : 'Cargar al pedido'}
              </Text>
            </Pressable>
          </View>
        </View>
      </ModalSafeBackdrop>

      <EditOrderItemModal
        visible={Boolean(editingSingleDraft)}
        item={editingSingleDraft}
        childrenItems={[]}
        catalog={catalog}
        diningOptionId={parsedDiningOptionId}
        onClose={() => setEditingItemKey(null)}
        onSave={async (patch) => {
          if (!editingItem || !editingItem.productId) return;
          const nextVariantId = patch.variantId ?? editingItem.variantId!;
          const variant = catalog.variants.find((v) => v.id === nextVariantId);
          const resolved = variant
            ? resolveVariantConfig(
                variant,
                catalog.overrides,
                catalog.storeId,
                parsedDiningOptionId
              )
            : null;
          const baseUnitCents =
            patch.unitPriceCents !== undefined
              ? patch.unitPriceCents
              : applyChannelPriceMarkupCents(
                  resolved?.priceCents ?? editingItem.recalculatedUnitPriceCents,
                  channelMarkupBps
                );
          const nextModInputs = patch.modifierInputs ?? editingItem.modifierInputs;
          const attachedGroupIds = catalog.productModifierGroups
            .filter((l) => l.productId === editingItem.productId)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((l) => l.modifierGroupId);
          let seq = 0;
          const resolvedMods = resolveEffectiveModifiers({
            orderItemId: editingItem.key,
            itemQuantity: 1,
            attachedGroupIds,
            modifierGroups: catalog.modifierGroups,
            modifiers: catalog.modifiers,
            groupInputs: nextModInputs,
            idGenerator: () => `wa-em-${++seq}`,
          });
          const modDeltaCents = resolvedMods.reduce(
            (s, m) => s + m.unitPriceDeltaCents * m.quantity,
            0
          );
          const summaryNames = resolvedMods.map((m) => m.modifierNameSnapshot);
          setItemDetailEdits((prev) => ({
            ...prev,
            [editingItem.key]: {
              variantId: nextVariantId,
              variantName: variant
                ? buildVariantLabelFromVariant(variant.option1Value, variant.option2Value)
                : editingItem.variantName,
              quantity: patch.quantity,
              notes: patch.notes,
              modifierInputs: nextModInputs,
              comboSlotSelections: null,
              modifierSummaryLines:
                summaryNames.length > 0 ? [summaryNames.join(', ')] : [],
              unitPriceCents: baseUnitCents + modDeltaCents,
            },
          }));
          setQtyOverrides((prev) => ({ ...prev, [editingItem.key]: patch.quantity }));
          setEditingItemKey(null);
        }}
        onRemoveDraft={async () => {
          if (editingItem) {
            setExcludedKeys((prev) => ({ ...prev, [editingItem.key]: true }));
          }
          setEditingItemKey(null);
        }}
        onVoidSent={async () => {
          setEditingItemKey(null);
        }}
      />

      <ComboBuilderModal
        visible={Boolean(editingItem?.isCombo && editingComboDraft)}
        comboProductId={editingItem?.isCombo ? editingItem.productId : null}
        diningOptionId={parsedDiningOptionId}
        catalog={catalog}
        initialItem={editingComboDraft?.parent ?? null}
        initialChildren={editingComboDraft?.children ?? []}
        onClose={() => setEditingItemKey(null)}
        onConfirm={async (params) => {
          if (!editingItem || !editingItem.productId) return;
          const comboMeta = catalog.products.find(
            (p) => p.product.id === params.comboProductId
          );
          const comboVariant = catalog.variants.find(
            (v) => v.id === params.comboVariantId
          );
          let unitPriceCents = editingItem.recalculatedUnitPriceCents;
          if (comboMeta && comboVariant) {
            const productsById = new Map(
              catalog.products.map((p) => [p.product.id, p.product])
            );
            const variantsById = new Map(catalog.variants.map((v) => [v.id, v]));
            const modGroupsByProduct = new Map<string, string[]>();
            for (const link of catalog.productModifierGroups) {
              const list = modGroupsByProduct.get(link.productId) ?? [];
              list.push(link.modifierGroupId);
              modGroupsByProduct.set(link.productId, list);
            }
            let seq = 0;
            const built = buildComboOrderItems({
              orderId: 'wa-preview',
              storeId: catalog.storeId,
              diningOptionId: parsedDiningOptionId,
              comboProduct: comboMeta.product,
              comboVariant,
              comboQuantity: 1,
              notes: params.notes,
              slots: catalog.comboSlots.filter(
                (s) => s.comboProductId === params.comboProductId
              ),
              slotOptions: catalog.comboSlotOptions,
              slotSelections: params.slotSelections,
              productsById,
              variantsById,
              overrides: catalog.overrides,
              modifierGroupIdsByProductId: modGroupsByProduct,
              modifierGroups: catalog.modifierGroups,
              modifiers: catalog.modifiers,
              idGenerator: () => `wa-cb-${++seq}`,
            });
            const parentUnit = applyChannelPriceMarkupCents(
              built.parentItem.unitPriceCents,
              channelMarkupBps
            );
            const childrenDelta = built.childItems.reduce(
              (s, c) =>
                s +
                c.unitPriceCents * c.quantity +
                c.modifiers.reduce((ms, m) => ms + m.totalPriceDeltaCents, 0),
              0
            );
            unitPriceCents = parentUnit + childrenDelta;
          }
          const summaryLines = buildComboSummaryLinesFromSelections(
            catalog,
            params.comboProductId,
            params.slotSelections
          );
          setItemDetailEdits((prev) => ({
            ...prev,
            [editingItem.key]: {
              variantId: params.comboVariantId,
              variantName: comboVariant
                ? buildVariantLabelFromVariant(
                    comboVariant.option1Value,
                    comboVariant.option2Value
                  )
                : editingItem.variantName,
              quantity: params.quantity,
              notes: params.notes,
              modifierInputs: [],
              comboSlotSelections: params.slotSelections,
              modifierSummaryLines: summaryLines,
              unitPriceCents,
            },
          }));
          setQtyOverrides((prev) => ({ ...prev, [editingItem.key]: params.quantity }));
          setEditingItemKey(null);
        }}
      />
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
    flexWrap: 'wrap',
    gap: 8,
  },
  autoClipBanner: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: -4,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  itemThumbFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  gpsMapBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#15803D',
  },
  deliveryBox: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  deliveryBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deliveryBoxTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  deliveryBoxTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    flex: 1,
  },
  deliveryFeeControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deliveryFeeInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13.5,
    fontWeight: '700',
  },
  deliveryQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  deliveryQuickChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  deliveryQuickChipText: {
    fontSize: 12,
    fontWeight: '700',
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
  inlineLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inlineLinkBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlinePhoneInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 12.5,
  },
  inlineDoneBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  inlineDoneBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  auditOkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  auditOkText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#15803D',
  },
  auditWarnCard: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  auditWarnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  auditWarnTitle: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400E',
  },
  auditTotalDiff: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B45309',
  },
  auditDiffLine: {
    fontSize: 12,
    lineHeight: 16,
    color: '#92400E',
    fontWeight: '600',
  },
  whatsappReplyBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  whatsappReplyBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  itemPriceDiffTag: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B45309',
    marginTop: 2,
  },
  checkboxHit: {
    paddingTop: 2,
    paddingRight: 2,
  },
});
