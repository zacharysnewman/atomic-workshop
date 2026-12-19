// Saved progress: particles, atoms and molecules in the inventory, and what has been discovered.
import { call } from './core';
import type { Particle } from './collector/game';

export const SAVE_KEY = 'atom-workshop-v1';

export interface Progress {
  /** Particles in the inventory. */
  particles: Record<Particle, number>;
  /** Particles in the atom on the Atom Builder bench. They come back to the inventory on "Start over". */
  bench: Record<Particle, number>;
  /** Atoms in the inventory, by symbol. Crafting adds one; placing one in the Molecule Builder uses it. */
  atoms: Record<string, number>;
  /** Elements discovered so far. Their names are shown from then on. */
  own: string[];
  /** Molecules in the inventory, by id. */
  molecules: Record<string, number>;
  /** Molecules discovered so far, by id. */
  found: string[];
  /** Atoms sitting in the Molecule Builder. A reload gives them back to the inventory. */
  placed: string[];
  /** Particles collected over all runs. */
  collected: number;
  /** Things the player has tried, for level goals: 'ion' and 'unstable'. */
  flags: string[];
  /** Every isotope collected, such as "H-2". */
  isotopes: string[];
  /** Levels whose completion has been celebrated. */
  levelsShown: number;
}

export const freshProgress = (): Progress => ({
  particles: { p: 0, n: 0, e: 0 },
  bench: { p: 0, n: 0, e: 0 },
  atoms: {},
  own: [],
  molecules: {},
  found: [],
  placed: [],
  collected: 0,
  flags: [],
  isotopes: [],
  levelsShown: 0,
});

export { MIGRATED_ATOMS } from './data';

/**
 * Reads a save, dropping anything unknown. A broken save starts fresh. The prototype saved molecules by formula,
 * so those are mapped to ids. The rules are in the shared Rust core (core/src/progress.rs).
 */
export const parseProgress = (raw: string | null): Progress => call('parseProgress', { raw });

export function loadProgress(): Progress {
  try {
    return parseProgress(localStorage.getItem(SAVE_KEY));
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    // Private browsing can block storage. The game still works for this visit.
  }
}
