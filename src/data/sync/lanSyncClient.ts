import type { DeviceMode } from '@/data/device-config/schemas';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  hubWsUrlToHttpUrl,
  normalizeHubWsUrl,
  type LanDeviceConfig,
  type LanSyncConnectionState,
  type LanSyncEnvelope,
  type SharedCatalogOverlay,
} from '@/domain/sync/lanSync';
import { createUuid } from '@/utils/id';

type EnvelopeListener = (envelope: LanSyncEnvelope) => void;
type StatusListener = (
  state: LanSyncConnectionState,
  errorMessage: string | null
) => void;

interface SnapshotProvider {
  getOrders: () => readonly PersistedOrderRecord[];
  getCatalogOverlay: () => SharedCatalogOverlay | null;
  getDeviceRole?: () => DeviceMode;
  getAssignedStations?: () => string[];
}

const CHANNEL_NAME = 'cocina_pos_lan_v1';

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
  private state: LanSyncConnectionState = 'OFF';
  private envelopeListener: EnvelopeListener | null = null;
  private statusListener: StatusListener | null = null;
  private snapshotProvider: SnapshotProvider | null = null;

  configure(params: {
    config: LanDeviceConfig;
    onEnvelope: EnvelopeListener;
    onStatus: StatusListener;
    snapshotProvider: SnapshotProvider;
  }): void {
    this.config = params.config;
    this.envelopeListener = params.onEnvelope;
    this.statusListener = params.onStatus;
    this.snapshotProvider = params.snapshotProvider;

    this.ensureBroadcastChannel();
    this.reconnect();
  }

  updateConfig(config: LanDeviceConfig): void {
    this.config = config;
    this.reconnect();
  }

  private emitStatus(
    next: LanSyncConnectionState,
    errorMessage: string | null = null
  ): void {
    this.state = next;
    this.statusListener?.(next, errorMessage);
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
        this.envelopeListener?.(data);
      };
    } catch {
      // BroadcastChannel unavailable
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  disconnect(): void {
    this.clearReconnectTimer();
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
        this.emitStatus('CONNECTED', null);
        const deviceRole = this.snapshotProvider?.getDeviceRole?.() ?? 'POS';
        const stationIds = this.snapshotProvider?.getAssignedStations?.() ?? [];
        this.sendWs({
          protocol: 'COCINA_LAN_V1',
          type: 'HELLO',
          senderId: this.senderId,
          deviceCode: this.config.deviceCode,
          deviceName: this.config.deviceName,
          deviceRole,
          stationIds,
          sentAt: new Date().toISOString(),
        });
        if (this.snapshotProvider) {
          this.sendWs({
            protocol: 'COCINA_LAN_V1',
            type: 'SNAPSHOT',
            senderId: this.senderId,
            deviceCode: this.config.deviceCode,
            deviceName: this.config.deviceName,
            deviceRole,
            stationIds,
            sentAt: new Date().toISOString(),
            orders: [...this.snapshotProvider.getOrders()],
            catalogOverlay: this.snapshotProvider.getCatalogOverlay(),
          });
        }
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        try {
          const envelope = JSON.parse(event.data) as LanSyncEnvelope;
          if (!envelope || envelope.protocol !== 'COCINA_LAN_V1') return;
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
    this.reconnectTimer = setTimeout(() => {
      if (this.config.enabled) {
        this.reconnect();
      }
    }, 3000);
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
    try {
      const httpUrl = hubWsUrlToHttpUrl(this.config.hubUrl);
      const res = await fetch(`${httpUrl}/sync/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(envelope),
      });
      if (!res.ok) return null;
      return (await res.json()) as LanSyncEnvelope;
    } catch {
      return null;
    }
  }

  publishOrder(order: PersistedOrderRecord): void {
    const envelope: LanSyncEnvelope = {
      protocol: 'COCINA_LAN_V1',
      type: 'UPSERT_ORDER',
      senderId: this.senderId,
      deviceCode: this.config.deviceCode,
      deviceName: this.config.deviceName,
      deviceRole: this.snapshotProvider?.getDeviceRole?.() ?? 'POS',
      stationIds: this.snapshotProvider?.getAssignedStations?.() ?? [],
      sentAt: new Date().toISOString(),
      order,
    };
    this.postBroadcastChannel(envelope);
    if (!this.config.enabled) return;
    if (!this.sendWs(envelope)) {
      void this.pushHttpFallback(envelope);
    }
  }

  publishCatalog(catalogOverlay: SharedCatalogOverlay): void {
    const envelope: LanSyncEnvelope = {
      protocol: 'COCINA_LAN_V1',
      type: 'UPSERT_CATALOG',
      senderId: this.senderId,
      deviceCode: this.config.deviceCode,
      deviceName: this.config.deviceName,
      deviceRole: this.snapshotProvider?.getDeviceRole?.() ?? 'POS',
      stationIds: this.snapshotProvider?.getAssignedStations?.() ?? [],
      sentAt: new Date().toISOString(),
      catalogOverlay,
    };
    this.postBroadcastChannel(envelope);
    if (!this.config.enabled) return;
    if (!this.sendWs(envelope)) {
      void this.pushHttpFallback(envelope);
    }
  }

  announcePresence(): void {
    const envelope: LanSyncEnvelope = {
      protocol: 'COCINA_LAN_V1',
      type: 'HELLO',
      senderId: this.senderId,
      deviceCode: this.config.deviceCode,
      deviceName: this.config.deviceName,
      deviceRole: this.snapshotProvider?.getDeviceRole?.() ?? 'POS',
      stationIds: this.snapshotProvider?.getAssignedStations?.() ?? [],
      sentAt: new Date().toISOString(),
    };
    this.postBroadcastChannel(envelope);
    if (this.config.enabled) {
      this.sendWs(envelope);
    }
  }

  async syncNow(
    localOrders: readonly PersistedOrderRecord[],
    catalogOverlay: SharedCatalogOverlay | null
  ): Promise<void> {
    const envelope: LanSyncEnvelope = {
      protocol: 'COCINA_LAN_V1',
      type: 'SNAPSHOT',
      senderId: this.senderId,
      deviceCode: this.config.deviceCode,
      deviceName: this.config.deviceName,
      deviceRole: this.snapshotProvider?.getDeviceRole?.() ?? 'POS',
      stationIds: this.snapshotProvider?.getAssignedStations?.() ?? [],
      sentAt: new Date().toISOString(),
      orders: [...localOrders],
      catalogOverlay,
    };
    this.postBroadcastChannel(envelope);

    if (!this.config.enabled) return;
    const sentViaWs = this.sendWs(envelope);
    if (sentViaWs) {
      this.sendWs({
        protocol: 'COCINA_LAN_V1',
        type: 'REQUEST_SNAPSHOT',
        senderId: this.senderId,
        deviceName: this.config.deviceName,
        sentAt: new Date().toISOString(),
      });
      return;
    }

    const remoteSnapshot = await this.pushHttpFallback(envelope);
    if (remoteSnapshot) {
      this.emitStatus('CONNECTED', null);
      this.envelopeListener?.(remoteSnapshot);
    } else if (this.state !== 'CONNECTING') {
      this.reconnect();
    }
  }
}

export const lanSyncClient = new LanSyncClient();
