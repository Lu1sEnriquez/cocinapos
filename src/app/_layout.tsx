import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { PaperProvider } from 'react-native-paper';
import { useAppTheme } from '@/ui/useAppTheme';

export default function RootLayout() {
  const theme = useAppTheme();

  return (
    <PaperProvider theme={theme.paper}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }} />
    </PaperProvider>
  );
}
