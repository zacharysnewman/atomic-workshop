// Moving particles between the inventory and the atom on the bench. Pure, so it can be unit tested.
import { judgeAtom } from './chem';
import { BY_SYMBOL, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, type ElementData } from './data';
import type { Particle } from './collector/game';
import { PARTICLE_LOOK, particleWord } from './look';
import type { Progress } from './store';

const LIMIT: Record<Particle, number> = { p: MAX_PROTONS, n: MAX_NEUTRONS, e: MAX_ELECTRONS };

export const verdict = (progress: Progress) => judgeAtom(progress.bench.p, progress.bench.n, progress.bench.e, new Set(progress.own));

/** Adds (d = 1) or removes (d = -1) one particle. Returns a message saying what went wrong, or null if it worked. */
export function moveParticle(progress: Progress, k: Particle, d: 1 | -1): string | null {
  const name = PARTICLE_LOOK[k].name.toLowerCase();
  if (d > 0) {
    if (progress.bench[k] >= LIMIT[k]) {
      return k === 'p'
        ? `This game stops at ${MAX_PROTONS} protons, which is calcium. Take some away to make a lighter element.`
        : `That's as many ${name} as this game allows. Take some away.`;
    }
    if (progress.particles[k] <= 0) {
      return `You have no ${name} left. Collect more in the Particle Collector, or take some off this atom.`;
    }
    progress.particles[k]--;
    progress.bench[k]++;
  } else {
    if (progress.bench[k] <= 0) return `This atom has no ${name} to take away. Add some first.`;
    progress.bench[k]--;
    progress.particles[k]++;
  }
  return null;
}

/** Puts every particle on the bench back in the inventory. */
export function emptyBench(progress: Progress): void {
  for (const k of ['p', 'n', 'e'] as const) {
    progress.particles[k] += progress.bench[k];
    progress.bench[k] = 0;
  }
}

export interface Collected {
  element: ElementData;
  neutrons: number;
  /** True the first time this element is made. */
  first: boolean;
  message: string;
}

/**
 * Adds the atom on the bench to the inventory. Building it uses up its particles.
 * Returns what was made, or null if there is nothing to collect.
 */
export function collectAtom(progress: Progress): Collected | null {
  const v = verdict(progress);
  if (!v.collect) return null;
  const el = BY_SYMBOL.get(v.collect)!;
  const used = (['p', 'n', 'e'] as const).filter((k) => progress.bench[k]).map((k) => particleWord(k, progress.bench[k]));
  const usedText = used.length > 1 ? `${used.slice(0, -1).join(', ')} and ${used[used.length - 1]}` : used[0];
  const first = !progress.own.includes(v.collect);
  if (first) progress.own.push(v.collect);
  const have = (progress.atoms[v.collect] ?? 0) + 1;
  progress.atoms[v.collect] = have;
  const neutrons = progress.bench.n;
  const iso = `${v.collect}-${el.protons + neutrons}`;
  if (!progress.isotopes.includes(iso)) progress.isotopes.push(iso);
  progress.bench = { p: 0, n: 0, e: 0 };
  const message = first
    ? `${el.name} is in your inventory. Building it used ${usedText}. Build it again to make more.`
    : `Another ${el.name.toLowerCase()} atom. You now have ${have}. Building it used ${usedText}.`;
  return { element: el, neutrons, first, message };
}

/**
 * Puts the last atom built back on the bench, taking its particles from the inventory.
 * Returns a message saying what went wrong, or null if it worked.
 */
export function buildAgain(progress: Progress, recipe: Record<Particle, number>): string | null {
  emptyBench(progress);
  const short = (['p', 'n', 'e'] as const).filter((k) => progress.particles[k] < recipe[k]);
  if (short.length) {
    const missing = short.map((k) => particleWord(k, recipe[k] - progress.particles[k])).join(' and ');
    return `You are ${missing} short of building that again. Collect more in the Particle Collector.`;
  }
  for (const k of ['p', 'n', 'e'] as const) {
    progress.particles[k] -= recipe[k];
    progress.bench[k] = recipe[k];
  }
  return null;
}
