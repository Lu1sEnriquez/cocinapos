import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import {
  Appearance,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PaperProvider } from 'react-native-paper';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { usePosStore } from '@/store/usePosStore';
import { AppAlertHost } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const bg = isDark ? '#0F172A' : '#F8FAFC';
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? '#334155' : '#E2E8F0';
  const ink = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#475569';

  return (
    <SafeAreaView style={[errStyles.safe, { backgroundColor: bg }]}>
      <View
        style={[
          errStyles.card,
          { backgroundColor: cardBg, borderColor: border },
        ]}>
        <Text style={[errStyles.title, { color: ink }]}>
          Ocurrió un error inesperado
        </Text>
        <Text style={[errStyles.subtitle, { color: muted }]}>
          Tus pedidos y datos guardados localmente están seguros. Intenta recargar
          la pantalla o volver al inicio.
        </Text>
        {error?.message ? (
          <View
            style={[
              errStyles.detailBox,
              {
                backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
                borderColor: border,
              },
            ]}>
            <Text style={[errStyles.detailText, { color: muted }]} numberOfLines={4}>
              {error.message}
            </Text>
          </View>
        ) : null}
        <View style={errStyles.actions}>
          <Pressable
            onPress={() => void retry()}
            style={[errStyles.btn, errStyles.primaryBtn]}>
            <Text style={errStyles.primaryBtnText}>Reintentar</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              router.replace('/');
            }}
            style={[errStyles.btn, errStyles.secondaryBtn, { borderColor: border }]}>
            <Text style={[errStyles.secondaryBtnText, { color: ink }]}>
              Ir al inicio
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function RootLayout() {
  const theme = useAppTheme();
  const colorSchemeMode = usePosStore((s) => s.colorSchemeMode);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (typeof Appearance.setColorScheme !== 'function') return;
    if (colorSchemeMode === 'DARK') {
      Appearance.setColorScheme('dark');
    } else if (colorSchemeMode === 'LIGHT') {
      Appearance.setColorScheme('light');
    } else {
      Appearance.setColorScheme('unspecified');
    }
  }, [colorSchemeMode]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <PaperProvider theme={theme.paper}>
          <StatusBar style={theme.isDark ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false }} />
          <AppAlertHost />
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const errStyles = StyleSheet.create({
  safe: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  detailBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  detailText: {
    fontSize: 12,
    lineHeight: 17,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  btn: {
    flex: 1,
    minWidth: 130,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    backgroundColor: '#0F4C5C',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
