import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Printer,
  RefreshCw,
  Settings,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatFriendlyPrintError } from '@/domain/printing/printErrors';
import { useAppTheme } from '@/ui/useAppTheme';

interface PrintFailureSheetProps {
  visible: boolean;
  printerName?: string | null;
  rawError: string | null;
  paymentSaved?: boolean;
  retrying?: boolean;
  onRetry: () => void;
  onOpenPrinters: () => void;
  onClose: () => void;
}

/**
 * Calm amber bottom sheet shown when thermal printing fails.
 * Reassures the cashier that the payment was already saved, translates technical
 * errors into plain Spanish, and offers Retry / Printers / Continue without printing.
 */
export function PrintFailureSheet({
  visible,
  printerName,
  rawError,
  paymentSaved = true,
  retrying = false,
  onRetry,
  onOpenPrinters,
  onClose,
}: PrintFailureSheetProps) {
  const { colors } = useAppTheme();
  const [showDetail, setShowDetail] = useState(false);

  if (!visible) return null;

  const friendly = formatFriendlyPrintError(rawError, printerName);

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}>
            <Printer size={26} color={colors.warning} />
          </View>

          <Text style={[styles.title, { color: colors.ink }]}>{friendly.title}</Text>

          {paymentSaved ? (
            <View
              style={[
                styles.savedPill,
                {
                  backgroundColor: colors.successSoft,
                  borderColor: colors.successBorder,
                },
              ]}>
              <CheckCircle2 size={14} color={colors.success} />
              <Text style={[styles.savedPillText, { color: colors.success }]}>
                El cobro SÍ se guardó correctamente
              </Text>
            </View>
          ) : null}

          <Text style={[styles.message, { color: colors.inkSecondary }]}>
            {friendly.message}
          </Text>
          <Text style={[styles.hint, { color: colors.inkMuted }]}>{friendly.hint}</Text>

          {friendly.technicalDetail ? (
            <View style={styles.detailWrap}>
              <Pressable
                onPress={() => setShowDetail((v) => !v)}
                style={styles.detailToggle}>
                <Text style={[styles.detailToggleText, { color: colors.inkMuted }]}>
                  {showDetail ? 'Ocultar detalle técnico' : 'Ver detalle técnico'}
                </Text>
                {showDetail ? (
                  <ChevronUp size={14} color={colors.inkMuted} />
                ) : (
                  <ChevronDown size={14} color={colors.inkMuted} />
                )}
              </Pressable>
              {showDetail ? (
                <View
                  style={[
                    styles.detailBox,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}>
                  <Text style={[styles.detailText, { color: colors.inkSecondary }]}>
                    {friendly.technicalDetail}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              disabled={retrying}
              onPress={onRetry}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: retrying || pressed ? 0.8 : 1,
                },
              ]}>
              {retrying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <RefreshCw size={16} color="#FFFFFF" />
              )}
              <Text style={styles.primaryBtnText}>
                {retrying ? 'Reintentando...' : 'Reintentar impresión'}
              </Text>
            </Pressable>

            <Pressable
              disabled={retrying}
              onPress={onOpenPrinters}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.borderStrong,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              <Settings size={15} color={colors.ink} />
              <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                Revisar impresoras
              </Text>
            </Pressable>

            <Pressable onPress={onClose} style={styles.dismissBtn}>
              <Text style={[styles.dismissBtnText, { color: colors.inkSecondary }]}>
                Continuar sin imprimir
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.56)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 28,
    alignItems: 'center',
    gap: 8,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 2,
  },
  savedPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 4,
  },
  hint: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  detailWrap: {
    width: '100%',
    alignItems: 'center',
    marginTop: 2,
  },
  detailToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  detailToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailBox: {
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    marginTop: 4,
  },
  detailText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  actions: {
    width: '100%',
    gap: 9,
    marginTop: 12,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dismissBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  dismissBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
