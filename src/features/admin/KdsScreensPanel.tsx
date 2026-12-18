import { Monitor } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { SeedStation } from '@/data/seed/taqueriaSeed';
import type { ConnectedLanDevice } from '@/domain/sync/localHost';
import { useAppTheme } from '@/ui/useAppTheme';

interface KdsScreensPanelProps {
  stations: readonly SeedStation[];
  connectedDevices: readonly ConnectedLanDevice[];
  kdsStationAssignments: Readonly<Record<string, string[]>>;
  onSetKdsStationAssignment: (deviceCode: string, stationIds: string[]) => void;
  onToast: (message: string) => void;
}

export function KdsScreensPanel({
  stations,
  connectedDevices,
  kdsStationAssignments,
  onSetKdsStationAssignment,
  onToast,
}: KdsScreensPanelProps) {
  const { colors } = useAppTheme();
  const [newKdsCodeInput, setNewKdsCodeInput] = useState('');

  const kdsCodes = Array.from(
    new Set([
      'K1',
      ...Object.keys(kdsStationAssignments),
      ...connectedDevices
        .filter((d) => d.role === 'KDS')
        .map((d) => d.deviceCode),
    ])
  ).sort();

  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <View style={styles.titleRow}>
        <Monitor size={18} color={colors.primary} />
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Pantallas de Cocina (KDS) por estación
        </Text>
      </View>
      <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
        Asigna qué estaciones ve cada tablet de cocina (ej. K1 → Plancha, K2 → Barra). En
        cuanto se conecten por QR recibirán esta configuración automáticamente.
      </Text>

      <View style={styles.listStack}>
        {kdsCodes.map((code) => {
          const liveDev = connectedDevices.find((d) => d.deviceCode === code);
          const assigned = kdsStationAssignments[code] ?? [];
          return (
            <View
              key={code}
              style={[
                styles.screenCard,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}>
              <View style={styles.cardHeader}>
                <Text style={[styles.screenName, { color: colors.ink }]}>
                  {code} · {liveDev?.deviceName ?? 'Pantalla Cocina'}
                </Text>
                <Text
                  style={[
                    styles.screenMeta,
                    { color: liveDev ? colors.success : colors.inkMuted },
                  ]}>
                  {liveDev ? 'Conectada en vivo' : 'Preconfigurada por código'}
                </Text>
              </View>

              <View style={styles.pillRow}>
                <Pressable
                  onPress={() => {
                    onSetKdsStationAssignment(code, []);
                    onToast(`${code}: todas las estaciones`);
                  }}
                  style={[
                    styles.pill,
                    {
                      borderColor:
                        assigned.length === 0 ? colors.primary : colors.borderStrong,
                      backgroundColor:
                        assigned.length === 0 ? colors.primary : colors.surface,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.pillText,
                      { color: assigned.length === 0 ? '#FFFFFF' : colors.ink },
                    ]}>
                    Todas
                  </Text>
                </Pressable>

                {stations.map((st) => {
                  const active = assigned.includes(st.id);
                  return (
                    <Pressable
                      key={st.id}
                      onPress={() => {
                        const next = active
                          ? assigned.filter((id) => id !== st.id)
                          : [...assigned, st.id];
                        onSetKdsStationAssignment(code, next);
                        onToast(`Estaciones actualizadas para ${code}`);
                      }}
                      style={[
                        styles.pill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surface,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.pillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {st.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        <View style={styles.addRow}>
          <TextInput
            value={newKdsCodeInput}
            onChangeText={(txt) =>
              setNewKdsCodeInput(
                txt.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
              )
            }
            placeholder="Agregar código KDS (ej. K2)"
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />
          <Pressable
            onPress={() => {
              const clean = newKdsCodeInput.trim();
              if (!clean) return;
              onSetKdsStationAssignment(clean, []);
              setNewKdsCodeInput('');
              onToast(`Pantalla ${clean} agregada`);
            }}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <Text style={styles.addBtnText}>Agregar</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  listStack: {
    gap: 10,
  },
  screenCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cardHeader: {
    gap: 2,
  },
  screenName: {
    fontSize: 14,
    fontWeight: '800',
  },
  screenMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '600',
  },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
