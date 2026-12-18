import { describe, expect, it } from 'vitest';
import { decodeBase64ToBytes } from '../domain/printing/thermalLogo';
import {
  decodePngOrJpegBytes,
  encodeRgbaToLosslessPngDataUri,
} from './thermalLogoCodec';

describe('thermalLogoCodec', () => {
  it('encodes 1-bit B/W RGBA losslessly without collapsing to solid gray', () => {
    const width = 32;
    const height = 16;
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      // 15% black pixels, 85% white pixels (same ratio that triggered UPNG cnum=2 gray bug)
      const isBlack = i < Math.floor(width * height * 0.15);
      const p = i * 4;
      rgba[p] = isBlack ? 0 : 255;
      rgba[p + 1] = isBlack ? 0 : 255;
      rgba[p + 2] = isBlack ? 0 : 255;
      rgba[p + 3] = 255;
    }

    const dataUri = encodeRgbaToLosslessPngDataUri(rgba, width, height);
    expect(dataUri.startsWith('data:image/png;base64,')).toBe(true);

    const pngBytes = decodeBase64ToBytes(dataUri.slice('data:image/png;base64,'.length));
    const decoded = decodePngOrJpegBytes(pngBytes);

    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);

    let blackCount = 0;
    let whiteCount = 0;
    for (let i = 0; i < width * height; i += 1) {
      const p = i * 4;
      expect(decoded.rgba[p]).toBe(rgba[p]);
      expect(decoded.rgba[p + 1]).toBe(rgba[p + 1]);
      expect(decoded.rgba[p + 2]).toBe(rgba[p + 2]);
      if (decoded.rgba[p] === 0) blackCount += 1;
      if (decoded.rgba[p] === 255) whiteCount += 1;
    }
    expect(blackCount).toBe(Math.floor(width * height * 0.15));
    expect(whiteCount).toBe(width * height - blackCount);
  });

  it('reports a clear error for unsupported WEBP headers', () => {
    const fakeWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    expect(() => decodePngOrJpegBytes(fakeWebp)).toThrow(/WEBP/i);
  });
});
