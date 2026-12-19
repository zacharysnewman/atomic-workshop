import { expect, it } from 'vitest';
import { freshProgress, parseProgress } from '../../src/store';

it('starts fresh with no save or a broken one', () => {
  expect(parseProgress(null)).toEqual(freshProgress());
  expect(parseProgress('{oops')).toEqual(freshProgress());
});

it('reads particles, atoms and molecules, dropping unknown ones', () => {
  const p = parseProgress(JSON.stringify({ particles: { p: 3, n: -1, e: 'x' }, bench: { p: 99 }, own: ['H', 'Xx', 'H'], found: ['water', 'nope'] }));
  expect(p.particles).toEqual({ p: 3, n: 0, e: 0 });
  expect(p.bench.p).toBe(20);
  expect(p.own).toEqual(['H']);
  expect(p.found).toEqual(['water']);
});

it("maps the prototype's formula keys to molecule ids", () => {
  const p = parseProgress(JSON.stringify({ own: ['H', 'O'], found: ['H2O', 'H2', 'C2H6O'] }));
  expect(p.found).toEqual(['water', 'hydrogen']);
});
