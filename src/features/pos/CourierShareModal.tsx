import * as Clipboard from 'expo-clipboard';
import {
  Bike,
  Copy,
  ExternalLink,
  MapPin,
  Send,
  Share2,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import type { SeedCustomer } from '@/data/seed/taqueriaSeed';
import {
  buildCourierWhatsappMessage,
  buildCourierWhatsappUrl,
  extractOrderMapsUrl,
} from '@/domain/online-menu/courierDispatch';
import type { OnlineMenuCourierContact } from '@/domain/online-menu/onlineMenu';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

interface CourierShareModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  customer: SeedCustomer | null;
  diningOptionName?: string | null;
  storeName: string;
  couriers: readonly OnlineMenuCourierContact[];
  onClose: () => void;
  onFeedback?: (msg: string) => void;
}

export function CourierShareModal({
  visible,
  order,
  customer,
  diningOptionName,
  storeName,
  couriers,
  onClose,
  onFeedback,
}: CourierShareModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 720;
  const [copied, setCopied] = useState(false);

  const message = useMemo(() => {
    if (!order) return '';
    return buildCourierWhatsappMessage({ storeName, order, customer, diningOptionName });
  }, [storeName, order, customer, diningOptionName]);

  const mapsUrl = useMemo(() => {
    if (!order) return null;
    return extractOrderMapsUrl(order.notes, customer?.notes);
  }, [order, customer]);

  if (!visible || !order) return null;

  const openWhatsapp = async (courierPhone?: string | null) => {
    const url = buildCourierWhatsappUrl(courierPhone, message);
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(url);
      }
      onFeedback?.('Resumen listo en WhatsApp para el repartidor');
      onClose();
    } catch {
      onFeedback?.('No se pudo abrir WhatsApp en este dispositivo');
    }
  };

  const handleCopy = async () => {
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(message);
      } else {
        await Clipboard.setStringAsync(message);
      }
      setCopied(true);
      onFeedback?.('Resumen de entrega copiado al portapapeles');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onFeedback?.('No se pudo copiar el resumen');
    }
  };

  const handleNativeShare = async () => {
    try {
      await Share.share({ message });
    } catch {
      // User dismissed
    }
  };

  const handleOpenMaps = async () => {
    if (!mapsUrl) return;
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(mapsUrl, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(mapsUrl);
      }
    } catch {
      onFeedback?.('No se pudo abrir el mapa');
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType={isFullScreen ? 'slide' : 'fade'}
      onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(22, 163, 74, 0.14)' }]}>
                <Bike size={18} color="#15803D" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                  Enviar pedido a repartidor
                </Text>
                <Text style={[styles.subtitle, { color: colors.inkMuted }]} numberOfLines={1}>
                  {order.orderName || `#${order.displayNumber}`}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}
              hitSlop={8}>
              <X size={18} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {mapsUrl ? (
              <Pressable
                onPress={() => void handleOpenMaps()}
                style={[
                  styles.mapBtn,
                  {
                    backgroundColor: 'rgba(22, 163, 74, 0.12)',
                    borderColor: 'rgba(22, 163, 74, 0.35)',
                  },
                ]}>
                <MapPin size={14} color="#15803D" />
                <Text style={styles.mapBtnText}>Abrir ubicación en Google Maps</Text>
                <ExternalLink size={13} color="#15803D" />
              </Pressable>
            ) : null}

            <View
              style={[
                styles.previewBox,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}>
              <Text style={[styles.previewLabel, { color: colors.inkMuted }]}>
                Vista previa del mensaje
              </Text>
              <Text style={[styles.previewText, { color: colors.ink }]} selectable>
                {message}
              </Text>
            </View>

            {couriers.length > 0 ? (
              <View style={styles.couriersSection}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Tus repartidores guardados
                </Text>
                {couriers.map((cour) => (
                  <Pressable
                    key={cour.id}
                    onPress={() => void openWhatsapp(cour.phone)}
                    style={[styles.courierBtn, { backgroundColor: '#16A34A' }]}>
                    <Send size={15} color="#FFFFFF" />
                    <Text style={styles.courierBtnText}>
                      WhatsApp a {cour.name} (+{cour.phone})
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.footer,
              { borderTopColor: colors.border, backgroundColor: colors.surface },
            ]}>
            <Pressable
              onPress={() => void openWhatsapp(null)}
              style={[styles.primaryWaBtn, { backgroundColor: '#16A34A' }]}>
              <Send size={16} color="#FFFFFF" />
              <Text style={styles.primaryWaBtnText}>
                Elegir chat / grupo en WhatsApp
              </Text>
            </Pressable>

            <View style={styles.secondaryRow}>
              <Pressable
                onPress={() => void handleCopy()}
                style={[
                  styles.secondaryBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Copy size={15} color={colors.ink} />
                <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                  {copied ? '¡Copiado!' : 'Copiar texto'}
                </Text>
              </Pressable>

              {Platform.OS !== 'web' ? (
                <Pressable
                  onPress={() => void handleNativeShare()}
                  style={[
                    styles.secondaryBtn,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Share2 size={15} color={colors.ink} />
                  <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                    Compartir
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </ModalSafeBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '86%',
    borderRadius: 18,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    maxHeight: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 12,
  },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  mapBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
  },
  previewBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  previewLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  previewText: {
    fontSize: 13,
    lineHeight: 19,
  },
  couriersSection: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  courierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 11,
  },
  courierBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    gap: 8,
  },
  primaryWaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryWaBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
