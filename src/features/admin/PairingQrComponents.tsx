import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  AlertTriangle,
  CheckCircle2,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react-native';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { formatHubDisplayAddress } from '@/domain/sync/lanSync';
import {
  parsePairingQrPayload,
  type PairingQrData,
} from '@/domain/sync/localHost';
import { useAppTheme } from '@/ui/useAppTheme';

interface PairingQrCardProps {
  payload: string;
  displayAddress: string;
  subtitle?: string;
  size?: number;
}

export function PairingQrCard({
  payload,
  displayAddress,
  subtitle,
  size = 188,
}: PairingQrCardProps) {
  const { colors } = useAppTheme();

  const qrMatrix = useMemo(() => {
    try {
      const created = QRCode.create(payload, { errorCorrectionLevel: 'M' });
      const count = created.modules.size;
      const cells: { x: number; y: number }[] = [];
      for (let y = 0; y < count; y += 1) {
        for (let x = 0; x < count; x += 1) {
          if (created.modules.get(x, y)) {
            cells.push({ x, y });
          }
        }
      }
      return { count, cells };
    } catch {
      return null;
    }
  }, [payload]);

  const quietZone = 2;
  const totalModules = (qrMatrix?.count ?? 21) + quietZone * 2;

  return (
    <View
      style={[
        styles.qrCard,
        { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
      ]}>
      <View style={styles.qrHeaderRow}>
        <QrCode size={16} color={colors.primary} />
        <Text style={[styles.qrTitle, { color: colors.ink }]}>
          Código QR para unir otros dispositivos
        </Text>
      </View>

      <View style={styles.qrFrame}>
        {qrMatrix ? (
          <Svg
            width={size}
            height={size}
            viewBox={`0 0 ${totalModules} ${totalModules}`}>
            <Rect
              x={0}
              y={0}
              width={totalModules}
              height={totalModules}
              fill="#FFFFFF"
            />
            {qrMatrix.cells.map((cell) => (
              <Rect
                key={`${cell.x}-${cell.y}`}
                x={cell.x + quietZone}
                y={cell.y + quietZone}
                width={1}
                height={1}
                fill="#0F172A"
              />
            ))}
          </Svg>
        ) : (
          <Text style={[styles.qrFallback, { color: colors.inkMuted }]}>
            No se pudo generar el QR
          </Text>
        )}
      </View>

      <Text style={[styles.qrAddress, { color: colors.primary }]} selectable>
        {displayAddress}
      </Text>
      {subtitle ? (
        <Text style={[styles.qrSubtitle, { color: colors.inkSecondary }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export interface PairingAttemptResult {
  ok: boolean;
  error?: string;
  hostLabel?: string;
}

type PairingModalState = 'SCANNING' | 'CONNECTING' | 'SUCCESS' | 'FAILED';

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onPaired: (
    data: PairingQrData
  ) => Promise<PairingAttemptResult | void> | PairingAttemptResult | void;
}

function QrScannerModalContent({
  onClose,
  onPaired,
}: Omit<QrScannerModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualInput, setManualInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanLocked, setScanLocked] = useState(false);
  const [pairingState, setPairingState] = useState<PairingModalState>('SCANNING');
  const [activePairing, setActivePairing] = useState<PairingQrData | null>(null);
  const [connectedHostLabel, setConnectedHostLabel] = useState<string | null>(null);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);

  const [checkScale] = useState(() => new Animated.Value(0.4));
  const [checkOpacity] = useState(() => new Animated.Value(0));
  const attemptIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const autoCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      attemptIdRef.current += 1;
      if (autoCloseTimerRef.current !== null) {
        clearTimeout(autoCloseTimerRef.current);
        autoCloseTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (pairingState !== 'SUCCESS') return;
    checkScale.setValue(0.4);
    checkOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: false,
      }),
      Animated.timing(checkOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: false,
      }),
    ]).start();

    autoCloseTimerRef.current = setTimeout(() => {
      autoCloseTimerRef.current = null;
      if (isMountedRef.current) {
        onClose();
      }
    }, 1400);

    return () => {
      if (autoCloseTimerRef.current !== null) {
        clearTimeout(autoCloseTimerRef.current);
        autoCloseTimerRef.current = null;
      }
    };
  }, [pairingState, checkScale, checkOpacity, onClose]);

  const handleClose = () => {
    attemptIdRef.current += 1;
    if (autoCloseTimerRef.current !== null) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    onClose();
  };

  const runPairingAttempt = async (parsed: PairingQrData) => {
    const bareIp = formatHubDisplayAddress(parsed.hubUrl);
    const attemptId = ++attemptIdRef.current;

    setErrorMsg(null);
    setFailureMessage(null);
    setScanLocked(true);
    setActivePairing(parsed);
    setPairingState('CONNECTING');

    try {
      const result = await onPaired(parsed);
      if (!isMountedRef.current || attemptId !== attemptIdRef.current) return;

      if (result && result.ok === false) {
        setFailureMessage(
          result.error ||
            `No se pudo conectar a ${bareIp}. Verifica que el Anfitrión esté activo y en el mismo Wi-Fi.`
        );
        setPairingState('FAILED');
        return;
      }

      const label =
        result?.hostLabel ||
        parsed.hostDeviceName ||
        parsed.storeName ||
        'Anfitrión local';
      setConnectedHostLabel(label);
      setPairingState('SUCCESS');
    } catch (err) {
      if (!isMountedRef.current || attemptId !== attemptIdRef.current) return;
      setFailureMessage(
        err instanceof Error && err.message
          ? err.message
          : `No se pudo conectar a ${bareIp}. Verifica que el Anfitrión esté activo y en el mismo Wi-Fi.`
      );
      setPairingState('FAILED');
    }
  };

  const handleParsedCandidate = (raw: string) => {
    const parsed = parsePairingQrPayload(raw);
    if (!parsed) {
      setErrorMsg(
        'Código no reconocido. Escanea el QR de Cocina POS o escribe la IP (ej. 192.168.1.50).'
      );
      return;
    }
    void runPairingAttempt(parsed);
  };

  const handleResetToScanning = () => {
    attemptIdRef.current += 1;
    setScanLocked(false);
    setErrorMsg(null);
    setFailureMessage(null);
    setPairingState('SCANNING');
  };

  const activeBareIp = activePairing
    ? formatHubDisplayAddress(activePairing.hubUrl)
    : '';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.modalBackdrop}>
        <View
          style={[
            styles.modalSheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <Text style={styles.modalTitle}>Unirse al local por QR</Text>
            <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8}>
              <X size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            {pairingState === 'CONNECTING' ? (
              <View style={styles.statusCard}>
                <View
                  style={[
                    styles.statusIconCircle,
                    { backgroundColor: colors.primarySoft },
                  ]}>
                  <ActivityIndicator size="large" color={colors.primary} />
                </View>
                <Text style={[styles.statusTitle, { color: colors.ink }]}>
                  Conectando con {activeBareIp || 'el Anfitrión'}...
                </Text>
                <Text style={[styles.statusSub, { color: colors.inkSecondary }]}>
                  Verificando red Wi-Fi local...
                </Text>
              </View>
            ) : pairingState === 'SUCCESS' ? (
              <View style={styles.statusCard}>
                <Animated.View
                  style={[
                    styles.statusIconCircle,
                    {
                      backgroundColor: colors.successSoft,
                      opacity: checkOpacity,
                      transform: [{ scale: checkScale }],
                    },
                  ]}>
                  <CheckCircle2
                    size={52}
                    color={colors.success}
                    strokeWidth={2.2}
                  />
                </Animated.View>
                <Text style={[styles.statusTitle, { color: colors.ink }]}>
                  ¡Sincronizado!
                </Text>
                <Text style={[styles.statusSub, { color: colors.inkSecondary }]}>
                  Conectado a {connectedHostLabel ?? 'Anfitrión local'} · IP{' '}
                  {activeBareIp}
                </Text>
                <Pressable
                  onPress={handleClose}
                  style={[
                    styles.statusPrimaryBtn,
                    { backgroundColor: colors.primary },
                  ]}>
                  <Text style={styles.primaryBtnText}>Listo</Text>
                </Pressable>
              </View>
            ) : pairingState === 'FAILED' ? (
              <View style={styles.statusCard}>
                <View
                  style={[
                    styles.statusIconCircle,
                    { backgroundColor: colors.warningSoft },
                  ]}>
                  <AlertTriangle
                    size={42}
                    color={colors.warning}
                    strokeWidth={2.2}
                  />
                </View>
                <Text style={[styles.statusTitle, { color: colors.ink }]}>
                  No se pudo conectar
                </Text>
                <Text style={[styles.statusSub, { color: colors.inkSecondary }]}>
                  {failureMessage ??
                    `No se pudo conectar a ${activeBareIp}. Verifica que el Anfitrión esté activo y en el mismo Wi-Fi.`}
                </Text>
                <View style={styles.failedActionsRow}>
                  <Pressable
                    onPress={() => {
                      if (activePairing) {
                        void runPairingAttempt(activePairing);
                      } else {
                        handleResetToScanning();
                      }
                    }}
                    style={[
                      styles.failedActionBtn,
                      { backgroundColor: colors.primary },
                    ]}>
                    <RefreshCw size={15} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Reintentar</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleResetToScanning}
                    style={[
                      styles.failedActionBtn,
                      styles.failedOutlineBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <QrCode size={15} color={colors.ink} />
                    <Text style={[styles.outlineBtnText, { color: colors.ink }]}>
                      Escanear otro QR
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                {Platform.OS === 'web' ? (
                  <Text
                    style={[styles.helperText, { color: colors.inkSecondary }]}>
                    En navegador web, escribe o pega la IP del dispositivo
                    Anfitrión:
                  </Text>
                ) : !permission?.granted ? (
                  <View
                    style={[
                      styles.permBox,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text style={[styles.permTitle, { color: colors.ink }]}>
                      Permiso de cámara requerido
                    </Text>
                    <Text
                      style={[
                        styles.helperText,
                        { color: colors.inkSecondary },
                      ]}>
                      Permite usar la cámara para escanear el QR que aparece en
                      el dispositivo Anfitrión.
                    </Text>
                    <Pressable
                      onPress={() => void requestPermission()}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Text style={styles.primaryBtnText}>Permitir cámara</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cameraBox}>
                    <CameraView
                      style={styles.camera}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                      onBarcodeScanned={
                        scanLocked
                          ? undefined
                          : ({ data }) => {
                              if (data) {
                                handleParsedCandidate(data);
                              }
                            }
                      }
                    />
                    <View pointerEvents="none" style={styles.reticleWrap}>
                      <View style={styles.reticle} />
                    </View>
                  </View>
                )}

                <View style={styles.manualSection}>
                  <Text
                    style={[
                      styles.manualLabel,
                      { color: colors.inkSecondary },
                    ]}>
                    O ingresa la IP del Anfitrión manualmente
                  </Text>
                  <View style={styles.manualRow}>
                    <TextInput
                      value={manualInput}
                      onChangeText={setManualInput}
                      placeholder="Ej. 192.168.1.50"
                      placeholderTextColor={colors.inkMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={() => handleParsedCandidate(manualInput)}
                      style={[
                        styles.manualInput,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                          color: colors.ink,
                        },
                      ]}
                    />
                    <Pressable
                      onPress={() => handleParsedCandidate(manualInput)}
                      style={[
                        styles.connectBtn,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Text style={styles.connectBtnText}>Conectar</Text>
                    </Pressable>
                  </View>
                </View>

                {errorMsg ? (
                  <Text style={[styles.errorText, { color: colors.danger }]}>
                    {errorMsg}
                  </Text>
                ) : null}
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function QrScannerModal({
  visible,
  onClose,
  onPaired,
}: QrScannerModalProps) {
  if (!visible) return null;
  return <QrScannerModalContent onClose={onClose} onPaired={onPaired} />;
}

const styles = StyleSheet.create({
  qrCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  qrHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  qrTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFallback: {
    fontSize: 12,
    padding: 20,
  },
  qrAddress: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  qrSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 14,
  },
  cameraBox: {
    height: 250,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  reticleWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: 170,
    height: 170,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  permBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  permTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  helperText: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  manualSection: {
    gap: 6,
  },
  manualLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  manualRow: {
    flexDirection: 'row',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  connectBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  statusCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 12,
    gap: 12,
  },
  statusIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statusTitle: {
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  statusSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
  },
  statusPrimaryBtn: {
    marginTop: 8,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 11,
    minWidth: 150,
    alignItems: 'center',
  },
  failedActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
    marginTop: 8,
  },
  failedActionBtn: {
    flex: 1,
    minWidth: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  failedOutlineBtn: {
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
