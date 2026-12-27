import {
  ArrowLeft,
  ArrowRight,
  Check,
  CloudUpload,
  KeyRound,
  MessageSquare,
  QrCode,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/useAppTheme';

interface OnlineMenuTourModalProps {
  visible: boolean;
  onClose: () => void;
}

const MENU_TOUR_STEPS = [
  {
    icon: KeyRound,
    title: '1. Activa tu menú en 1 minuto',
    description:
      'El asistente guiado te pide tu código de activación, tu enlace público y tu número de WhatsApp con código de país para que quede listo desde la primera vez.',
  },
  {
    icon: MessageSquare,
    title: '2. Recibe pedidos por WhatsApp',
    description:
      'Tus clientes eligen platillos, extras y notas desde su celular y te mandan el pedido armado directo a tu WhatsApp. Los QR de mesa se abren solo para consulta.',
  },
  {
    icon: QrCode,
    title: '3. Promos visuales y placas QR',
    description:
      'Destaca tu mejor combo con foto y precio anterior en «Estilo, promos y vista previa», y descarga o comparte los QR personalizados de cada mesa.',
  },
  {
    icon: CloudUpload,
    title: '4. Publica cuando actualices precios',
    description:
      'Cada vez que cambies un precio, foto o promoción en CocinaPOS, toca «Publicar cambios» y tu carta en línea se actualiza al instante para todos.',
  },
] as const;

export function OnlineMenuTourModal({
  visible,
  onClose,
}: OnlineMenuTourModalProps) {
  const { colors } = useAppTheme();
  const [stepIdx, setStepIdx] = useState(0);

  if (!visible) return null;

  const current = MENU_TOUR_STEPS[stepIdx];
  const Icon = current.icon;
  const isLast = stepIdx === MENU_TOUR_STEPS.length - 1;

  const handleClose = () => {
    setStepIdx(0);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
          ]}>
          <View style={styles.topRow}>
            <View style={[styles.stepPill, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.stepPillText, { color: colors.primary }]}>
                Guía menú web · {stepIdx + 1}/{MENU_TOUR_STEPS.length}
              </Text>
            </View>
            <Pressable onPress={handleClose} hitSlop={8}>
              <X size={19} color={colors.inkMuted} />
            </Pressable>
          </View>

          <View style={styles.bodyRow}>
            <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
              <Icon size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.title, { color: colors.ink }]}>
                {current.title}
              </Text>
              <Text style={[styles.desc, { color: colors.inkSecondary }]}>
                {current.description}
              </Text>
            </View>
          </View>

          <View style={styles.dotsRow}>
            {MENU_TOUR_STEPS.map((_, idx) => (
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

          <View style={styles.footerRow}>
            {stepIdx > 0 ? (
              <Pressable
                onPress={() => setStepIdx((p) => Math.max(0, p - 1))}
                style={[
                  styles.navBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <ArrowLeft size={15} color={colors.ink} />
                <Text style={[styles.navBtnText, { color: colors.ink }]}>
                  Anterior
                </Text>
              </Pressable>
            ) : (
              <Pressable onPress={handleClose} style={styles.skipBtn}>
                <Text style={[styles.skipText, { color: colors.inkMuted }]}>
                  Omitir
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                if (isLast) handleClose();
                else setStepIdx((p) => Math.min(MENU_TOUR_STEPS.length - 1, p + 1));
              }}
              style={[styles.nextBtn, { backgroundColor: colors.primary }]}>
              {isLast ? (
                <Check size={15} color="#FFFFFF" />
              ) : (
                <ArrowRight size={15} color="#FFFFFF" />
              )}
              <Text style={styles.nextBtnText}>
                {isLast ? '¡Entendido!' : 'Siguiente'}
              </Text>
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
    backgroundColor: 'rgba(15, 23, 30, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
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
  },
  stepPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stepPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: '900',
  },
  desc: {
    fontSize: 13,
    lineHeight: 19,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    height: 6,
    borderRadius: 999,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  navBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  skipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  nextBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
