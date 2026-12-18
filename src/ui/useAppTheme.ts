import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { usePosStore } from '@/store/usePosStore';
import { createAppTheme, type AppTheme } from './theme';

export function useAppTheme(): AppTheme {
  const brandThemeId = usePosStore((s) => s.brandThemeId);
  const colorSchemeMode = usePosStore((s) => s.colorSchemeMode);
  const systemScheme = useColorScheme();

  const isDark =
    colorSchemeMode === 'DARK' ||
    (colorSchemeMode === 'SYSTEM' && systemScheme === 'dark');

  return useMemo(
    () => createAppTheme(brandThemeId, isDark),
    [brandThemeId, isDark]
  );
}
