// Themes. Every theme is data: a set of tokens (colours, fonts, backgrounds) and a list of traits.
// applyTheme() writes the tokens as CSS variables on <html> and the traits as classes, so stylesheets
// only ever use var(--token) and trait classes. Script drawing (canvas, SVG) reads tokens() directly.
// To add a theme, add an entry to data/themes.json. Nothing else should need to change.
import themesFile from '../data/themes.json' with { type: 'json' };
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
  /** The Fishing tab: the sky, the sea from the horizon to the foreground, foam and wakes, the shadows of schools,
   * and the boat's hull, deck and sail. */
  sky: string;
  sea: string;
  seaDeep: string;
  foam: string;
  shadow: string;
  hull: string;
  deck: string;
  sail: string;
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

/** The themes, from data/themes.json (shared with the app). Each lists only the tokens that differ from the first. */
const FIRST = themesFile.themes[0].tokens as Tokens;
export const THEMES: readonly Theme[] = themesFile.themes.map((t) => ({ ...t, traits: t.traits as Trait[], tokens: { ...FIRST, ...t.tokens } as Tokens }));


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
