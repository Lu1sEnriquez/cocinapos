import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudDownload,
  Database,
  Download,
  FileUp,
  Lock,
  Pencil,
  QrCode,
  Radio,
  RefreshCw,
  Share2,
  ShieldAlert,
  Smartphone,
  Trash2,
  Unlock,
  Upload,
  Wifi,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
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
import { showAppAlert } from '@/ui/AppAlertHost';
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
  canManageBackup?: boolean;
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
  onExportBackup?: () => {
    json: string;
    filename: string;
    ordersCount: number;
    productsCount: number;
    sizeKb: number;
  } | null;
  onImportBackup?: (
    rawJson: string
  ) => Promise<{ ok: boolean; error?: string; summary?: string }>;
  onUnlinkAndWipeClient?: () => Promise<{ ok: boolean; error?: string }>;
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
  canManageBackup = false,
  onSetNetworkRole,
  onWaitForConnection,
  onUpdateConfig,
  onReconnect,
  onSyncNow,
  onExportBackup,
  onImportBackup,
  onUnlinkAndWipeClient,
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
  const [downloadingSnapshot, setDownloadingSnapshot] = useState(false);
  const [exportPreview, setExportPreview] = useState<{
    json: string;
    filename: string;
    ordersCount: number;
    productsCount: number;
    sizeKb: number;
  } | null>(null);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreJsonInput, setRestoreJsonInput] = useState('');
  const [restoreConfirmed, setRestoreConfirmed] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [connectionConfigUnlocked, setConnectionConfigUnlocked] = useState(false);
  const [hostQrModalOpen, setHostQrModalOpen] = useState(false);
  const [unlinkingClient, setUnlinkingClient] = useState(false);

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

  const isConnectedLocked =
    (currentRole === 'CLIENT' && connectionState === 'CONNECTED') ||
    (currentRole === 'HOST' && (nativeHostRunning || !shareableHostMeta.isLocalhost));
  const showConnectionControls = !isConnectedLocked || connectionConfigUnlocked;

  const handleRequestUnlockConnection = () => {
    showAppAlert({
      title: '¿Cambiar conexión o rol de red?',
      message:
        currentRole === 'HOST'
          ? 'Este equipo está funcionando como Anfitrión. Cambiar su rol desconectará a los meseros y pantallas de cocina enlazadas.'
          : `Este equipo ya está conectado a ${storeName}. ¿Quieres desbloquear el selector de rol, el escáner QR y la IP para reconfigurarlo?`,
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desbloquear',
          style: 'destructive',
          onPress: () => setConnectionConfigUnlocked(true),
        },
      ],
    });
  };

  const handleRequestUnlinkAndWipe = () => {
    if (!onUnlinkAndWipeClient || unlinkingClient) return;
    showAppAlert({
      title: 'Desvincular y borrar datos del equipo',
      message:
        'Este dispositivo se desconectará del local y se eliminarán los pedidos, clientes, catálogo y PINs locales para que no queden datos del negocio en este teléfono. ¿Continuar?',
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desvincular y borrar',
          style: 'destructive',
          onPress: () => {
            setUnlinkingClient(true);
            void onUnlinkAndWipeClient()
              .then((res) => {
                if (!res.ok) {
                  onToast(res.error ?? 'No se pudo desvincular el equipo.');
                } else {
                  setConnectionConfigUnlocked(false);
                  onToast('Equipo desvinculado y datos locales eliminados.');
                }
              })
              .finally(() => setUnlinkingClient(false));
          },
        },
      ],
    });
  };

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
        setConnectionConfigUnlocked(false);
        onToast('Modo individual activado (1 solo equipo)');
      } else if (nextRole === 'HOST') {
        setConnectionConfigUnlocked(false);
        onToast('Este dispositivo ahora es el Anfitrión del local');
      } else {
        setConnectionConfigUnlocked(true);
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
    setConnectionConfigUnlocked(false);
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

  const handleDownloadHostSnapshot = async () => {
    if (downloadingSnapshot) return;
    setDownloadingSnapshot(true);
    try {
      await onSyncNow();
      onToast('Base completa descargada del Anfitrión');
    } catch {
      onToast('No se pudo descargar la base del Anfitrión. Verifica el Wi-Fi.');
    } finally {
      setDownloadingSnapshot(false);
    }
  };

  const handleExportBackup = async () => {
    if (!onExportBackup) return;
    const exported = onExportBackup();
    if (!exported) {
      onToast('No hay datos cargados para respaldar.');
      return;
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([exported.json], {
          type: 'application/json;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = exported.filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
        onToast(
          `Respaldo descargado: ${exported.filename} (${exported.sizeKb} KB)`
        );
        return;
      } catch {
        setExportPreview(exported);
        return;
      }
    }

    setExportPreview(exported);
    try {
      await Share.share({
        title: exported.filename,
        message: exported.json,
      });
    } catch {
      // Preview/copy modal remains open as clean fallback
    }
  };

  const handlePickBackupFileWeb = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        setRestoreJsonInput(text);
        setRestoreError(null);
        onToast(`Archivo cargado: ${file.name}`);
      };
      reader.onerror = () => {
        setRestoreError('No se pudo leer el archivo seleccionado.');
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleConfirmRestore = async () => {
    if (!onImportBackup || restoring) return;
    if (!restoreJsonInput.trim()) {
      setRestoreError('Pega o selecciona un respaldo JSON antes de restaurar.');
      return;
    }
    if (!restoreConfirmed) {
      setRestoreError(
        'Confirma la casilla de advertencia para reemplazar los datos locales.'
      );
      return;
    }
    setRestoring(true);
    setRestoreError(null);
    try {
      const result = await onImportBackup(restoreJsonInput);
      if (!result.ok) {
        setRestoreError(result.error ?? 'No se pudo restaurar el respaldo.');
        return;
      }
      setRestoreModalOpen(false);
      setRestoreJsonInput('');
      setRestoreConfirmed(false);
      onToast(result.summary ?? 'Respaldo restaurado correctamente');
    } finally {
      setRestoring(false);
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

      {/* Connection Status + Locked / Adaptable 3-mode Selector */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.connectedHeader}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              {showConnectionControls
                ? '¿Cómo trabajará este dispositivo?'
                : 'Conexión de red local'}
            </Text>
            <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
              {showConnectionControls
                ? '1 sola app adaptable: úsala sola en una tablet con tiquetera o enlaza meseros y cocina por Wi-Fi local sin computadora.'
                : 'Configuración protegida mientras el equipo está enlazado para evitar desconexiones accidentales.'}
            </Text>
          </View>
          {isConnectedLocked ? (
            <View
              style={[
                styles.lockStatusPill,
                {
                  backgroundColor: showConnectionControls
                    ? colors.warningSoft
                    : colors.successSoft,
                  borderColor: showConnectionControls
                    ? colors.warningBorder
                    : colors.successBorder,
                },
              ]}>
              {showConnectionControls ? (
                <Unlock size={13} color={colors.warning} />
              ) : (
                <Lock size={13} color={colors.success} />
              )}
              <Text
                style={[
                  styles.lockStatusPillText,
                  {
                    color: showConnectionControls
                      ? colors.warning
                      : colors.success,
                  },
                ]}>
                {showConnectionControls ? 'Editable' : 'Bloqueado'}
              </Text>
            </View>
          ) : null}
        </View>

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

        {!showConnectionControls ? (
          <View style={styles.lockedActionsRow}>
            {currentRole === 'HOST' && !shareableHostMeta.isLocalhost ? (
              <Pressable
                onPress={() => setHostQrModalOpen(true)}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { flex: 1, backgroundColor: colors.primary },
                  pressed && { opacity: 0.88 },
                ]}>
                <QrCode size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  Vincular otro equipo (QR)
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleRequestUnlockConnection}
              style={({ pressed }) => [
                styles.unlockBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
                pressed && { opacity: 0.85 },
              ]}>
              <Unlock size={15} color={colors.inkSecondary} />
              <Text style={[styles.unlockBtnText, { color: colors.ink }]}>
                Cambiar rol o conexión
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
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

            {isConnectedLocked ? (
              <Pressable
                onPress={() => setConnectionConfigUnlocked(false)}
                style={[
                  styles.unlockBtn,
                  {
                    borderColor: colors.primaryBorder,
                    backgroundColor: colors.primarySoft,
                  },
                ]}>
                <Lock size={15} color={colors.primary} />
                <Text style={[styles.unlockBtnText, { color: colors.primary }]}>
                  Listo · Volver a bloquear configuración
                </Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>

      {/* HOST QR Pairing Card (shown inline only when unlocked or localhost warning) */}
      {currentRole === 'HOST' && (showConnectionControls || shareableHostMeta.isLocalhost) ? (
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

      {/* CLIENT Quick QR Scan + Direct IP (hidden once connected unless unlocked) */}
      {currentRole === 'CLIENT' && showConnectionControls ? (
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
      {currentRole === 'HOST' && !nativeHostRunning && showConnectionControls ? (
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

      {/* Local Database Backup / Restore (HOST / STANDALONE + OWNER/MANAGER ONLY) or Client Sync/Wipe */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.backupHeaderRow}>
          <View
            style={[
              styles.identityIconWrap,
              { backgroundColor: colors.primarySoft },
            ]}>
            <Database size={18} color={colors.primary} />
          </View>
          <View style={styles.identityInfoCol}>
            <Text style={[styles.panelTitle, { color: colors.ink }]}>
              {currentRole === 'CLIENT'
                ? 'Datos sincronizados del equipo'
                : 'Respaldo y datos locales'}
            </Text>
            <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
              {currentRole === 'CLIENT'
                ? 'Por seguridad, exportar o restaurar la base completa solo está permitido desde el equipo Anfitrión.'
                : 'Guarda una copia completa de tu menú, pedidos, clientes, turnos e impresoras, o restaura un respaldo en otro equipo.'}
            </Text>
          </View>
        </View>

        {currentRole === 'CLIENT' ? (
          <View style={{ gap: 10 }}>
            <Pressable
              disabled={downloadingSnapshot}
              onPress={() => void handleDownloadHostSnapshot()}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: downloadingSnapshot ? 0.65 : 1,
                },
                pressed && { opacity: 0.88 },
              ]}>
              {downloadingSnapshot ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <CloudDownload size={16} color="#FFFFFF" />
              )}
              <Text style={styles.primaryBtnText}>
                {downloadingSnapshot
                  ? 'Actualizando catálogo y mesas...'
                  : 'Actualizar datos desde el Anfitrión'}
              </Text>
            </Pressable>

            {onUnlinkAndWipeClient ? (
              <Pressable
                disabled={unlinkingClient}
                onPress={handleRequestUnlinkAndWipe}
                style={({ pressed }) => [
                  styles.backupActionBtn,
                  {
                    borderColor: colors.dangerBorder,
                    backgroundColor: colors.dangerSoft,
                    opacity: unlinkingClient ? 0.6 : 1,
                  },
                  pressed && { opacity: 0.85 },
                ]}>
                {unlinkingClient ? (
                  <ActivityIndicator size="small" color={colors.danger} />
                ) : (
                  <Trash2 size={16} color={colors.danger} />
                )}
                <Text style={[styles.backupActionText, { color: colors.danger }]}>
                  {unlinkingClient
                    ? 'Desvinculando y limpiando...'
                    : 'Desvincular y borrar datos de este equipo'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : canManageBackup ? (
          <View style={styles.backupButtonsRow}>
            {onExportBackup ? (
              <Pressable
                onPress={() => void handleExportBackup()}
                style={({ pressed }) => [
                  styles.backupActionBtn,
                  {
                    borderColor: colors.primaryBorder,
                    backgroundColor: colors.primarySoft,
                  },
                  pressed && { opacity: 0.85 },
                ]}>
                <Download size={16} color={colors.primary} />
                <Text style={[styles.backupActionText, { color: colors.primary }]}>
                  Exportar respaldo (JSON)
                </Text>
              </Pressable>
            ) : null}

            {onImportBackup ? (
              <Pressable
                onPress={() => {
                  setRestoreError(null);
                  setRestoreConfirmed(false);
                  setRestoreModalOpen(true);
                }}
                style={({ pressed }) => [
                  styles.backupActionBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                  pressed && { opacity: 0.85 },
                ]}>
                <Upload size={16} color={colors.ink} />
                <Text style={[styles.backupActionText, { color: colors.ink }]}>
                  Restaurar desde respaldo
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View
            style={[
              styles.warningBox,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}>
            <ShieldAlert size={16} color={colors.warning} />
            <View style={styles.warningTextCol}>
              <Text style={[styles.warningTitle, { color: colors.warning }]}>
                Respaldo restringido a Dueño o Gerente
              </Text>
              <Text style={[styles.warningSub, { color: colors.inkSecondary }]}>
                Inicia sesión con un PIN de Dueño o Gerente en el equipo
                Anfitrión para exportar o restaurar la base de datos.
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Host Pairing QR Modal (keeps connected HOST screen uncluttered) */}
      <Modal
        visible={hostQrModalOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setHostQrModalOpen(false)}>
        <ModalSafeAreaView
          style={[styles.backupModalScreen, { backgroundColor: colors.canvas }]}>
          <View style={[styles.backupModalHeader, { backgroundColor: colors.primary }]}>
            <Pressable
              onPress={() => setHostQrModalOpen(false)}
              style={styles.backupModalCloseBtn}
              hitSlop={8}>
              <X size={20} color="#FFFFFF" />
            </Pressable>
            <View style={styles.backupModalHeaderTextCol}>
              <Text style={styles.backupModalHeaderTitle}>
                Vincular otro dispositivo
              </Text>
              <Text style={styles.backupModalHeaderSub}>
                Escanea desde el celular de mesero o pantalla de cocina
              </Text>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.backupModalContent}>
            <PairingQrCard
              payload={pairingQrPayload}
              displayAddress={shareableHostMeta.displayAddress}
              subtitle={
                nativeHostRunning
                  ? `Servidor nativo activo · ${nativeHostClientsCount} conexión(es) activas. Escanea este QR o escribe solo la IP en el otro equipo.`
                  : 'Escanea este QR o escribe solo la IP en tus otros celulares.'
              }
            />
          </ScrollView>
        </ModalSafeAreaView>
      </Modal>

      {/* Export Preview / Copy Fallback Modal (Native + fallback) */}
      <Modal
        visible={exportPreview !== null}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setExportPreview(null)}>
        <ModalSafeAreaView
          style={[styles.backupModalScreen, { backgroundColor: colors.canvas }]}>
          <View style={[styles.backupModalHeader, { backgroundColor: colors.primary }]}>
            <Pressable
              onPress={() => setExportPreview(null)}
              style={styles.backupModalCloseBtn}
              hitSlop={8}>
              <X size={20} color="#FFFFFF" />
            </Pressable>
            <View style={styles.backupModalHeaderTextCol}>
              <Text style={styles.backupModalHeaderTitle}>Respaldo listo</Text>
              <Text style={styles.backupModalHeaderSub}>
                {exportPreview
                  ? `${exportPreview.filename} · ${exportPreview.productsCount} artículos · ${exportPreview.ordersCount} pedidos · ${exportPreview.sizeKb} KB`
                  : ''}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.backupModalContent}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Comparte este respaldo por WhatsApp, correo o Google Drive, o
                mantén presionado el cuadro de texto para copiar todo el JSON.
              </Text>

              {exportPreview ? (
                <Pressable
                  onPress={async () => {
                    try {
                      await Share.share({
                        title: exportPreview.filename,
                        message: exportPreview.json,
                      });
                    } catch {
                      onToast('No se pudo abrir el menú de compartir.');
                    }
                  }}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                  <Share2 size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Compartir respaldo</Text>
                </Pressable>
              ) : null}

              <TextInput
                value={exportPreview?.json ?? ''}
                editable={false}
                multiline
                selectTextOnFocus
                style={[
                  styles.backupJsonArea,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />

              <Pressable
                onPress={() => setExportPreview(null)}
                style={[
                  styles.backupSecondaryBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Text style={[styles.backupActionText, { color: colors.ink }]}>
                  Cerrar
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </ModalSafeAreaView>
      </Modal>

      {/* Restore Backup Modal */}
      <Modal
        visible={restoreModalOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (!restoring) setRestoreModalOpen(false);
        }}>
        <ModalSafeAreaView
          style={[styles.backupModalScreen, { backgroundColor: colors.canvas }]}>
          <View style={[styles.backupModalHeader, { backgroundColor: colors.primary }]}>
            <Pressable
              disabled={restoring}
              onPress={() => setRestoreModalOpen(false)}
              style={styles.backupModalCloseBtn}
              hitSlop={8}>
              <X size={20} color="#FFFFFF" />
            </Pressable>
            <View style={styles.backupModalHeaderTextCol}>
              <Text style={styles.backupModalHeaderTitle}>
                Restaurar desde respaldo
              </Text>
              <Text style={styles.backupModalHeaderSub}>
                Importa un archivo JSON de CocinaPOS (COCINA_BACKUP_V1)
              </Text>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.backupModalContent}
            keyboardShouldPersistTaps="handled">
            <View
              style={[
                styles.warningBox,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}>
              <AlertTriangle size={18} color={colors.warning} />
              <View style={styles.warningTextCol}>
                <Text style={[styles.warningTitle, { color: colors.warning }]}>
                  Esto reemplazará los datos locales
                </Text>
                <Text style={[styles.warningSub, { color: colors.inkSecondary }]}>
                  Al restaurar se sustituirá el menú, precios, mesas, pedidos,
                  turnos, clientes e impresoras de este dispositivo por el
                  contenido del respaldo.
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              {Platform.OS === 'web' ? (
                <Pressable
                  onPress={handlePickBackupFileWeb}
                  style={[
                    styles.backupActionBtn,
                    {
                      borderColor: colors.primaryBorder,
                      backgroundColor: colors.primarySoft,
                    },
                  ]}>
                  <FileUp size={16} color={colors.primary} />
                  <Text style={[styles.backupActionText, { color: colors.primary }]}>
                    Seleccionar archivo .json
                  </Text>
                </Pressable>
              ) : null}

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Contenido del respaldo (JSON)
                </Text>
                <TextInput
                  value={restoreJsonInput}
                  onChangeText={(txt) => {
                    setRestoreJsonInput(txt);
                    if (restoreError) setRestoreError(null);
                  }}
                  placeholder='Pega aquí el respaldo JSON ({"protocol":"COCINA_BACKUP_V1",...})'
                  placeholderTextColor={colors.inkMuted}
                  multiline
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.backupJsonArea,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <Pressable
                onPress={() => {
                  setRestoreConfirmed((prev) => !prev);
                  if (restoreError) setRestoreError(null);
                }}
                style={[
                  styles.confirmCheckRow,
                  {
                    borderColor: restoreConfirmed
                      ? colors.primary
                      : colors.borderStrong,
                    backgroundColor: restoreConfirmed
                      ? colors.primarySoft
                      : colors.surfaceSubtle,
                  },
                ]}>
                <View
                  style={[
                    styles.confirmCheckbox,
                    {
                      borderColor: restoreConfirmed
                        ? colors.primary
                        : colors.inkMuted,
                      backgroundColor: restoreConfirmed
                        ? colors.primary
                        : 'transparent',
                    },
                  ]}>
                  {restoreConfirmed ? (
                    <Check size={13} color="#FFFFFF" strokeWidth={3} />
                  ) : null}
                </View>
                <Text style={[styles.confirmCheckText, { color: colors.ink }]}>
                  Entiendo que esta acción reemplazará los datos locales actuales.
                </Text>
              </Pressable>

              {restoreError ? (
                <View
                  style={[
                    styles.infoBanner,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                    },
                  ]}>
                  <Text style={[styles.infoBannerText, { color: colors.danger }]}>
                    {restoreError}
                  </Text>
                </View>
              ) : null}

              <Pressable
                disabled={restoring || !restoreConfirmed || !restoreJsonInput.trim()}
                onPress={() => void handleConfirmRestore()}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.danger,
                    opacity:
                      restoring || !restoreConfirmed || !restoreJsonInput.trim()
                        ? 0.5
                        : 1,
                  },
                  pressed && { opacity: 0.88 },
                ]}>
                {restoring ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Upload size={16} color="#FFFFFF" />
                )}
                <Text style={styles.primaryBtnText}>
                  {restoring ? 'Restaurando respaldo...' : 'Restaurar respaldo ahora'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </ModalSafeAreaView>
      </Modal>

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
          setConnectionConfigUnlocked(false);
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
  backupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  backupButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  backupActionBtn: {
    flex: 1,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  backupSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  backupActionText: {
    fontSize: 13,
    fontWeight: '800',
  },
  backupModalScreen: {
    flex: 1,
  },
  backupModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  backupModalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backupModalHeaderTextCol: {
    flex: 1,
    gap: 2,
  },
  backupModalHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  backupModalHeaderSub: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 11.5,
  },
  backupModalContent: {
    padding: 16,
    gap: 14,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  backupJsonArea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 190,
    maxHeight: 320,
    fontSize: 12,
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      default: 'monospace',
    }),
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  warningTextCol: {
    flex: 1,
    gap: 3,
  },
  warningTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  warningSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  confirmCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
  },
  confirmCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCheckText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
  },
  lockStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  lockStatusPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  lockedActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  unlockBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
