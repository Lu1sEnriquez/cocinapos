import { CheckCircle2, Wallet, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { NumericKeyboardAccessory } from '@/ui/NumericKeyboardAccessory';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

const QUICK_OPENING_AMOUNTS = [50000, 100000, 150000, 200000];
const ACCESSORY_ID = 'shift-open-amount-accessory';

interface OpenShiftModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (openingCashCents: number) => void;
  onToast: (message: string) => void;
}

function OpenShiftForm({
  onClose,
  onSubmit,
  onToast,
}: Omit<OpenShiftModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [openingInput, setOpeningInput] = useState('1000.00');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleConfirm = () => {
    const parsed = Number.parseFloat((openingInput || '0').replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) {
      const msg = 'Ingresa un fondo inicial válido.';
      setValidationError(msg);
      onToast(msg);
      return;
    }
    setValidationError(null);
    onSubmit(Math.round(parsed * 100));
  };

  const sheetBody = (
    <View
      style={[
        styles.sheet,
        isFullScreen
          ? [styles.sheetFull, { backgroundColor: colors.canvas }]
          : [
              styles.sheetCard,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ],
      ]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerBadge, { backgroundColor: colors.primarySoft }]}>
            <Wallet size={17} color={colors.primary} />
          </View>
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            Abrir turno de caja
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
          <X size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.helperText, { color: colors.inkSecondary }]}>
            Indica con cuánto efectivo físico inicias el cajón para llevar el arqueo
            exacto del turno.
          </Text>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Fondo inicial en efectivo ($ MXN)
            </Text>
            <TextInput
              value={openingInput}
              onChangeText={(text) => {
                setOpeningInput(text);
                if (validationError) setValidationError(null);
              }}
              keyboardType="decimal-pad"
              inputAccessoryViewID={ACCESSORY_ID}
              selectTextOnFocus
              placeholder="0.00"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.amountInput,
                {
                  borderColor: validationError ? colors.danger : colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
          </View>

          {validationError ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                },
              ]}>
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {validationError}
              </Text>
            </View>
          ) : null}

          <View style={styles.quickRow}>
            {QUICK_OPENING_AMOUNTS.map((cents) => {
              const formattedValue = (cents / 100).toFixed(2);
              const selected = openingInput.trim() === formattedValue;
              return (
                <Pressable
                  key={cents}
                  onPress={() => {
                    setOpeningInput(formattedValue);
                    if (validationError) setValidationError(null);
                  }}
                  style={[
                    styles.quickChip,
                    {
                      borderColor: selected ? colors.primary : colors.borderStrong,
                      backgroundColor: selected
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.quickChipText,
                      { color: selected ? colors.primary : colors.ink },
                    ]}>
                    {formatCurrencyCents(cents)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <Pressable
          onPress={onClose}
          style={[
            styles.cancelBtn,
            { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={handleConfirm}
          style={({ pressed }) => [
            styles.confirmBtn,
            { backgroundColor: colors.primary },
            pressed && { backgroundColor: colors.primaryPressed },
          ]}>
          <CheckCircle2 size={17} color="#FFFFFF" />
          <Text style={styles.confirmText}>Abrir turno</Text>
        </Pressable>
      </View>

      <NumericKeyboardAccessory nativeID={ACCESSORY_ID} />
    </View>
  );

  if (isFullScreen) {
    return (
      <ModalSafeAreaView
        avoidKeyboard
        style={[styles.fullRoot, { backgroundColor: colors.surface }]}>
        {sheetBody}
      </ModalSafeAreaView>
    );
  }

  return (
    <ModalSafeBackdrop isFullScreen={false} avoidKeyboard style={styles.backdrop}>
      {sheetBody}
    </ModalSafeBackdrop>
  );
}

export function OpenShiftModal({
  visible,
  onClose,
  onSubmit,
  onToast,
}: OpenShiftModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={onClose}>
      <OpenShiftForm
        key="open-shift-form"
        onClose={onClose}
        onSubmit={onSubmit}
        onToast={onToast}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    overflow: 'hidden',
  },
  sheetFull: {
    flex: 1,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexShrink: 1,
  },
  body: {
    padding: 16,
    gap: 12,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  amountInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 22,
    fontWeight: '800',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 11,
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
