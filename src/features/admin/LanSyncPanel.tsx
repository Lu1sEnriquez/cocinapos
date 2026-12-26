import {
  Check,
  CheckCircle2,
  Pencil,
  QrCode,
  Radio,
  RefreshCw,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatHubDisplayAddress,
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
  onWaitForConnection?: (
    timeoutMs?: number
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
  onWaitForConnection,
  onUpdateConfig,
  onReconnect,
  onSyncNow,
  onToast,
}: LanSyncPanelProps) {
  const { colors } = useAppTheme();

  const currentRole: LanNetworkRole =
    lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE');
  const hostPort = lanConfig.hostPort ?? 8787;

  const configuredHubDisplay = useMemo(
    () => formatHubDisplayAddress(lanConfig.hubUrl ?? '', hostPort),
    [lanConfig.hubUrl, hostPort]
  );

  const isConfiguredLocalhost = useMemo(() => {
    const lower = configuredHubDisplay.toLowerCase();
    return (
      !lower ||
      lower === 'localhost' ||
      lower.startsWith('localhost:') ||
      lower === '127.0.0.1' ||
      lower.startsWith('127.0.0.1:') ||
      lower === '0.0.0.0' ||
      lower.startsWith('0.0.0.0:')
    );
  }, [configuredHubDisplay]);

  const [hubUrlInput, setHubUrlInput] = useState(() => {
    const display = formatHubDisplayAddress(lanConfig.hubUrl ?? '', hostPort);
    const lower = display.toLowerCase();
    if (
      !display ||
      lower === 'localhost' ||
      lower.startsWith('localhost:') ||
      lower === '127.0.0.1' ||
      lower.startsWith('127.0.0.1:')
    ) {
      return '';
    }
    return display;
  });
  const [deviceCodeInput, setDeviceCodeInput] = useState(lanConfig.deviceCode);
  const [deviceNameInput, setDeviceNameInput] = useState(lanConfig.deviceName);
  const [syncing, setSyncing] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState(false);

  const localIpDisplay = useMemo(() => {
    if (nativeHostIp && nativeHostIp.trim().length > 0) {
      return formatHubDisplayAddress(nativeHostIp.trim(), hostPort);
    }
    if (currentRole === 'HOST' && !isConfiguredLocalhost) {
      return configuredHubDisplay;
    }
    return null;
  }, [nativeHostIp, hostPort, currentRole, isConfiguredLocalhost, configuredHubDisplay]);

  const roleBadgeLabel =
    currentRole === 'HOST'
      ? 'Anfitrión'
      : currentRole === 'CLIENT'
        ? 'Cliente'
        : 'Individual';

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

  const shareableHostMeta = useMemo(() => {
    const displayAddress = formatHubDisplayAddress(shareableHostUrl, 8787);
    const match = shareableHostUrl.match(/^(?:wss?|https?):\/\/([^/:]+)(?::(\d+))?/i);
    const host = match?.[1] ?? '';
    const port = match?.[2] ?? String(hostPort);
    const isLocalhost =
      !host ||
      host.toLowerCase() === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0';
    return {
      host,
      port,
      isLocalhost,
      displayAddress,
    };
  }, [shareableHostUrl, hostPort]);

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
    if (currentRole === 'HOST' && shareableHostMeta.isLocalhost) {
      return {
        label: 'Anfitrión en espera de IP local (localhost no conecta otros equipos)',
        dot: colors.warning,
        bg: colors.warningSoft,
        border: colors.warningBorder,
        fg: colors.warning,
      };
    }
    if (currentRole === 'HOST' && nativeHostRunning) {
      return {
        label: `Anfitrión activo en Wi-Fi · IP ${nativeHostIp ?? 'LAN'}`,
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
              : !isConfiguredLocalhost
                ? `Conectado al Anfitrión · IP ${configuredHubDisplay}`
                : 'Conectado en vivo al Anfitrión local',
          dot: colors.success,
          bg: colors.successSoft,
          border: colors.successBorder,
          fg: colors.success,
        };
      case 'CONNECTING':
        return {
          label:
            currentRole === 'CLIENT' && !isConfiguredLocalhost
              ? `Conectando con ${configuredHubDisplay}...`
              : 'Conectando en red Wi-Fi local...',
          dot: colors.warning,
          bg: colors.warningSoft,
          border: colors.warningBorder,
          fg: colors.warning,
        };
      default:
        return {
          label:
            currentRole === 'CLIENT' && !isConfiguredLocalhost
              ? `Sin conexión con ${configuredHubDisplay} — operando en modo local`
              : lastError || 'Sin conexión — operando en modo local offline',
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

  const handleSaveIdentity = () => {
    const cleanCode = sanitizeDeviceCode(deviceCodeInput);
    const cleanName = deviceNameInput.trim() || 'Terminal POS';
    setDeviceCodeInput(cleanCode);
    setDeviceNameInput(cleanName);
    onUpdateConfig({
      deviceCode: cleanCode,
      deviceName: cleanName,
    });
    onReconnect();
    setEditingIdentity(false);
    onToast(`Identidad actualizada (${cleanCode} · ${cleanName})`);
  };

  const handleSaveManualAddress = () => {
    const trimmed = hubUrlInput.trim();
    if (!trimmed) {
      onToast('Escribe la IP del equipo Anfitrión (ej. 192.168.1.50).');
      return;
    }
    const cleanUrl = normalizeHubWsUrl(trimmed);
    const displayIp = formatHubDisplayAddress(cleanUrl, 8787);
    setHubUrlInput(displayIp);
    onUpdateConfig({
      hubUrl: cleanUrl,
    });
    onReconnect();
    onToast(`Conectando a ${displayIp}`);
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
      {/* Compact Device Identity & IP Header Card (Editable on demand) */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.identityHeaderRow}>
          <View
            style={[
              styles.identityIconWrap,
              { backgroundColor: colors.primarySoft },
            ]}>
            {currentRole === 'HOST' ? (
              <Radio size={18} color={colors.primary} />
            ) : currentRole === 'CLIENT' ? (
              <Wifi size={18} color={colors.primary} />
            ) : (
              <Smartphone size={18} color={colors.primary} />
            )}
          </View>

          <View style={styles.identityInfoCol}>
            <Text
              style={[styles.identityTitle, { color: colors.ink }]}
              numberOfLines={1}>
              {lanConfig.deviceCode} · {lanConfig.deviceName}
            </Text>
            <View style={styles.identityMetaRow}>
              <Text style={[styles.identityMeta, { color: colors.inkSecondary }]}>
                {roleBadgeLabel}
              </Text>
              <Text style={[styles.identityMetaDot, { color: colors.inkMuted }]}>
                ·
              </Text>
              <Text
                style={[
                  styles.identityIpText,
                  { color: localIpDisplay ? colors.primary : colors.inkMuted },
                ]}
                numberOfLines={1}>
                {localIpDisplay
                  ? `IP: ${localIpDisplay}`
                  : 'IP disponible en APK / red local'}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editingIdentity ? 'Cerrar edición' : 'Editar identidad'}
            onPress={() => {
              if (!editingIdentity) {
                setDeviceCodeInput(lanConfig.deviceCode);
                setDeviceNameInput(lanConfig.deviceName);
              }
              setEditingIdentity((prev) => !prev);
            }}
            style={[
              styles.identityEditBtn,
              {
                borderColor: editingIdentity
                  ? colors.borderStrong
                  : colors.primaryBorder,
                backgroundColor: editingIdentity
                  ? colors.surfaceSubtle
                  : colors.primarySoft,
              },
            ]}>
            {editingIdentity ? (
              <X size={15} color={colors.inkSecondary} />
            ) : (
              <Pencil size={13} color={colors.primary} />
            )}
            <Text
              style={[
                styles.identityEditText,
                { color: editingIdentity ? colors.inkSecondary : colors.primary },
              ]}>
              {editingIdentity ? 'Cerrar' : 'Editar'}
            </Text>
          </Pressable>
        </View>

        {editingIdentity ? (
          <View
            style={[
              styles.identityForm,
              { borderTopColor: colors.border },
            ]}>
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
                  setDeviceCodeInput(
                    txt.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
                  )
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

            <Pressable
              onPress={handleSaveIdentity}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
              <Check size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Guardar identidad</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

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
          {shareableHostMeta.isLocalhost ? (
            <View style={styles.field}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Código QR pendiente de IP local
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                El valor interno actual apunta a <Text style={{ fontWeight: '800' }}>localhost</Text>{' '}
                (solo este equipo) y no sirve para que otros celulares se conecten.
                Ingresa abajo la IP Wi-Fi del Hub LAN (ej. 192.168.1.50) o ejecuta el APK
                instalado en la tablet Anfitrión para mostrar el QR real.
              </Text>
            </View>
          ) : (
            <PairingQrCard
              payload={pairingQrPayload}
              displayAddress={shareableHostMeta.displayAddress}
              subtitle={
                nativeHostRunning
                  ? `Servidor nativo activo · ${nativeHostClientsCount} conexión(es) activas. Escanea este QR o escribe solo la IP en tus otros celulares (puerto ${shareableHostMeta.port} automático).`
                  : `Escanea este QR o escribe solo la IP en tus otros celulares (puerto ${shareableHostMeta.port} automático).`
              }
            />
          )}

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

      {/* CLIENT Quick QR Scan + Direct IP (port 8787 optional) */}
      {currentRole === 'CLIENT' ? (
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.panelTitle, { color: colors.ink }]}>
            Enlazar con el dispositivo Anfitrión
          </Text>

          {!isConfiguredLocalhost ? (
            <View
              style={[
                styles.clientLinkBadge,
                {
                  backgroundColor:
                    connectionState === 'CONNECTED'
                      ? colors.successSoft
                      : colors.surfaceSubtle,
                  borderColor:
                    connectionState === 'CONNECTED'
                      ? colors.successBorder
                      : colors.borderStrong,
                },
              ]}>
              {connectionState === 'CONNECTED' ? (
                <CheckCircle2 size={17} color={colors.success} />
              ) : (
                <Wifi size={16} color={colors.warning} />
              )}
              <Text
                style={[
                  styles.clientLinkBadgeText,
                  {
                    color:
                      connectionState === 'CONNECTED'
                        ? colors.success
                        : colors.ink,
                  },
                ]}>
                {connectionState === 'CONNECTED'
                  ? `Conectado al Anfitrión · IP ${configuredHubDisplay}`
                  : `IP configurada: ${configuredHubDisplay}`}
              </Text>
            </View>
          ) : null}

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

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              O escribe solo la IP del Anfitrión
            </Text>
            <View style={styles.ipConnectRow}>
              <TextInput
                value={hubUrlInput}
                onChangeText={setHubUrlInput}
                placeholder="Ej. 192.168.1.50"
                placeholderTextColor={colors.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={handleSaveManualAddress}
                style={[
                  styles.input,
                  styles.ipInputFlex,
                  { borderColor: colors.borderStrong, color: colors.ink },
                ]}
              />
              <Pressable
                onPress={handleSaveManualAddress}
                style={[styles.ipConnectBtn, { backgroundColor: colors.primary }]}>
                <Check size={15} color="#FFFFFF" />
                <Text style={styles.ipConnectBtnText}>Conectar</Text>
              </Pressable>
            </View>
            <Text style={[styles.hint, { color: colors.inkMuted }]}>
              Puedes omitir el puerto: se usa {hostPort} en automático. Ambos equipos deben
              estar en el mismo Wi-Fi.
            </Text>
          </View>
        </View>
      ) : null}

      {/* Live Connected Devices */}
      {currentRole !== 'STANDALONE' ? (() => {
        const isSelfOnline =
          (currentRole === 'HOST' &&
            (nativeHostRunning || !shareableHostMeta.isLocalhost)) ||
          connectionState === 'CONNECTED';
        const onlineCount = isSelfOnline
          ? 1 + connectedDevices.length
          : connectedDevices.length;
        return (
          <View
            style={[
              styles.panel,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.connectedHeader}>
              <Text
                style={[styles.panelTitle, styles.connectedTitle, { color: colors.ink }]}
                numberOfLines={2}>
                Equipos sincronizados ({onlineCount} en línea)
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Actualizar dispositivos"
                disabled={syncing}
                onPress={() => void handleManualSync()}
                hitSlop={6}
                style={[
                  styles.miniSyncBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    opacity: syncing ? 0.65 : 1,
                  },
                ]}>
                {syncing ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <RefreshCw size={16} color={colors.primary} />
                )}
              </Pressable>
            </View>

            <View style={styles.devicesList}>
              {/* Always show "This device (You)" row first */}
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
                    styles.deviceDot,
                    {
                      backgroundColor: isSelfOnline
                        ? colors.success
                        : colors.warning,
                    },
                  ]}
                />
                <View style={styles.deviceInfo}>
                  <View style={styles.deviceTitleRow}>
                    <Text
                      style={[styles.deviceName, { color: colors.ink }]}
                      numberOfLines={1}>
                      {lanConfig.deviceCode} · {lanConfig.deviceName}
                    </Text>
                    <View
                      style={[
                        styles.selfBadge,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Text style={styles.selfBadgeText}>Tú</Text>
                    </View>
                  </View>
                  <View style={styles.deviceMetaRow}>
                    <View
                      style={[
                        styles.deviceRoleBadge,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.primaryBorder,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.deviceRoleBadgeText,
                          { color: colors.primary },
                        ]}>
                        {roleBadgeLabel}
                      </Text>
                    </View>
                    <Text
                      style={[styles.deviceMeta, { color: colors.inkSecondary }]}
                      numberOfLines={1}>
                      {localIpDisplay
                        ? `IP: ${localIpDisplay}`
                        : 'Este equipo'}
                    </Text>
                  </View>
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
                    style={[styles.deviceDot, { backgroundColor: colors.success }]}
                  />
                  <View style={styles.deviceInfo}>
                    <View style={styles.deviceTitleRow}>
                      <Text
                        style={[styles.deviceName, { color: colors.ink }]}
                        numberOfLines={1}>
                        {dev.deviceCode} · {dev.deviceName}
                      </Text>
                      <View
                        style={[
                          styles.deviceRoleBadge,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.borderStrong,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.deviceRoleBadgeText,
                            { color: colors.inkSecondary },
                          ]}>
                          {formatDeviceRoleLabel(dev.role)}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[styles.deviceMeta, { color: colors.inkSecondary }]}
                      numberOfLines={1}>
                      {dev.ipAddress ? `IP: ${dev.ipAddress} · ` : ''}
                      Visto{' '}
                      {new Date(dev.lastSeenAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              ))}

              {connectedDevices.length === 0 ? (
                <Text style={[styles.hint, { color: colors.inkMuted }]}>
                  Aquí aparecerán en vivo los celulares de mesero, cajas y
                  pantallas de cocina cuando se conecten al mismo Wi-Fi.
                </Text>
              ) : null}
            </View>
          </View>
        );
      })() : null}

      {/* Optional manual hub address when hosting without native server (e.g. Expo Go / Web) */}
      {currentRole === 'HOST' && !nativeHostRunning ? (
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              IP / Dirección manual del Hub LAN (opcional en pruebas)
            </Text>
            <View style={styles.ipConnectRow}>
              <TextInput
                value={hubUrlInput}
                onChangeText={setHubUrlInput}
                placeholder="Ej. 192.168.1.50"
                placeholderTextColor={colors.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={handleSaveManualAddress}
                style={[
                  styles.input,
                  styles.ipInputFlex,
                  { borderColor: colors.borderStrong, color: colors.ink },
                ]}
              />
              <Pressable
                onPress={handleSaveManualAddress}
                style={[styles.ipConnectBtn, { backgroundColor: colors.primary }]}>
                <Check size={15} color="#FFFFFF" />
                <Text style={styles.ipConnectBtnText}>Guardar</Text>
              </Pressable>
            </View>
            <Text style={[styles.hint, { color: colors.inkMuted }]}>
              Puedes omitir el puerto: se usa {hostPort} en automático.
            </Text>
          </View>
        </View>
      ) : null}

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onPaired={async (data) => {
          const bareIp = formatHubDisplayAddress(data.hubUrl, 8787);
          setHubUrlInput(bareIp);
          const roleRes = await onSetNetworkRole('CLIENT', {
            hubUrl: data.hubUrl,
          });
          if (!roleRes.ok) {
            return {
              ok: false,
              error:
                roleRes.error ??
                `No se pudo configurar la conexión hacia ${bareIp}.`,
            };
          }
          const connRes = onWaitForConnection
            ? await onWaitForConnection(5500)
            : { ok: true };
          if (!connRes.ok) {
            return {
              ok: false,
              error: `No se pudo conectar a ${bareIp}. Verifica que el Anfitrión esté activo y en el mismo Wi-Fi.`,
            };
          }
          const hostLabel =
            data.hostDeviceName || data.storeName || 'Anfitrión local';
          onToast(`Sincronizado con ${hostLabel} · IP ${bareIp}`);
          return { ok: true, hostLabel };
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
  clientLinkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  clientLinkBadgeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  connectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  connectedTitle: {
    flex: 1,
    minWidth: 0,
  },
  miniSyncBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 10,
    flexShrink: 0,
  },
  identityHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  identityIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  identityInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  identityTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  identityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  identityMeta: {
    fontSize: 12,
    fontWeight: '700',
  },
  identityMetaDot: {
    fontSize: 12,
  },
  identityIpText: {
    fontSize: 12,
    fontWeight: '700',
  },
  identityEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  identityEditText: {
    fontSize: 12,
    fontWeight: '800',
  },
  identityForm: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 12,
  },
  ipConnectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ipInputFlex: {
    flex: 1,
    minWidth: 0,
  },
  ipConnectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 10,
    flexShrink: 0,
  },
  ipConnectBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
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
    minWidth: 0,
    gap: 4,
  },
  deviceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  deviceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  deviceName: {
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  selfBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  selfBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  deviceRoleBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  deviceRoleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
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
