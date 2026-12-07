import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface ModeOption {
  id: string;
  title: string;
  description: string;
  href: Href;
  accent: string;
}

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    id: 'pos',
    title: 'Caja / Ventas',
    description: 'Venta rápida, combos, modificadores, cobro, corte de turno e impresión.',
    href: '/pos',
    accent: '#16A34A',
  },
  {
    id: 'waiter',
    title: 'Mesero',
    description: 'Mesas, envío de nuevos productos a cocina, marchar tiempos y avisos.',
    href: '/waiter',
    accent: '#2563EB',
  },
  {
    id: 'kds',
    title: 'Cocina (KDS)',
    description: 'Comandas por estación, tiempos objetivo, vista consolidada y agotados (86).',
    href: '/kds',
    accent: '#EA580C',
  },
  {
    id: 'admin',
    title: 'Administración',
    description: 'Menú, combos, variantes, inventario, sucursales, tiqueteras y usuarios.',
    href: '/admin',
    accent: '#475569',
  },
  {
    id: 'delivery',
    title: 'Pantalla de Entrega',
    description: 'Pedidos en preparación y listos para recoger en barra o mostrador.',
    href: '/delivery',
    accent: '#0D9488',
  },
];

export default function DeviceModeSelectorScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.kicker}>COCINA POS</Text>
          <Text style={styles.title}>Selector de Modo de Dispositivo</Text>
          <Text style={styles.subtitle}>
            Elige la función de esta tablet o teléfono. Más adelante este cambio requerirá PIN de
            administrador.
          </Text>
        </View>

        <View style={styles.grid}>
          {MODE_OPTIONS.map((mode) => (
            <Pressable
              key={mode.id}
              onPress={() => router.push(mode.href)}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
              <View style={[styles.accentBar, { backgroundColor: mode.accent }]} />
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{mode.title}</Text>
                <Text style={styles.cardDescription}>{mode.description}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  container: {
    padding: 24,
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
    gap: 24,
  },
  header: {
    gap: 6,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#16A34A',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#475569',
  },
  grid: {
    gap: 14,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  cardPressed: {
    backgroundColor: '#F1F5F9',
  },
  accentBar: {
    width: 6,
  },
  cardBody: {
    flex: 1,
    paddingVertical: 18,
    paddingHorizontal: 18,
    gap: 4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
  },
});
