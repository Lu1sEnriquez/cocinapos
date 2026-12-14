import { router, type Href } from 'expo-router';
import {
  ChefHat,
  ClipboardList,
  Monitor,
  Settings,
  ShoppingBag,
} from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '@/ui/useAppTheme';

interface ModeOption {
  id: string;
  title: string;
  description: string;
  href: Href;
  icon: typeof ShoppingBag;
}

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    id: 'pos',
    title: 'Caja / Ventas',
    description: 'Venta rápida, combos por piezas, páginas personalizables, cobro y tickets.',
    href: '/pos',
    icon: ShoppingBag,
  },
  {
    id: 'waiter',
    title: 'Mesero',
    description: 'Mesas, rondas parciales a cocina, marchar tiempos y avisos.',
    href: '/waiter',
    icon: ClipboardList,
  },
  {
    id: 'kds',
    title: 'Cocina (KDS)',
    description: 'Comandas por estación, vista consolidada, tiempos y agotados (86).',
    href: '/kds',
    icon: ChefHat,
  },
  {
    id: 'admin',
    title: 'Administración',
    description: 'Menú, combos, variantes, inventario, sucursales, tiqueteras y equipo.',
    href: '/admin',
    icon: Settings,
  },
  {
    id: 'delivery',
    title: 'Pantalla de Entrega',
    description: 'Pedidos en preparación y listos para recoger en barra o mostrador.',
    href: '/delivery',
    icon: Monitor,
  },
];

export default function DeviceModeSelectorScreen() {
  const { colors, brand } = useAppTheme();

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
            Elige el rol de esta tablet o teléfono. Más adelante cambiar de modo pedirá PIN de
            administrador.
          </Text>
        </View>

        <View style={styles.grid}>
          {MODE_OPTIONS.map((mode) => {
            const Icon = mode.icon;
            return (
              <Pressable
                key={mode.id}
                onPress={() => router.push(mode.href)}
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
                  <Text style={[styles.cardTitle, { color: colors.ink }]}>
                    {mode.title}
                  </Text>
                  <Text style={[styles.cardDescription, { color: colors.inkSecondary }]}>
                    {mode.description}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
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
    gap: 6,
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
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
  },
});
