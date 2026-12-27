import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  QrCode,
  RefreshCw,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { formatHubDisplayAddress, normalizeHubWsUrl } from '@/domain/sync/lanSync';
import {
  buildPairingQrPayload,
  formatDeviceRoleLabel,
} from '@/domain/sync/localHost';
import { PairingQrCard } from '@/features/admin/PairingQrComponents';
import { usePosStore } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

interface LanQuickStatusSheetProps {
  visible: boolean;
  onClose: () => void;
  onOpenFullLanConfig: () => void;
}

/**
 * Compact tap-to-inspect LAN health & devices sheet opened from the top bar chip
 * across POS, Waiter, and KDS without leaving the operational screen.
 */
export function LanQuickStatusSheet({
  visible,
  onClose,
  onOpenFullLanConfig,
}: LanQuickStatusSheetProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isCompact = width < 640;

  const {
    storeProfile,
    lanConfig,
    lanConnectionState,
    lanLastError,
    lanPendingCount,
    lastSyncedAt,
    nativeHostRunning,
    nativeHostIp,
    nativeHostClientsCount,
    connectedDevices,
    reconnectLanHub,
    triggerManualSync,
  } = usePosStore();

  const [syncing, setSyncing] = useState(false);
  const [showHostQr, setShowHostQr] = useState(false);

  const currentRole =
    lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE');
  const hostPort = lanConfig.hostPort ?? 8787;

  const shareableHostUrl = useMemo(() => {
    if (nativeHostRunning && nativeHostIp) {
      return `ws://${nativeHostIp}:${hostPort}`;
    }
    if (
      lanConfig.hubUrl &&
      !lanConfig.hubUrl.includes('localhost') &&
      !lanConfig.hubUrl.includes('127.0.0.1')
    ) {
      return normalizeHubWsUrl(lanConfig.hubUrl);
    }
    return '';
  }, [nativeHostRunning, nativeHostIp, hostPort, lanConfig.hubUrl]);

  const displayAddress = useMemo(
    () => (shareableHostUrl ? formatHubDisplayAddress(shareableHostUrl, hostPort) : ''),
    [shareableHostUrl, hostPort]
  );

  const qrPayload = useMemo(
    () =>
      shareableHostUrl
        ? buildPairingQrPayload({
            hubUrl: shareableHostUrl,
            storeName: storeProfile.organizationName,
            hostDeviceName: lanConfig.deviceName,
          })
        : '',
    [shareableHostUrl, storeProfile.organizationName, lanConfig.deviceName]
  );

  const isClientOffline =
    currentRole === 'CLIENT' && lanConnectionState !== 'CONNECTED';

  const statusLabel =
    currentRole === 'STANDALONE'
      ? 'Modo individual (1 solo equipo)'
      : currentRole === 'HOST'
        ? nativeHostRunning
          ? `Anfitrión activo · ${nativeHostClientsCount} conexión(es)`
          : displayAddress
            ? `Anfitrión · IP ${displayAddress}`
            : 'Anfitrión en espera de red Wi-Fi'
        : lanConnectionState === 'CONNECTED'
          ? `Conectado a Caja · IP ${formatHubDisplayAddress(lanConfig.hubUrl, hostPort)}`
          : lanConnectionState === 'CONNECTING'
            ? 'Buscando Caja principal...'
            : 'Sin conexión con Caja principal';

  const handleRetrySync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      reconnectLanHub();
      await triggerManualSync();
    } finally {
      setSyncing(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={false}
        style={[styles.backdrop, isCompact && styles.backdropBottom]}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            },
            isCompact && styles.cardBottom,
          ]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconBadge,
                  {
                    backgroundColor: isClientOffline
                      ? colors.dangerSoft
                      : colors.primarySoft,
                  },
                ]}>
                {isClientOffline ? (
                  <WifiOff size={18} color={colors.danger} />
                ) : (
                  <Wifi size={18} color={colors.primary} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  Estado de red local
                </Text>
                <Text style={[styles.sub, { color: colors.inkSecondary }]} numberOfLines={1}>
                  {lanConfig.deviceCode} · {lanConfig.deviceName}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <X size={18} color={colors.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {/* Status pill */}
            <View
              style={[
                styles.statusBox,
                {
                  backgroundColor: isClientOffline
                    ? colors.dangerSoft
                    : currentRole === 'STANDALONE'
                      ? colors.surfaceSubtle
                      : colors.successSoft,
                  borderColor: isClientOffline
                    ? colors.dangerBorder
                    : currentRole === 'STANDALONE'
                      ? colors.border
                      : colors.successBorder,
                },
              ]}>
              {isClientOffline ? (
                <AlertTriangle size={16} color={colors.danger} />
              ) : (
                <CheckCircle2
                  size={16}
                  color={
                    currentRole === 'STANDALONE' ? colors.primary : colors.success
                  }
                />
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={[
                    styles.statusTitle,
                    {
                      color: isClientOffline
                        ? colors.danger
                        : currentRole === 'STANDALONE'
                          ? colors.ink
                          : colors.success,
                    },
                  ]}>
                  {statusLabel}
                </Text>
                {lanPendingCount > 0 ? (
                  <Text style={[styles.statusMeta, { color: colors.warning }]}>
                    {lanPendingCount} pedido(s) en cola local esperando reconexión
                  </Text>
                ) : lastSyncedAt ? (
                  <Text style={[styles.statusMeta, { color: colors.inkSecondary }]}>
                    Última actividad:{' '}
                    {new Date(lastSyncedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </Text>
                ) : null}
                {isClientOffline && lanLastError ? (
                  <Text style={[styles.statusMeta, { color: colors.danger }]}>
                    {lanLastError}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Connected Devices */}
            {currentRole !== 'STANDALONE' ? (
              <View style={styles.devicesSection}>
                <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
                  EQUIPOS EN RED ({1 + connectedDevices.length})
                </Text>

                <View
                  style={[
                    styles.deviceRow,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primaryBorder,
                    },
                  ]}>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: isClientOffline
                          ? colors.warning
                          : colors.success,
                      },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.deviceName, { color: colors.ink }]}>
                      {lanConfig.deviceCode} · {lanConfig.deviceName} (Tú)
                    </Text>
                    <Text style={[styles.deviceSub, { color: colors.inkSecondary }]}>
                      {currentRole === 'HOST' ? 'Anfitrión' : 'Cliente'}
                      {nativeHostIp ? ` · IP ${nativeHostIp}` : ''}
                    </Text>
                  </View>
                </View>

                {connectedDevices.map((dev) => (
                  <View
                    key={dev.senderId}
                    style={[
                      styles.deviceRow,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View
                      style={[styles.dot, { backgroundColor: colors.success }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.deviceName, { color: colors.ink }]}>
                        {dev.deviceCode} · {dev.deviceName}
                      </Text>
                      <Text style={[styles.deviceSub, { color: colors.inkSecondary }]}>
                        {formatDeviceRoleLabel(dev.role)}
                        {dev.ipAddress ? ` · IP ${dev.ipAddress}` : ''} · Visto{' '}
                        {new Date(dev.lastSeenAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                  </View>
                ))}

                {connectedDevices.length === 0 ? (
                  <Text style={[styles.emptyHint, { color: colors.inkMuted }]}>
                    Aún no se ven otros dispositivos en este Wi-Fi.
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Optional quick QR toggle for Host */}
            {currentRole === 'HOST' && showHostQr && qrPayload ? (
              <PairingQrCard
                payload={qrPayload}
                displayAddress={displayAddress}
                subtitle="Escanea desde otro celular para unirlo al local."
              />
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            {currentRole !== 'STANDALONE' ? (
              <Pressable
                disabled={syncing}
                onPress={() => void handleRetrySync()}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: syncing ? 0.65 : 1,
                  },
                ]}>
                {syncing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <RefreshCw size={15} color="#FFFFFF" />
                )}
                <Text style={styles.primaryBtnText}>
                  {syncing
                    ? 'Sincronizando...'
                    : isClientOffline
                      ? 'Reintentar ahora'
                      : 'Sincronizar ahora'}
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.footerRow}>
              {currentRole === 'HOST' && qrPayload ? (
                <Pressable
                  onPress={() => setShowHostQr((prev) => !prev)}
                  style={[
                    styles.outlineBtn,
                    {
                      borderColor: colors.primaryBorder,
                      backgroundColor: colors.primarySoft,
                    },
                  ]}>
                  <QrCode size={15} color={colors.primary} />
                  <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
                    {showHostQr ? 'Ocultar QR' : 'Mostrar QR'}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  onClose();
                  onOpenFullLanConfig();
                }}
                style={[
                  styles.outlineBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Settings size={15} color={colors.inkSecondary} />
                <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                  Configurar red
                </Text>
                <Lock size={12} color={colors.inkMuted} />
              </Pressable>
            </View>
          </View>
        </View>
      </ModalSafeBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  backdropBottom: {
    justifyContent: 'flex-end',
    padding: 0,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '86%',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardBottom: {
    maxWidth: '100%',
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  sub: {
    fontSize: 12,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  statusTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  statusMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  devicesSection: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  deviceName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  deviceSub: {
    fontSize: 11.5,
  },
  emptyHint: {
    fontSize: 12,
    paddingVertical: 4,
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    gap: 8,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  outlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
