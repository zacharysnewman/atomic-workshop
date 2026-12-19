// The Atom Builder tab: drawing and controls. The rules live in bench.ts and chem.ts.
import { $, svgEl, type Ctx } from './app';
import { buildAgain, collectAtom, emptyBench, maxCollect, moveParticle, verdict } from './bench';
import type { Particle } from './collector/game';
import { discovery } from './celebrate';
import { holdRepeat } from './hold';
import { createStepper } from './stepper';
import { BY_SYMBOL, ELEMENTS } from './data';
import { PARTICLE_LOOK } from './look';
import { ball, shadeGradient } from './sprite';
import { PARTICLE_VAR } from './theme';
import { feel } from './feel';

interface Drawn {
  g: SVGElement;
  t: Particle;
  i: number;
  x: number;
  y: number;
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
    return `<div class="bin"><strong><span class="dot" style="background:var(${PARTICLE_VAR[k]})"></span>${name}</strong><div><button id="less-${k}" aria-label="Take away one of the ${name.toLowerCase()}">−</button><output id="n-${k}"></output><button id="more-${k}" aria-label="Add one of the ${name.toLowerCase()}">+</button></div></div>`;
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
    const ready = !!verdict(ctx.progress).collect;
    if (ready && !wasReady) feel('ready', { el: document.querySelector('#viewA .stage') });
    else feel(d > 0 ? `add-${k}` : 'remove');
    ctx.save();
    show();
    ctx.refresh();
    // Holding + or − stops as soon as the atom is ready to collect, so it can't run past a stable form.
    return !(ready && !wasReady);
  }

  for (const k of KINDS) {
    holdRepeat($<HTMLButtonElement>(`less-${k}`), () => change(k, -1));
    holdRepeat($<HTMLButtonElement>(`more-${k}`), () => change(k, 1));
  }

  // How many copies of the atom on the bench to collect at once.
  const benchName = () => {
    const v = verdict(ctx.progress);
    return v.element && ctx.progress.own.includes(v.element.symbol) ? `${v.element.name.toLowerCase()} atoms` : 'of this atom';
  };
  const count = createStepper({
    id: 'count',
    maxLabel: 'Make as many as your particles allow',
    max: () => maxCollect(ctx.progress),
    say,
    fewest: 'You are already making 1, the fewest you can collect. Tap + or Max to make more at once.',
    most: (max) => `${max} is the most you can make right now: you have particles for ${max} ${benchName()}. Collect more in the Particle Collector to make more.`,
    onChange: () => show(),
  });

  const sa = $('sa');
  sa.innerHTML = `<defs>${shadeGradient('shade')}<radialGradient id="cloud"><stop offset=".15" style="stop-color:var(--pe)" stop-opacity=".5"/><stop offset="1" style="stop-color:var(--pe)" stop-opacity="0"/></radialGradient></defs><ellipse id="fog" cy="12" rx="150" ry="122" fill="url(#cloud)"/><g id="gn"></g><g id="ge"></g>`;
  const drawn = new Map<string, Drawn>();

  /** Protons and neutrons mixed in a stable order, so the nucleus doesn't reshuffle as it grows. */
  function nucleusOrder(p: number, n: number): Particle[] {
    const out: Particle[] = [];
    for (let i = 0; i < Math.max(p, n); i++) {
      if (i < p) out.push('p');
      if (i < n) out.push('n');
    }
    return out;
  }

  /** Particle radius and spacing for a nucleus of n particles: 15 and 13.5 for small ones, shrinking to fit up to ~300. */
  function nucleusSize(n: number): { r: number; spacing: number } {
    const spacing = Math.min(13.5, 100 / Math.sqrt(n + 1));
    return { r: Math.max(4, Math.min(15, Math.round(spacing * 1.1))), spacing };
  }

  function show(): void {
    const { bench } = ctx.progress;
    const v = verdict(ctx.progress);
    // The name stays hidden until the element has been crafted.
    const known = !!v.element && ctx.progress.own.includes(v.element.symbol);
    $('sym').textContent = known ? v.element!.symbol : '?';
    $('nam').textContent = known ? v.element!.name : v.element ? `Element ${v.element.protons}` : 'No element';
    // Remember what the player has tried, for the level goals.
    const flag = (f: string) => {
      if (!ctx.progress.flags.includes(f)) {
        ctx.progress.flags.push(f);
        ctx.save();
      }
    };
    if (bench.p && !v.stable && v.element) flag('unstable');
    if (bench.p && bench.e && v.stable && v.charge) flag('ion');
    const q = v.charge;
    $('facts').innerHTML = `Mass number ${v.massNumber}<br>Charge ${q > 0 ? '+' + q : q < 0 ? '−' + -q : 0}<br>${!bench.p ? 'No nucleus yet' : v.stable ? (v.radioactive ? 'Radioactive' : 'Stable') : 'Unstable'}`;
    say(v.message);
    for (const k of KINDS) {
      $(`n-${k}`).textContent = String(bench[k]);
    }
    $<HTMLButtonElement>('collect').disabled = !v.collect;
    count.sync();
    $('collect').textContent = count.value > 1 && v.collect ? `Collect ${count.value} atoms` : 'Collect atom';
    $<HTMLButtonElement>('empty').disabled = !bench.p && !bench.n && !bench.e;
    const again = $<HTMLButtonElement>('again');
    again.hidden = !last;
    if (last) again.textContent = `Build another ${BY_SYMBOL.get(lastSymbol)!.name.toLowerCase()}`;

    // Keep one drawn node per particle, so new ones fly in from below.
    const want: [string, Particle][] = [
      ...nucleusOrder(bench.p, bench.n).map((t, i): [string, Particle] => [`k${i}`, t]),
      ...Array.from({ length: bench.e }, (_, i): [string, Particle] => [`e${i}`, 'e']),
    ];
    const keys = new Set(want.map((w) => w[0]));
    for (const [key, o] of drawn) {
      if (!keys.has(key)) {
        o.g.remove();
        drawn.delete(key);
      }
    }
    // Bigger nuclei pack smaller particles, so even uranium fits on the stage.
    const size = nucleusSize(bench.p + bench.n);
    const big = size.r;
    for (const [key, t] of want) {
      let o = drawn.get(key);
      if (o && (o.t !== t || o.g.dataset.big !== String(big))) {
        o.g.remove();
        drawn.delete(key);
        o = undefined;
      }
      if (!o) {
        const g = svgEl('g');
        const r = t === 'e' ? 9 : size.r;
        const c = PARTICLE_LOOK[t];
        g.dataset.big = String(big);
        g.innerHTML = ball({ r, color: `var(${PARTICLE_VAR[t]})`, ink: 'var(--pi)', label: c.sign, fontSize: t === 'e' ? 15 : size.r * 1.25, shade: 'shade' });
        $(t === 'e' ? 'ge' : 'gn').append(g);
        o = { g, t, i: Number(key.slice(1)), x: t === 'p' ? -110 : t === 'n' ? 0 : 110, y: 170 };
        drawn.set(key, o);
      }
    }
  }

  function draw(time: number): void {
    const RM = ctx.reducedMotion;
    const v = verdict(ctx.progress);
    const wob = !v.stable && ctx.progress.bench.p && !RM ? 2.6 : 0;
    const N = ctx.progress.bench.p + ctx.progress.bench.n;
    const spacing = nucleusSize(N).spacing;
    $('fog').setAttribute('opacity', String(Math.min(1, ctx.progress.bench.e / 8)));
    for (const o of drawn.values()) {
      let x: number;
      let y: number;
      if (o.t === 'e') {
        const s = o.i * 2.399;
        const a = s + (RM ? 0 : time * (0.00022 + 0.00005 * (o.i % 4)) * (o.i % 2 ? 1 : -1));
        const r = 92 + 22 * Math.sin(s * 3 + (RM ? 0 : time * 0.0007));
        x = Math.cos(a) * r * 1.18;
        y = 12 + Math.sin(a) * r * 0.92;
      } else {
        const r = N < 2 ? 0 : spacing * Math.sqrt(o.i + 0.6);
        const a = o.i * 2.399;
        x = Math.cos(a) * r + wob * Math.sin(time * 0.04 + o.i * 2);
        y = 12 + Math.sin(a) * r + wob * Math.cos(time * 0.05 + o.i);
      }
      const k = RM ? 1 : 0.14;
      o.x += (x - o.x) * k;
      o.y += (y - o.y) * k;
      o.g.setAttribute('transform', `translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})`);
    }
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
    say('The particles are back in your inventory. Add a proton to start again.');
  });

  return { show, draw, say };
}
