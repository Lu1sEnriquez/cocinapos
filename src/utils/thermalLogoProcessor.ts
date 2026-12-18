import jpeg from 'jpeg-js';
import { Platform } from 'react-native';
import UPNG from 'upng-js';
import {
  convertRgbaToThermalLogo,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  type ThermalLogoOptions,
  type ThermalLogoRaster,
  type ThermalLogoWarning,
} from '@/domain/printing/thermalLogo';

export interface ProcessedThermalLogo {
  raster: ThermalLogoRaster;
  previewDataUri: string;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  inkCoverage: number;
  hadTransparency: boolean;
  warnings: ThermalLogoWarning[];
}

interface DecodedRgbaImage {
  rgba: Uint8Array;
  width: number;
  height: number;
}

function isPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function isJpegSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function parseDataUriBytes(dataUri: string): Uint8Array | null {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUri.slice(0, commaIdx).toLowerCase();
  const payload = dataUri.slice(commaIdx + 1);
  if (!header.includes(';base64')) return null;
  return decodeBase64ToBytes(payload);
}

async function loadUriAsBytes(uri: string): Promise<Uint8Array> {
  if (uri.startsWith('data:')) {
    const parsed = parseDataUriBytes(uri);
    if (!parsed) {
      throw new Error('La imagen seleccionada no tiene un formato base64 válido.');
    }
    return parsed;
  }
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error('No se pudo leer el archivo de imagen seleccionado.');
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

async function decodeImageOnWeb(uri: string): Promise<DecodedRgbaImage> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        reject(new Error('No se pudieron leer las dimensiones de la imagen.'));
        return;
      }
      // Cap very large images before reading ImageData so conversion stays fast in browser
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const canvasW = Math.max(1, Math.round(width * scale));
      const canvasH = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No se pudo inicializar el lienzo de vista previa.'));
        return;
      }
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.drawImage(img, 0, 0, canvasW, canvasH);
      const imageData = ctx.getImageData(0, 0, canvasW, canvasH);
      resolve({
        rgba: new Uint8Array(
          imageData.data.buffer,
          imageData.data.byteOffset,
          imageData.data.byteLength
        ),
        width: canvasW,
        height: canvasH,
      });
    };
    img.onerror = () => {
      reject(new Error('No se pudo cargar la imagen. Prueba con otro archivo PNG o JPG.'));
    };
    img.src = uri;
  });
}

async function decodeImageOnNative(uri: string): Promise<DecodedRgbaImage> {
  const bytes = await loadUriAsBytes(uri);
  if (isPngSignature(bytes)) {
    const decoded = UPNG.decode(bytes);
    const frames = UPNG.toRGBA8(decoded);
    const first = frames[0];
    if (!first) {
      throw new Error('El archivo PNG no contiene píxeles válidos.');
    }
    return {
      rgba: new Uint8Array(first),
      width: decoded.width,
      height: decoded.height,
    };
  }
  if (isJpegSignature(bytes)) {
    const decoded = jpeg.decode(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      tolerantDecoding: true,
      maxMemoryUsageInMB: 64,
    });
    return {
      rgba: decoded.data,
      width: decoded.width,
      height: decoded.height,
    };
  }
  throw new Error(
    'Formato no compatible en móvil para vista previa térmica. Usa una imagen PNG o JPG.'
  );
}

function encodePreviewPngDataUri(
  previewRgba: Uint8Array,
  width: number,
  height: number
): string {
  const pngBuffer = UPNG.encode([previewRgba.buffer], width, height, 2);
  return `data:image/png;base64,${encodeBytesToBase64(new Uint8Array(pngBuffer))}`;
}

/**
 * Decodes an image URI (data URI or file/http URI), converts it to a 1-bit monochrome
 * thermal bitmap with transparency composited on white, and produces both the ESC/POS
 * `GS v 0` raster payload and an exact 1-bit PNG preview data URI.
 */
export async function processThermalLogoImage(
  sourceUri: string,
  options: ThermalLogoOptions
): Promise<ProcessedThermalLogo> {
  const decoded =
    Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined'
      ? await decodeImageOnWeb(sourceUri)
      : await decodeImageOnNative(sourceUri);

  const converted = convertRgbaToThermalLogo({
    rgba: decoded.rgba,
    sourceWidth: decoded.width,
    sourceHeight: decoded.height,
    options,
  });

  const previewDataUri = encodePreviewPngDataUri(
    converted.previewRgba,
    converted.width,
    converted.height
  );

  return {
    raster: converted.raster,
    previewDataUri,
    width: converted.width,
    height: converted.height,
    sourceWidth: converted.sourceWidth,
    sourceHeight: converted.sourceHeight,
    inkCoverage: converted.inkCoverage,
    hadTransparency: converted.hadTransparency,
    warnings: converted.warnings,
  };
}
