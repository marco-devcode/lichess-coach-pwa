// Zero-dependency Web Audio API chess sound synthesizer (iOS Safari safe)

let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

function getContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function tone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delayMs = 0
): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationMs / 1000 + 0.02);
  } catch {
    // Ignore audio errors when context is locked
  }
}

export function playMoveSound(san?: string): void {
  if (!san) {
    tone(260, 55, 'triangle', 0.07);
    return;
  }
  if (san.includes('#')) {
    tone(523.25, 110, 'triangle', 0.09, 0);
    tone(659.25, 140, 'triangle', 0.09, 90);
    tone(783.99, 220, 'triangle', 0.1, 180);
    return;
  }
  if (san.includes('+')) {
    tone(480, 90, 'sawtooth', 0.05, 0);
    tone(620, 110, 'triangle', 0.07, 45);
    return;
  }
  if (san === 'O-O' || san === 'O-O-O') {
    tone(280, 55, 'triangle', 0.07, 0);
    tone(360, 65, 'triangle', 0.07, 65);
    return;
  }
  if (san.includes('x')) {
    tone(190, 75, 'square', 0.06, 0);
    tone(140, 60, 'triangle', 0.05, 25);
    return;
  }
  tone(260, 55, 'triangle', 0.07);
}

export function playBrilliantSound(): void {
  tone(587.33, 90, 'sine', 0.08, 0);
  tone(880, 160, 'sine', 0.09, 75);
}

export function playErrorSound(): void {
  tone(175, 120, 'sawtooth', 0.06, 0);
  tone(140, 140, 'sawtooth', 0.05, 90);
}

export function playGameEndSound(): void {
  tone(440, 100, 'triangle', 0.08, 0);
  tone(554.37, 160, 'triangle', 0.08, 90);
}
