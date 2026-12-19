// Themes. Every theme is data: a set of tokens (colours, fonts, backgrounds) and a list of traits.
// applyTheme() writes the tokens as CSS variables on <html> and the traits as classes, so stylesheets
// only ever use var(--token) and trait classes. Script drawing (canvas, SVG) reads tokens() directly.
// To add a theme, add an entry to THEMES. Nothing else should need to change.
import { ELEMENT_LOOK, type ElementLook } from './look';

export interface Tokens {
  /** Page background colour, and an optional image layered over it (a gradient, say). */
  bg: string;
  bgImage: string;
  /** Panels: the stage, particle bins, the inventory. */
  stage: string;
  stageImage: string;
  /** Background of the Particle Collector. */
  arena: string;
  /** Soft accent for panel edges and rings. */
  glow: string;
  /** Border colour for the outline and frame traits. */
  line: string;
  /** Text on the page, softer text, and headings. */
  ink: string;
  soft: string;
  heading: string;
  /** Buttons and cards, and the text on them. */
  card: string;
  dark: string;
  /** Accent text on cards. */
  deep: string;
  /** Highlights: focus rings, knobs, shots, "Next:". */
  sun: string;
  /** The main button on each screen, and its text. Can be a gradient. */
  go: string;
  goInk: string;
  red: string;
  /** Behind celebrations and the 3D viewer. */
  overlay: string;
  /** The selected tab, and its text. */
  tabOn: string;
  tabOnInk: string;
  font: string;
  /** CSS font-size-adjust, to even out fonts that run large. */
  fontAdjust: string;
  /** Protons, neutrons and electrons, the ink of their signs, and sprite outlines. */
  pp: string;
  pn: string;
  pe: string;
  pi: string;
  outline: string;
  /** Collector stars and the collector itself. Bonds between atoms. */
  star: string;
  ship: string;
  bond: string;
}

/**
 * Reusable looks that themes switch on. Each is a class on <html> styled once in styles.css.
 * pixel: square corners, pixel font, chunky canvas. glow: outlines that glow, no fills.
 * outline: a solid border on every panel and button. frame: double-line borders. bevel: raised edges.
 */
export type Trait = 'pixel' | 'glow' | 'outline' | 'frame' | 'bevel';
export const TRAITS: readonly Trait[] = ['pixel', 'glow', 'outline', 'frame', 'bevel'];

export interface Theme {
  id: string;
  name: string;
  about: string;
  traits: readonly Trait[];
  tokens: Tokens;
  /** For themes with a few colours: picks the colours atoms are drawn in. */
  palette?: readonly string[];
}

const FREDOKA = "Fredoka, 'Trebuchet MS', sans-serif";
const PIXEL = "Silkscreen, 'Courier New', monospace";

const CLASSIC: Tokens = {
  bg: 'light-dark(#0c7a78, #063c40)',
  bgImage: 'none',
  stage: 'light-dark(#0a6664, #042c30)',
  stageImage: 'radial-gradient(circle at 50% 45%, var(--glow), var(--stage) 72%)',
  arena: 'radial-gradient(circle at 50% 30%, #12305a, #071426 75%)',
  glow: 'light-dark(#17a09a, #0d5f63)',
  line: 'transparent',
  ink: '#ffffff',
  soft: 'light-dark(#d5f3ee, #b5dcd8)',
  heading: '#ffffff',
  card: 'light-dark(#fff7e6, #f3e9d2)',
  dark: '#17323a',
  deep: '#0a6664',
  sun: '#ffd84a',
  go: '#ffd84a',
  goInk: '#17323a',
  red: '#e8412f',
  overlay: 'rgba(4, 30, 34, 0.84)',
  tabOn: 'light-dark(#fff7e6, #f3e9d2)',
  tabOnInk: '#17323a',
  font: FREDOKA,
  fontAdjust: 'none',
  pp: '#ff9a3d',
  pn: '#b9c8d4',
  pe: '#ffe45c',
  pi: '#17323a',
  outline: '#17323a',
  star: 'rgba(255, 255, 255, 0.55)',
  ship: '#fff7e6',
  bond: '#fff7e6',
};

// Small star field drawn with gradients, for the arcade stage.
const STARS = [
  [12, 18, '#fff'], [33, 64, '#ff5'], [58, 22, '#5af'], [81, 47, '#fff'], [22, 82, '#f55'], [69, 88, '#fff'],
  [90, 12, '#5af'], [46, 50, '#888'], [8, 52, '#fff'], [76, 70, '#ff5'], [52, 78, '#fff'], [38, 8, '#888'],
]
  .map(([x, y, c]) => `radial-gradient(1.5px 1.5px at ${x}% ${y}%, ${c} 99%, transparent)`)
  .join(', ');

const SUNSET_SKY =
  'linear-gradient(#2a1440 0 11%, #3d1850 0 22%, #5a1d5c 0 33%, #7a2460 0 44%, #a03462 0 55%, #c84c5a 0 66%, #e8704a 0 77%, #f8983c 0 88%, #ffc040 0)';
const MOUNTAINS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 40' preserveAspectRatio='none'%3E%3Cpath d='M0 40V22l10-8 9 7 13-14 12 10 9-6 14 12 11-9 12 8 10-12 12 11 8-4v23z' fill='%233a1c48'/%3E%3Cpath d='M0 40V30l14-6 12 5 16-9 14 8 12-5 16 7 12-4 14 6 10-3v11z' fill='%231c0c26'/%3E%3C/svg%3E\") bottom / 100% 34% no-repeat";

export const THEMES: readonly Theme[] = [
  { id: 'classic', name: 'Classic', about: 'Soft and round, in teal and cream.', traits: [], tokens: CLASSIC },
  {
    id: 'vector',
    name: 'Vector Glow',
    about: 'Thin glowing lines on black, like a 1970s vector screen.',
    traits: ['glow'],
    tokens: {
      ...CLASSIC,
      bg: '#020408',
      stage: '#020408',
      stageImage: 'radial-gradient(circle at 50% 45%, #06202a, #020408 75%)',
      arena: '#020408',
      glow: '#3fa9b8',
      line: '#3fa9b8',
      ink: '#d8fbff',
      soft: '#7fd3df',
      heading: '#56f3ff',
      card: '#020408',
      dark: '#56f3ff',
      deep: '#ffe95c',
      sun: '#ffe95c',
      go: 'transparent',
      goInk: '#ffe95c',
      red: '#ff5a5a',
      overlay: 'rgba(2, 4, 8, 0.9)',
      tabOn: 'transparent',
      tabOnInk: '#ffe95c',
      font: "'Share Tech Mono', 'Courier New', monospace",
      fontAdjust: '0.5',
      pp: '#ff9a4a',
      pn: '#c8d4e8',
      pe: '#ffe95c',
      pi: '#020408',
      outline: '#56f3ff',
      star: '#1d5560',
      ship: '#56f3ff',
      bond: '#56f3ff',
    },
  },
  {
    id: 'cga',
    name: 'Four Colour',
    about: 'Black, cyan, magenta and white only, like early PC graphics.',
    traits: ['pixel', 'outline'],
    palette: ['#000000', '#55ffff', '#ff55ff', '#ffffff'],
    tokens: {
      ...CLASSIC,
      bg: '#000000',
      stage: '#000000',
      stageImage: 'repeating-conic-gradient(#003c3c 0 25%, #000 0 50%) 0 0 / 4px 4px',
      arena: '#000000',
      glow: '#55ffff',
      line: '#55ffff',
      ink: '#ffffff',
      soft: '#55ffff',
      heading: '#ff55ff',
      card: '#000000',
      dark: '#55ffff',
      deep: '#ff55ff',
      sun: '#ff55ff',
      go: '#ff55ff',
      goInk: '#ffffff',
      red: '#ff55ff',
      overlay: 'rgba(0, 0, 0, 0.9)',
      tabOn: '#55ffff',
      tabOnInk: '#000000',
      font: PIXEL,
      fontAdjust: '0.46',
      pp: '#ff55ff',
      pn: '#ffffff',
      pe: '#55ffff',
      pi: '#000000',
      outline: '#000000',
      star: '#55ffff',
      ship: '#ffffff',
      bond: '#ffffff',
    },
  },
  {
    id: 'pocket',
    name: 'Pocket Green',
    about: 'Four shades of green, like an early handheld screen.',
    traits: ['pixel', 'outline'],
    palette: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
    tokens: {
      ...CLASSIC,
      bg: '#9bbc0f',
      stage: '#8bac0f',
      stageImage: 'radial-gradient(#9bbc0f 1px, transparent 1.5px) 0 0 / 8px 8px',
      arena: '#9bbc0f',
      glow: '#306230',
      line: '#0f380f',
      ink: '#0f380f',
      soft: '#306230',
      heading: '#0f380f',
      card: '#9bbc0f',
      dark: '#0f380f',
      deep: '#306230',
      sun: '#0f380f',
      go: '#0f380f',
      goInk: '#9bbc0f',
      red: '#0f380f',
      overlay: 'rgba(15, 56, 15, 0.85)',
      tabOn: '#0f380f',
      tabOnInk: '#9bbc0f',
      font: PIXEL,
      fontAdjust: '0.46',
      pp: '#0f380f',
      pn: '#9bbc0f',
      pe: '#306230',
      pi: '#9bbc0f',
      outline: '#0f380f',
      star: '#8bac0f',
      ship: '#0f380f',
      bond: '#0f380f',
    },
  },
  {
    id: 'arcade',
    name: 'Arcade Neon',
    about: 'Black screen, stars, bright sprites and blue frames, like an 80s arcade.',
    traits: ['pixel', 'frame'],
    tokens: {
      ...CLASSIC,
      bg: '#000000',
      stage: '#000000',
      stageImage: STARS,
      arena: '#000000',
      glow: '#2121de',
      line: '#2121de',
      ink: '#ffffff',
      soft: '#00e8e8',
      heading: '#ff2a2a',
      card: '#000000',
      dark: '#ffffff',
      deep: '#ff2a2a',
      sun: '#ffe000',
      go: '#ff2a2a',
      goInk: '#ffe000',
      red: '#ff2a2a',
      overlay: 'rgba(0, 0, 0, 0.88)',
      tabOn: '#000000',
      tabOnInk: '#ffe000',
      font: PIXEL,
      fontAdjust: '0.46',
      pp: '#ff6a00',
      pn: '#9aa8c0',
      pe: '#ffe000',
      pi: '#000000',
      outline: '#000000',
      star: '#ffffff',
      ship: '#00e8e8',
      bond: '#00e8e8',
    },
  },
  {
    id: 'sunset',
    name: '16-bit Sunset',
    about: 'Sunset skies, stone panels and shaded sprites, like a 90s console.',
    traits: ['pixel', 'bevel'],
    tokens: {
      ...CLASSIC,
      bg: '#3d1850',
      bgImage: SUNSET_SKY,
      stage: '#5a3a3a',
      stageImage: `${MOUNTAINS}, radial-gradient(circle at 72% 62%, #ffc850 0 9%, #ff8a3a 9% 13%, transparent 13%), linear-gradient(#120a28, #2a1448 45%, #5a2066 80%, #82306a)`,
      arena: 'linear-gradient(#120a28, #2a1448 60%, #5a2066)',
      glow: '#8a5a4a',
      line: '#140818',
      ink: '#ffffff',
      soft: '#ffd8a0',
      heading: '#ffd060',
      card: '#5a3a3a',
      dark: '#fff0d8',
      deep: '#ffd060',
      sun: '#ffc030',
      go: 'linear-gradient(#ffe080, #ffc030 35%, #ff9a10 70%, #e06a00)',
      goInk: '#2a1000',
      red: '#ff4040',
      overlay: 'rgba(26, 10, 32, 0.86)',
      tabOn: 'linear-gradient(#ffe080, #ffc030 35%, #ff9a10 70%, #e06a00)',
      tabOnInk: '#2a1000',
      font: PIXEL,
      fontAdjust: '0.46',
      pp: '#ff6a10',
      pn: '#8a9ab8',
      pe: '#ffd820',
      pi: '#2a1000',
      outline: '#140818',
      star: '#ffffff',
      ship: '#ffd060',
      bond: '#ffd8a0',
    },
  },
];

export type ThemeId = (typeof THEMES)[number]['id'];

/** The CSS variable holding each particle's colour, and the token behind it. */
export const PARTICLE_VAR = { p: '--pp', n: '--pn', e: '--pe' } as const;
export const particleColor = (k: 'p' | 'n' | 'e'): string => current.tokens[`p${k}` as 'pp' | 'pn' | 'pe'];

export const THEME_KEY = 'atom-workshop-theme';
const BY_ID = new Map(THEMES.map((t) => [t.id, t]));

/** A saved theme id, or Classic if it is missing or unknown. */
export function parseTheme(raw: string | null | undefined): Theme {
  return (raw && BY_ID.get(raw)) || THEMES[0];
}

const cssName = (key: string) => '--' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

let current: Theme = THEMES[0];
const listeners: (() => void)[] = [];

export const theme = (): Theme => current;
export const tokens = (): Tokens => current.tokens;
export const hasTrait = (t: Trait): boolean => current.traits.includes(t);

/** Calls `f` whenever the theme changes, so drawings that bake in colours can redraw. */
export function onTheme(f: () => void): void {
  listeners.push(f);
}

export function loadTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return THEMES[0];
  }
}

export function applyTheme(t: Theme, save = true): void {
  current = t;
  const root = document.documentElement;
  root.dataset.theme = t.id;
  for (const [key, value] of Object.entries(t.tokens)) root.style.setProperty(cssName(key), value);
  for (const trait of TRAITS) root.classList.toggle(`trait-${trait}`, t.traits.includes(trait));
  // The browser's toolbar colour. Gradients and light-dark() can't be used there, so fall back to a solid colour.
  const bar = /^#/.test(t.tokens.bg) ? t.tokens.bg : '#0c7a78';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar);
  if (save) {
    try {
      localStorage.setItem(THEME_KEY, t.id);
    } catch {
      // Private browsing can refuse storage. The theme still applies for this visit.
    }
  }
  for (const f of listeners) f();
}

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
const dist = (a: string, b: string) => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255));
};

/** Snaps a colour to the closest one in a limited palette. */
export function nearest(hex: string, palette: readonly string[]): string {
  return palette.reduce((best, c) => (dist(hex, c) < dist(hex, best) ? c : best), palette[0]);
}

/** How an element is drawn in the current theme. Limited palettes snap its colour (never to the card colour), and pick readable ink. */
export function elementLook(symbol: string): ElementLook {
  const l = ELEMENT_LOOK[symbol];
  const pal = current.palette;
  if (!pal) return l;
  // Skip the palette colour the cards are drawn in, so no atom vanishes into its card.
  const card = current.tokens.card;
  const usable = /^#[0-9a-f]{6}$/i.test(card) ? pal.filter((c) => c !== nearest(card, pal)) : pal;
  const fill = nearest(l.fill, usable);
  const byLum = [...pal].sort((a, b) => lum(a) - lum(b));
  const ink = lum(fill) > 0.5 ? byLum[0] : byLum[byLum.length - 1];
  return { ...l, fill, ink };
}
