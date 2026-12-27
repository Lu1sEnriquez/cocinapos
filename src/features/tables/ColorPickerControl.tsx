import { Check, Pipette } from 'lucide-react-native';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { isHexColorDark } from '@/domain/tables/floorMap';
import { useAppTheme } from '@/ui/useAppTheme';

const CUSTOM_SPECTRUM_SWATCHES = [
  // Row 1: Light / Pastel
  '#FEF2F2', '#FFF7ED', '#FEFCE8', '#F0FDF4', '#ECFEFF', '#EFF6FF', '#F5F3FF', '#FDF2F8',
  // Row 2: Vibrant
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899',
  // Row 3: Deep / Rich
  '#991B1B', '#9A3412', '#854D0E', '#166534', '#155E75', '#1E40AF', '#5B21B6', '#9D174D',
  // Row 4: Neutrals & Wood / Warm tones
  '#FFFFFF', '#E2E8F0', '#94A3B8', '#475569', '#D6B89C', '#A47551', '#5C4033', '#0F172A',
] as const;

function normalizeHexInput(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const expanded = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  return null;
}

interface ColorPickerControlProps {
  value: string | null | undefined;
  presets: readonly string[];
  allowAuto?: boolean;
  swatchSize?: number;
  onChange: (hex: string | null) => void;
}

export function ColorPickerControl({
  value,
  presets,
  allowAuto = false,
  swatchSize = 28,
  onChange,
}: ColorPickerControlProps) {
  const { colors } = useAppTheme();
  const [customOpen, setCustomOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(() => value ?? '#0F4C5C');

  const normalizedVal = (value ?? '').toUpperCase();
  const isCustomActive =
    Boolean(value) &&
    !presets.some((p) => p.toUpperCase() === normalizedVal);

  const handleHexChange = (text: string) => {
    const prefixed = text.startsWith('#') ? text : `#${text}`;
    setHexDraft(prefixed.slice(0, 7));
    const parsed = normalizeHexInput(prefixed);
    if (parsed) {
      onChange(parsed);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {allowAuto ? (
          <Pressable
            onPress={() => onChange(null)}
            style={[
              styles.autoChip,
              {
                borderColor: !value ? colors.primary : colors.borderStrong,
                backgroundColor: !value
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
              },
            ]}>
            <Text
              style={[
                styles.autoChipText,
                { color: !value ? colors.primary : colors.ink },
              ]}>
              Auto
            </Text>
          </Pressable>
        ) : null}

        {presets.map((hex) => {
          const active = normalizedVal === hex.toUpperCase();
          const dark = isHexColorDark(hex) ?? true;
          return (
            <Pressable
              key={hex}
              accessibilityRole="button"
              accessibilityLabel={`Color ${hex}`}
              onPress={() => {
                onChange(hex);
                setHexDraft(hex);
              }}
              style={[
                styles.swatch,
                {
                  width: swatchSize,
                  height: swatchSize,
                  backgroundColor: hex,
                  borderColor: active ? colors.primary : colors.borderStrong,
                  borderWidth: active ? 2.5 : 1,
                },
              ]}>
              {active ? (
                <Check
                  size={12}
                  color={dark ? '#FFFFFF' : '#0F172A'}
                  strokeWidth={3}
                />
              ) : null}
            </Pressable>
          );
        })}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Color personalizado"
          onPress={() => {
            setHexDraft(value ?? '#0F4C5C');
            setCustomOpen((prev) => !prev);
          }}
          style={[
            styles.customToggleBtn,
            {
              height: swatchSize,
              borderColor:
                customOpen || isCustomActive
                  ? colors.primary
                  : colors.borderStrong,
              backgroundColor:
                customOpen || isCustomActive
                  ? colors.primarySoft
                  : colors.surfaceSubtle,
            },
          ]}>
          {isCustomActive && value ? (
            <View
              style={[
                styles.customPreviewDot,
                { backgroundColor: value, borderColor: colors.borderStrong },
              ]}
            />
          ) : (
            <Pipette
              size={13}
              color={
                customOpen || isCustomActive
                  ? colors.primary
                  : colors.inkSecondary
              }
            />
          )}
          <Text
            style={[
              styles.customToggleText,
              {
                color:
                  customOpen || isCustomActive ? colors.primary : colors.ink,
              },
            ]}>
            Custom
          </Text>
        </Pressable>
      </View>

      {customOpen ? (
        <View
          style={[
            styles.customPanel,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.borderStrong,
            },
          ]}>
          <View style={styles.spectrumGrid}>
            {CUSTOM_SPECTRUM_SWATCHES.map((hex) => {
              const active = normalizedVal === hex.toUpperCase();
              const dark = isHexColorDark(hex) ?? true;
              return (
                <Pressable
                  key={hex}
                  onPress={() => {
                    onChange(hex);
                    setHexDraft(hex);
                  }}
                  style={[
                    styles.spectrumCell,
                    {
                      backgroundColor: hex,
                      borderColor: active ? colors.primary : colors.border,
                      borderWidth: active ? 2.5 : 1,
                    },
                  ]}>
                  {active ? (
                    <Check
                      size={11}
                      color={dark ? '#FFFFFF' : '#0F172A'}
                      strokeWidth={3}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.hexRow}>
            <View
              style={[
                styles.hexPreview,
                {
                  backgroundColor:
                    normalizeHexInput(hexDraft) ?? value ?? colors.primary,
                  borderColor: colors.borderStrong,
                },
              ]}
            />
            <TextInput
              value={hexDraft}
              onChangeText={handleHexChange}
              placeholder="#FF5733"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              style={[
                styles.hexInput,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surface,
                  color: colors.ink,
                },
              ]}
            />
            <Pressable
              onPress={() => {
                const parsed = normalizeHexInput(hexDraft);
                if (parsed) {
                  onChange(parsed);
                  setCustomOpen(false);
                }
              }}
              style={[
                styles.hexApplyBtn,
                { backgroundColor: colors.primary },
              ]}>
              <Text style={styles.hexApplyText}>OK</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 8,
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  autoChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  autoChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  swatch: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  customToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  customPreviewDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  customPanel: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 9,
    gap: 8,
  },
  spectrumGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  spectrumCell: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  hexPreview: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
  },
  hexInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 13,
    fontWeight: '700',
  },
  hexApplyBtn: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  hexApplyText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
