import { Image } from 'expo-image';
import {
  ClipboardList,
  Layers,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  Moon,
  Printer,
  RefreshCw,
  RotateCcw,
  Sun,
  Ticket,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LanSyncConnectionState } from '@/domain/sync/lanSync';
import { APP_BRAND_NAME, AppBrandMark } from '@/ui/AppBrandLogo';
import { useAppTheme } from '@/ui/useAppTheme';

export type WaiterOrderScope = 'ALL' | 'MINE';

export type WaiterSidebarAction =
  | 'MAP'
  | 'SCOPE_MINE'
  | 'SCOPE_ALL'
  | 'OPEN_TICKETS'
  | 'PRINT_PREBILL'
  | 'RECEIPTS_REFUND'
  | 'TOGGLE_FLOOR_MAP'
  | 'TOGGLE_THEME'
  | 'LAN_STATUS'
  | 'LAN_CONFIG'
  | 'SWITCH_STATION';

interface WaiterSidebarProps {
  visible: boolean;
  organizationName: string;
  storeName: string;
  logoUrl?: string | null;
  waiterName: string;
  waiterRoleLabel: string;
  orderScope: WaiterOrderScope;
  myOrdersCount: number;
  allOrdersCount: number;
  hasActiveOrder: boolean;
  hasTables: boolean;
  enableFloorMap: boolean;
  isDark: boolean;
  lanConnectionState: LanSyncConnectionState;
  lanPendingCount: number;
  deviceCode: string;
  lastSyncedAt: string | null;
  onClose: () => void;
  onAction: (action: WaiterSidebarAction) => void;
  onSyncNow: () => void;
}

export function WaiterSidebar({
  visible,
  organizationName,
  storeName,
  logoUrl = null,
  waiterName,
  waiterRoleLabel,
  orderScope,
  myOrdersCount,
  allOrdersCount,
  hasActiveOrder,
  hasTables,
  enableFloorMap,
  isDark,
  lanConnectionState,
  lanPendingCount,
  deviceCode,
  lastSyncedAt,
  onClose,
  onAction,
  onSyncNow,
}: WaiterSidebarProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  const isConnected = lanConnectionState === 'CONNECTED';
  const syncDotColor = isConnected
    ? colors.success
    : lanConnectionState === 'CONNECTING'
      ? colors.warning
      : lanConnectionState === 'OFF'
        ? colors.inkMuted
        : colors.danger;

  const syncTitle = isConnected
    ? `Conectado a Caja · ${deviceCode}`
    : lanConnectionState === 'CONNECTING'
      ? `Reconectando... · ${deviceCode}`
      : lanConnectionState === 'OFF'
        ? `Modo individual · ${deviceCode}`
        : `Sin conexión con Caja · ${deviceCode}`;

  const syncSub =
    lanPendingCount > 0
      ? `${lanPendingCount} pedido(s) esperando envío`
      : lastSyncedAt
        ? `Sincronizado · ${new Date(lastSyncedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}`
        : 'Toca para ver equipos conectados';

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
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                backgroundColor: colors.primary,
                paddingTop: Math.max(insets.top + 10, 18),
              },
            ]}>
            <View style={styles.headerTopRow}>
              <View style={styles.brandRow}>
                <View style={styles.logoWrap}>
                  {logoUrl ? (
                    <Image
                      source={{ uri: logoUrl }}
                      style={styles.logoImg}
                      contentFit="cover"
                    />
                  ) : (
                    <AppBrandMark size={22} color="#FFFFFF" accentColor="#4ADE80" />
                  )}
                </View>
                <View style={styles.brandTextCol}>
                  <Text style={styles.orgName} numberOfLines={1}>
                    {organizationName || APP_BRAND_NAME}
                  </Text>
                  <Text style={styles.branchName} numberOfLines={1}>
                    {storeName} · Mesero
                  </Text>
                </View>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
                <X size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            <View style={styles.operatorChip}>
              <User size={13} color="#FFFFFF" />
              <Text style={styles.operatorText} numberOfLines={1}>
                {waiterName} · {waiterRoleLabel}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
              OPERACIÓN DE MESERO
            </Text>

            <Pressable
              onPress={() => onAction('MAP')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <ClipboardList size={18} color={colors.primary} />
              <Text style={[styles.rowLabel, { color: colors.ink }]}>
                Mesas y salón
              </Text>
            </Pressable>

            <Pressable
              onPress={() => onAction('SCOPE_MINE')}
              style={({ pressed }) => [
                styles.row,
                orderScope === 'MINE' && { backgroundColor: colors.primarySoft },
                pressed && { opacity: 0.85 },
              ]}>
              <User
                size={18}
                color={orderScope === 'MINE' ? colors.primary : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.rowLabel,
                  { color: orderScope === 'MINE' ? colors.primary : colors.ink },
                ]}>
                Mis pedidos
              </Text>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor:
                      orderScope === 'MINE' ? colors.primary : colors.surfaceMuted,
                  },
                ]}>
                <Text
                  style={[
                    styles.badgeText,
                    { color: orderScope === 'MINE' ? '#FFFFFF' : colors.inkSecondary },
                  ]}>
                  {myOrdersCount}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => onAction('SCOPE_ALL')}
              style={({ pressed }) => [
                styles.row,
                orderScope === 'ALL' && { backgroundColor: colors.primarySoft },
                pressed && { opacity: 0.85 },
              ]}>
              <Users
                size={18}
                color={orderScope === 'ALL' ? colors.primary : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.rowLabel,
                  { color: orderScope === 'ALL' ? colors.primary : colors.ink },
                ]}>
                Todos los pedidos
              </Text>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor:
                      orderScope === 'ALL' ? colors.primary : colors.surfaceMuted,
                  },
                ]}>
                <Text
                  style={[
                    styles.badgeText,
                    { color: orderScope === 'ALL' ? '#FFFFFF' : colors.inkSecondary },
                  ]}>
                  {allOrdersCount}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => onAction('OPEN_TICKETS')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <Ticket size={18} color={colors.inkSecondary} />
              <Text style={[styles.rowLabel, { color: colors.ink }]}>
                Ver / unir tickets abiertos
              </Text>
            </Pressable>

            {hasActiveOrder ? (
              <Pressable
                onPress={() => onAction('PRINT_PREBILL')}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.surfaceSubtle },
                ]}>
                <Printer size={18} color={colors.primary} />
                <Text style={[styles.rowLabel, { color: colors.ink }]}>
                  Imprimir pre-cuenta actual
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => onAction('RECEIPTS_REFUND')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <RotateCcw size={18} color={colors.inkSecondary} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowLabel, { color: colors.ink }]}>
                  Recibos y reembolsos
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Requiere PIN de Dueño o Gerente
                </Text>
              </View>
              <Lock size={14} color={colors.inkMuted} />
            </Pressable>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
              VISTA Y APARIENCIA
            </Text>

            {hasTables ? (
              <Pressable
                onPress={() => onAction('TOGGLE_FLOOR_MAP')}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.surfaceSubtle },
                ]}>
                {enableFloorMap ? (
                  <LayoutGrid size={18} color={colors.inkSecondary} />
                ) : (
                  <MapIcon size={18} color={colors.inkSecondary} />
                )}
                <Text style={[styles.rowLabel, { color: colors.ink }]}>
                  {enableFloorMap ? 'Cambiar a tarjetas' : 'Cambiar a croquis'}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => onAction('TOGGLE_THEME')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              {isDark ? (
                <Sun size={18} color={colors.inkSecondary} />
              ) : (
                <Moon size={18} color={colors.inkSecondary} />
              )}
              <Text style={[styles.rowLabel, { color: colors.ink }]}>
                {isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              </Text>
            </Pressable>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
              ADMINISTRACIÓN (CON PIN)
            </Text>

            <Pressable
              onPress={() => onAction('LAN_CONFIG')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <Wifi size={18} color={colors.inkSecondary} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowLabel, { color: colors.ink }]}>
                  Dispositivos y red local
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Conexión LAN e impresoras
                </Text>
              </View>
              <Lock size={14} color={colors.inkMuted} />
            </Pressable>

            <Pressable
              onPress={() => onAction('SWITCH_STATION')}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <Layers size={18} color={colors.inkSecondary} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowLabel, { color: colors.ink }]}>
                  Cambiar estación
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Caja · Mesero · Cocina · Entrega
                </Text>
              </View>
              <Lock size={14} color={colors.inkMuted} />
            </Pressable>
          </ScrollView>

          {/* Bottom live LAN status strip */}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: colors.border,
                backgroundColor: colors.surfaceSubtle,
              },
            ]}>
            <Pressable
              onPress={() => onAction('LAN_STATUS')}
              style={styles.syncInfoWrap}>
              <View style={[styles.syncDot, { backgroundColor: syncDotColor }]} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.syncTitle, { color: colors.ink }]} numberOfLines={1}>
                  {syncTitle}
                </Text>
                <Text
                  style={[
                    styles.syncSub,
                    { color: lanPendingCount > 0 ? colors.warning : colors.inkSecondary },
                  ]}
                  numberOfLines={1}>
                  {syncSub}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={onSyncNow}
              style={[
                styles.syncBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surface },
              ]}
              hitSlop={6}>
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
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  drawer: {
    width: 300,
    maxWidth: '84%',
    height: '100%',
    borderRightWidth: 1,
  },
  backdrop: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  logoWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: {
    width: 36,
    height: 36,
  },
  brandTextCol: {
    flex: 1,
    minWidth: 0,
  },
  orgName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  branchName: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  operatorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  operatorText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 2,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 11,
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  rowSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  badge: {
    minWidth: 24,
    height: 22,
    borderRadius: 999,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 8,
    marginHorizontal: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  syncInfoWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 0,
  },
  syncDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  syncTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  syncSub: {
    fontSize: 11,
  },
  syncBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
