import { ArrowDownCircle, ArrowUpCircle, X } from 'lucide-react-native';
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
import type { CashMovementType } from '@/domain/shifts/shift';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { NumericKeyboardAccessory } from '@/ui/NumericKeyboardAccessory';
import { useAppTheme } from '@/ui/useAppTheme';

const QUICK_PAY_OUT_REASONS = [
  'Pago a proveedor',
  'Compra de hielo / insumos',
  'Retiro parcial de caja',
];
const QUICK_PAY_IN_REASONS = [
  'Cambio / Morralla',
  'Aporte a fondo de caja',
];
const ACCESSORY_ID = 'shift-movement-amount-accessory';

interface CashMovementModalProps {
  visible: boolean;
  initialType: CashMovementType;
  onClose: () => void;
  onSubmit: (input: {
    type: CashMovementType;
    amountCents: number;
    reason: string;
  }) => void;
  onToast: (message: string) => void;
}

function CashMovementForm({
  initialType,
  onClose,
  onSubmit,
  onToast,
}: Omit<CashMovementModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [movementType, setMovementType] = useState<CashMovementType>(initialType);
  const [amountInput, setAmountInput] = useState('');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const quickReasons =
    movementType === 'PAY_IN' ? QUICK_PAY_IN_REASONS : QUICK_PAY_OUT_REASONS;
  const isPayIn = movementType === 'PAY_IN';
  const accentColor = isPayIn ? colors.success : colors.danger;

  const handleConfirm = () => {
    const parsed = Number.parseFloat(amountInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      const msg = 'Ingresa un monto mayor a $0.00';
      setValidationError(msg);
      onToast(msg);
      return;
    }
    if (!reason.trim()) {
      const msg = 'Escribe el motivo del movimiento';
      setValidationError(msg);
      onToast(msg);
      return;
    }
    setValidationError(null);
    onSubmit({
      type: movementType,
      amountCents: Math.round(parsed * 100),
      reason: reason.trim(),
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
          {isPayIn ? (
            <ArrowUpCircle size={20} color={colors.success} />
          ) : (
            <ArrowDownCircle size={20} color={colors.danger} />
          )}
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            {isPayIn ? 'Registrar entrada de efectivo' : 'Registrar salida / gasto'}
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
          <Text style={[styles.label, { color: colors.ink }]}>Tipo de movimiento</Text>
          <View style={styles.toggleRow}>
            <Pressable
              onPress={() => {
                setMovementType('PAY_OUT');
                setReason('');
              }}
              style={[
                styles.toggleBtn,
                {
                  borderColor:
                    movementType === 'PAY_OUT' ? colors.danger : colors.borderStrong,
                  backgroundColor:
                    movementType === 'PAY_OUT'
                      ? colors.dangerSoft
                      : colors.surfaceSubtle,
                },
              ]}>
              <ArrowDownCircle
                size={16}
                color={movementType === 'PAY_OUT' ? colors.danger : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.toggleText,
                  { color: movementType === 'PAY_OUT' ? colors.danger : colors.ink },
                ]}>
                Salida / Gasto
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setMovementType('PAY_IN');
                setReason('');
              }}
              style={[
                styles.toggleBtn,
                {
                  borderColor:
                    movementType === 'PAY_IN' ? colors.success : colors.borderStrong,
                  backgroundColor:
                    movementType === 'PAY_IN'
                      ? colors.successSoft
                      : colors.surfaceSubtle,
                },
              ]}>
              <ArrowUpCircle
                size={16}
                color={movementType === 'PAY_IN' ? colors.success : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.toggleText,
                  { color: movementType === 'PAY_IN' ? colors.success : colors.ink },
                ]}>
                Entrada
              </Text>
            </Pressable>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Monto ($ MXN)</Text>
            <TextInput
              value={amountInput}
              onChangeText={(text) => {
                setAmountInput(text);
                if (validationError) setValidationError(null);
              }}
              placeholder="0.00"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              inputAccessoryViewID={ACCESSORY_ID}
              style={[
                styles.amountInput,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.ink,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Motivo rápido</Text>
            <View style={styles.quickRow}>
              {quickReasons.map((item) => {
                const selected = reason === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setReason(item);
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
                        { color: selected ? colors.primary : colors.inkSecondary },
                      ]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.ink }]}>Detalle del motivo</Text>
            <TextInput
              value={reason}
              onChangeText={(text) => {
                setReason(text);
                if (validationError) setValidationError(null);
              }}
              placeholder={
                isPayIn
                  ? 'Ej. Cambio en billetes, aporte inicial...'
                  : 'Ej. Compra de tortillas, pago proveedor...'
              }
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
          style={[styles.confirmBtn, { backgroundColor: accentColor }]}>
          {isPayIn ? (
            <ArrowUpCircle size={17} color="#FFFFFF" />
          ) : (
            <ArrowDownCircle size={17} color="#FFFFFF" />
          )}
          <Text style={styles.confirmText}>
            {isPayIn ? 'Registrar entrada' : 'Registrar salida'}
          </Text>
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

export function CashMovementModal({
  visible,
  initialType,
  onClose,
  onSubmit,
  onToast,
}: CashMovementModalProps) {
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
      <CashMovementForm
        key={`cash-movement-${initialType}`}
        initialType={initialType}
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
    gap: 8,
    flexShrink: 1,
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
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '800',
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
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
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
