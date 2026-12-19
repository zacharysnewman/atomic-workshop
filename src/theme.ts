// Visual themes. The page's look comes from CSS variables set by `data-theme` on <html>.
// Colours drawn by script (the collector canvas, atoms in the Molecule Builder) are read from here.
import { ELEMENT_LOOK, type ElementLook } from './look';

/** The CSS variable holding each particle's colour. */
export const PARTICLE_VAR = { p: '--pp', n: '--pn', e: '--pe' } as const;

export type ThemeId = 'classic' | 'vector' | 'cga' | 'pocket' | 'arcade' | 'sunset';

export interface Theme {
  id: ThemeId;
  name: string;
  about: string;
  /** Square pixel corners and a pixel font. */
  pixel: boolean;
  /** Colour for the browser's toolbar. */
  bar: string;
  /** If set, atoms are recoloured to fit a limited palette. */
  palette?: (look: ElementLook) => ElementLook;
}

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
const hue = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return -1;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

const GREENS = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'];

export const THEMES: readonly Theme[] = [
  { id: 'classic', name: 'Classic', about: 'Soft and round, in teal and cream.', pixel: false, bar: '#0c7a78' },
  { id: 'vector', name: 'Vector Glow', about: 'Thin glowing lines on black, like a 1970s vector screen.', pixel: false, bar: '#020408' },
  {
    id: 'cga',
    name: 'Four Colour',
    about: 'Black, cyan, magenta and white only, like early PC graphics.',
    pixel: true,
    bar: '#000000',
    palette: (l) => {
      const L = lum(l.fill), H = hue(l.fill);
      if (L > 0.8) return { ...l, fill: '#ffffff', ink: '#000000' };
      if (L < 0.3) return { ...l, fill: '#000000', ink: '#55ffff' };
      if (H >= 60 && H < 250) return { ...l, fill: '#55ffff', ink: '#000000' };
      return { ...l, fill: '#ff55ff', ink: '#ffffff' };
    },
  },
  {
    id: 'pocket',
    name: 'Pocket Green',
    about: 'Four shades of green, like an early handheld screen.',
    pixel: true,
    bar: '#306230',
    palette: (l) => {
      const L = lum(l.fill);
      const i = L > 0.8 ? 3 : L > 0.55 ? 2 : L > 0.3 ? 1 : 0;
      return { ...l, fill: GREENS[i], ink: GREENS[i < 2 ? 3 : 0] };
    },
  },
  { id: 'arcade', name: 'Arcade Neon', about: 'Black screen, stars, bright sprites and blue frames, like an 80s arcade.', pixel: true, bar: '#000000' },
  { id: 'sunset', name: '16-bit Sunset', about: 'Sunset skies, stone panels and shaded sprites, like a 90s console.', pixel: true, bar: '#2a1440' },
];

export const THEME_KEY = 'atom-workshop-theme';
const BY_ID = new Map(THEMES.map((t) => [t.id, t]));

export function parseTheme(raw: string | null | undefined): ThemeId {
  return raw && BY_ID.has(raw as ThemeId) ? (raw as ThemeId) : 'classic';
}

let current: Theme = THEMES[0];
const listeners: (() => void)[] = [];

export const theme = (): Theme => current;

/** Calls `f` whenever the theme changes, so drawings that bake in colours can redraw. */
export function onTheme(f: () => void): void {
  listeners.push(f);
}

export function loadTheme(): ThemeId {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return 'classic';
  }
}

export function applyTheme(id: ThemeId, save = true): void {
  current = BY_ID.get(id) ?? THEMES[0];
  const root = document.documentElement;
  root.dataset.theme = current.id;
  root.classList.toggle('pixel', current.pixel);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', current.bar);
  cache.clear();
  if (save) {
    try {
      localStorage.setItem(THEME_KEY, current.id);
    } catch {
      // Private browsing can refuse storage. The theme still applies for this visit.
    }
  }
  for (const f of listeners) f();
}

const cache = new Map<string, string>();
/** A colour from the current theme's CSS variables, such as cssColor('--pp') for protons. */
export function cssColor(name: string): string {
  let v = cache.get(name);
  if (v === undefined) {
    v = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ffffff';
    cache.set(name, v);
  }
  return v;
}

/** How an element is drawn in the current theme. */
export function elementLook(symbol: string): ElementLook {
  const l = ELEMENT_LOOK[symbol];
  return current.palette ? current.palette(l) : l;
}
