import { AlertTriangle, Eye, Printer } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type {
  ThermalTicketKind,
  ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';

export interface DirectPrintRequest {
  order: PersistedOrderRecord;
  kind: ThermalTicketKind;
  payment?: ThermalTicketPaymentInfo | null;
}

interface UseDirectOrderPrintParams {
  onToast: (message: string) => void;
  onOpenPreview: (req: {
    order: PersistedOrderRecord;
    kind: ThermalTicketKind;
    payment: ThermalTicketPaymentInfo | null;
  }) => void;
}

export function useDirectOrderPrint({
  onToast,
  onOpenPreview,
}: UseDirectOrderPrintParams) {
  const { colors } = useAppTheme();
  const { printers, checkOrderPrintStatus, printOrderTicketLan } = usePosStore();
  const [pendingReprint, setPendingReprint] = useState<{
    order: PersistedOrderRecord;
    kind: ThermalTicketKind;
    payment: ThermalTicketPaymentInfo | null;
    message: string;
  } | null>(null);
  const [reprinting, setReprinting] = useState(false);

  const hasLanPrinter = printers.some(
    (p) => p.isEnabled && p.connectionType === 'TCP_LAN'
  );

  const executeLanPrint = async (
    order: PersistedOrderRecord,
    kind: ThermalTicketKind,
    payment: ThermalTicketPaymentInfo | null,
    forceReprint: boolean
  ) => {
    onToast(forceReprint ? 'Imprimiendo copia...' : 'Imprimiendo ticket...');
    const res = await printOrderTicketLan({
      order,
      kind,
      payment,
      forceReprint,
    });
    if (res.ok) {
      onToast(
        forceReprint
          ? `Copia impresa en ${res.printerName ?? 'impresora'}`
          : `Impreso en ${res.printerName ?? 'impresora'}`
      );
      return;
    }
    if (res.blockedReason === 'IN_FLIGHT') {
      onToast(res.error ?? 'Ya se está imprimiendo este ticket.');
      return;
    }
    if (res.blockedReason === 'ALREADY_PRINTED') {
      setPendingReprint({
        order,
        kind,
        payment,
        message:
          res.error ?? 'Este ticket ya fue impreso. ¿Deseas imprimir una copia?',
      });
      return;
    }
    onToast(res.error ?? 'No se pudo imprimir en la impresora.');
    onOpenPreview({ order, kind, payment });
  };

  const requestDirectPrint = async ({
    order,
    kind,
    payment = null,
  }: DirectPrintRequest) => {
    const guard = checkOrderPrintStatus(order, kind);
    if (guard.status === 'IN_FLIGHT') {
      onToast(guard.message);
      return;
    }

    if (!hasLanPrinter) {
      onOpenPreview({ order, kind, payment });
      return;
    }

    if (guard.status === 'ALREADY_PRINTED') {
      setPendingReprint({
        order,
        kind,
        payment,
        message: guard.message,
      });
      return;
    }

    await executeLanPrint(order, kind, payment, false);
  };

  const reprintDialog = pendingReprint ? (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!reprinting) setPendingReprint(null);
      }}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View
            style={[styles.iconCircle, { backgroundColor: colors.warningSoft }]}>
            <AlertTriangle size={24} color={colors.warning} />
          </View>
          <Text style={[styles.title, { color: colors.ink }]}>
            Ticket ya impreso
          </Text>
          <Text style={[styles.message, { color: colors.inkSecondary }]}>
            {pendingReprint.message}
          </Text>

          <View style={styles.actions}>
            <Pressable
              disabled={reprinting}
              onPress={() => setPendingReprint(null)}
              style={[
                styles.secondaryBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Text style={[styles.secondaryText, { color: colors.ink }]}>
                Cancelar
              </Text>
            </Pressable>

            <Pressable
              disabled={reprinting}
              onPress={() => {
                const snap = pendingReprint;
                setPendingReprint(null);
                onOpenPreview({
                  order: snap.order,
                  kind: snap.kind,
                  payment: snap.payment,
                });
              }}
              style={[
                styles.secondaryBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Eye size={15} color={colors.inkSecondary} />
              <Text style={[styles.secondaryText, { color: colors.ink }]}>
                Ver
              </Text>
            </Pressable>

            <Pressable
              disabled={reprinting}
              onPress={async () => {
                const snap = pendingReprint;
                setReprinting(true);
                try {
                  setPendingReprint(null);
                  await executeLanPrint(snap.order, snap.kind, snap.payment, true);
                } finally {
                  setReprinting(false);
                }
              }}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary },
                reprinting && { opacity: 0.6 },
              ]}>
              <Printer size={15} color="#FFFFFF" />
              <Text style={styles.primaryText}>Imprimir copia</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  ) : null;

  return {
    hasLanPrinter,
    requestDirectPrint,
    reprintDialog,
  };
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.54)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    width: '100%',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
