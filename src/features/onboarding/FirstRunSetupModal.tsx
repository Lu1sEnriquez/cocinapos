import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coffee,
  FilePlus2,
  Flame,
  ShieldCheck,
  Store,
  Utensils,
  UtensilsCrossed,
  Zap,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { isValidPinFormat } from '@/domain/auth/pinAuth';
import {
  BUSINESS_PRESETS,
  getBusinessPreset,
  type BusinessPresetId,
} from '@/domain/onboarding/presets';
import { APP_BRAND_NAME, AppBrandMark } from '@/ui/AppBrandLogo';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

interface FirstRunSetupModalProps {
  visible: boolean;
  defaultOrgName: string;
  defaultStoreName: string;
  onComplete: (input: {
    organizationName: string;
    storeName: string;
    businessPresetId: BusinessPresetId;
    adminPin?: string;
    menuMode: 'DEMO' | 'BLANK';
  }) => void;
}

const PRESET_ICONS: Record<BusinessPresetId, typeof Store> = {
  TAQUERIA: Flame,
  RESTAURANT: Utensils,
  QUICK_SERVICE: Zap,
  CAFE_BAR: Coffee,
};

export function FirstRunSetupModal({
  visible,
  defaultOrgName,
  defaultStoreName,
  onComplete,
}: FirstRunSetupModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 720;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [orgName, setOrgName] = useState(defaultOrgName);
  const [storeName, setStoreName] = useState(defaultStoreName);
  const [presetId, setPresetId] = useState<BusinessPresetId>('TAQUERIA');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [menuMode, setMenuMode] = useState<'DEMO' | 'BLANK'>('DEMO');

  if (!visible) return null;

  const handleSelectPreset = (nextId: BusinessPresetId) => {
    setPresetId(nextId);
    setMenuMode(getBusinessPreset(nextId).defaultMenuMode);
  };

  const handleNext = () => {
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3) {
      const cleanPin = pinInput.trim();
      if (cleanPin.length > 0 && !isValidPinFormat(cleanPin)) {
        setPinError(
          'Usa entre 4 y 6 dígitos numéricos (o déjalo vacío para cambiarlo después).'
        );
        return;
      }
      setPinError(null);
      setStep(4);
      return;
    }
    onComplete({
      organizationName: orgName.trim() || defaultOrgName,
      storeName: storeName.trim() || defaultStoreName,
      businessPresetId: presetId,
      adminPin: pinInput.trim().length > 0 ? pinInput.trim() : undefined,
      menuMode,
    });
  };

  const handleSkip = () => {
    onComplete({
      organizationName: defaultOrgName,
      storeName: defaultStoreName,
      businessPresetId: presetId,
      menuMode: 'DEMO',
    });
  };

  const content = (
    <View
      style={[
        styles.card,
        isFullScreen
          ? [styles.cardFull, { backgroundColor: colors.canvas }]
          : [
              styles.cardModal,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ],
      ]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.brandRow}>
          <View style={[styles.brandBadge, { backgroundColor: colors.primary }]}>
            <AppBrandMark size={24} color="#FFFFFF" accentColor="#4ADE80" />
          </View>
          <View style={styles.headerText}>
            <Text style={[styles.headerTitle, { color: colors.ink }]}>
              Bienvenido a {APP_BRAND_NAME}
            </Text>
            <Text style={[styles.headerSub, { color: colors.inkSecondary }]}>
              Configuración inicial · Paso {step} de 4
            </Text>
          </View>
        </View>
        <Pressable onPress={handleSkip} hitSlop={8}>
          <Text style={[styles.skipText, { color: colors.inkMuted }]}>Omitir</Text>
        </Pressable>
      </View>

      {/* Progress segments */}
      <View style={styles.progressRow}>
        {[1, 2, 3, 4].map((idx) => (
          <View
            key={idx}
            style={[
              styles.progressBar,
              {
                backgroundColor: idx <= step ? colors.primary : colors.borderStrong,
              },
            ]}
          />
        ))}
      </View>

      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <View style={styles.section}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
              <Store size={24} color={colors.primary} />
            </View>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              ¿Cómo se llama tu negocio?
            </Text>
            <Text style={[styles.stepDesc, { color: colors.inkSecondary }]}>
              Este nombre aparecerá en tus tickets, comandas y pantalla de inicio.
            </Text>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Nombre del negocio
              </Text>
              <TextInput
                value={orgName}
                onChangeText={setOrgName}
                placeholder="Ej. Taquería Los Amigos"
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
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Sucursal principal
              </Text>
              <TextInput
                value={storeName}
                onChangeText={setStoreName}
                placeholder="Ej. Matriz / Centro"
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
            </View>
          </View>
        ) : step === 2 ? (
          <View style={styles.section}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              ¿Cómo trabaja tu negocio?
            </Text>
            <Text style={[styles.stepDesc, { color: colors.inkSecondary }]}>
              Ajustamos las pantallas y estaciones en automático. Después puedes cambiar
              cualquier opción en Configuración.
            </Text>

            {BUSINESS_PRESETS.map((preset) => {
              const active = presetId === preset.id;
              const Icon = PRESET_ICONS[preset.id];
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => handleSelectPreset(preset.id)}
                  style={[
                    styles.optionCard,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <View
                    style={[
                      styles.optionIcon,
                      {
                        backgroundColor: active ? colors.primary : colors.surface,
                      },
                    ]}>
                    <Icon
                      size={20}
                      color={active ? '#FFFFFF' : colors.inkSecondary}
                    />
                  </View>
                  <View style={styles.optionBody}>
                    <Text
                      style={[
                        styles.optionTitle,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {preset.title}
                    </Text>
                    <Text style={[styles.optionDesc, { color: colors.inkSecondary }]}>
                      {preset.description}
                    </Text>
                    <Text
                      style={[
                        styles.optionBadge,
                        { color: active ? colors.primary : colors.inkMuted },
                      ]}>
                      {preset.badgeText}
                    </Text>
                  </View>
                  {active ? (
                    <Check size={18} color={colors.primary} strokeWidth={3} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : step === 3 ? (
          <View style={styles.section}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
              <ShieldCheck size={24} color={colors.primary} />
            </View>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              Protege tu cuenta de Administrador
            </Text>
            <Text style={[styles.stepDesc, { color: colors.inkSecondary }]}>
              Crea un PIN personal de 4 a 6 dígitos para entrar a Configuración,
              reportes, cancelaciones y reembolsos.
            </Text>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Nuevo PIN de Administrador (opcional)
              </Text>
              <TextInput
                value={pinInput}
                onChangeText={(txt) => {
                  setPinInput(txt.replace(/\D/g, '').slice(0, 6));
                  if (pinError) setPinError(null);
                }}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="Ej. 4829"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  styles.pinInput,
                  {
                    borderColor: pinError ? colors.danger : colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.ink,
                  },
                ]}
              />
              {pinError ? (
                <Text style={[styles.errorText, { color: colors.danger }]}>
                  {pinError}
                </Text>
              ) : (
                <Text style={[styles.hintText, { color: colors.inkMuted }]}>
                  Si lo dejas vacío se mantendrá el PIN de prueba (1234) hasta que lo
                  cambies en Equipo y PIN.
                </Text>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              ¿Cómo quieres iniciar tu menú?
            </Text>
            <Text style={[styles.stepDesc, { color: colors.inkSecondary }]}>
              Puedes explorar con platillos de ejemplo o arrancar con la carta limpia
              para cargar tus propios productos.
            </Text>

            <Pressable
              onPress={() => setMenuMode('DEMO')}
              style={[
                styles.optionCard,
                {
                  borderColor:
                    menuMode === 'DEMO' ? colors.primary : colors.borderStrong,
                  backgroundColor:
                    menuMode === 'DEMO' ? colors.primarySoft : colors.surfaceSubtle,
                },
              ]}>
              <View
                style={[
                  styles.optionIcon,
                  {
                    backgroundColor:
                      menuMode === 'DEMO' ? colors.primary : colors.surface,
                  },
                ]}>
                <UtensilsCrossed
                  size={20}
                  color={menuMode === 'DEMO' ? '#FFFFFF' : colors.inkSecondary}
                />
              </View>
              <View style={styles.optionBody}>
                <Text
                  style={[
                    styles.optionTitle,
                    { color: menuMode === 'DEMO' ? colors.primary : colors.ink },
                  ]}>
                  Menú de ejemplo (Taquería)
                </Text>
                <Text style={[styles.optionDesc, { color: colors.inkSecondary }]}>
                  Ideal para probar cobros, combos, modificadores y cocina al instante.
                </Text>
              </View>
              {menuMode === 'DEMO' ? (
                <Check size={18} color={colors.primary} strokeWidth={3} />
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => setMenuMode('BLANK')}
              style={[
                styles.optionCard,
                {
                  borderColor:
                    menuMode === 'BLANK' ? colors.primary : colors.borderStrong,
                  backgroundColor:
                    menuMode === 'BLANK' ? colors.primarySoft : colors.surfaceSubtle,
                },
              ]}>
              <View
                style={[
                  styles.optionIcon,
                  {
                    backgroundColor:
                      menuMode === 'BLANK' ? colors.primary : colors.surface,
                  },
                ]}>
                <FilePlus2
                  size={20}
                  color={menuMode === 'BLANK' ? '#FFFFFF' : colors.inkSecondary}
                />
              </View>
              <View style={styles.optionBody}>
                <Text
                  style={[
                    styles.optionTitle,
                    { color: menuMode === 'BLANK' ? colors.primary : colors.ink },
                  ]}>
                  Empezar en blanco
                </Text>
                <Text style={[styles.optionDesc, { color: colors.inkSecondary }]}>
                  Conserva tipos de pedido, pagos, salas y estaciones sugeridas; sin
                  productos de ejemplo.
                </Text>
              </View>
              {menuMode === 'BLANK' ? (
                <Check size={18} color={colors.primary} strokeWidth={3} />
              ) : null}
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        {step > 1 ? (
          <Pressable
            onPress={() => setStep((s) => (s === 4 ? 3 : s === 3 ? 2 : 1))}
            style={[
              styles.backBtn,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
              },
            ]}>
            <ArrowLeft size={16} color={colors.ink} />
            <Text style={[styles.backText, { color: colors.ink }]}>Atrás</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={handleNext}
          style={[styles.nextBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.nextText}>
            {step === 4 ? 'Comenzar' : 'Continuar'}
          </Text>
          {step === 4 ? (
            <Check size={16} color="#FFFFFF" strokeWidth={3} />
          ) : (
            <ArrowRight size={16} color="#FFFFFF" />
          )}
        </Pressable>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={handleSkip}>
      {isFullScreen ? (
        <ModalSafeAreaView
          avoidKeyboard
          style={[styles.fullRoot, { backgroundColor: colors.canvas }]}>
          {content}
        </ModalSafeAreaView>
      ) : (
        <ModalSafeBackdrop isFullScreen={false} avoidKeyboard style={styles.backdrop}>
          {content}
        </ModalSafeBackdrop>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    overflow: 'hidden',
  },
  cardFull: {
    flex: 1,
  },
  cardModal: {
    maxWidth: 540,
    maxHeight: '90%',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 12,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 999,
  },
  bodyScroll: {
    flex: 1,
  },
  body: {
    padding: 20,
  },
  section: {
    gap: 11,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  stepTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  stepDesc: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  field: {
    gap: 6,
    marginTop: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  pinInput: {
    fontSize: 20,
    letterSpacing: 6,
    fontWeight: '800',
  },
  hintText: {
    fontSize: 12,
    lineHeight: 17,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 13,
    marginTop: 2,
  },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  optionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  optionDesc: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  optionBadge: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 11,
  },
  nextText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
});
