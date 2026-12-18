import jpeg from 'jpeg-js';
import UPNG from 'upng-js';
import { encodeBytesToBase64 } from '../domain/printing/thermalLogo';

export interface DecodedRgbaImage {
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

function detectUnsupportedFormat(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'WEBP';
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'GIF';
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return 'HEIC/AVIF';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'BMP';
  }
  return null;
}

/**
 * Decodes PNG or JPEG bytes into an RGBA Uint8Array without relying on Node `Buffer`.
 */
export function decodePngOrJpegBytes(bytes: Uint8Array): DecodedRgbaImage {
  if (isPngSignature(bytes)) {
    const exactBytes =
      bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? bytes
        : bytes.slice();
    const decoded = UPNG.decode(exactBytes);
    const frames = UPNG.toRGBA8(decoded);
    const first = frames[0];
    if (!first || decoded.width <= 0 || decoded.height <= 0) {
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
    if (!decoded.data || decoded.width <= 0 || decoded.height <= 0) {
      throw new Error('El archivo JPG no contiene píxeles válidos.');
    }
    return {
      rgba: decoded.data,
      width: decoded.width,
      height: decoded.height,
    };
  }

  const unsupported = detectUnsupportedFormat(bytes);
  if (unsupported) {
    throw new Error(
      `El formato ${unsupported} no es compatible en móvil. Recorta la imagen al subirla o elige un archivo PNG o JPG.`
    );
  }
  throw new Error(
    'Formato de imagen no reconocido. Usa una imagen PNG o JPG.'
  );
}

/**
 * Encodes an RGBA buffer as a lossless 24/32-bit PNG data URI (`cnum = 0`, `forbidPlte = true`).
 * Using `cnum = 2` in `upng-js` triggers a quantizer bug that collapses B/W images into flat gray.
 */
export function encodeRgbaToLosslessPngDataUri(
  rgba: Uint8Array,
  width: number,
  height: number
): string {
  const exactBuffer =
    rgba.byteOffset === 0 && rgba.byteLength === rgba.buffer.byteLength
      ? rgba.buffer
      : rgba.slice().buffer;
  const pngBuffer = UPNG.encode([exactBuffer], width, height, 0, undefined, true);
  return `data:image/png;base64,${encodeBytesToBase64(new Uint8Array(pngBuffer))}`;
}
