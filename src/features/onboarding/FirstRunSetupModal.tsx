import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChefHat,
  ClipboardList,
  Coffee,
  FilePlus2,
  Flame,
  Monitor,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Store,
  Utensils,
  UtensilsCrossed,
  Wifi,
  Zap,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { DeviceMode } from '@/data/device-config/schemas';
import { isValidPinFormat } from '@/domain/auth/pinAuth';
import {
  BUSINESS_PRESETS,
  getBusinessPreset,
  type BusinessPresetId,
} from '@/domain/onboarding/presets';
import { formatHubDisplayAddress, normalizeHubWsUrl } from '@/domain/sync/lanSync';
import { QrScannerModal } from '@/features/admin/PairingQrComponents';
import { APP_BRAND_NAME, AppBrandMark } from '@/ui/AppBrandLogo';
import { ModalSafeAreaView, ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

export interface JoinExistingDeviceResult {
  ok: boolean;
  error?: string;
}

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
    initialDeviceMode?: DeviceMode;
  }) => void;
  onJoinExisting?: (input: {
    hubUrl: string;
    deviceMode: Exclude<DeviceMode, 'ADMIN'>;
    deviceCode: string;
    deviceName: string;
  }) => Promise<JoinExistingDeviceResult>;
}

const JOIN_STATION_OPTIONS: readonly {
  mode: Exclude<DeviceMode, 'ADMIN'>;
  title: string;
  desc: string;
  defaultCode: string;
  defaultName: string;
  icon: typeof ClipboardList;
}[] = [
  {
    mode: 'WAITER',
    title: 'Mesero',
    desc: 'Mapa de mesas, toma de comandas, pre-cuenta y avisos de cocina.',
    defaultCode: 'M1',
    defaultName: 'Mesero 1',
    icon: ClipboardList,
  },
  {
    mode: 'KDS',
    title: 'Cocina (KDS)',
    desc: 'Pantalla de comandas por estación en tiempo real.',
    defaultCode: 'K1',
    defaultName: 'Cocina 1',
    icon: ChefHat,
  },
  {
    mode: 'DELIVERY',
    title: 'Pantalla de Entrega',
    desc: 'Tablero En preparación y Listos para recoger en barra.',
    defaultCode: 'E1',
    defaultName: 'Entrega 1',
    icon: Monitor,
  },
  {
    mode: 'POS',
    title: 'Caja / TPV extra',
    desc: 'Segunda caja sincronizada con el Anfitrión principal.',
    defaultCode: 'C2',
    defaultName: 'Caja 2',
    icon: ShoppingBag,
  },
];

type SetupMode = 'CHOOSE' | 'NEW_STORE' | 'JOIN_EXISTING';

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
  onJoinExisting,
}: FirstRunSetupModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 720;

  const [setupMode, setSetupMode] = useState<SetupMode>('CHOOSE');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [orgName, setOrgName] = useState(defaultOrgName);
  const [storeName, setStoreName] = useState(defaultStoreName);
  const [presetId, setPresetId] = useState<BusinessPresetId>('TAQUERIA');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [menuMode, setMenuMode] = useState<'DEMO' | 'BLANK'>('DEMO');

  // Join existing store state (for Waiter / KDS / Delivery / Extra POS phones)
  const [joinMode, setJoinMode] = useState<Exclude<DeviceMode, 'ADMIN'>>('WAITER');
  const [joinCode, setJoinCode] = useState('M1');
  const [joinName, setJoinName] = useState('Mesero 1');
  const [joinIpInput, setJoinIpInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);

  if (!visible) return null;

  const handleSelectPreset = (nextId: BusinessPresetId) => {
    setPresetId(nextId);
    setMenuMode(getBusinessPreset(nextId).defaultMenuMode);
  };

  const handleSelectJoinStation = (opt: (typeof JOIN_STATION_OPTIONS)[number]) => {
    setJoinMode(opt.mode);
    setJoinCode(opt.defaultCode);
    setJoinName(opt.defaultName);
    setJoinError(null);
  };

  const handleJoinWithAddress = async (rawAddress: string): Promise<JoinExistingDeviceResult> => {
    if (!onJoinExisting) {
      return { ok: false, error: 'Conexión LAN no disponible en esta pantalla.' };
    }
    const trimmed = rawAddress.trim();
    if (!trimmed) {
      setJoinError('Escribe la IP del Anfitrión (ej. 192.168.1.50) o escanea su QR.');
      return { ok: false, error: 'Falta la IP del Anfitrión.' };
    }
    setJoining(true);
    setJoinError(null);
    try {
      const normalized = normalizeHubWsUrl(trimmed);
      const res = await onJoinExisting({
        hubUrl: normalized,
        deviceMode: joinMode,
        deviceCode: joinCode.trim().toUpperCase() || 'M1',
        deviceName: joinName.trim() || 'Mesero 1',
      });
      if (!res.ok) {
        setJoinError(
          res.error ??
            `No se pudo conectar a ${formatHubDisplayAddress(normalized, 8787)}. Verifica que ambos estén en el mismo Wi-Fi.`
        );
      }
      return res;
    } finally {
      setJoining(false);
    }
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
      initialDeviceMode: 'POS',
    });
  };

  const handleSkip = () => {
    onComplete({
      organizationName: defaultOrgName,
      storeName: defaultStoreName,
      businessPresetId: presetId,
      menuMode: 'DEMO',
      initialDeviceMode: 'POS',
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
              {setupMode === 'CHOOSE'
                ? 'Elige el rol permanente de este equipo'
                : setupMode === 'JOIN_EXISTING'
                  ? 'Unirse a un local existente (Mesero / Cocina)'
                  : `Configuración del negocio · Paso ${step} de 4`}
            </Text>
          </View>
        </View>
        {setupMode === 'NEW_STORE' ? (
          <Pressable onPress={handleSkip} hitSlop={8}>
            <Text style={[styles.skipText, { color: colors.inkMuted }]}>Omitir</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Progress segments (only during NEW_STORE wizard) */}
      {setupMode === 'NEW_STORE' ? (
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
      ) : null}

      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled">
        {setupMode === 'CHOOSE' ? (
          <View style={styles.section}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              ¿Cómo va a trabajar este equipo?
            </Text>
            <Text style={[styles.stepDesc, { color: colors.inkSecondary }]}>
              Fija el perfil desde el inicio para que siempre abra directo en su
              estación. Para cambiarlo después se pedirá PIN de Dueño o Gerente.
            </Text>

            <Pressable
              onPress={() => {
                setStep(1);
                setSetupMode('NEW_STORE');
              }}
              style={[
                styles.optionCard,
                {
                  borderColor: colors.primary,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <View style={[styles.optionIcon, { backgroundColor: colors.primary }]}>
                <Store size={20} color="#FFFFFF" />
              </View>
              <View style={styles.optionBody}>
                <Text style={[styles.optionTitle, { color: colors.primary }]}>
                  Soy el negocio principal (Caja / Anfitrión)
                </Text>
                <Text style={[styles.optionDesc, { color: colors.inkSecondary }]}>
                  Configura tu tienda, giro, menú y PIN de dueño. Esta tablet
                  controla cobros, cortes e impresora principal.
                </Text>
              </View>
              <ArrowRight size={18} color={colors.primary} />
            </Pressable>

            <Pressable
              onPress={() => {
                setJoinError(null);
                setSetupMode('JOIN_EXISTING');
              }}
              style={[
                styles.optionCard,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <View style={[styles.optionIcon, { backgroundColor: colors.surface }]}>
                <Wifi size={20} color={colors.primary} />
              </View>
              <View style={styles.optionBody}>
                <Text style={[styles.optionTitle, { color: colors.ink }]}>
                  Unirme a un local existente (Mesero / Cocina)
                </Text>
                <Text style={[styles.optionDesc, { color: colors.inkSecondary }]}>
                  Para celulares de mesero, pantalla de cocina KDS o entrega.
                  Escanea el QR de la caja principal y entra directo sin tutorial.
                </Text>
              </View>
              <ArrowRight size={18} color={colors.inkSecondary} />
            </Pressable>
          </View>
        ) : setupMode === 'JOIN_EXISTING' ? (
          <View style={styles.section}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              1. ¿Qué estación será este equipo?
            </Text>
            <Text style={[styles.stepDesc, { color: colors.inkSecondary }]}>
              Se fijará en este rol automáticamente al conectarse al Anfitrión.
            </Text>

            {JOIN_STATION_OPTIONS.map((opt) => {
              const active = joinMode === opt.mode;
              const Icon = opt.icon;
              return (
                <Pressable
                  key={opt.mode}
                  onPress={() => handleSelectJoinStation(opt)}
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
                      size={19}
                      color={active ? '#FFFFFF' : colors.inkSecondary}
                    />
                  </View>
                  <View style={styles.optionBody}>
                    <Text
                      style={[
                        styles.optionTitle,
                        { color: active ? colors.primary : colors.ink },
                      ]}>
                      {opt.title}
                    </Text>
                    <Text
                      style={[styles.optionDesc, { color: colors.inkSecondary }]}>
                      {opt.desc}
                    </Text>
                  </View>
                  {active ? (
                    <Check size={18} color={colors.primary} strokeWidth={3} />
                  ) : null}
                </Pressable>
              );
            })}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.ink }]}>
                Nombre de este equipo (visible en Caja)
              </Text>
              <TextInput
                value={joinName}
                onChangeText={setJoinName}
                placeholder="Ej. Mesero Juan / Cocina Plancha"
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

            <Text style={[styles.stepTitle, { color: colors.ink, marginTop: 6 }]}>
              2. Conectar con la Caja principal
            </Text>

            <Pressable
              disabled={joining}
              onPress={() => setQrScannerOpen(true)}
              style={[
                styles.nextBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: joining ? 0.65 : 1,
                },
              ]}>
              <QrCode size={17} color="#FFFFFF" />
              <Text style={styles.nextText}>Escanear QR del Anfitrión</Text>
            </Pressable>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.ink }]}>
                O escribe solo la IP de la Caja principal
              </Text>
              <TextInput
                value={joinIpInput}
                onChangeText={(txt) => {
                  setJoinIpInput(txt);
                  if (joinError) setJoinError(null);
                }}
                placeholder="Ej. 192.168.1.50"
                placeholderTextColor={colors.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => void handleJoinWithAddress(joinIpInput)}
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

            {joinError ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {joinError}
              </Text>
            ) : null}
          </View>
        ) : step === 1 ? (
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

      {setupMode !== 'CHOOSE' ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}>
          <Pressable
            onPress={() => {
              if (setupMode === 'JOIN_EXISTING') {
                setSetupMode('CHOOSE');
                return;
              }
              if (step > 1) {
                setStep((s) => (s === 4 ? 3 : s === 3 ? 2 : 1));
              } else {
                setSetupMode('CHOOSE');
              }
            }}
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

          {setupMode === 'JOIN_EXISTING' ? (
            <Pressable
              disabled={joining || !joinIpInput.trim()}
              onPress={() => void handleJoinWithAddress(joinIpInput)}
              style={[
                styles.nextBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: joining || !joinIpInput.trim() ? 0.55 : 1,
                },
              ]}>
              {joining ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Check size={16} color="#FFFFFF" strokeWidth={3} />
              )}
              <Text style={styles.nextText}>
                {joining ? 'Conectando...' : 'Conectar y entrar'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleNext}
              style={[styles.nextBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.nextText}>
                {step === 4 ? 'Comenzar en Caja' : 'Continuar'}
              </Text>
              {step === 4 ? (
                <Check size={16} color="#FFFFFF" strokeWidth={3} />
              ) : (
                <ArrowRight size={16} color="#FFFFFF" />
              )}
            </Pressable>
          )}
        </View>
      ) : null}

      <QrScannerModal
        visible={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onPaired={async (data) => {
          const res = await handleJoinWithAddress(data.hubUrl);
          if (!res.ok) {
            return { ok: false, error: res.error };
          }
          return {
            ok: true,
            hostLabel: data.hostDeviceName || data.storeName || 'Anfitrión local',
          };
        }}
      />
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
