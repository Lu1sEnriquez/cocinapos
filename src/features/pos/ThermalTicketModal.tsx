import { Image } from 'expo-image';
import { Printer, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  buildEscPosPayload,
  buildThermalTicketLines,
  type ThermalPaperWidth,
  type ThermalTicketKind,
  type ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import { usePosStore, type StoreProfile } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';

interface ThermalTicketModalProps {
  visible: boolean;
  order: PersistedOrderRecord | null;
  store: StoreProfile;
  diningOptionName?: string;
  payment?: ThermalTicketPaymentInfo | null;
  initialKind?: ThermalTicketKind;
  defaultPaperWidth?: ThermalPaperWidth;
  onChangePaperWidth?: (w: ThermalPaperWidth) => void;
  onClose: () => void;
}

function printThermalHtmlOnWeb(
  lines: readonly string[],
  paperWidth: ThermalPaperWidth,
  logoUrl: string | null,
  showLogo: boolean
): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const escaped = lines
    .join('\n')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) return false;

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Ticket ${paperWidth}mm</title>
  <style>
    @page { size: ${paperWidth}mm auto; margin: 2mm; }
    body {
      margin: 0;
      padding: 6px;
      background: #fff;
      color: #111;
      font-family: 'Courier New', Courier, monospace;
      width: ${paperWidth}mm;
    }
    .logo {
      display: block;
      max-width: 48px;
      max-height: 48px;
      margin: 0 auto 6px auto;
      border-radius: 6px;
      object-fit: cover;
    }
    pre {
      margin: 0;
      font-size: ${paperWidth === 58 ? '11px' : '12px'};
      line-height: 1.35;
      white-space: pre-wrap;
      word-break: break-word;
    }
  </style>
</head>
<body>
  ${showLogo && logoUrl ? `<img class="logo" src="${logoUrl}" alt="Logo" />` : ''}
  <pre>${escaped}</pre>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}

export function ThermalTicketModal({
  visible,
  order,
  store,
  diningOptionName,
  payment = null,
  initialKind = 'RECEIPT',
  defaultPaperWidth = 80,
  onChangePaperWidth,
  onClose,
}: ThermalTicketModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  const { printers, printOrderTicketLan } = usePosStore();

  const [kind, setKind] = useState<ThermalTicketKind>(initialKind);
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(defaultPaperWidth);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string | null>(null);
  const [printingLan, setPrintingLan] = useState(false);
  const [printNote, setPrintNote] = useState<string | null>(null);

  const lines = useMemo(() => {
    if (!order) return [];
    return buildThermalTicketLines({
      kind,
      paperWidth,
      order,
      store,
      diningOptionName,
      payment,
    });
  }, [kind, paperWidth, order, store, diningOptionName, payment]);

  const escPosBytes = useMemo(() => buildEscPosPayload(lines).length, [lines]);

  const matchingLanPrinters = useMemo(() => {
    const enabled = printers.filter(
      (p) => p.isEnabled && p.connectionType === 'TCP_LAN'
    );
    const filtered = enabled.filter((p) =>
      kind === 'KITCHEN' ? p.printsKitchen : p.printsReceipts
    );
    return filtered.length > 0 ? filtered : enabled;
  }, [printers, kind]);

  const activeLanPrinter =
    matchingLanPrinters.find((p) => p.id === selectedPrinterId) ??
    matchingLanPrinters[0] ??
    null;

  if (!visible || !order) return null;

  const handleLanPrint = async () => {
    if (!activeLanPrinter) return;
    setPrintingLan(true);
    try {
      const res = await printOrderTicketLan({
        order,
        kind,
        payment,
        printerId: activeLanPrinter.id,
      });
      setPrintNote(
        res.ok
          ? `Impreso en ${res.printerName ?? activeLanPrinter.name} (${activeLanPrinter.address}:${activeLanPrinter.port}).`
          : (res.error ?? 'No se pudo imprimir en la red LAN.')
      );
    } finally {
      setPrintingLan(false);
    }
  };

  const handlePaperSelect = (w: ThermalPaperWidth) => {
    setPaperWidth(w);
    onChangePaperWidth?.(w);
  };

  const handlePrint = () => {
    if (Platform.OS === 'web') {
      const ok = printThermalHtmlOnWeb(
        lines,
        paperWidth,
        store.logoUrl,
        kind !== 'KITCHEN'
      );
      setPrintNote(
        ok
          ? 'Ventana de impresión abierta (puedes elegir impresora o Guardar como PDF).'
          : 'Permite ventanas emergentes en tu navegador para imprimir.'
      );
      return;
    }
    setPrintNote(
      `Payload ESC/POS listo (${escPosBytes} bytes) para impresora térmica ${paperWidth}mm.`
    );
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.canvas },
            isFullScreen && styles.sheetFullScreen,
          ]}>
          <View style={[styles.header, { backgroundColor: colors.primary }]}>
            <View style={styles.headerLeft}>
              <Pressable onPress={onClose} style={styles.closeIconBtn} hitSlop={8}>
                <X size={20} color="#FFFFFF" />
              </Pressable>
              <View>
                <Text style={styles.title}>Simulador de ticketera</Text>
                <Text style={styles.subtitle}>
                  Vista previa térmica {paperWidth}mm · ESC/POS ({escPosBytes} bytes)
                </Text>
              </View>
            </View>
          </View>

          {/* Controls strip */}
          <View
            style={[
              styles.controlsBar,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}>
            <View style={styles.pillsGroup}>
              {(
                [
                  { id: 'RECEIPT', label: 'Ticket' },
                  { id: 'PREBILL', label: 'Pre-cuenta' },
                  { id: 'KITCHEN', label: 'Comanda' },
                ] as const
              ).map((tab) => {
                const active = kind === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setKind(tab.id)}
                    style={[
                      styles.pill,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.pillText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.pillsGroup}>
              {([58, 80] as const).map((w) => {
                const active = paperWidth === w;
                return (
                  <Pressable
                    key={w}
                    onPress={() => handlePaperSelect(w)}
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
                        { color: active ? colors.primary : colors.inkSecondary },
                      ]}>
                      {w}mm
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {matchingLanPrinters.length > 1 ? (
              <View style={styles.pillsGroup}>
                {matchingLanPrinters.map((pr) => {
                  const active = activeLanPrinter?.id === pr.id;
                  return (
                    <Pressable
                      key={pr.id}
                      onPress={() => setSelectedPrinterId(pr.id)}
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
                          { color: active ? colors.primary : colors.inkSecondary },
                        ]}>
                        {pr.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Realistic Thermal Paper Preview */}
          <ScrollView
            style={styles.scrollFlex}
            contentContainerStyle={styles.paperStage}>
            <View
              style={[
                styles.paperRoll,
                { width: paperWidth === 58 ? 258 : 346 },
              ]}>
              {kind !== 'KITCHEN' && store.logoUrl ? (
                <View style={styles.paperLogoWrap}>
                  <Image
                    source={{ uri: store.logoUrl }}
                    style={styles.paperLogo}
                    contentFit="cover"
                  />
                </View>
              ) : null}

              <Text
                style={[
                  styles.paperMonoText,
                  { fontSize: paperWidth === 58 ? 11.5 : 12 },
                ]}>
                {lines.join('\n')}
              </Text>

              <View style={styles.cutLine}>
                <Text style={styles.cutLineText}>✂ - - - - - corte - - - - -</Text>
              </View>
            </View>

            {printNote ? (
              <Text style={[styles.printNote, { color: colors.inkSecondary }]}>
                {printNote}
              </Text>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.footer,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}>
            <Pressable
              onPress={onClose}
              style={[
                styles.secondaryBtn,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceSubtle,
                },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                Cerrar
              </Text>
            </Pressable>

            {activeLanPrinter ? (
              <Pressable
                disabled={printingLan}
                onPress={() => void handleLanPrint()}
                style={({ pressed }) => [
                  styles.printBtn,
                  { backgroundColor: colors.success },
                  pressed && { opacity: 0.85 },
                ]}>
                <Printer size={17} color="#FFFFFF" />
                <Text style={styles.printBtnText}>
                  {printingLan ? 'Enviando...' : 'Imprimir en red LAN'}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handlePrint}
              style={({ pressed }) => [
                styles.printBtn,
                { backgroundColor: colors.primary },
                pressed && { backgroundColor: colors.primaryPressed },
              ]}>
              <Printer size={17} color="#FFFFFF" />
              <Text style={styles.printBtnText}>Imprimir / Guardar PDF</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 620,
    height: '90%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
  },
  controlsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  pillsGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  pill: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  scrollFlex: {
    flex: 1,
  },
  paperStage: {
    paddingVertical: 22,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 12,
  },
  paperRoll: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#D6D9DF',
    gap: 10,
  },
  paperLogoWrap: {
    alignItems: 'center',
    marginBottom: 4,
  },
  paperLogo: {
    width: 52,
    height: 52,
    borderRadius: 8,
  },
  paperMonoText: {
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      default: 'monospace',
    }),
    color: '#181B1F',
    lineHeight: 17,
  },
  cutLine: {
    marginTop: 8,
    alignItems: 'center',
  },
  cutLineText: {
    fontSize: 10,
    color: '#94A3B8',
    letterSpacing: 1,
  },
  printNote: {
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 360,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
  },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  printBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 11,
  },
  printBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
