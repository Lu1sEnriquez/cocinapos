import { Bell, Check, CheckCheck, ChevronRight, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { ReadyOrderAlert } from '@/domain/kitchen/waiterRound';
import { useAppTheme } from '@/ui/useAppTheme';

interface ReadyAlertsBannerProps {
  alerts: readonly ReadyOrderAlert[];
  onOpenOrder: (orderId: string) => void;
  onServeOrder: (alert: ReadyOrderAlert) => void;
}

export function ReadyAlertsBanner({
  alerts,
  onOpenOrder,
  onServeOrder,
}: ReadyAlertsBannerProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isTablet = width >= 780;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [slideAnim] = useState(() => new Animated.Value(0));
  const prevCountRef = useRef(0);

  const effectiveSheetOpen = sheetOpen && alerts.length > 0;

  useEffect(() => {
    if (alerts.length > prevCountRef.current) {
      pulseAnim.setValue(0.94);
      Animated.sequence([
        Animated.spring(pulseAnim, {
          toValue: 1.03,
          friction: 4,
          tension: 180,
          useNativeDriver: false,
        }),
        Animated.spring(pulseAnim, {
          toValue: 1,
          friction: 5,
          tension: 160,
          useNativeDriver: false,
        }),
      ]).start();
    }
    prevCountRef.current = alerts.length;
  }, [alerts.length, pulseAnim]);

  useEffect(() => {
    if (!effectiveSheetOpen) return;
    slideAnim.setValue(0);
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [effectiveSheetOpen, slideAnim]);

  if (alerts.length === 0) return null;

  const totalReadyItems = alerts.reduce((sum, a) => sum + a.readyCount, 0);
  const singleAlert = alerts.length === 1 ? alerts[0] : null;
  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [260, 0],
  });

  return (
    <>
      <Animated.View
        style={[
          styles.bannerWrap,
          {
            backgroundColor: colors.successSoft,
            borderBottomColor: colors.successBorder,
            transform: [{ scale: pulseAnim }],
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver pedidos listos para servir"
          onPress={() => setSheetOpen(true)}
          style={({ pressed }) => [
            styles.bannerTrigger,
            pressed && { opacity: 0.85 },
          ]}>
          <View style={styles.bannerLeft}>
            <View
              style={[styles.bellCircle, { backgroundColor: colors.success }]}>
              <Bell size={15} color="#FFFFFF" />
            </View>
            <View style={styles.bannerTextCol}>
              <Text
                style={[styles.bannerTitle, { color: colors.success }]}
                numberOfLines={1}>
                {singleAlert
                  ? `${singleAlert.title} · ${singleAlert.readyCount} ${
                      singleAlert.readyCount === 1 ? 'listo' : 'listos'
                    }`
                  : `${alerts.length} pedidos listos (${totalReadyItems} platillos)`}
              </Text>
              <Text
                style={[styles.bannerSub, { color: colors.inkSecondary }]}
                numberOfLines={1}>
                Toca para ver y servir rápido
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.openSheetPill,
              { backgroundColor: colors.success },
            ]}>
            <Text style={styles.openSheetText}>Servir</Text>
            <ChevronRight size={14} color="#FFFFFF" />
          </View>
        </Pressable>
      </Animated.View>

      <Modal
        visible={effectiveSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSheetOpen(false)}>
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setSheetOpen(false)}>
          <Animated.View
            style={[
              styles.sheetCard,
              isTablet && styles.sheetCardTablet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                transform: [{ translateY }],
              },
            ]}>
            <Pressable onPress={(e) => e.stopPropagation()} style={styles.sheetInner}>
              <View style={styles.grabberWrap}>
                <View
                  style={[
                    styles.grabber,
                    { backgroundColor: colors.borderStrong },
                  ]}
                />
              </View>

              <View
                style={[
                  styles.sheetHeader,
                  { borderBottomColor: colors.border },
                ]}>
                <View style={styles.sheetHeaderLeft}>
                  <View
                    style={[
                      styles.sheetIconCircle,
                      { backgroundColor: colors.successSoft },
                    ]}>
                    <Bell size={18} color={colors.success} />
                  </View>
                  <View>
                    <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                      Listos para servir ({alerts.length})
                    </Text>
                    <Text
                      style={[
                        styles.sheetSubtitle,
                        { color: colors.inkSecondary },
                      ]}>
                      {totalReadyItems}{' '}
                      {totalReadyItems === 1
                        ? 'platillo esperando'
                        : 'platillos esperando'}{' '}
                      entrega
                    </Text>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar lista de pedidos listos"
                  onPress={() => setSheetOpen(false)}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                  hitSlop={8}>
                  <X size={18} color={colors.inkSecondary} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.sheetScroll}
                contentContainerStyle={styles.sheetList}>
                {alerts.map((alert) => (
                  <View
                    key={alert.orderId}
                    style={[
                      styles.alertCard,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.successBorder,
                      },
                    ]}>
                    <View style={styles.alertCardTop}>
                      <View style={styles.alertCardInfo}>
                        <Text
                          style={[styles.alertCardTitle, { color: colors.ink }]}
                          numberOfLines={1}>
                          {alert.title}
                        </Text>
                        <Text
                          style={[
                            styles.alertCardMeta,
                            { color: colors.success },
                          ]}>
                          {alert.readyCount}{' '}
                          {alert.readyCount === 1
                            ? 'platillo listo'
                            : 'platillos listos'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.alertCardActions}>
                      <Pressable
                        onPress={() => {
                          setSheetOpen(false);
                          onOpenOrder(alert.orderId);
                        }}
                        style={({ pressed }) => [
                          styles.cardOpenBtn,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.borderStrong,
                          },
                          pressed && { opacity: 0.8 },
                        ]}>
                        <Text
                          style={[styles.cardOpenText, { color: colors.ink }]}>
                          Abrir ticket
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => onServeOrder(alert)}
                        style={({ pressed }) => [
                          styles.cardServeBtn,
                          { backgroundColor: colors.success },
                          pressed && { opacity: 0.85 },
                        ]}>
                        <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
                        <Text style={styles.cardServeText}>Servir</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {alerts.length >= 2 ? (
                <View
                  style={[
                    styles.sheetFooter,
                    { borderTopColor: colors.border },
                  ]}>
                  <Pressable
                    onPress={() => {
                      for (const alert of alerts) {
                        onServeOrder(alert);
                      }
                      setSheetOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.serveAllFooterBtn,
                      { backgroundColor: colors.success },
                      pressed && { opacity: 0.85 },
                    ]}>
                    <CheckCheck size={18} color="#FFFFFF" />
                    <Text style={styles.serveAllFooterText}>
                      Servir todos ({alerts.length})
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bannerWrap: {
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bannerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  bellCircle: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bannerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  bannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  bannerSub: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  openSheetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    flexShrink: 0,
  },
  openSheetText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.48)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetCard: {
    width: '100%',
    maxHeight: '78%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  sheetCardTablet: {
    maxWidth: 500,
    marginBottom: 24,
    borderRadius: 20,
    borderBottomWidth: 1,
  },
  sheetInner: {
    maxHeight: '100%',
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 999,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  sheetIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  sheetSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    maxHeight: 420,
  },
  sheetList: {
    padding: 14,
    gap: 10,
  },
  alertCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  alertCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  alertCardInfo: {
    flex: 1,
    gap: 2,
  },
  alertCardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  alertCardMeta: {
    fontSize: 13,
    fontWeight: '700',
  },
  alertCardActions: {
    flexDirection: 'row',
    gap: 10,
  },
  cardOpenBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardOpenText: {
    fontSize: 14,
    fontWeight: '700',
  },
  cardServeBtn: {
    flex: 1.25,
    flexDirection: 'row',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardServeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  sheetFooter: {
    padding: 14,
    borderTopWidth: 1,
  },
  serveAllFooterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  serveAllFooterText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
