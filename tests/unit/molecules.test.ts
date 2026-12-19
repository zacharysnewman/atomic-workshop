import { describe, expect, it } from 'vitest';
import { analyse, countAtoms, formula, identify, parseSmiles, sameStructure, type Graph } from '../../src/chem';
import { collectMolecules, maxMolecules, recipe, recipeText } from '../../src/craft';
import { BY_SYMBOL, MOLECULES, moleculeId, points } from '../../src/data';
import { freshProgress } from '../../src/store';

const parseFormula = (f: string) => Object.fromEntries([...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].map(([, s, n]) => [s, Number(n || 1)]));

/** Shuffles atom order, so matching cannot depend on the order atoms were placed. */
function shuffled(g: Graph, seed: number): Graph {
  const order = g.atoms.map((_, i) => i).sort((a, b) => ((a * 7919 + seed) % 13) - ((b * 7919 + seed) % 13));
  const where = new Map(order.map((old, i) => [old, i]));
  return { atoms: order.map((i) => g.atoms[i]), bonds: g.bonds.map((b) => ({ a: where.get(b.b)!, b: where.get(b.a)!, o: b.o })) };
}

it('has 25 starter molecules with unique ids', () => {
  expect(MOLECULES).toHaveLength(25);
  expect(new Set(MOLECULES.map(moleculeId)).size).toBe(25);
});

describe.each(MOLECULES.map((m) => [m.name, m] as const))('%s', (_, m) => {
  const g = parseSmiles(m.smiles);

  it('can be made again from inventory atoms once found, and says what is missing', () => {
    const id = moleculeId(m);
    const want = parseFormula(m.formula);
    expect(Object.fromEntries(recipe(m))).toEqual(want);
    // In formula order, such as hydrogen before oxygen in water.
    expect(recipe(m).map(([sym]) => sym)).toEqual(Object.keys(want));
    expect(recipeText(m)).toContain(BY_SYMBOL.get(recipe(m)[0][0])!.name.toLowerCase());

    const p = freshProgress();
    // Atoms for 3, plus one spare of the first element.
    p.atoms = Object.fromEntries(Object.entries(want).map(([sym, n]) => [sym, n * 3]));
    p.atoms[recipe(m)[0][0]] += 1;
    expect(maxMolecules(p, m)).toBe(3);
    // Collecting the hand-built one plus 4 copies needs atoms for 4: one short.
    const short = collectMolecules(p, m, 5);
    expect(short.ok).toBe(false);
    expect(short.message).toContain(`short of 4 more ${m.name.toLowerCase()} molecules`);
    expect(short.message).toContain('Atom Builder');
    expect(p.atoms[recipe(m)[0][0]]).toBe(want[recipe(m)[0][0]] * 3 + 1);
    expect(p.found).toEqual([]);

    // The built one plus 3 copies: the first collect is a discovery.
    const made = collectMolecules(p, m, 4);
    expect(made).toMatchObject({ ok: true, made: 4, first: true, have: 4 });
    expect(made.message).toContain('the one you built, plus 3 made from');
    expect(p.found).toEqual([id]);
    expect(p.molecules[id]).toBe(4);
    expect(maxMolecules(p, m)).toBe(0);
    expect(Object.values(p.atoms).reduce((a, b) => a + b, 0)).toBe(1);

    // Just the built one, needing no spare atoms.
    const one = collectMolecules(p, m, 1);
    expect(one).toMatchObject({ ok: true, made: 1, first: false, have: 5 });
    expect(one.message).toBe(`${m.name} is in your inventory. You now have 5.`);
  });

  it('has the atoms its formula says', () => {
    expect(countAtoms(g.atoms)).toEqual(parseFormula(m.formula));
  });

  it('uses every connection point exactly', () => {
    for (const s of g.atoms) expect(BY_SYMBOL.get(s)?.connectionPoints, s).toBeGreaterThan(0);
    g.atoms.forEach((s, i) => {
      const used = g.bonds.filter((b) => b.a === i || b.b === i).reduce((t, b) => t + b.o, 0);
      expect(used, `${s} in ${m.name}`).toBe(points(s));
    });
  });

  it('is recognised by name, however the atoms were placed', () => {
    expect(analyse(g)).toEqual({ kind: 'known', molecule: m });
    for (const seed of [1, 5, 11]) expect(identify(shuffled(g, seed))).toBe(m);
  });

  it('has a fact to show', () => {
    expect(m.fact.length).toBeGreaterThan(10);
    expect(m.fact).not.toMatch(/\b(wants?|needs?)\b/i);
  });
});

describe('molecule checks', () => {
  it('tells ethanol and dimethyl ether apart', () => {
    const ethanol = parseSmiles('CCO');
    const ether = parseSmiles('COC');
    expect(formula(ethanol.atoms)).toBe(formula(ether.atoms));
    expect(sameStructure(ethanol, ether)).toBe(false);
    expect(identify(ethanol)?.name).toBe('Ethanol');
    expect(identify(ether)?.name).toBe('Dimethyl ether');
  });

  it('names the atom with free connection points', () => {
    const r = analyse({ atoms: ['O', 'H'], bonds: [{ a: 0, b: 1, o: 1 }] });
    expect(r).toEqual({ kind: 'open', atom: 0, free: 1 });
  });

  it('finds an atom with too many bonds', () => {
    const r = analyse({ atoms: ['H', 'O'], bonds: [{ a: 0, b: 1, o: 2 }] });
    expect(r).toEqual({ kind: 'over', atom: 0, extra: 1 });
  });

  it('reports a complete structure that is not in the catalogue', () => {
    expect(analyse(parseSmiles('OOO'))).toEqual({ kind: 'unknown' });
  });

  it('keeps salt out: sodium and chlorine make no molecule here', () => {
    expect(points('Na')).toBe(0);
    expect(MOLECULES.some((m) => /Na/.test(m.formula))).toBe(false);
  });
});
