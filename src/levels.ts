// The five levels from docs/handoff.md. Pure, so every goal can be unit tested.
// Goals are hints only: nothing in the game waits for them.
import { countAtoms, parseSmiles, sub } from './chem';
import { BY_SYMBOL, MOLECULE_BY_ID, moleculeId, type MoleculeData } from './data';
import type { Progress } from './store';

export type Where = 'C' | 'A' | 'M';

export interface Goal {
  id: string;
  done(p: Progress): boolean;
  /** What to do. Element names stay hidden until discovered. */
  label(p: Progress): string;
  /** Where to go and what to do next, shown while this is the next goal. */
  hint(p: Progress): string;
  where(p: Progress): Where;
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

/** Particles collected over all runs needed for level 1. */
export const FIRST_PARTICLES = 10;

const known = (p: Progress, s: string) => p.own.includes(s);
const elementName = (p: Progress, s: string) => {
  const el = BY_SYMBOL.get(s)!;
  return known(p, s) ? el.name.toLowerCase() : `element ${el.protons}`;
};
const enoughParticles = (p: Progress, protons: number, neutrons: number) =>
  p.particles.p + p.bench.p >= protons && p.particles.e + p.bench.e >= protons && p.particles.n + p.bench.n >= neutrons;

function craftHint(p: Progress, s: string): string {
  const el = BY_SYMBOL.get(s)!;
  const z = el.protons;
  const n = Math.min(...el.stableNeutrons);
  if (!enoughParticles(p, z, n)) {
    return `Collect more particles first. ${elementName(p, s).replace(/^e/, 'E')} takes ${z} proton${z > 1 ? 's' : ''}, ${z} electron${z > 1 ? 's' : ''} and some neutrons.`;
  }
  return `In the Atom Builder, give it ${z} proton${z > 1 ? 's' : ''} and ${z} electron${z > 1 ? 's' : ''}${z > 1 ? ', then add neutrons until the nucleus is stable' : ''}.`;
}

function craft(symbols: string[]): Goal {
  return {
    id: `craft-${symbols.join('-')}`,
    done: (p) => symbols.every((s) => known(p, s)),
    label: (p) => {
      const names = symbols.map((s) => elementName(p, s));
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
      return `Craft ${list}`;
    },
    hint: (p) => craftHint(p, symbols.find((s) => !known(p, s)) ?? symbols[0]),
    where: (p) => {
      const s = symbols.find((x) => !known(p, x)) ?? symbols[0];
      const el = BY_SYMBOL.get(s)!;
      return enoughParticles(p, el.protons, Math.min(...el.stableNeutrons)) ? 'A' : 'C';
    },
  };
}

/** Atoms still to build before this molecule can be made, counting atoms on the workspace. */
export function atomsShort(p: Progress, m: MoleculeData): Record<string, number> {
  const want = countAtoms(parseSmiles(m.smiles).atoms);
  const short: Record<string, number> = {};
  // In the order the formula writes them, such as hydrogen then oxygen for H2O.
  const order = [...m.formula.matchAll(/[A-Z][a-z]?/g)].map((x) => x[0]);
  for (const [s, n] of Object.entries(want).sort(([x], [y]) => order.indexOf(x) - order.indexOf(y))) {
    const have = (p.atoms[s] ?? 0) + p.placed.filter((x) => x === s).length;
    if (have < n) short[s] = n - have;
  }
  return short;
}

function make(ids: string[], tip = ''): Goal {
  const mols = ids.map((id) => MOLECULE_BY_ID.get(id)!);
  const next = (p: Progress) => mols.find((m) => !p.found.includes(moleculeId(m))) ?? mols[0];
  return {
    id: `make-${ids.join('-')}`,
    done: (p) => ids.every((id) => p.found.includes(id)),
    label: () => `Make ${mols.map((m) => `${m.name.toLowerCase()} (${sub(m.formula)})`).join(', ').replace(/, ([^,]*)$/, ' and $1')}`,
    hint: (p) => {
      const m = next(p);
      const short = atomsShort(p, m);
      const missing = Object.entries(short).map(([s, n]) => `${n} ${elementName(p, s)}`);
      if (missing.length) return `${m.name} takes atoms you don't have yet. Build ${missing.join(' and ')} more in the Atom Builder.`;
      return `In the Molecule Builder, make ${m.name.toLowerCase()}: ${sub(m.formula)}.${tip}`;
    },
    where: (p) => (Object.keys(atomsShort(p, next(p))).length ? 'A' : 'M'),
  };
}

/** True when some element has been collected with two different neutron counts. */
export function hasIsotopes(p: Progress): boolean {
  const seen = new Map<string, Set<string>>();
  for (const iso of p.isotopes) {
    const [s] = iso.split('-');
    if (!seen.has(s)) seen.set(s, new Set());
    seen.get(s)!.add(iso);
  }
  return [...seen.values()].some((set) => set.size > 1);
}

export const LEVELS: readonly Level[] = [
  {
    number: 1,
    title: 'Build your first atoms',
    intro:
      'Every atom has a nucleus of protons, with electrons around it. The number of protons decides which element it is. Collect particles, then build atoms from them.',
    learned: 'Protons decide the element, and electrons decide the charge.',
    goals: [
      {
        id: 'collect',
        done: (p) => p.collected >= FIRST_PARTICLES,
        label: () => `Collect ${FIRST_PARTICLES} particles`,
        hint: (p) => `In the Particle Collector, start a run. ${Math.max(0, FIRST_PARTICLES - p.collected)} to go.`,
        where: () => 'C',
      },
      craft(['H']),
      {
        id: 'ion',
        done: (p) => p.flags.includes('ion'),
        label: () => 'Make an ion: an atom with more or fewer electrons than protons',
        hint: () => 'In the Atom Builder, give an atom one electron more or less than its protons. It becomes an ion, with an electric charge.',
        where: () => 'A',
      },
      craft(['He']),
    ],
  },
  {
    number: 2,
    title: 'Stabilise the nucleus',
    intro:
      'Protons push each other apart. Neutrons add to the strong nuclear force that holds the nucleus together, without adding charge. Only some neutron counts give a stable nucleus.',
    learned: 'Neutrons hold the nucleus together, and isotopes of an element differ only in their neutrons.',
    goals: [
      {
        id: 'unstable',
        done: (p) => p.flags.includes('unstable'),
        label: () => 'Find an unstable nucleus',
        hint: () => 'In the Atom Builder, give an atom too few or too many neutrons and watch the nucleus wobble.',
        where: () => 'A',
      },
      {
        id: 'isotopes',
        done: hasIsotopes,
        label: () => 'Collect two isotopes of one element',
        hint: () =>
          'Isotopes have the same protons but different neutrons. Build an element you know with a different stable neutron count, then collect it. Hydrogen with one neutron works.',
        where: (p) => (p.particles.p + p.particles.n + p.particles.e >= 3 ? 'A' : 'C'),
      },
      craft(['C', 'N', 'O']),
    ],
  },
  {
    number: 3,
    title: 'Make your first molecules',
    intro:
      'A molecule is a group of atoms held together by bonds. In a bond, two nuclei are attracted to the electrons they share. A molecule is finished when no connection points are left free.',
    learned: 'In a bond, two nuclei share electrons. Two atoms can share one, two or three bonds.',
    goals: [
      make(['hydrogen']),
      make(['oxygen'], ' Join the two atoms again to add a second bond.'),
      make(['nitrogen'], ' Join the two atoms three times for a triple bond.'),
    ],
  },
  {
    number: 4,
    title: 'Mix elements',
    intro:
      'Molecules can join different elements. Each element makes a set number of bonds: oxygen two, nitrogen three and carbon four. That fixes how many hydrogens each one holds.',
    learned: "Each element makes a set number of bonds, and that fixes a molecule's formula.",
    goals: [make(['water']), make(['ammonia']), make(['methane']), make(['carbon-dioxide'], ' Carbon makes a double bond with each oxygen.')],
  },
  {
    number: 5,
    title: 'Same atoms, different molecule',
    intro:
      'Molecules are told apart by how their atoms connect, not only by which atoms they have. Ethanol and dimethyl ether both have two carbons, six hydrogens and one oxygen.',
    learned: 'Molecules with the same atoms can be different substances, depending on how the atoms connect.',
    goals: [
      make(['ethanol'], ' The oxygen goes at the end of the chain: C–C–O.'),
      make(['dimethyl-ether'], ' Same atoms as ethanol, but the oxygen goes between the carbons: C–O–C.'),
    ],
  },
];

export const levelDone = (level: Level, p: Progress) => level.goals.every((g) => g.done(p));

/** How many levels are complete, counting in order from level 1. */
export function levelsComplete(p: Progress): number {
  let n = 0;
  while (n < LEVELS.length && levelDone(LEVELS[n], p)) n++;
  return n;
}

/** The level being played, or null when all are complete. */
export const currentLevel = (p: Progress): Level | null => LEVELS[levelsComplete(p)] ?? null;

export const nextGoal = (level: Level, p: Progress): Goal | undefined => level.goals.find((g) => !g.done(p));
