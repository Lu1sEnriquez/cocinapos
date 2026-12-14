import { MD3LightTheme, type MD3Theme } from 'react-native-paper';

export type BrandThemeId = 'PETROL' | 'GREEN' | 'BLUE' | 'TERRACOTTA';

export interface BrandPalettePreset {
  id: BrandThemeId;
  name: string;
  tagline: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  primaryBorder: string;
  accent: string;
}

export const BRAND_PALETTES: Readonly<Record<BrandThemeId, BrandPalettePreset>> = {
  PETROL: {
    id: 'PETROL',
    name: 'Azul Petróleo',
    tagline: 'Sobrio, profesional y moderno',
    primary: '#0F4C5C',
    primaryPressed: '#0B3945',
    primarySoft: '#E7F2F5',
    primaryBorder: '#B8D5DD',
    accent: '#0E7490',
  },
  GREEN: {
    id: 'GREEN',
    name: 'Verde Sobrio',
    tagline: 'Fresco y familiar estilo Loyverse',
    primary: '#256D43',
    primaryPressed: '#1B5232',
    primarySoft: '#E9F5EE',
    primaryBorder: '#B7DFC7',
    accent: '#2E7D32',
  },
  BLUE: {
    id: 'BLUE',
    name: 'Azul Clásico',
    tagline: 'Limpio y directo para alto volumen',
    primary: '#1E4B8F',
    primaryPressed: '#173A70',
    primarySoft: '#EAF1FB',
    primaryBorder: '#BBD1F0',
    accent: '#2563EB',
  },
  TERRACOTTA: {
    id: 'TERRACOTTA',
    name: 'Terracota y Carbón',
    tagline: 'Cálido y gastronómico',
    primary: '#A84323',
    primaryPressed: '#86341B',
    primarySoft: '#FCEEE9',
    primaryBorder: '#F2C7B8',
    accent: '#C25934',
  },
};

export const BRAND_PALETTE_LIST: readonly BrandPalettePreset[] = [
  BRAND_PALETTES.PETROL,
  BRAND_PALETTES.GREEN,
  BRAND_PALETTES.BLUE,
  BRAND_PALETTES.TERRACOTTA,
];

export const NEUTRAL_TOKENS = {
  canvas: '#F5F5F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#FAF9F6',
  surfaceMuted: '#EFEFEA',
  border: '#E5E5DF',
  borderStrong: '#CFCFC6',
  ink: '#181B1F',
  inkSecondary: '#525A66',
  inkMuted: '#848C97',
  onPrimary: '#FFFFFF',
  // Strictly fixed semantic tokens regardless of brand theme
  success: '#1D7A46',
  successSoft: '#E8F7EE',
  successBorder: '#B3E3C6',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  warningBorder: '#FCD34D',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
  dangerBorder: '#F8B4B4',
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export interface AppTheme {
  brand: BrandPalettePreset;
  colors: typeof NEUTRAL_TOKENS & {
    primary: string;
    primaryPressed: string;
    primarySoft: string;
    primaryBorder: string;
    accent: string;
  };
  paper: MD3Theme;
}

export function createAppTheme(brandId: BrandThemeId): AppTheme {
  const brand = BRAND_PALETTES[brandId] ?? BRAND_PALETTES.PETROL;
  const paper: MD3Theme = {
    ...MD3LightTheme,
    roundness: 10,
    colors: {
      ...MD3LightTheme.colors,
      primary: brand.primary,
      onPrimary: NEUTRAL_TOKENS.onPrimary,
      primaryContainer: brand.primarySoft,
      onPrimaryContainer: brand.primaryPressed,
      secondary: brand.accent,
      background: NEUTRAL_TOKENS.canvas,
      surface: NEUTRAL_TOKENS.surface,
      surfaceVariant: NEUTRAL_TOKENS.surfaceMuted,
      onSurface: NEUTRAL_TOKENS.ink,
      onSurfaceVariant: NEUTRAL_TOKENS.inkSecondary,
      outline: NEUTRAL_TOKENS.borderStrong,
      error: NEUTRAL_TOKENS.danger,
      elevation: {
        ...MD3LightTheme.colors.elevation,
        level0: 'transparent',
        level1: NEUTRAL_TOKENS.surface,
        level2: NEUTRAL_TOKENS.surface,
        level3: NEUTRAL_TOKENS.surface,
        level4: NEUTRAL_TOKENS.surface,
        level5: NEUTRAL_TOKENS.surface,
      },
    },
  };

  return {
    brand,
    colors: {
      ...NEUTRAL_TOKENS,
      primary: brand.primary,
      primaryPressed: brand.primaryPressed,
      primarySoft: brand.primarySoft,
      primaryBorder: brand.primaryBorder,
      accent: brand.accent,
    },
    paper,
  };
}
