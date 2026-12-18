import { describe, expect, it } from 'vitest';
import {
  convertRgbaToThermalLogo,
  decodeBase64ToBytes,
  DEFAULT_THERMAL_LOGO_OPTIONS,
  encodeBytesToBase64,
} from './thermalLogo';

function makeSolidRgba(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  a = 255
): Uint8Array {
  const buf = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const p = i * 4;
    buf[p] = r;
    buf[p + 1] = g;
    buf[p + 2] = b;
    buf[p + 3] = a;
  }
  return buf;
}

describe('thermalLogo', () => {
  it('round-trips arbitrary bytes via base64 helpers', () => {
    const input = new Uint8Array([0x00, 0x1d, 0x76, 0x30, 0x80, 0xff, 0x5a]);
    const encoded = encodeBytesToBase64(input);
    const decoded = decodeBase64ToBytes(encoded);
    expect(Array.from(decoded)).toEqual(Array.from(input));
  });

  it('composites transparent pixels onto white and reports HAD_TRANSPARENCY', () => {
    const rgba = makeSolidRgba(200, 100, 0, 0, 0, 0);
    const result = convertRgbaToThermalLogo({
      rgba,
      sourceWidth: 200,
      sourceHeight: 100,
      options: DEFAULT_THERMAL_LOGO_OPTIONS,
    });

    expect(result.hadTransparency).toBe(true);
    expect(result.inkCoverage).toBe(0);
    expect(result.warnings.some((w) => w.code === 'HAD_TRANSPARENCY')).toBe(true);
    expect(result.warnings.some((w) => w.code === 'TOO_LIGHT')).toBe(true);
    expect(result.width % 8).toBe(0);
  });

  it('flags solid black images as TOO_DARK and flips cleanly when inverted', () => {
    const rgba = makeSolidRgba(300, 120, 0, 0, 0, 255);
    const dark = convertRgbaToThermalLogo({
      rgba,
      sourceWidth: 300,
      sourceHeight: 120,
      options: { ...DEFAULT_THERMAL_LOGO_OPTIONS, invert: false },
    });
    expect(dark.inkCoverage).toBe(1);
    expect(dark.warnings.some((w) => w.code === 'TOO_DARK')).toBe(true);

    const inverted = convertRgbaToThermalLogo({
      rgba,
      sourceWidth: 300,
      sourceHeight: 120,
      options: { ...DEFAULT_THERMAL_LOGO_OPTIONS, invert: true },
    });
    expect(inverted.inkCoverage).toBe(0);
  });

  it('flags low resolution and tall vertical images', () => {
    const rgba = makeSolidRgba(60, 120, 128, 128, 128, 255);
    const result = convertRgbaToThermalLogo({
      rgba,
      sourceWidth: 60,
      sourceHeight: 120,
      options: { ...DEFAULT_THERMAL_LOGO_OPTIONS, mode: 'DITHER', threshold: 128 },
    });

    expect(result.warnings.some((w) => w.code === 'LOW_RESOLUTION')).toBe(true);
    expect(result.warnings.some((w) => w.code === 'TALL_ASPECT')).toBe(true);
    expect(result.width % 8).toBe(0);
    expect(result.raster.width).toBe(result.width);
    expect(result.raster.height).toBe(result.height);
    // Dithered mid-gray should have roughly 40%..60% ink coverage
    expect(result.inkCoverage).toBeGreaterThan(0.35);
    expect(result.inkCoverage).toBeLessThan(0.65);
  });

  it('caps large logos to 352px width in LG mode so they fit 58mm printers', () => {
    const rgba = makeSolidRgba(1200, 600, 20, 20, 20, 255);
    const result = convertRgbaToThermalLogo({
      rgba,
      sourceWidth: 1200,
      sourceHeight: 600,
      options: { ...DEFAULT_THERMAL_LOGO_OPTIONS, size: 'LG' },
    });

    expect(result.width).toBe(352);
    expect(result.height).toBe(176);
    const bytes = decodeBase64ToBytes(result.raster.dataBase64);
    expect(bytes.length).toBe((352 / 8) * 176);
  });
});
