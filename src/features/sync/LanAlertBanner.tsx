import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatStaleDevicesBannerMessage,
  getStaleConnectedDevices,
} from '@/domain/sync/lanAlerts';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';

interface LanAlertBannerProps {
  onOpenStatusSheet: () => void;
}

/**
 * Slim live LAN feedback strip rendered below the top bar of POS, Waiter, and KDS:
 * - Shows a persistent offline banner when a CLIENT loses connection to the Host.
 * - Shows auto-dismissing live alerts when devices join, reconnect, or flush pending orders.
 */
export function LanAlertBanner({ onOpenStatusSheet }: LanAlertBannerProps) {
  const { colors } = useAppTheme();
  const {
    lanConfig,
    lanConnectionState,
    lanPendingCount,
    lanLiveAlert,
    connectedDevices,
    dismissLanLiveAlert,
    reconnectLanHub,
    triggerManualSync,
  } = usePosStore();

  const [nowMs, setNowMs] = useState(() => Date.now());

  const currentRole =
    lanConfig.networkRole ?? (lanConfig.enabled ? 'CLIENT' : 'STANDALONE');
  const isClientOffline =
    currentRole === 'CLIENT' && lanConnectionState !== 'CONNECTED';
  const shouldWatchDevices =
    currentRole === 'HOST' && connectedDevices.length > 0;

  useEffect(() => {
    if (!shouldWatchDevices) return;
    const timer = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [shouldWatchDevices]);

  const staleDevices = shouldWatchDevices
    ? getStaleConnectedDevices(connectedDevices, nowMs)
    : [];

  useEffect(() => {
    if (!lanLiveAlert) return;
    if (lanLiveAlert.tone === 'danger') return;
    const timer = setTimeout(() => {
      dismissLanLiveAlert();
    }, 4500);
    return () => clearTimeout(timer);
  }, [lanLiveAlert, dismissLanLiveAlert]);

  if (isClientOffline) {
    return (
      <View
        style={[
          styles.banner,
          {
            backgroundColor: colors.dangerSoft,
            borderBottomColor: colors.dangerBorder,
          },
        ]}>
        <Pressable onPress={onOpenStatusSheet} style={styles.leftRow}>
          <WifiOff size={15} color={colors.danger} />
          <Text
            style={[styles.text, { color: colors.danger }]}
            numberOfLines={2}>
            {lanConnectionState === 'CONNECTING'
              ? 'Reconectando con Caja principal...'
              : 'Sin conexión con Caja principal'}
            {lanPendingCount > 0
              ? ` · ${lanPendingCount} pendiente${lanPendingCount === 1 ? '' : 's'}`
              : ''}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            reconnectLanHub();
            void triggerManualSync();
          }}
          style={[
            styles.retryBtn,
            {
              backgroundColor: colors.surface,
              borderColor: colors.dangerBorder,
            },
          ]}>
          <RefreshCw size={12} color={colors.danger} />
          <Text style={[styles.retryText, { color: colors.danger }]}>
            Reintentar
          </Text>
        </Pressable>
      </View>
    );
  }

  if (staleDevices.length > 0) {
    const hasStaleKds = staleDevices.some((d) => d.role === 'KDS');
    const bg = hasStaleKds ? colors.dangerSoft : colors.warningSoft;
    const border = hasStaleKds ? colors.dangerBorder : colors.warningBorder;
    const fg = hasStaleKds ? colors.danger : colors.warning;
    return (
      <View
        style={[
          styles.banner,
          { backgroundColor: bg, borderBottomColor: border },
        ]}>
        <Pressable onPress={onOpenStatusSheet} style={styles.leftRow}>
          <WifiOff size={15} color={fg} />
          <Text style={[styles.text, { color: fg }]} numberOfLines={2}>
            {formatStaleDevicesBannerMessage(staleDevices, nowMs)}
          </Text>
        </Pressable>

        <Pressable
          onPress={onOpenStatusSheet}
          style={[
            styles.retryBtn,
            { backgroundColor: colors.surface, borderColor: border },
          ]}>
          <Text style={[styles.retryText, { color: fg }]}>Ver red</Text>
        </Pressable>
      </View>
    );
  }

  if (!lanLiveAlert) return null;

  const toneColors =
    lanLiveAlert.tone === 'success'
      ? { bg: colors.successSoft, border: colors.successBorder, fg: colors.success }
      : lanLiveAlert.tone === 'warning'
        ? { bg: colors.warningSoft, border: colors.warningBorder, fg: colors.warning }
        : lanLiveAlert.tone === 'danger'
          ? { bg: colors.dangerSoft, border: colors.dangerBorder, fg: colors.danger }
          : { bg: colors.primarySoft, border: colors.primaryBorder, fg: colors.primary };

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: toneColors.bg,
          borderBottomColor: toneColors.border,
        },
      ]}>
      <Pressable onPress={onOpenStatusSheet} style={styles.leftRow}>
        {lanLiveAlert.tone === 'success' ? (
          <CheckCircle2 size={15} color={toneColors.fg} />
        ) : lanLiveAlert.tone === 'warning' || lanLiveAlert.tone === 'danger' ? (
          <AlertTriangle size={15} color={toneColors.fg} />
        ) : (
          <Wifi size={15} color={toneColors.fg} />
        )}
        <Text style={[styles.text, { color: toneColors.fg }]} numberOfLines={2}>
          {lanLiveAlert.message}
        </Text>
      </Pressable>

      <Pressable onPress={dismissLanLiveAlert} hitSlop={8} style={styles.closeBtn}>
        <X size={14} color={toneColors.fg} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  text: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  retryText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
});
