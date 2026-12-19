import { describe, expect, it } from 'vitest';
import { analyse, countAtoms, formula, identify, parseSmiles, sameStructure, type Graph } from '../../src/chem';
import { BY_SYMBOL, MOLECULES, moleculeId, points } from '../../src/data';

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
