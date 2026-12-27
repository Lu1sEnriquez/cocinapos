import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import {
  ChefHat,
  ClipboardList,
  Lock,
  Monitor,
  Settings,
  ShoppingBag,
  User,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DeviceMode } from '@/data/device-config/schemas';
import {
  canRolePerformAction,
  resolveStationStaffId,
  ROLE_LABELS_ES,
  type ProtectedAction,
} from '@/domain/auth/pinAuth';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { FirstRunSetupModal } from '@/features/onboarding/FirstRunSetupModal';
import { usePosStore } from '@/store/usePosStore';
import { APP_BRAND_NAME, AppBrandMark } from '@/ui/AppBrandLogo';
import { useAppTheme } from '@/ui/useAppTheme';

interface StationOption {
  id: string;
  deviceMode: DeviceMode;
  action: ProtectedAction;
  title: string;
  description: string;
  href: Href;
  icon: typeof ShoppingBag;
}

const STATION_OPTIONS: readonly StationOption[] = [
  {
    id: 'pos',
    deviceMode: 'POS',
    action: 'OPEN_MODE_POS',
    title: 'Caja / TPV',
    description: 'Cobro rápido, pedidos en mostrador, mesas, turnos y recibos.',
    href: '/pos',
    icon: ShoppingBag,
  },
  {
    id: 'waiter',
    deviceMode: 'WAITER',
    action: 'OPEN_MODE_WAITER',
    title: 'Mesero',
    description: 'Mapa de mesas, rondas a cocina, división y avisos de platillos listos.',
    href: '/waiter',
    icon: ClipboardList,
  },
  {
    id: 'kds',
    deviceMode: 'KDS',
    action: 'OPEN_MODE_KDS',
    title: 'Cocina (KDS)',
    description: 'Comandas por estación, tachado en 1 toque, consolidado y agotados.',
    href: '/kds',
    icon: ChefHat,
  },
  {
    id: 'delivery',
    deviceMode: 'DELIVERY',
    action: 'OPEN_MODE_DELIVERY',
    title: 'Pantalla de Entrega',
    description: 'Tablero público En preparación y Listos para recoger en barra.',
    href: '/delivery',
    icon: Monitor,
  },
];

const ADMIN_OPTION: StationOption = {
  id: 'admin',
  deviceMode: 'ADMIN',
  action: 'OPEN_MODE_ADMIN',
  title: 'Administración',
  description: 'Menú, combos, impresoras, equipo, PIN y reportes.',
  href: '/admin',
  icon: Settings,
};

const MODE_HREF_MAP: Record<DeviceMode, Href> = {
  POS: '/pos',
  WAITER: '/waiter',
  KDS: '/kds',
  DELIVERY: '/delivery',
  ADMIN: '/admin',
};

export default function DeviceStationLauncherScreen() {
  const { colors } = useAppTheme();
  const {
    isReady,
    storeProfile,
    staffMembers,
    activeStaffId,
    pinSecurity,
    lockedDeviceMode,
    onboardingCompleted,
    posLayoutPrefs,
    bootstrap,
    setActiveStaff,
    setLockedDeviceMode,
    completeOnboarding,
    markOnboardingCompletedOnly,
    updateLanConfig,
    setNetworkRole,
    waitForLanConnection,
    triggerManualSync,
  } = usePosStore();

  const [pendingOption, setPendingOption] = useState<StationOption | null>(null);
  const [switchUserOpen, setSwitchUserOpen] = useState(false);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Auto-open the remembered station for this device (no repeated launcher screen on every launch)
  useEffect(() => {
    if (!isReady || !lockedDeviceMode) return;
    const target = MODE_HREF_MAP[lockedDeviceMode];
    if (target) {
      router.replace(target);
    }
  }, [isReady, lockedDeviceMode]);

  const activeStaff =
    staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;

  const openStationWithAppropriateRole = (
    option: StationOption,
    authorizedStaffId: string | null
  ) => {
    if (option.deviceMode !== 'ADMIN') {
      setLockedDeviceMode(option.deviceMode);
      if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
        const nextStaffId = resolveStationStaffId({
          deviceMode: option.deviceMode,
          staff: staffMembers,
          currentStaffId: authorizedStaffId,
        });
        setActiveStaff(nextStaffId);
      } else {
        setActiveStaff(authorizedStaffId);
      }
    } else {
      setActiveStaff(authorizedStaffId);
    }
    router.replace(option.href);
  };

  const handleSelectOption = (option: StationOption) => {
    if (
      !pinSecurity.pinLockEnabled ||
      (activeStaff && canRolePerformAction(activeStaff.role, option.action))
    ) {
      openStationWithAppropriateRole(option, activeStaff?.id ?? null);
      return;
    }
    setPendingOption(option);
  };

  if (!isReady || lockedDeviceMode) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.inkSecondary }]}>
          Iniciando estación...
        </Text>
      </SafeAreaView>
    );
  }

  const adminNeedsPin =
    pinSecurity.pinLockEnabled &&
    (!activeStaff || !canRolePerformAction(activeStaff.role, ADMIN_OPTION.action));

  const visibleStations = STATION_OPTIONS.filter((st) => {
    if (st.deviceMode === 'WAITER') return posLayoutPrefs.enableWaiterMode;
    if (st.deviceMode === 'DELIVERY') return posLayoutPrefs.enableDeliveryBoard;
    return true;
  });

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Brand Hero */}
        <View style={styles.hero}>
          <View
            style={[
              styles.logoBox,
              {
                backgroundColor: colors.primary,
              },
            ]}>
            {storeProfile.logoUrl ? (
              <Image
                source={{ uri: storeProfile.logoUrl }}
                style={styles.logoImg}
                contentFit="cover"
              />
            ) : (
              <AppBrandMark size={30} color="#FFFFFF" accentColor="#4ADE80" />
            )}
          </View>
          <View style={styles.heroTextCol}>
            <Text style={[styles.storeOrg, { color: colors.ink }]} numberOfLines={1}>
              {storeProfile.organizationName}
            </Text>
            <Text style={[styles.storeBranch, { color: colors.inkSecondary }]}>
              {storeProfile.storeName} · {APP_BRAND_NAME}
            </Text>
          </View>
        </View>

        <View style={styles.promptBlock}>
          <Text style={[styles.title, { color: colors.ink }]}>
            ¿Cómo usarás este dispositivo?
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
            Elige la estación de esta tablet o teléfono. Recordaremos tu elección al volver
            a abrir la app.
          </Text>
        </View>

        {/* Primary Device Stations */}
        <View style={styles.grid}>
          {visibleStations.map((station) => {
            const Icon = station.icon;
            const needsPin =
              pinSecurity.pinLockEnabled &&
              (!activeStaff || !canRolePerformAction(activeStaff.role, station.action));

            return (
              <Pressable
                key={station.id}
                onPress={() => handleSelectOption(station)}
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  pressed && { backgroundColor: colors.surfaceSubtle },
                ]}>
                <View
                  style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
                  <Icon size={22} color={colors.primary} />
                </View>
                <View style={styles.cardBody}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardTitle, { color: colors.ink }]}>
                      {station.title}
                    </Text>
                    {needsPin ? <Lock size={14} color={colors.inkMuted} /> : null}
                  </View>
                  <Text
                    style={[styles.cardDescription, { color: colors.inkSecondary }]}>
                    {station.description}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Secondary Management + Operator Strip */}
        <View style={styles.footerSection}>
          <Pressable
            onPress={() => handleSelectOption(ADMIN_OPTION)}
            style={({ pressed }) => [
              styles.adminBar,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              pressed && { backgroundColor: colors.surfaceSubtle },
            ]}>
            <View style={styles.adminBarLeft}>
              <Settings size={18} color={colors.primary} />
              <View style={styles.adminBarTextCol}>
                <Text style={[styles.adminBarTitle, { color: colors.ink }]}>
                  Configuración y catálogo
                </Text>
                <Text style={[styles.adminBarSub, { color: colors.inkMuted }]}>
                  Menú, combos, impresoras, red local, equipo y PIN
                </Text>
              </View>
            </View>
            {adminNeedsPin ? <Lock size={15} color={colors.inkMuted} /> : null}
          </Pressable>

          <View
            style={[
              styles.operatorBar,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.operatorLeft}>
              <User size={15} color={colors.primary} />
              <Text
                style={[styles.operatorText, { color: colors.inkSecondary }]}
                numberOfLines={1}>
                {activeStaff
                  ? `${activeStaff.name} (${ROLE_LABELS_ES[activeStaff.role]})`
                  : pinSecurity.pinLockEnabled
                    ? 'Sesión sin iniciar (PIN activo)'
                    : 'Acceso libre sin PIN'}
              </Text>
            </View>
            <View style={styles.operatorActions}>
              <Pressable
                onPress={() => setSwitchUserOpen(true)}
                style={[
                  styles.operatorBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <Text style={[styles.operatorBtnText, { color: colors.primary }]}>
                  {activeStaff ? 'Cambiar' : 'Ingresar PIN'}
                </Text>
              </Pressable>
              {activeStaff ? (
                <Pressable
                  onPress={() => setActiveStaff(null)}
                  style={[
                    styles.operatorBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.operatorBtnText,
                      { color: colors.inkSecondary },
                    ]}>
                    Salir
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>

      <PinPadModal
        visible={Boolean(pendingOption)}
        title={pendingOption ? `Acceso a ${pendingOption.title}` : 'Acceso con PIN'}
        subtitle="Ingresa un PIN autorizado para abrir esta estación."
        requiredAction={pendingOption?.action}
        staffMembers={staffMembers}
        onClose={() => setPendingOption(null)}
        onAuthorized={(member) => {
          const target = pendingOption;
          setPendingOption(null);
          if (target) {
            openStationWithAppropriateRole(target, member.id);
          } else {
            setActiveStaff(member.id);
          }
        }}
      />

      <PinPadModal
        visible={switchUserOpen}
        title="Iniciar sesión con PIN"
        subtitle="Identifica al operador activo en este dispositivo."
        staffMembers={staffMembers}
        onClose={() => setSwitchUserOpen(false)}
        onAuthorized={(member) => {
          setActiveStaff(member.id);
          setSwitchUserOpen(false);
        }}
      />

      <FirstRunSetupModal
        visible={isReady && !lockedDeviceMode && !onboardingCompleted}
        defaultOrgName={storeProfile.organizationName}
        defaultStoreName={storeProfile.storeName}
        onComplete={(input) => {
          completeOnboarding(input);
          const targetMode = input.initialDeviceMode ?? 'POS';
          setLockedDeviceMode(targetMode);
          router.replace(MODE_HREF_MAP[targetMode]);
        }}
        onJoinExisting={async ({ hubUrl, deviceMode, deviceCode, deviceName }) => {
          updateLanConfig({ deviceCode, deviceName });
          const roleRes = await setNetworkRole('CLIENT', { hubUrl });
          if (!roleRes.ok) {
            return {
              ok: false,
              error: roleRes.error ?? 'No se pudo configurar la conexión.',
            };
          }
          const connRes = await waitForLanConnection(6000);
          if (!connRes.ok) {
            return {
              ok: false,
              error:
                'No se encontró la Caja principal en esa IP. Verifica que ambos estén en el mismo Wi-Fi y que el Anfitrión esté activo.',
            };
          }
          void triggerManualSync();
          markOnboardingCompletedOnly();
          setLockedDeviceMode(deviceMode);
          if (pinSecurity.pinLockEnabled && pinSecurity.lockDeviceMode) {
            const nextStaffId = resolveStationStaffId({
              deviceMode,
              staff: usePosStore.getState().staffMembers,
              currentStaffId: usePosStore.getState().activeStaffId,
            });
            setActiveStaff(nextStaffId);
          }
          router.replace(MODE_HREF_MAP[deviceMode]);
          return { ok: true };
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
  },
  container: {
    padding: 20,
    gap: 18,
    maxWidth: 780,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBox: {
    width: 50,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  heroTextCol: {
    flex: 1,
    minWidth: 0,
  },
  storeOrg: {
    fontSize: 19,
    fontWeight: '800',
  },
  storeBranch: {
    fontSize: 13,
    fontWeight: '600',
  },
  promptBlock: {
    gap: 4,
  },
  title: {
    fontSize: 23,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    flexGrow: 1,
    flexBasis: 290,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  footerSection: {
    gap: 10,
    marginTop: 4,
  },
  adminBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  adminBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  adminBarTextCol: {
    flex: 1,
    gap: 1,
  },
  adminBarTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  adminBarSub: {
    fontSize: 12,
  },
  operatorBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  operatorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 160,
  },
  operatorText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  operatorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  operatorBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  operatorBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
