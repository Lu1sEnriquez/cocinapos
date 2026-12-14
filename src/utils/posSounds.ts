import { Platform } from 'react-native';

export type PosSoundKind = 'TAP' | 'PAYMENT_SUCCESS' | 'KITCHEN_READY' | 'SENT';

let sharedAudioCtx: AudioContext | null = null;

function getWebAudioContext(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

/**
 * Plays subtle, non-intrusive POS feedback sounds when enabled.
 * Uses Web Audio API on web (zero audio asset downloads) and safely no-ops elsewhere.
 */
export function playPosSound(kind: PosSoundKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getWebAudioContext();
    if (!ctx) return;

    if (kind === 'TAP') {
      playTone(ctx, 680, 0, 0.045, 0.05, 'triangle');
      return;
    }
    if (kind === 'SENT') {
      playTone(ctx, 523.25, 0, 0.08, 0.06, 'sine');
      playTone(ctx, 659.25, 0.07, 0.1, 0.07, 'sine');
      return;
    }
    if (kind === 'PAYMENT_SUCCESS') {
      playTone(ctx, 587.33, 0, 0.09, 0.08, 'sine'); // D5
      playTone(ctx, 880, 0.085, 0.18, 0.09, 'sine'); // A5
      return;
    }
    if (kind === 'KITCHEN_READY') {
      playTone(ctx, 783.99, 0, 0.11, 0.08, 'sine');
      playTone(ctx, 1046.5, 0.12, 0.18, 0.08, 'sine');
    }
  } catch {
    // Audio feedback is strictly best-effort and must never interrupt checkout
  }
}
