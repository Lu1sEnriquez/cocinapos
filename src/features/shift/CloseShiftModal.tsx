import { Lock, X } from 'lucide-react-native';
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

const ACCESSORY_ID = 'shift-close-amount-accessory';

interface CloseShiftModalProps {
  visible: boolean;
  expectedCashCents: number;
  totalSalesCents: number;
  paymentsCount: number;
  onClose: () => void;
  onSubmit: (input: { countedCashCents: number; notes: string | null }) => void;
  onToast: (message: string) => void;
}

function CloseShiftForm({
  expectedCashCents,
  totalSalesCents,
  paymentsCount,
  onClose,
  onSubmit,
  onToast,
}: Omit<CloseShiftModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [countedInput, setCountedInput] = useState(() =>
    (expectedCashCents / 100).toFixed(2)
  );
  const [closingNotes, setClosingNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const parsedPesos = Number.parseFloat(countedInput.replace(',', '.'));
  const countedCashCents =
    countedInput.trim().length > 0 && Number.isFinite(parsedPesos) && parsedPesos >= 0
      ? Math.round(parsedPesos * 100)
      : null;

  const differenceCents =
    countedCashCents !== null ? countedCashCents - expectedCashCents : null;

  const handleConfirm = () => {
    if (countedCashCents === null) {
      const msg = 'Ingresa el efectivo contado físicamente en caja.';
      setValidationError(msg);
      onToast(msg);
      return;
    }
    setValidationError(null);
    onSubmit({
      countedCashCents,
      notes: closingNotes.trim() || null,
    });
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
          <View style={[styles.headerBadge, { backgroundColor: colors.dangerSoft }]}>
            <Lock size={16} color={colors.danger} />
          </View>
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            Cerrar turno (Corte Z)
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
            styles.expectedCard,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primaryBorder,
            },
          ]}>
          <View style={styles.expectedTop}>
            <Text style={[styles.expectedLabel, { color: colors.primary }]}>
              Efectivo esperado en caja
            </Text>
            <Text style={[styles.expectedMeta, { color: colors.inkSecondary }]}>
              Ventas: {formatCurrencyCents(totalSalesCents)} ({paymentsCount} cobros)
            </Text>
          </View>
          <Text style={[styles.expectedValue, { color: colors.primary }]}>
            {formatCurrencyCents(expectedCashCents)}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.labelRow}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Efectivo contado físicamente ($ MXN)
            </Text>
            <Pressable
              onPress={() => setCountedInput((expectedCashCents / 100).toFixed(2))}
              style={[
                styles.matchBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Text style={[styles.matchBtnText, { color: colors.primary }]}>
                Igualar esperado
              </Text>
            </Pressable>
          </View>

          <TextInput
            value={countedInput}
            onChangeText={(text) => {
              setCountedInput(text);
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

          {differenceCents !== null ? (
            <View
              style={[
                styles.diffBanner,
                {
                  backgroundColor:
                    differenceCents === 0
                      ? colors.successSoft
                      : differenceCents < 0
                        ? colors.dangerSoft
                        : colors.warningSoft,
                  borderColor:
                    differenceCents === 0
                      ? colors.successBorder
                      : differenceCents < 0
                        ? colors.dangerBorder
                        : colors.warningBorder,
                },
              ]}>
              <Text
                style={[
                  styles.diffLabel,
                  {
                    color:
                      differenceCents === 0
                        ? colors.success
                        : differenceCents < 0
                          ? colors.danger
                          : colors.warning,
                  },
                ]}>
                {differenceCents === 0
                  ? 'Caja cuadrada exactamente'
                  : differenceCents < 0
                    ? 'Faltante en caja'
                    : 'Sobrante en caja'}
              </Text>
              <Text
                style={[
                  styles.diffValue,
                  {
                    color:
                      differenceCents === 0
                        ? colors.success
                        : differenceCents < 0
                          ? colors.danger
                          : colors.warning,
                  },
                ]}>
                {differenceCents > 0 ? '+' : ''}
                {formatCurrencyCents(differenceCents)}
              </Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>
              Nota de cierre (opcional)
            </Text>
            <TextInput
              value={closingNotes}
              onChangeText={setClosingNotes}
              placeholder="Ej. Todo en orden, faltó cambio en monedas..."
              placeholderTextColor={colors.inkMuted}
              returnKeyType="done"
              style={[
                styles.textInput,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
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
          style={[styles.confirmBtn, { backgroundColor: colors.primary }]}>
          <Lock size={16} color="#FFFFFF" />
          <Text style={styles.confirmText}>Confirmar cierre de turno</Text>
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

export function CloseShiftModal({
  visible,
  expectedCashCents,
  totalSalesCents,
  paymentsCount,
  onClose,
  onSubmit,
  onToast,
}: CloseShiftModalProps) {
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
      <CloseShiftForm
        key={`close-shift-${expectedCashCents}`}
        expectedCashCents={expectedCashCents}
        totalSalesCents={totalSalesCents}
        paymentsCount={paymentsCount}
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
    maxWidth: 500,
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
  expectedCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  expectedTop: {
    flex: 1,
    gap: 2,
  },
  expectedLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  expectedMeta: {
    fontSize: 12,
  },
  expectedValue: {
    fontSize: 22,
    fontWeight: '900',
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  matchBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  matchBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  amountInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 22,
    fontWeight: '800',
  },
  diffBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  diffLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  diffValue: {
    fontSize: 15,
    fontWeight: '900',
  },
  field: {
    gap: 6,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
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
