// Pure chemistry rules: no DOM here, so every rule can be unit tested.
import { BY_PROTONS, MAX_PROTONS, MOLECULES, craftNeutrons, points, type ElementData, type MoleculeData } from './data';

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (text: string | number): string => String(text).replace(/\d/g, (d) => SUBSCRIPTS[+d]);

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Lists numbers as "18 or 20" or "20, 22 or 24". */
export function listOr(values: readonly number[]): string {
  if (values.length < 2) return values.join('');
  return `${values.slice(0, -1).join(', ')} or ${values[values.length - 1]}`;
}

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
}

/** True for the neutron counts the game accepts: see craftNeutrons in data.ts. */
export function isStable(element: ElementData, neutrons: number): boolean {
  return craftNeutrons(element).includes(neutrons);
}

const ROUND = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en') : String(+n.toPrecision(2)));

/** A half-life in words, such as "4.5 billion years" or "0.58 milliseconds". */
export function halfLifeText(seconds: number): string {
  const YEAR = 31_557_600;
  const units: [number, string][] = [
    [YEAR * 1e9, 'billion years'],
    [YEAR * 1e6, 'million years'],
    [YEAR, 'years'],
    [86_400, 'days'],
    [3_600, 'hours'],
    [60, 'minutes'],
    [1, 'seconds'],
    [1e-3, 'milliseconds'],
  ];
  if (seconds >= YEAR * 1e12) return `${ROUND(seconds / YEAR / 1e18)} billion billion years`;
  for (const [size, word] of units) if (seconds >= size) return `${ROUND(seconds / size)} ${word}`;
  return `${ROUND(seconds * 1e6)} microseconds`;
}

export function isotopeName(element: ElementData, neutrons: number): string {
  return `${element.name.toLowerCase()}-${element.protons + neutrons}`;
}

export function judgeAtom(protons: number, neutrons: number, electrons: number, owned: ReadonlySet<string>): AtomVerdict {
  const element = BY_PROTONS.get(protons) ?? null;
  const massNumber = protons + neutrons;
  const charge = protons - electrons;
  const base = { element, massNumber, charge, collect: null, radioactive: false };
  if (!protons || !element) {
    return {
      ...base,
      status: 'empty',
      stable: false,
      message:
        protons > MAX_PROTONS
          ? `This game stops at ${MAX_PROTONS} protons. Take some away.`
          : 'Add a proton to start an atom. The number of protons decides the element.',
    };
  }
  // Until the player has crafted an element, its name stays a surprise.
  const known = owned.has(element.symbol);
  const label = known ? element.name.toLowerCase() : `element ${protons}`;
  const stableCounts = craftNeutrons(element);
  const lasting = element.longestLived;
  const lo = Math.min(...stableCounts);
  const hi = Math.max(...stableCounts);
  if (neutrons < lo) {
    return {
      ...base,
      status: 'too-few-neutrons',
      stable: false,
      message: `${known ? `${element.name}'s` : 'This'} nucleus is wobbling. Protons push each other apart, so add neutrons to help hold it together. ${lo - neutrons === 1 ? 'One more neutron reaches' : `${lo - neutrons} more neutrons reach`} the lightest ${lasting ? 'longest-lasting' : 'stable'} form.${lasting && neutrons >= lo - 3 ? ` ${known ? element.name : 'This element'} has no stable form; its longest-lasting one has ${lo} neutrons.` : ''}`,
    };
  }
  if (neutrons > hi) {
    return {
      ...base,
      status: 'too-many-neutrons',
      stable: false,
      message: `Too many neutrons. This ${known ? `${label} ` : ''}nucleus is unstable, so take some away. ${neutrons - hi === 1 ? 'Taking away one reaches' : `Taking away ${neutrons - hi} reaches`} the heaviest ${lasting ? 'longest-lasting' : 'stable'} form.${lasting && neutrons <= hi + 3 ? ` Its longest-lasting form has ${hi} neutrons.` : ''}`,
    };
  }
  if (!isStable(element, neutrons)) {
    return {
      ...base,
      status: 'unstable-gap',
      stable: false,
      message: `${known ? isotopeName(element, neutrons) : 'This nucleus'} is unstable, even though ${label} has stable forms on either side. Stable ${label} has ${listOr(stableCounts)} neutrons, so add or take away one.`,
    };
  }
  const radioactive = !!lasting;
  const decay = lasting ? ` It is radioactive: half of any sample decays in ${halfLifeText(lasting.halfLifeSeconds)}.` : '';
  if (charge) {
    const start = known ? `This is ${label}, but it has` : 'This atom has';
    return {
      ...base,
      status: 'charged',
      stable: true,
      radioactive,
      message:
        charge > 0
          ? `${start} ${plural(charge, 'more proton')} than electrons. Add electrons to make it neutral.`
          : `${start} ${plural(-charge, 'extra electron')}. Take some away to make it neutral.`,
    };
  }
  if (known) {
    return {
      ...base,
      status: 'ready',
      stable: true,
      radioactive,
      collect: element.symbol,
      message: radioactive
        ? `That's ${isotopeName(element, neutrons)}, neutral and the longest-lasting form of ${label}.${decay} Collect it to add another ${label} atom to your inventory.`
        : `That's ${isotopeName(element, neutrons)}, stable and neutral. Collect it to add another ${label} atom to your inventory.`,
    };
  }
  return {
    ...base,
    status: 'ready',
    stable: true,
    radioactive,
    collect: element.symbol,
    message: radioactive
      ? `You made a neutral atom with ${plural(protons, 'proton')} and mass number ${massNumber}. This element has no stable form, but this is the one that lasts longest.${decay} Collect it to discover which element it is.`
      : `You made a stable, neutral atom with ${plural(protons, 'proton')} and mass number ${massNumber}. Collect it to discover which element it is.`,
  };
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

const ORGANIC = ['Cl', 'Br', 'B', 'C', 'N', 'O', 'P', 'S', 'F', 'I'];
const BOND_ORDER: Record<string, number> = { '-': 1, '=': 2, '#': 3 };

/**
 * Parses the small SMILES subset used in data/molecules.json: plain and bracketed atoms,
 * single, double and triple bonds, and branches. Implicit hydrogens follow the game's
 * connection points. Hydrogens are added as atoms.
 */
export function parseSmiles(smiles: string): Graph {
  const atoms: string[] = [];
  const bonds: Bond[] = [];
  const explicitH: number[] = [];
  const bracket: boolean[] = [];
  const stack: number[] = [];
  let prev = -1;
  let order = 1;
  let i = 0;
  const addAtom = (symbol: string, hydrogens: number, isBracket: boolean) => {
    const index = atoms.length;
    atoms.push(symbol);
    explicitH.push(hydrogens);
    bracket.push(isBracket);
    if (prev >= 0) bonds.push({ a: prev, b: index, o: order });
    prev = index;
    order = 1;
  };
  while (i < smiles.length) {
    const c = smiles[i];
    if (c in BOND_ORDER) {
      order = BOND_ORDER[c];
      i++;
    } else if (c === '(') {
      stack.push(prev);
      i++;
    } else if (c === ')') {
      const top = stack.pop();
      if (top === undefined) throw new Error(`Unbalanced ")" in ${smiles}`);
      prev = top;
      i++;
    } else if (c === '[') {
      const end = smiles.indexOf(']', i);
      const m = /^([A-Z][a-z]?)(?:H(\d*))?$/.exec(smiles.slice(i + 1, end));
      if (end < 0 || !m) throw new Error(`Cannot read bracket atom in ${smiles}`);
      addAtom(m[1], m[0].includes('H') && m[1] !== 'H' ? Number(m[2] || 1) : 0, true);
      i = end + 1;
    } else {
      const symbol = ORGANIC.find((s) => smiles.startsWith(s, i));
      if (!symbol) throw new Error(`Cannot read "${c}" in ${smiles}`);
      addAtom(symbol, 0, false);
      i += symbol.length;
    }
  }
  const heavy = atoms.length;
  for (let k = 0; k < heavy; k++) {
    const used = bonds.filter((b) => b.a === k || b.b === k).reduce((s, b) => s + b.o, 0);
    const hydrogens = bracket[k] ? explicitH[k] : Math.max(0, points(atoms[k]) - used);
    for (let h = 0; h < hydrogens; h++) {
      atoms.push('H');
      bonds.push({ a: k, b: atoms.length - 1, o: 1 });
    }
  }
  return { atoms, bonds };
}

/** Counts each element, for example { C: 2, H: 6, O: 1 }. */
export function countAtoms(atoms: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const a of atoms) counts[a] = (counts[a] ?? 0) + 1;
  return counts;
}

/** Writes a formula with carbon first, then hydrogen, then the rest alphabetically. */
export function formula(atoms: readonly string[]): string {
  const counts = countAtoms(atoms);
  const order = Object.keys(counts).sort((x, y) => {
    const rank = (s: string) => ('C' in counts ? (s === 'C' ? 0 : s === 'H' ? 1 : 2) : 2);
    return rank(x) - rank(y) || x.localeCompare(y);
  });
  return order.map((s) => s + (counts[s] > 1 ? counts[s] : '')).join('');
}

function neighbours(g: Graph): Map<number, number>[] {
  const adj = g.atoms.map(() => new Map<number, number>());
  for (const b of g.bonds) {
    adj[b.a].set(b.b, (adj[b.a].get(b.b) ?? 0) + b.o);
    adj[b.b].set(b.a, (adj[b.b].get(b.a) ?? 0) + b.o);
  }
  return adj;
}

/** True when both graphs have the same atoms connected in the same way. */
export function sameStructure(x: Graph, y: Graph): boolean {
  if (x.atoms.length !== y.atoms.length) return false;
  const ax = neighbours(x);
  const ay = neighbours(y);
  const signature = (g: Graph, adj: Map<number, number>[], i: number) =>
    g.atoms[i] + ':' + [...adj[i]].map(([j, o]) => g.atoms[j] + o).sort().join(',');
  const sx = x.atoms.map((_, i) => signature(x, ax, i));
  const sy = y.atoms.map((_, i) => signature(y, ay, i));
  if ([...sx].sort().join('|') !== [...sy].sort().join('|')) return false;
  const map = new Array<number>(x.atoms.length).fill(-1);
  const used = new Array<boolean>(y.atoms.length).fill(false);
  const place = (i: number): boolean => {
    if (i === x.atoms.length) return true;
    for (let j = 0; j < y.atoms.length; j++) {
      if (used[j] || sx[i] !== sy[j]) continue;
      let fits = true;
      for (const [k, o] of ax[i]) {
        if (k < i && ay[j].get(map[k]) !== o) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;
      map[i] = j;
      used[j] = true;
      if (place(i + 1)) return true;
      used[j] = false;
    }
    map[i] = -1;
    return false;
  };
  return place(0);
}

const CATALOGUE = MOLECULES.map((m) => ({ molecule: m, graph: parseSmiles(m.smiles) }));

/** Finds the starter molecule with exactly this structure. */
export function identify(g: Graph): MoleculeData | null {
  return CATALOGUE.find((c) => sameStructure(c.graph, g))?.molecule ?? null;
}

export type Analysis =
  | { kind: 'open'; atom: number; free: number }
  | { kind: 'over'; atom: number; extra: number }
  | { kind: 'known'; molecule: MoleculeData }
  | { kind: 'unknown' };

export function freePoints(g: Graph, atom: number): number {
  return points(g.atoms[atom]) - g.bonds.reduce((s, b) => s + (b.a === atom || b.b === atom ? b.o : 0), 0);
}

/** Checks one connected group of atoms, following the steps in docs/research.md. */
export function analyse(g: Graph): Analysis {
  for (let i = 0; i < g.atoms.length; i++) {
    const free = freePoints(g, i);
    if (free < 0) return { kind: 'over', atom: i, extra: -free };
  }
  for (let i = 0; i < g.atoms.length; i++) {
    const free = freePoints(g, i);
    if (free > 0) return { kind: 'open', atom: i, free };
  }
  const molecule = identify(g);
  return molecule ? { kind: 'known', molecule } : { kind: 'unknown' };
}
