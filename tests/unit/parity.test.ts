// Writes the fixtures the Rust core (core/) is tested against, and fails if they are out of date.
// Regenerate them with `npm run parity` after changing a rule or a message.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { collectAtom, buildAgain, emptyBench, maxCollect, moveParticle } from '../../src/bench';
import { analyse, formula, halfLifeText, judgeAtom, parseSmiles, sameStructure, type Graph } from '../../src/chem';
import { collectMolecules, maxMolecules, recipe, recipeText } from '../../src/craft';
import { ELEMENTS, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, MOLECULES, craftNeutrons, moleculeId } from '../../src/data';
import { freshProgress, type Progress } from '../../src/store';
import type { Particle } from '../../src/collector/game';

const FILE = fileURLToPath(new URL('../../core/tests/fixtures/parity.json', import.meta.url));

/** Neutron counts worth checking for an element: around its forms, the gaps between them, and far off. */
function neutronCases(stable: number[]): number[] {
  const lo = Math.min(...stable);
  const hi = Math.max(...stable);
  const gaps = [];
  for (let n = lo; n <= hi; n++) if (!stable.includes(n)) gaps.push(n);
  return [...new Set([0, lo - 4, lo - 3, lo - 1, ...stable, ...gaps.slice(0, 2), hi + 1, hi + 3, hi + 4, MAX_NEUTRONS])]
    .filter((n) => n >= 0 && n <= MAX_NEUTRONS)
    .sort((a, b) => a - b);
}

function judgeCases() {
  const cases: { p: number; n: number; e: number; owned: string[]; verdict: unknown }[] = [];
  const add = (p: number, n: number, e: number, owned: string[]) => {
    const v = judgeAtom(p, n, e, new Set(owned));
    cases.push({ p, n, e, owned, verdict: { ...v, element: v.element?.symbol ?? null } });
  };
  add(0, 0, 0, []);
  add(0, 3, 2, []);
  add(MAX_PROTONS + 1, 180, MAX_PROTONS + 1, []);
  for (const el of ELEMENTS) {
    const p = el.protons;
    for (const owned of [[], [el.symbol]]) {
      for (const n of neutronCases(craftNeutrons(el))) add(p, n, p, owned);
      for (const e of [p - 2, p - 1, p + 1, p + 2]) if (e >= 0) add(p, el.commonNeutrons, e, owned);
    }
  }
  return cases;
}

function halfLives() {
  const seconds = [
    ...ELEMENTS.flatMap((e) => (e.longestLived ? [e.longestLived.halfLifeSeconds] : [])),
    1e-7, 5e-6, 0.000999, 0.001, 0.0125, 0.995, 1, 59.5, 60, 99.5, 150, 3599, 7200, 86_399, 86_400, 9.5e6, 31_557_600, 3.2e9, 4.6e12,
    3.155e15, 1.4e17, 3.1557e19, 3.16e22,
  ];
  return seconds.map((s) => ({ seconds: s, text: halfLifeText(s) }));
}

/** The molecule with one bond removed (atoms left open) and with one extra bond (an atom over its points). */
function variants(g: Graph): Graph[] {
  const fewer = { atoms: g.atoms, bonds: g.bonds.slice(1) };
  const more = { atoms: g.atoms, bonds: [...g.bonds, { ...g.bonds[0], o: 1 }] };
  const order = g.atoms.map((_, i) => i).reverse();
  const where = new Map(order.map((old, i) => [old, i]));
  const reversed = { atoms: order.map((i) => g.atoms[i]), bonds: g.bonds.map((b) => ({ a: where.get(b.b)!, b: where.get(b.a)!, o: b.o })) };
  return [fewer, more, reversed];
}

function moleculeCases() {
  const plain = (a: ReturnType<typeof analyse>) => (a.kind === 'known' ? { kind: 'known', molecule: moleculeId(a.molecule) } : a);
  return MOLECULES.map((m) => {
    const graph = parseSmiles(m.smiles);
    return {
      id: moleculeId(m),
      graph,
      formula: formula(graph.atoms),
      recipe: recipe(m),
      recipeText: recipeText(m),
      analysis: plain(analyse(graph)),
      variants: variants(graph).map((v) => ({ graph: v, analysis: plain(analyse(v)), same: sameStructure(graph, v) })),
    };
  });
}

// ---------- scripted play: each step's result and the progress after it ----------

type Step =
  | { op: 'move'; k: Particle; d: 1 | -1 }
  | { op: 'build'; recipe: Record<Particle, number> }
  | { op: 'empty' }
  | { op: 'collect'; count: number }
  | { op: 'max' }
  | { op: 'again'; recipe: Record<Particle, number> }
  | { op: 'collectMolecules'; id: string; count: number }
  | { op: 'maxMolecules'; id: string };

function run(start: Progress, steps: Step[]) {
  const progress = structuredClone(start);
  const results = steps.map((s) => {
    let result: unknown;
    if (s.op === 'move') result = moveParticle(progress, s.k, s.d);
    // Adds the recipe's particles one at a time; the result is the first failure, if any.
    else if (s.op === 'build')
      result = (['p', 'n', 'e'] as const).flatMap((k) => Array.from({ length: s.recipe[k] }, () => moveParticle(progress, k, 1))).find((x) => x) ?? null;
    else if (s.op === 'empty') result = (emptyBench(progress), null);
    else if (s.op === 'collect') {
      const c = collectAtom(progress, s.count);
      result = c && { element: c.element.symbol, neutrons: c.neutrons, first: c.first, made: c.made, message: c.message };
    } else if (s.op === 'max') result = maxCollect(progress);
    else if (s.op === 'again') result = buildAgain(progress, s.recipe);
    else {
      const m = MOLECULES.find((x) => moleculeId(x) === s.id)!;
      result = s.op === 'maxMolecules' ? maxMolecules(progress, m) : collectMolecules(progress, m, s.count);
    }
    return { step: s, result, progress: structuredClone(progress) };
  });
  return { start, results };
}

function scenarios() {
  const out = [];
  // Every element: build it by hand, collect one, then three, then try again without enough particles.
  for (const el of ELEMENTS) {
    const p = el.protons;
    const n = el.commonNeutrons;
    const start = freshProgress();
    start.particles = { p: p * 4, n: n * 4, e: p * 4 + 1 };
    const recipe = { p, n, e: p };
    out.push(
      run(start, [
        { op: 'collect', count: 1 },
        { op: 'move', k: 'e', d: 1 },
        { op: 'max' },
        { op: 'collect', count: 1 },
        { op: 'move', k: 'e', d: -1 },
        { op: 'build', recipe },
        { op: 'max' },
        { op: 'collect', count: 1 },
        { op: 'again', recipe },
        { op: 'max' },
        { op: 'collect', count: 2 },
        { op: 'again', recipe },
        { op: 'max' },
        { op: 'collect', count: 9 },
        { op: 'again', recipe },
        { op: 'move', k: 'p', d: -1 },
        { op: 'move', k: 'p', d: 1 },
        { op: 'empty' },
        { op: 'move', k: 'n', d: -1 },
      ]),
    );
    // The first collect making several at once.
    if (p <= 10 || p % 10 === 0) out.push(run(start, [{ op: 'build', recipe }, { op: 'collect', count: 9 }]));
  }
  // The limits on each particle.
  const full = freshProgress();
  full.particles = { p: 500, n: 500, e: 500 };
  full.bench = { p: MAX_PROTONS, n: MAX_NEUTRONS, e: MAX_ELECTRONS };
  out.push(run(full, [{ op: 'move', k: 'p', d: 1 }, { op: 'move', k: 'n', d: 1 }, { op: 'move', k: 'e', d: 1 }, { op: 'move', k: 'e', d: -1 }, { op: 'move', k: 'e', d: 1 }]));
  const none = freshProgress();
  out.push(run(none, [{ op: 'move', k: 'p', d: 1 }, { op: 'move', k: 'n', d: 1 }, { op: 'move', k: 'e', d: 1 }, { op: 'move', k: 'e', d: -1 }, { op: 'collect', count: 1 }]));
  // Every molecule: collect one built by hand, then several, then too many.
  for (const m of MOLECULES) {
    const id = moleculeId(m);
    const start = freshProgress();
    for (const [s, n] of recipe(m)) start.atoms[s] = n * 3 + 1;
    out.push(
      run(start, [
        { op: 'maxMolecules', id },
        { op: 'collectMolecules', id, count: 1 },
        { op: 'collectMolecules', id, count: 3 },
        { op: 'maxMolecules', id },
        { op: 'collectMolecules', id, count: 3 },
        { op: 'collectMolecules', id, count: 2 },
        { op: 'collectMolecules', id, count: 0 },
      ]),
    );
  }
  return out;
}

function fixtures() {
  return { maxProtons: MAX_PROTONS, maxNeutrons: MAX_NEUTRONS, maxElectrons: MAX_ELECTRONS, halfLives: halfLives(), judge: judgeCases(), molecules: moleculeCases(), scenarios: scenarios() };
}

it('the Rust core fixtures are up to date (run `npm run parity` to rewrite them)', () => {
  const text = JSON.stringify(fixtures()) + '\n';
  if (process.env.PARITY_WRITE) writeFileSync(FILE, text);
  expect(existsSync(FILE)).toBe(true);
  expect(readFileSync(FILE, 'utf8') === text).toBe(true);
});
