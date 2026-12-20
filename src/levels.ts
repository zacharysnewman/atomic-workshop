// The five levels from docs/handoff.md, written in data/levels.json. Goals are hints only: nothing waits for them.
// The goal rules and wording are in the shared Rust core (core/src/levels.rs).
import levelsFile from '../data/levels.json' with { type: 'json' };
import { call } from './core';
import { moleculeId, type MoleculeData } from './data';
import type { Progress } from './store';

export interface Goal {
  id: string;
  done(p: Progress): boolean;
  /** What to do. Element names stay hidden until discovered. */
  label(p: Progress): string;
  /** What to do next, shown while this is the next goal. */
  hint(p: Progress): string;
}

export interface Level {
  number: number;
  title: string;
  /** What the level teaches, shown when it starts. */
  intro: string;
  /** One line shown when the level is complete. */
  learned: string;
  goals: Goal[];
}

/** What the core says about one level for this progress. */
interface LevelView {
  number: number;
  title: string;
  intro: string;
  learned: string;
  goals: { id: string; done: boolean; label: string; hint: string }[];
  next: number | null;
}

const view = (index: number, p: Progress): LevelView => call('levelView', { index, progress: p });

/** Particles collected over all runs needed for level 1. */
export const FIRST_PARTICLES = (levelsFile.levels[0].goals[0] as { count: number }).count;

export const LEVELS: readonly Level[] = levelsFile.levels.map((l, i) => {
  const empty = view(i, freshShape());
  return {
    number: i + 1,
    title: l.title,
    intro: l.intro,
    learned: l.learned,
    goals: empty.goals.map((g, k) => ({
      id: g.id,
      done: (p: Progress) => view(i, p).goals[k].done,
      label: (p: Progress) => view(i, p).goals[k].label,
      hint: (p: Progress) => view(i, p).goals[k].hint,
    })),
  };
});

function freshShape(): Progress {
  return call('freshProgress');
}

/** Atoms still to build before this molecule can be made, counting atoms on the workspace, in formula order. */
export const atomsShort = (p: Progress, m: MoleculeData): Record<string, number> =>
  Object.fromEntries(call<[string, number][]>('atomsShort', { progress: p, id: moleculeId(m) }));

/** True when some element has been collected with two different neutron counts. */
export const hasIsotopes = (p: Progress): boolean => call('hasIsotopes', { progress: p });

export const levelDone = (level: Level, p: Progress) => level.goals.every((g) => g.done(p));

/** How many levels are complete, counting in order from level 1. */
/** The element the current level asks for next, for the Atom Builder's proton guide, or null. */
export const protonGuide = (p: Progress): { target: number; pitch: number } | null => call('protonGuide', { progress: p });

export const levelsComplete = (p: Progress): number => call('levelsComplete', { progress: p });

/** The level being played, or null when all are complete. */
export const currentLevel = (p: Progress): Level | null => LEVELS[levelsComplete(p)] ?? null;

export const nextGoal = (level: Level, p: Progress): Goal | undefined => level.goals.find((g) => !g.done(p));
