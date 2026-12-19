// How things look and are described. Colours roughly follow the usual chemistry model-kit colours.
import type { Particle } from './collector/game';

export const PARTICLE_LOOK: Record<Particle, { name: string; one: string; color: string; sign: string }> = {
  p: { name: 'Protons', one: 'proton', color: '#ff9a3d', sign: '+' },
  n: { name: 'Neutrons', one: 'neutron', color: '#b9c8d4', sign: '' },
  e: { name: 'Electrons', one: 'electron', color: '#ffe45c', sign: '−' },
};

export const particleWord = (k: Particle, n: number): string => `${n} ${n === 1 ? PARTICLE_LOOK[k].one : PARTICLE_LOOK[k].name.toLowerCase()}`;

export interface ElementLook {
  fill: string;
  ink: string;
  /** Radius in the Molecule Builder. */
  r: number;
}

const DARK = '#17323a';
const W = '#fff';

export const ELEMENT_LOOK: Record<string, ElementLook> = {
  H: { fill: '#ffffff', ink: DARK, r: 26 },
  He: { fill: '#d9ffff', ink: DARK, r: 26 },
  Li: { fill: '#cc80ff', ink: DARK, r: 34 },
  Be: { fill: '#c2ff00', ink: DARK, r: 32 },
  B: { fill: '#ffb5b5', ink: DARK, r: 32 },
  C: { fill: '#3d4a52', ink: W, r: 36 },
  N: { fill: '#3b5bdb', ink: W, r: 36 },
  O: { fill: '#e8412f', ink: W, r: 37 },
  F: { fill: '#90e050', ink: DARK, r: 32 },
  Ne: { fill: '#b3e3f5', ink: DARK, r: 32 },
  Na: { fill: '#ab5cf2', ink: W, r: 40 },
  Mg: { fill: '#8aff00', ink: DARK, r: 40 },
  Al: { fill: '#bfa6a6', ink: DARK, r: 40 },
  Si: { fill: '#f0c8a0', ink: DARK, r: 40 },
  P: { fill: '#ff8000', ink: DARK, r: 40 },
  S: { fill: '#ffd123', ink: DARK, r: 40 },
  Cl: { fill: '#1ff01f', ink: DARK, r: 39 },
  Ar: { fill: '#80d1e3', ink: DARK, r: 38 },
  K: { fill: '#8f40d4', ink: W, r: 44 },
  Ca: { fill: '#3dff00', ink: DARK, r: 44 },
};

const NOBLE = new Set(['He', 'Ne', 'Ar']);
const METALS = new Set(['Li', 'Be', 'Na', 'Mg', 'Al', 'K', 'Ca']);

/** Why an element cannot go in the Molecule Builder, and what to try instead. */
export function noBondReason(symbol: string, name: string): string {
  if (NOBLE.has(symbol)) return `${name} almost never forms bonds, so it makes no molecules here. Try one of the other atoms you've crafted.`;
  if (METALS.has(symbol))
    return `${name} is a metal. It forms metals and salts rather than small molecules, and those come in a later version. Try one of the other atoms you've crafted.`;
  return `${name} makes molecules that don't follow the simple connection-point rule used here, so it can't join yet. Try one of the other atoms you've crafted.`;
}
