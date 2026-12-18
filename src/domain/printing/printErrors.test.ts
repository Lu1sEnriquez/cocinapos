import { describe, expect, it } from 'vitest';
import { formatFriendlyPrintError } from './printErrors';

describe('formatFriendlyPrintError', () => {
  it('maps network fetch failures to calm Wi-Fi guidance', () => {
    const res = formatFriendlyPrintError('TypeError: Network request failed', 'Caja 1');
    expect(res.title).toContain('No se encontró');
    expect(res.message).toContain('Caja 1');
    expect(res.hint).toMatch(/Wi-Fi/i);
    expect(res.technicalDetail).toBe('TypeError: Network request failed');
  });

  it('maps ECONNREFUSED and timeout errors', () => {
    const refused = formatFriendlyPrintError('connect ECONNREFUSED 192.168.1.50:9100');
    expect(refused.title).toMatch(/rechazó/i);
    expect(refused.hint).toContain('9100');

    const timeout = formatFriendlyPrintError('Socket ETIMEDOUT after 4000ms');
    expect(timeout.title).toMatch(/tardó/i);
  });

  it('maps Bluetooth and Expo Go errors', () => {
    const bt = formatFriendlyPrintError('Bluetooth RFCOMM socket closed');
    expect(bt.title).toMatch(/Bluetooth/i);

    const apk = formatFriendlyPrintError(
      'Impresión Bluetooth directa requiere compilar el APK nativo (Play Store / EAS).'
    );
    expect(apk.title).toMatch(/no disponible/i);
  });

  it('keeps clean Spanish messages as-is and hides duplicate technical detail', () => {
    const res = formatFriendlyPrintError('La tapa de papel está abierta.');
    expect(res.message).toBe('La tapa de papel está abierta.');
    expect(res.technicalDetail).toBeNull();
  });
});
