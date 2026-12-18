import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  History,
  ImagePlus,
  LayoutGrid,
  List,
  Lock,
  Moon,
  Package,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  Smartphone,
  Store,
  Sun,
  Trash2,
  Utensils,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { TableShape } from '@/data/seed/taqueriaSeed';
import { LanSyncPanel } from '@/features/admin/LanSyncPanel';
import { OrderAndPaymentConfigPanel } from '@/features/admin/OrderAndPaymentConfigPanel';
import { PrintersPanel } from '@/features/admin/PrintersPanel';
import { TeamPinPanel } from '@/features/admin/TeamPinPanel';
import {
  usePosStore,
  type ModifierControlStyle,
  type PosOperationMode,
  type TileBorderRadiusPreset,
  type TileVisualStyle,
} from '@/store/usePosStore';

import { BRAND_PALETTE_LIST, type ColorSchemeMode } from '@/ui/theme';
import { useAppTheme } from '@/ui/useAppTheme';
import { pickImageAsDataUri } from '@/utils/imagePicker';
import { playPosSound } from '@/utils/posSounds';

const TABLE_COLORS = [
  '#0F4C5C',
  '#256D43',
  '#1E4B8F',
  '#C2410C',
  '#6D28D9',
  '#475569',
];

type StoreConfigTab =
  | 'STORE'
  | 'CHANNELS'
  | 'APPEARANCE'
  | 'TABLES'
  | 'TEAM'
  | 'LAN'
  | 'PRINTERS';

export default function StoreSettingsScreen() {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;
  const {
    isReady,
    catalog,
    brandThemeId,
    colorSchemeMode,
    showProductImages,
    posViewMode,
    kdsMode,
    storeProfile,
    posLayoutPrefs,
    staffMembers,
    pinSecurity,
    lanConfig,
    lanConnectionState,
    lanLastError,
    lastSyncedAt,
    nativeHostSupported,
    nativeHostRunning,
    nativeHostIp,
    nativeHostClientsCount,
    nativeHostError,
    connectedDevices,
    kdsStationAssignments,
    printers,
    autoPrintKitchenOnSend,
    bootstrap,
    setBrandTheme,
    setColorSchemeMode,
    setShowProductImages,
    setPosViewMode,
    setKdsMode,
    updateStoreProfile,
    updatePosLayoutPrefs,
    applyOperationMode,
    updatePinSecurity,
    updateLanConfig,
    setNetworkRole,
    setKdsStationAssignment,
    reconnectLanHub,
    triggerManualSync,
    setAutoPrintKitchenOnSend,
    addPrinter,
    updatePrinter,
    deletePrinter,
    discoverLanPrinters,
    listBluetoothPrinters,
    testPrinter,
    addStaffMember,
    updateStaffMember,
    addTable,
    updateTable,
    moveTableOrder,
    deleteTable,
    addDiningOption,
    updateDiningOption,
    deleteDiningOption,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
  } = usePosStore();

  const [selectedSection, setSelectedSection] = useState<StoreConfigTab | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const activeTab: StoreConfigTab = selectedSection ?? 'STORE';

  // Store profile local edits
  const [orgInput, setOrgInput] = useState(storeProfile.organizationName);
  const [storeInput, setStoreInput] = useState(storeProfile.storeName);
  const [phoneInput, setPhoneInput] = useState(storeProfile.phone);
  const [addressInput, setAddressInput] = useState(storeProfile.address);
  const [footerInput, setFooterInput] = useState(storeProfile.receiptFooter);

  // Predefined tables state
  const [newTableName, setNewTableName] = useState('');
  const [newTableZone, setNewTableZone] = useState('');
  const [newTableColor, setNewTableColor] = useState(TABLE_COLORS[0]);
  const [newTableShape, setNewTableShape] = useState<TableShape>('SQUARE');
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [editTableName, setEditTableName] = useState('');
  const [editTableZone, setEditTableZone] = useState('');
  const [editTableColor, setEditTableColor] = useState(TABLE_COLORS[0]);
  const [editTableShape, setEditTableShape] = useState<TableShape>('SQUARE');

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2300);
    return () => clearTimeout(t);
  }, [toast]);

  if (!isReady || !catalog) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const handleGoBack = () => {
    router.replace('/pos');
  };

  const handleUploadLogo = async () => {
    try {
      const uri = await pickImageAsDataUri([1, 1]);
      if (uri) {
        updateStoreProfile({ logoUrl: uri });
        setToast('Logo de tienda actualizado');
      }
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'No se pudo cargar el logotipo.'
      );
    }
  };

  const sectionList: {
    id: StoreConfigTab;
    title: string;
    subtitle: string;
    icon: typeof Store;
    badge?: string;
    badgeTone?: 'success' | 'neutral';
  }[] = [
    {
      id: 'STORE',
      title: 'Tienda y logotipo',
      subtitle: 'Nombre, sucursal, dirección, teléfono y pie del ticket',
      icon: Store,
      badge: storeProfile.logoUrl ? 'Con logo' : undefined,
      badgeTone: 'success',
    },
    {
      id: 'CHANNELS',
      title: 'Tipos de pedido y pagos',
      subtitle: 'Activa canales (DiDi, Uber, En línea), % extra y comisiones',
      icon: CreditCard,
      badge: `${catalog.diningOptions.filter((d) => d.isActive !== false).length} canales`,
      badgeTone: 'neutral',
    },
    {
      id: 'APPEARANCE',
      title: 'Apariencia del TPV',
      subtitle: 'Modo rápido/restaurante, tema, columnas, platos y propinas',
      icon: Palette,
      badge:
        posLayoutPrefs.operationMode === 'BASIC_POS' ? 'Básico' : 'Restaurante',
      badgeTone: 'neutral',
    },
    {
      id: 'TABLES',
      title: 'Mesas y Cocina (KDS)',
      subtitle: 'Modo 1 toque, tiempos T1/T2/T3 y mesas predefinidas',
      icon: Utensils,
      badge: `${catalog.tables.length} mesas`,
      badgeTone: 'neutral',
    },
    {
      id: 'TEAM',
      title: 'Equipo y PIN',
      subtitle: 'Usuarios, roles y protección por PIN',
      icon: Lock,
      badge: pinSecurity.pinLockEnabled ? 'PIN activo' : 'Libre',
      badgeTone: pinSecurity.pinLockEnabled ? 'success' : 'neutral',
    },
    {
      id: 'LAN',
      title: 'Red Local y QR',
      subtitle: 'Modo individual, Anfitrión por QR o unir meseros y cocina',
      icon: RefreshCw,
      badge: nativeHostRunning
        ? 'Anfitrión'
        : lanConnectionState === 'CONNECTED'
          ? 'Conectada'
          : 'Solo local',
      badgeTone:
        nativeHostRunning || lanConnectionState === 'CONNECTED'
          ? 'success'
          : 'neutral',
    },
    {
      id: 'PRINTERS',
      title: 'Impresoras y Pantallas',
      subtitle: 'Tiqueteras Wi-Fi/Bluetooth, pantallas KDS por estación y cajón',
      icon: Printer,
      badge: printers.length > 0 ? `${printers.length} config.` : undefined,
      badgeTone: 'neutral',
    },
  ];

  const activeSectionMeta =
    sectionList.find((s) => s.id === activeTab) ?? sectionList[0];
  const showingMobileMenu = !isWide && selectedSection === null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.canvas }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primary }]}>
        <Pressable
          onPress={() => {
            if (!isWide && selectedSection !== null) {
              setSelectedSection(null);
              return;
            }
            handleGoBack();
          }}
          style={styles.backBtn}
          hitSlop={8}>
          <ArrowLeft size={18} color="#FFFFFF" />
          <Text style={styles.backText}>
            {!isWide && selectedSection !== null ? 'Configuración' : 'Ventas'}
          </Text>
        </Pressable>

        <Text style={styles.topTitle} numberOfLines={1}>
          {showingMobileMenu
            ? 'Configuración'
            : isWide
              ? 'Configuración de tienda'
              : activeSectionMeta.title}
        </Text>

        {!showingMobileMenu ? (
          <View style={styles.savedStatusChip}>
            <Check size={13} color="#4ADE80" />
            <Text style={styles.savedStatusText}>Auto</Text>
          </View>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      {showingMobileMenu ? (
        <ScrollView contentContainerStyle={styles.menuHubContent}>
          <Text style={[styles.menuGroupLabel, { color: colors.inkMuted }]}>
            CONFIGURACIÓN DE TIENDA
          </Text>

          <View
            style={[
              styles.menuCardGroup,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            {sectionList.map((sec, idx) => {
              const Icon = sec.icon;
              return (
                <Pressable
                  key={sec.id}
                  onPress={() => setSelectedSection(sec.id)}
                  style={({ pressed }) => [
                    styles.menuHubRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.border,
                    },
                    pressed && { backgroundColor: colors.surfaceSubtle },
                  ]}>
                  <View
                    style={[
                      styles.menuIconWrap,
                      { backgroundColor: colors.primarySoft },
                    ]}>
                    <Icon size={19} color={colors.primary} />
                  </View>
                  <View style={styles.menuRowTextCol}>
                    <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                      {sec.title}
                    </Text>
                    <Text
                      style={[styles.menuRowSub, { color: colors.inkSecondary }]}
                      numberOfLines={2}>
                      {sec.subtitle}
                    </Text>
                  </View>
                  {sec.badge ? (
                    <View
                      style={[
                        styles.menuBadge,
                        {
                          backgroundColor:
                            sec.badgeTone === 'success'
                              ? colors.successSoft
                              : colors.surfaceMuted,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.menuBadgeText,
                          {
                            color:
                              sec.badgeTone === 'success'
                                ? colors.success
                                : colors.inkSecondary,
                          },
                        ]}>
                        {sec.badge}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.menuGroupLabel, { color: colors.inkMuted }]}>
            ACCESOS DIRECTOS
          </Text>

          <View
            style={[
              styles.menuCardGroup,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Pressable
              onPress={() => router.push('/items')}
              style={({ pressed }) => [
                styles.menuHubRow,
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: colors.primarySoft },
                ]}>
                <Package size={19} color={colors.primary} />
              </View>
              <View style={styles.menuRowTextCol}>
                <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                  Artículos y combos
                </Text>
                <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]}>
                  Productos, precios, categorías, modificadores y combos
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => router.push('/reports' as Href)}
              style={({ pressed }) => [
                styles.menuHubRow,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                },
                pressed && { backgroundColor: colors.surfaceSubtle },
              ]}>
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: colors.primarySoft },
                ]}>
                <History size={19} color={colors.primary} />
              </View>
              <View style={styles.menuRowTextCol}>
                <Text style={[styles.menuRowTitle, { color: colors.ink }]}>
                  Reportes de ventas
                </Text>
                <Text style={[styles.menuRowSub, { color: colors.inkSecondary }]}>
                  Ventas diarias, métodos de pago y productos más vendidos
                </Text>
              </View>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.adminBodyRow}>
          {isWide ? (
            <ScrollView
              style={[
                styles.desktopRail,
                {
                  backgroundColor: colors.surface,
                  borderRightColor: colors.border,
                },
              ]}
              contentContainerStyle={styles.desktopRailContent}>
              <Text style={[styles.menuGroupLabel, { color: colors.inkMuted }]}>
                SECCIONES
              </Text>
              {sectionList.map((sec) => {
                const Icon = sec.icon;
                const active = activeTab === sec.id;
                return (
                  <Pressable
                    key={sec.id}
                    onPress={() => setSelectedSection(sec.id)}
                    style={[
                      styles.railItem,
                      active && { backgroundColor: colors.primarySoft },
                    ]}>
                    <Icon
                      size={17}
                      color={active ? colors.primary : colors.inkSecondary}
                    />
                    <Text
                      style={[
                        styles.railItemText,
                        { color: active ? colors.primary : colors.ink },
                      ]}
                      numberOfLines={1}>
                      {sec.title}
                    </Text>
                  </Pressable>
                );
              })}

              <View
                style={[styles.railDivider, { backgroundColor: colors.border }]}
              />

              <Pressable
                onPress={() => router.push('/items')}
                style={styles.railItem}>
                <Package size={17} color={colors.inkSecondary} />
                <Text style={[styles.railItemText, { color: colors.ink }]}>
                  Artículos y combos
                </Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/reports' as Href)}
                style={styles.railItem}>
                <History size={17} color={colors.inkSecondary} />
                <Text style={[styles.railItemText, { color: colors.ink }]}>
                  Reportes de ventas
                </Text>
              </Pressable>
            </ScrollView>
          ) : null}

          <ScrollView style={styles.detailScroll} contentContainerStyle={styles.content}>
        {activeTab === 'STORE' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Logotipo e información del negocio
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Aparece en el menú lateral, encabezados y tickets/recibos del cliente.
              </Text>

              <View style={styles.logoUploadRow}>
                <View
                  style={[
                    styles.logoPreview,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primaryBorder,
                    },
                  ]}>
                  {storeProfile.logoUrl ? (
                    <Image
                      source={{ uri: storeProfile.logoUrl }}
                      style={styles.fillImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Store size={28} color={colors.primary} />
                  )}
                </View>

                <View style={styles.logoActions}>
                  <Pressable
                    onPress={() => void handleUploadLogo()}
                    style={[
                      styles.uploadBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primaryBorder,
                      },
                    ]}>
                    <ImagePlus size={15} color={colors.primary} />
                    <Text style={[styles.uploadBtnText, { color: colors.primary }]}>
                      Subir logotipo
                    </Text>
                  </Pressable>

                  {storeProfile.logoUrl ? (
                    <Pressable
                      onPress={() => {
                        updateStoreProfile({ logoUrl: null });
                        setToast('Logotipo quitado');
                      }}
                      style={[
                        styles.outlineBtn,
                        { borderColor: colors.borderStrong },
                      ]}>
                      <Text style={[styles.outlineBtnText, { color: colors.danger }]}>
                        Quitar logo
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Nombre del negocio
                </Text>
                <TextInput
                  value={orgInput}
                  onChangeText={setOrgInput}
                  placeholder="Ej. Taquería El Buen Sabor"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Nombre de sucursal
                </Text>
                <TextInput
                  value={storeInput}
                  onChangeText={setStoreInput}
                  placeholder="Ej. Sucursal Centro"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Teléfono / WhatsApp de la tienda
                </Text>
                <TextInput
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  placeholder="Ej. 662-123-4567"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="phone-pad"
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Dirección
                </Text>
                <TextInput
                  value={addressInput}
                  onChangeText={setAddressInput}
                  placeholder="Ej. Blvd. Kino #340, Hermosillo"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                  Mensaje al pie del ticket
                </Text>
                <TextInput
                  value={footerInput}
                  onChangeText={setFooterInput}
                  placeholder="Ej. ¡Gracias por su preferencia!"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <Pressable
                onPress={() => {
                  updateStoreProfile({
                    organizationName: orgInput.trim() || storeProfile.organizationName,
                    storeName: storeInput.trim() || storeProfile.storeName,
                    phone: phoneInput.trim(),
                    address: addressInput.trim(),
                    receiptFooter: footerInput.trim(),
                  });
                  setToast('Información de tienda guardada');
                }}
                style={[
                  styles.primaryBtn,
                  styles.selfStartBtn,
                  { backgroundColor: colors.primary },
                ]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Guardar información</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {activeTab === 'APPEARANCE' ? (
          <View style={styles.sectionStack}>
            {/* Operation Mode Preset (Basic POS vs Restaurant) */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Modo de operación del punto de venta
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Cambia entre un TPV rápido minimalista o el flujo completo de restaurante
                con platos y cocina.
              </Text>

              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'RESTAURANT',
                      label: 'Modo Restaurante / Taquería',
                      desc: 'Mesas, platos P1/P2/Centro, tickets abiertos y cocina KDS',
                    },
                    {
                      id: 'BASIC_POS',
                      label: 'TPV Básico / Mostrador',
                      desc: 'Venta directa rápida sin platos ni botón de cocina en barra',
                    },
                  ] as { id: PosOperationMode; label: string; desc: string }[]
                ).map((opt) => {
                  const active = posLayoutPrefs.operationMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        applyOperationMode(opt.id);
                        setToast(`Modo activado: ${opt.label}`);
                      }}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Configurable Station Views */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Pantallas visibles en este dispositivo
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Activa o desactiva las estaciones que aparecen en la pantalla inicial según
                lo que ocupe tu negocio.
              </Text>

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Modo Mesero
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Mapa de mesas, toma de rondas y avisos de platillos listos.
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableWaiterMode}
                  onValueChange={(v) => {
                    updatePosLayoutPrefs({ enableWaiterMode: v });
                    setToast(
                      v ? 'Modo Mesero visible en inicio' : 'Modo Mesero ocultado'
                    );
                  }}
                  color={colors.primary}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Tablero público de Entrega (TV / Barra)
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Pantalla para clientes con columnas En preparación y Listos para recoger.
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableDeliveryBoard}
                  onValueChange={(v) => {
                    updatePosLayoutPrefs({ enableDeliveryBoard: v });
                    setToast(
                      v
                        ? 'Tablero de Entrega activado en inicio'
                        : 'Tablero de Entrega ocultado'
                    );
                  }}
                  color={colors.primary}
                />
              </View>
            </View>

            {/* Light / Dark / System Theme Mode */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Tema claro / oscuro
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Elige si CocinaPOS (incluyendo la pantalla de PIN y KDS) sigue el modo del
                dispositivo o se mantiene en claro u oscuro.
              </Text>

              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'SYSTEM',
                      label: 'Automático',
                      desc: 'Según el dispositivo',
                      icon: Smartphone,
                    },
                    {
                      id: 'LIGHT',
                      label: 'Claro',
                      desc: 'Fondo blanco limpio',
                      icon: Sun,
                    },
                    {
                      id: 'DARK',
                      label: 'Oscuro',
                      desc: 'Ideal en turnos nocturnos',
                      icon: Moon,
                    },
                  ] as {
                    id: ColorSchemeMode;
                    label: string;
                    desc: string;
                    icon: typeof Sun;
                  }[]
                ).map((opt) => {
                  const active = colorSchemeMode === opt.id;
                  const ModeIcon = opt.icon;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        setColorSchemeMode(opt.id);
                        setToast(`Tema: ${opt.label}`);
                      }}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <ModeIcon
                        size={18}
                        color={active ? colors.primary : colors.inkSecondary}
                      />
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Brand palette */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Color de marca
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Personaliza la identidad del POS manteniendo alta legibilidad en todo el
                sistema.
              </Text>

              <View style={styles.paletteGrid}>
                {BRAND_PALETTE_LIST.map((preset) => {
                  const active = preset.id === brandThemeId;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => {
                        setBrandTheme(preset.id);
                        setToast(`Paleta cambiada a ${preset.name}`);
                      }}
                      style={[
                        styles.paletteCard,
                        {
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <View
                        style={[styles.swatchBig, { backgroundColor: preset.primary }]}>
                        {active ? (
                          <Check size={18} color="#FFFFFF" strokeWidth={3} />
                        ) : null}
                      </View>
                      <View style={styles.paletteTextCol}>
                        <Text style={[styles.paletteName, { color: colors.ink }]}>
                          {preset.name}
                        </Text>
                        <Text
                          style={[styles.paletteTag, { color: colors.inkSecondary }]}>
                          {preset.tagline}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Loyverse migration style & borders */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Estilo de tarjetas y bordes (transición desde Loyverse)
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Adapta el aspecto visual de los productos para que tu equipo reconozca la
                pantalla de inmediato.
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Estilo visual de tarjeta
              </Text>
              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'MODERN_PHOTO',
                      label: 'Moderno (foto completa)',
                      desc: 'Foto a borde completo con barra translúcida',
                    },
                    {
                      id: 'LOYVERSE_CLASSIC',
                      label: 'Clásico Loyverse',
                      desc: 'Borde marcado y franja inferior limpia',
                    },
                  ] as { id: TileVisualStyle; label: string; desc: string }[]
                ).map((opt) => {
                  const active = posLayoutPrefs.tileStyle === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        updatePosLayoutPrefs({ tileStyle: opt.id });
                        setToast(`Estilo: ${opt.label}`);
                      }}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Esquinas de tarjeta
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'SQUARE', label: 'Cuadrado (Loyverse)' },
                    { id: 'SOFT', label: 'Suave' },
                    { id: 'ROUNDED', label: 'Redondeado' },
                  ] as { id: TileBorderRadiusPreset; label: string }[]
                ).map((opt) => {
                  const active = posLayoutPrefs.tileRadius === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => updatePosLayoutPrefs({ tileRadius: opt.id })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Grosor de borde
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { val: 0, label: 'Sin borde' },
                    { val: 1, label: 'Fino (1px)' },
                    { val: 2, label: 'Marcado (2px)' },
                  ] as const
                ).map((opt) => {
                  const active = posLayoutPrefs.tileBorderWidth === opt.val;
                  return (
                    <Pressable
                      key={opt.val}
                      onPress={() =>
                        updatePosLayoutPrefs({ tileBorderWidth: opt.val })
                      }
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Modificadores en modales (combos y platillos)
              </Text>
              <View style={styles.choiceRow}>
                {(
                  [
                    {
                      id: 'CARDS_WITH_INDICATORS',
                      label: 'Tarjetas con Radio / Check',
                      desc: 'Táctil rápido con ícono y símbolo claro',
                    },
                    {
                      id: 'LOYVERSE_LIST',
                      label: 'Lista estilo Loyverse',
                      desc: 'Filas verticales con radio y casillas',
                    },
                  ] as { id: ModifierControlStyle; label: string; desc: string }[]
                ).map((opt) => {
                  const active = posLayoutPrefs.modifierStyle === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        updatePosLayoutPrefs({ modifierStyle: opt.id });
                        setToast(`Modificadores: ${opt.label}`);
                      }}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.choiceTitle,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: colors.inkSecondary }]}>
                        {opt.desc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Grid columns & view mode */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Cuadrícula por dispositivo
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Personaliza cuántas columnas se muestran en celular y en tablet/PC.
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Vista predeterminada del catálogo
              </Text>
              <View style={styles.pillRow}>
                <Pressable
                  onPress={() => setPosViewMode('GRID')}
                  style={[
                    styles.segPill,
                    {
                      borderColor:
                        posViewMode === 'GRID' ? colors.primary : colors.borderStrong,
                      backgroundColor:
                        posViewMode === 'GRID' ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <LayoutGrid
                    size={14}
                    color={posViewMode === 'GRID' ? '#FFFFFF' : colors.ink}
                  />
                  <Text
                    style={[
                      styles.segPillText,
                      { color: posViewMode === 'GRID' ? '#FFFFFF' : colors.ink },
                    ]}>
                    Cuadrícula
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPosViewMode('LIST')}
                  style={[
                    styles.segPill,
                    {
                      borderColor:
                        posViewMode === 'LIST' ? colors.primary : colors.borderStrong,
                      backgroundColor:
                        posViewMode === 'LIST' ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <List
                    size={14}
                    color={posViewMode === 'LIST' ? '#FFFFFF' : colors.ink}
                  />
                  <Text
                    style={[
                      styles.segPillText,
                      { color: posViewMode === 'LIST' ? '#FFFFFF' : colors.ink },
                    ]}>
                    Lista
                  </Text>
                </Pressable>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Columnas en celular
              </Text>
              <View style={styles.pillRow}>
                {([2, 3] as const).map((cols) => {
                  const active = posLayoutPrefs.mobileColumns === cols;
                  return (
                    <Pressable
                      key={cols}
                      onPress={() => updatePosLayoutPrefs({ mobileColumns: cols })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {cols} columnas
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Columnas en tablet / computadora
              </Text>
              <View style={styles.pillRow}>
                {([3, 4, 5] as const).map((cols) => {
                  const active = posLayoutPrefs.tabletColumns === cols;
                  return (
                    <Pressable
                      key={cols}
                      onPress={() => updatePosLayoutPrefs({ tabletColumns: cols })}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {cols} columnas
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Mostrar fotografías en cuadrícula de Ventas
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Si lo desactivas, se muestran tarjetas de color sólido con texto centrado
                  </Text>
                </View>
                <Switch
                  value={showProductImages}
                  onValueChange={setShowProductImages}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Mostrar precio en la cuadrícula del menú
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Desactívalo para un mosaico más limpio estilo Loyverse (ideal en 3
                    columnas móvil)
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.showPriceOnGrid}
                  onValueChange={(v) => updatePosLayoutPrefs({ showPriceOnGrid: v })}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Mostrar zona y capacidad en botones de mesas
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Oculto por defecto para distinguir mesas solo por nombre, color y forma
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.showTableZoneAndCapacity}
                  onValueChange={(v) =>
                    updatePosLayoutPrefs({ showTableZoneAndCapacity: v })
                  }
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Separar pedidos por plato / persona (P1, P2...)
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Muestra el selector de plato dentro de cada producto, en el menú móvil
                    y agrupa por plato en Cocina (KDS)
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableSeatSelection}
                  onValueChange={(v) =>
                    updatePosLayoutPrefs({ enableSeatSelection: v })
                  }
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Propina rápida opcional en Tarjeta o Transferencia
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Efectivo siempre cobra directo en 1 toque; en tarjeta muestra chips
                    opcionales (+10%, +15%, monto)
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableCardTips}
                  onValueChange={(v) =>
                    updatePosLayoutPrefs({ enableCardTips: v })
                  }
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Sonidos de confirmación (cobro, cocina y toques)
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Emite tonos sutiles al agregar productos, enviar comandas y completar
                    cobros
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableSounds}
                  onValueChange={(v) => {
                    updatePosLayoutPrefs({ enableSounds: v });
                    if (v) playPosSound('TAP', true);
                  }}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Ancho de papel térmico (simulador y ticketera)
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { val: 58, label: '58 mm (32 cols)' },
                    { val: 80, label: '80 mm (48 cols)' },
                  ] as const
                ).map((opt) => {
                  const active = posLayoutPrefs.thermalPaperWidth === opt.val;
                  return (
                    <Pressable
                      key={opt.val}
                      onPress={() => {
                        updatePosLayoutPrefs({ thermalPaperWidth: opt.val });
                        setToast(`Papel térmico: ${opt.val} mm`);
                      }}
                      style={[
                        styles.segPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.segPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ) : null}

        {activeTab === 'TABLES' ? (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Cocina (KDS) en modo rápido de 1 toque
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Activado: entra directo a cocina y se marca Listo en 1 toque.
                    Desactivado: flujo en 2 pasos (Preparar → Listo).
                  </Text>
                </View>
                <Switch
                  value={kdsMode === 'ONE_TAP'}
                  onValueChange={(v) => setKdsMode(v ? 'ONE_TAP' : 'TWO_STEP')}
                  color={colors.primary}
                />
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Tiempos de cocina (T1 / T2 / T3) en Modo Mesero
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                    Útil en restaurantes formales (entradas, plato fuerte, postre). En
                    taquerías y servicio rápido déjalo apagado para menos botones.
                  </Text>
                </View>
                <Switch
                  value={posLayoutPrefs.enableCourses}
                  onValueChange={(v) => {
                    updatePosLayoutPrefs({ enableCourses: v });
                    setToast(
                      v
                        ? 'Tiempos de cocina activados en Mesero'
                        : 'Tiempos de cocina ocultos (modo rápido)'
                    );
                  }}
                  color={colors.primary}
                />
              </View>
            </View>

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Nueva mesa predefinida
              </Text>
              <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
                Distingue tus mesas con color, forma y el orden exacto de tu local. La zona
                es opcional.
              </Text>
              <View style={styles.inlineForm}>
                <TextInput
                  value={newTableName}
                  onChangeText={setNewTableName}
                  placeholder="Ej. Mesa 5, Barra 2..."
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    styles.flexInput,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
                <TextInput
                  value={newTableZone}
                  onChangeText={setNewTableZone}
                  placeholder="Etiqueta / zona (opcional)"
                  placeholderTextColor={colors.inkMuted}
                  style={[
                    styles.input,
                    styles.zoneInputWide,
                    { borderColor: colors.borderStrong, color: colors.ink },
                  ]}
                />
              </View>

              <View style={styles.tableStyleControls}>
                <View style={styles.swatchRow}>
                  {TABLE_COLORS.map((hex) => (
                    <Pressable
                      key={hex}
                      onPress={() => setNewTableColor(hex)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: hex },
                        newTableColor === hex && styles.colorDotSelected,
                      ]}
                    />
                  ))}
                </View>

                <View style={styles.pillRow}>
                  {(
                    [
                      { id: 'SQUARE', label: 'Cuadrada' },
                      { id: 'ROUND', label: 'Redonda' },
                    ] as const
                  ).map((sh) => {
                    const active = newTableShape === sh.id;
                    return (
                      <Pressable
                        key={sh.id}
                        onPress={() => setNewTableShape(sh.id)}
                        style={[
                          styles.miniShapeBtn,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.miniShapeText,
                            { color: active ? colors.primary : colors.inkSecondary },
                          ]}>
                          {sh.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Pressable
                onPress={() => {
                  if (!newTableName.trim()) {
                    setToast('Escribe el nombre de la mesa');
                    return;
                  }
                  addTable({
                    name: newTableName.trim(),
                    zone: newTableZone.trim(),
                    color: newTableColor,
                    shape: newTableShape,
                  });
                  setNewTableName('');
                  setNewTableZone('');
                  setToast('Mesa predefinida creada');
                }}
                style={[
                  styles.primaryBtn,
                  styles.selfStartBtn,
                  { backgroundColor: colors.primary },
                ]}>
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Agregar mesa</Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Mesas configuradas ({catalog.tables.length})
              </Text>
              {catalog.tables.map((tbl, tblIdx) => {
                const isEditing = editingTableId === tbl.id;
                const tblAccent = tbl.color ?? colors.primary;
                const isRound = tbl.shape === 'ROUND';

                return (
                  <View
                    key={tbl.id}
                    style={[
                      styles.catRow,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    {isEditing ? (
                      <View style={styles.catEditBox}>
                        <View style={styles.inlineForm}>
                          <TextInput
                            value={editTableName}
                            onChangeText={setEditTableName}
                            placeholder="Nombre"
                            style={[
                              styles.input,
                              styles.flexInput,
                              { borderColor: colors.borderStrong, color: colors.ink },
                            ]}
                          />
                          <TextInput
                            value={editTableZone}
                            onChangeText={setEditTableZone}
                            placeholder="Zona (opcional)"
                            placeholderTextColor={colors.inkMuted}
                            style={[
                              styles.input,
                              styles.zoneInputWide,
                              { borderColor: colors.borderStrong, color: colors.ink },
                            ]}
                          />
                        </View>
                        <View style={styles.tableStyleControls}>
                          <View style={styles.swatchRow}>
                            {TABLE_COLORS.map((hex) => (
                              <Pressable
                                key={hex}
                                onPress={() => setEditTableColor(hex)}
                                style={[
                                  styles.colorDot,
                                  { backgroundColor: hex },
                                  editTableColor === hex && styles.colorDotSelected,
                                ]}
                              />
                            ))}
                          </View>
                          <View style={styles.pillRow}>
                            {(
                              [
                                { id: 'SQUARE', label: 'Cuadrada' },
                                { id: 'ROUND', label: 'Redonda' },
                              ] as const
                            ).map((sh) => {
                              const active = editTableShape === sh.id;
                              return (
                                <Pressable
                                  key={sh.id}
                                  onPress={() => setEditTableShape(sh.id)}
                                  style={[
                                    styles.miniShapeBtn,
                                    {
                                      borderColor: active
                                        ? colors.primary
                                        : colors.borderStrong,
                                      backgroundColor: active
                                        ? colors.primarySoft
                                        : colors.surface,
                                    },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.miniShapeText,
                                      {
                                        color: active
                                          ? colors.primary
                                          : colors.inkSecondary,
                                      },
                                    ]}>
                                    {sh.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                        <View style={styles.editActions}>
                          <Pressable
                            onPress={() => setEditingTableId(null)}
                            style={styles.cancelSmallBtn}>
                            <Text style={{ color: colors.inkSecondary, fontWeight: '700' }}>
                              Cancelar
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              updateTable(tbl.id, {
                                name: editTableName,
                                zone: editTableZone,
                                color: editTableColor,
                                shape: editTableShape,
                              });
                              setEditingTableId(null);
                              setToast('Mesa actualizada');
                            }}
                            style={[
                              styles.saveSmallBtn,
                              { backgroundColor: colors.primary },
                            ]}>
                            <Text style={styles.saveSmallText}>Guardar</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <View style={styles.catLeft}>
                          <View
                            style={[
                              styles.tableBadgeShape,
                              isRound && styles.tableBadgeRound,
                              { backgroundColor: tblAccent },
                            ]}>
                            <Utensils size={13} color="#FFFFFF" />
                          </View>
                          <View>
                            <Text style={[styles.catName, { color: colors.ink }]}>
                              {tbl.name}
                            </Text>
                            {tbl.zone ? (
                              <Text style={[styles.prodMeta, { color: colors.inkSecondary }]}>
                                {tbl.zone}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                        <View style={styles.tableRowActions}>
                          <Pressable
                            disabled={tblIdx === 0}
                            onPress={() => moveTableOrder(tbl.id, 'UP')}
                            style={[
                              styles.orderBtn,
                              { borderColor: colors.borderStrong },
                              tblIdx === 0 && { opacity: 0.35 },
                            ]}>
                            <ChevronUp size={15} color={colors.inkSecondary} />
                          </Pressable>
                          <Pressable
                            disabled={tblIdx === catalog.tables.length - 1}
                            onPress={() => moveTableOrder(tbl.id, 'DOWN')}
                            style={[
                              styles.orderBtn,
                              { borderColor: colors.borderStrong },
                              tblIdx === catalog.tables.length - 1 && { opacity: 0.35 },
                            ]}>
                            <ChevronDown size={15} color={colors.inkSecondary} />
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setEditingTableId(tbl.id);
                              setEditTableName(tbl.name);
                              setEditTableZone(tbl.zone);
                              setEditTableColor(tbl.color ?? TABLE_COLORS[0]);
                              setEditTableShape(tbl.shape ?? 'SQUARE');
                            }}
                            style={[
                              styles.outlineBtn,
                              { borderColor: colors.borderStrong },
                            ]}>
                            <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                              Editar
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              try {
                                deleteTable(tbl.id);
                                setToast('Mesa eliminada');
                              } catch (err) {
                                setToast(
                                  err instanceof Error
                                    ? err.message
                                    : 'No se pudo eliminar la mesa'
                                );
                              }
                            }}
                            style={[
                              styles.deleteIconBtn,
                              { backgroundColor: colors.dangerSoft },
                            ]}>
                            <Trash2 size={15} color={colors.danger} />
                          </Pressable>
                        </View>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {activeTab === 'TEAM' ? (
          <TeamPinPanel
            staffMembers={staffMembers}
            pinSecurity={pinSecurity}
            onUpdateSecurity={(patch) => {
              updatePinSecurity(patch);
              setToast('Política de seguridad actualizada');
            }}
            onAddStaff={(input) => {
              addStaffMember(input);
            }}
            onUpdateStaff={(id, patch) => {
              updateStaffMember(id, patch);
            }}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'LAN' ? (
          <LanSyncPanel
            lanConfig={lanConfig}
            storeName={storeProfile.organizationName}
            connectionState={lanConnectionState}
            lastError={lanLastError}
            lastSyncedAt={lastSyncedAt}
            nativeHostSupported={nativeHostSupported}
            nativeHostRunning={nativeHostRunning}
            nativeHostIp={nativeHostIp}
            nativeHostClientsCount={nativeHostClientsCount}
            nativeHostError={nativeHostError}
            connectedDevices={connectedDevices}
            onSetNetworkRole={setNetworkRole}
            onUpdateConfig={updateLanConfig}
            onReconnect={reconnectLanHub}
            onSyncNow={triggerManualSync}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'CHANNELS' ? (
          <OrderAndPaymentConfigPanel
            diningOptions={catalog.diningOptions}
            paymentMethods={catalog.paymentMethods}
            onAddDiningOption={addDiningOption}
            onUpdateDiningOption={updateDiningOption}
            onDeleteDiningOption={deleteDiningOption}
            onAddPaymentMethod={addPaymentMethod}
            onUpdatePaymentMethod={updatePaymentMethod}
            onDeletePaymentMethod={deletePaymentMethod}
            onToast={setToast}
          />
        ) : null}

        {activeTab === 'PRINTERS' ? (
          <PrintersPanel
            printers={printers}
            stations={catalog.stations}
            autoPrintKitchenOnSend={autoPrintKitchenOnSend}
            connectedDevices={connectedDevices}
            kdsStationAssignments={kdsStationAssignments}
            onSetKdsStationAssignment={setKdsStationAssignment}
            onToggleAutoPrintKitchen={setAutoPrintKitchenOnSend}
            onAddPrinter={addPrinter}
            onUpdatePrinter={updatePrinter}
            onDeletePrinter={deletePrinter}
            onDiscoverPrinters={discoverLanPrinters}
            onListBluetoothPrinters={listBluetoothPrinters}
            onTestPrinter={testPrinter}
            onToast={setToast}
          />
        ) : null}
          </ScrollView>
        </View>
      )}

      {toast ? (
        <View pointerEvents="none" style={styles.toastAnchor}>
          <View style={[styles.toastPill, { backgroundColor: colors.ink }]}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      ) : null}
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
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 60,
  },
  savedStatusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  savedStatusText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  menuHubContent: {
    padding: 16,
    gap: 12,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  menuGroupLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    paddingHorizontal: 6,
    marginTop: 4,
  },
  menuCardGroup: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuHubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowTextCol: {
    flex: 1,
    gap: 2,
  },
  menuRowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  menuRowSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  menuBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  menuBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  adminBodyRow: {
    flex: 1,
    flexDirection: 'row',
  },
  desktopRail: {
    width: 248,
    borderRightWidth: 1,
  },
  desktopRailContent: {
    padding: 12,
    gap: 4,
  },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  railItemText: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  railDivider: {
    height: 1,
    marginVertical: 10,
    marginHorizontal: 6,
  },
  detailScroll: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: 6,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    maxWidth: 840,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  sectionStack: {
    gap: 16,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  panelTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  logoUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoPreview: {
    width: 74,
    height: 74,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  logoActions: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 9,
    borderWidth: 1,
  },
  uploadBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  field: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  paletteGrid: {
    gap: 10,
  },
  paletteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  swatchBig: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteTextCol: {
    flex: 1,
  },
  paletteName: {
    fontSize: 15,
    fontWeight: '700',
  },
  paletteTag: {
    fontSize: 12,
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  choiceCard: {
    flex: 1,
    minWidth: 200,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 3,
  },
  choiceTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  choiceDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  segPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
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
    marginVertical: 4,
  },
  inlineForm: {
    flexDirection: 'row',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  zoneInputWide: {
    flex: 0.9,
  },
  tableStyleControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#181B1F',
  },
  miniShapeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniShapeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tableBadgeShape: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableBadgeRound: {
    borderRadius: 999,
  },
  orderBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  selfStartBtn: {
    alignSelf: 'flex-start',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
  },
  prodMeta: {
    fontSize: 12,
  },
  catEditBox: {
    flex: 1,
    gap: 10,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  cancelSmallBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  saveSmallBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  saveSmallText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  outlineBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tableRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteIconBtn: {
    padding: 8,
    borderRadius: 8,
  },
  toastAnchor: {
    position: 'absolute',
    top: 66,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
