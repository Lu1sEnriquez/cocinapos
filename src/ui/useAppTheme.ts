import { useMemo } from 'react';
import { usePosStore } from '@/store/usePosStore';
import { createAppTheme, type AppTheme } from './theme';

export function useAppTheme(): AppTheme {
  const brandThemeId = usePosStore((s) => s.brandThemeId);
  return useMemo(() => createAppTheme(brandThemeId), [brandThemeId]);
}
