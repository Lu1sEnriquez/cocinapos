import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

export interface AppUpdateStatusInfo {
  appVersion: string;
  runtimeVersion: string;
  channel: string;
  updateIdShort: string | null;
  isEmbedded: boolean;
  canCheckOta: boolean;
  createdAtIso: string | null;
}

export type AppUpdateCheckResult =
  | { status: 'UNSUPPORTED'; message: string }
  | { status: 'UP_TO_DATE'; message: string }
  | { status: 'READY_TO_RELOAD'; message: string }
  | { status: 'ERROR'; message: string };

/**
 * Returns safe runtime and EAS Update metadata across Android, iOS, Expo Go, and Web.
 */
export function getAppUpdateInfo(): AppUpdateStatusInfo {
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const isWeb = Platform.OS === 'web';
  const canCheckOta = !isWeb && !__DEV__ && Boolean(Updates.isEnabled);

  const runtimeVersion =
    (typeof Updates.runtimeVersion === 'string' && Updates.runtimeVersion.trim()) ||
    appVersion;
  const channel =
    (typeof Updates.channel === 'string' && Updates.channel.trim()) ||
    (isWeb ? 'web' : __DEV__ ? 'development' : 'local');
  const updateIdShort =
    typeof Updates.updateId === 'string' && Updates.updateId.trim().length > 0
      ? Updates.updateId.trim().slice(0, 8)
      : null;
  const createdAtIso =
    Updates.createdAt instanceof Date && !Number.isNaN(Updates.createdAt.getTime())
      ? Updates.createdAt.toISOString()
      : null;

  return {
    appVersion,
    runtimeVersion,
    channel,
    updateIdShort,
    isEmbedded: Boolean(Updates.isEmbeddedLaunch),
    canCheckOta,
    createdAtIso,
  };
}

/**
 * Queries EAS Update for a newer JS/asset bundle matching this binary's channel and runtimeVersion,
 * downloads it in the background if available, and signals when ready to reload.
 */
export async function checkAndDownloadAppUpdate(): Promise<AppUpdateCheckResult> {
  if (Platform.OS === 'web') {
    return {
      status: 'UNSUPPORTED',
      message: 'En navegador web basta con recargar la página para ver la última versión.',
    };
  }
  if (__DEV__ || !Updates.isEnabled) {
    return {
      status: 'UNSUPPORTED',
      message:
        'Las actualizaciones OTA dentro de la app se activan en el APK instalado (preview o producción).',
    };
  }

  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return {
        status: 'UP_TO_DATE',
        message: 'Ya tienes la última versión disponible en este canal.',
      };
    }

    const fetched = await Updates.fetchUpdateAsync();
    if (fetched.isNew) {
      return {
        status: 'READY_TO_RELOAD',
        message: 'Nueva actualización descargada y lista para aplicarse.',
      };
    }

    return {
      status: 'UP_TO_DATE',
      message: 'Ya tienes la última versión disponible en este canal.',
    };
  } catch (err) {
    const detail =
      err instanceof Error && err.message.trim().length > 0
        ? err.message.trim()
        : 'Verifica tu conexión a internet e intenta de nuevo.';
    return {
      status: 'ERROR',
      message: `No se pudo comprobar actualizaciones: ${detail}`,
    };
  }
}

export async function reloadToApplyUpdate(): Promise<void> {
  await Updates.reloadAsync();
}
