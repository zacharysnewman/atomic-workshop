import { describe, expect, it } from 'vitest';
import { collectAtom, moveParticle } from '../../src/bench';
import { FIRST_PARTICLES, LEVELS, atomsShort, currentLevel, hasIsotopes, levelsComplete, nextGoal } from '../../src/levels';
import { MOLECULE_BY_ID } from '../../src/data';
import { freshProgress, parseProgress, type Progress } from '../../src/store';

/** Each step completes one level. */
const STEPS: ((p: Progress) => void)[] = [
  (p) => {
    p.collected = FIRST_PARTICLES;
    p.own.push('H', 'He');
    p.flags.push('ion');
  },
  (p) => {
    p.flags.push('unstable');
    p.isotopes.push('H-1', 'H-2');
    p.own.push('C', 'N', 'O');
  },
  (p) => p.found.push('hydrogen', 'oxygen', 'nitrogen'),
  (p) => p.found.push('water', 'ammonia', 'methane', 'carbon-dioxide'),
  (p) => p.found.push('ethanol', 'dimethyl-ether'),
];

it('follows the five levels in docs/handoff.md', () => {
  expect(LEVELS.map((l) => l.title)).toEqual([
    'Build your first atoms',
    'Stabilise the nucleus',
    'Make your first molecules',
    'Mix elements',
    'Same atoms, different molecule',
  ]);
  expect(LEVELS.map((l) => l.number)).toEqual([1, 2, 3, 4, 5]);
});

describe.each(LEVELS.map((l) => [`Level ${l.number}`, l] as const))('%s', (_, level) => {
  it('has goals, an explanation and a summary, in plain wording', () => {
    expect(level.goals.length).toBeGreaterThan(1);
    const p = freshProgress();
    const text = [level.intro, level.learned, ...level.goals.flatMap((g) => [g.label(p), g.hint(p)])].join(' ');
    expect(text).not.toMatch(/\b(wants?|needs?)\b/i);
    expect(text).not.toMatch(/shell|valence/i);
  });

  it('completes when its goals are done, and only after earlier levels', () => {
    const p = freshProgress();
    STEPS[level.number - 1](p);
    if (level.number > 1) expect(levelsComplete(p)).toBe(0);
    for (const step of STEPS.slice(0, level.number - 1)) step(p);
    expect(levelsComplete(p)).toBe(level.number);
  });
});

describe('progress through the levels', () => {
  it('starts at level 1 in the Particle Collector', () => {
    const p = freshProgress();
    expect(currentLevel(p)?.number).toBe(1);
    const goal = nextGoal(LEVELS[0], p)!;
    expect(goal.id).toBe('collect');
    expect(goal.where(p)).toBe('C');
    expect(goal.hint(p)).toContain(`${FIRST_PARTICLES} to go`);
  });

  it('ends in free play', () => {
    const p = freshProgress();
    for (const step of STEPS) step(p);
    expect(currentLevel(p)).toBeNull();
  });

  it('keeps element names secret in goals until discovered', () => {
    const p = freshProgress();
    const he = LEVELS[0].goals.find((g) => g.id === 'craft-He')!;
    expect(he.label(p)).toBe('Craft element 2');
    expect(he.hint(p)).not.toMatch(/helium/i);
    p.own.push('He');
    expect(he.label(p)).toBe('Craft helium');
    const cno = LEVELS[1].goals.find((g) => g.id === 'craft-C-N-O')!;
    p.own.push('O');
    expect(cno.label(p)).toBe('Craft element 6, element 7 and oxygen');
  });

  it('sends the player to collect particles when short, otherwise to the Atom Builder', () => {
    const p = freshProgress();
    const h = LEVELS[0].goals.find((g) => g.id === 'craft-H')!;
    expect(h.where(p)).toBe('C');
    expect(h.hint(p)).toContain('Collect more particles');
    p.particles = { p: 1, n: 0, e: 1 };
    expect(h.where(p)).toBe('A');
    expect(h.hint(p)).toContain('1 proton and 1 electron');
  });

  it('says which atoms to build before a molecule, counting the workspace', () => {
    const p = freshProgress();
    p.own.push('H', 'O');
    const water = MOLECULE_BY_ID.get('water')!;
    expect(atomsShort(p, water)).toEqual({ H: 2, O: 1 });
    const goal = LEVELS[3].goals[0];
    expect(goal.where(p)).toBe('A');
    expect(goal.hint(p)).toContain('Build 2 hydrogen and 1 oxygen more');
    p.atoms = { H: 1, O: 1 };
    p.placed = ['H'];
    expect(atomsShort(p, water)).toEqual({});
    expect(goal.where(p)).toBe('M');
    expect(goal.hint(p)).toContain('In the Molecule Builder, make water');
  });

  it('counts isotopes only within one element', () => {
    const p = freshProgress();
    p.isotopes = ['H-1', 'He-4'];
    expect(hasIsotopes(p)).toBe(false);
    p.isotopes.push('He-3');
    expect(hasIsotopes(p)).toBe(true);
  });

  it('records the isotope of every atom collected', () => {
    const p = freshProgress();
    p.particles = { p: 1, n: 1, e: 1 };
    for (const k of ['p', 'n', 'e'] as const) moveParticle(p, k, 1);
    collectAtom(p);
    expect(p.isotopes).toEqual(['H-2']);
  });
});

describe('saved levels', () => {
  it('does not celebrate levels finished before levels existed', () => {
    const p = parseProgress(JSON.stringify({ collected: 10, own: ['H', 'He'], flags: ['ion'] }));
    expect(p.levelsShown).toBe(1);
  });
  it('keeps the celebrated count, but never above what is complete', () => {
    expect(parseProgress(JSON.stringify({ levelsShown: 3 })).levelsShown).toBe(0);
    expect(parseProgress(JSON.stringify({ collected: 10, own: ['H', 'He'], flags: ['ion', 'bogus'], levelsShown: 0 })).levelsShown).toBe(0);
    expect(parseProgress(JSON.stringify({ flags: ['ion', 'bogus'] })).flags).toEqual(['ion']);
  });
});
