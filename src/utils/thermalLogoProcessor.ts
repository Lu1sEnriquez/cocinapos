import { Platform } from 'react-native';
import {
  convertRgbaToThermalLogo,
  decodeBase64ToBytes,
  type ThermalLogoOptions,
  type ThermalLogoRaster,
  type ThermalLogoWarning,
} from '@/domain/printing/thermalLogo';
import {
  decodePngOrJpegBytes,
  encodeRgbaToLosslessPngDataUri,
  type DecodedRgbaImage,
} from '@/utils/thermalLogoCodec';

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
  return decodePngOrJpegBytes(bytes);
}

/**
 * Decodes an image URI (data URI or file/http URI), converts it to a 1-bit monochrome
 * thermal bitmap with transparency composited on white, and produces both the ESC/POS
 * `GS v 0` raster payload and an exact lossless PNG preview data URI.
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

  const previewDataUri = encodeRgbaToLosslessPngDataUri(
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
