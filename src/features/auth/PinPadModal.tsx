import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  authenticateByPin,
  hasDefaultDemoPins,
  ROLE_LABELS_ES,
  type ProtectedAction,
  type StaffMember,
} from '@/domain/auth/pinAuth';
import { AppBrandLogo } from '@/ui/AppBrandLogo';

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
  ['EMPTY', '0', 'BACK'],
] as const;

const ACCENT_GREEN = '#4ADE80';

function PinPadModalContent({
  title,
  subtitle,
  requiredAction,
  staffMembers,
  onClose,
  onAuthorized,
}: Omit<PinPadModalProps, 'visible'>) {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeMembers = staffMembers.filter((m) => m.isActive);
  const maxActivePinLength = activeMembers.reduce(
    (max, m) => Math.max(max, m.pin.length),
    4
  );
  const dotCount = Math.max(4, Math.min(6, Math.max(pinInput.length, 4)));

  const evaluateCandidate = (candidatePin: string) => {
    const result = authenticateByPin(staffMembers, candidatePin, requiredAction);
    if (result.ok) {
      setErrorMsg(null);
      onAuthorized(result.member);
      return;
    }

    if (result.reason === 'INSUFFICIENT_ROLE' && result.member) {
      setErrorMsg(
        `${result.member.name} (${ROLE_LABELS_ES[result.member.role]}) no tiene permiso para esta acción.`
      );
      setPinInput('');
      return;
    }

    const hasLongerPin = activeMembers.some(
      (m) => m.pin.length > candidatePin.length
    );
    if (hasLongerPin && candidatePin.length < maxActivePinLength) {
      return;
    }

    setErrorMsg('PIN incorrecto');
    setPinInput('');
  };

  const handleKeyPress = (key: string) => {
    if (key === 'EMPTY') {
      if (pinInput.length > 0) {
        setPinInput('');
        setErrorMsg(null);
      }
      return;
    }
    if (key === 'BACK') {
      setErrorMsg(null);
      setPinInput((prev) => prev.slice(0, -1));
      return;
    }

    setErrorMsg(null);
    const nextPin = pinInput.length < 6 ? `${pinInput}${key}` : pinInput;
    setPinInput(nextPin);

    if (nextPin.length >= 4) {
      evaluateCandidate(nextPin);
    }
  };

  const showDemoHint = hasDefaultDemoPins(staffMembers);

  return (
    <SafeAreaView style={styles.screen}>
      {/* Top close action */}
      <View style={styles.topRow}>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [
            styles.closeBtn,
            pressed && { backgroundColor: 'rgba(255,255,255,0.14)' },
          ]}
          hitSlop={10}>
          <X size={22} color="rgba(255,255,255,0.82)" />
        </Pressable>
      </View>

      {/* Upper brand & PIN indicator section */}
      <View style={styles.heroArea}>
        <AppBrandLogo variant="dark" accentColor={ACCENT_GREEN} />

        <View style={styles.promptWrap}>
          <Text style={styles.promptTitle}>
            {title || 'Introduzca el PIN'}
          </Text>
          {subtitle ? (
            <Text style={styles.promptSub} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.dotsRow}>
          {Array.from({ length: dotCount }).map((_, idx) => {
            const filled = idx < pinInput.length;
            return (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    borderColor: errorMsg ? '#F87171' : ACCENT_GREEN,
                    backgroundColor: filled ? ACCENT_GREEN : 'transparent',
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={styles.feedbackSlot}>
          {errorMsg ? (
            <Text style={styles.errorText}>{errorMsg}</Text>
          ) : showDemoHint ? (
            <Text style={styles.demoHintText}>
              Admin 1234 · Caja 1111 · Mesero 2222 · Cocina 3333
            </Text>
          ) : null}
        </View>
      </View>

      {/* Edge-to-edge full-height numeric keypad grid */}
      <View style={styles.keypadWrap}>
        <View style={styles.keypadGrid}>
          {KEYPAD_ROWS.map((row, rIdx) => (
            <View key={rIdx} style={styles.keyRow}>
              {row.map((key, cIdx) => {
                const isEmptySlot = key === 'EMPTY';
                const isBack = key === 'BACK';
                const label = isEmptySlot
                  ? pinInput.length > 0
                    ? 'Limpiar'
                    : ''
                  : isBack
                    ? 'Borrar'
                    : key;

                return (
                  <Pressable
                    key={key}
                    disabled={isEmptySlot && pinInput.length === 0}
                    onPress={() => handleKeyPress(key)}
                    style={({ pressed }) => [
                      styles.keyCell,
                      cIdx < 2 && styles.keyCellRightBorder,
                      rIdx < KEYPAD_ROWS.length - 1 && styles.keyCellBottomBorder,
                      pressed &&
                        !(isEmptySlot && pinInput.length === 0) &&
                        styles.keyCellPressed,
                    ]}>
                    {label ? (
                      <Text
                        style={[
                          styles.keyLabel,
                          (isBack || isEmptySlot) && styles.keyActionLabel,
                        ]}>
                        {label}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

export function PinPadModal({ visible, ...rest }: PinPadModalProps) {
  if (!visible) return null;
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={rest.onClose}>
      <PinPadModalContent {...rest} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#222426',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroArea: {
    flex: 0.42,
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 16,
  },
  promptWrap: {
    alignItems: 'center',
    gap: 4,
  },
  promptTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  promptSub: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 320,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingVertical: 2,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 2,
  },
  feedbackSlot: {
    minHeight: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  demoHintText: {
    color: 'rgba(255,255,255,0.42)',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  keypadWrap: {
    flex: 0.58,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  keypadGrid: {
    flex: 1,
    backgroundColor: '#292C2F',
  },
  keyRow: {
    flex: 1,
    flexDirection: 'row',
  },
  keyCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyCellRightBorder: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: 'rgba(255,255,255,0.08)',
  },
  keyCellBottomBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  keyCellPressed: {
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  keyLabel: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  keyActionLabel: {
    fontSize: 20,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.88)',
  },
});
