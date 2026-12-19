// Saved progress: particles, atoms and molecules in the inventory, and what has been discovered.
import { BY_SYMBOL, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, MOLECULES, MOLECULE_BY_ID, moleculeId } from './data';
import type { Particle } from './collector/game';
import { levelsComplete } from './levels';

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

const strings = (v: unknown, valid: (s: string) => boolean): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && valid(s)))] : [];

/** Atoms given for each element discovered in a save from before atoms were counted. */
export const MIGRATED_ATOMS = 2;

function counts(v: unknown, valid: (k: string) => boolean): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (valid(k) && count(n)) out[k] = count(n);
  return out;
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Reads a save, dropping anything unknown. The prototype saved molecules by formula, so those are mapped to ids. */
export function parseProgress(raw: string | null): Progress {
  const progress = freshProgress();
  if (!raw) return progress;
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof Progress, unknown>>;
    if (o.particles && typeof o.particles === 'object') {
      const p = o.particles as Record<string, unknown>;
      progress.particles = { p: count(p.p), n: count(p.n), e: count(p.e) };
    }
    if (o.bench && typeof o.bench === 'object') {
      const b = o.bench as Record<string, unknown>;
      progress.bench = { p: Math.min(count(b.p), MAX_PROTONS), n: Math.min(count(b.n), MAX_NEUTRONS), e: Math.min(count(b.e), MAX_ELECTRONS) };
    }
    if (Array.isArray(o.own)) progress.own = [...new Set(o.own.filter((s): s is string => typeof s === 'string' && BY_SYMBOL.has(s)))];
    if (Array.isArray(o.found)) {
      const ids = o.found.map((f) => {
        if (typeof f !== 'string') return null;
        if (MOLECULE_BY_ID.has(f)) return f;
        const byFormula = MOLECULES.filter((m) => m.formula === f);
        return byFormula.length === 1 ? moleculeId(byFormula[0]) : null;
      });
      progress.found = [...new Set(ids.filter((s): s is string => !!s))];
    }
    if (o.atoms === undefined) {
      // Older saves unlocked atoms for good. Give a few of each instead.
      for (const s of progress.own) progress.atoms[s] = MIGRATED_ATOMS;
    } else {
      progress.atoms = counts(o.atoms, (k) => BY_SYMBOL.has(k));
    }
    progress.molecules = counts(o.molecules, (k) => MOLECULE_BY_ID.has(k));
    if (Array.isArray(o.placed)) {
      for (const s of o.placed) if (typeof s === 'string' && BY_SYMBOL.has(s)) progress.atoms[s] = (progress.atoms[s] ?? 0) + 1;
    }
    // Anything in the inventory counts as discovered.
    for (const s of Object.keys(progress.atoms)) if (!progress.own.includes(s)) progress.own.push(s);
    for (const id of Object.keys(progress.molecules)) if (!progress.found.includes(id)) progress.found.push(id);
    progress.collected = count(o.collected);
    progress.flags = strings(o.flags, (s) => s === 'ion' || s === 'unstable');
    progress.isotopes = strings(o.isotopes, (s) => /^[A-Z][a-z]?-\d+$/.test(s) && BY_SYMBOL.has(s.split('-')[0]));
    // Saves from before levels existed don't celebrate the levels they had already finished.
    progress.levelsShown = o.levelsShown === undefined ? levelsComplete(progress) : Math.min(count(o.levelsShown), levelsComplete(progress));
  } catch {
    // A broken save starts fresh.
  }
  return progress;
}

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
