// Making more of a molecule the player has already found, straight from atoms in the inventory. No DOM.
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

export type Made = { ok: true; made: number; message: string } | { ok: false; message: string };

/** Makes `count` of a found molecule from inventory atoms, or says what is missing. */
export function makeMolecules(progress: Progress, m: MoleculeData, count: number): Made {
  const id = moleculeId(m);
  const name = m.name.toLowerCase();
  if (!progress.found.includes(id)) {
    return { ok: false, message: `Build ${name} by hand in the Molecule Builder first. After that you can make more from your atoms.` };
  }
  const want = Math.max(1, Math.floor(count));
  const short = recipe(m)
    .map(([s, n]): [string, number] => [s, n * want - (progress.atoms[s] ?? 0)])
    .filter(([, n]) => n > 0);
  if (short.length) {
    return {
      ok: false,
      message: `You are ${and(short.map(([s, n]) => atomWord(s, n)))} short of making ${want === 1 ? `a ${name} molecule` : `${want} ${name} molecules`}. Build more in the Atom Builder.`,
    };
  }
  for (const [s, n] of recipe(m)) progress.atoms[s] -= n * want;
  const have = (progress.molecules[id] ?? 0) + want;
  progress.molecules[id] = have;
  const used = and(recipe(m).map(([s, n]) => atomWord(s, n * want)));
  return {
    ok: true,
    made: want,
    message: `You made ${want === 1 ? `a ${name} molecule` : `${want} ${name} molecules`} from ${used}. You now have ${have}.`,
  };
}
