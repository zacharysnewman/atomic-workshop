// How things look and are described. Colours roughly follow the usual chemistry model-kit colours.
import type { Particle } from './collector/game';
import textFile from '../data/text.json' with { type: 'json' };
import { ELEMENTS } from './data';
import { call } from './core';

// Particle colours come from the theme (src/theme.ts).
/** Particle names and signs, from data/text.json. */
export const PARTICLE_LOOK = textFile.particles as Record<Particle, { name: string; one: string; sign: string }>;
export const particleWord = (k: Particle, n: number): string => `${n} ${n === 1 ? PARTICLE_LOOK[k].one : PARTICLE_LOOK[k].name.toLowerCase()}`;

export interface ElementLook {
  fill: string;
  ink: string;
  /** Radius in the Molecule Builder. */
  r: number;
}

const DARK = '#17323a';
const WHITE = '#fff';
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/** Every element's look, from its colour and size in data/elements.json. Dark atoms get white letters. */
export const ELEMENT_LOOK: Record<string, ElementLook> = Object.fromEntries(
  ELEMENTS.map((e) => [e.symbol, { fill: e.color, ink: lum(e.color) < 0.5 ? WHITE : DARK, r: e.radius ?? 40 }]),
);

/** Why an element makes no molecules here. The wording is in the shared Rust core (core/src/workspace.rs). */
export const noBondReason = (symbol: string, _name?: string): string => call('noBondReason', { el: symbol });
