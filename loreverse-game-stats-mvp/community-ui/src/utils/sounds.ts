// Lightweight Web Audio API sound effects inspired by desktop chat apps.
// Zero external audio assets required; fails silently if AudioContext is blocked.

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  duration: number,
  options?: {
    type?: OscillatorType;
    gain?: number;
    delay?: number;
    endFreq?: number;
  },
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + (options?.delay ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options?.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (options?.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(options.endFreq, now + duration);
  }

  const peak = options?.gain ?? 0.06;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playMessageSound(enabled: boolean) {
  if (!enabled) return;
  playTone(587.33, 0.09, { type: 'sine', gain: 0.045, endFreq: 784 });
}

export function playIncomingSound(enabled: boolean) {
  if (!enabled) return;
  playTone(523.25, 0.09, { type: 'triangle', gain: 0.045 });
  playTone(659.25, 0.13, { type: 'triangle', gain: 0.05, delay: 0.07 });
}

export function playMuteSound(muted: boolean, enabled: boolean) {
  if (!enabled) return;
  if (muted) {
    playTone(392, 0.08, { type: 'triangle', gain: 0.05, endFreq: 293.66 });
  } else {
    playTone(329.63, 0.08, { type: 'triangle', gain: 0.05, endFreq: 440 });
  }
}

export function playDeafenSound(deafened: boolean, enabled: boolean) {
  if (!enabled) return;
  if (deafened) {
    playTone(349.23, 0.08, { type: 'sine', gain: 0.055 });
    playTone(246.94, 0.12, { type: 'sine', gain: 0.05, delay: 0.06 });
  } else {
    playTone(261.63, 0.08, { type: 'sine', gain: 0.055 });
    playTone(392, 0.12, { type: 'sine', gain: 0.05, delay: 0.06 });
  }
}

export function playVoiceJoinSound(enabled: boolean) {
  if (!enabled) return;
  playTone(392, 0.1, { type: 'sine', gain: 0.055 });
  playTone(523.25, 0.12, { type: 'sine', gain: 0.055, delay: 0.08 });
  playTone(659.25, 0.16, { type: 'sine', gain: 0.06, delay: 0.16 });
}

export function playVoiceLeaveSound(enabled: boolean) {
  if (!enabled) return;
  playTone(493.88, 0.09, { type: 'sine', gain: 0.055 });
  playTone(349.23, 0.14, { type: 'sine', gain: 0.05, delay: 0.08 });
}

export type SoundboardKey = 'gg' | 'chime' | 'drum' | 'spark' | 'bonk' | 'horn';

export function playSoundboard(key: SoundboardKey, enabled: boolean) {
  if (!enabled) return;
  switch (key) {
    case 'gg':
      playTone(523.25, 0.1, { type: 'triangle', gain: 0.06 });
      playTone(659.25, 0.1, { type: 'triangle', gain: 0.06, delay: 0.08 });
      playTone(783.99, 0.22, { type: 'triangle', gain: 0.065, delay: 0.16 });
      break;
    case 'chime':
      playTone(880, 0.18, { type: 'sine', gain: 0.05 });
      playTone(1318.5, 0.28, { type: 'sine', gain: 0.045, delay: 0.09 });
      break;
    case 'drum':
      playTone(150, 0.14, { type: 'sine', gain: 0.09, endFreq: 48 });
      playTone(120, 0.18, { type: 'sine', gain: 0.08, delay: 0.14, endFreq: 42 });
      break;
    case 'spark':
      playTone(660, 0.07, { type: 'sine', gain: 0.045, endFreq: 990 });
      playTone(990, 0.09, { type: 'sine', gain: 0.045, delay: 0.06, endFreq: 1480 });
      break;
    case 'bonk':
      playTone(300, 0.12, { type: 'square', gain: 0.035, endFreq: 110 });
      break;
    case 'horn':
      playTone(440, 0.12, { type: 'sawtooth', gain: 0.03 });
      playTone(440, 0.12, { type: 'sawtooth', gain: 0.03, delay: 0.15 });
      playTone(554.37, 0.26, { type: 'sawtooth', gain: 0.035, delay: 0.3 });
      break;
  }
}
