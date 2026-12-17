import { Bluetooth, Check, Monitor, Plus, Printer, Search, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import type { PrinterConfig } from '@/data/device-config/schemas';
import type {
  NativeBluetoothListResult,
  PairedBluetoothPrinter,
} from '@/data/native/cocinaLanNative';
import type {
  DiscoveredLanPrinter,
  LanDiscoverResult,
} from '@/data/printing/thermalPrintService';
import type { SeedStation } from '@/data/seed/taqueriaSeed';
import type { ConnectedLanDevice } from '@/domain/sync/localHost';
import { useAppTheme } from '@/ui/useAppTheme';

interface PrintersPanelProps {
  printers: readonly PrinterConfig[];
  stations: readonly SeedStation[];
  autoPrintKitchenOnSend: boolean;
  connectedDevices?: readonly ConnectedLanDevice[];
  kdsStationAssignments?: Readonly<Record<string, string[]>>;
  onSetKdsStationAssignment?: (deviceCode: string, stationIds: string[]) => void;
  onToggleAutoPrintKitchen: (enabled: boolean) => void;
  onAddPrinter: (input: Omit<PrinterConfig, 'id'>) => PrinterConfig;
  onUpdatePrinter: (id: string, patch: Partial<PrinterConfig>) => void;
  onDeletePrinter: (id: string) => void;
  onDiscoverPrinters?: (port?: number) => Promise<LanDiscoverResult>;
  onListBluetoothPrinters?: () => Promise<NativeBluetoothListResult>;
  onTestPrinter: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onToast: (message: string) => void;
}

export function PrintersPanel({
  printers,
  stations,
  autoPrintKitchenOnSend,
  connectedDevices = [],
  kdsStationAssignments = {},
  onSetKdsStationAssignment,
  onToggleAutoPrintKitchen,
  onAddPrinter,
  onUpdatePrinter,
  onDeletePrinter,
  onDiscoverPrinters,
  onListBluetoothPrinters,
  onTestPrinter,
  onToast,
}: PrintersPanelProps) {
  const { colors } = useAppTheme();

  const [nameInput, setNameInput] = useState('');
  const [connectionType, setConnectionType] = useState<'TCP_LAN' | 'BLUETOOTH'>(
    'TCP_LAN'
  );
  const [addressInput, setAddressInput] = useState('192.168.1.200');
  const [portInput, setPortInput] = useState('9100');
  const [paperWidthMm, setPaperWidthMm] = useState<58 | 80>(80);
  const [printsReceipts, setPrintsReceipts] = useState(true);
  const [printsKitchen, setPrintsKitchen] = useState(true);
  const [opensCashDrawer, setOpensCashDrawer] = useState(false);
  const [selectedStationIds, setSelectedStationIds] = useState<string[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [discoveredPrinters, setDiscoveredPrinters] = useState<
    DiscoveredLanPrinter[]
  >([]);
  const [scannedSubnets, setScannedSubnets] = useState<string[]>([]);
  const [hasScannedOnce, setHasScannedOnce] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [btScanning, setBtScanning] = useState(false);
  const [btDevices, setBtDevices] = useState<PairedBluetoothPrinter[]>([]);
  const [btError, setBtError] = useState<string | null>(null);
  const [btScannedOnce, setBtScannedOnce] = useState(false);
  const [newKdsCodeInput, setNewKdsCodeInput] = useState('');

  const handleDiscoverBluetooth = async () => {
    if (!onListBluetoothPrinters || btScanning) return;
    setBtScanning(true);
    setBtError(null);
    try {
      const res = await onListBluetoothPrinters();
      setBtScannedOnce(true);
      if (!res.ok) {
        setBtDevices([]);
        setBtError(res.error ?? 'No se pudieron consultar dispositivos Bluetooth.');
        onToast(res.error ?? 'No se pudieron consultar dispositivos Bluetooth.');
        return;
      }
      setBtDevices(res.devices);
      onToast(
        res.devices.length > 0
          ? `${res.devices.length} dispositivo(s) Bluetooth vinculados`
          : 'Sin dispositivos Bluetooth vinculados en Android'
      );
    } finally {
      setBtScanning(false);
    }
  };

  const handleDiscover = async () => {
    if (!onDiscoverPrinters || scanning) return;
    setScanning(true);
    setScanError(null);
    try {
      const parsedPort = Number.parseInt(portInput, 10);
      const targetPort =
        Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 9100;
      const res = await onDiscoverPrinters(targetPort);
      setHasScannedOnce(true);
      setScannedSubnets(res.scannedSubnets);
      if (!res.ok) {
        setDiscoveredPrinters([]);
        setScanError(res.error ?? 'No se pudo escanear la red.');
        onToast(res.error ?? 'No se pudo escanear la red.');
        return;
      }
      setDiscoveredPrinters(res.printers);
      onToast(
        res.printers.length > 0
          ? `${res.printers.length} tiquetera(s) encontrada(s) en tu red`
          : 'Escaneo listo · sin tiqueteras en puerto 9100'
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

  const handleAdd = () => {
    try {
      const parsedPort = Number.parseInt(portInput, 10);
      onAddPrinter({
        name: nameInput,
        connectionType,
        address: addressInput,
        port: Number.isFinite(parsedPort) ? parsedPort : 9100,
        paperWidthMm,
        printsReceipts,
        printsKitchen,
        opensCashDrawer,
        stationIds: selectedStationIds,
        isEnabled: true,
      });
      setNameInput('');
      setSelectedStationIds([]);
      onToast('Impresora agregada');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo agregar impresora.');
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

  return (
    <View style={styles.stack}>
      {/* Auto-print toggle */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.titleRow}>
          <Printer size={18} color={colors.primary} />
          <Text style={[styles.panelTitle, { color: colors.ink }]}>
            Impresoras térmicas (Wi-Fi :9100 y Bluetooth)
          </Text>
        </View>
        <Text style={[styles.panelSub, { color: colors.inkSecondary }]}>
          En la app compilada (APK / Play Store), tu celular o tablet imprime directo por
          red local (:9100) o Bluetooth sin necesitar computadora. Si usas una impresora
          Bluetooth en el Anfitrión, los meseros también pueden imprimir en ella.
        </Text>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Enviar comandas automáticamente al mandar ronda a cocina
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
      </View>

      {/* Create Printer Form */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.discoverHeaderRow}>
          <Text style={[styles.panelTitle, { color: colors.ink }]}>
            Agregar impresora térmica
          </Text>
          {onDiscoverPrinters && connectionType === 'TCP_LAN' ? (
            <Pressable
              disabled={scanning}
              onPress={() => void handleDiscover()}
              style={[
                styles.discoverBtn,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
                scanning && { opacity: 0.7 },
              ]}>
              {scanning ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Search size={14} color={colors.primary} />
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
                btScanning && { opacity: 0.7 },
              ]}>
              {btScanning ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Bluetooth size={14} color={colors.primary} />
              )}
              <Text style={[styles.discoverBtnText, { color: colors.primary }]}>
                {btScanning ? 'Buscando...' : 'Buscar Bluetooth'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {connectionType === 'BLUETOOTH' && (btScannedOnce || btError) ? (
          <View
            style={[
              styles.discoverResultsBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: btError ? colors.dangerBorder : colors.border,
              },
            ]}>
            {btError ? (
              <Text style={[styles.discoverSubText, { color: colors.danger }]}>
                {btError}
              </Text>
            ) : btDevices.length === 0 ? (
              <Text style={[styles.discoverSubText, { color: colors.inkSecondary }]}>
                Vincula primero tu tiquetera Bluetooth desde Ajustes de Android y luego
                toca Buscar Bluetooth.
              </Text>
            ) : (
              <View style={styles.discoverList}>
                <Text style={[styles.discoverTitleText, { color: colors.ink }]}>
                  Vinculadas en Android ({btDevices.length})
                </Text>
                {btDevices.map((dev) => (
                  <View
                    key={dev.address}
                    style={[
                      styles.discoverRow,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View style={styles.discoverInfo}>
                      <Text style={[styles.discoverIp, { color: colors.ink }]}>
                        {dev.name}
                      </Text>
                      <Text style={[styles.discoverLatency, { color: colors.inkMuted }]}>
                        {dev.address}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        setConnectionType('BLUETOOTH');
                        setAddressInput(dev.address);
                        if (!nameInput.trim()) {
                          setNameInput(dev.name);
                        }
                        onToast(`${dev.name} cargada en el formulario`);
                      }}
                      style={[styles.useIpBtn, { backgroundColor: colors.primary }]}>
                      <Text style={styles.useIpBtnText}>Usar</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {hasScannedOnce || scanError ? (
          <View
            style={[
              styles.discoverResultsBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: scanError ? colors.dangerBorder : colors.border,
              },
            ]}>
            {scanError ? (
              <Text style={[styles.discoverSubText, { color: colors.danger }]}>
                {scanError}
              </Text>
            ) : discoveredPrinters.length === 0 ? (
              <Text style={[styles.discoverSubText, { color: colors.inkSecondary }]}>
                Sin impresoras en puerto {portInput || '9100'}
                {scannedSubnets.length > 0
                  ? ` (${scannedSubnets.join(', ')})`
                  : ''}
                . Verifica que esté encendida y conectada al mismo router o ingresa su IP manualmente.
              </Text>
            ) : (
              <View style={styles.discoverList}>
                <Text style={[styles.discoverTitleText, { color: colors.ink }]}>
                  Detectadas en red ({discoveredPrinters.length})
                </Text>
                {discoveredPrinters.map((hit) => {
                  const alreadyAdded = printers.some(
                    (p) =>
                      p.connectionType === 'TCP_LAN' &&
                      p.address === hit.address &&
                      p.port === hit.port
                  );
                  return (
                    <View
                      key={`${hit.address}:${hit.port}`}
                      style={[
                        styles.discoverRow,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}>
                      <View style={styles.discoverInfo}>
                        <Text style={[styles.discoverIp, { color: colors.ink }]}>
                          {hit.address}:{hit.port}
                        </Text>
                        <Text
                          style={[
                            styles.discoverLatency,
                            { color: colors.inkMuted },
                          ]}>
                          Respuesta {hit.latencyMs} ms
                        </Text>
                      </View>
                      {alreadyAdded ? (
                        <Text
                          style={[
                            styles.alreadyTag,
                            { color: colors.success },
                          ]}>
                          Ya agregada
                        </Text>
                      ) : (
                        <Pressable
                          onPress={() => {
                            setConnectionType('TCP_LAN');
                            setAddressInput(hit.address);
                            setPortInput(String(hit.port));
                            if (!nameInput.trim()) {
                              setNameInput(`Tiquetera ${hit.address.split('.').pop()}`);
                            }
                            onToast(`IP ${hit.address} cargada en el formulario`);
                          }}
                          style={[
                            styles.useIpBtn,
                            { backgroundColor: colors.primary },
                          ]}>
                          <Text style={styles.useIpBtnText}>Usar IP</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        <TextInput
          value={nameInput}
          onChangeText={setNameInput}
          placeholder="Nombre (ej. Tiquetera Caja, Plancha)"
          placeholderTextColor={colors.inkMuted}
          style={[
            styles.input,
            { borderColor: colors.borderStrong, color: colors.ink },
          ]}
        />

        <View style={styles.pillRow}>
          {(
            [
              { id: 'TCP_LAN', label: 'Wi-Fi / Cable TCP :9100' },
              { id: 'BLUETOOTH', label: 'Bluetooth térmico' },
            ] as const
          ).map((opt) => {
            const active = connectionType === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setConnectionType(opt.id)}
                style={[
                  styles.pill,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active
                      ? colors.primary
                      : colors.surfaceSubtle,
                  },
                ]}>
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

        <View style={styles.rowGap}>
          <TextInput
            value={addressInput}
            onChangeText={setAddressInput}
            placeholder={
              connectionType === 'TCP_LAN'
                ? 'IP (ej. 192.168.1.200)'
                : 'Dirección MAC / Nombre'
            }
            placeholderTextColor={colors.inkMuted}
            autoCapitalize="none"
            style={[
              styles.input,
              styles.flex2,
              { borderColor: colors.borderStrong, color: colors.ink },
            ]}
          />
          {connectionType === 'TCP_LAN' ? (
            <TextInput
              value={portInput}
              onChangeText={(txt) => setPortInput(txt.replace(/\D/g, '').slice(0, 5))}
              placeholder="9100"
              placeholderTextColor={colors.inkMuted}
              keyboardType="number-pad"
              style={[
                styles.input,
                styles.flex1,
                { borderColor: colors.borderStrong, color: colors.ink },
              ]}
            />
          ) : null}
        </View>

        <Text style={[styles.fieldLabel, { color: colors.ink }]}>Ancho de papel</Text>
        <View style={styles.pillRow}>
          {([80, 58] as const).map((w) => {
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
                  {w}mm
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.fieldLabel, { color: colors.ink }]}>
          Qué imprime esta tiquetera
        </Text>
        <View style={styles.pillRow}>
          {[
            {
              label: 'Recibos / Pre-cuentas',
              active: printsReceipts,
              onToggle: () => setPrintsReceipts((v) => !v),
            },
            {
              label: 'Comandas cocina',
              active: printsKitchen,
              onToggle: () => setPrintsKitchen((v) => !v),
            },
            {
              label: 'Abrir cajón de dinero',
              active: opensCashDrawer,
              onToggle: () => setOpensCashDrawer((v) => !v),
            },
          ].map((opt) => (
            <Pressable
              key={opt.label}
              onPress={opt.onToggle}
              style={[
                styles.pill,
                {
                  borderColor: opt.active ? colors.primary : colors.borderStrong,
                  backgroundColor: opt.active
                    ? colors.primarySoft
                    : colors.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.pillText,
                  { color: opt.active ? colors.primary : colors.ink },
                ]}>
                {opt.active ? '✓ ' : ''}
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {printsKitchen ? (
          <>
            <Text style={[styles.fieldLabel, { color: colors.ink }]}>
              Estaciones de cocina (vacío = todas)
            </Text>
            <View style={styles.pillRow}>
              <Pressable
                onPress={() => setSelectedStationIds([])}
                style={[
                  styles.pill,
                  {
                    borderColor:
                      selectedStationIds.length === 0
                        ? colors.primary
                        : colors.borderStrong,
                    backgroundColor:
                      selectedStationIds.length === 0
                        ? colors.primary
                        : colors.surfaceSubtle,
                  },
                ]}>
                <Text
                  style={[
                    styles.pillText,
                    {
                      color:
                        selectedStationIds.length === 0 ? '#FFFFFF' : colors.ink,
                    },
                  ]}>
                  Todas las estaciones
                </Text>
              </Pressable>
              {stations.map((st) => {
                const active = selectedStationIds.includes(st.id);
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => toggleStation(st.id)}
                    style={[
                      styles.pill,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active
                          ? colors.primary
                          : colors.surfaceSubtle,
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
          </>
        ) : null}

        <Pressable
          onPress={handleAdd}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Guardar impresora</Text>
        </Pressable>
      </View>

      {/* Configured Printers List */}
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>
          Impresoras configuradas ({printers.length})
        </Text>

        {printers.length === 0 ? (
          <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
            No hay tiqueteras configuradas. Puedes seguir usando la vista previa térmica /
            PDF del navegador.
          </Text>
        ) : (
          printers.map((pr) => {
            const stationLabels =
              pr.stationIds.length === 0
                ? 'Todas'
                : pr.stationIds
                    .map((id) => stations.find((s) => s.id === id)?.name)
                    .filter(Boolean)
                    .join(', ');

            return (
              <View
                key={pr.id}
                style={[
                  styles.printerCard,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <View style={styles.printerTop}>
                  <View style={styles.printerInfo}>
                    <Text style={[styles.printerName, { color: colors.ink }]}>
                      {pr.name}
                    </Text>
                    <Text style={[styles.printerMeta, { color: colors.inkSecondary }]}>
                      {pr.connectionType === 'TCP_LAN'
                        ? `TCP ${pr.address}:${pr.port}`
                        : `BT ${pr.address}`}{' '}
                      · {pr.paperWidthMm}mm
                      {pr.printsReceipts ? ' · Recibos' : ''}
                      {pr.printsKitchen ? ` · Cocina (${stationLabels})` : ''}
                      {pr.opensCashDrawer ? ' · Cajón' : ''}
                    </Text>
                  </View>

                  <Switch
                    value={pr.isEnabled}
                    onValueChange={(val) =>
                      onUpdatePrinter(pr.id, { isEnabled: val })
                    }
                    color={colors.primary}
                  />
                </View>

                <View style={styles.printerActions}>
                  <Pressable
                    disabled={testingId === pr.id}
                    onPress={() => void handleTest(pr.id)}
                    style={[
                      styles.testBtn,
                      {
                        borderColor: colors.primaryBorder,
                        backgroundColor: colors.primarySoft,
                      },
                    ]}>
                    <Check size={14} color={colors.primary} />
                    <Text style={[styles.testBtnText, { color: colors.primary }]}>
                      {testingId === pr.id ? 'Enviando...' : 'Imprimir prueba'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      onDeletePrinter(pr.id);
                      onToast('Impresora eliminada');
                    }}
                    style={[
                      styles.trashBtn,
                      { backgroundColor: colors.dangerSoft },
                    ]}>
                    <Trash2 size={14} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Kitchen Display (KDS) Screens & Station Routing */}
      {onSetKdsStationAssignment ? (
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
            Asigna qué estaciones ve cada tablet de cocina (ej. K1 → Plancha, K2 → Barra).
            En cuanto se conecten por QR recibirán esta configuración automáticamente.
          </Text>

          {(() => {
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
              <View style={styles.discoverList}>
                {kdsCodes.map((code) => {
                  const liveDev = connectedDevices.find((d) => d.deviceCode === code);
                  const assigned = kdsStationAssignments[code] ?? [];
                  return (
                    <View
                      key={code}
                      style={[
                        styles.printerCard,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                        },
                      ]}>
                      <View style={styles.printerTop}>
                        <View style={styles.printerInfo}>
                          <Text style={[styles.printerName, { color: colors.ink }]}>
                            {code} · {liveDev?.deviceName ?? 'Pantalla Cocina'}
                          </Text>
                          <Text
                            style={[
                              styles.printerMeta,
                              {
                                color: liveDev ? colors.success : colors.inkMuted,
                              },
                            ]}>
                            {liveDev ? 'Conectada en vivo' : 'Preconfigurada por código'}
                          </Text>
                        </View>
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
                                assigned.length === 0
                                  ? colors.primary
                                  : colors.borderStrong,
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

                <View style={styles.rowGap}>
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
                      styles.flexInput,
                      { borderColor: colors.borderStrong, color: colors.ink },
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
                    style={[styles.useIpBtn, { backgroundColor: colors.primary }]}>
                    <Text style={styles.useIpBtnText}>Agregar</Text>
                  </Pressable>
                </View>
              </View>
            );
          })()}
        </View>
      ) : null}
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
  discoverHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  discoverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  discoverBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  discoverResultsBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  discoverTitleText: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 4,
  },
  discoverSubText: {
    fontSize: 12,
    lineHeight: 17,
  },
  discoverList: {
    gap: 6,
  },
  discoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  discoverInfo: {
    flex: 1,
  },
  discoverIp: {
    fontSize: 13,
    fontWeight: '800',
  },
  discoverLatency: {
    fontSize: 11,
  },
  alreadyTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  useIpBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
  },
  useIpBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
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
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  flexInput: {
    flex: 1,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
  },
  flex1: {
    flex: 1,
  },
  flex2: {
    flex: 1.8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyText: {
    fontSize: 13,
  },
  printerCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  printerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  printerInfo: {
    flex: 1,
    gap: 3,
  },
  printerName: {
    fontSize: 15,
    fontWeight: '800',
  },
  printerMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  printerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  testBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  trashBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
