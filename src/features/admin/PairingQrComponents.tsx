import { CameraView, useCameraPermissions } from 'expo-camera';
import { QrCode, X } from 'lucide-react-native';
import QRCode from 'qrcode';
import { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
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

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onPaired: (data: PairingQrData) => void;
}

export function QrScannerModal({
  visible,
  onClose,
  onPaired,
}: QrScannerModalProps) {
  const { colors } = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualInput, setManualInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanLocked, setScanLocked] = useState(false);

  if (!visible) return null;

  const handleParsedCandidate = (raw: string) => {
    const parsed = parsePairingQrPayload(raw);
    if (!parsed) {
      setErrorMsg(
        'Código no reconocido. Escanea el QR de Cocina POS o escribe la IP (ej. 192.168.1.50).'
      );
      return;
    }
    setErrorMsg(null);
    setScanLocked(true);
    onPaired(parsed);
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View
          style={[
            styles.modalSheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <Text style={styles.modalTitle}>Unirse al local por QR</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <X size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            {Platform.OS === 'web' ? (
              <Text style={[styles.helperText, { color: colors.inkSecondary }]}>
                En navegador web, escribe o pega la IP o código del dispositivo Anfitrión:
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
                <Text style={[styles.helperText, { color: colors.inkSecondary }]}>
                  Permite usar la cámara para escanear el QR que aparece en el dispositivo
                  Anfitrión.
                </Text>
                <Pressable
                  onPress={() => void requestPermission()}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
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
              <Text style={[styles.manualLabel, { color: colors.inkSecondary }]}>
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
                  style={[styles.connectBtn, { backgroundColor: colors.primary }]}>
                  <Text style={styles.connectBtnText}>Conectar</Text>
                </Pressable>
              </View>
            </View>

            {errorMsg ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {errorMsg}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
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
});
