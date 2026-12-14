import { Check, Lock, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  authenticateByPin,
  hasDefaultDemoPins,
  ROLE_LABELS_ES,
  type ProtectedAction,
  type StaffMember,
} from '@/domain/auth/pinAuth';
import { useAppTheme } from '@/ui/useAppTheme';

interface PinPadModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  requiredAction?: ProtectedAction;
  staffMembers: readonly StaffMember[];
  onClose: () => void;
  onAuthorized: (member: StaffMember) => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['CLEAR', '0', 'BACK'],
] as const;

function PinPadModalContent({
  title,
  subtitle,
  requiredAction,
  staffMembers,
  onClose,
  onAuthorized,
}: Omit<PinPadModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitPin = (candidatePin: string) => {
    const result = authenticateByPin(staffMembers, candidatePin, requiredAction);
    if (!result.ok) {
      if (result.reason === 'INSUFFICIENT_ROLE' && result.member) {
        setErrorMsg(
          `${result.member.name} (${ROLE_LABELS_ES[result.member.role]}) no tiene permiso para esta acción.`
        );
      } else {
        setErrorMsg('PIN incorrecto o usuario inactivo.');
      }
      setPinInput('');
      return;
    }
    setErrorMsg(null);
    onAuthorized(result.member);
  };

  const handleDigit = (digit: string) => {
    setErrorMsg(null);
    setPinInput((prev) => {
      if (prev.length >= 6) return prev;
      return `${prev}${digit}`;
    });
  };

  const handleKeyPress = (key: string) => {
    if (key === 'CLEAR') {
      setErrorMsg(null);
      setPinInput('');
      return;
    }
    if (key === 'BACK') {
      setErrorMsg(null);
      setPinInput((prev) => prev.slice(0, -1));
      return;
    }
    handleDigit(key);
  };

  const showDemoHint = hasDefaultDemoPins(staffMembers);

  return (
    <View style={styles.backdrop}>
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={[styles.header, { backgroundColor: colors.primary }]}>
          <View style={styles.headerLeft}>
            <Lock size={18} color="#FFFFFF" />
            <Text style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <X size={18} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.body}>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
              {subtitle}
            </Text>
          ) : null}

          <View style={styles.dotsRow}>
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const filled = idx < pinInput.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      borderColor: filled ? colors.primary : colors.borderStrong,
                      backgroundColor: filled ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}
                />
              );
            })}
          </View>

          <TextInput
            value={pinInput}
            onChangeText={(txt) => {
              const digitsOnly = txt.replace(/\D/g, '').slice(0, 6);
              setErrorMsg(null);
              setPinInput(digitsOnly);
            }}
            onSubmitEditing={() => {
              if (pinInput.length >= 4) submitPin(pinInput);
            }}
            placeholder="Escribe PIN (4-6 dígitos)"
            placeholderTextColor={colors.inkMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={[
              styles.pinTextInput,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />

          {errorMsg ? (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                },
              ]}>
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {errorMsg}
              </Text>
            </View>
          ) : null}

          <View style={styles.keypad}>
            {KEYPAD_ROWS.map((row, rIdx) => (
              <View key={rIdx} style={styles.keyRow}>
                {row.map((key) => {
                  const isControl = key === 'CLEAR' || key === 'BACK';
                  const label =
                    key === 'CLEAR' ? 'Limpiar' : key === 'BACK' ? '←' : key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => handleKeyPress(key)}
                      style={({ pressed }) => [
                        styles.keyBtn,
                        {
                          backgroundColor: isControl
                            ? colors.surfaceMuted
                            : colors.surfaceSubtle,
                          borderColor: colors.borderStrong,
                        },
                        pressed && { backgroundColor: colors.primarySoft },
                      ]}>
                      <Text
                        style={[
                          styles.keyText,
                          isControl && styles.keyControlText,
                          { color: colors.ink },
                        ]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onClose}
              style={[
                styles.cancelBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
              ]}>
              <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>
                Cancelar
              </Text>
            </Pressable>

            <Pressable
              disabled={pinInput.length < 4}
              onPress={() => submitPin(pinInput)}
              style={[
                styles.confirmBtn,
                {
                  backgroundColor:
                    pinInput.length >= 4 ? colors.primary : colors.surfaceMuted,
                },
              ]}>
              <Check
                size={16}
                color={pinInput.length >= 4 ? '#FFFFFF' : colors.inkMuted}
              />
              <Text
                style={[
                  styles.confirmBtnText,
                  {
                    color: pinInput.length >= 4 ? '#FFFFFF' : colors.inkMuted,
                  },
                ]}>
                Autorizar
              </Text>
            </Pressable>
          </View>

          {showDemoHint ? (
            <View
              style={[
                styles.demoHintBox,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <Text style={[styles.demoHintText, { color: colors.primary }]}>
                PINs iniciales: Admin 1234 · Caja 1111 · Mesero 2222 · Cocina 3333
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function PinPadModal({
  visible,
  ...rest
}: PinPadModalProps) {
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={rest.onClose}>
      <PinPadModalContent {...rest} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 12,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  pinTextInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 3,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  keypad: {
    gap: 8,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  keyBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 19,
    fontWeight: '800',
  },
  keyControlText: {
    fontSize: 13,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  demoHintBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  demoHintText: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
