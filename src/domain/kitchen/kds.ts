import type {
  AllDayItemSummary,
  KdsMode,
  KitchenBatchDraft,
  KitchenEvent,
  OrderItemDraft,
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
