// Sound effects, synthesised with the Web Audio API so there are no audio files to load or license.
// Every sound is a short recipe of tones and noise. Audio starts on the first tap or key press,
// because browsers block sound before the player interacts with the page. The recipes are data in data/sounds.json,
// shared with the app.
import soundsFile from '../data/sounds.json' with { type: 'json' };
import { t } from './text';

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
  | 'toggle'
  | 'sail'
  | 'cast'
  | 'linein'
  | 'bite'
  | 'hook'
  | 'catch'
  | 'escape';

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

/** The recipes, from data/sounds.json. `pitch` scales every frequency, so repeated sounds can rise. */
export const RECIPES = soundsFile.sounds as Record<Sfx, Part[]>;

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
      // A closed context can't be reused: start a new one.
      if (this.ctx?.state === 'closed') this.ctx = null;
      if (!this.ctx) {
        this.ctx = new Ctor();
        const comp = this.ctx.createDynamicsCompressor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.6;
        this.master.connect(comp).connect(this.ctx.destination);
        // The audio state, on the page, so tests can check that a touch starts sound.
        // Never let this break sound itself.
        const ctx = this.ctx;
        const mark = () => {
          if (typeof document !== 'undefined') document.documentElement.setAttribute('data-audio', ctx.state);
        };
        try {
          ctx.onstatechange = mark;
          mark();
        } catch {
          // Only a test aid.
        }
      }
      // Leaving the page pauses audio: "suspended", or "interrupted" in Safari on iPhone. Resume either way.
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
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
    button.setAttribute('aria-label', t(sound.enabled ? 'app.soundOn' : 'app.soundOff'));
    button.title = t(sound.enabled ? 'app.soundOnTitle' : 'app.soundOffTitle');
  };
  button.addEventListener('click', () => {
    sound.setEnabled(!sound.enabled);
    render();
  });
  // Buttons with no sound of their own get the shared tap from initFeel() in src/feel.ts.
  // Browsers only let audio start from a user gesture. A touch's pointerdown does not count as one (only a mouse's
  // does), so also listen for the end of a touch and for clicks, or phones stay silent.
  const unlock = () => sound.unlock();
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  // Coming back to the page: try to resume at once. Where the browser needs a gesture, the next tap resumes it.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') unlock();
  });
  render();
}
