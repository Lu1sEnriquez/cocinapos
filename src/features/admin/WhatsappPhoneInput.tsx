import { ChevronDown, Check, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  joinWhatsappPhone,
  splitWhatsappPhone,
  WHATSAPP_COUNTRIES,
  type WhatsappCountryOption,
} from '@/domain/online-menu/onlineMenu';
import { useAppTheme } from '@/ui/useAppTheme';

interface WhatsappPhoneInputProps {
  value: string;
  onChange: (fullDigits: string) => void;
  placeholder?: string;
}

export function WhatsappPhoneInput({
  value,
  onChange,
  placeholder = '10 dígitos (ej. 642 135 9965)',
}: WhatsappPhoneInputProps) {
  const { colors } = useAppTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  const parsed = useMemo(() => splitWhatsappPhone(value), [value]);
  const [selectedIso, setSelectedIso] = useState(parsed.country.iso);

  const activeCountry: WhatsappCountryOption = useMemo(() => {
    if (value.trim().length > 0) return parsed.country;
    return (
      WHATSAPP_COUNTRIES.find((c) => c.iso === selectedIso) ??
      WHATSAPP_COUNTRIES[0]
    );
  }, [value, parsed.country, selectedIso]);

  const handleSelectCountry = (country: WhatsappCountryOption) => {
    setSelectedIso(country.iso);
    if (parsed.localNumber) {
      onChange(joinWhatsappPhone(country.dialCode, parsed.localNumber));
    }
    setPickerOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.row,
          {
            borderColor: colors.borderStrong,
            backgroundColor: colors.surfaceSubtle,
          },
        ]}>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={[styles.countryBtn, { borderRightColor: colors.border }]}
          accessibilityLabel="Seleccionar código de país">
          <Text style={styles.flag}>{activeCountry.flag}</Text>
          <Text style={[styles.dialCode, { color: colors.ink }]}>
            +{activeCountry.dialCode}
          </Text>
          <ChevronDown size={14} color={colors.inkMuted} />
        </Pressable>

        <TextInput
          value={parsed.localNumber}
          onChangeText={(txt) =>
            onChange(joinWhatsappPhone(activeCountry.dialCode, txt))
          }
          placeholder={placeholder}
          placeholderTextColor={colors.inkMuted}
          keyboardType="phone-pad"
          maxLength={15}
          style={[styles.input, { color: colors.ink }]}
        />
      </View>

      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}>
        <Pressable
          style={styles.backdrop}
          onPress={() => setPickerOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}>
            <View
              style={[
                styles.sheetHeader,
                { borderBottomColor: colors.border },
              ]}>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                Código de país
              </Text>
              <Pressable onPress={() => setPickerOpen(false)} hitSlop={8}>
                <X size={20} color={colors.inkSecondary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {WHATSAPP_COUNTRIES.map((country) => {
                const active = country.iso === activeCountry.iso;
                return (
                  <Pressable
                    key={country.iso}
                    onPress={() => handleSelectCountry(country)}
                    style={({ pressed }) => [
                      styles.optionRow,
                      { borderBottomColor: colors.border },
                      active && { backgroundColor: colors.primarySoft },
                      pressed && { opacity: 0.85 },
                    ]}>
                    <Text style={styles.optionFlag}>{country.flag}</Text>
                    <Text
                      style={[
                        styles.optionName,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {country.name}
                    </Text>
                    <Text
                      style={[
                        styles.optionDial,
                        { color: active ? colors.primary : colors.inkSecondary },
                      ]}>
                      +{country.dialCode}
                    </Text>
                    {active ? <Check size={16} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 11,
    borderRightWidth: 1,
  },
  flag: {
    fontSize: 16,
  },
  dialCode: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14.5,
    fontWeight: '600',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionFlag: {
    fontSize: 18,
  },
  optionName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  optionDial: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
