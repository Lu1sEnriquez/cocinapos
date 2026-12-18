export type ThermalLogoMode = 'THRESHOLD' | 'DITHER';
export type ThermalLogoSize = 'SM' | 'MD' | 'LG';

export interface ThermalLogoRaster {
  /** Pixel width (always a multiple of 8, <= 384 so it fits both 58mm and 80mm paper). */
  width: number;
  /** Pixel height (<= 280 to avoid wasting paper). */
  height: number;
  /** Packed 1-bit-per-pixel raster bytes (MSB first, 1 = black dot, 0 = white), Base64 encoded. */
  dataBase64: string;
}

export interface ThermalLogoOptions {
  mode: ThermalLogoMode;
  /** Cutoff 60..220. Higher values darken more gray pixels into black dots. */
  threshold: number;
  /** Inverts luminance before binarizing (useful for light logos on dark backgrounds). */
  invert: boolean;
  size: ThermalLogoSize;
}

export type ThermalLogoWarningCode =
  | 'LOW_RESOLUTION'
  | 'TOO_DARK'
  | 'TOO_LIGHT'
  | 'TALL_ASPECT'
  | 'HAD_TRANSPARENCY';

export interface ThermalLogoWarning {
  code: ThermalLogoWarningCode;
  level: 'warning' | 'info';
  message: string;
}

export interface ThermalLogoConversionResult {
  raster: ThermalLogoRaster;
  /** 1-bit monochrome RGBA buffer (each pixel is either 0x000000FF or 0xFFFFFFFF) for PNG preview encoding. */
  previewRgba: Uint8Array;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  /** Fraction of black pixels (0..1). */
  inkCoverage: number;
  hadTransparency: boolean;
  warnings: ThermalLogoWarning[];
}

export const DEFAULT_THERMAL_LOGO_OPTIONS: ThermalLogoOptions = {
  mode: 'THRESHOLD',
  threshold: 145,
  invert: false,
  size: 'MD',
};

const MAX_HEIGHT_DOTS = 280;

const SIZE_WIDTH_DOTS: Readonly<Record<ThermalLogoSize, number>> = {
  SM: 184,
  MD: 264,
  LG: 352,
};

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function clampThermalThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_THERMAL_LOGO_OPTIONS.threshold;
  return Math.max(60, Math.min(220, Math.round(value)));
}

export function getThermalTargetWidthDots(size: ThermalLogoSize): number {
  return SIZE_WIDTH_DOTS[size] ?? SIZE_WIDTH_DOTS.MD;
}

export function encodeBytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triplet >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triplet >> 12) & 0x3f];
    out += hasB1 ? BASE64_ALPHABET[(triplet >> 6) & 0x3f] : '=';
    out += hasB2 ? BASE64_ALPHABET[triplet & 0x3f] : '=';
  }
  return out;
}

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128);
  table.fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

export function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const byteLength = Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
  const out = new Uint8Array(byteLength);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = clean.charCodeAt(i + 2);
    const c3 = clean.charCodeAt(i + 3);

    const v0 = c0 < 128 ? BASE64_LOOKUP[c0] : -1;
    const v1 = c1 < 128 ? BASE64_LOOKUP[c1] : -1;
    const v2 = c2 < 128 && clean[i + 2] !== '=' ? BASE64_LOOKUP[c2] : 0;
    const v3 = c3 < 128 && clean[i + 3] !== '=' ? BASE64_LOOKUP[c3] : 0;

    if (v0 < 0 || v1 < 0) break;

    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outIdx < byteLength) out[outIdx++] = (triplet >> 16) & 0xff;
    if (outIdx < byteLength) out[outIdx++] = (triplet >> 8) & 0xff;
    if (outIdx < byteLength) out[outIdx++] = triplet & 0xff;
  }

  return out;
}

/**
 * Converts an RGBA image buffer into a 1-bit monochrome raster suitable for ESC/POS `GS v 0`,
 * compositing transparency onto solid white, resizing proportionally to fit thermal paper,
 * and returning quality/ink-coverage diagnostics.
 */
export function convertRgbaToThermalLogo(input: {
  rgba: Uint8Array;
  sourceWidth: number;
  sourceHeight: number;
  options: ThermalLogoOptions;
}): ThermalLogoConversionResult {
  const { rgba, sourceWidth, sourceHeight, options } = input;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Dimensiones de imagen inválidas.');
  }

  const threshold = clampThermalThreshold(options.threshold);
  const maxWidthDots = getThermalTargetWidthDots(options.size);

  // Fit within maxWidthDots x MAX_HEIGHT_DOTS without upscaling tiny images beyond 1.5x
  const maxScaleW = maxWidthDots / sourceWidth;
  const maxScaleH = MAX_HEIGHT_DOTS / sourceHeight;
  const scale = Math.min(maxScaleW, maxScaleH, 1.5);

  const rawTargetW = Math.max(8, Math.round(sourceWidth * scale));
  // ESC/POS raster width must be a multiple of 8 pixels (1 byte per 8 horizontal dots)
  const width = Math.max(8, Math.min(384, Math.ceil(rawTargetW / 8) * 8));
  const height = Math.max(8, Math.min(MAX_HEIGHT_DOTS, Math.round(sourceHeight * scale)));
  const contentOffsetX = Math.floor((width - Math.min(rawTargetW, width)) / 2);
  const contentWidth = Math.min(rawTargetW, width);

  const gray = new Float32Array(width * height);
  gray.fill(255); // Pad any alignment margin with crisp white

  let hadTransparency = false;

  // Area-average sampling keeps thin lines and text sharper when downscaling large logos
  for (let y = 0; y < height; y += 1) {
    const srcY0 = (y * sourceHeight) / height;
    const srcY1 = ((y + 1) * sourceHeight) / height;
    const iy0 = Math.max(0, Math.floor(srcY0));
    const iy1 = Math.min(sourceHeight - 1, Math.max(iy0, Math.floor(srcY1 - 0.0001)));

    for (let x = 0; x < contentWidth; x += 1) {
      const srcX0 = (x * sourceWidth) / contentWidth;
      const srcX1 = ((x + 1) * sourceWidth) / contentWidth;
      const ix0 = Math.max(0, Math.floor(srcX0));
      const ix1 = Math.min(sourceWidth - 1, Math.max(ix0, Math.floor(srcX1 - 0.0001)));

      let lumSum = 0;
      let count = 0;

      for (let sy = iy0; sy <= iy1; sy += 1) {
        const rowOffset = sy * sourceWidth;
        for (let sx = ix0; sx <= ix1; sx += 1) {
          const p = (rowOffset + sx) * 4;
          const aByte = rgba[p + 3] ?? 255;
          if (aByte < 250) hadTransparency = true;
          const alpha = aByte / 255;
          // Composite onto solid white so transparent PNG backgrounds stay paper-white
          const r = (rgba[p] ?? 255) * alpha + 255 * (1 - alpha);
          const g = (rgba[p + 1] ?? 255) * alpha + 255 * (1 - alpha);
          const b = (rgba[p + 2] ?? 255) * alpha + 255 * (1 - alpha);
          lumSum += 0.299 * r + 0.587 * g + 0.114 * b;
          count += 1;
        }
      }

      let lum = count > 0 ? lumSum / count : 255;
      if (options.invert) {
        lum = 255 - lum;
      }
      gray[y * width + (contentOffsetX + x)] = lum;
    }
  }

  const widthBytes = width / 8;
  const packed = new Uint8Array(widthBytes * height);
  const previewRgba = new Uint8Array(width * height * 4);
  let blackPixels = 0;

  if (options.mode === 'DITHER') {
    // Floyd-Steinberg error diffusion for photos and smooth gradients
    for (let y = 0; y < height; y += 1) {
      const rowStart = y * width;
      for (let x = 0; x < width; x += 1) {
        const idx = rowStart + x;
        const oldVal = gray[idx];
        const isBlack = oldVal < threshold;
        const newVal = isBlack ? 0 : 255;
        const err = oldVal - newVal;

        if (isBlack) {
          blackPixels += 1;
          packed[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
          const p = idx * 4;
          previewRgba[p] = 17;
          previewRgba[p + 1] = 17;
          previewRgba[p + 2] = 17;
          previewRgba[p + 3] = 255;
        } else {
          const p = idx * 4;
          previewRgba[p] = 255;
          previewRgba[p + 1] = 255;
          previewRgba[p + 2] = 255;
          previewRgba[p + 3] = 255;
        }

        if (x + 1 < width) gray[idx + 1] += (err * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) gray[idx + width - 1] += (err * 3) / 16;
          gray[idx + width] += (err * 5) / 16;
          if (x + 1 < width) gray[idx + width + 1] += err / 16;
        }
      }
    }
  } else {
    // Crisp threshold binarization for vector logos and typography
    for (let y = 0; y < height; y += 1) {
      const rowStart = y * width;
      for (let x = 0; x < width; x += 1) {
        const idx = rowStart + x;
        const isBlack = gray[idx] < threshold;
        const p = idx * 4;
        if (isBlack) {
          blackPixels += 1;
          packed[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
          previewRgba[p] = 17;
          previewRgba[p + 1] = 17;
          previewRgba[p + 2] = 17;
          previewRgba[p + 3] = 255;
        } else {
          previewRgba[p] = 255;
          previewRgba[p + 1] = 255;
          previewRgba[p + 2] = 255;
          previewRgba[p + 3] = 255;
        }
      }
    }
  }

  const totalPixels = width * height;
  const inkCoverage = totalPixels > 0 ? blackPixels / totalPixels : 0;
  const inkPct = Math.round(inkCoverage * 100);
  const warnings: ThermalLogoWarning[] = [];

  if (sourceWidth < 180 || sourceHeight < 80) {
    warnings.push({
      code: 'LOW_RESOLUTION',
      level: 'warning',
      message: `Resolución baja (${sourceWidth}×${sourceHeight} px). Puede verse pixelado en papel; usa un logo más grande.`,
    });
  }
  if (inkCoverage > 0.62) {
    warnings.push({
      code: 'TOO_DARK',
      level: 'warning',
      message: `Demasiado negro (${inkPct}%). Puede empastarse o verse manchado en la tiquetera; baja la oscuridad, activa "Invertir" o prueba "Foto / Degradado".`,
    });
  } else if (inkCoverage < 0.02) {
    warnings.push({
      code: 'TOO_LIGHT',
      level: 'warning',
      message: `Casi en blanco (${inkPct}%). Sube la oscuridad o activa "Invertir" si tu logo es claro sobre fondo oscuro.`,
    });
  }
  if (sourceHeight > sourceWidth * 1.4) {
    warnings.push({
      code: 'TALL_ASPECT',
      level: 'info',
      message: 'Imagen muy vertical. Un logo cuadrado u horizontal luce mejor y ahorra papel.',
    });
  }
  if (hadTransparency) {
    warnings.push({
      code: 'HAD_TRANSPARENCY',
      level: 'info',
      message: 'Fondo transparente rellenado en blanco automáticamente para evitar bordes negros.',
    });
  }

  return {
    raster: {
      width,
      height,
      dataBase64: encodeBytesToBase64(packed),
    },
    previewRgba,
    width,
    height,
    sourceWidth,
    sourceHeight,
    inkCoverage,
    hadTransparency,
    warnings,
  };
}
