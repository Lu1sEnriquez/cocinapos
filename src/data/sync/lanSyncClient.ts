import { AppState, Platform } from 'react-native';
import type { DeviceMode } from '@/data/device-config/schemas';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  computeLanReconnectDelayMs,
  countOutboxEntries,
  createEmptyLanOutbox,
  enqueueOfflineCatalog,
  enqueueOfflineOrder,
  hubWsUrlToHttpUrl,
  normalizeHubWsUrl,
  removeDeliveredFromOutbox,
  type LanDeviceConfig,
  type LanOfflineOutbox,
  type LanSyncConnectionState,
  type LanSyncEnvelope,
  type SharedCatalogOverlay,
} from '@/domain/sync/lanSync';
import { createUuid } from '@/utils/id';

type EnvelopeListener = (envelope: LanSyncEnvelope) => void;
type StatusListener = (
  state: LanSyncConnectionState,
  errorMessage: string | null,
  pendingCount: number
) => void;

interface SnapshotProvider {
  getOrders: () => readonly PersistedOrderRecord[];
  getCatalogOverlay: () => SharedCatalogOverlay | null;
  getDeviceRole?: () => DeviceMode;
  getAssignedStations?: () => string[];
  getDeviceIp?: () => string | null;
}

interface OutboxPersistence {
  load: () => Promise<LanOfflineOutbox | null>;
  save: (outbox: LanOfflineOutbox) => void;
}

const CHANNEL_NAME = 'cocina_pos_lan_v1';
const HEARTBEAT_INTERVAL_MS = 12000;
const STALE_SOCKET_TIMEOUT_MS = 28000;
const HEALTH_CHECK_TIMEOUT_MS = 2500;

class LanSyncClient {
  readonly senderId = createUuid();
  private config: LanDeviceConfig = {
    enabled: false,
    hubUrl: 'ws://localhost:8787',
    deviceCode: 'A',
    deviceName: 'Terminal Principal',
  };
  private socket: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempt = 0;
  private lastInboundAt = 0;
  private isFlushingOutbox = false;
  private isCheckingHealth = false;
  private outbox: LanOfflineOutbox = createEmptyLanOutbox();
  private outboxPersistence: OutboxPersistence | null = null;
  private lifecycleBound = false;
  private lastAppState: string = AppState?.currentState ?? 'active';
  private state: LanSyncConnectionState = 'OFF';
  private lastErrorMessage: string | null = null;
  private envelopeListener: EnvelopeListener | null = null;
  private statusListener: StatusListener | null = null;
  private statusWaiters = new Set<
    (state: LanSyncConnectionState, errorMessage: string | null) => void
  >();
  private snapshotProvider: SnapshotProvider | null = null;

  configure(params: {
    config: LanDeviceConfig;
    onEnvelope: EnvelopeListener;
    onStatus: StatusListener;
    snapshotProvider: SnapshotProvider;
    outboxPersistence?: OutboxPersistence;
  }): void {
    this.config = params.config;
    this.envelopeListener = params.onEnvelope;
    this.statusListener = params.onStatus;
    this.snapshotProvider = params.snapshotProvider;
    this.outboxPersistence = params.outboxPersistence ?? null;

    this.ensureBroadcastChannel();
    this.ensureLifecycleListeners();

    if (this.outboxPersistence) {
      void this.outboxPersistence
        .load()
        .then((loaded) => {
          if (!loaded) return;
          for (const ord of Object.values(loaded.ordersById ?? {})) {
            this.outbox = enqueueOfflineOrder(this.outbox, ord);
          }
          if (loaded.catalogOverlay) {
            this.outbox = enqueueOfflineCatalog(this.outbox, loaded.catalogOverlay);
          }
          this.emitCurrentStatus();
          if (this.state === 'CONNECTED') {
            void this.flushOutbox();
          }
        })
        .catch(() => {
          // Best-effort persisted outbox hydration
        });
    }

    this.reconnectAttempt = 0;
    this.reconnect();
  }

  updateConfig(config: LanDeviceConfig): void {
    this.config = config;
    this.reconnectAttempt = 0;
    this.reconnect();
  }

  getPendingCount(): number {
    return countOutboxEntries(this.outbox);
  }

  private emitCurrentStatus(): void {
    this.statusListener?.(
      this.state,
      this.lastErrorMessage,
      countOutboxEntries(this.outbox)
    );
  }

  private emitStatus(
    next: LanSyncConnectionState,
    errorMessage: string | null = null
  ): void {
    this.state = next;
    this.lastErrorMessage = errorMessage;
    this.emitCurrentStatus();
    for (const waiter of [...this.statusWaiters]) {
      waiter(next, errorMessage);
    }
  }

  /**
   * Resolves once the active LAN WebSocket connection confirms CONNECTED, fails, or times out.
   */
  waitForConnection(
    timeoutMs = 5500
  ): Promise<{ ok: boolean; error?: string }> {
    if (this.state === 'CONNECTED') {
      return Promise.resolve({ ok: true });
    }
    if (!this.config.enabled || this.state === 'OFF') {
      return Promise.resolve({
        ok: false,
        error: 'La sincronización LAN está desactivada.',
      });
    }
    if (this.state === 'ERROR' || this.state === 'DISCONNECTED') {
      return Promise.resolve({
        ok: false,
        error: this.lastErrorMessage ?? 'Sin conexión al Hub LAN.',
      });
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: { ok: boolean; error?: string }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.statusWaiters.delete(onStatusChange);
        resolve(result);
      };

      const onStatusChange = (
        next: LanSyncConnectionState,
        errorMessage: string | null
      ) => {
        if (next === 'CONNECTED') {
          finish({ ok: true });
        } else if (
          next === 'ERROR' ||
          next === 'DISCONNECTED' ||
          next === 'OFF'
        ) {
          finish({
            ok: false,
            error: errorMessage ?? 'Sin conexión al Hub LAN.',
          });
        }
      };

      const timer = setTimeout(() => {
        finish({
          ok: false,
          error: 'Tiempo de espera agotado al conectar con el Anfitrión.',
        });
      }, timeoutMs);

      this.statusWaiters.add(onStatusChange);
    });
  }

  private persistOutbox(): void {
    this.emitCurrentStatus();
    try {
      this.outboxPersistence?.save(this.outbox);
    } catch {
      // Best-effort persistence
    }
  }

  private ensureBroadcastChannel(): void {
    if (this.channel) return;
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event) => {
        const data = event.data as LanSyncEnvelope | undefined;
        if (!data || data.protocol !== 'COCINA_LAN_V1') return;
        if (data.senderId === this.senderId) return;
        if (data.type === 'PING' || data.type === 'PONG') return;
        this.envelopeListener?.(data);
      };
    } catch {
      // BroadcastChannel unavailable
    }
  }

  private ensureLifecycleListeners(): void {
    if (this.lifecycleBound) return;
    this.lifecycleBound = true;

    try {
      AppState.addEventListener('change', (nextState) => {
        const cameToForeground =
          this.lastAppState !== 'active' && nextState === 'active';
        this.lastAppState = nextState;
        if (!cameToForeground || !this.config.enabled) return;

        this.reconnectAttempt = 0;
        if (!this.socket || this.socket.readyState !== 1) {
          this.reconnect();
          return;
        }
        // Socket claims open; verify liveness + pull latest missed orders + flush outbox
        const sentPing = this.sendWs(this.buildMetaEnvelope('PING'));
        if (!sentPing) {
          this.reconnect();
          return;
        }
        this.sendWs(this.buildMetaEnvelope('REQUEST_SNAPSHOT'));
        void this.flushOutbox();
      });
    } catch {
      // AppState unavailable in non-RN test environments
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', () => {
        if (!this.config.enabled) return;
        this.reconnectAttempt = 0;
        if (!this.socket || this.socket.readyState !== 1) {
          this.reconnect();
        } else {
          void this.flushOutbox();
        }
      });
    }
  }

  private buildMetaEnvelope(
    type: 'HELLO' | 'PING' | 'REQUEST_SNAPSHOT'
  ): LanSyncEnvelope {
    return {
      protocol: 'COCINA_LAN_V1',
      type,
      senderId: this.senderId,
      deviceCode: this.config.deviceCode,
      deviceName: this.config.deviceName,
      deviceRole: this.snapshotProvider?.getDeviceRole?.() ?? 'POS',
      deviceIp: this.snapshotProvider?.getDeviceIp?.() ?? null,
      stationIds: this.snapshotProvider?.getAssignedStations?.() ?? [],
      sentAt: new Date().toISOString(),
    };
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearHeartbeatTimer(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(): void {
    this.clearHeartbeatTimer();
    if (!this.config.enabled) return;

    this.heartbeatTimer = setInterval(() => {
      if (!this.config.enabled) {
        this.clearHeartbeatTimer();
        return;
      }

      if (!this.socket || this.socket.readyState !== 1) {
        if (this.state !== 'CONNECTING' && !this.reconnectTimer) {
          this.scheduleReconnect();
        }
        return;
      }

      const quietMs = Date.now() - this.lastInboundAt;
      if (quietMs >= STALE_SOCKET_TIMEOUT_MS) {
        void this.verifyHostHealthOrReconnect();
        return;
      }

      if (quietMs >= HEARTBEAT_INTERVAL_MS - 1000) {
        const sent = this.sendWs(this.buildMetaEnvelope('PING'));
        if (!sent) {
          this.handleDeadSocket();
        }
      }

      if (countOutboxEntries(this.outbox) > 0) {
        void this.flushOutbox();
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private async verifyHostHealthOrReconnect(): Promise<void> {
    if (this.isCheckingHealth || !this.config.enabled) return;
    this.isCheckingHealth = true;
    try {
      const alive = await this.probeHostHealth();
      if (alive && this.socket && this.socket.readyState === 1) {
        // Older native hosts without PONG still respond to /health — keep socket alive
        this.lastInboundAt = Date.now();
        return;
      }
      this.handleDeadSocket();
    } finally {
      this.isCheckingHealth = false;
    }
  }

  private async probeHostHealth(): Promise<boolean> {
    if (typeof fetch === 'undefined') return false;
    const httpUrl = hubWsUrlToHttpUrl(this.config.hubUrl);
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), HEALTH_CHECK_TIMEOUT_MS);
    try {
      const res = await fetch(`${httpUrl}/health`, {
        method: 'GET',
        ...(controller ? { signal: controller.signal } : {}),
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  private handleDeadSocket(): void {
    this.disconnect();
    if (this.config.enabled) {
      this.emitStatus('DISCONNECTED', 'Reconectando con Hub LAN...');
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    this.clearReconnectTimer();
    this.clearHeartbeatTimer();
    if (this.socket) {
      try {
        this.socket.onopen = null;
        this.socket.onmessage = null;
        this.socket.onerror = null;
        this.socket.onclose = null;
        this.socket.close();
      } catch {
        // Ignore close errors
      }
      this.socket = null;
    }
  }

  reconnect(): void {
    this.disconnect();
    if (!this.config.enabled) {
      this.reconnectAttempt = 0;
      this.emitStatus('OFF', null);
      return;
    }
    if (typeof WebSocket === 'undefined') {
      this.emitStatus('DISCONNECTED', 'WebSocket no disponible en este entorno');
      return;
    }

    const wsUrl = normalizeHubWsUrl(this.config.hubUrl);
    this.emitStatus('CONNECTING', null);

    try {
      const ws = new WebSocket(wsUrl);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.reconnectAttempt = 0;
        this.lastInboundAt = Date.now();
        this.emitStatus('CONNECTED', null);
        this.startHeartbeat();

        this.sendWs(this.buildMetaEnvelope('HELLO'));
        if (countOutboxEntries(this.outbox) > 0) {
          void this.flushOutbox();
        }

        if (this.snapshotProvider) {
          this.sendWs({
            ...this.buildMetaEnvelope('HELLO'),
            type: 'SNAPSHOT',
            orders: [...this.snapshotProvider.getOrders()],
            catalogOverlay: this.snapshotProvider.getCatalogOverlay(),
          });
          this.sendWs(this.buildMetaEnvelope('REQUEST_SNAPSHOT'));
        }
      };

      ws.onmessage = (event) => {
        if (this.socket !== ws) return;
        this.lastInboundAt = Date.now();
        if (typeof event.data !== 'string') return;
        try {
          const envelope = JSON.parse(event.data) as LanSyncEnvelope;
          if (!envelope || envelope.protocol !== 'COCINA_LAN_V1') return;
          if (envelope.type === 'PING' || envelope.type === 'PONG') return;
          if (envelope.senderId === this.senderId) return;
          this.envelopeListener?.(envelope);
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onerror = () => {
        if (this.socket !== ws) return;
        this.emitStatus('DISCONNECTED', 'Sin conexión al Hub LAN');
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.socket = null;
        this.clearHeartbeatTimer();
        if (this.config.enabled) {
          this.emitStatus('DISCONNECTED', 'Reconectando con Hub LAN...');
          this.scheduleReconnect();
        } else {
          this.emitStatus('OFF', null);
        }
      };
    } catch (err) {
      this.emitStatus(
        'ERROR',
        err instanceof Error ? err.message : 'Error al conectar Hub LAN'
      );
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    if (!this.config.enabled) return;

    const delayMs = computeLanReconnectDelayMs(this.reconnectAttempt);
    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      if (!this.config.enabled) return;
      if (countOutboxEntries(this.outbox) > 0) {
        void this.flushOutbox();
      }
      this.reconnect();
    }, delayMs);
  }

  private sendWs(envelope: LanSyncEnvelope): boolean {
    if (!this.socket || this.socket.readyState !== 1) {
      return false;
    }
    try {
      this.socket.send(JSON.stringify(envelope));
      return true;
    } catch {
      return false;
    }
  }

  private postBroadcastChannel(envelope: LanSyncEnvelope): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage(envelope);
    } catch {
      // Best-effort same-browser tab sync
    }
  }

  private async pushHttpFallback(
    envelope: LanSyncEnvelope
  ): Promise<LanSyncEnvelope | null> {
    if (!this.config.enabled || typeof fetch === 'undefined') return null;
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), 4500);
    try {
      const httpUrl = hubWsUrlToHttpUrl(this.config.hubUrl);
      const res = await fetch(`${httpUrl}/sync/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(envelope),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!res.ok) return null;
      return (await res.json()) as LanSyncEnvelope;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async flushOutbox(): Promise<void> {
    if (!this.config.enabled || this.isFlushingOutbox) return;
    if (countOutboxEntries(this.outbox) === 0) return;

    this.isFlushingOutbox = true;
    try {
      const pendingOrders = Object.values(this.outbox.ordersById);
      for (const order of pendingOrders) {
        const envelope: LanSyncEnvelope = {
          ...this.buildMetaEnvelope('HELLO'),
          type: 'UPSERT_ORDER',
          order,
        };
        let delivered = this.sendWs(envelope);
        if (!delivered) {
          const snapshot = await this.pushHttpFallback(envelope);
          if (snapshot) {
            delivered = true;
            this.reconnectAttempt = 0;
            this.emitStatus('CONNECTED', null);
            this.envelopeListener?.(snapshot);
          }
        }
        if (delivered) {
          this.outbox = removeDeliveredFromOutbox(this.outbox, {
            orderId: order.id,
            orderUpdatedAt: order.updatedAt,
          });
          this.persistOutbox();
        }
      }

      const pendingCatalog = this.outbox.catalogOverlay;
      if (pendingCatalog) {
        const envelope: LanSyncEnvelope = {
          ...this.buildMetaEnvelope('HELLO'),
          type: 'UPSERT_CATALOG',
          catalogOverlay: pendingCatalog,
        };
        let delivered = this.sendWs(envelope);
        if (!delivered) {
          const snapshot = await this.pushHttpFallback(envelope);
          if (snapshot) {
            delivered = true;
            this.reconnectAttempt = 0;
            this.emitStatus('CONNECTED', null);
            this.envelopeListener?.(snapshot);
          }
        }
        if (delivered) {
          this.outbox = removeDeliveredFromOutbox(this.outbox, {
            catalogUpdatedAt: pendingCatalog.updatedAt,
          });
          this.persistOutbox();
        }
      }
    } finally {
      this.isFlushingOutbox = false;
    }
  }

  publishOrder(order: PersistedOrderRecord): void {
    const envelope: LanSyncEnvelope = {
      ...this.buildMetaEnvelope('HELLO'),
      type: 'UPSERT_ORDER',
      order,
    };
    this.postBroadcastChannel(envelope);
    if (!this.config.enabled) return;

    const wsHealthy =
      Boolean(this.socket && this.socket.readyState === 1) &&
      Date.now() - this.lastInboundAt < STALE_SOCKET_TIMEOUT_MS;

    if (wsHealthy && this.sendWs(envelope)) {
      if (countOutboxEntries(this.outbox) > 0) {
        void this.flushOutbox();
      }
      return;
    }

    this.outbox = enqueueOfflineOrder(this.outbox, order);
    this.persistOutbox();
    void this.flushOutbox();
  }

  publishCatalog(catalogOverlay: SharedCatalogOverlay): void {
    const envelope: LanSyncEnvelope = {
      ...this.buildMetaEnvelope('HELLO'),
      type: 'UPSERT_CATALOG',
      catalogOverlay,
    };
    this.postBroadcastChannel(envelope);
    if (!this.config.enabled) return;

    const wsHealthy =
      Boolean(this.socket && this.socket.readyState === 1) &&
      Date.now() - this.lastInboundAt < STALE_SOCKET_TIMEOUT_MS;

    if (wsHealthy && this.sendWs(envelope)) {
      if (countOutboxEntries(this.outbox) > 0) {
        void this.flushOutbox();
      }
      return;
    }

    this.outbox = enqueueOfflineCatalog(this.outbox, catalogOverlay);
    this.persistOutbox();
    void this.flushOutbox();
  }

  announcePresence(): void {
    const envelope = this.buildMetaEnvelope('HELLO');
    this.postBroadcastChannel(envelope);
    if (this.config.enabled) {
      this.sendWs(envelope);
    }
  }

  async syncNow(
    localOrders: readonly PersistedOrderRecord[],
    catalogOverlay: SharedCatalogOverlay | null
  ): Promise<void> {
    if (this.config.enabled && countOutboxEntries(this.outbox) > 0) {
      await this.flushOutbox();
    }

    const envelope: LanSyncEnvelope = {
      ...this.buildMetaEnvelope('HELLO'),
      type: 'SNAPSHOT',
      orders: [...localOrders],
      catalogOverlay,
    };
    this.postBroadcastChannel(envelope);

    if (!this.config.enabled) return;
    const sentViaWs = this.sendWs(envelope);
    if (sentViaWs) {
      this.sendWs(this.buildMetaEnvelope('REQUEST_SNAPSHOT'));
      return;
    }

    const remoteSnapshot = await this.pushHttpFallback(envelope);
    if (remoteSnapshot) {
      this.reconnectAttempt = 0;
      this.emitStatus('CONNECTED', null);
      this.envelopeListener?.(remoteSnapshot);
    } else if (this.state !== 'CONNECTING') {
      this.reconnectAttempt = 0;
      this.reconnect();
    }
  }
}

export const lanSyncClient = new LanSyncClient();
