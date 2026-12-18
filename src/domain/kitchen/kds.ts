import type {
  AllDayItemSummary,
  KdsMode,
  KitchenBatchDraft,
  KitchenEvent,
  OrderItemDraft,
  OrderItemModifierDraft,
  OrderKitchenOverallState,
  OrderKitchenSummary,
  PrepStatus,
} from '../types';

/**
 * Formats collision-free offline order display numbers per device, e.g. A-001, W-014.
 */
export function formatOfflineDisplayNumber(deviceCode: string, sequence: number): string {
  const cleanCode = deviceCode.trim().toUpperCase();
  if (!cleanCode) {
    throw new Error('Device code cannot be empty.');
  }
  if (!Number.isInteger(sequence) || sequence <= 0) {
    throw new Error('Sequence must be a positive integer.');
  }
  return `${cleanCode}-${String(sequence).padStart(3, '0')}`;
}

function isKitchenExecutableItem(
  item: OrderItemDraft,
  comboParentIds: ReadonlySet<string>
): boolean {
  // Parent combo wrappers with child items are billing containers; their children cook in stations
  return !comboParentIds.has(item.id);
}

function getComboParentIdSet(items: readonly OrderItemDraft[]): Set<string> {
  const parents = new Set<string>();
  for (const item of items) {
    if (item.parentItemId) {
      parents.add(item.parentItemId);
    }
  }
  return parents;
}

function computeAutoPacedFireAt(
  nowIso: string,
  itemPrepMinutes: number,
  maxPrepMinutes: number
): string {
  const delayMinutes = Math.max(0, maxPrepMinutes - itemPrepMinutes);
  const baseMs = Date.parse(nowIso);
  return new Date(baseMs + delayMinutes * 60_000).toISOString();
}

export interface DispatchKitchenBatchParams {
  storeId: string;
  orderId: string;
  items: readonly OrderItemDraft[];
  existingBatches: readonly KitchenBatchDraft[];
  kdsMode: KdsMode;
  actorUserId: string;
  activeCourseNumber?: number;
  enableAutoPacing?: boolean;
  nowIso: string;
  idGenerator: () => string;
}

export interface DispatchKitchenBatchResult {
  batch: KitchenBatchDraft;
  updatedItems: OrderItemDraft[];
  events: KitchenEvent[];
}

/**
 * Dispatches ONLY currently DRAFT items into a new kitchen batch.
 * Never re-sends previously dispatched batches.
 */
export function dispatchKitchenBatch(
  params: DispatchKitchenBatchParams
): DispatchKitchenBatchResult {
  const {
    storeId,
    orderId,
    items,
    existingBatches,
    kdsMode,
    actorUserId,
    activeCourseNumber = 1,
    enableAutoPacing = true,
    nowIso,
    idGenerator,
  } = params;

  const draftItems = items.filter((item) => item.prepStatus === 'DRAFT');
  if (draftItems.length === 0) {
    throw new Error('No hay artículos pendientes en borrador para enviar a cocina.');
  }

  const nextBatchNumber =
    existingBatches.reduce((max, b) => Math.max(max, b.batchNumber), 0) + 1;
  const batch: KitchenBatchDraft = {
    id: idGenerator(),
    orderId,
    batchNumber: nextBatchNumber,
    sentBy: actorUserId,
    sentAt: nowIso,
    recallCount: 0,
  };

  const comboParentIds = getComboParentIdSet(items);
  const activeDraftKitchenItems = draftItems.filter(
    (item) =>
      isKitchenExecutableItem(item, comboParentIds) &&
      item.courseNumber <= activeCourseNumber
  );

  const maxPrepMinutes = enableAutoPacing
    ? activeDraftKitchenItems.reduce((max, item) => Math.max(max, item.prepMinutes), 0)
    : 0;

  const events: KitchenEvent[] = [
    {
      id: idGenerator(),
      storeId,
      orderId,
      orderItemId: null,
      kitchenBatchId: batch.id,
      stationId: null,
      eventType: 'SENT',
      actorUserId,
      metadataJson: JSON.stringify({ batchNumber: nextBatchNumber }),
      createdAt: nowIso,
    },
  ];

  const activeTargetStatus: PrepStatus = kdsMode === 'ONE_TAP' ? 'COOKING' : 'QUEUED';

  const updatedItems = items.map((item) => {
    if (item.prepStatus !== 'DRAFT') {
      return item;
    }

    const isComboParent = comboParentIds.has(item.id);
    if (isComboParent) {
      const parentTargetStatus: PrepStatus =
        item.courseNumber <= activeCourseNumber ? activeTargetStatus : 'HOLD';
      return {
        ...item,
        kitchenBatchId: batch.id,
        prepStatus: parentTargetStatus,
      };
    }

    // Non-kitchen items (e.g. delivery fee, packaging, payment surcharge) bypass KDS completely
    if (item.stationId === null) {
      return {
        ...item,
        kitchenBatchId: batch.id,
        prepStatus: 'SERVED' as const,
        fireAt: nowIso,
        readyAt: nowIso,
        servedAt: nowIso,
      };
    }

    if (item.courseNumber > activeCourseNumber) {
      return {
        ...item,
        kitchenBatchId: batch.id,
        prepStatus: 'HOLD' as const,
      };
    }

    const fireAt = enableAutoPacing
      ? computeAutoPacedFireAt(nowIso, item.prepMinutes, maxPrepMinutes)
      : nowIso;

    events.push({
      id: idGenerator(),
      storeId,
      orderId,
      orderItemId: item.id,
      kitchenBatchId: batch.id,
      stationId: item.stationId,
      eventType: 'FIRED',
      actorUserId,
      metadataJson: JSON.stringify({ fireAt, courseNumber: item.courseNumber }),
      createdAt: nowIso,
    });

    return {
      ...item,
      kitchenBatchId: batch.id,
      prepStatus: activeTargetStatus,
      fireAt,
      startedAt: activeTargetStatus === 'COOKING' ? nowIso : null,
    };
  });

  return { batch, updatedItems, events };
}

export interface FireCourseParams {
  storeId: string;
  orderId: string;
  items: readonly OrderItemDraft[];
  courseNumber: number;
  kdsMode: KdsMode;
  actorUserId: string;
  enableAutoPacing?: boolean;
  nowIso: string;
  idGenerator: () => string;
}

/**
 * Fires HOLD items belonging to a specific course ("Marchar tiempo").
 */
export function fireCourse(params: FireCourseParams): {
  updatedItems: OrderItemDraft[];
  events: KitchenEvent[];
} {
  const {
    storeId,
    orderId,
    items,
    courseNumber,
    kdsMode,
    actorUserId,
    enableAutoPacing = true,
    nowIso,
    idGenerator,
  } = params;

  const comboParentIds = getComboParentIdSet(items);
  const holdTargets = items.filter(
    (item) =>
      item.prepStatus === 'HOLD' &&
      item.courseNumber === courseNumber &&
      isKitchenExecutableItem(item, comboParentIds)
  );

  if (holdTargets.length === 0) {
    throw new Error(`No hay artículos en espera para el tiempo ${courseNumber}.`);
  }

  const maxPrepMinutes = enableAutoPacing
    ? holdTargets.reduce((max, item) => Math.max(max, item.prepMinutes), 0)
    : 0;
  const targetStatus: PrepStatus = kdsMode === 'ONE_TAP' ? 'COOKING' : 'QUEUED';
  const events: KitchenEvent[] = [];

  const updatedItems = items.map((item) => {
    if (item.prepStatus !== 'HOLD' || item.courseNumber !== courseNumber) {
      return item;
    }

    if (comboParentIds.has(item.id)) {
      return {
        ...item,
        prepStatus: targetStatus,
      };
    }

    const fireAt = enableAutoPacing
      ? computeAutoPacedFireAt(nowIso, item.prepMinutes, maxPrepMinutes)
      : nowIso;

    events.push({
      id: idGenerator(),
      storeId,
      orderId,
      orderItemId: item.id,
      kitchenBatchId: item.kitchenBatchId,
      stationId: item.stationId,
      eventType: 'FIRED',
      actorUserId,
      metadataJson: JSON.stringify({ fireAt, courseNumber }),
      createdAt: nowIso,
    });

    return {
      ...item,
      prepStatus: targetStatus,
      fireAt,
      startedAt: targetStatus === 'COOKING' ? nowIso : item.startedAt,
    };
  });

  return { updatedItems, events };
}

const VALID_TRANSITIONS: Readonly<Record<PrepStatus, readonly PrepStatus[]>> = {
  DRAFT: ['VOIDED'],
  HOLD: ['QUEUED', 'COOKING', 'VOIDED'],
  QUEUED: ['COOKING', 'READY', 'VOIDED'],
  COOKING: ['READY', 'VOIDED'],
  READY: ['SERVED', 'COOKING', 'VOIDED'],
  SERVED: [],
  VOIDED: [],
};

export interface TransitionPrepStatusParams {
  storeId: string;
  item: OrderItemDraft;
  nextStatus: PrepStatus;
  actorUserId: string;
  nowIso: string;
  voidReason?: string;
  idGenerator: () => string;
}

/**
 * Transitions an item's prep status enforcing valid state machine edges and emitting
 * an append-only KitchenEvent.
 */
export function transitionPrepStatus(params: TransitionPrepStatusParams): {
  updatedItem: OrderItemDraft;
  event: KitchenEvent;
} {
  const { storeId, item, nextStatus, actorUserId, nowIso, voidReason, idGenerator } = params;

  const allowed = VALID_TRANSITIONS[item.prepStatus];
  if (!allowed.includes(nextStatus)) {
    throw new Error(
      `Transición de preparación inválida: ${item.prepStatus} -> ${nextStatus}.`
    );
  }

  if (nextStatus === 'VOIDED' && (!voidReason || voidReason.trim().length === 0)) {
    throw new Error('Se requiere un motivo para cancelar un artículo.');
  }

  const updatedItem: OrderItemDraft = { ...item, prepStatus: nextStatus };
  let eventType: KitchenEvent['eventType'] = 'STARTED';

  if (nextStatus === 'COOKING') {
    updatedItem.startedAt = item.startedAt ?? nowIso;
    eventType = item.prepStatus === 'READY' ? 'RECALLED' : 'STARTED';
  } else if (nextStatus === 'READY') {
    updatedItem.readyAt = nowIso;
    eventType = 'READY';
  } else if (nextStatus === 'SERVED') {
    updatedItem.servedAt = nowIso;
    eventType = 'SERVED';
  } else if (nextStatus === 'VOIDED') {
    updatedItem.voidReason = voidReason!.trim();
    updatedItem.voidedBy = actorUserId;
    updatedItem.voidedAt = nowIso;
    eventType = 'VOIDED';
  } else if (nextStatus === 'QUEUED') {
    eventType = 'FIRED';
  }

  const event: KitchenEvent = {
    id: idGenerator(),
    storeId,
    orderId: item.orderId,
    orderItemId: item.id,
    kitchenBatchId: item.kitchenBatchId,
    stationId: item.stationId,
    eventType,
    actorUserId,
    metadataJson:
      nextStatus === 'VOIDED'
        ? JSON.stringify({ voidReason: updatedItem.voidReason })
        : '{}',
    createdAt: nowIso,
  };

  return { updatedItem, event };
}

/**
 * Derives overall order prep progress and whether FOH/cashier should be alerted for pickup.
 */
export function deriveOrderKitchenSummary(
  items: readonly OrderItemDraft[]
): OrderKitchenSummary {
  const comboParentIds = getComboParentIdSet(items);
  const kitchenItems = items.filter((item) =>
    isKitchenExecutableItem(item, comboParentIds)
  );

  let holdCount = 0;
  let queuedCount = 0;
  let cookingCount = 0;
  let readyCount = 0;
  let servedCount = 0;
  let voidedCount = 0;
  let draftCount = 0;

  for (const item of kitchenItems) {
    switch (item.prepStatus) {
      case 'DRAFT':
        draftCount += 1;
        break;
      case 'HOLD':
        holdCount += 1;
        break;
      case 'QUEUED':
        queuedCount += 1;
        break;
      case 'COOKING':
        cookingCount += 1;
        break;
      case 'READY':
        readyCount += 1;
        break;
      case 'SERVED':
        servedCount += 1;
        break;
      case 'VOIDED':
        voidedCount += 1;
        break;
    }
  }

  const activeTotal = kitchenItems.length - voidedCount;
  let overallState: OrderKitchenOverallState = 'DRAFT';

  if (activeTotal === 0 || draftCount === activeTotal) {
    overallState = 'DRAFT';
  } else if (servedCount === activeTotal) {
    overallState = 'SERVED';
  } else if (readyCount > 0 && readyCount + servedCount === activeTotal) {
    overallState = 'READY';
  } else if (readyCount > 0) {
    overallState = 'PARTIAL_READY';
  } else if (cookingCount > 0) {
    overallState = 'COOKING';
  } else if (queuedCount > 0) {
    overallState = 'QUEUED';
  } else if (holdCount > 0) {
    overallState = 'HOLD';
  }

  return {
    totalItems: activeTotal,
    holdCount,
    queuedCount,
    cookingCount,
    readyCount,
    servedCount,
    voidedCount,
    overallState,
    shouldNotifyPickup: readyCount > 0,
  };
}

/**
 * Aggregates currently QUEUED + COOKING items into a consolidated KDS All-Day summary.
 */
export function buildAllDaySummary(
  items: readonly OrderItemDraft[],
  stationId?: string | null
): AllDayItemSummary[] {
  const comboParentIds = getComboParentIdSet(items);
  const grouped = new Map<string, AllDayItemSummary>();

  for (const item of items) {
    if (!isKitchenExecutableItem(item, comboParentIds)) {
      continue;
    }
    if (item.prepStatus !== 'QUEUED' && item.prepStatus !== 'COOKING') {
      continue;
    }
    if (stationId && item.stationId !== stationId) {
      continue;
    }

    const modNames = item.modifiers
      .map((m) => (m.quantity > 1 ? `${m.quantity}x ${m.modifierNameSnapshot}` : m.modifierNameSnapshot))
      .sort()
      .join(', ');

    const key = `${item.variantId}::${item.stationId ?? 'NONE'}::${modNames}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.totalQuantity += item.quantity;
    } else {
      grouped.set(key, {
        key,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productNameSnapshot,
        variantName: item.variantNameSnapshot,
        stationId: item.stationId,
        modifierSummary: modNames,
        totalQuantity: item.quantity,
      });
    }
  }

  return [...grouped.values()].sort((a, b) => b.totalQuantity - a.totalQuantity);
}

/**
 * Builds a canonical order-independent signature for an item's modifiers so identical
 * draft items can be grouped regardless of modifier selection order.
 */
export function buildItemModifierSignature(
  modifiers: readonly OrderItemModifierDraft[]
): string {
  return modifiers
    .map((m) => `${m.modifierId}:${Math.trunc(m.quantity)}`)
    .sort()
    .join('|');
}

/**
 * Merges a new standalone DRAFT item into an existing identical DRAFT item when product,
 * variant, unit price, seat, course, notes, and modifiers match (and neither has a discount).
 * Otherwise appends the new item to the order.
 */
export function mergeOrAppendDraftItem(
  existingItems: readonly OrderItemDraft[],
  newItem: OrderItemDraft
): OrderItemDraft[] {
  if (
    newItem.prepStatus !== 'DRAFT' ||
    newItem.parentItemId !== null ||
    newItem.discountCents !== 0
  ) {
    return [...existingItems, newItem];
  }

  const comboParentIds = getComboParentIdSet(existingItems);
  const normalizedNewNotes = newItem.notes?.trim() ?? '';
  const newModSignature = buildItemModifierSignature(newItem.modifiers);

  const matchIndex = existingItems.findIndex((item) => {
    if (
      item.prepStatus !== 'DRAFT' ||
      item.parentItemId !== null ||
      comboParentIds.has(item.id) ||
      item.discountCents !== 0
    ) {
      return false;
    }
    if (
      item.productId !== newItem.productId ||
      item.variantId !== newItem.variantId ||
      item.unitPriceCents !== newItem.unitPriceCents ||
      item.seatNumber !== newItem.seatNumber ||
      item.courseNumber !== newItem.courseNumber
    ) {
      return false;
    }
    if ((item.notes?.trim() ?? '') !== normalizedNewNotes) {
      return false;
    }
    return buildItemModifierSignature(item.modifiers) === newModSignature;
  });

  if (matchIndex === -1) {
    return [...existingItems, newItem];
  }

  const existing = existingItems[matchIndex];
  const nextQuantity = existing.quantity + newItem.quantity;
  const scaledModifiers = existing.modifiers.map((m) => ({
    ...m,
    totalPriceDeltaCents:
      Math.trunc(m.unitPriceDeltaCents) *
      Math.trunc(m.quantity) *
      Math.trunc(nextQuantity),
    costDeltaCents:
      existing.quantity > 0
        ? Math.round((m.costDeltaCents / existing.quantity) * nextQuantity)
        : m.costDeltaCents,
  }));
  const modPriceSum = scaledModifiers.reduce(
    (sum, m) => sum + m.totalPriceDeltaCents,
    0
  );
  const allocatedPriceCents = existing.unitPriceCents * nextQuantity;
  const mergedItem: OrderItemDraft = {
    ...existing,
    quantity: nextQuantity,
    allocatedPriceCents,
    totalCents: allocatedPriceCents + modPriceSum,
    hasAllergy: existing.hasAllergy || newItem.hasAllergy,
    modifiers: scaledModifiers,
  };

  return existingItems.map((item, idx) => (idx === matchIndex ? mergedItem : item));
}

/**
 * Selects visible KDS items for a station while hiding READY/VOIDED items from
 * previously completed rounds once a newer round is dispatched on the same order.
 */
export function selectVisibleKdsStationItems(
  orderItems: readonly OrderItemDraft[],
  selectedStationId: string | null
): {
  stationItems: OrderItemDraft[];
  activeBatchIds: string[];
  hasActiveWork: boolean;
} {
  const comboParentIds = getComboParentIdSet(orderItems);
  const eligible = orderItems.filter((item) => {
    if (!isKitchenExecutableItem(item, comboParentIds)) {
      return false;
    }
    if (selectedStationId && item.stationId !== selectedStationId) {
      return false;
    }
    return true;
  });

  const activeBatchKeys = new Set<string>();
  const activeBatchIdsSet = new Set<string>();
  for (const item of eligible) {
    if (
      item.prepStatus === 'QUEUED' ||
      item.prepStatus === 'COOKING' ||
      item.prepStatus === 'HOLD'
    ) {
      activeBatchKeys.add(item.kitchenBatchId ?? 'NO_BATCH');
      if (item.kitchenBatchId) {
        activeBatchIdsSet.add(item.kitchenBatchId);
      }
    }
  }

  const hasActiveWork = activeBatchKeys.size > 0;
  if (!hasActiveWork) {
    return { stationItems: [], activeBatchIds: [], hasActiveWork: false };
  }

  const stationItems = eligible.filter((item) => {
    if (
      item.prepStatus === 'QUEUED' ||
      item.prepStatus === 'COOKING' ||
      item.prepStatus === 'HOLD'
    ) {
      return true;
    }
    if (item.prepStatus === 'READY') {
      return activeBatchKeys.has(item.kitchenBatchId ?? 'NO_BATCH');
    }
    if (item.prepStatus === 'VOIDED' && item.kitchenBatchId !== null) {
      return activeBatchKeys.has(item.kitchenBatchId);
    }
    return false;
  });

  return {
    stationItems,
    activeBatchIds: [...activeBatchIdsSet],
    hasActiveWork,
  };
}
