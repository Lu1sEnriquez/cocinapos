import { CheckCircle2, CloudDownload, RefreshCw } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { showAppAlert } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';
import {
  checkAndDownloadAppUpdate,
  getAppUpdateInfo,
  reloadToApplyUpdate,
} from '@/utils/appUpdates';

interface AppUpdatesCardProps {
  onToast: (message: string) => void;
}

export function AppUpdatesCard({ onToast }: AppUpdatesCardProps) {
  const { colors } = useAppTheme();
  const info = useMemo(() => getAppUpdateInfo(), []);

  const [checking, setChecking] = useState(false);
  const [readyToReload, setReadyToReload] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleCheckUpdate = async () => {
    if (checking) return;
    setChecking(true);
    setStatusMessage(null);
    try {
      const res = await checkAndDownloadAppUpdate();
      setStatusMessage(res.message);
      if (res.status === 'READY_TO_RELOAD') {
        setReadyToReload(true);
        showAppAlert({
          title: 'Actualización lista',
          message:
            'Se descargó una nueva versión de CocinaPOS. ¿Quieres reiniciar la app ahora para aplicarla? Tus datos locales y pedidos se conservan intactos.',
          buttons: [
            { text: 'Más tarde', style: 'cancel' },
            {
              text: 'Reiniciar y aplicar',
              onPress: () => {
                void reloadToApplyUpdate().catch(() => {
                  onToast('Cierra y vuelve a abrir la app para aplicar la actualización.');
                });
              },
            },
          ],
        });
      } else {
        onToast(res.message);
      }
    } finally {
      setChecking(false);
    }
  };

  const handleApplyNow = () => {
    void reloadToApplyUpdate().catch(() => {
      onToast('Cierra y vuelve a abrir la app para aplicar la actualización.');
    });
  };

  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>
          <CloudDownload size={18} color={colors.primary} />
        </View>
        <View style={styles.textCol}>
          <Text style={[styles.title, { color: colors.ink }]}>
            Actualizaciones de la app (OTA)
          </Text>
          <Text style={[styles.sub, { color: colors.inkSecondary }]}>
            Descarga mejoras de pantallas y correcciones directo dentro de la app
            sin reinstalar el APK.
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.metaBox,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
        ]}>
        <Text style={[styles.metaLine, { color: colors.ink }]}>
          Versión {info.appVersion} · Runtime {info.runtimeVersion} · Canal{' '}
          <Text style={{ fontWeight: '800', color: colors.primary }}>
            {info.channel}
          </Text>
        </Text>
        <Text style={[styles.metaSub, { color: colors.inkSecondary }]}>
          {info.updateIdShort
            ? `Paquete activo: ${info.updateIdShort}${info.isEmbedded ? ' (APK base)' : ' (OTA)'}`
            : info.canCheckOta
              ? 'Paquete integrado en el APK base'
              : 'Disponible en APK compilado (preview / producción)'}
        </Text>
      </View>

      {statusMessage ? (
        <View
          style={[
            styles.statusRow,
            {
              backgroundColor: readyToReload
                ? colors.successSoft
                : colors.surfaceSubtle,
              borderColor: readyToReload ? colors.successBorder : colors.border,
            },
          ]}>
          {readyToReload ? (
            <CheckCircle2 size={15} color={colors.success} />
          ) : null}
          <Text
            style={[
              styles.statusText,
              { color: readyToReload ? colors.success : colors.inkSecondary },
            ]}>
            {statusMessage}
          </Text>
        </View>
      ) : null}

      <View style={styles.btnRow}>
        <Pressable
          disabled={checking}
          onPress={() => void handleCheckUpdate()}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: colors.primary,
              opacity: checking ? 0.65 : 1,
            },
            pressed && { opacity: 0.88 },
          ]}>
          {checking ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <RefreshCw size={15} color="#FFFFFF" />
          )}
          <Text style={styles.primaryBtnText}>
            {checking ? 'Buscando actualización...' : 'Buscar actualización ahora'}
          </Text>
        </Pressable>

        {readyToReload ? (
          <Pressable
            onPress={handleApplyNow}
            style={({ pressed }) => [
              styles.applyBtn,
              {
                backgroundColor: colors.success,
              },
              pressed && { opacity: 0.88 },
            ]}>
            <Text style={styles.primaryBtnText}>Reiniciar y aplicar</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  sub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 3,
  },
  metaLine: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  metaSub: {
    fontSize: 11.5,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  statusText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  primaryBtn: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
