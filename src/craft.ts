// Collecting molecules: the one built by hand, plus copies made from atoms in the inventory. No DOM.
import { countAtoms, parseSmiles } from './chem';
import { BY_SYMBOL, moleculeId, type MoleculeData } from './data';
import type { Progress } from './store';

/** The atoms one molecule uses, in the order its formula writes them: [symbol, count]. */
export function recipe(m: MoleculeData): [string, number][] {
  const want = countAtoms(parseSmiles(m.smiles).atoms);
  const order = [...m.formula.matchAll(/[A-Z][a-z]?/g)].map((x) => x[0]);
  return Object.entries(want).sort(([x], [y]) => order.indexOf(x) - order.indexOf(y));
}

const atomWord = (symbol: string, n: number) => `${n} ${BY_SYMBOL.get(symbol)!.name.toLowerCase()} atom${n === 1 ? '' : 's'}`;

/** Joins words as "a", "a and b" or "a, b and c". */
function and(words: string[]): string {
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0];
}

/** What one molecule uses, such as "2 hydrogen atoms and 1 oxygen atom". */
export function recipeText(m: MoleculeData): string {
  return and(recipe(m).map(([s, n]) => atomWord(s, n)));
}

/** How many of this molecule the atoms in the inventory can make. */
export function maxMolecules(progress: Progress, m: MoleculeData): number {
  return Math.min(...recipe(m).map(([s, n]) => Math.floor((progress.atoms[s] ?? 0) / n)));
}

export type Collected = { ok: true; made: number; first: boolean; have: number; message: string } | { ok: false; message: string };

/**
 * Collects a molecule the player has just built by hand, plus copies, like collecting atoms.
 * The built one's atoms already came out of the inventory when they were placed. Each extra copy uses inventory atoms.
 */
export function collectMolecules(progress: Progress, m: MoleculeData, count: number): Collected {
  const id = moleculeId(m);
  const name = m.name.toLowerCase();
  const want = Math.max(1, Math.floor(count));
  const extra = want - 1;
  const short = recipe(m)
    .map(([s, n]): [string, number] => [s, n * extra - (progress.atoms[s] ?? 0)])
    .filter(([, n]) => n > 0);
  if (short.length) {
    return {
      ok: false,
      message: `You are ${and(short.map(([s, n]) => atomWord(s, n)))} short of ${extra} more ${name} molecule${extra === 1 ? '' : 's'}. Collect fewer, or build more atoms in the Atom Builder.`,
    };
  }
  if (extra) for (const [s, n] of recipe(m)) progress.atoms[s] -= n * extra;
  const first = !progress.found.includes(id);
  if (first) progress.found.push(id);
  const have = (progress.molecules[id] ?? 0) + want;
  progress.molecules[id] = have;
  const message = extra
    ? `You collected ${want} ${name} molecules: the one you built, plus ${extra} made from ${and(recipe(m).map(([s, n]) => atomWord(s, n * extra)))}. You now have ${have}.`
    : `${m.name} is in your inventory. You now have ${have}.`;
  return { ok: true, made: want, first, have, message };
}
