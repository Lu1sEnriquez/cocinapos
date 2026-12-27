import { AlertTriangle, FileText, Printer, X } from 'lucide-react-native';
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
  resolveReceiptQrPayload,
} from '@/domain/online-menu/onlineMenu';
import {
  buildEscPosPayload,
  buildThermalTicketLines,
  extractThermalReceiptData,
  findReceiptBoldLineIndices,
  type ThermalPaperWidth,
  type ThermalTicketKind,
  type ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import {
  isPrinterVisibleToDevice,
  resolvePrintersForDevice,
} from '@/domain/printing/printerRouter';
import { buildStyledQrSvgMarkup } from '@/features/admin/StyledQrCode';
import { ReceiptPaperPreview } from '@/features/printing/ReceiptPaperPreview';
import { usePosStore, type StoreProfile } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printThermalHtmlOnWeb(params: {
  kind: ThermalTicketKind;
  lines: readonly string[];
  paperWidth: ThermalPaperWidth;
  logoUrl: string | null;
  order: PersistedOrderRecord;
  store: StoreProfile;
  diningOptionName?: string;
  payment?: ThermalTicketPaymentInfo | null;
  employeeName?: string | null;
  deviceName?: string | null;
  qrUrl?: string | null;
  qrLabel?: string | null;
}): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const { kind, lines, paperWidth, logoUrl } = params;
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) return false;

  if (kind === 'KITCHEN') {
    const escaped = escapeHtml(lines.join('\n'));
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Comanda ${paperWidth}mm</title>
  <style>
    @page { size: ${paperWidth}mm auto; margin: 2mm; }
    body { margin: 0; padding: 6px; background: #fff; color: #111; font-family: 'Courier New', monospace; width: ${paperWidth}mm; }
    pre { margin: 0; font-size: ${paperWidth === 58 ? '11px' : '12px'}; line-height: 1.35; white-space: pre-wrap; word-break: break-word; }
  </style>
</head>
<body>
  <pre>${escaped}</pre>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`);
    win.document.close();
    return true;
  }

  const data = extractThermalReceiptData({
    kind,
    order: params.order,
    store: params.store,
    diningOptionName: params.diningOptionName,
    payment: params.payment,
    employeeName: params.employeeName,
    deviceName: params.deviceName,
  });

  const baseSize = paperWidth === 58 ? '11px' : '12.5px';
  const subSize = paperWidth === 58 ? '9.5px' : '11px';

  const itemsHtml = data.items
    .map(
      (item) => `
      <div class="item">
        <div class="row item-main">
          <span>${escapeHtml(item.label)}</span>
          <span>${escapeHtml(formatCurrencyCents(item.totalCents))}</span>
        </div>
        <div class="sub">${item.quantity} x ${escapeHtml(formatCurrencyCents(item.unitPriceCents))}</div>
        ${item.modifiersText ? `<div class="sub">${escapeHtml(item.modifiersText)}</div>` : ''}
        ${item.comboChildren.map((c) => `<div class="sub">${c.quantity}x ${escapeHtml(c.name)}</div>`).join('')}
        ${item.discountCents > 0 ? `<div class="row sub"><span>Descuento</span><span>-${escapeHtml(formatCurrencyCents(item.discountCents))}</span></div>` : ''}
      </div>`
    )
    .join('');

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Recibo #${escapeHtml(data.receiptNumber)}</title>
  <style>
    @page { size: ${paperWidth}mm auto; margin: 3mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 8px 6px;
      background: #fff;
      color: #111827;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: ${baseSize};
      line-height: 1.38;
      width: ${paperWidth}mm;
    }
    .logo { display: block; max-width: ${paperWidth === 58 ? '38mm' : '50mm'}; max-height: 26mm; margin: 0 auto 10px auto; object-fit: contain; }
    .center { text-align: center; }
    .org { font-size: ${paperWidth === 58 ? '13px' : '15px'}; font-weight: 700; }
    .info { margin-top: 6px; }
    .prebill { margin-top: 10px; font-weight: 700; font-size: ${subSize}; letter-spacing: 0.4px; }
    .meta { margin-top: 12px; }
    .dotted { border-top: 1px dotted #64748b; margin: 8px 0; }
    .item { margin-bottom: 8px; }
    .item:last-child { margin-bottom: 0; }
    .item-main { font-weight: 500; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .sub { font-size: ${subSize}; color: #374151; }
    .total { font-size: ${paperWidth === 58 ? '13px' : '15px'}; font-weight: 700; margin-top: 3px; }
    .payment { margin-top: 8px; }
    .footer { margin-top: 12px; text-align: center; }
  </style>
</head>
<body>
  ${logoUrl ? `<img class="logo" src="${logoUrl}" alt="Logo" />` : ''}
  <div class="center">
    <div class="org">${escapeHtml(data.organizationName)}</div>
    ${data.storeName ? `<div>${escapeHtml(data.storeName)}</div>` : ''}
  </div>
  ${data.infoLines.length > 0 ? `<div class="center info">${data.infoLines.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}</div>` : ''}
  ${data.kind === 'PREBILL' ? `<div class="center prebill">PRE-CUENTA (NO ES RECIBO)</div>` : ''}
  <div class="meta">
    <div>Recibo #: ${escapeHtml(data.receiptNumber)}</div>
    <div>Fecha: ${escapeHtml(data.dateStr)}</div>
    ${data.employeeName ? `<div>Empleado: ${escapeHtml(data.employeeName)}</div>` : ''}
    ${data.deviceName ? `<div>TPV: ${escapeHtml(data.deviceName)}</div>` : ''}
    ${data.orderName ? `<div>Cuenta: ${escapeHtml(data.orderName)}</div>` : ''}
    ${data.customerName ? `<div>Cliente: ${escapeHtml(data.customerName)}</div>` : ''}
  </div>
  <div class="dotted"></div>
  ${data.diningOptionName ? `<div>${escapeHtml(data.diningOptionName)}</div><div class="dotted"></div>` : ''}
  ${itemsHtml}
  <div class="dotted"></div>
  ${data.showSubtotal ? `<div class="row"><span>Subtotal</span><span>${escapeHtml(formatCurrencyCents(data.subtotalCents))}</span></div>` : ''}
  ${data.discountCents > 0 ? `<div class="row"><span>Descuentos</span><span>-${escapeHtml(formatCurrencyCents(data.discountCents))}</span></div>` : ''}
  ${data.taxCents > 0 ? `<div class="row"><span>Impuestos y cargos</span><span>${escapeHtml(formatCurrencyCents(data.taxCents))}</span></div>` : ''}
  ${data.tipCents > 0 ? `<div class="row"><span>Propina</span><span>${escapeHtml(formatCurrencyCents(data.tipCents))}</span></div>` : ''}
  <div class="row total"><span>Total</span><span>${escapeHtml(formatCurrencyCents(data.totalCents))}</span></div>
  ${
    data.kind === 'RECEIPT' && data.payment
      ? `<div class="payment">
          <div class="row"><span>${escapeHtml(data.payment.methodName)}</span><span>${escapeHtml(formatCurrencyCents(data.payment.tenderedCents))}</span></div>
          ${data.payment.changeCents > 0 ? `<div class="row"><span>Cambio</span><span>${escapeHtml(formatCurrencyCents(data.payment.changeCents))}</span></div>` : ''}
        </div>`
      : data.kind === 'RECEIPT' && data.paidCents > 0
        ? `<div class="payment"><div class="row"><span>Pagado</span><span>${escapeHtml(formatCurrencyCents(data.paidCents))}</span></div></div>`
        : ''
  }
  ${data.orderNotes ? `<div class="footer">Nota: ${escapeHtml(data.orderNotes)}</div>` : ''}
  ${data.footerLines.length > 0 ? `<div class="footer">${data.footerLines.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}</div>` : ''}
  ${
    params.qrUrl
      ? `<div class="footer" style="margin-top:12px;">
          <div class="dotted"></div>
          ${params.qrLabel ? `<div style="font-weight:700;margin:6px 0;">${escapeHtml(params.qrLabel)}</div>` : ''}
          <div style="display:flex;justify-content:center;margin:4px 0;">${
            buildStyledQrSvgMarkup({
              value: params.qrUrl,
              size: paperWidth === 58 ? 116 : 140,
              dotStyle: 'SQUARE',
              eyeStyle: 'SQUARE',
              fgColor: '#111827',
              bgColor: '#FFFFFF',
              quietZone: 2,
            }) ?? ''
          }</div>
          <div class="sub">${escapeHtml(params.qrUrl.replace(/^https?:\/\//i, ''))}</div>
        </div>`
      : ''
  }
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
  const {
    catalog,
    printers,
    staffMembers,
    activeStaffId,
    lanConfig,
    onlineMenuConfig,
    printingJobKeys,
    printHistoryByKey,
    checkOrderPrintStatus,
    printOrderTicketLan,
    recordManualPrint,
  } = usePosStore();

  const [kind, setKind] = useState<ThermalTicketKind>(initialKind);
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(defaultPaperWidth);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string | null>(null);
  const [printingLan, setPrintingLan] = useState(false);
  const [pendingDuplicateAction, setPendingDuplicateAction] = useState<
    'LAN' | 'WEB' | null
  >(null);
  const [printNote, setPrintNote] = useState<string | null>(null);

  const employeeName = useMemo(() => {
    const id = order?.createdBy || activeStaffId;
    return (
      staffMembers.find((s) => s.id === id)?.name ??
      staffMembers.find((s) => s.id === activeStaffId)?.name ??
      null
    );
  }, [order?.createdBy, activeStaffId, staffMembers]);

  const deviceName = lanConfig.deviceName?.trim() || null;

  const lines = useMemo(() => {
    if (!order) return [];
    return buildThermalTicketLines({
      kind,
      paperWidth,
      order,
      store,
      diningOptionName,
      payment,
      employeeName,
      deviceName,
    });
  }, [kind, paperWidth, order, store, diningOptionName, payment, employeeName, deviceName]);

  const effectiveLogoUri =
    kind !== 'KITCHEN' && store.receiptShowLogo !== false
      ? (store.thermalLogoPreviewUri ?? store.thermalLogoSourceUrl ?? store.logoUrl)
      : null;

  const receiptQr = useMemo(() => {
    if (kind === 'KITCHEN') return null;
    const tableName =
      order?.tableId && catalog
        ? (catalog.tables.find((t) => t.id === order.tableId)?.name ?? null)
        : null;
    return resolveReceiptQrPayload({
      store,
      onlineMenuConfig,
      tableName,
      orderDisplayNumber: order?.displayNumber ?? null,
      orderTotalCents: order?.totalCents ?? null,
    });
  }, [kind, order, catalog, store, onlineMenuConfig]);

  const receiptQrUrl = receiptQr?.url ?? null;
  const receiptQrLabel = receiptQr?.label ?? '';

  const escPosBytes = useMemo(
    () =>
      buildEscPosPayload(lines, {
        boldLineIndices: findReceiptBoldLineIndices(lines, kind),
        logoRaster:
          kind !== 'KITCHEN' && store.receiptShowLogo !== false
            ? (store.thermalLogoRaster ?? null)
            : null,
        qrData: receiptQrUrl,
        qrLabel: receiptQrUrl ? receiptQrLabel : null,
        qrModuleSize: paperWidth === 58 ? 4 : 5,
      }).length,
    [
      lines,
      kind,
      store.receiptShowLogo,
      store.thermalLogoRaster,
      receiptQrUrl,
      receiptQrLabel,
      paperWidth,
    ]
  );

  const matchingLanPrinters = useMemo(() => {
    const resolved = resolvePrintersForDevice(printers, lanConfig.deviceCode, kind);
    if (resolved.length > 0) return resolved;
    return printers.filter(
      (p) => p.isEnabled && isPrinterVisibleToDevice(p, lanConfig.deviceCode)
    );
  }, [printers, lanConfig.deviceCode, kind]);

  const activeLanPrinter =
    matchingLanPrinters.find((p) => p.id === selectedPrinterId) ??
    matchingLanPrinters[0] ??
    null;

  const printGuard = useMemo(() => {
    if (!order) return { status: 'ALLOW' as const };
    // Referencing printingJobKeys & printHistoryByKey keeps memo reactive to live print state
    void printingJobKeys;
    void printHistoryByKey;
    return checkOrderPrintStatus(order, kind);
  }, [order, kind, printingJobKeys, printHistoryByKey, checkOrderPrintStatus]);

  if (!visible || !order) return null;

  const isInFlight = printingLan || printGuard.status === 'IN_FLIGHT';
  const isAlreadyPrinted = printGuard.status === 'ALREADY_PRINTED';

  const executeLanPrint = async (forceReprint: boolean) => {
    if (!activeLanPrinter) return;
    setPendingDuplicateAction(null);
    setPrintingLan(true);
    setPrintNote(
      forceReprint
        ? `Imprimiendo copia en ${activeLanPrinter.name}...`
        : `Imprimiendo en ${activeLanPrinter.name}...`
    );
    try {
      const res = await printOrderTicketLan({
        order,
        kind,
        payment,
        printerId: activeLanPrinter.id,
        forceReprint,
      });
      if (res.blockedReason === 'ALREADY_PRINTED') {
        setPendingDuplicateAction('LAN');
        setPrintNote(res.error ?? 'Este ticket ya fue impreso.');
        return;
      }
      setPrintNote(
        res.ok
          ? `${forceReprint ? 'Copia impresa' : 'Impreso'} en ${res.printerName ?? activeLanPrinter.name}.`
          : (res.error ?? 'No se pudo imprimir en la red LAN.')
      );
    } finally {
      setPrintingLan(false);
    }
  };

  const handleLanPrint = () => {
    if (!activeLanPrinter || isInFlight) {
      if (isInFlight) {
        setPrintNote('Ya se está imprimiendo este ticket. Espera un momento...');
      }
      return;
    }
    if (isAlreadyPrinted) {
      setPendingDuplicateAction('LAN');
      return;
    }
    void executeLanPrint(false);
  };

  const handlePaperSelect = (w: ThermalPaperWidth) => {
    setPaperWidth(w);
    onChangePaperWidth?.(w);
  };

  const executeWebPrint = () => {
    setPendingDuplicateAction(null);
    if (Platform.OS === 'web') {
      const ok = printThermalHtmlOnWeb({
        kind,
        lines,
        paperWidth,
        logoUrl: effectiveLogoUri,
        order,
        store,
        diningOptionName,
        payment,
        employeeName,
        deviceName,
        qrUrl: receiptQrUrl,
        qrLabel: receiptQrUrl ? receiptQrLabel : null,
      });
      if (ok) {
        recordManualPrint(order, kind, 'Impresión navegador / PDF');
      }
      setPrintNote(
        ok
          ? 'Ventana de impresión abierta (puedes elegir impresora o Guardar como PDF).'
          : 'Permite ventanas emergentes en tu navegador para imprimir.'
      );
      return;
    }
    setPrintNote(
      'Configura una impresora térmica LAN en Administración > Impresoras para imprimir directo desde el celular.'
    );
  };

  const handleWebPrint = () => {
    if (isInFlight) {
      setPrintNote('Ya se está imprimiendo este ticket. Espera un momento...');
      return;
    }
    if (Platform.OS === 'web' && isAlreadyPrinted) {
      setPendingDuplicateAction('WEB');
      return;
    }
    executeWebPrint();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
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
                <Text style={styles.title}>Imprimir ticket</Text>
                <Text style={styles.subtitle}>
                  Vista previa {paperWidth}mm
                  {activeLanPrinter ? ` · ${activeLanPrinter.name}` : ` · ${escPosBytes} B`}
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

          {/* Duplicate or in-flight print alert banner */}
          {printGuard.status === 'IN_FLIGHT' ? (
            <View
              style={[
                styles.guardBanner,
                {
                  backgroundColor: colors.primarySoft,
                  borderBottomColor: colors.primaryBorder,
                },
              ]}>
              <Printer size={15} color={colors.primary} />
              <Text style={[styles.guardBannerText, { color: colors.primary }]}>
                {printGuard.message}
              </Text>
            </View>
          ) : printGuard.status === 'ALREADY_PRINTED' ? (
            <View
              style={[
                styles.guardBanner,
                {
                  backgroundColor: colors.warningSoft,
                  borderBottomColor: colors.warningBorder,
                },
              ]}>
              <AlertTriangle size={15} color={colors.warning} />
              <Text style={[styles.guardBannerText, { color: colors.warning }]}>
                {pendingDuplicateAction
                  ? printGuard.message
                  : `Ya se imprimió ${printGuard.elapsedLabel}${printGuard.previousRecord.count > 1 ? ` (${printGuard.previousRecord.count} veces)` : ''}.`}
              </Text>
            </View>
          ) : null}

          {/* Realistic Thermal Paper Preview */}
          <ScrollView
            style={styles.scrollFlex}
            contentContainerStyle={styles.paperStage}>
            <ReceiptPaperPreview
              kind={kind}
              paperWidth={paperWidth}
              order={order}
              store={store}
              diningOptionName={diningOptionName}
              payment={payment}
              employeeName={employeeName}
              deviceName={deviceName}
              showCutLine
              qrUrl={receiptQrUrl}
              qrLabel={receiptQrUrl ? receiptQrLabel : null}
            />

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
            {pendingDuplicateAction ? (
              <>
                <Pressable
                  onPress={() => setPendingDuplicateAction(null)}
                  style={[
                    styles.secondaryBtn,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                    Cancelar
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isInFlight}
                  onPress={() => {
                    if (pendingDuplicateAction === 'LAN') {
                      void executeLanPrint(true);
                    } else {
                      executeWebPrint();
                    }
                  }}
                  style={({ pressed }) => [
                    styles.printBtn,
                    { backgroundColor: colors.warning },
                    pressed && { opacity: 0.85 },
                    isInFlight && { opacity: 0.6 },
                  ]}>
                  <Printer size={17} color="#FFFFFF" />
                  <Text style={styles.printBtnText}>Sí, imprimir copia</Text>
                </Pressable>
              </>
            ) : (
              <>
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
                  <>
                    {Platform.OS === 'web' ? (
                      <Pressable
                        onPress={handleWebPrint}
                        style={[
                          styles.secondaryBtn,
                          {
                            borderColor: colors.borderStrong,
                            backgroundColor: colors.surfaceSubtle,
                          },
                        ]}>
                        <FileText size={15} color={colors.inkSecondary} />
                        <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                          PDF
                        </Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      disabled={isInFlight}
                      onPress={handleLanPrint}
                      style={({ pressed }) => [
                        styles.printBtn,
                        { backgroundColor: colors.primary },
                        pressed && { backgroundColor: colors.primaryPressed },
                        isInFlight && { opacity: 0.6 },
                      ]}>
                      <Printer size={17} color="#FFFFFF" />
                      <Text style={styles.printBtnText}>
                        {isInFlight
                          ? 'Imprimiendo...'
                          : isAlreadyPrinted
                            ? 'Imprimir copia'
                            : 'Imprimir'}
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    disabled={isInFlight}
                    onPress={handleWebPrint}
                    style={({ pressed }) => [
                      styles.printBtn,
                      { backgroundColor: colors.primary },
                      pressed && { backgroundColor: colors.primaryPressed },
                      isInFlight && { opacity: 0.6 },
                    ]}>
                    <Printer size={17} color="#FFFFFF" />
                    <Text style={styles.printBtnText}>
                      {Platform.OS === 'web'
                        ? isAlreadyPrinted
                          ? 'Imprimir copia / PDF'
                          : 'Imprimir / Guardar PDF'
                        : 'Sin impresora LAN'}
                    </Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </View>
      </ModalSafeBackdrop>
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
  guardBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  guardBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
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
    width: 112,
    height: 64,
    maxHeight: 130,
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
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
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
