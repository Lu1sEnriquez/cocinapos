import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export type BrandThemeId = 'PETROL' | 'GREEN' | 'BLUE' | 'TERRACOTTA';
export type ColorSchemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';

export interface BrandPalettePreset {
  id: BrandThemeId;
  name: string;
  tagline: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  primaryBorder: string;
  accent: string;
  darkPrimary: string;
  darkPrimaryPressed: string;
  darkPrimarySoft: string;
  darkPrimaryBorder: string;
  darkAccent: string;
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
    darkPrimary: '#167E94',
    darkPrimaryPressed: '#126476',
    darkPrimarySoft: '#122B33',
    darkPrimaryBorder: '#1F5261',
    darkAccent: '#38BDF8',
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
    darkPrimary: '#2B8A53',
    darkPrimaryPressed: '#226E42',
    darkPrimarySoft: '#132B1D',
    darkPrimaryBorder: '#1F5435',
    darkAccent: '#4ADE80',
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
    darkPrimary: '#2D68C4',
    darkPrimaryPressed: '#24539E',
    darkPrimarySoft: '#142542',
    darkPrimaryBorder: '#25467D',
    darkAccent: '#60A5FA',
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
    darkPrimary: '#C85A34',
    darkPrimaryPressed: '#A34626',
    darkPrimarySoft: '#331B13',
    darkPrimaryBorder: '#6B301C',
    darkAccent: '#FB923C',
  },
};

export const BRAND_PALETTE_LIST: readonly BrandPalettePreset[] = [
  BRAND_PALETTES.PETROL,
  BRAND_PALETTES.GREEN,
  BRAND_PALETTES.BLUE,
  BRAND_PALETTES.TERRACOTTA,
];

export interface NeutralColorTokens {
  canvas: string;
  surface: string;
  surfaceSubtle: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  onPrimary: string;
  success: string;
  successSoft: string;
  successBorder: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
}

export const NEUTRAL_TOKENS: NeutralColorTokens = {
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
  success: '#1D7A46',
  successSoft: '#E8F7EE',
  successBorder: '#B3E3C6',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  warningBorder: '#FCD34D',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
  dangerBorder: '#F8B4B4',
};

export const DARK_NEUTRAL_TOKENS: NeutralColorTokens = {
  canvas: '#121518',
  surface: '#1C2025',
  surfaceSubtle: '#23282F',
  surfaceMuted: '#2C333B',
  border: '#313943',
  borderStrong: '#45505E',
  ink: '#F3F6F9',
  inkSecondary: '#B3BDC8',
  inkMuted: '#7E8A97',
  onPrimary: '#FFFFFF',
  success: '#34D399',
  successSoft: '#132E24',
  successBorder: '#1F5C44',
  warning: '#FBBF24',
  warningSoft: '#33260F',
  warningBorder: '#6B4D17',
  danger: '#F87171',
  dangerSoft: '#35181A',
  dangerBorder: '#7A272B',
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export interface AppTheme {
  isDark: boolean;
  brand: BrandPalettePreset;
  colors: NeutralColorTokens & {
    primary: string;
    primaryPressed: string;
    primarySoft: string;
    primaryBorder: string;
    accent: string;
  };
  paper: MD3Theme;
}

export function createAppTheme(
  brandId: BrandThemeId,
  isDark: boolean = false
): AppTheme {
  const brand = BRAND_PALETTES[brandId] ?? BRAND_PALETTES.PETROL;
  const neutrals = isDark ? DARK_NEUTRAL_TOKENS : NEUTRAL_TOKENS;
  const primary = isDark ? brand.darkPrimary : brand.primary;
  const primaryPressed = isDark ? brand.darkPrimaryPressed : brand.primaryPressed;
  const primarySoft = isDark ? brand.darkPrimarySoft : brand.primarySoft;
  const primaryBorder = isDark ? brand.darkPrimaryBorder : brand.primaryBorder;
  const accent = isDark ? brand.darkAccent : brand.accent;
  const basePaper = isDark ? MD3DarkTheme : MD3LightTheme;

  const paper: MD3Theme = {
    ...basePaper,
    roundness: 10,
    colors: {
      ...basePaper.colors,
      primary,
      onPrimary: neutrals.onPrimary,
      primaryContainer: primarySoft,
      onPrimaryContainer: isDark ? neutrals.ink : primaryPressed,
      secondary: accent,
      background: neutrals.canvas,
      surface: neutrals.surface,
      surfaceVariant: neutrals.surfaceMuted,
      onSurface: neutrals.ink,
      onSurfaceVariant: neutrals.inkSecondary,
      outline: neutrals.borderStrong,
      error: neutrals.danger,
      elevation: {
        ...basePaper.colors.elevation,
        level0: 'transparent',
        level1: neutrals.surface,
        level2: neutrals.surfaceSubtle,
        level3: neutrals.surfaceSubtle,
        level4: neutrals.surfaceMuted,
        level5: neutrals.surfaceMuted,
      },
    },
  };

  return {
    isDark,
    brand,
    colors: {
      ...neutrals,
      primary,
      primaryPressed,
      primarySoft,
      primaryBorder,
      accent,
    },
    paper,
  };
}
