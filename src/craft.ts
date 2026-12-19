// Collecting molecules: the one built by hand, plus copies made from atoms in the inventory.
// The rules are in the shared Rust core (core/src/craft.rs).
import { call, change } from './core';
import { moleculeId, type MoleculeData } from './data';
import type { Progress } from './store';

/** The atoms one molecule uses, in the order its formula writes them: [symbol, count]. */
export const recipe = (m: MoleculeData): [string, number][] => call('recipe', { id: moleculeId(m) });

/** What one molecule uses, such as "2 hydrogen atoms and 1 oxygen atom". */
export const recipeText = (m: MoleculeData): string => call('recipeText', { id: moleculeId(m) });

/** How many of this molecule the atoms in the inventory can make. */
export const maxMolecules = (progress: Progress, m: MoleculeData): number => call('maxMolecules', { progress, id: moleculeId(m) });

export type Collected = { ok: true; made: number; first: boolean; have: number; message: string } | { ok: false; message: string };

/**
 * Collects a molecule the player has just built by hand, plus copies, like collecting atoms.
 * The built one's atoms already came out of the inventory when they were placed. Each extra copy uses inventory atoms.
 */
export const collectMolecules = (progress: Progress, m: MoleculeData, count: number): Collected =>
  change('collectMolecules', progress, 'progress', { id: moleculeId(m), count: Math.max(1, Math.floor(count)) });
