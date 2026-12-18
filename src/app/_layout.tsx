import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PaperProvider } from 'react-native-paper';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { usePosStore } from '@/store/usePosStore';
import { AppAlertHost } from '@/ui/AppAlertHost';
import { useAppTheme } from '@/ui/useAppTheme';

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
