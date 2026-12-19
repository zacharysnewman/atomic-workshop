import { expect, it } from 'vitest';
import { MIGRATED_ATOMS, freshProgress, parseProgress } from '../../src/store';

it('starts fresh with no save or a broken one', () => {
  expect(parseProgress(null)).toEqual(freshProgress());
  expect(parseProgress('{oops')).toEqual(freshProgress());
});

it('reads particles, atoms and molecules, dropping unknown ones', () => {
  const p = parseProgress(JSON.stringify({ particles: { p: 3, n: -1, e: 'x' }, bench: { p: 999 }, own: ['H', 'Xx', 'H'], found: ['water', 'nope'] }));
  expect(p.particles).toEqual({ p: 3, n: 0, e: 0 });
  expect(p.bench.p).toBe(118);
  expect(p.own).toEqual(['H']);
  expect(p.found).toEqual(['water']);
});

it("maps the prototype's formula keys to molecule ids, and gives atoms to old saves", () => {
  const p = parseProgress(JSON.stringify({ own: ['H', 'O'], found: ['H2O', 'H2', 'C2H6O'] }));
  expect(p.found).toEqual(['water', 'hydrogen']);
  expect(p.atoms).toEqual({ H: MIGRATED_ATOMS, O: MIGRATED_ATOMS });
});

it('reads atom and molecule counts, and gives back atoms left on the workspace', () => {
  const p = parseProgress(JSON.stringify({ atoms: { H: 3, C: 0, Xx: 4 }, own: ['H'], molecules: { water: 2, nope: 1 }, found: [], placed: ['H', 'O', 'Zz'] }));
  expect(p.atoms).toEqual({ H: 4, O: 1 });
  expect(p.own.sort()).toEqual(['H', 'O']);
  expect(p.molecules).toEqual({ water: 2 });
  expect(p.found).toEqual(['water']);
  expect(p.placed).toEqual([]);
});
