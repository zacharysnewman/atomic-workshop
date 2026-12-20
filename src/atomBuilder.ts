// The Atom Builder tab: drawing and controls. The rules live in bench.ts and chem.ts.
import { $, svgEl, type Ctx } from './app';
import { buildAgain, collectAtom, emptyBench, maxCollect, moveParticle, noteTried, verdict } from './bench';
import type { Particle } from './collector/game';
import { discovery } from './celebrate';
import { holdRepeat } from './hold';
import { createStepper } from './stepper';
import { BY_SYMBOL, ELEMENTS } from './data';
import { protonGuide } from './levels';
import { PARTICLE_LOOK } from './look';
import { ball, shadeGradient } from './sprite';
import { PARTICLE_VAR, elementLook } from './theme';
import { feel } from './feel';
import { t } from './text';
import rulesFile from '../data/rules.json' with { type: 'json' };

const LOOK = rulesFile.atom;

interface Drawn {
  g: SVGElement;
  t: Particle;
  i: number;
  x: number;
  y: number;
}

/** Where an electron, or an empty place, sits: its shell, its place around the shell, and whether it is loose. */
interface Seat {
  shell: number;
  slot: number;
  of: number;
  loose: boolean;
}

export interface AtomBuilder {
  show(): void;
  draw(time: number): void;
  say(text: string): void;
}

export function initAtomBuilder(ctx: Ctx): AtomBuilder {
  const KINDS = ['p', 'n', 'e'] as const;
  // The last atom collected, so it can be built again in one tap.
  let last: Record<Particle, number> | null = null;
  let lastSymbol = '';
  const msg = $('msgA');
  const say = (text: string) => {
    if (msg.textContent !== text) msg.textContent = text;
  };

  $('bins').innerHTML = KINDS.map((k) => {
    const { name } = PARTICLE_LOOK[k];
    return `<div class="bin"><strong><span class="dot" style="background:var(${PARTICLE_VAR[k]})"></span>${name}</strong><div><button id="less-${k}" aria-label="${t('atom.less', { name: name.toLowerCase() })}">−</button><output id="n-${k}"></output><button id="more-${k}" aria-label="${t('atom.more', { name: name.toLowerCase() })}">+</button></div></div>`;
  }).join('');

  /** Returns false when the change was refused, after saying why. */
  function change(k: Particle, d: 1 | -1): boolean {
    const wasReady = !!verdict(ctx.progress).collect;
    const problem = moveParticle(ctx.progress, k, d);
    if (problem) {
      feel('deny');
      say(problem);
      return false;
    }
    const v = verdict(ctx.progress);
    // The pitch rises as the neutrons, or the electrons, get closer to right.
    const pitch = k === 'n' ? v.neutronPitch : k === 'e' ? v.electronPitch : (protonGuide(ctx.progress)?.pitch ?? 1);
    if (v.collect && !wasReady) feel('ready', { el: document.querySelector('#viewA .stage') });
    else feel(d > 0 ? `add-${k}` : 'remove', { pitch });
    ctx.save();
    show();
    ctx.refresh();
    // Holding keeps going until the player lets go. Passing a stable form plays the ready sound as a cue.
    return true;
  }

  for (const k of KINDS) {
    holdRepeat($<HTMLButtonElement>(`less-${k}`), () => change(k, -1));
    holdRepeat($<HTMLButtonElement>(`more-${k}`), () => change(k, 1));
  }

  // How many copies of the atom on the bench to collect at once.
  const benchName = () => {
    const v = verdict(ctx.progress);
    return v.element && ctx.progress.own.includes(v.element.symbol) ? t('atom.whatKnown', { name: v.element.name.toLowerCase() }) : t('atom.whatUnknown');
  };
  const count = createStepper({
    id: 'count',
    maxLabel: t('atom.countMax'),
    max: () => maxCollect(ctx.progress),
    say,
    fewest: t('atom.fewest'),
    most: (max) => t('atom.most', { max, what: benchName() }),
    onChange: () => show(),
  });

  const sa = $('sa');
  sa.innerHTML = `<defs>${shadeGradient('shade')}<radialGradient id="halo"><stop offset=".35" style="stop-color:var(--sun)" stop-opacity=".75"/><stop offset="1" style="stop-color:var(--sun)" stop-opacity="0"/></radialGradient></defs><circle id="halo-c" cy="12" r="0" fill="url(#halo)" opacity="0"/><g id="rings" fill="none"></g><path id="spikes" fill="none" style="stroke:var(--red)" stroke-width="2" stroke-linejoin="round"/><g id="gn"></g><g id="gg" fill="none" style="stroke:var(--pe)" stroke-width="2.5" stroke-dasharray="4 3"></g><g id="ge"></g>`;
  const drawn = new Map<string, Drawn>();
  const ghosts = new Map<string, Drawn>();
  /** Where each electron sits, by its index, and the empty places, by key. */
  let seats: Seat[] = [];
  let ghostSeats = new Map<string, Seat>();
  let shellCount = 0;
  let ringR: number[] = [];
  let look = { shake: 0, off: 0, stable: false, ready: false, nucleusR: 0, electronR: LOOK.electronRadius.most };
  let settledAt = -1e9;
  let wasStable = false;

  /** Protons and neutrons mixed in a stable order, so the nucleus doesn't reshuffle as it grows. */
  function nucleusOrder(p: number, n: number): Particle[] {
    const out: Particle[] = [];
    for (let i = 0; i < Math.max(p, n); i++) {
      if (i < p) out.push('p');
      if (i < n) out.push('n');
    }
    return out;
  }

  /** Particle radius and spacing for a nucleus of n particles: 15 and 13.5 for small ones, shrinking for big ones,
   * so the shells have room around even the heaviest nucleus. */
  function nucleusSize(n: number): { r: number; spacing: number } {
    const spacing = Math.min(13.5, LOOK.nucleusSize / Math.sqrt(n + 1));
    return { r: Math.max(4, Math.min(15, Math.round(spacing * 1.1))), spacing };
  }
  function show(): void {
    const { bench } = ctx.progress;
    const v = verdict(ctx.progress);
    // The name stays hidden until the element has been crafted.
    const known = !!v.element && ctx.progress.own.includes(v.element.symbol);
    $('sym').textContent = known ? v.element!.symbol : '?';
    $('nam').textContent = known ? v.element!.name : v.element ? t('atom.element', { protons: v.element.protons }) : t('atom.noElement');
    // A stripe in the element's colour, so each proton count looks different.
    $('sym').parentElement!.style.borderLeft = v.element ? `6px solid ${elementLook(v.element.symbol).fill}` : '';
    showGuide(bench.p);
    // Remember what the player has tried, for the level goals.
    if (noteTried(ctx.progress)) ctx.save();
    const q = v.charge;
    $('facts').innerHTML = `${t('atom.mass', { mass: v.massNumber })}<br>${t('atom.charge', { charge: q > 0 ? '+' + q : q < 0 ? '−' + -q : 0 })}<br>${!bench.p ? t('atom.noNucleus') : v.stable ? (v.radioactive ? t('atom.radioactive') : t('atom.stable')) : t('atom.unstable')}`;
    say(v.message);
    for (const k of KINDS) {
      $(`n-${k}`).textContent = String(bench[k]);
    }
    $<HTMLButtonElement>('collect').disabled = !v.collect;
    count.sync();
    $('collect').textContent = count.value > 1 && v.collect ? t('atom.collectMany', { count: count.value }) : t('atom.collect');
    $<HTMLButtonElement>('empty').disabled = !bench.p && !bench.n && !bench.e;
    const again = $<HTMLButtonElement>('again');
    again.hidden = !last;
    if (last) again.textContent = t('atom.buildAnother', { name: BY_SYMBOL.get(lastSymbol)!.name.toLowerCase() });

    seatElectrons();
    // Keep one drawn node per particle, so only new ones fly in from below. Each particle is named by its kind and
    // count ("p3" is the fourth proton), not by its place in the nucleus: adding a neutron shifts the places, and
    // the particles then glide to their new spots instead of being replaced.
    const seen = { p: 0, n: 0, e: 0 };
    const want: [string, Particle, number][] = [
      ...nucleusOrder(bench.p, bench.n).map((t, slot): [string, Particle, number] => [`${t}${seen[t]++}`, t, slot]),
      ...Array.from({ length: bench.e }, (_, i): [string, Particle, number] => [`e${i}`, 'e', i]),
    ];
    const keys = new Set(want.map((w) => w[0]));
    for (const [key, o] of drawn) {
      if (!keys.has(key)) {
        o.g.remove();
        drawn.delete(key);
      }
    }
    // Bigger nuclei pack smaller particles, so even uranium fits on the stage. A size change redraws a particle
    // where it is.
    const size = nucleusSize(bench.p + bench.n);
    for (const [key, t, slot] of want) {
      const r = t === 'e' ? Math.round(look.electronR) : size.r;
      let o = drawn.get(key);
      if (!o) {
        const g = svgEl('g');
        $(t === 'e' ? 'ge' : 'gn').append(g);
        o = { g, t, i: slot, x: t === 'p' ? -110 : t === 'n' ? 0 : 110, y: 170 };
        drawn.set(key, o);
      }
      o.i = slot;
      if (o.g.dataset.r !== String(r)) {
        o.g.dataset.r = String(r);
        const c = PARTICLE_LOOK[t];
        o.g.innerHTML = ball({ r, color: `var(${PARTICLE_VAR[t]})`, ink: 'var(--pi)', label: r >= 7 ? c.sign : '', fontSize: t === 'e' ? r * 1.6 : r * 1.25, shade: 'shade' });
      }
    }
  }

  /** The proton guide: dots up to the proton count of the element the level asks for next, filled as protons are
   * added, with the target ringed and extra protons in red. It pops when the count is right. */
  let lastGuide = '';
  function showGuide(have: number): void {
    const el = $('guide');
    const g = protonGuide(ctx.progress);
    el.hidden = !g;
    if (!g) return;
    const { target } = g;
    const state = `${have}/${target}`;
    if (state === lastGuide) return;
    lastGuide = state;
    el.setAttribute('aria-label', t('atom.guide', { have, target }));
    el.dataset.target = String(target);
    if (target <= LOOK.guideDots) {
      const dots = Math.min(Math.max(target, have), LOOK.guideDots);
      el.innerHTML = Array.from({ length: dots }, (_, i) => {
        const n = i + 1;
        const cls = [n <= have && n <= target ? 'on' : '', n > target ? 'over' : '', n === target ? 'goal' : ''].filter(Boolean).join(' ');
        return `<i class="${cls}"></i>`;
      }).join('');
    } else {
      el.innerHTML = `<div class="bar${have > target ? ' over' : ''}"><b style="width:${Math.min(100, (have / target) * 100).toFixed(1)}%"></b></div>`;
    }
    el.classList.remove('hit');
    if (have === target) {
      void el.offsetWidth;
      el.classList.add('hit');
    }
  }

  /** Seats every electron and empty place on its shell, and makes one dashed circle per empty place. */
  function seatElectrons(): void {
    const v = verdict(ctx.progress);
    seats = [];
    ghostSeats = new Map();
    v.shells.forEach((sh, k) => {
      const of = sh.held + sh.loose + sh.empty;
      for (let j = 0; j < sh.held + sh.loose; j++) seats.push({ shell: k, slot: j, of, loose: j >= sh.held });
      for (let j = 0; j < sh.empty; j++) ghostSeats.set(`g${k}-${j}`, { shell: k, slot: sh.held + sh.loose + j, of, loose: false });
    });
    shellCount = v.shells.length;
    const nucleus = ctx.progress.bench.p + ctx.progress.bench.n;
    const size = nucleusSize(nucleus);
    look = {
      ...look,
      shake: v.shake,
      off: v.neutronsOff,
      stable: v.stable && ctx.progress.bench.p > 0,
      ready: !!v.collect,
      nucleusR: nucleus < 2 ? size.r : size.spacing * Math.sqrt(nucleus + 0.6) + size.r,
    };
    // Electrons shrink when a shell is crowded, so even the heaviest atoms fit.
    const room = v.shells.map((sh, k) => (2 * Math.PI * shellRadius(k)) / Math.max(1, sh.held + sh.loose + sh.empty) / 2.4);
    if (shellCount > 1) room.push((shellRadius(1) - shellRadius(0)) * 0.48);
    look.electronR = Math.max(LOOK.electronRadius.least, Math.min(LOOK.electronRadius.most, ...room));
    const rings = $('rings');
    while (rings.children.length > shellCount) rings.lastChild!.remove();
    while (rings.children.length < shellCount) {
      const c = svgEl('circle');
      c.setAttribute('cy', '12');
      rings.append(c);
    }
    for (const [key, o] of ghosts) {
      if (!ghostSeats.has(key)) {
        o.g.remove();
        ghosts.delete(key);
      }
    }
    for (const [key, seat] of ghostSeats) {
      let o = ghosts.get(key);
      if (o && o.g.getAttribute('r') !== look.electronR.toFixed(1)) {
        o.g.remove();
        o = undefined;
      }
      if (!o) {
        const g = svgEl('circle');
        g.setAttribute('r', look.electronR.toFixed(1));
        $('gg').append(g);
        o = { g, t: 'e', i: seat.slot, x: 0, y: 12 };
        ghosts.set(key, o);
      }
    }
    if (look.stable && !wasStable) settledAt = performance.now();
    wasStable = look.stable;
    sa.dataset.shake = v.shake.toFixed(2);
    sa.dataset.stable = String(look.stable);
    sa.dataset.ready = String(look.ready);
    sa.dataset.empty = String(ghostSeats.size);
    sa.dataset.loose = String(seats.filter((x) => x.loose).length);
  }

  /** The radius of each shell: evenly spaced between the nucleus and the edge of the stage. */
  function shellRadius(k: number): number {
    const inner = look.nucleusR + LOOK.shells.gap;
    const step = shellCount > 1 ? Math.min(34, (LOOK.shells.outer - inner) / (shellCount - 1)) : 0;
    return Math.min(LOOK.shells.outer, inner + Math.max(0, step) * k + (shellCount === 1 ? 18 : 0));
  }

  /** A spiky outline around an unsettled nucleus, for players who turn motion off: the spikes grow with the shake. */
  function spikes(r: number, depth: number): string {
    if (depth <= 0) return '';
    const n = 18;
    const pts: string[] = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const rr = r + (i % 2 ? depth : 0);
      pts.push(`${(Math.cos(a) * rr).toFixed(1)},${(12 + Math.sin(a) * rr).toFixed(1)}`);
    }
    return `M${pts.join('L')}Z`;
  }

  function draw(time: number): void {
    const RM = ctx.reducedMotion;
    const { bench } = ctx.progress;
    const N = bench.p + bench.n;
    const spacing = nucleusSize(N).spacing;
    const order = nucleusOrder(bench.p, bench.n);
    // Shaking grows with how far the neutrons are from stable, and stops the moment they are right.
    const jig = RM ? 0 : look.shake * LOOK.shake.most;
    // Too few neutrons: the protons push apart. Too many: the extra neutrons sit loosely on the surface.
    const spread = look.off < 0 ? 1 + LOOK.protonSpread * look.shake : 1;
    let extra = look.off > 0 ? look.off : 0;
    const loose = new Set<number>();
    for (let i = order.length - 1; i >= 0 && extra > 0; i--) {
      if (order[i] === 'n') {
        loose.add(i);
        extra--;
      }
    }
    const k = RM ? 1 : 0.14;
    // Rings: one per shell, gold once the whole atom is stable and neutral.
    ringR.length = shellCount;
    const rings = $('rings').children;
    for (let s = 0; s < shellCount; s++) {
      const want = shellRadius(s);
      ringR[s] = ringR[s] === undefined ? want : ringR[s] + (want - ringR[s]) * k;
      const c = rings[s] as SVGElement;
      c.setAttribute('r', ringR[s].toFixed(1));
      c.setAttribute('style', look.ready ? 'stroke:var(--sun)' : 'stroke:var(--pe)');
      c.setAttribute('stroke-width', look.ready ? '2.5' : '1.5');
      c.setAttribute('opacity', look.ready ? '0.9' : '0.4');
    }
    const seatAt = (seat: Seat, wobble: number) => {
      const turn = RM ? 0 : time * LOOK.shells.spin * (seat.shell % 2 ? 1 : -1) / (1 + seat.shell * 0.35);
      const a = turn + (seat.slot / seat.of) * Math.PI * 2 + seat.shell * 0.7;
      const r = (ringR[seat.shell] ?? shellRadius(seat.shell)) + (seat.loose ? LOOK.looseElectronOut + wobble : 0);
      return { x: Math.cos(a) * r, y: 12 + Math.sin(a) * r };
    };
    for (const o of drawn.values()) {
      let x: number;
      let y: number;
      if (o.t === 'e') {
        const seat = seats[o.i];
        if (!seat) continue;
        // Loose electrons drift and flicker: they are not held as firmly as the rest.
        const drift = RM ? 0 : Math.sin(time * 0.006 + o.i) * 3;
        ({ x, y } = seatAt(seat, drift));
        o.g.setAttribute('opacity', seat.loose ? (RM ? '0.55' : (0.55 + 0.3 * Math.sin(time * 0.02 + o.i)).toFixed(2)) : '1');
      } else {
        const isLoose = loose.has(o.i);
        const r = (N < 2 ? 0 : spacing * Math.sqrt(o.i + 0.6)) * (o.t === 'p' ? spread : 1);
        const out = isLoose ? Math.max(look.nucleusR * LOOK.looseNeutronOut - r, 6) : 0;
        const a = o.i * 2.399;
        const j = jig * (isLoose ? 1.6 : 1);
        x = Math.cos(a) * (r + out) + j * Math.sin(time * 0.04 + o.i * 2);
        y = 12 + Math.sin(a) * (r + out) + j * Math.cos(time * 0.05 + o.i);
      }
      o.x += (x - o.x) * k;
      o.y += (y - o.y) * k;
      o.g.setAttribute('transform', `translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})`);
    }
    for (const [key, o] of ghosts) {
      const seat = ghostSeats.get(key)!;
      const { x, y } = seatAt(seat, 0);
      o.g.setAttribute('cx', x.toFixed(1));
      o.g.setAttribute('cy', y.toFixed(1));
      o.g.setAttribute('opacity', RM ? '0.85' : (0.7 + 0.25 * Math.sin(time * 0.004 + seat.slot)).toFixed(2));
    }
    // A golden glow behind a stable nucleus. It pops in, so settling is easy to see.
    const halo = $('halo-c');
    if (look.stable) {
      const age = (performance.now() - settledAt) / 300;
      const pop = RM || age >= 1 ? 1 : 1 + LOOK.glow.pop * (1 - age);
      halo.setAttribute('r', (look.nucleusR * LOOK.glow.nucleus * pop).toFixed(1));
      halo.setAttribute('opacity', '1');
    } else halo.setAttribute('opacity', '0');
    $('spikes').setAttribute('d', RM && bench.p ? spikes(look.nucleusR + 4, look.shake * 10) : '');
  }

  $('collect').addEventListener('click', () => {
    const recipe = { ...ctx.progress.bench };
    const made = collectAtom(ctx.progress, count.value);
    if (!made) return;
    last = recipe;
    lastSymbol = made.element.symbol;
    ctx.save();
    show();
    ctx.refresh();
    say(made.message);
    if (!made.first) {
      feel('craft');
      return;
    }
    ctx.celebrate(
      discovery(made.element, made.neutrons, ctx.progress.own.length, ELEMENTS.length, () => $('again').focus({ preventScroll: true })),
    );
  });
  $('again').addEventListener('click', () => {
    if (!last) return;
    const problem = buildAgain(ctx.progress, last);
    if (problem) {
      feel('deny');
      ctx.save();
      show();
      ctx.refresh();
      say(problem);
      return;
    }
    feel('ready');
    ctx.save();
    show();
    ctx.refresh();
  });
  $('empty').addEventListener('click', () => {
    emptyBench(ctx.progress);
    feel('remove', { pitch: 0.8 });
    ctx.save();
    show();
    ctx.refresh();
    say(t('atom.emptied'));
  });

  return { show, draw, say };
}
