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
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DeviceMode } from '@/data/device-config/schemas';
import {
  canRolePerformAction,
  ROLE_LABELS_ES,
  type ProtectedAction,
} from '@/domain/auth/pinAuth';
import { PinPadModal } from '@/features/auth/PinPadModal';
import { usePosStore } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';

interface ModeOption {
  id: string;
  deviceMode: DeviceMode;
  action: ProtectedAction;
  title: string;
  description: string;
  href: Href;
  icon: typeof ShoppingBag;
}

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    id: 'pos',
    deviceMode: 'POS',
    action: 'OPEN_MODE_POS',
    title: 'Caja / Ventas',
    description: 'Venta rápida, combos por piezas, páginas personalizables, cobro y tickets.',
    href: '/pos',
    icon: ShoppingBag,
  },
  {
    id: 'waiter',
    deviceMode: 'WAITER',
    action: 'OPEN_MODE_WAITER',
    title: 'Mesero',
    description: 'Mesas, rondas parciales a cocina, marchar tiempos y avisos.',
    href: '/waiter',
    icon: ClipboardList,
  },
  {
    id: 'kds',
    deviceMode: 'KDS',
    action: 'OPEN_MODE_KDS',
    title: 'Cocina (KDS)',
    description: 'Comandas por estación, vista consolidada, tiempos y agotados (86).',
    href: '/kds',
    icon: ChefHat,
  },
  {
    id: 'admin',
    deviceMode: 'ADMIN',
    action: 'OPEN_MODE_ADMIN',
    title: 'Administración',
    description: 'Menú, combos, variantes, sucursales, equipo, PIN y red local.',
    href: '/admin',
    icon: Settings,
  },
  {
    id: 'delivery',
    deviceMode: 'DELIVERY',
    action: 'OPEN_MODE_DELIVERY',
    title: 'Pantalla de Entrega',
    description: 'Pedidos en preparación y listos para recoger en barra o mostrador.',
    href: '/delivery',
    icon: Monitor,
  },
];

export default function DeviceModeSelectorScreen() {
  const { colors, brand } = useAppTheme();
  const {
    staffMembers,
    activeStaffId,
    pinSecurity,
    bootstrap,
    setActiveStaff,
    setLockedDeviceMode,
  } = usePosStore();

  const [pendingMode, setPendingMode] = useState<ModeOption | null>(null);
  const [switchUserOpen, setSwitchUserOpen] = useState(false);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const activeStaff =
    staffMembers.find((m) => m.id === activeStaffId && m.isActive) ?? null;

  const handleSelectMode = (mode: ModeOption) => {
    if (
      !pinSecurity.pinLockEnabled ||
      (activeStaff && canRolePerformAction(activeStaff.role, mode.action))
    ) {
      setLockedDeviceMode(mode.deviceMode);
      router.push(mode.href);
      return;
    }
    setPendingMode(mode);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.kicker, { color: colors.primary }]}>
            COCINA POS · {brand.name.toUpperCase()}
          </Text>
          <Text style={[styles.title, { color: colors.ink }]}>
            Selector de Modo de Dispositivo
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
            Elige el rol de esta tablet o teléfono.
            {pinSecurity.pinLockEnabled
              ? ' El acceso está protegido con PIN por rol.'
              : ' El bloqueo por PIN está desactivado.'}
          </Text>

          <View
            style={[
              styles.operatorBar,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.operatorLeft}>
              <User size={16} color={colors.primary} />
              <Text style={[styles.operatorText, { color: colors.ink }]}>
                {activeStaff
                  ? `Operador: ${activeStaff.name} (${ROLE_LABELS_ES[activeStaff.role]})`
                  : 'Sin sesión activa'}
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
                  {activeStaff ? 'Cambiar usuario' : 'Iniciar con PIN'}
                </Text>
              </Pressable>
              {activeStaff ? (
                <Pressable
                  onPress={() => setActiveStaff(null)}
                  style={[
                    styles.operatorBtn,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.operatorBtnText,
                      { color: colors.inkSecondary },
                    ]}>
                    Cerrar sesión
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.grid}>
          {MODE_OPTIONS.map((mode) => {
            const Icon = mode.icon;
            const needsPinPrompt =
              pinSecurity.pinLockEnabled &&
              (!activeStaff || !canRolePerformAction(activeStaff.role, mode.action));

            return (
              <Pressable
                key={mode.id}
                onPress={() => handleSelectMode(mode)}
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
                      {mode.title}
                    </Text>
                    {needsPinPrompt ? (
                      <Lock size={14} color={colors.inkMuted} />
                    ) : null}
                  </View>
                  <Text style={[styles.cardDescription, { color: colors.inkSecondary }]}>
                    {mode.description}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <PinPadModal
        visible={Boolean(pendingMode)}
        title={pendingMode ? `Acceso a ${pendingMode.title}` : 'Acceso con PIN'}
        subtitle="Ingresa un PIN autorizado para abrir este modo."
        requiredAction={pendingMode?.action}
        staffMembers={staffMembers}
        onClose={() => setPendingMode(null)}
        onAuthorized={(member) => {
          const target = pendingMode;
          setPendingMode(null);
          setActiveStaff(member.id);
          if (target) {
            setLockedDeviceMode(target.deviceMode);
            router.push(target.href);
          }
        }}
      />

      <PinPadModal
        visible={switchUserOpen}
        title="Identificar operador"
        subtitle="Ingresa tu PIN personal para iniciar o cambiar sesión."
        staffMembers={staffMembers}
        onClose={() => setSwitchUserOpen(false)}
        onAuthorized={(member) => {
          setActiveStaff(member.id);
          setSwitchUserOpen(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    padding: 24,
    maxWidth: 820,
    width: '100%',
    alignSelf: 'center',
    gap: 24,
  },
  header: {
    gap: 8,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  operatorBar: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  operatorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  operatorText: {
    fontSize: 13,
    fontWeight: '700',
  },
  operatorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  operatorBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  operatorBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  grid: {
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
  },
});
