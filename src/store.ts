// Saved progress: collected particles, unlocked atoms and found molecules.
import { BY_SYMBOL, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, MOLECULES, MOLECULE_BY_ID, moleculeId } from './data';
import type { Particle } from './collector/game';

export const SAVE_KEY = 'atom-workshop-v1';

export interface Progress {
  /** Particles in the inventory. */
  particles: Record<Particle, number>;
  /** Particles in the atom on the Atom Builder bench. They come back to the inventory on "Start over". */
  bench: Record<Particle, number>;
  own: string[];
  found: string[];
}

export const freshProgress = (): Progress => ({ particles: { p: 0, n: 0, e: 0 }, bench: { p: 0, n: 0, e: 0 }, own: [], found: [] });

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
