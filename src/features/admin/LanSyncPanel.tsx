import {
  Check,
  QrCode,
  Radio,
  RefreshCw,
  Smartphone,
  Wifi,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  normalizeHubWsUrl,
  sanitizeDeviceCode,
  type LanDeviceConfig,
  type LanSyncConnectionState,
} from '@/domain/sync/lanSync';
import {
  buildPairingQrPayload,
  formatDeviceRoleLabel,
  type ConnectedLanDevice,
  type LanNetworkRole,
} from '@/domain/sync/localHost';
import { useAppTheme } from '@/ui/useAppTheme';
import { PairingQrCard, QrScannerModal } from './PairingQrComponents';

interface LanSyncPanelProps {
  lanConfig: LanDeviceConfig;
  storeName: string;
  connectionState: LanSyncConnectionState;
  lastError: string | null;
  pendingSyncCount?: number;
  lastSyncedAt: string | null;
  nativeHostSupported: boolean;
  nativeHostRunning: boolean;
  nativeHostIp: string | null;
  nativeHostClientsCount: number;
  nativeHostError: string | null;
  connectedDevices: readonly ConnectedLanDevice[];
  onSetNetworkRole: (
    role: LanNetworkRole,
    options?: { hubUrl?: string; port?: number }
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateConfig: (patch: Partial<LanDeviceConfig>) => void;
  onReconnect: () => void;
  onSyncNow: () => Promise<void>;
  onToast: (message: string) => void;
}

const DEVICE_CODE_PRESETS = [
  { code: 'A', label: 'A (Caja)' },
  { code: 'M1', label: 'M1 (Mesero 1)' },
  { code: 'M2', label: 'M2 (Mesero 2)' },
  { code: 'K1', label: 'K1 (Cocina)' },
  { code: 'E1', label: 'E1 (Entrega)' },
] as const;

export function LanSyncPanel({
  lanConfig,
  storeName,
  connectionState,
  lastError,
  pendingSyncCount = 0,
  lastSyncedAt,
  nativeHostSupported,
  nativeHostRunning,
  nativeHostIp,
  nativeHostClientsCount,
  nativeHostError,
  connectedDevices,
  onSetNetworkRole,
  onUpdateConfig,
  onReconnect,
  onSyncNow,
  onToast,
}: LanSyncPanelProps) {
  const { colors } = useAppTheme();

  const currentRole: LanNetworkRole =
    lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE');
  const hostPort = lanConfig.hostPort ?? 8787;

  const [hubUrlInput, setHubUrlInput] = useState(lanConfig.hubUrl);
  const [deviceCodeInput, setDeviceCodeInput] = useState(lanConfig.deviceCode);
  const [deviceNameInput, setDeviceNameInput] = useState(lanConfig.deviceName);
  const [syncing, setSyncing] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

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
    if (nativeHostIp) {
      return `ws://${nativeHostIp}:${hostPort}`;
    }
    return normalizeHubWsUrl(lanConfig.hubUrl);
  }, [nativeHostRunning, nativeHostIp, hostPort, lanConfig.hubUrl]);

  const pairingQrPayload = useMemo(
    () =>
      buildPairingQrPayload({
        hubUrl: shareableHostUrl,
        storeName,
        hostDeviceName: lanConfig.deviceName,
      }),
    [shareableHostUrl, storeName, lanConfig.deviceName]
  );

  const statusMeta = (() => {
    if (currentRole === 'STANDALONE') {
      return {
        label: 'Modo individual (1 equipo + tiquetera directa)',
        dot: colors.primary,
        bg: colors.primarySoft,
        border: colors.primaryBorder,
        fg: colors.primary,
      };
    }
    if (currentRole === 'HOST' && nativeHostRunning) {
      return {
        label: `Anfitrión activo en Wi-Fi (${nativeHostIp ?? 'LAN'}:${hostPort})`,
        dot: colors.success,
        bg: colors.successSoft,
        border: colors.successBorder,
        fg: colors.success,
      };
    }
    switch (connectionState) {
      case 'CONNECTED':
        return {
          label:
            currentRole === 'HOST'
              ? 'Anfitrión conectado y sincronizando'
              : 'Conectado en vivo al Anfitrión local',
          dot: colors.success,
          bg: colors.successSoft,
          border: colors.successBorder,
          fg: colors.success,
        };
      case 'CONNECTING':
        return {
          label: 'Conectando en red Wi-Fi local...',
          dot: colors.warning,
          bg: colors.warningSoft,
          border: colors.warningBorder,
          fg: colors.warning,
        };
      default:
        return {
          label: lastError || 'Sin conexión — operando en modo local offline',
          dot: colors.warning,
          bg: colors.warningSoft,
          border: colors.warningBorder,
          fg: colors.warning,
        };
    }
  })();

  const handleSelectRole = async (nextRole: LanNetworkRole) => {
    if (switchingRole || nextRole === currentRole) return;
    setSwitchingRole(true);
    try {
      const res = await onSetNetworkRole(nextRole, {
        hubUrl: hubUrlInput,
        port: hostPort,
      });
      if (!res.ok) {
        onToast(res.error ?? 'No se pudo cambiar el modo de red.');
      } else if (res.error) {
        onToast(res.error);
      } else if (nextRole === 'STANDALONE') {
        onToast('Modo individual activado (1 solo equipo)');
      } else if (nextRole === 'HOST') {
        onToast('Este dispositivo ahora es el Anfitrión del local');
      } else {
        onToast('Modo Cliente listo · escanea el QR del Anfitrión');
      }
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleSaveIdentityAndAddress = () => {
    const cleanUrl = normalizeHubWsUrl(hubUrlInput);
    const cleanCode = sanitizeDeviceCode(deviceCodeInput);
    const cleanName = deviceNameInput.trim() || 'Terminal POS';
    setHubUrlInput(cleanUrl);
    setDeviceCodeInput(cleanCode);
    setDeviceNameInput(cleanName);
    onUpdateConfig({
      hubUrl: currentRole === 'HOST' && nativeHostRunning ? lanConfig.hubUrl : cleanUrl,
      deviceCode: cleanCode,
      deviceName: cleanName,
    });
    onReconnect();
    onToast(`Guardado (${cleanCode} · ${cleanName})`);
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await onSyncNow();
      onToast('Sincronización completada');
    } catch {
      onToast('No se pudo sincronizar con la red local');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <View style={styles.stack}>
      {/* Adaptable 3-mode Selector */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          ¿Cómo trabajará este dispositivo?
        </Text>
        <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
          1 sola app adaptable: úsala sola en una tablet con tiquetera o enlaza meseros y
          cocina por Wi-Fi local sin computadora.
        </Text>

        <View
          style={[
            styles.statusBanner,
            {
              backgroundColor: statusMeta.bg,
              borderColor: statusMeta.border,
            },
          ]}>
          <View style={[styles.statusDot, { backgroundColor: statusMeta.dot }]} />
          <View style={styles.statusTextCol}>
            <Text style={[styles.statusTitle, { color: statusMeta.fg }]}>
              {statusMeta.label}
            </Text>
            {pendingSyncCount > 0 ? (
              <Text style={[styles.statusSub, { color: statusMeta.fg, fontWeight: '700' }]}>
                {pendingSyncCount}{' '}
                {pendingSyncCount === 1
                  ? 'cambio en cola esperando red'
                  : 'cambios en cola esperando red'}
              </Text>
            ) : null}
            {lastSyncedAt ? (
              <Text style={[styles.statusSub, { color: colors.inkSecondary }]}>
                Última actividad:{' '}
                {new Date(lastSyncedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.rolesStack}>
          {(
            [
              {
                id: 'STANDALONE' as const,
                title: 'Solo este equipo',
                desc: '1 tablet o celular + tiquetera térmica directa (sin sincronizar con otros).',
                icon: Smartphone,
              },
              {
                id: 'HOST' as const,
                title: 'Anfitrión del local (compartir por QR)',
                desc: 'Coordina mesas, comandas e impresora Bluetooth compartida para meseros y cocina.',
                icon: Radio,
              },
              {
                id: 'CLIENT' as const,
                title: 'Unirse a un local existente',
                desc: 'Para celulares de mesero, caja extra o pantalla de cocina (escanea el QR).',
                icon: Wifi,
              },
            ] as const
          ).map((opt) => {
            const active = currentRole === opt.id;
            const Icon = opt.icon;
            return (
              <Pressable
                key={opt.id}
                disabled={switchingRole}
                onPress={() => void handleSelectRole(opt.id)}
                style={[
                  styles.roleCard,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active ? colors.primarySoft : colors.surfaceSubtle,
                  },
                ]}>
                <View
                  style={[
                    styles.roleIconWrap,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                    },
                  ]}>
                  <Icon size={18} color={active ? '#FFFFFF' : colors.inkSecondary} />
                </View>
                <View style={styles.roleBody}>
                  <Text
                    style={[
                      styles.roleTitle,
                      { color: active ? colors.primary : colors.ink },
                    ]}>
                    {opt.title}
                  </Text>
                  <Text style={[styles.roleDesc, { color: colors.inkSecondary }]}>
                    {opt.desc}
                  </Text>
                </View>
                {active ? (
                  <View style={[styles.roleCheck, { backgroundColor: colors.primary }]}>
                    <Check size={12} color="#FFFFFF" strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* HOST QR Pairing Card */}
      {currentRole === 'HOST' ? (
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <PairingQrCard
            payload={pairingQrPayload}
            displayAddress={shareableHostUrl}
            subtitle={
              nativeHostRunning
                ? `Servidor nativo activo en este dispositivo · ${nativeHostClientsCount} conexión(es) activas. Abre la app en tus otros celulares y toca "Escanear QR".`
                : 'Abre la app en tus otros celulares → Red Local → "Unirse a un local" → Escanear QR.'
            }
          />

          {!nativeHostSupported ? (
            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}>
              <Text style={[styles.infoBannerText, { color: colors.warning }]}>
                Estás probando en Expo Go / Web. Al compilar el APK para Play Store, esta
                tablet levantará el servidor Wi-Fi sola sin computadora. Mientras tanto,
                puedes apuntar abajo a un Hub LAN para pruebas.
              </Text>
            </View>
          ) : nativeHostError ? (
            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}>
              <Text style={[styles.infoBannerText, { color: colors.warning }]}>
                {nativeHostError}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* CLIENT Quick QR Scan CTA */}
      {currentRole === 'CLIENT' ? (
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.panelTitle, { color: colors.ink }]}>
            Enlazar con el dispositivo Anfitrión
          </Text>
          <Pressable
            onPress={() => setScannerOpen(true)}
            style={({ pressed }) => [
              styles.scanQrBtn,
              { backgroundColor: colors.primary },
              pressed && { opacity: 0.88 },
            ]}>
            <QrCode size={18} color="#FFFFFF" />
            <Text style={styles.scanQrBtnText}>Escanear QR del Anfitrión</Text>
          </Pressable>
          <Text style={[styles.hint, { color: colors.inkMuted }]}>
            Asegúrate de estar en el mismo Wi-Fi del local que la tablet Anfitrión.
          </Text>
        </View>
      ) : null}

      {/* Live Connected Devices */}
      {currentRole !== 'STANDALONE' ? (
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.connectedHeader}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              Dispositivos vistos en red ({connectedDevices.length})
            </Text>
            <Pressable
              disabled={syncing}
              onPress={() => void handleManualSync()}
              style={[
                styles.miniSyncBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <RefreshCw size={13} color={colors.primary} />
              <Text style={[styles.miniSyncText, { color: colors.primary }]}>
                {syncing ? 'Sincronizando...' : 'Actualizar'}
              </Text>
            </Pressable>
          </View>

          {connectedDevices.length === 0 ? (
            <Text style={[styles.hint, { color: colors.inkMuted }]}>
              Aquí aparecerán en vivo los celulares de mesero, cajas y pantallas de cocina
              cuando se conecten al mismo Wi-Fi.
            </Text>
          ) : (
            <View style={styles.devicesList}>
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
                    style={[styles.deviceDot, { backgroundColor: colors.success }]}
                  />
                  <View style={styles.deviceInfo}>
                    <Text style={[styles.deviceName, { color: colors.ink }]}>
                      {dev.deviceCode} · {dev.deviceName}
                    </Text>
                    <Text style={[styles.deviceMeta, { color: colors.inkSecondary }]}>
                      {formatDeviceRoleLabel(dev.role)} · Visto{' '}
                      {new Date(dev.lastSeenAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {/* Terminal Identity & Manual Hub Address */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Identidad de este equipo
        </Text>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Código de terminal (prefijo de folios, ej. A-001, M1-001)
          </Text>
          <View style={styles.presetsRow}>
            {DEVICE_CODE_PRESETS.map((preset) => {
              const active = sanitizeDeviceCode(deviceCodeInput) === preset.code;
              return (
                <Pressable
                  key={preset.code}
                  onPress={() => setDeviceCodeInput(preset.code)}
                  style={[
                    styles.presetPill,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primary
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.presetPillText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={deviceCodeInput}
            onChangeText={(txt) =>
              setDeviceCodeInput(txt.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
            }
            placeholder="A"
            placeholderTextColor={colors.inkMuted}
            maxLength={6}
            style={[
              styles.input,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Nombre de este dispositivo
          </Text>
          <TextInput
            value={deviceNameInput}
            onChangeText={setDeviceNameInput}
            placeholder="Ej. Tablet Caja Principal"
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
        </View>

        {currentRole === 'CLIENT' || (currentRole === 'HOST' && !nativeHostRunning) ? (
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              IP / Dirección manual del Anfitrión
            </Text>
            <TextInput
              value={hubUrlInput}
              onChangeText={setHubUrlInput}
              placeholder="Ej. 192.168.1.50 o ws://192.168.1.50:8787"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                { borderColor: colors.borderStrong, color: colors.ink },
              ]}
            />
          </View>
        ) : null}

        <Pressable
          onPress={handleSaveIdentityAndAddress}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Check size={15} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Guardar cambios</Text>
        </Pressable>
      </View>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onPaired={(data) => {
          setHubUrlInput(data.hubUrl);
          void onSetNetworkRole('CLIENT', { hubUrl: data.hubUrl }).then(() => {
            onToast(
              data.hostDeviceName
                ? `Conectado a ${data.hostDeviceName} (${data.hubUrl})`
                : `Conectado a ${data.hubUrl}`
            );
          });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  statusTextCol: {
    flex: 1,
    gap: 2,
  },
  statusTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  statusSub: {
    fontSize: 11.5,
  },
  rolesStack: {
    gap: 8,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
  },
  roleIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleBody: {
    flex: 1,
    gap: 2,
  },
  roleTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  roleDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  roleCheck: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBanner: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  infoBannerText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  scanQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  scanQrBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  connectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  miniSyncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniSyncText: {
    fontSize: 12,
    fontWeight: '700',
  },
  devicesList: {
    gap: 8,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  deviceDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  deviceInfo: {
    flex: 1,
    gap: 2,
  },
  deviceName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  deviceMeta: {
    fontSize: 12,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetPill: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
