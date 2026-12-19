// Sound effects, synthesised with the Web Audio API so there are no audio files to load or license.
// Every sound is a short recipe of tones and noise. Audio starts on the first tap or key press,
// because browsers block sound before the player interacts with the page.

export type Sfx =
  | 'start'
  | 'shoot'
  | 'collect-p'
  | 'collect-n'
  | 'collect-e'
  | 'hit'
  | 'wave'
  | 'over'
  | 'add-p'
  | 'add-n'
  | 'add-e'
  | 'remove'
  | 'ready'
  | 'discover'
  | 'craft'
  | 'level'
  | 'tap'
  | 'place'
  | 'bond'
  | 'break'
  | 'molecule'
  | 'deny'
  | 'toggle';

export const SOUND_KEY = 'atom-workshop-sound';

interface Tone {
  freq: number;
  /** Frequency to slide to by the end of the tone. */
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  delay?: number;
}
interface Noise {
  noise: true;
  dur: number;
  /** Low-pass filter cutoff in hertz. */
  cutoff: number;
  vol?: number;
  delay?: number;
}
type Part = Tone | Noise;

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

/** `pitch` scales every frequency, so repeated sounds can rise. */
export const RECIPES: Record<Sfx, Part[]> = {
  start: [
    { freq: 392, dur: 0.09, type: 'square', vol: 0.12 },
    { freq: 523, dur: 0.09, type: 'square', vol: 0.12, delay: 0.08 },
    { freq: 784, dur: 0.16, type: 'square', vol: 0.12, delay: 0.16 },
  ],
  shoot: [{ freq: 1400, to: 700, dur: 0.06, type: 'square', vol: 0.025 }],
  'collect-p': [{ freq: 660, to: 990, dur: 0.1, type: 'triangle', vol: 0.22 }],
  'collect-n': [{ freq: 440, to: 520, dur: 0.12, type: 'sine', vol: 0.28 }],
  'collect-e': [{ freq: 1320, to: 1980, dur: 0.07, type: 'triangle', vol: 0.18 }],
  hit: [
    { noise: true, dur: 0.3, cutoff: 900, vol: 0.5 },
    { freq: 160, to: 60, dur: 0.3, type: 'sawtooth', vol: 0.18 },
  ],
  wave: [
    { freq: C5, dur: 0.08, type: 'square', vol: 0.1 },
    { freq: E5, dur: 0.08, type: 'square', vol: 0.1, delay: 0.08 },
    { freq: G5, dur: 0.08, type: 'square', vol: 0.1, delay: 0.16 },
    { freq: C6, dur: 0.18, type: 'square', vol: 0.1, delay: 0.24 },
  ],
  over: [
    { freq: 523, to: 494, dur: 0.18, type: 'triangle', vol: 0.22 },
    { freq: 440, to: 415, dur: 0.18, type: 'triangle', vol: 0.22, delay: 0.2 },
    { freq: 349, to: 262, dur: 0.45, type: 'triangle', vol: 0.22, delay: 0.4 },
  ],
  'add-p': [{ freq: 520, to: 700, dur: 0.07, type: 'triangle', vol: 0.22 }],
  'add-n': [{ freq: 330, to: 380, dur: 0.08, type: 'sine', vol: 0.3 }],
  'add-e': [{ freq: 1100, to: 1500, dur: 0.05, type: 'triangle', vol: 0.16 }],
  remove: [{ freq: 600, to: 300, dur: 0.08, type: 'triangle', vol: 0.18 }],
  ready: [
    { freq: E5, dur: 0.08, type: 'sine', vol: 0.2 },
    { freq: C6, dur: 0.16, type: 'sine', vol: 0.18, delay: 0.07 },
  ],
  discover: [
    { freq: C5, dur: 0.14, type: 'triangle', vol: 0.24 },
    { freq: E5, dur: 0.14, type: 'triangle', vol: 0.24, delay: 0.12 },
    { freq: G5, dur: 0.14, type: 'triangle', vol: 0.24, delay: 0.24 },
    { freq: C6, dur: 0.6, type: 'triangle', vol: 0.26, delay: 0.36 },
    { freq: E5, dur: 0.6, type: 'sine', vol: 0.12, delay: 0.36 },
    { freq: G5, dur: 0.6, type: 'sine', vol: 0.12, delay: 0.36 },
    { freq: 2093, to: 3136, dur: 0.25, type: 'sine', vol: 0.06, delay: 0.5 },
    { freq: 2637, to: 3951, dur: 0.25, type: 'sine', vol: 0.05, delay: 0.62 },
  ],
  level: [
    { freq: 392, dur: 0.12, type: 'square', vol: 0.09 },
    { freq: C5, dur: 0.12, type: 'square', vol: 0.09, delay: 0.12 },
    { freq: E5, dur: 0.12, type: 'square', vol: 0.09, delay: 0.24 },
    { freq: G5, dur: 0.12, type: 'square', vol: 0.09, delay: 0.36 },
    { freq: E5, dur: 0.1, type: 'square', vol: 0.09, delay: 0.5 },
    { freq: G5, dur: 0.5, type: 'triangle', vol: 0.22, delay: 0.62 },
    { freq: C6, dur: 0.5, type: 'triangle', vol: 0.2, delay: 0.62 },
  ],
  craft: [
    { freq: G5, dur: 0.07, type: 'triangle', vol: 0.2 },
    { freq: C6, dur: 0.14, type: 'triangle', vol: 0.2, delay: 0.06 },
  ],
  tap: [{ freq: 740, to: 620, dur: 0.035, type: 'sine', vol: 0.14 }],
  place: [{ freq: 300, to: 420, dur: 0.07, type: 'sine', vol: 0.3 }],
  bond: [
    { noise: true, dur: 0.03, cutoff: 3000, vol: 0.25 },
    { freq: 620, to: 880, dur: 0.09, type: 'triangle', vol: 0.22 },
  ],
  break: [
    { noise: true, dur: 0.08, cutoff: 1800, vol: 0.3 },
    { freq: 500, to: 220, dur: 0.12, type: 'triangle', vol: 0.2 },
  ],
  molecule: [
    { freq: G5, dur: 0.1, type: 'triangle', vol: 0.22 },
    { freq: C6, dur: 0.1, type: 'triangle', vol: 0.22, delay: 0.09 },
    { freq: 1318.5, dur: 0.35, type: 'triangle', vol: 0.22, delay: 0.18 },
  ],
  deny: [
    { freq: 180, dur: 0.09, type: 'square', vol: 0.12 },
    { freq: 150, dur: 0.12, type: 'square', vol: 0.12, delay: 0.1 },
  ],
  toggle: [{ freq: 880, dur: 0.06, type: 'sine', vol: 0.2 }],
};

type AudioCtor = typeof AudioContext;

class SoundBoard {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    try {
      this.enabled = localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      // Storage can be blocked. Sound stays on.
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // Not saved, but still applies for this visit.
    }
    if (on) this.play('toggle');
  }

  /** Creates or resumes the audio context. Call from a tap or key press. */
  unlock(): void {
    if (!this.enabled) return;
    const Ctor: AudioCtor | undefined =
      typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext);
    if (!Ctor) return;
    try {
      if (!this.ctx) {
        this.ctx = new Ctor();
        const comp = this.ctx.createDynamicsCompressor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.6;
        this.master.connect(comp).connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** Counts calls to play(), so a click can tell whether its handler made a sound. */
  plays = 0;

  play(name: Sfx, pitch = 1): void {
    this.plays++;
    const log = (globalThis as { __sfxLog?: string[] }).__sfxLog;
    if (log && this.enabled) log.push(name);
    if (!this.enabled) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out || ctx.state === 'closed') return;
    const now = ctx.currentTime + 0.005;
    for (const part of RECIPES[name]) {
      const t0 = now + (part.delay ?? 0);
      const t1 = t0 + part.dur;
      const gain = ctx.createGain();
      const vol = part.vol ?? 0.2;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.01, part.dur / 4));
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      gain.connect(out);
      if ('noise' in part) {
        const src = ctx.createBufferSource();
        src.buffer = this.noise(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = part.cutoff;
        src.connect(filter).connect(gain);
        src.start(t0);
        src.stop(t1 + 0.02);
      } else {
        const osc = ctx.createOscillator();
        osc.type = part.type ?? 'sine';
        osc.frequency.setValueAtTime(part.freq * pitch, t0);
        if (part.to) osc.frequency.exponentialRampToValueAtTime(part.to * pitch, t1);
        osc.connect(gain);
        osc.start(t0);
        osc.stop(t1 + 0.02);
      }
    }
  }

  private noise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }
}

export const sound = new SoundBoard();

/** Adds the mute button's behaviour and unlocks audio on the first interaction. */
export function initSoundToggle(button: HTMLButtonElement): void {
  const render = () => {
    button.setAttribute('aria-pressed', String(sound.enabled));
    button.textContent = sound.enabled ? '🔊' : '🔇';
    button.setAttribute('aria-label', sound.enabled ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
    button.title = sound.enabled ? 'Turn sound off' : 'Turn sound on';
  };
  button.addEventListener('click', () => {
    sound.setEnabled(!sound.enabled);
    render();
  });
  // Every control makes a sound. Buttons whose action has no sound of its own get the shared tap.
  let before = 0;
  const CONTROL = 'button, [role="button"], [role="tab"]';
  window.addEventListener('click', () => (before = sound.plays), { capture: true });
  window.addEventListener('click', (e) => {
    if (sound.plays === before && (e.target as Element | null)?.closest?.(CONTROL)) sound.play('tap');
  });
  const unlock = () => sound.unlock();
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, unlock, { capture: true, passive: true });
  render();
}
