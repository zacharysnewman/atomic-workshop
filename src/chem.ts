// Chemistry rules: judging an atom, reading SMILES and recognising molecules.
// The rules themselves are in the shared Rust core (core/src/chem.rs); this module calls them.
import { call } from './core';
import { BY_SYMBOL, MOLECULE_BY_ID, type ElementData, type MoleculeData } from './data';

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (text: string | number): string => String(text).replace(/\d/g, (d) => SUBSCRIPTS[+d]);

// ---------- atoms ----------

export type AtomStatus = 'empty' | 'too-few-neutrons' | 'too-many-neutrons' | 'unstable-gap' | 'charged' | 'ready';

export interface AtomVerdict {
  status: AtomStatus;
  element: ElementData | null;
  massNumber: number;
  charge: number;
  /** The nucleus holds together: a stable isotope, or the longest-lived one of an element with none. */
  stable: boolean;
  /** The nucleus holds together but is radioactive (the element has no stable isotope). */
  radioactive: boolean;
  /** Symbol the player can collect now. */
  collect: string | null;
  message: string;
  /** Neutrons minus the nearest stable count: negative for too few, positive for too many, 0 when stable. */
  neutronsOff: number;
  /** How hard the nucleus shakes, from 0 (stable) to 1. */
  shake: number;
  /** Sound pitches that rise as the neutrons, and the electrons, get closer to right. */
  neutronPitch: number;
  electronPitch: number;
  /** The electron shells, innermost first: electrons held, empty places a neutral atom fills, and extra electrons. */
  shells: ShellView[];
}

export interface ShellView {
  held: number;
  empty: number;
  loose: number;
}

/** A half-life in words, such as "4.5 billion years" or "0.58 milliseconds". */
export const halfLifeText = (seconds: number): string => call('halfLifeText', { seconds });

export function judgeAtom(protons: number, neutrons: number, electrons: number, owned: ReadonlySet<string>): AtomVerdict {
  const v = call<Omit<AtomVerdict, 'element'> & { element: string | null }>('judgeAtom', { p: protons, n: neutrons, e: electrons, owned: [...owned] });
  return { ...v, element: v.element ? BY_SYMBOL.get(v.element)! : null };
}

// ---------- molecules ----------

export interface Bond {
  a: number;
  b: number;
  /** Bond order: 1 single, 2 double, 3 triple. */
  o: number;
}

/** Atoms are element symbols; bonds refer to atoms by index. */
export interface Graph {
  atoms: string[];
  bonds: Bond[];
}

/** Reads the SMILES subset used in data/molecules.json, adding hydrogens as atoms. Throws on anything else. */
export const parseSmiles = (smiles: string): Graph => call('parseSmiles', { smiles });

/** Counts each element, for example { C: 2, H: 6, O: 1 }. */
export function countAtoms(atoms: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const a of atoms) counts[a] = (counts[a] ?? 0) + 1;
  return counts;
}

/** Writes a formula with carbon first, then hydrogen, then the rest alphabetically. */
export const formula = (atoms: readonly string[]): string => call('formula', { atoms });

/** True when both graphs have the same atoms connected in the same way. */
export const sameStructure = (x: Graph, y: Graph): boolean => call('sameStructure', { x, y });

/** Finds the starter molecule with exactly this structure. */
export function identify(graph: Graph): MoleculeData | null {
  const id = call<string | null>('identify', { graph });
  return id ? MOLECULE_BY_ID.get(id)! : null;
}

export type Analysis =
  | { kind: 'open'; atom: number; free: number }
  | { kind: 'over'; atom: number; extra: number }
  | { kind: 'known'; molecule: MoleculeData }
  | { kind: 'unknown' };

export const freePoints = (graph: Graph, atom: number): number => call('freePoints', { graph, atom });

/** Checks one connected group of atoms, following the steps in docs/research.md. */
export function analyse(graph: Graph): Analysis {
  const a = call<Exclude<Analysis, { kind: 'known' }> | { kind: 'known'; molecule: string }>('analyse', { graph });
  return a.kind === 'known' ? { kind: 'known', molecule: MOLECULE_BY_ID.get(a.molecule)! } : a;
}
