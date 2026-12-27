import { Image } from 'expo-image';
import {
  Clock,
  History,
  Layers,
  Map as MapIcon,
  Package,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingBag,
  Ticket,
  Users,
  X,
} from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LanSyncConnectionState } from '@/domain/sync/lanSync';
import { APP_BRAND_NAME, AppBrandMark } from '@/ui/AppBrandLogo';
import { useAppTheme } from '@/ui/useAppTheme';

export type SidebarDestination =
  | 'SALES'
  | 'TABLES'
  | 'OPEN_TICKETS'
  | 'RECEIPTS'
  | 'SHIFT'
  | 'REPORTS'
  | 'ITEMS'
  | 'CUSTOMERS'
  | 'APPEARANCE'
  | 'SWITCH_MODE';

interface PosSidebarProps {
  visible: boolean;
  storeName: string;
  organizationName: string;
  logoUrl?: string | null;
  isWaiterMode?: boolean;
  activeDestination?: 'SALES' | 'TABLES';
  hasTables?: boolean;
  occupiedTablesCount?: number;
  staffSubtitle?: string | null;
  isShiftOpen?: boolean;
  openTicketsCount: number;
  readyAlertsCount: number;
  paidReceiptsCount: number;
  lastSyncedAt: string | null;
  lanConnectionState?: LanSyncConnectionState;
  deviceCode?: string;
  onClose: () => void;
  onNavigate: (dest: SidebarDestination) => void;
  onSyncNow: () => void;
}

export function PosSidebar({
  visible,
  storeName,
  organizationName,
  logoUrl = null,
  isWaiterMode = false,
  activeDestination = 'SALES',
  hasTables = false,
  occupiedTablesCount = 0,
  staffSubtitle = null,
  isShiftOpen = false,
  openTicketsCount,
  readyAlertsCount,
  paidReceiptsCount,
  lastSyncedAt,
  lanConnectionState = 'OFF',
  deviceCode = 'A',
  onClose,
  onNavigate,
  onSyncNow,
}: PosSidebarProps) {
  const theme = useAppTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();

  const isLanConnected = lanConnectionState === 'CONNECTED';
  const syncTitleLabel = isLanConnected
    ? `LAN conectada · Código ${deviceCode}`
    : `Modo local offline · Código ${deviceCode}`;
  const syncDotColor = isLanConnected
    ? colors.success
    : lanConnectionState === 'CONNECTING'
      ? colors.warning
      : colors.inkMuted;

  const syncLabel = lastSyncedAt
    ? `Sincronizado · ${new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    : 'Almacenamiento local listo';

  const navItems: {
    id: SidebarDestination;
    label: string;
    icon: typeof ShoppingBag;
    active?: boolean;
    badge?: string;
    badgeTone?: 'brand' | 'success' | 'neutral';
  }[] = [
    ...(hasTables && isWaiterMode
      ? [
          {
            id: 'TABLES' as const,
            label: 'Mesas / Croquis',
            icon: MapIcon,
            active: activeDestination === 'TABLES',
            badge:
              readyAlertsCount > 0
                ? `${readyAlertsCount} listo`
                : occupiedTablesCount > 0
                  ? `${occupiedTablesCount} ocup.`
                  : undefined,
            badgeTone: (readyAlertsCount > 0 ? 'success' : 'brand') as
              | 'brand'
              | 'success'
              | 'neutral',
          },
        ]
      : []),
    {
      id: 'SALES',
      label: isWaiterMode ? 'Comanda / Menú' : 'Ventas',
      icon: ShoppingBag,
      active: activeDestination === 'SALES',
    },
    ...(hasTables && !isWaiterMode
      ? [
          {
            id: 'TABLES' as const,
            label: 'Mesas / Croquis',
            icon: MapIcon,
            active: activeDestination === 'TABLES',
            badge:
              readyAlertsCount > 0
                ? `${readyAlertsCount} listo`
                : occupiedTablesCount > 0
                  ? `${occupiedTablesCount} ocup.`
                  : undefined,
            badgeTone: (readyAlertsCount > 0 ? 'success' : 'neutral') as
              | 'brand'
              | 'success'
              | 'neutral',
          },
        ]
      : []),
    {
      id: 'OPEN_TICKETS',
      label: 'Tickets abiertos',
      icon: Ticket,
      badge:
        readyAlertsCount > 0
          ? `${readyAlertsCount} listo`
          : openTicketsCount > 0
            ? String(openTicketsCount)
            : undefined,
      badgeTone: readyAlertsCount > 0 ? 'success' : 'neutral',
    },
    ...(!isWaiterMode
      ? [
          {
            id: 'RECEIPTS' as const,
            label: 'Recibos',
            icon: ReceiptText,
            badge: paidReceiptsCount > 0 ? String(paidReceiptsCount) : undefined,
            badgeTone: 'neutral' as const,
          },
          {
            id: 'SHIFT' as const,
            label: 'Turno y caja',
            icon: Clock,
            badge: isShiftOpen ? 'Abierto' : 'Cerrado',
            badgeTone: (isShiftOpen ? 'success' : 'neutral') as 'success' | 'neutral',
          },
          { id: 'REPORTS' as const, label: 'Reportes de ventas', icon: History },
          { id: 'ITEMS' as const, label: 'Artículos y combos', icon: Package },
          { id: 'CUSTOMERS' as const, label: 'Clientes', icon: Users },
        ]
      : []),
  ];

  const configItems: {
    id: SidebarDestination;
    label: string;
    icon: typeof Settings;
    subtitle?: string;
  }[] = [
    ...(!isWaiterMode
      ? [
          {
            id: 'APPEARANCE' as const,
            label: 'Configuración',
            icon: Settings,
            subtitle: 'Tienda, impresoras, red local y apariencia',
          },
        ]
      : []),
    {
      id: 'SWITCH_MODE',
      label: 'Cambiar estación',
      icon: Layers,
      subtitle: 'Caja · Mesero · Cocina · Entrega',
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.drawer,
            {
              backgroundColor: colors.surface,
              borderRightColor: colors.border,
              paddingBottom: insets.bottom,
            },
          ]}>
          <View
            style={[
              styles.brandHeader,
              {
                backgroundColor: colors.primary,
                paddingTop: Math.max(20, insets.top + 12),
              },
            ]}>
            <View style={styles.brandHeaderTop}>
              <View style={styles.brandIconWrap}>
                {logoUrl ? (
                  <Image
                    source={{ uri: logoUrl }}
                    style={styles.brandLogoImg}
                    contentFit="cover"
                  />
                ) : (
                  <AppBrandMark size={24} color="#FFFFFF" accentColor="#4ADE80" />
                )}
              </View>
              <Pressable onPress={onClose} style={styles.closeIconBtn} hitSlop={8}>
                <X size={20} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={styles.orgName}>{organizationName}</Text>
            <Text style={styles.storeName}>
              {staffSubtitle ? `${storeName} · ${staffSubtitle}` : `${storeName} · ${APP_BRAND_NAME}`}
            </Text>
          </View>

          <ScrollView contentContainerStyle={styles.navScroll}>
            <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
              OPERACIÓN
            </Text>

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = Boolean(item.active);
              const badgeBg =
                item.badgeTone === 'success'
                  ? colors.success
                  : item.badgeTone === 'brand'
                    ? colors.primary
                    : colors.surfaceMuted;
              const badgeText =
                item.badgeTone === 'neutral' ? colors.inkSecondary : '#FFFFFF';

              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.navRow,
                    isActive && { backgroundColor: colors.primarySoft },
                    pressed && !isActive && { backgroundColor: colors.surfaceMuted },
                  ]}>
                  <Icon
                    size={20}
                    color={isActive ? colors.primary : colors.inkSecondary}
                    strokeWidth={2}
                  />
                  <Text
                    style={[
                      styles.navLabel,
                      { color: isActive ? colors.primary : colors.ink },
                      isActive && styles.navLabelActive,
                    ]}>
                    {item.label}
                  </Text>
                  {item.badge ? (
                    <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.badgeText, { color: badgeText }]}>
                        {item.badge}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
              CONFIGURACIÓN
            </Text>

            {configItems.map((item) => {
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.navRow,
                    pressed && { backgroundColor: colors.surfaceMuted },
                  ]}>
                  <Icon size={20} color={colors.inkSecondary} strokeWidth={2} />
                  <View style={styles.navTextCol}>
                    <Text style={[styles.navLabel, { color: colors.ink }]}>
                      {item.label}
                    </Text>
                    {item.subtitle ? (
                      <Text style={[styles.navSub, { color: colors.inkMuted }]}>
                        {item.subtitle}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <View
            style={[
              styles.syncFooter,
              {
                borderTopColor: colors.border,
                backgroundColor: colors.surfaceSubtle,
              },
            ]}>
            <View style={styles.syncLeft}>
              <View
                style={[styles.syncDot, { backgroundColor: syncDotColor }]}
              />
              <View>
                <Text style={[styles.syncTitle, { color: colors.ink }]}>
                  {syncTitleLabel}
                </Text>
                <Text style={[styles.syncMeta, { color: colors.inkMuted }]}>
                  {syncLabel}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onSyncNow}
              style={({ pressed }) => [
                styles.syncBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                pressed && { opacity: 0.7 },
              ]}>
              <RefreshCw size={15} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        <Pressable style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 30, 0.42)',
  },
  backdrop: {
    flex: 1,
  },
  drawer: {
    width: 300,
    maxWidth: '84%',
    borderRightWidth: 1,
    justifyContent: 'space-between',
  },
  brandHeader: {
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 20,
    gap: 4,
  },
  brandHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  brandIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandLogoImg: {
    width: '100%',
    height: '100%',
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orgName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  storeName: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.82)',
  },
  navScroll: {
    padding: 12,
    gap: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  navTextCol: {
    flex: 1,
  },
  navLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  navLabelActive: {
    fontWeight: '700',
  },
  navSub: {
    fontSize: 12,
    marginTop: 1,
  },
  badge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginVertical: 10,
    marginHorizontal: 8,
  },
  syncFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  syncLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  syncDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  syncTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  syncMeta: {
    fontSize: 11,
  },
  syncBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
