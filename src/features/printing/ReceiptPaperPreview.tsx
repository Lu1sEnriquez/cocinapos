import { Image } from 'expo-image';
import { useMemo } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PersistedOrderRecord } from '@/data/repository';
import {
  buildThermalTicketLines,
  extractThermalReceiptData,
  type ThermalPaperWidth,
  type ThermalTicketKind,
  type ThermalTicketPaymentInfo,
} from '@/domain/printing/escpos';
import { StyledQrCode } from '@/features/admin/StyledQrCode';
import type { StoreProfile } from '@/store/usePosStore';
import { formatCurrencyCents } from '@/utils/format';

interface ReceiptPaperPreviewProps {
  kind: ThermalTicketKind;
  paperWidth: ThermalPaperWidth;
  order: PersistedOrderRecord;
  store: StoreProfile;
  diningOptionName?: string;
  payment?: ThermalTicketPaymentInfo | null;
  employeeName?: string | null;
  deviceName?: string | null;
  logoCacheKey?: string;
  showCutLine?: boolean;
  qrUrl?: string | null;
  qrLabel?: string | null;
}

/**
 * Shared thermal paper preview used across Receipt settings, Printers setup, and Print modal.
 * - `KITCHEN` keeps high-contrast monospace so cooks can scan seats and allergies fast.
 * - `RECEIPT` / `PREBILL` use a clean, airy sans-serif layout with thin dotted dividers.
 */
export function ReceiptPaperPreview({
  kind,
  paperWidth,
  order,
  store,
  diningOptionName,
  payment = null,
  employeeName = null,
  deviceName = null,
  logoCacheKey,
  showCutLine = false,
  qrUrl = null,
  qrLabel = null,
}: ReceiptPaperPreviewProps) {
  const { width: viewportWidth } = useWindowDimensions();
  const is58 = paperWidth === 58;
  const rollWidth = is58
    ? Math.min(256, Math.max(220, viewportWidth - 64))
    : Math.min(340, Math.max(260, viewportWidth - 64));

  const kitchenLines = useMemo(() => {
    if (kind !== 'KITCHEN') return [];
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
  }, [
    kind,
    paperWidth,
    order,
    store,
    diningOptionName,
    payment,
    employeeName,
    deviceName,
  ]);

  const receipt = useMemo(() => {
    if (kind === 'KITCHEN') return null;
    return extractThermalReceiptData({
      kind,
      order,
      store,
      diningOptionName,
      payment,
      employeeName,
      deviceName,
    });
  }, [kind, order, store, diningOptionName, payment, employeeName, deviceName]);

  const logoUri =
    kind !== 'KITCHEN' && store.receiptShowLogo !== false
      ? (store.thermalLogoPreviewUri ?? store.thermalLogoSourceUrl ?? store.logoUrl)
      : null;

  const raster = store.thermalLogoRaster;
  const logoSizeStyle =
    raster && raster.width > 0 && raster.height > 0
      ? {
          width: Math.min(is58 ? 190 : 246, Math.round(raster.width * 0.52)),
          aspectRatio: raster.width / raster.height,
          height: undefined,
        }
      : null;

  return (
    <View style={[styles.paperRoll, { width: rollWidth }]}>
      {kind === 'KITCHEN' ? (
        <Text style={[styles.kitchenMono, is58 && styles.kitchenMono58]}>
          {kitchenLines.join('\n')}
        </Text>
      ) : receipt ? (
        <View style={styles.receiptBody}>
          {/* Logo */}
          {logoUri ? (
            <View style={styles.logoWrap}>
              <Image
                key={logoCacheKey ?? `logo-${logoUri.length}`}
                source={{ uri: logoUri }}
                style={[styles.logoImg, logoSizeStyle]}
                contentFit="contain"
                cachePolicy="none"
              />
            </View>
          ) : null}

          {/* Store Identity */}
          <View style={styles.centerBlock}>
            {receipt.organizationName ? (
              <Text style={[styles.orgName, is58 && styles.orgName58]}>
                {receipt.organizationName}
              </Text>
            ) : null}
            {receipt.storeName ? (
              <Text style={[styles.centerText, is58 && styles.text58]}>
                {receipt.storeName}
              </Text>
            ) : null}
          </View>

          {/* Address, phone, optional header */}
          {receipt.infoLines.length > 0 ? (
            <View style={[styles.centerBlock, styles.infoBlock]}>
              {receipt.infoLines.map((line, idx) => (
                <Text
                  key={`info-${idx}`}
                  style={[styles.centerText, is58 && styles.text58]}>
                  {line}
                </Text>
              ))}
            </View>
          ) : null}

          {receipt.kind === 'PREBILL' ? (
            <View style={styles.prebillWrap}>
              <Text style={styles.prebillText}>PRE-CUENTA (NO ES RECIBO)</Text>
            </View>
          ) : null}

          {/* Metadata rows */}
          <View style={styles.metaBlock}>
            <Text style={[styles.metaText, is58 && styles.text58]}>
              Recibo #: {receipt.receiptNumber}
            </Text>
            <Text style={[styles.metaText, is58 && styles.text58]}>
              Fecha: {receipt.dateStr}
            </Text>
            {receipt.employeeName ? (
              <Text style={[styles.metaText, is58 && styles.text58]}>
                Empleado: {receipt.employeeName}
              </Text>
            ) : null}
            {receipt.deviceName ? (
              <Text style={[styles.metaText, is58 && styles.text58]}>
                TPV: {receipt.deviceName}
              </Text>
            ) : null}
            {receipt.orderName ? (
              <Text style={[styles.metaText, is58 && styles.text58]}>
                Cuenta: {receipt.orderName}
              </Text>
            ) : null}
            {receipt.customerName ? (
              <Text style={[styles.metaText, is58 && styles.text58]}>
                Cliente: {receipt.customerName}
              </Text>
            ) : null}
          </View>

          <View style={styles.dottedDivider} />

          {/* Dining option */}
          {receipt.diningOptionName ? (
            <>
              <Text style={[styles.diningText, is58 && styles.text58]}>
                {receipt.diningOptionName}
              </Text>
              <View style={styles.dottedDivider} />
            </>
          ) : null}

          {/* Items (2 lines per item with breathing room) */}
          <View style={styles.itemsBlock}>
            {receipt.items.map((item) => (
              <View key={item.id} style={styles.itemGroup}>
                <View style={styles.itemTopRow}>
                  <Text style={[styles.itemName, is58 && styles.itemName58]}>
                    {item.label}
                  </Text>
                  <Text style={[styles.itemPrice, is58 && styles.itemName58]}>
                    {formatCurrencyCents(item.totalCents)}
                  </Text>
                </View>
                <Text style={[styles.itemSub, is58 && styles.itemSub58]}>
                  {item.quantity} x {formatCurrencyCents(item.unitPriceCents)}
                </Text>
                {item.modifiersText ? (
                  <Text style={[styles.itemSub, is58 && styles.itemSub58]}>
                    {item.modifiersText}
                  </Text>
                ) : null}
                {item.comboChildren.map((child) => (
                  <Text
                    key={child.id}
                    style={[styles.itemSub, is58 && styles.itemSub58]}>
                    {child.quantity}x {child.name}
                  </Text>
                ))}
                {item.discountCents > 0 ? (
                  <View style={styles.itemTopRow}>
                    <Text style={[styles.itemSub, is58 && styles.itemSub58]}>
                      Descuento
                    </Text>
                    <Text style={[styles.itemSub, is58 && styles.itemSub58]}>
                      -{formatCurrencyCents(item.discountCents)}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>

          <View style={styles.dottedDivider} />

          {/* Totals */}
          <View style={styles.totalsBlock}>
            {receipt.showSubtotal ? (
              <View style={styles.totalRow}>
                <Text style={[styles.metaText, is58 && styles.text58]}>Subtotal</Text>
                <Text style={[styles.metaText, is58 && styles.text58]}>
                  {formatCurrencyCents(receipt.subtotalCents)}
                </Text>
              </View>
            ) : null}
            {receipt.discountCents > 0 ? (
              <View style={styles.totalRow}>
                <Text style={[styles.metaText, is58 && styles.text58]}>Descuentos</Text>
                <Text style={[styles.metaText, is58 && styles.text58]}>
                  -{formatCurrencyCents(receipt.discountCents)}
                </Text>
              </View>
            ) : null}
            {receipt.taxCents > 0 ? (
              <View style={styles.totalRow}>
                <Text style={[styles.metaText, is58 && styles.text58]}>
                  Impuestos y cargos
                </Text>
                <Text style={[styles.metaText, is58 && styles.text58]}>
                  {formatCurrencyCents(receipt.taxCents)}
                </Text>
              </View>
            ) : null}
            {receipt.tipCents > 0 ? (
              <View style={styles.totalRow}>
                <Text style={[styles.metaText, is58 && styles.text58]}>Propina</Text>
                <Text style={[styles.metaText, is58 && styles.text58]}>
                  {formatCurrencyCents(receipt.tipCents)}
                </Text>
              </View>
            ) : null}
            <View style={[styles.totalRow, styles.grandTotalRow]}>
              <Text style={[styles.grandTotalText, is58 && styles.grandTotalText58]}>
                Total
              </Text>
              <Text style={[styles.grandTotalText, is58 && styles.grandTotalText58]}>
                {formatCurrencyCents(receipt.totalCents)}
              </Text>
            </View>
          </View>

          {/* Payment */}
          {receipt.kind === 'RECEIPT' && (receipt.payment || receipt.paidCents > 0) ? (
            <View style={styles.paymentBlock}>
              {receipt.payment ? (
                <>
                  <View style={styles.totalRow}>
                    <Text style={[styles.metaText, is58 && styles.text58]}>
                      {receipt.payment.methodName}
                    </Text>
                    <Text style={[styles.metaText, is58 && styles.text58]}>
                      {formatCurrencyCents(receipt.payment.tenderedCents)}
                    </Text>
                  </View>
                  {receipt.payment.changeCents > 0 ? (
                    <View style={styles.totalRow}>
                      <Text style={[styles.metaText, is58 && styles.text58]}>Cambio</Text>
                      <Text style={[styles.metaText, is58 && styles.text58]}>
                        {formatCurrencyCents(receipt.payment.changeCents)}
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <View style={styles.totalRow}>
                  <Text style={[styles.metaText, is58 && styles.text58]}>Pagado</Text>
                  <Text style={[styles.metaText, is58 && styles.text58]}>
                    {formatCurrencyCents(receipt.paidCents)}
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          {/* Notes */}
          {receipt.orderNotes ? (
            <View style={styles.footerBlock}>
              <Text style={[styles.centerText, is58 && styles.text58]}>
                Nota: {receipt.orderNotes}
              </Text>
            </View>
          ) : null}

          {/* Footer */}
          {receipt.footerLines.length > 0 ? (
            <View style={styles.footerBlock}>
              {receipt.footerLines.map((line, idx) => (
                <Text
                  key={`foot-${idx}`}
                  style={[styles.centerText, is58 && styles.text58]}>
                  {line}
                </Text>
              ))}
            </View>
          ) : null}

          {/* Online Menu & WhatsApp Order QR */}
          {qrUrl ? (
            <View style={styles.qrBlock}>
              <View style={styles.dottedDividerWide} />
              {qrLabel ? (
                <Text style={[styles.qrLabel, is58 && styles.text58]}>
                  {qrLabel}
                </Text>
              ) : null}
              <StyledQrCode
                value={qrUrl}
                size={is58 ? 108 : 132}
                dotStyle="SQUARE"
                eyeStyle="SQUARE"
                fgColor="#111827"
                bgColor="#FFFFFF"
                quietZone={2}
              />
              <Text style={styles.qrUrlHint} numberOfLines={2}>
                {qrUrl.replace(/^https?:\/\//i, '')}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {showCutLine ? (
        <View style={styles.cutLine}>
          <Text style={styles.cutLineText}>✂ · · · · corte · · · ·</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  paperRoll: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxWidth: '100%',
  },
  kitchenMono: {
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      default: 'monospace',
    }),
    fontSize: 12,
    lineHeight: 16,
    color: '#111827',
  },
  kitchenMono58: {
    fontSize: 10.5,
    lineHeight: 14.5,
  },
  receiptBody: {
    gap: 0,
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  logoImg: {
    width: 104,
    height: 58,
    maxHeight: 118,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 1.5,
  },
  infoBlock: {
    marginTop: 8,
  },
  orgName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  orgName58: {
    fontSize: 13,
  },
  centerText: {
    fontSize: 12,
    lineHeight: 16.5,
    color: '#1F2937',
    textAlign: 'center',
  },
  text58: {
    fontSize: 10.5,
    lineHeight: 14.5,
  },
  prebillWrap: {
    marginTop: 12,
    alignItems: 'center',
  },
  prebillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: '#374151',
  },
  metaBlock: {
    marginTop: 14,
    gap: 2,
  },
  metaText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#1F2937',
  },
  dottedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dotted',
    borderColor: '#94A3B8',
    marginVertical: 10,
  },
  diningText: {
    fontSize: 12,
    color: '#1F2937',
    paddingVertical: 1,
  },
  itemsBlock: {
    gap: 10,
    paddingVertical: 2,
  },
  itemGroup: {
    gap: 1,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    color: '#111827',
    lineHeight: 16.5,
  },
  itemPrice: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#111827',
    lineHeight: 16.5,
  },
  itemName58: {
    fontSize: 11,
    lineHeight: 14.5,
  },
  itemSub: {
    fontSize: 11,
    color: '#4B5563',
    lineHeight: 14.5,
  },
  itemSub58: {
    fontSize: 10,
    lineHeight: 13.5,
  },
  totalsBlock: {
    gap: 3,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  grandTotalRow: {
    marginTop: 3,
  },
  grandTotalText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#111827',
  },
  grandTotalText58: {
    fontSize: 13,
  },
  paymentBlock: {
    marginTop: 10,
    gap: 2,
  },
  footerBlock: {
    marginTop: 14,
    alignItems: 'center',
    gap: 1.5,
  },
  qrBlock: {
    marginTop: 12,
    alignItems: 'center',
    gap: 6,
  },
  dottedDividerWide: {
    alignSelf: 'stretch',
    borderBottomWidth: 1,
    borderStyle: 'dotted',
    borderColor: '#94A3B8',
    marginBottom: 4,
  },
  qrLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  qrUrlHint: {
    fontSize: 9.5,
    color: '#4B5563',
    textAlign: 'center',
  },
  cutLine: {
    marginTop: 16,
    paddingTop: 8,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: '#CBD5E1',
    alignItems: 'center',
  },
  cutLineText: {
    fontSize: 10,
    color: '#94A3B8',
    letterSpacing: 1,
  },
});
