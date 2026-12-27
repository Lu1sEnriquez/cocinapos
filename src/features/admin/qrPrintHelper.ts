import { Platform } from 'react-native';
import type { OnlineMenuQrStyle } from '@/domain/online-menu/onlineMenu';
import { buildStyledQrSvgMarkup } from './StyledQrCode';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintableQrCardItem {
  label: string | null;
  url: string;
}

/**
 * Opens a clean print dialog containing styled table QR plaques (1 card or a sheet of all tables).
 * Each plaque uses standalone inline vector SVG so prints stay razor-sharp at any DPI.
 */
export function printQrPlaquesOnWeb(params: {
  cards: readonly PrintableQrCardItem[];
  storeName: string;
  logoUrl?: string | null;
  style: OnlineMenuQrStyle;
}): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const win = window.open('', '_blank', 'width=860,height=780');
  if (!win) return false;

  const { cards, storeName, logoUrl, style } = params;
  const isSingle = cards.length === 1;
  const qrSize = isSingle ? 260 : 180;
  const effectiveLogo = style.showLogo ? (logoUrl ?? null) : null;

  const cardsHtml = cards
    .map((card) => {
      const svg =
        buildStyledQrSvgMarkup({
          value: card.url,
          size: qrSize,
          dotStyle: style.dotStyle,
          eyeStyle: style.eyeStyle,
          errorCorrectionLevel: style.errorCorrectionLevel,
          fgColor: style.fgColor,
          bgColor: style.bgColor,
          logoUrl: effectiveLogo,
          quietZone: 2,
        }) ?? '';

      return `
      <div class="plaque">
        <div class="accent" style="background:${escapeHtml(style.fgColor)}"></div>
        <div class="store">${escapeHtml(storeName)}</div>
        ${
          style.showTableBadge && card.label
            ? `<div class="badge" style="color:${escapeHtml(style.fgColor)};border-color:${escapeHtml(style.fgColor)}33;background:${escapeHtml(style.fgColor)}12">${escapeHtml(card.label)}</div>`
            : ''
        }
        <div class="title">${escapeHtml(style.cardTitle || 'Escanea nuestro menú')}</div>
        <div class="qr-box" style="background:${escapeHtml(style.bgColor)}">${svg}</div>
        ${
          style.cardSubtitle
            ? `<div class="sub">${escapeHtml(style.cardSubtitle)}</div>`
            : ''
        }
        <div class="url">${escapeHtml(card.url.replace(/^https?:\/\//i, ''))}</div>
      </div>`;
    })
    .join('');

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Tarjetas QR — ${escapeHtml(storeName)}</title>
  <style>
    @page { margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 18px;
      background: #f8fafc;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    }
    .grid {
      display: grid;
      grid-template-columns: ${isSingle ? 'minmax(280px, 380px)' : 'repeat(2, minmax(240px, 1fr))'};
      gap: 18px;
      justify-content: center;
    }
    .plaque {
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 18px;
      overflow: hidden;
      padding: 0 20px 20px 20px;
      text-align: center;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .accent {
      height: 10px;
      margin: 0 -20px 14px -20px;
    }
    .store {
      font-size: 13px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #475569;
      margin-bottom: 6px;
    }
    .badge {
      display: inline-block;
      border: 1.5px solid;
      border-radius: 999px;
      padding: 4px 14px;
      font-size: ${isSingle ? '18px' : '15px'};
      font-weight: 800;
      margin-bottom: 8px;
    }
    .title {
      font-size: ${isSingle ? '22px' : '17px'};
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 12px;
    }
    .qr-box {
      display: inline-flex;
      padding: 12px;
      border-radius: 14px;
      border: 1px solid #e2e8f0;
    }
    .qr-box svg {
      display: block;
      max-width: 100%;
      height: auto;
    }
    .sub {
      margin-top: 12px;
      font-size: 13px;
      font-weight: 600;
      color: #334155;
    }
    .url {
      margin-top: 6px;
      font-size: 10.5px;
      color: #64748b;
      word-break: break-all;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}

/**
 * Triggers a vector SVG download on Web for placing the QR in Canva, Illustrator, or laser engravers.
 */
export function downloadQrSvgOnWeb(params: {
  fileName: string;
  url: string;
  logoUrl?: string | null;
  style: OnlineMenuQrStyle;
}): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const svg = buildStyledQrSvgMarkup({
    value: params.url,
    size: 512,
    dotStyle: params.style.dotStyle,
    eyeStyle: params.style.eyeStyle,
    errorCorrectionLevel: params.style.errorCorrectionLevel,
    fgColor: params.style.fgColor,
    bgColor: params.style.bgColor,
    logoUrl: params.style.showLogo ? (params.logoUrl ?? null) : null,
    quietZone: 2,
  });
  if (!svg) return false;
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = params.fileName.endsWith('.svg')
    ? params.fileName
    : `${params.fileName}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return true;
}
