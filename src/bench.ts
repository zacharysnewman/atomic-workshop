// Moving particles between the inventory and the atom on the bench.
// The rules are in the shared Rust core (core/src/bench.rs); these calls copy its changes into `progress`.
import { judgeAtom } from './chem';
import { call, change } from './core';
import { BY_SYMBOL, type ElementData } from './data';
import type { Particle } from './collector/game';
import type { Progress } from './store';

export const verdict = (progress: Progress) => judgeAtom(progress.bench.p, progress.bench.n, progress.bench.e, new Set(progress.own));

/** Adds (d = 1) or removes (d = -1) one particle. Returns a message saying what went wrong, or null if it worked. */
export const moveParticle = (progress: Progress, k: Particle, d: 1 | -1): string | null => change('moveParticle', progress, 'progress', { k, d });

/** Records what the player has tried (an ion, an unstable nucleus) for the level goals. Returns true if anything new was noted. */
export const noteTried = (progress: Progress): boolean => change('noteTried', progress, 'progress');

/** Puts every particle on the bench back in the inventory. */
export function emptyBench(progress: Progress): void {
  change('emptyBench', progress, 'progress');
}

export interface Collected {
  element: ElementData;
  neutrons: number;
  /** True the first time this element is made. */
  first: boolean;
  /** How many atoms were made. */
  made: number;
  message: string;
}

/**
 * How many copies of the atom on the bench can be collected at once: the one on the bench,
 * plus as many more as the particles in the inventory allow. 0 when the bench can't be collected.
 */
export const maxCollect = (progress: Progress): number => call('maxCollect', { progress });

/**
 * Collects the atom on the bench, and `count - 1` more built from the inventory (see maxCollect).
 * Building them uses up their particles. Returns what was made, or null if there is nothing to collect.
 */
export function collectAtom(progress: Progress, count = 1): Collected | null {
  const c = change<(Omit<Collected, 'element'> & { element: string }) | null>('collectAtom', progress, 'progress', { count: Math.max(1, Math.floor(count)) });
  return c && { ...c, element: BY_SYMBOL.get(c.element)! };
}

/**
 * Puts the last atom built back on the bench, taking its particles from the inventory.
 * Returns a message saying what went wrong, or null if it worked.
 */
export const buildAgain = (progress: Progress, recipe: Record<Particle, number>): string | null => change('buildAgain', progress, 'progress', { recipe });
