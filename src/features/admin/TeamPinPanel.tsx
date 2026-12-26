import { AlertTriangle, Check, Lock, Pencil, Plus, User } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Switch } from 'react-native-paper';
import {
  hasDefaultDemoPins,
  ROLE_LABELS_ES,
  type PinSecuritySettings,
  type StaffMember,
  type StaffRole,
} from '@/domain/auth/pinAuth';
import { useAppTheme } from '@/ui/useAppTheme';

interface TeamPinPanelProps {
  staffMembers: readonly StaffMember[];
  pinSecurity: PinSecuritySettings;
  onUpdateSecurity: (patch: Partial<PinSecuritySettings>) => void;
  onAddStaff: (input: { name: string; role: StaffRole; pin: string }) => void;
  onUpdateStaff: (
    id: string,
    patch: { name?: string; role?: StaffRole; pin?: string; isActive?: boolean }
  ) => void;
  onToast: (message: string) => void;
}

const ROLE_OPTIONS: StaffRole[] = [
  'OWNER',
  'MANAGER',
  'CASHIER',
  'WAITER',
  'KITCHEN',
];

export function TeamPinPanel({
  staffMembers,
  pinSecurity,
  onUpdateSecurity,
  onAddStaff,
  onUpdateStaff,
  onToast,
}: TeamPinPanelProps) {
  const { colors } = useAppTheme();

  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('WAITER');
  const [newPin, setNewPin] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('CASHIER');
  const [editPin, setEditPin] = useState('');

  const handleCreate = () => {
    try {
      onAddStaff({
        name: newName,
        role: newRole,
        pin: newPin,
      });
      setNewName('');
      setNewPin('');
      onToast('Integrante agregado al equipo');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo agregar.');
    }
  };

  const handleSaveEdit = (id: string) => {
    try {
      onUpdateStaff(id, {
        name: editName,
        role: editRole,
        pin: editPin,
      });
      setEditingId(null);
      onToast('Integrante actualizado');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo actualizar.');
    }
  };

  const defaultPinActive = hasDefaultDemoPins(staffMembers);

  return (
    <View style={styles.stack}>
      {defaultPinActive ? (
        <View
          style={[
            styles.panel,
            {
              backgroundColor: colors.warningSoft,
              borderColor: colors.warningBorder,
            },
          ]}>
          <View style={styles.titleRow}>
            <AlertTriangle size={18} color={colors.warning} />
            <Text style={[styles.panelTitle, { color: colors.warning }]}>
              Cambia el PIN de fábrica (1234)
            </Text>
          </View>
          <Text style={[styles.panelSub, { color: colors.ink }]}>
            El usuario Administrador sigue usando el PIN predeterminado 1234.
            Cámbialo antes de prestar celulares a meseros o cocina para que no
            puedan salir de su modo ni entrar a Configuración.
          </Text>
        </View>
      ) : null}

      {/* Security Rules */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.titleRow}>
          <Lock size={18} color={colors.primary} />
          <Text style={[styles.panelTitle, { color: colors.ink }]}>
            Control de acceso por PIN
          </Text>
        </View>
        <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
          Protege modos de operación, cambios de terminal y acciones sensibles en caja.
        </Text>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Solicitar PIN por rol al entrar a cada modo
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Valida que cada usuario entre únicamente a las áreas permitidas para su rol.
            </Text>
          </View>
          <Switch
            value={pinSecurity.pinLockEnabled}
            onValueChange={(val) => onUpdateSecurity({ pinLockEnabled: val })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Pedir PIN de Dueño/Gerente para cambiar modo de dispositivo
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Evita que salgan de Mesero, Cocina (KDS) o Pantalla de Entrega sin autorización.
            </Text>
          </View>
          <Switch
            value={pinSecurity.lockDeviceMode}
            onValueChange={(val) => onUpdateSecurity({ lockDeviceMode: val })}
            color={colors.primary}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Pedir PIN de Dueño/Gerente para anular en cocina o reembolsar
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Cajeros y meseros requerirán autorización de supervisor para cancelar o devolver.
            </Text>
          </View>
          <Switch
            value={pinSecurity.requirePinForVoidAndRefund}
            onValueChange={(val) =>
              onUpdateSecurity({ requirePinForVoidAndRefund: val })
            }
            color={colors.primary}
          />
        </View>
      </View>

      {/* Add Staff Member */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Agregar integrante
        </Text>

        <View style={styles.formRow}>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Nombre (ej. Sofía)"
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              styles.flex2,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
          <TextInput
            value={newPin}
            onChangeText={(txt) => setNewPin(txt.replace(/\D/g, '').slice(0, 6))}
            placeholder="PIN (4-6 díg.)"
            placeholderTextColor={colors.inkMuted}
            keyboardType="number-pad"
            maxLength={6}
            style={[
              styles.input,
              styles.flex1,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
        </View>

        <View style={styles.roleRow}>
          {ROLE_OPTIONS.map((role) => {
            const active = newRole === role;
            return (
              <Pressable
                key={role}
                onPress={() => setNewRole(role)}
                style={[
                  styles.rolePill,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active
                      ? colors.primary
                      : colors.surfaceSubtle,
                  },
                ]}>
                <Text
                  style={[
                    styles.rolePillText,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {ROLE_LABELS_ES[role]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={handleCreate}
          style={[
            styles.primaryBtn,
            { backgroundColor: colors.primary },
          ]}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Crear integrante</Text>
        </Pressable>
      </View>

      {/* Staff List */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Equipo ({staffMembers.length})
        </Text>

        {staffMembers.map((member) => {
          const isEditing = editingId === member.id;
          const isRevealed = Boolean(revealedIds[member.id]);
          return (
            <View
              key={member.id}
              style={[
                styles.memberCard,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}>
              {isEditing ? (
                <View style={styles.editStack}>
                  <View style={styles.formRow}>
                    <TextInput
                      value={editName}
                      onChangeText={setEditName}
                      placeholder="Nombre"
                      placeholderTextColor={colors.inkMuted}
                      style={[
                        styles.input,
                        styles.flex2,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                          color: colors.ink,
                        },
                      ]}
                    />
                    <TextInput
                      value={editPin}
                      onChangeText={(txt) =>
                        setEditPin(txt.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="PIN"
                      placeholderTextColor={colors.inkMuted}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[
                        styles.input,
                        styles.flex1,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                          color: colors.ink,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.roleRow}>
                    {ROLE_OPTIONS.map((role) => {
                      const active = editRole === role;
                      return (
                        <Pressable
                          key={role}
                          onPress={() => setEditRole(role)}
                          style={[
                            styles.rolePill,
                            {
                              borderColor: active
                                ? colors.primary
                                : colors.borderStrong,
                              backgroundColor: active
                                ? colors.primary
                                : colors.surface,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.rolePillText,
                              { color: active ? '#FFFFFF' : colors.ink },
                            ]}>
                            {ROLE_LABELS_ES[role]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.editActions}>
                    <Pressable
                      onPress={() => setEditingId(null)}
                      style={styles.cancelBtn}>
                      <Text style={{ color: colors.inkSecondary, fontWeight: '700' }}>
                        Cancelar
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleSaveEdit(member.id)}
                      style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                      <Check size={14} color="#FFFFFF" />
                      <Text style={styles.saveBtnText}>Guardar</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.memberRow}>
                  <View
                    style={[
                      styles.avatar,
                      {
                        backgroundColor: member.isActive
                          ? colors.primarySoft
                          : colors.surfaceMuted,
                      },
                    ]}>
                    <User
                      size={18}
                      color={member.isActive ? colors.primary : colors.inkMuted}
                    />
                  </View>

                  <View style={styles.memberInfo}>
                    <Text
                      style={[
                        styles.memberName,
                        {
                          color: member.isActive ? colors.ink : colors.inkMuted,
                        },
                      ]}>
                      {member.name}
                    </Text>
                    <View style={styles.metaRow}>
                      <View
                        style={[
                          styles.roleBadge,
                          { backgroundColor: colors.primarySoft },
                        ]}>
                        <Text
                          style={[styles.roleBadgeText, { color: colors.primary }]}>
                          {ROLE_LABELS_ES[member.role]}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() =>
                          setRevealedIds((prev) => ({
                            ...prev,
                            [member.id]: !prev[member.id],
                          }))
                        }>
                        <Text
                          style={[styles.pinBadge, { color: colors.inkSecondary }]}>
                          PIN: {isRevealed ? member.pin : '••••'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.memberActions}>
                    <Switch
                      value={member.isActive}
                      onValueChange={(val) => {
                        try {
                          onUpdateStaff(member.id, { isActive: val });
                          onToast(
                            val ? 'Integrante activado' : 'Integrante desactivado'
                          );
                        } catch (err) {
                          onToast(
                            err instanceof Error
                              ? err.message
                              : 'No se pudo cambiar estado'
                          );
                        }
                      }}
                      color={colors.primary}
                    />
                    <Pressable
                      onPress={() => {
                        setEditingId(member.id);
                        setEditName(member.name);
                        setEditRole(member.role);
                        setEditPin(member.pin);
                      }}
                      style={[
                        styles.editIconBtn,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.borderStrong,
                        },
                      ]}>
                      <Pencil size={14} color={colors.ink} />
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 16,
  },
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
    lineHeight: 19,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  hairline: {
    height: 1,
  },
  formRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flex1: {
    flex: 1,
  },
  flex2: {
    flex: 1.6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  roleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  rolePill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  memberCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberInfo: {
    flex: 1,
    gap: 4,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  pinBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  memberActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editStack: {
    gap: 10,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
