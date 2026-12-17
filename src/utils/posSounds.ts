import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

export type PosSoundKind =
  | 'TAP'
  | 'PAYMENT_SUCCESS'
  | 'KITCHEN_READY'
  | 'SENT'
  | 'NEW_KDS_TICKET';

const SOUND_SOURCES: Readonly<Record<PosSoundKind, number>> = {
  TAP: require('../../assets/sounds/tap.wav'),
  SENT: require('../../assets/sounds/sent.wav'),
  KITCHEN_READY: require('../../assets/sounds/ready.wav'),
  PAYMENT_SUCCESS: require('../../assets/sounds/payment.wav'),
  NEW_KDS_TICKET: require('../../assets/sounds/kds_new.wav'),
};

let sharedAudioCtx: AudioContext | null = null;
let audioModeConfigured = false;
const nativePlayerCache = new Map<PosSoundKind, AudioPlayer>();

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

function playNativeSound(kind: PosSoundKind): void {
  if (!audioModeConfigured) {
    audioModeConfigured = true;
    void setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    }).catch(() => {});
  }

  let player = nativePlayerCache.get(kind);
  if (!player) {
    player = createAudioPlayer(SOUND_SOURCES[kind]);
    player.volume = kind === 'TAP' ? 0.5 : 0.9;
    nativePlayerCache.set(kind, player);
  }

  void player
    .seekTo(0)
    .then(() => {
      player.play();
    })
    .catch(() => {
      try {
        player.play();
      } catch {
        // Ignore audio playback errors
      }
    });
}

/**
 * Plays subtle POS & KDS feedback sounds when enabled:
 * - On Web: synthesizes tones via Web Audio API.
 * - On Android / iOS (Expo Go & native APK/IPA): plays bundled WAV assets via `expo-audio`.
 */
export function playPosSound(kind: PosSoundKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    if (Platform.OS !== 'web') {
      playNativeSound(kind);
      return;
    }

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
    if (kind === 'NEW_KDS_TICKET') {
      playTone(ctx, 880, 0, 0.12, 0.09, 'sine');
      playTone(ctx, 1174.66, 0.1, 0.18, 0.09, 'sine');
      return;
    }
    if (kind === 'PAYMENT_SUCCESS') {
      playTone(ctx, 587.33, 0, 0.09, 0.08, 'sine');
      playTone(ctx, 880, 0.085, 0.18, 0.09, 'sine');
      return;
    }
    if (kind === 'KITCHEN_READY') {
      playTone(ctx, 783.99, 0, 0.11, 0.08, 'sine');
      playTone(ctx, 1046.5, 0.12, 0.18, 0.08, 'sine');
    }
  } catch {
    // Audio feedback is strictly best-effort and must never interrupt checkout or kitchen flow
  }
}
