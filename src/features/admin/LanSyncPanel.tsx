import { Check, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Switch } from 'react-native-paper';
import {
  normalizeHubWsUrl,
  sanitizeDeviceCode,
  type LanDeviceConfig,
  type LanSyncConnectionState,
} from '@/domain/sync/lanSync';
import { useAppTheme } from '@/ui/useAppTheme';

interface LanSyncPanelProps {
  lanConfig: LanDeviceConfig;
  connectionState: LanSyncConnectionState;
  lastError: string | null;
  lastSyncedAt: string | null;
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
  connectionState,
  lastError,
  lastSyncedAt,
  onUpdateConfig,
  onReconnect,
  onSyncNow,
  onToast,
}: LanSyncPanelProps) {
  const { colors } = useAppTheme();

  const [hubUrlInput, setHubUrlInput] = useState(lanConfig.hubUrl);
  const [deviceCodeInput, setDeviceCodeInput] = useState(lanConfig.deviceCode);
  const [deviceNameInput, setDeviceNameInput] = useState(lanConfig.deviceName);
  const [syncing, setSyncing] = useState(false);

  const statusMeta = (() => {
    switch (connectionState) {
      case 'CONNECTED':
        return {
          label: 'Conectado en vivo al Hub LAN',
          dot: colors.success,
          bg: colors.successSoft,
          border: colors.successBorder,
          fg: colors.success,
        };
      case 'CONNECTING':
        return {
          label: 'Conectando al Hub LAN...',
          dot: colors.warning,
          bg: colors.warningSoft,
          border: colors.warningBorder,
          fg: colors.warning,
        };
      case 'OFF':
        return {
          label: 'Sincronización LAN desactivada (solo local)',
          dot: colors.inkMuted,
          bg: colors.surfaceSubtle,
          border: colors.border,
          fg: colors.inkSecondary,
        };
      default:
        return {
          label: lastError || 'Sin conexión al Hub — operando en modo local offline',
          dot: colors.warning,
          bg: colors.warningSoft,
          border: colors.warningBorder,
          fg: colors.warning,
        };
    }
  })();

  const handleSaveAndConnect = () => {
    const cleanUrl = normalizeHubWsUrl(hubUrlInput);
    const cleanCode = sanitizeDeviceCode(deviceCodeInput);
    const cleanName = deviceNameInput.trim() || 'Terminal POS';
    setHubUrlInput(cleanUrl);
    setDeviceCodeInput(cleanCode);
    setDeviceNameInput(cleanName);
    onUpdateConfig({
      hubUrl: cleanUrl,
      deviceCode: cleanCode,
      deviceName: cleanName,
    });
    onReconnect();
    onToast(`Configuración guardada (${cleanCode} · ${cleanUrl})`);
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await onSyncNow();
      onToast('Sincronización completada');
    } catch {
      onToast('No se pudo sincronizar con el Hub');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <View style={styles.stack}>
      {/* Live Status Card */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Estado de red local (LAN)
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

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Sincronización en red local (LAN)
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Conecta Caja, Meseros, Cocina (KDS) y Pantalla de Entrega por Wi-Fi sin
              depender de internet.
            </Text>
          </View>
          <Switch
            value={lanConfig.enabled}
            onValueChange={(val) => {
              onUpdateConfig({ enabled: val });
              onToast(val ? 'Sincronización LAN activada' : 'Modo solo local activado');
            }}
            color={colors.primary}
          />
        </View>
      </View>

      {/* Terminal Identity & Hub Address */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Identidad de esta terminal y dirección del Hub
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
            placeholder="Ej. Tablet Mesero 1"
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.ink }]}>
            Dirección del Hub LAN (IP de la computadora principal)
          </Text>
          <TextInput
            value={hubUrlInput}
            onChangeText={setHubUrlInput}
            placeholder="ws://192.168.1.50:8787"
            placeholderTextColor={colors.inkMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.input,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={handleSaveAndConnect}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
            <Check size={16} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Guardar y conectar</Text>
          </Pressable>

          <Pressable
            disabled={syncing}
            onPress={() => void handleManualSync()}
            style={[
              styles.outlineBtn,
              {
                borderColor: colors.primaryBorder,
                backgroundColor: colors.primarySoft,
              },
            ]}>
            <RefreshCw size={15} color={colors.primary} />
            <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
              {syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Setup Guide */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Cómo conectar varias tablets en el mismo Wi-Fi
        </Text>
        <Text style={[styles.guideLine, { color: colors.inkSecondary }]}>
          1. En la computadora principal del local ejecuta: npm run lan-hub
        </Text>
        <Text style={[styles.guideLine, { color: colors.inkSecondary }]}>
          2. La consola imprimirá su dirección local (por ejemplo: ws://192.168.1.50:8787).
        </Text>
        <Text style={[styles.guideLine, { color: colors.inkSecondary }]}>
          3. En cada tablet o teléfono escribe esa misma dirección arriba, asigna un código
          distinto (A, M1, K1...) y pulsa Guardar y conectar.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 16,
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
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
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
    fontSize: 13,
    fontWeight: '800',
  },
  statusSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 12,
    lineHeight: 17,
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  presetPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  guideLine: {
    fontSize: 13,
    lineHeight: 19,
  },
});
