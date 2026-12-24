import {
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  Hand,
  Send,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/useAppTheme';

interface PosQuickTourOverlayProps {
  visible: boolean;
  onFinish: () => void;
}

const TOUR_STEPS = [
  {
    icon: Hand,
    title: 'Toca para agregar, mantén para nota',
    description:
      'Un toque suma el producto rápido al ticket. Mantén presionado un producto (o tócalo en la lista) para ajustar opciones, cantidad o agregar un comentario.',
    placement: 'center' as const,
  },
  {
    icon: Send,
    title: 'Envía a cocina y gestiona mesas',
    description:
      'Usa «Guardar / Enviar» para mandar la comanda al KDS o tiquetera. Desde arriba puedes abrir Tickets abiertos, cambiar mesa o ver el Croquis.',
    placement: 'top' as const,
  },
  {
    icon: CreditCard,
    title: 'Cobra, divide o aplica cargos',
    description:
      'Al terminar toca «Cobrar» para elegir método de pago, propina, comisión o dividir la cuenta. Puedes repetir esta guía en Configuración → General del TPV.',
    placement: 'bottom' as const,
  },
] as const;

export function PosQuickTourOverlay({
  visible,
  onFinish,
}: PosQuickTourOverlayProps) {
  const { colors } = useAppTheme();
  const [stepIdx, setStepIdx] = useState(0);

  if (!visible) return null;

  const current = TOUR_STEPS[stepIdx];
  const Icon = current.icon;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const handleClose = () => {
    setStepIdx(0);
    onFinish();
  };

  const handleNext = () => {
    if (isLast) {
      handleClose();
      return;
    }
    setStepIdx((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}>
      <View
        style={[
          styles.backdrop,
          current.placement === 'top' && styles.alignTop,
          current.placement === 'bottom' && styles.alignBottom,
        ]}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
          ]}>
          <View style={styles.topRow}>
            <View style={[styles.stepPill, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.stepPillText, { color: colors.primary }]}>
                Guía rápida · {stepIdx + 1}/{TOUR_STEPS.length}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Saltar guía"
              onPress={handleClose}
              style={styles.skipBtn}
              hitSlop={8}>
              <Text style={[styles.skipText, { color: colors.inkMuted }]}>Saltar</Text>
              <X size={15} color={colors.inkMuted} />
            </Pressable>
          </View>

          <View style={styles.contentRow}>
            <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
              <Icon size={22} color={colors.primary} />
            </View>
            <View style={styles.textCol}>
              <Text style={[styles.title, { color: colors.ink }]}>
                {current.title}
              </Text>
              <Text style={[styles.desc, { color: colors.inkSecondary }]}>
                {current.description}
              </Text>
            </View>
          </View>

          <View style={styles.dotsRow}>
            {TOUR_STEPS.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      idx === stepIdx ? colors.primary : colors.borderStrong,
                    width: idx === stepIdx ? 18 : 6,
                  },
                ]}
              />
            ))}
          </View>

          <View style={styles.actionsRow}>
            {stepIdx > 0 ? (
              <Pressable
                onPress={() => setStepIdx((prev) => Math.max(0, prev - 1))}
                style={[
                  styles.backBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <ArrowLeft size={15} color={colors.ink} />
                <Text style={[styles.backText, { color: colors.ink }]}>Atrás</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleNext}
              style={[styles.nextBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.nextText}>
                {isLast ? '¡Entendido!' : 'Siguiente'}
              </Text>
              {isLast ? (
                <Check size={15} color="#FFFFFF" strokeWidth={3} />
              ) : (
                <ArrowRight size={15} color="#FFFFFF" />
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  alignTop: {
    justifyContent: 'flex-start',
    paddingTop: 88,
  },
  alignBottom: {
    justifyContent: 'flex-end',
    paddingBottom: 92,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 18,
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stepPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  skipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  desc: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 999,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  nextText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
