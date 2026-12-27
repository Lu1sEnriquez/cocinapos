import type {
  KitchenEvent,
  OrderItemDraft,
  OrderKitchenSummary,
  PrepStatus,
} from '../types';
import { transitionPrepStatus } from './kds';

export type OrderSemaphoreStage = 'PENDING' | 'PREPARING' | 'READY' | 'DELIVERED';

export const ORDER_SEMAPHORE_STAGES: readonly OrderSemaphoreStage[] = [
  'PENDING',
  'PREPARING',
  'READY',
  'DELIVERED',
];

export interface OrderSemaphoreStageMeta {
  label: string;
  shortLabel: string;
  dotColor: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
  nextLabel: string | null;
}

export const ORDER_SEMAPHORE_META: Readonly<
  Record<OrderSemaphoreStage, OrderSemaphoreStageMeta>
> = {
  PENDING: {
    label: 'Pendiente',
    shortLabel: 'Pendiente',
    dotColor: '#DC2626',
    bgColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    textColor: '#B91C1C',
    nextLabel: 'Iniciar',
  },
  PREPARING: {
    label: 'Preparando',
    shortLabel: 'Preparando',
    dotColor: '#D97706',
    bgColor: '#FEF3C7',
    borderColor: '#FCD34D',
    textColor: '#B45309',
    nextLabel: 'Marcar listo',
  },
  READY: {
    label: 'Listo',
    shortLabel: 'Listo',
    dotColor: '#16A34A',
    bgColor: '#DCFCE7',
    borderColor: '#86EFAC',
    textColor: '#15803D',
    nextLabel: 'Entregar',
  },
  DELIVERED: {
    label: 'Entregado',
    shortLabel: 'Entregado',
    dotColor: '#0F766E',
    bgColor: '#CCFBF1',
    borderColor: '#5EEAD4',
    textColor: '#0F766E',
    nextLabel: null,
  },
};

export function deriveOrderSemaphoreStage(
  summary: OrderKitchenSummary
): OrderSemaphoreStage | null {
  if (summary.totalItems === 0 || summary.overallState === 'DRAFT') {
    return null;
  }

  switch (summary.overallState) {
    case 'SERVED':
      return 'DELIVERED';
    case 'READY':
      return 'READY';
    case 'COOKING':
    case 'PARTIAL_READY':
      return 'PREPARING';
    case 'QUEUED':
    case 'HOLD':
      return 'PENDING';
  }
}

export function getNextSemaphoreStage(
  stage: OrderSemaphoreStage
): OrderSemaphoreStage | null {
  switch (stage) {
    case 'PENDING':
      return 'PREPARING';
    case 'PREPARING':
      return 'READY';
    case 'READY':
      return 'DELIVERED';
    case 'DELIVERED':
      return null;
  }
}

export interface TransitionOrderItemsToSemaphoreStageParams {
  storeId: string;
  items: readonly OrderItemDraft[];
  targetStage: OrderSemaphoreStage;
  actorUserId: string;
  nowIso: string;
  idGenerator: () => string;
}

export interface TransitionOrderItemsToSemaphoreStageResult {
  updatedItems: OrderItemDraft[];
  events: KitchenEvent[];
  changedCount: number;
}

function getTransitionPath(
  currentStatus: PrepStatus,
  targetStage: OrderSemaphoreStage
): readonly PrepStatus[] {
  switch (targetStage) {
    case 'PENDING':
      if (currentStatus === 'HOLD') return ['QUEUED'];
      return [];
    case 'PREPARING':
      if (
        currentStatus === 'HOLD' ||
        currentStatus === 'QUEUED' ||
        currentStatus === 'READY'
      ) {
        return ['COOKING'];
      }
      return [];
    case 'READY':
      if (currentStatus === 'HOLD') return ['COOKING', 'READY'];
      if (currentStatus === 'QUEUED' || currentStatus === 'COOKING') return ['READY'];
      return [];
    case 'DELIVERED':
      if (currentStatus === 'HOLD') return ['COOKING', 'READY', 'SERVED'];
      if (currentStatus === 'QUEUED' || currentStatus === 'COOKING') {
        return ['READY', 'SERVED'];
      }
      if (currentStatus === 'READY') return ['SERVED'];
      return [];
  }
}

export function transitionOrderItemsToSemaphoreStage(
  params: TransitionOrderItemsToSemaphoreStageParams
): TransitionOrderItemsToSemaphoreStageResult {
  const { storeId, items, targetStage, actorUserId, nowIso, idGenerator } = params;

  const comboParentIds = new Set<string>();
  for (const item of items) {
    if (item.parentItemId) {
      comboParentIds.add(item.parentItemId);
    }
  }

  const events: KitchenEvent[] = [];
  let changedCount = 0;

  const updatedItems = items.map((item) => {
    if (comboParentIds.has(item.id)) {
      return item;
    }
    if (
      item.prepStatus === 'VOIDED' ||
      item.prepStatus === 'DRAFT' ||
      item.stationId === null
    ) {
      return item;
    }

    const path = getTransitionPath(item.prepStatus, targetStage);
    if (path.length === 0) {
      return item;
    }

    let current = item;
    for (const nextStatus of path) {
      const result = transitionPrepStatus({
        storeId,
        item: current,
        nextStatus,
        actorUserId,
        nowIso,
        idGenerator,
      });
      current = result.updatedItem;
      events.push(result.event);
    }

    changedCount += 1;
    return current;
  });

  return { updatedItems, events, changedCount };
}
