// One block of tests per element. Adding an element to data/elements.json adds its tests automatically.
import { describe, expect, it } from 'vitest';
import { buildAgain, collectAtom, emptyBench, maxCollect, moveParticle, verdict } from '../../src/bench';
import { halfLifeText, judgeAtom } from '../../src/chem';
import { ELEMENTS, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, craftNeutrons } from '../../src/data';
import { ELEMENT_LOOK, noBondReason } from '../../src/look';
import { freshProgress } from '../../src/store';

const none = new Set<string>();

it('covers all 118 elements, in order', () => {
  expect(ELEMENTS.map((e) => e.protons)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
  expect(MAX_PROTONS).toBe(118);
});

it('gives half-lives in plain words', () => {
  expect(halfLifeText(1.41e17)).toBe('4.5 billion years');
  expect(halfLifeText(1.33e14)).toBe('4.2 million years');
  expect(halfLifeText(3.91e9)).toBe('124 years');
  expect(halfLifeText(66)).toBe('1.1 minutes');
  expect(halfLifeText(0.00058)).toBe('580 microseconds');
  expect(halfLifeText(0.0058)).toBe('5.8 milliseconds');
  expect(halfLifeText(6.34e26)).toBe('20 billion billion years');
});

describe.each(ELEMENTS.map((e) => [`${e.protons} ${e.name}`, e] as const))('%s', (_, el) => {
  const p = el.protons;
  // Stable isotopes, or the longest-lived one for elements with none.
  const ok = craftNeutrons(el);
  const lo = Math.min(...ok);
  const hi = Math.max(...ok);
  const radioactive = !el.stableNeutrons.length;

  it('is ready to collect when stable and neutral', () => {
    const v = judgeAtom(p, el.commonNeutrons, p, none);
    expect(v.status).toBe('ready');
    expect(v.element?.symbol).toBe(el.symbol);
    expect(v.collect).toBe(el.symbol);
    expect(v.massNumber).toBe(p + el.commonNeutrons);
    expect(v.charge).toBe(0);
    expect(v.message).toContain('Collect it to discover which element it is');
    expect(v.radioactive).toBe(radioactive);
    // Settled: no shake, every shell holds what a neutral atom holds.
    expect(v.neutronsOff).toBe(0);
    expect(v.shake).toBe(0);
    expect(v.shells.map((s) => s.held)).toEqual(el.shells);
    expect(v.shells.every((s) => !s.empty && !s.loose)).toBe(true);
    if (radioactive) {
      expect(el.longestLived!.neutrons).toBe(el.commonNeutrons);
      expect(v.message).toContain('this one lasts longest');
      expect(v.message).toContain(`half of any sample decays in ${halfLifeText(el.longestLived!.halfLifeSeconds)}`);
    }
  });

  it.each(ok)('holds together with %i neutrons', (n) => {
    const v = judgeAtom(p, n, p, none);
    expect(v.stable).toBe(true);
    expect(v.collect).toBe(el.symbol);
  });

  it('is unstable with every neutron count that is not listed', () => {
    for (let n = 0; n <= MAX_NEUTRONS; n++) {
      if (ok.includes(n)) continue;
      const v = judgeAtom(p, n, p, none);
      expect(v.stable, `${el.name} with ${n} neutrons`).toBe(false);
      expect(v.collect).toBeNull();
      expect(v.status).toBe(n < lo ? 'too-few-neutrons' : n > hi ? 'too-many-neutrons' : 'unstable-gap');
      expect(v.message).toMatch(/add|take/i);
      // The shake says how far off it is, and which way.
      expect(v.shake).toBeGreaterThan(0.3);
      if (n < lo) expect(v.neutronsOff).toBe(n - lo);
      if (n > hi) expect(v.neutronsOff).toBe(n - hi);
    }
  });

  it('says how to fix a charge', () => {
    const positive = judgeAtom(p, el.commonNeutrons, p - 1, none);
    expect(positive.status).toBe('charged');
    expect(positive.charge).toBe(1);
    expect(positive.message).toContain('Add electrons');
    expect(positive.shells.reduce((sum, s) => sum + s.empty, 0)).toBe(1);
    const negative = judgeAtom(p, el.commonNeutrons, p + 1, none);
    expect(negative.charge).toBe(-1);
    expect(negative.message).toContain('Take away the loose electrons');
    expect(negative.shells.reduce((sum, s) => sum + s.loose, 0)).toBe(1);
  });

  it('keeps its name secret until it has been crafted', () => {
    const known = new Set([el.symbol]);
    const cases: [number, number][] = [[lo - 1, p], [hi + 1, p], [el.commonNeutrons, p - 1], [el.commonNeutrons, p + 1], [el.commonNeutrons, p]];
    for (const [n, e] of cases) {
      if (n < 0) continue;
      const secret = judgeAtom(p, n, e, none).message;
      expect(secret, secret).not.toMatch(new RegExp(`\\b${el.name}\\b`, 'i'));
      expect(secret).not.toMatch(new RegExp(`\\b${el.symbol}\\b`));
    }
    expect(judgeAtom(p, el.commonNeutrons, p - 1, known).message).toContain(el.name.toLowerCase());
  });

  it('can be collected again once discovered, by name', () => {
    const v = judgeAtom(p, el.commonNeutrons, p, new Set([el.symbol]));
    expect(v.status).toBe('ready');
    expect(v.collect).toBe(el.symbol);
    expect(v.message).toContain(`another ${el.name.toLowerCase()} atom`);
  });

  it('can be built from collected particles and collected', () => {
    const progress = freshProgress();
    progress.particles = { p, n: el.commonNeutrons, e: p };
    for (let i = 0; i < p; i++) expect(moveParticle(progress, 'p', 1)).toBeNull();
    for (let i = 0; i < el.commonNeutrons; i++) expect(moveParticle(progress, 'n', 1)).toBeNull();
    for (let i = 0; i < p; i++) expect(moveParticle(progress, 'e', 1)).toBeNull();
    expect(verdict(progress).collect).toBe(el.symbol);
    expect(moveParticle(progress, 'n', 1)).toContain('Particle Collector');
    const recipe = { ...progress.bench };
    const made = collectAtom(progress)!;
    expect(made.first).toBe(true);
    expect(made.element.symbol).toBe(el.symbol);
    expect(made.neutrons).toBe(el.commonNeutrons);
    expect(made.message).toContain(`${el.name} is in your inventory`);
    expect(progress.own).toEqual([el.symbol]);
    expect(progress.atoms).toEqual({ [el.symbol]: 1 });
    expect(progress.bench).toEqual({ p: 0, n: 0, e: 0 });
    expect(progress.particles).toEqual({ p: 0, n: 0, e: 0 });

    // Building it again needs a fresh set of particles, and adds a second atom.
    expect(buildAgain(progress, recipe)).toContain('short of building that again');
    progress.particles = { ...recipe };
    expect(buildAgain(progress, recipe)).toBeNull();
    expect(progress.bench).toEqual(recipe);
    const again = collectAtom(progress)!;
    expect(again.first).toBe(false);
    expect(again.message).toContain('You now have 2');
    expect(progress.atoms[el.symbol]).toBe(2);
    expect(progress.own).toEqual([el.symbol]);
  });

  it('can be collected several at a time, up to what the particles allow', () => {
    const recipe = { p, n: el.commonNeutrons, e: p };
    const progress = freshProgress();
    // Enough on the bench for one, and enough left in the inventory for 3 more and a bit.
    progress.bench = { ...recipe };
    progress.particles = { p: p * 3 + 1, n: recipe.n * 3 + 1, e: p * 3 };
    expect(maxCollect(progress)).toBe(4);
    // Asking for more than the particles allow makes only as many as they do.
    const made = collectAtom(progress, 9)!;
    expect(made.made).toBe(4);
    expect(made.first).toBe(true);
    expect(made.message).toContain('You made 4 atoms');
    expect(progress.atoms[el.symbol]).toBe(4);
    expect(progress.particles).toEqual({ p: 1, n: 1, e: 0 });
    expect(progress.bench).toEqual({ p: 0, n: 0, e: 0 });
    expect(maxCollect(progress)).toBe(0);
    // Once discovered, the message names it.
    progress.bench = { ...recipe };
    progress.particles = { ...recipe };
    expect(maxCollect(progress)).toBe(2);
    const more = collectAtom(progress, 2)!;
    expect(more.message).toContain(`2 more ${el.name.toLowerCase()} atoms. You now have 6`);
    expect(progress.particles).toEqual({ p: 0, n: 0, e: 0 });
  });

  it('fits within the particle limits', () => {
    expect(p).toBeLessThanOrEqual(MAX_PROTONS);
    expect(hi).toBeLessThanOrEqual(MAX_NEUTRONS);
    expect(p).toBeLessThanOrEqual(MAX_ELECTRONS);
  });

  it('has a look, and explains itself if it makes no bonds', () => {
    expect(ELEMENT_LOOK[el.symbol]).toBeDefined();
    if (!el.connectionPoints) {
      const reason = noBondReason(el.symbol, el.name);
      expect(reason).toContain(el.name);
      expect(reason).toMatch(/Try /);
      expect(reason).not.toMatch(/hydrogen|carbon|nitrogen|oxygen/i);
    }
  });
});

describe('the bench', () => {
  it('refuses to take away what is not there, and says why', () => {
    expect(moveParticle(freshProgress(), 'n', -1)).toContain('no neutrons to take away');
  });
  it('stops at oganesson, element 118', () => {
    const progress = freshProgress();
    progress.particles.p = 130;
    for (let i = 0; i < MAX_PROTONS; i++) moveParticle(progress, 'p', 1);
    expect(moveParticle(progress, 'p', 1)).toContain('oganesson');
  });
  it('gives particles back on start over', () => {
    const progress = freshProgress();
    progress.particles = { p: 2, n: 2, e: 2 };
    moveParticle(progress, 'p', 1);
    moveParticle(progress, 'e', 1);
    emptyBench(progress);
    expect(progress.particles).toEqual({ p: 2, n: 2, e: 2 });
  });
  it('collects nothing, and allows no count, when the atom is not ready', () => {
    const progress = freshProgress();
    progress.bench = { p: 1, n: 0, e: 0 };
    progress.particles = { p: 10, n: 10, e: 10 };
    expect(maxCollect(progress)).toBe(0);
    expect(collectAtom(progress, 3)).toBeNull();
  });
  it('treats a count below 1 as 1', () => {
    const progress = freshProgress();
    progress.bench = { p: 1, n: 0, e: 1 };
    progress.particles = { p: 5, n: 0, e: 5 };
    expect(collectAtom(progress, 0)!.made).toBe(1);
    expect(progress.particles).toEqual({ p: 5, n: 0, e: 5 });
  });
  it('explains an empty bench', () => {
    expect(judgeAtom(0, 0, 0, none).message).toContain('Add a proton');
  });
});

describe('wording rules', () => {
  it('never says atoms want or need electrons', () => {
    const messages = ELEMENTS.flatMap((el) =>
      [0, el.commonNeutrons, 40].flatMap((n) => [el.protons - 1, el.protons, el.protons + 1].map((e) => judgeAtom(el.protons, n, e, none).message)),
    );
    for (const m of messages) expect(m).not.toMatch(/\b(wants?|needs?)\b/i);
  });
});

describe('the shake shows how far off the nucleus is', () => {
  it('grows with distance, either way, and the pitch falls', () => {
    const at = (n: number) => judgeAtom(79, n, 79, new Set());
    expect(at(100).neutronsOff).toBe(-18);
    expect(at(179).neutronsOff).toBe(61);
    expect(at(117).shake).toBeLessThan(at(110).shake);
    expect(at(119).shake).toBeLessThan(at(125).shake);
    expect(at(117).neutronPitch).toBeGreaterThan(at(100).neutronPitch);
    expect(at(118).shake).toBe(0);
    expect(at(117).message).toContain('Too few neutrons');
    expect(at(119).message).toContain('Too many neutrons');
  });
  it('explains the neutron limit', () => {
    const p = freshProgress();
    p.bench = { p: 79, n: MAX_NEUTRONS, e: 79 };
    p.particles.n = 5;
    expect(moveParticle(p, 'n', 1)).toContain(`${MAX_NEUTRONS} neutrons is the most this game allows`);
    expect(moveParticle(p, 'n', 1)).toContain('oganesson, needs only 177');
  });
});
