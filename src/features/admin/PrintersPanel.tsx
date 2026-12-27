import {
  Bluetooth,
  Check,
  ChevronRight,
  Eye,
  Layers,
  Monitor,
  Pencil,
  Plus,
  Printer,
  Search,
  Smartphone,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import type { PrinterConfig, PrinterScope } from '@/data/device-config/schemas';
import type {
  NativeBluetoothListResult,
  PairedBluetoothPrinter,
} from '@/data/native/cocinaLanNative';
import type {
  DiscoveredLanPrinter,
  LanDiscoverResult,
} from '@/data/printing/thermalPrintService';
import type { SeedStation } from '@/data/seed/taqueriaSeed';
import type {
  KitchenRoundPrintMode,
  ThermalPaperWidth,
} from '@/domain/printing/escpos';
import {
  buildSamplePrinterPreviewOrder,
  findPrinterModelProfile,
  PRINTER_MODEL_PROFILES,
  type PrinterDriverProtocol,
  type PrinterModelProfile,
} from '@/domain/printing/printerProfiles';
import { isPrinterVisibleToDevice } from '@/domain/printing/printerRouter';
import { ReceiptPaperPreview } from '@/features/printing/ReceiptPaperPreview';
import type { StoreProfile } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';

interface PrintersPanelProps {
  printers: readonly PrinterConfig[];
  currentDeviceCode?: string;
  stations: readonly SeedStation[];
  storeProfile: StoreProfile;
  storeId: string;
  defaultPaperWidthMm: ThermalPaperWidth;
  autoPrintKitchenOnSend: boolean;
  kitchenRoundPrintMode?: KitchenRoundPrintMode;
  onChangeDefaultPaperWidth: (width: ThermalPaperWidth) => void;
  onToggleAutoPrintKitchen: (enabled: boolean) => void;
  onChangeKitchenRoundPrintMode?: (mode: KitchenRoundPrintMode) => void;
  onAddPrinter: (input: Omit<PrinterConfig, 'id'>) => PrinterConfig;
  onUpdatePrinter: (id: string, patch: Partial<PrinterConfig>) => void;
  onDeletePrinter: (id: string) => void;
  onDiscoverPrinters?: (port?: number) => Promise<LanDiscoverResult>;
  onListBluetoothPrinters?: () => Promise<NativeBluetoothListResult>;
  onTestPrinter: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onTestPrinterDraft?: (
    draft: Omit<PrinterConfig, 'id'>
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenPrinterGroups?: () => void;
  onOpenKdsScreens?: () => void;
  onToast: (message: string) => void;
}

function PrinterModelPickerModal({
  visible,
  selectedModelId,
  onClose,
  onSelect,
}: {
  visible: boolean;
  selectedModelId: string;
  onClose: () => void;
  onSelect: (profile: PrinterModelProfile) => void;
}) {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState('');

  if (!visible) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? PRINTER_MODEL_PROFILES.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q)
      )
    : PRINTER_MODEL_PROFILES;

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <ModalSafeAreaView style={[styles.modalScreen, { backgroundColor: colors.canvas }]}>
        <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
          <Pressable onPress={onClose} style={styles.modalCloseBtn} hitSlop={8}>
            <X size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.modalHeaderTextCol}>
            <Text style={styles.modalHeaderTitle}>Modelo de impresora</Text>
            <Text style={styles.modalHeaderSub}>
              Elige tu modelo o selecciona &quot;Otro modelo&quot; para ajuste manual
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.modalSearchBar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}>
          <View
            style={[
              styles.searchInputWrap,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Search size={17} color={colors.inkMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar Epson, Star, Xprinter, Bixolon, 58mm..."
              placeholderTextColor={colors.inkMuted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.modalListContent}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const active = item.id === selectedModelId;
            return (
              <Pressable
                onPress={() => {
                  onSelect(item);
                  setQuery('');
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.modelRow,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                  pressed && { opacity: 0.85 },
                ]}>
                <View style={styles.modelRowInfo}>
                  <Text style={[styles.modelBrand, { color: colors.primary }]}>
                    {item.brand.toUpperCase()}
                  </Text>
                  <Text style={[styles.modelName, { color: colors.ink }]}>
                    {item.name}
                  </Text>
                  <Text style={[styles.modelNotes, { color: colors.inkSecondary }]}>
                    {item.defaultPaperWidthMm} mm ·{' '}
                    {item.defaultConnection === 'TCP_LAN' ? 'Wi-Fi / LAN' : 'Bluetooth'} ·{' '}
                    {item.driverProtocol === 'STAR_PRNT' ? 'StarPRNT / ESC' : 'ESC/POS'}
                    {item.autoCut ? ' · Corte auto' : ' · Sin corte'}
                  </Text>
                  <Text style={[styles.modelHint, { color: colors.inkMuted }]}>
                    {item.notes}
                  </Text>
                </View>
                {active ? (
                  <Check size={19} color={colors.primary} strokeWidth={3} />
                ) : (
                  <ChevronRight size={17} color={colors.inkMuted} />
                )}
              </Pressable>
            );
          }}
        />
      </ModalSafeAreaView>
    </Modal>
  );
}

export function PrintersPanel({
  printers,
  currentDeviceCode = '',
  stations,
  storeProfile,
  storeId,
  defaultPaperWidthMm,
  autoPrintKitchenOnSend,
  kitchenRoundPrintMode = 'NEW_ONLY',
  onChangeDefaultPaperWidth,
  onToggleAutoPrintKitchen,
  onChangeKitchenRoundPrintMode,
  onAddPrinter,
  onUpdatePrinter,
  onDeletePrinter,
  onDiscoverPrinters,
  onListBluetoothPrinters,
  onTestPrinter,
  onTestPrinterDraft,
  onOpenPrinterGroups,
  onOpenKdsScreens,
  onToast,
}: PrintersPanelProps) {
  const { colors } = useAppTheme();

  // Editor modal / form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingPrinterId, setEditingPrinterId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [modelId, setModelId] = useState<string>('generic-80');
  const [driverProtocol, setDriverProtocol] =
    useState<PrinterDriverProtocol>('ESC_POS');
  const [connectionType, setConnectionType] = useState<'TCP_LAN' | 'BLUETOOTH'>(
    'TCP_LAN'
  );
  const [printerScope, setPrinterScope] = useState<PrinterScope>('SHARED');
  const [addressInput, setAddressInput] = useState('');
  const [portInput, setPortInput] = useState('9100');
  const [paperWidthMm, setPaperWidthMm] = useState<58 | 80>(80);
  const [autoCut, setAutoCut] = useState(true);
  const [printsReceipts, setPrintsReceipts] = useState(true);
  const [printsKitchen, setPrintsKitchen] = useState(false);
  const [autoPrintReceipts, setAutoPrintReceipts] = useState(false);
  const [printSingleItemPerTicket, setPrintSingleItemPerTicket] = useState(false);
  const [groupIdenticalKitchenItems, setGroupIdenticalKitchenItems] = useState(true);
  const [opensCashDrawer, setOpensCashDrawer] = useState(false);
  const [selectedStationIds, setSelectedStationIds] = useState<string[]>([]);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [testingDraft, setTestingDraft] = useState(false);

  // Preview state
  const [previewKind, setPreviewKind] = useState<'RECEIPT' | 'KITCHEN'>('RECEIPT');
  const [previewWidthMm, setPreviewWidthMm] = useState<58 | 80>(defaultPaperWidthMm);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Discovery state
  const [testingId, setTestingId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredLanPrinter[]>([]);
  const [scannedSubnets, setScannedSubnets] = useState<string[]>([]);
  const [hasScannedOnce, setHasScannedOnce] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [btScanning, setBtScanning] = useState(false);
  const [btDevices, setBtDevices] = useState<PairedBluetoothPrinter[]>([]);
  const [btError, setBtError] = useState<string | null>(null);
  const [btScannedOnce, setBtScannedOnce] = useState(false);

  const visiblePrinters = useMemo(
    () => printers.filter((p) => isPrinterVisibleToDevice(p, currentDeviceCode)),
    [printers, currentDeviceCode]
  );

  const selectedModel = findPrinterModelProfile(modelId);

  const sampleOrder = useMemo(
    () => buildSamplePrinterPreviewOrder(storeId),
    [storeId]
  );

  const resetForm = () => {
    setEditingPrinterId(null);
    setNameInput('');
    setModelId('generic-80');
    setDriverProtocol('ESC_POS');
    setConnectionType('TCP_LAN');
    setPrinterScope('SHARED');
    setAddressInput('');
    setPortInput('9100');
    setPaperWidthMm(defaultPaperWidthMm);
    setAutoCut(defaultPaperWidthMm === 80);
    setPrintsReceipts(true);
    setPrintsKitchen(false);
    setAutoPrintReceipts(false);
    setPrintSingleItemPerTicket(false);
    setGroupIdenticalKitchenItems(true);
    setOpensCashDrawer(false);
    setSelectedStationIds([]);
    setScanError(null);
    setBtError(null);
    setHasScannedOnce(false);
    setBtScannedOnce(false);
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (printer: PrinterConfig) => {
    setEditingPrinterId(printer.id);
    setNameInput(printer.name);
    setModelId(printer.modelId ?? 'other');
    setDriverProtocol(printer.driverProtocol ?? 'ESC_POS');
    setConnectionType(printer.connectionType);
    setPrinterScope(
      printer.printerScope === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : 'SHARED'
    );
    setAddressInput(printer.address);
    setPortInput(String(printer.port || 9100));
    setPaperWidthMm(printer.paperWidthMm);
    setAutoCut(printer.autoCut ?? true);
    setPrintsReceipts(printer.printsReceipts);
    setPrintsKitchen(printer.printsKitchen);
    setAutoPrintReceipts(printer.autoPrintReceipts === true);
    setPrintSingleItemPerTicket(printer.printSingleItemPerTicket === true);
    setGroupIdenticalKitchenItems(printer.groupIdenticalKitchenItems !== false);
    setOpensCashDrawer(printer.opensCashDrawer);
    setSelectedStationIds([...printer.stationIds]);
    setScanError(null);
    setBtError(null);
    setHasScannedOnce(false);
    setBtScannedOnce(false);
    setFormOpen(true);
  };

  const handleApplyModel = (profile: PrinterModelProfile) => {
    setModelId(profile.id);
    setPaperWidthMm(profile.defaultPaperWidthMm);
    setConnectionType(profile.defaultConnection);
    setDriverProtocol(profile.driverProtocol);
    setAutoCut(profile.autoCut);
    setOpensCashDrawer(profile.supportsCashDrawer && printsReceipts);
    if (!nameInput.trim() && profile.id !== 'other') {
      setNameInput(profile.brand === 'Genérica' ? `Tiquetera ${profile.defaultPaperWidthMm}mm` : profile.name.split('/')[0].trim());
    }
  };

  const handleDiscoverBluetooth = async () => {
    if (!onListBluetoothPrinters || btScanning) return;
    setBtScanning(true);
    setBtError(null);
    try {
      const res = await onListBluetoothPrinters();
      setBtScannedOnce(true);
      if (!res.ok) {
        setBtError(res.error ?? 'No se pudieron consultar dispositivos Bluetooth.');
        onToast(res.error ?? 'No se pudieron consultar dispositivos Bluetooth.');
        return;
      }
      setBtDevices(res.devices);
      onToast(
        res.devices.length > 0
          ? `${res.devices.length} dispositivo(s) Bluetooth vinculados`
          : 'Sin dispositivos Bluetooth vinculados'
      );
    } finally {
      setBtScanning(false);
    }
  };

  const handleDiscoverLan = async () => {
    if (!onDiscoverPrinters || scanning) return;
    setScanning(true);
    setScanError(null);
    const parsedPort = Number.parseInt(portInput, 10) || 9100;
    try {
      const res = await onDiscoverPrinters(parsedPort);
      setHasScannedOnce(true);
      if (!res.ok) {
        setScanError(res.error ?? 'No se pudo escanear la red.');
        onToast(res.error ?? 'No se pudo escanear la red.');
        return;
      }
      setDiscovered(res.printers);
      setScannedSubnets(res.scannedSubnets);
      onToast(
        res.printers.length > 0
          ? `${res.printers.length} impresora(s) encontradas en la red`
          : 'No se detectaron impresoras en ese puerto'
      );
    } finally {
      setScanning(false);
    }
  };

  const toggleStation = (stationId: string) => {
    setSelectedStationIds((prev) =>
      prev.includes(stationId)
        ? prev.filter((id) => id !== stationId)
        : [...prev, stationId]
    );
  };

  const buildDraftPayload = (): Omit<PrinterConfig, 'id'> => {
    const parsedPort = Number.parseInt(portInput, 10);
    return {
      name: nameInput.trim(),
      modelId: selectedModel.id,
      modelName: selectedModel.name,
      driverProtocol,
      connectionType,
      printerScope,
      ownerDeviceCode:
        printerScope === 'LOCAL_ONLY' ? (currentDeviceCode.trim() || null) : null,
      address: addressInput.trim(),
      port: Number.isFinite(parsedPort) ? parsedPort : 9100,
      paperWidthMm,
      autoCut,
      feedLines: 3,
      printsReceipts,
      printsKitchen,
      autoPrintReceipts: printsReceipts ? autoPrintReceipts : false,
      printSingleItemPerTicket: printsKitchen ? printSingleItemPerTicket : false,
      groupIdenticalKitchenItems: printsKitchen ? groupIdenticalKitchenItems : true,
      opensCashDrawer,
      stationIds: printsKitchen ? selectedStationIds : [],
      isEnabled: true,
    };
  };

  const handleSavePrinter = () => {
    const payload = buildDraftPayload();

    try {
      if (editingPrinterId) {
        onUpdatePrinter(editingPrinterId, payload);
        onToast('Impresora actualizada');
      } else {
        onAddPrinter(payload);
        onToast('Impresora guardada');
      }
      if (printsReceipts) {
        onChangeDefaultPaperWidth(paperWidthMm);
      }
      setFormOpen(false);
      resetForm();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo guardar la impresora.');
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await onTestPrinter(id);
      onToast(
        res.ok
          ? 'Ticket de prueba enviado correctamente'
          : (res.error ?? 'No se pudo imprimir prueba')
      );
    } finally {
      setTestingId(null);
    }
  };

  const handleTestDraft = async () => {
    if (!onTestPrinterDraft || testingDraft) return;
    setTestingDraft(true);
    try {
      const payload = buildDraftPayload();
      const res = await onTestPrinterDraft({
        ...payload,
        name: payload.name || 'Prueba tiquetera',
      });
      onToast(
        res.ok
          ? 'Ticket de prueba enviado correctamente'
          : (res.error ?? 'No se pudo enviar la impresión de prueba.')
      );
    } finally {
      setTestingDraft(false);
    }
  };

  const renderTicketPaper = (widthMm: 58 | 80) => (
    <View style={styles.previewStage}>
      <ReceiptPaperPreview
        kind={previewKind}
        paperWidth={widthMm}
        order={sampleOrder}
        store={storeProfile}
        diningOptionName="Comer dentro"
        employeeName="Propietario"
        deviceName="Caja principal"
        payment={
          previewKind === 'RECEIPT'
            ? {
                methodName: 'Efectivo',
                tenderedCents: 20000,
                changeCents: Math.max(0, 20000 - sampleOrder.totalCents),
              }
            : null
        }
      />
    </View>
  );

  return (
    <View style={styles.stack}>
      {/* General printing options & default preview width */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.headerActionRow}>
          <View style={styles.titleCol}>
            <View style={styles.titleRow}>
              <Printer size={18} color={colors.primary} />
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Impresoras térmicas
              </Text>
            </View>
            <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
              Configura tiqueteras Wi-Fi/Ethernet o Bluetooth, elige su modelo y revisa el
              formato de impresión (58 o 80 mm).
            </Text>
          </View>
          <Pressable
            onPress={openCreateForm}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Agregar</Text>
          </Pressable>
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Imprimir comandas automáticamente al guardar
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Cada impresora de cocina recibirá únicamente los platillos de sus estaciones.
            </Text>
          </View>
          <Switch
            value={autoPrintKitchenOnSend}
            onValueChange={(v) => {
              onToggleAutoPrintKitchen(v);
              onToast(
                v
                  ? 'Auto-impresión en cocina activada'
                  : 'Auto-impresión en cocina desactivada'
              );
            }}
            color={colors.primary}
          />
        </View>

        {autoPrintKitchenOnSend && onChangeKitchenRoundPrintMode ? (
          <>
            <View style={[styles.hairline, { backgroundColor: colors.border }]} />
            <View style={styles.defaultWidthRow}>
              <View style={styles.switchInfo}>
                <Text style={[styles.switchTitle, { color: colors.ink }]}>
                  Al agregar más a una cuenta abierta
                </Text>
                <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                  {kitchenRoundPrintMode === 'FULL_SEPARATED'
                    ? 'Imprime toda la cuenta: los nuevos arriba y lo anterior bajo YA ENVIADO.'
                    : 'Imprime solo los artículos nuevos de la ronda (evita duplicados).'}
                </Text>
              </View>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'NEW_ONLY', label: 'Solo nuevos' },
                    { id: 'FULL_SEPARATED', label: 'Completa separada' },
                  ] as const
                ).map((opt) => {
                  const active = kitchenRoundPrintMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        onChangeKitchenRoundPrintMode(opt.id);
                        onToast(
                          opt.id === 'FULL_SEPARATED'
                            ? 'Comanda: completa separada'
                            : 'Comanda: solo artículos nuevos'
                        );
                      }}
                      style={[
                        styles.miniPill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.miniPillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        ) : null}

        <View style={[styles.hairline, { backgroundColor: colors.border }]} />

        <View style={styles.defaultWidthRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Formato por defecto (vista previa)
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Se usa cuando no hay impresora física seleccionada.
            </Text>
          </View>
          <View style={styles.pillRow}>
            {([58, 80] as const).map((w) => {
              const active = defaultPaperWidthMm === w;
              return (
                <Pressable
                  key={w}
                  onPress={() => {
                    onChangeDefaultPaperWidth(w);
                    setPreviewWidthMm(w);
                    onToast(`Formato por defecto: ${w} mm`);
                  }}
                  style={[
                    styles.miniPill,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.miniPillText,
                      { color: active ? '#FFFFFF' : colors.ink },
                    ]}>
                    {w} mm
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => {
                setPreviewWidthMm(defaultPaperWidthMm);
                setShowPreviewModal(true);
              }}
              style={[
                styles.miniPill,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                },
              ]}>
              <Eye size={13} color={colors.primary} />
              <Text style={[styles.miniPillText, { color: colors.primary }]}>
                Ver ticket
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Configured Printers List */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Impresoras configuradas ({visiblePrinters.length})
        </Text>

        {visiblePrinters.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <Printer size={26} color={colors.inkMuted} />
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              Aún no tienes impresoras agregadas
            </Text>
            <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
              Toca &quot;Agregar&quot; para elegir tu modelo (Epson, Star, Xprinter,
              genérica u otro) y conectarla por Wi-Fi o Bluetooth.
            </Text>
          </View>
        ) : (
          visiblePrinters.map((printer) => {
            const roles: string[] = [];
            if (printer.printsReceipts) roles.push('Recibos');
            if (printer.printsKitchen) {
              const stNames =
                printer.stationIds.length === 0
                  ? 'Todas'
                  : printer.stationIds
                      .map((id) => stations.find((s) => s.id === id)?.name)
                      .filter(Boolean)
                      .join(', ');
              roles.push(`Cocina (${stNames})`);
            }
            if (printer.opensCashDrawer) roles.push('Cajón');
            const isTesting = testingId === printer.id;
            const isLocalOnly = (printer.printerScope ?? 'SHARED') === 'LOCAL_ONLY';
            const ownerLabel = printer.ownerDeviceCode || currentDeviceCode || 'Local';

            return (
              <View
                key={printer.id}
                style={[
                  styles.printerCard,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: printer.isEnabled ? colors.border : colors.border,
                    opacity: printer.isEnabled ? 1 : 0.68,
                  },
                ]}>
                <View style={styles.printerTop}>
                  <View
                    style={[
                      styles.printerIconBox,
                      {
                        backgroundColor: printer.isEnabled
                          ? colors.primarySoft
                          : colors.surfaceMuted,
                      },
                    ]}>
                    {printer.connectionType === 'BLUETOOTH' ? (
                      <Bluetooth
                        size={18}
                        color={printer.isEnabled ? colors.primary : colors.inkMuted}
                      />
                    ) : (
                      <Wifi
                        size={18}
                        color={printer.isEnabled ? colors.primary : colors.inkMuted}
                      />
                    )}
                  </View>
                  <View style={styles.printerInfo}>
                    <View style={styles.printerTitleRow}>
                      <Text style={[styles.printerName, { color: colors.ink }]}>
                        {printer.name}
                      </Text>
                      <View
                        style={[
                          styles.scopeBadge,
                          {
                            backgroundColor: isLocalOnly
                              ? colors.warningSoft
                              : colors.primarySoft,
                            borderColor: isLocalOnly
                              ? colors.warningBorder
                              : colors.primaryBorder,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.scopeBadgeText,
                            { color: isLocalOnly ? colors.warning : colors.primary },
                          ]}>
                          {isLocalOnly
                            ? `Solo este equipo (${ownerLabel})`
                            : 'Compartida'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.printerModel, { color: colors.inkSecondary }]}>
                      {printer.modelName ?? 'Térmica ESC/POS'} · {printer.paperWidthMm} mm
                    </Text>
                    <Text style={[styles.printerMeta, { color: colors.inkMuted }]}>
                      {printer.connectionType === 'TCP_LAN'
                        ? `${printer.address}:${printer.port}`
                        : `Bluetooth · ${printer.address}`}
                    </Text>
                    <Text style={[styles.printerRoles, { color: colors.primary }]}>
                      {roles.join(' · ') || 'Sin funciones asignadas'}
                    </Text>
                  </View>
                  <Switch
                    value={printer.isEnabled}
                    onValueChange={(val) =>
                      onUpdatePrinter(printer.id, { isEnabled: val })
                    }
                    color={colors.primary}
                  />
                </View>

                <View style={styles.printerActions}>
                  <Pressable
                    onPress={() => openEditForm(printer)}
                    style={[
                      styles.actionOutlineBtn,
                      { borderColor: colors.borderStrong, backgroundColor: colors.surface },
                    ]}>
                    <Pencil size={13} color={colors.ink} />
                    <Text style={[styles.actionOutlineText, { color: colors.ink }]}>
                      Editar
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isTesting}
                    onPress={() => void handleTest(printer.id)}
                    style={[
                      styles.actionOutlineBtn,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                      isTesting && { opacity: 0.6 },
                    ]}>
                    {isTesting ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Check size={13} color={colors.primary} />
                    )}
                    <Text style={[styles.actionOutlineText, { color: colors.primary }]}>
                      {isTesting ? 'Enviando...' : 'Imprimir prueba'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      onDeletePrinter(printer.id);
                      onToast('Impresora eliminada');
                    }}
                    style={[
                      styles.dangerIconBtn,
                      { borderColor: colors.dangerBorder, backgroundColor: colors.surface },
                    ]}>
                    <Trash2 size={14} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      {onOpenKdsScreens ? (
        <Pressable
          onPress={onOpenKdsScreens}
          style={[
            styles.kdsShortcutCard,
            { backgroundColor: colors.surface, borderColor: colors.borderStrong },
          ]}>
          <View
            style={[
              styles.kdsShortcutIcon,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
            ]}>
            <Monitor size={18} color={colors.primary} />
          </View>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              ¿Buscas pantallas de cocina (KDS) o grupos?
            </Text>
            <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
              Crea grupos de impresora/estaciones, asigna categorías o artículos y
              configura tus tablets KDS sin escribir su IP.
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>
      ) : null}

      {/* Full-screen Add / Edit Printer Modal */}
      <Modal
        visible={formOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setFormOpen(false)}>
        <ModalSafeAreaView style={[styles.modalScreen, { backgroundColor: colors.canvas }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <Pressable
              onPress={() => setFormOpen(false)}
              style={styles.modalCloseBtn}
              hitSlop={8}>
              <X size={20} color="#FFFFFF" />
            </Pressable>
            <View style={styles.modalHeaderTextCol}>
              <Text style={styles.modalHeaderTitle}>
                {editingPrinterId ? 'Editar impresora' : 'Crear impresora'}
              </Text>
              <Text style={styles.modalHeaderSub}>
                Modelo, interfaz, ancho de papel y vista previa
              </Text>
            </View>
            <Pressable onPress={handleSavePrinter} style={styles.modalSaveHeaderBtn}>
              <Text style={styles.modalSaveHeaderText}>Guardar</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.formScrollContent}>
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                Nombre
              </Text>
              <TextInput
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="Ej. Caja principal, Plancha, Barra"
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

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                Modelo de impresora
              </Text>
              <Pressable
                onPress={() => setModelPickerOpen(true)}
                style={[
                  styles.selectorBox,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <View style={styles.selectorTextCol}>
                  <Text style={[styles.selectorTitle, { color: colors.ink }]}>
                    {selectedModel.name}
                  </Text>
                  <Text style={[styles.selectorSub, { color: colors.inkMuted }]}>
                    {selectedModel.defaultPaperWidthMm} mm ·{' '}
                    {selectedModel.driverProtocol === 'STAR_PRNT'
                      ? 'StarPRNT / ESC'
                      : 'ESC/POS'}
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.inkMuted} />
              </Pressable>

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                Alcance de esta impresora
              </Text>
              <View style={styles.scopeSegmentedRow}>
                {(
                  [
                    {
                      id: 'SHARED' as const,
                      label: 'Compartida con todos',
                      icon: Users,
                    },
                    {
                      id: 'LOCAL_ONLY' as const,
                      label: 'Solo este equipo',
                      icon: Smartphone,
                    },
                  ] as const
                ).map((opt) => {
                  const active = printerScope === opt.id;
                  const Icon = opt.icon;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setPrinterScope(opt.id)}
                      style={[
                        styles.scopeSegmentBtn,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Icon size={14} color={active ? '#FFFFFF' : colors.ink} />
                      <Text
                        style={[
                          styles.scopeSegmentText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                {printerScope === 'SHARED'
                  ? 'Todos los meseros y cajas imprimen aquí; si es Bluetooth, pasa por la fila del Anfitrión.'
                  : 'Impresora propia de esta terminal (ej. portátil de mesero o caja secundaria).'}
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                Interfaz de conexión
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'TCP_LAN', label: 'Wi-Fi / Ethernet', icon: Wifi },
                    { id: 'BLUETOOTH', label: 'Bluetooth', icon: Bluetooth },
                  ] as const
                ).map((opt) => {
                  const active = connectionType === opt.id;
                  const Icon = opt.icon;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setConnectionType(opt.id)}
                      style={[
                        styles.pill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                        },
                      ]}>
                      <Icon size={14} color={active ? '#FFFFFF' : colors.ink} />
                      <Text
                        style={[
                          styles.pillText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.discoverRow}>
                <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                  {connectionType === 'TCP_LAN'
                    ? 'Dirección IP y puerto'
                    : 'Impresora Bluetooth'}
                </Text>
                {onDiscoverPrinters && connectionType === 'TCP_LAN' ? (
                  <Pressable
                    disabled={scanning}
                    onPress={() => void handleDiscoverLan()}
                    style={[
                      styles.discoverBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primaryBorder,
                      },
                    ]}>
                    {scanning ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Search size={13} color={colors.primary} />
                    )}
                    <Text style={[styles.discoverBtnText, { color: colors.primary }]}>
                      {scanning ? 'Buscando...' : 'Buscar en red'}
                    </Text>
                  </Pressable>
                ) : onListBluetoothPrinters && connectionType === 'BLUETOOTH' ? (
                  <Pressable
                    disabled={btScanning}
                    onPress={() => void handleDiscoverBluetooth()}
                    style={[
                      styles.discoverBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primaryBorder,
                      },
                    ]}>
                    {btScanning ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Bluetooth size={13} color={colors.primary} />
                    )}
                    <Text style={[styles.discoverBtnText, { color: colors.primary }]}>
                      {btScanning ? 'Buscando...' : 'Buscar Bluetooth'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {connectionType === 'TCP_LAN' && (hasScannedOnce || scanError) ? (
                <View
                  style={[
                    styles.foundBox,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}>
                  {scanError ? (
                    <Text style={[styles.foundEmpty, { color: colors.danger }]}>
                      {scanError}
                    </Text>
                  ) : discovered.length === 0 ? (
                    <Text style={[styles.foundEmpty, { color: colors.inkSecondary }]}>
                      Sin impresoras en puerto {portInput || '9100'}
                      {scannedSubnets.length > 0
                        ? ` (${scannedSubnets.join(', ')})`
                        : ''}
                      . Puedes escribir la IP manualmente.
                    </Text>
                  ) : (
                    discovered.map((item) => (
                      <Pressable
                        key={`${item.address}:${item.port}`}
                        onPress={() => {
                          setAddressInput(item.address);
                          setPortInput(String(item.port));
                          if (!nameInput.trim()) setNameInput(`Tiquetera ${item.address}`);
                        }}
                        style={[
                          styles.foundItem,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.borderStrong,
                          },
                        ]}>
                        <Text style={[styles.foundTitle, { color: colors.ink }]}>
                          {item.address}:{item.port}
                        </Text>
                        <Text style={[styles.foundAction, { color: colors.primary }]}>
                          Usar
                        </Text>
                      </Pressable>
                    ))
                  )}
                </View>
              ) : null}

              {connectionType === 'BLUETOOTH' && (btScannedOnce || btError) ? (
                <View
                  style={[
                    styles.foundBox,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}>
                  {btError ? (
                    <Text style={[styles.foundEmpty, { color: colors.danger }]}>
                      {btError}
                    </Text>
                  ) : btDevices.length === 0 ? (
                    <Text style={[styles.foundEmpty, { color: colors.inkSecondary }]}>
                      Vincula primero tu tiquetera en Ajustes → Bluetooth de Android y
                      luego toca &quot;Buscar Bluetooth&quot;.
                    </Text>
                  ) : (
                    btDevices.map((dev) => (
                      <Pressable
                        key={dev.address}
                        onPress={() => {
                          setAddressInput(dev.address);
                          if (!nameInput.trim()) setNameInput(dev.name);
                        }}
                        style={[
                          styles.foundItem,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.borderStrong,
                          },
                        ]}>
                        <View>
                          <Text style={[styles.foundTitle, { color: colors.ink }]}>
                            {dev.name}
                          </Text>
                          <Text style={[styles.foundSub, { color: colors.inkMuted }]}>
                            {dev.address}
                          </Text>
                        </View>
                        <Text style={[styles.foundAction, { color: colors.primary }]}>
                          Usar
                        </Text>
                      </Pressable>
                    ))
                  )}
                </View>
              ) : null}

              <View style={styles.rowGap}>
                <TextInput
                  value={addressInput}
                  onChangeText={setAddressInput}
                  placeholder={
                    connectionType === 'TCP_LAN'
                      ? 'Ej. 192.168.1.200'
                      : 'MAC o nombre (ej. 00:11:22:33:44:55)'
                  }
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    styles.flex2,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.ink,
                    },
                  ]}
                />
                {connectionType === 'TCP_LAN' ? (
                  <TextInput
                    value={portInput}
                    onChangeText={(txt) =>
                      setPortInput(txt.replace(/\D/g, '').slice(0, 5))
                    }
                    placeholder="9100"
                    placeholderTextColor={colors.inkMuted}
                    keyboardType="number-pad"
                    style={[
                      styles.input,
                      styles.flex1,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                        color: colors.ink,
                      },
                    ]}
                  />
                ) : null}
              </View>
            </View>

            {/* Format & Driver */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Formato y funciones
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                Ancho del papel
              </Text>
              <View style={styles.pillRow}>
                {([58, 80] as const).map((w) => {
                  const active = paperWidthMm === w;
                  return (
                    <Pressable
                      key={w}
                      onPress={() => setPaperWidthMm(w)}
                      style={[
                        styles.pill,
                        {
                          borderColor: active ? colors.primary : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.pillText,
                          { color: active ? colors.primary : colors.ink },
                        ]}>
                        {w} mm ({w === 58 ? '32 cols' : '48 cols'})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {selectedModel.id === 'other' ? (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
                    Protocolo de comandos
                  </Text>
                  <View style={styles.pillRow}>
                    {(
                      [
                        { id: 'ESC_POS', label: 'ESC/POS (estándar)' },
                        { id: 'STAR_PRNT', label: 'StarPRNT / emulación' },
                      ] as const
                    ).map((opt) => {
                      const active = driverProtocol === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => setDriverProtocol(opt.id)}
                          style={[
                            styles.pill,
                            {
                              borderColor: active ? colors.primary : colors.borderStrong,
                              backgroundColor: active
                                ? colors.primarySoft
                                : colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.pillText,
                              { color: active ? colors.primary : colors.ink },
                            ]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Imprimir recibos y cuentas
                  </Text>
                </View>
                <Switch
                  value={printsReceipts}
                  onValueChange={setPrintsReceipts}
                  color={colors.primary}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Imprimir pedidos (comandas de cocina)
                  </Text>
                </View>
                <Switch
                  value={printsKitchen}
                  onValueChange={setPrintsKitchen}
                  color={colors.primary}
                />
              </View>

              {printsReceipts ? (
                <View style={styles.switchRow}>
                  <View style={styles.switchInfo}>
                    <Text style={[styles.switchTitle, { color: colors.ink }]}>
                      Imprimir recibos automáticamente
                    </Text>
                    <Text style={[styles.switchSub, { color: colors.inkMuted }]}>
                      Al cobrar, imprime directo sin abrir la vista previa.
                    </Text>
                  </View>
                  <Switch
                    value={autoPrintReceipts}
                    onValueChange={setAutoPrintReceipts}
                    color={colors.primary}
                  />
                </View>
              ) : null}

              {printsKitchen ? (
                <>
                  <View style={styles.switchRow}>
                    <View style={styles.switchInfo}>
                      <Text style={[styles.switchTitle, { color: colors.ink }]}>
                        Un solo artículo por ticket de pedido
                      </Text>
                      <Text style={[styles.switchSub, { color: colors.inkMuted }]}>
                        Imprime una comanda separada por cada unidad (ideal para
                        etiquetas).
                      </Text>
                    </View>
                    <Switch
                      value={printSingleItemPerTicket}
                      onValueChange={setPrintSingleItemPerTicket}
                      color={colors.primary}
                    />
                  </View>

                  <View style={styles.switchRow}>
                    <View style={styles.switchInfo}>
                      <Text style={[styles.switchTitle, { color: colors.ink }]}>
                        Agrupar artículos idénticos en los tickets de pedido
                      </Text>
                    </View>
                    <Switch
                      value={groupIdenticalKitchenItems}
                      onValueChange={setGroupIdenticalKitchenItems}
                      color={colors.primary}
                    />
                  </View>
                </>
              ) : null}

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Abrir cajón de dinero al cobrar
                  </Text>
                </View>
                <Switch
                  value={opensCashDrawer}
                  onValueChange={setOpensCashDrawer}
                  color={colors.primary}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.ink }]}>
                    Corte automático de papel
                  </Text>
                  <Text style={[styles.switchSub, { color: colors.inkMuted }]}>
                    Desactívalo en impresoras portátiles 58 mm sin guillotina.
                  </Text>
                </View>
                <Switch
                  value={autoCut}
                  onValueChange={setAutoCut}
                  color={colors.primary}
                />
              </View>

              {onTestPrinterDraft ? (
                <Pressable
                  disabled={testingDraft}
                  onPress={() => void handleTestDraft()}
                  style={[
                    styles.inlineTestBtn,
                    {
                      borderColor: colors.primaryBorder,
                      backgroundColor: colors.primarySoft,
                      opacity: testingDraft ? 0.6 : 1,
                    },
                  ]}>
                  {testingDraft ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Printer size={16} color={colors.primary} />
                  )}
                  <Text style={[styles.inlineTestBtnText, { color: colors.primary }]}>
                    {testingDraft ? 'ENVIANDO PRUEBA...' : 'IMPRESIÓN DE PRUEBA'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {/* Printer Groups / Stations (Loyverse-style switch list) */}
            {printsKitchen ? (
              <View
                style={[
                  styles.panel,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <View style={styles.discoverRow}>
                  <View style={styles.titleRow}>
                    <Layers size={16} color={colors.primary} />
                    <Text style={[styles.panelTitle, { color: colors.ink }]}>
                      Grupos de impresora
                    </Text>
                  </View>
                  {onOpenPrinterGroups || onOpenKdsScreens ? (
                    <Pressable
                      onPress={() => {
                        setFormOpen(false);
                        (onOpenPrinterGroups ?? onOpenKdsScreens)?.();
                      }}>
                      <Text style={[styles.manageLink, { color: colors.primary }]}>
                        Crear / editar
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={[styles.switchSub, { color: colors.inkSecondary }]}>
                  {selectedStationIds.length === 0
                    ? 'Todos apagados = imprime 1 comanda general con todos los artículos.'
                    : selectedStationIds.length === 1
                      ? 'Solo imprimirá los artículos de este grupo.'
                      : 'Imprimirá 1 ticket separado por cada grupo activado que tenga artículos.'}
                </Text>

                {stations.length === 0 ? (
                  <Text style={[styles.switchSub, { color: colors.inkMuted }]}>
                    Aún no hay grupos creados.
                  </Text>
                ) : (
                  stations.map((st) => {
                    const active = selectedStationIds.includes(st.id);
                    return (
                      <View key={st.id} style={styles.groupSwitchRow}>
                        <View style={styles.groupIdentity}>
                          <View
                            style={[
                              styles.groupDot,
                              { backgroundColor: st.color || colors.primary },
                            ]}
                          />
                          <Text style={[styles.switchTitle, { color: colors.ink }]}>
                            {st.name}
                          </Text>
                        </View>
                        <Switch
                          value={active}
                          onValueChange={() => toggleStation(st.id)}
                          color={colors.primary}
                        />
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}

            {/* Live Ticket Preview inside Printer Setup */}
            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.discoverRow}>
                <View style={styles.titleRow}>
                  <Eye size={16} color={colors.primary} />
                  <Text style={[styles.panelTitle, { color: colors.ink }]}>
                    Vista previa ({paperWidthMm} mm)
                  </Text>
                </View>
                <View style={styles.pillRow}>
                  {(
                    [
                      { id: 'RECEIPT', label: 'Recibo' },
                      { id: 'KITCHEN', label: 'Comanda' },
                    ] as const
                  ).map((opt) => {
                    const active = previewKind === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setPreviewKind(opt.id)}
                        style={[
                          styles.miniPill,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.miniPillText,
                            { color: active ? colors.primary : colors.ink },
                          ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {renderTicketPaper(paperWidthMm)}
            </View>
          </ScrollView>
        </ModalSafeAreaView>
      </Modal>

      {/* Quick Standalone Ticket Preview Modal */}
      <Modal
        visible={showPreviewModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPreviewModal(false)}>
        <View style={styles.previewBackdrop}>
          <View
            style={[
              styles.previewCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.discoverRow}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                Vista previa · {previewWidthMm} mm
              </Text>
              <Pressable onPress={() => setShowPreviewModal(false)} hitSlop={8}>
                <X size={20} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.pillRow}>
              {(
                [
                  { id: 'RECEIPT', label: 'Recibo' },
                  { id: 'KITCHEN', label: 'Comanda' },
                ] as const
              ).map((opt) => {
                const active = previewKind === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setPreviewKind(opt.id)}
                    style={[
                      styles.miniPill,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.miniPillText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <ScrollView style={styles.previewModalScroll}>
              {renderTicketPaper(previewWidthMm)}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Model Selector Modal */}
      <PrinterModelPickerModal
        visible={modelPickerOpen}
        selectedModelId={modelId}
        onClose={() => setModelPickerOpen(false)}
        onSelect={handleApplyModel}
      />
    </View>
  );
}

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerActionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleCol: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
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
    fontSize: 13,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 11,
    lineHeight: 15,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
  },
  defaultWidthRow: {
    gap: 10,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 22,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    maxWidth: 340,
  },
  printerCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  printerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  printerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  printerInfo: {
    flex: 1,
    gap: 2,
  },
  printerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  scopeBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scopeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  scopeSegmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scopeSegmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  scopeSegmentText: {
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  printerName: {
    fontSize: 14,
    fontWeight: '800',
  },
  printerModel: {
    fontSize: 12,
    fontWeight: '600',
  },
  printerMeta: {
    fontSize: 11,
  },
  printerRoles: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  printerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  actionOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionOutlineText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dangerIconBtn: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  modalScreen: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderTextCol: {
    flex: 1,
  },
  modalHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  modalHeaderSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 11,
  },
  modalSaveHeaderBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  modalSaveHeaderText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  formScrollContent: {
    padding: 16,
    gap: 14,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  selectorTextCol: {
    flex: 1,
    gap: 2,
  },
  selectorTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  selectorSub: {
    fontSize: 11,
  },
  discoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  discoverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  discoverBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  foundBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 7,
  },
  foundEmpty: {
    fontSize: 12,
    lineHeight: 16,
  },
  foundItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  foundTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  foundSub: {
    fontSize: 11,
  },
  foundAction: {
    fontSize: 12,
    fontWeight: '800',
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
  },
  flex2: {
    flex: 2,
  },
  flex1: {
    flex: 1,
  },
  stationsBox: {
    gap: 7,
    paddingLeft: 4,
  },
  previewStage: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  paperStrip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  paperStrip58: {
    width: 224,
  },
  paperStrip80: {
    width: 312,
    maxWidth: '100%',
  },
  paperMono: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    lineHeight: 15,
    color: '#111827',
  },
  paperMono58: {
    fontSize: 10,
    lineHeight: 14,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  previewCard: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '86%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  previewModalScroll: {
    maxHeight: 480,
  },
  modalSearchBar: {
    padding: 12,
    borderBottomWidth: 1,
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 9,
  },
  modalListContent: {
    padding: 12,
    gap: 8,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  modelRowInfo: {
    flex: 1,
    gap: 2,
  },
  modelBrand: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  modelName: {
    fontSize: 14,
    fontWeight: '800',
  },
  modelNotes: {
    fontSize: 12,
    fontWeight: '600',
  },
  modelHint: {
    fontSize: 11,
    marginTop: 1,
  },
  kdsShortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  kdsShortcutIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineTestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
    marginTop: 4,
  },
  inlineTestBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  manageLink: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  groupSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  groupIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  groupDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
});
