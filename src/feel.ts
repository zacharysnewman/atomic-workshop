// Game feel: one table says how every action feels, and this module plays it.
// Each sound effect has a row: its haptic and its visual effects (shake, flash, squash, wobble, sparks, freeze frame).
// To change how something feels, edit its row. The DOM effects play on the control that was pressed, or on the
// element given. The Particle Collector draws its own effects on its canvas from the same row (see collector/view.ts).
import { sound, type Sfx } from './sound';

/** Haptic strengths, from the lightest tick to patterns for success and failure. */
export type Haptic = 'tick' | 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

export interface Feedback {
  haptic?: Haptic;
  /** Shake, in pixels at its strongest. */
  shake?: number;
  /** A brief flash, in milliseconds: a brightening, or red on a canvas when the event is bad. */
  flash?: number;
  /** Harm or failure. The Particle Collector flashes red instead of bright. */
  bad?: boolean;
  /** Squash and stretch, as a fraction of size. */
  squash?: number;
  /** A side-to-side "no" wobble. */
  wobble?: boolean;
  /** Sparks thrown out from the spot. */
  sparks?: number;
  /** Freeze the action for this many milliseconds. Only the Particle Collector freezes. */
  hitStop?: number;
  /** Recoil, in pixels. Only the Particle Collector's ship recoils. */
  kick?: number;
}

export const FEEDBACK: Record<Sfx, Feedback> = {
  start: { haptic: 'medium', squash: 0.08 },
  shoot: { kick: 2 },
  'collect-p': { haptic: 'tick', flash: 90, sparks: 8 },
  'collect-n': { haptic: 'tick', flash: 90, sparks: 8 },
  'collect-e': { haptic: 'tick', flash: 90, sparks: 6 },
  hit: { haptic: 'heavy', shake: 7, flash: 160, bad: true, hitStop: 70 },
  wave: { haptic: 'success', hitStop: 140, shake: 3 },
  over: { haptic: 'error', shake: 5, flash: 260, bad: true },
  'add-p': { haptic: 'tick', squash: 0.08 },
  'add-n': { haptic: 'tick', squash: 0.08 },
  'add-e': { haptic: 'tick', squash: 0.08 },
  remove: { haptic: 'tick', squash: 0.05 },
  ready: { haptic: 'success', flash: 220, squash: 0.1 },
  discover: { haptic: 'success', shake: 3, sparks: 18 },
  craft: { haptic: 'medium', squash: 0.12, sparks: 12 },
  level: { haptic: 'success', sparks: 18 },
  tap: { haptic: 'tick', squash: 0.05 },
  place: { haptic: 'light', squash: 0.14 },
  bond: { haptic: 'medium', squash: 0.1, sparks: 6 },
  break: { haptic: 'light', wobble: true },
  molecule: { haptic: 'success', flash: 260, sparks: 14 },
  deny: { haptic: 'error', wobble: true },
  toggle: { haptic: 'tick', squash: 0.06 },
};

/** How each haptic plays: a vibration pattern in milliseconds, and the matching native call. */
export const HAPTICS: Record<Haptic, { pattern: number | number[]; native: { impact?: 'LIGHT' | 'MEDIUM' | 'HEAVY'; notification?: 'SUCCESS' | 'WARNING' | 'ERROR'; selection?: true } }> = {
  tick: { pattern: 6, native: { selection: true } },
  light: { pattern: 12, native: { impact: 'LIGHT' } },
  medium: { pattern: 20, native: { impact: 'MEDIUM' } },
  heavy: { pattern: 38, native: { impact: 'HEAVY' } },
  success: { pattern: [14, 60, 26], native: { notification: 'SUCCESS' } },
  warning: { pattern: [26, 60, 26], native: { notification: 'WARNING' } },
  error: { pattern: [36, 50, 36], native: { notification: 'ERROR' } },
};

/** Player settings, shown in the Collection tab. */
export type FeelSetting = 'vibration' | 'effects';
export const FEEL_SETTINGS: readonly { id: FeelSetting; name: string; about: string }[] = [
  { id: 'vibration', name: 'Vibration', about: 'Buzz on taps, hits and discoveries, where the device can.' },
  { id: 'effects', name: 'Screen effects', about: 'Shakes, flashes, sparks and freeze frames. Off when your device asks for reduced motion.' },
];
export const feelKey = (id: FeelSetting): string => `atom-workshop-${id}`;

export interface FeelState {
  vibration: boolean;
  effects: boolean;
  reducedMotion: boolean;
}

/** What to play for one action, given the settings. Pure, so it can be tested. */
export function plan(name: Sfx, s: FeelState): Feedback {
  const f = FEEDBACK[name];
  const out: Feedback = {};
  if (s.vibration && f.haptic) out.haptic = f.haptic;
  if (s.effects && !s.reducedMotion) Object.assign(out, { ...f, haptic: out.haptic });
  if (!out.haptic) delete out.haptic;
  return out;
}

const state: FeelState = { vibration: true, effects: true, reducedMotion: false };
export const feelState = (): Readonly<FeelState> => state;

function load(): void {
  for (const { id } of FEEL_SETTINGS) {
    try {
      state[id] = localStorage.getItem(feelKey(id)) !== 'off';
    } catch {
      // Storage can be blocked. The default stays.
    }
  }
}

export function setFeel(id: FeelSetting, on: boolean): void {
  state[id] = on;
  try {
    localStorage.setItem(feelKey(id), on ? 'on' : 'off');
  } catch {
    // Not saved, but still applies for this visit.
  }
  document.documentElement.classList.toggle('fx', fxOn());
  if (on && id === 'vibration') buzz('medium');
}

/** True when visual effects should play. */
export const fxOn = (): boolean => state.effects && !state.reducedMotion;

// ---- Haptics ----

interface NativeHaptics {
  impact(o: { style: string }): Promise<void>;
  notification(o: { type: string }): Promise<void>;
  selectionChanged?(): Promise<void>;
  selectionStart?(): Promise<void>;
}
let lastBuzz = 0;
let iosSwitch: HTMLLabelElement | null = null;

/** Plays a haptic the best way the device allows: native (in an app shell), the Vibration API, or the iOS switch. */
export function buzz(h: Haptic): void {
  if (!state.vibration) return;
  const now = performance.now();
  // Never more than about 25 buzzes a second: constant vibration tires the hands.
  if (now - lastBuzz < 40) return;
  lastBuzz = now;
  const log = (globalThis as { __hapticLog?: string[] }).__hapticLog;
  if (log) log.push(h);
  const how = HAPTICS[h];
  const native = (globalThis as { Capacitor?: { Plugins?: { Haptics?: NativeHaptics } } }).Capacitor?.Plugins?.Haptics;
  try {
    if (native) {
      if (how.native.impact) void native.impact({ style: how.native.impact });
      else if (how.native.notification) void native.notification({ type: how.native.notification });
      else void (native.selectionChanged?.() ?? native.impact({ style: 'LIGHT' }));
    } else if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(how.pattern);
    } else if (userGesture() && iosSwitch) {
      // Safari on iOS has no Vibration API, but flipping a switch control during a tap plays the system tick.
      iosSwitch.click();
    }
  } catch {
    // Haptics are a bonus. Nothing breaks without them.
  }
}

function userGesture(): boolean {
  const ua = (navigator as { userActivation?: { isActive: boolean } }).userActivation;
  return ua ? ua.isActive : current !== null;
}

// ---- Visual effects ----

/** The control the player just pressed. Effects play on it when no element is given. */
let current: Element | null = null;
const CONTROL = 'button, [role="button"], [role="tab"]';

function animate(el: Element, frames: Keyframe[], ms: number): void {
  if (typeof (el as HTMLElement).animate === 'function') (el as HTMLElement).animate(frames, { duration: ms, easing: 'ease-out' });
}

export function squash(el: Element, amount: number): void {
  const a = amount;
  animate(el, [{ transform: 'scale(1, 1)' }, { transform: `scale(${1 + a}, ${1 - a})` }, { transform: `scale(${1 - a / 2}, ${1 + a / 2})` }, { transform: 'scale(1, 1)' }], 220);
}

export function wobble(el: Element): void {
  animate(el, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 280);
}

export function shake(el: Element, px: number, ms = 260): void {
  const frames: Keyframe[] = [];
  for (let i = 0; i <= 8; i++) {
    const k = px * (1 - i / 8);
    frames.push({ transform: `translate(${((i % 2) * 2 - 1) * k}px, ${(Math.random() * 2 - 1) * k}px)` });
  }
  animate(el, frames, ms);
}

export function flash(el: Element, ms: number): void {
  animate(el, [{ filter: 'brightness(1.6) saturate(1.3)' }, { filter: 'brightness(1)' }], ms);
}

/** Throws sparks from the middle of an element, in theme colours. */
export function sparks(el: Element, n: number): void {
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const layer = document.getElementById('sparks');
  if (!layer) return;
  const colours = ['var(--sun)', 'var(--pp)', 'var(--pe)', 'var(--pn)'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.style.left = `${r.left + r.width / 2}px`;
    s.style.top = `${r.top + r.height / 2}px`;
    s.style.background = colours[i % colours.length];
    layer.append(s);
    const angle = (i / n) * Math.PI * 2 + Math.random() * 0.6;
    const dist = 28 + Math.random() * 34;
    const a = s.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px)) scale(0.2)`, opacity: 0 },
      ],
      { duration: 420 + Math.random() * 200, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
    a.onfinish = () => s.remove();
  }
}

/** Plays the DOM effects of a plan on an element. */
export function play(f: Feedback, target: Element | string | null): void {
  if (!target || !fxOn()) return;
  // Wait a frame, since the action may redraw its element. A redrawn element is found again by its id.
  requestAnimationFrame(() => {
    let el = typeof target === 'string' ? document.getElementById(target) : target;
    if (el && !el.isConnected && el.id) el = document.getElementById(el.id);
    // An SVG group placed with a transform attribute would lose its place while animated, so animate its sprite.
    if (el instanceof SVGElement && el.hasAttribute('transform')) el = el.querySelector('.ball');
    if (el) effects(f, el);
  });
}

function effects(f: Feedback, el: Element): void {
  if (f.squash) squash(el, f.squash);
  if (f.wobble) wobble(el);
  if (f.shake) shake(el, f.shake);
  if (f.flash) flash(el, f.flash);
  if (f.sparks) sparks(el, f.sparks);
}

export interface FeelOptions {
  pitch?: number;
  /** Where the visual effects play: an element or its id. Defaults to the control just pressed. Pass null for none. */
  el?: Element | string | null;
  /** True when the caller draws the effects itself, as the Particle Collector does on its canvas. */
  drawn?: boolean;
}

/** Plays an action's sound, haptic and effects, and returns the plan so a canvas can draw its part. */
export function feel(name: Sfx, opts: FeelOptions = {}): Feedback {
  sound.play(name, opts.pitch ?? 1);
  const f = plan(name, state);
  if (f.haptic) buzz(f.haptic);
  if (!opts.drawn) play(f, opts.el === undefined ? current : opts.el);
  return f;
}

/** A small bump on an element, for counts that change. No sound. */
export function bump(el: Element | null): void {
  if (el && fxOn()) squash(el, 0.14);
}

/** Sets up the settings, the spark layer, the iOS haptic switch, and the shared tap for silent controls. */
export function initFeel(): void {
  load();
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  state.reducedMotion = !!motion?.matches;
  motion?.addEventListener?.('change', () => {
    state.reducedMotion = motion.matches;
    document.documentElement.classList.toggle('fx', fxOn());
  });
  document.documentElement.classList.toggle('fx', fxOn());

  const layer = document.createElement('div');
  layer.id = 'sparks';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  if (typeof navigator.vibrate !== 'function' && 'switch' in HTMLInputElement.prototype) {
    iosSwitch = document.createElement('label');
    iosSwitch.setAttribute('aria-hidden', 'true');
    iosSwitch.className = 'haptic-switch';
    iosSwitch.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(iosSwitch);
  }

  // Every control makes a sound and a tick. Buttons whose action has no feedback of its own get the shared tap.
  let before = 0;
  window.addEventListener(
    'click',
    (e) => {
      before = sound.plays;
      current = (e.target as Element | null)?.closest?.(CONTROL) ?? null;
      setTimeout(() => (current = null));
    },
    { capture: true },
  );
  window.addEventListener('click', (e) => {
    if (sound.plays === before && (e.target as Element | null)?.closest?.(CONTROL)) feel('tap');
  });
}
