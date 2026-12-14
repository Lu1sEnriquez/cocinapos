import { formatOfflineDisplayNumber } from '@/domain/kitchen/kds';
import type { KitchenEvent } from '@/domain/types';
import type {
  PersistedOrderRecord,
  PersistedPaymentInput,
  PosRepository,
} from '../repository';
import { buildTaqueriaSeedData, type TaqueriaCatalogSnapshot } from '../seed/taqueriaSeed';

const STORAGE_KEY = 'cocina_pos_v3_web_state';

interface WebPersistedState {
  catalog: TaqueriaCatalogSnapshot;
  orders: PersistedOrderRecord[];
  payments: PersistedPaymentInput[];
  events: KitchenEvent[];
  counters: Record<string, number>;
}

/**
 * Web-safe localStorage fallback implementing PosRepository when expo-sqlite WASM
 * COOP/COEP headers are unavailable during browser testing.
 */
export class WebFallbackPosRepository implements PosRepository {
  private state: WebPersistedState | null = null;

  private loadState(): WebPersistedState {
    if (this.state) {
      return this.state;
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this.state = JSON.parse(raw) as WebPersistedState;
          return this.state;
        }
      } catch {
        // Ignore corrupted localStorage and re-seed cleanly
      }
    }

    this.state = {
      catalog: buildTaqueriaSeedData(),
      orders: [],
      payments: [],
      events: [],
      counters: {},
    };
    this.persistState();
    return this.state;
  }

  private refreshFromStorage(): WebPersistedState {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this.state = JSON.parse(raw) as WebPersistedState;
          return this.state;
        }
      } catch {
        // Ignore corrupted localStorage and fall through
      }
    }
    return this.loadState();
  }

  private persistState(): void {
    if (!this.state || typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Best-effort web persistence
    }
  }

  async initialize(): Promise<void> {
    this.loadState();
  }

  async loadCatalog(): Promise<TaqueriaCatalogSnapshot> {
    const stored = this.refreshFromStorage().catalog;
    const fresh = buildTaqueriaSeedData();
    // Preserve live 86 availability overrides while refreshing newly added seed metadata (images, pages)
    return {
      ...fresh,
      overrides: stored.overrides,
    };
  }

  async loadOrders(): Promise<PersistedOrderRecord[]> {
    return [...this.refreshFromStorage().orders];
  }

  async nextOrderDisplayNumber(deviceCode: string, businessDate: string): Promise<string> {
    const state = this.refreshFromStorage();
    const next = (state.counters[businessDate] ?? 0) + 1;
    state.counters[businessDate] = next;
    this.persistState();
    return formatOfflineDisplayNumber(deviceCode, next);
  }

  async saveOrder(
    order: PersistedOrderRecord,
    events: readonly KitchenEvent[] = []
  ): Promise<void> {
    const state = this.refreshFromStorage();
    const idx = state.orders.findIndex((o) => o.id === order.id);
    if (idx >= 0) {
      state.orders[idx] = order;
    } else {
      state.orders.unshift(order);
    }
    if (events.length > 0) {
      state.events.push(...events);
    }
    this.persistState();
  }

  async recordPayment(
    payment: PersistedPaymentInput,
    updatedOrder: PersistedOrderRecord
  ): Promise<void> {
    const state = this.refreshFromStorage();
    const alreadyExists = state.payments.some(
      (p) => p.idempotencyKey === payment.idempotencyKey
    );
    if (!alreadyExists) {
      state.payments.push(payment);
    }
    await this.saveOrder(updatedOrder);
  }

  async setVariantAvailability(
    storeId: string,
    variantId: string,
    isAvailable: boolean,
    remainingQty: number | null = null
  ): Promise<void> {
    const state = this.refreshFromStorage();
    state.catalog = {
      ...state.catalog,
      overrides: state.catalog.overrides.map((ov) =>
        ov.storeId === storeId && ov.variantId === variantId && ov.diningOptionId === null
          ? { ...ov, isAvailable, remainingQty }
          : ov
      ),
    };
    this.persistState();
  }

  async loadLocalConfig(key: string): Promise<string | null> {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  async saveLocalConfig(key: string, valueJson: string): Promise<void> {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.setItem(key, valueJson);
    } catch {
      // Best-effort web persistence
    }
  }
}
