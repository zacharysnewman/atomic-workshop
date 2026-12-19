// The Atom Builder tab: drawing and controls. The rules live in bench.ts and chem.ts.
import { $, svgEl, type Ctx } from './app';
import { buildAgain, collectAtom, emptyBench, maxCollect, moveParticle, verdict } from './bench';
import type { Particle } from './collector/game';
import { discovery } from './celebrate';
import { BY_SYMBOL, ELEMENTS } from './data';
import { PARTICLE_LOOK } from './look';
import { sound } from './sound';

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
    const { name, color } = PARTICLE_LOOK[k];
    return `<div class="bin"><strong><span class="dot" style="background:${color}"></span>${name}</strong><output id="n-${k}"></output><small id="left-${k}"></small><div><button id="less-${k}" aria-label="Take away one of the ${name.toLowerCase()}">−</button><button id="more-${k}" aria-label="Add one of the ${name.toLowerCase()}">+</button></div></div>`;
  }).join('');

  /** Returns false when the change was refused, after saying why. */
  function change(k: Particle, d: 1 | -1): boolean {
    const wasReady = !!verdict(ctx.progress).collect;
    const problem = moveParticle(ctx.progress, k, d);
    if (problem) {
      sound.play('deny');
      say(problem);
      return false;
    }
    const ready = !!verdict(ctx.progress).collect;
    if (ready && !wasReady) sound.play('ready');
    else sound.play(d > 0 ? `add-${k}` : 'remove');
    ctx.save();
    show();
    ctx.refresh();
    return true;
  }

  /** Tap to act once; hold to keep acting while the action succeeds. */
  function holdRepeat(b: HTMLButtonElement, act: () => boolean): void {
    let timer = 0;
    let held = false;
    const stop = () => clearTimeout(timer);
    b.addEventListener('pointerdown', () => {
      held = false;
      stop();
      const repeat = () => {
        held = true;
        if (act()) timer = window.setTimeout(repeat, 120);
      };
      timer = window.setTimeout(repeat, 450);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
    b.addEventListener('click', () => {
      stop();
      if (held) held = false;
      else act();
    });
  }

  for (const k of KINDS) {
    holdRepeat($<HTMLButtonElement>(`less-${k}`), () => change(k, -1));
    holdRepeat($<HTMLButtonElement>(`more-${k}`), () => change(k, 1));
  }

  // How many copies of the atom on the bench to collect at once.
  let count = 1;
  const benchName = () => {
    const v = verdict(ctx.progress);
    return v.element && ctx.progress.own.includes(v.element.symbol) ? `${v.element.name.toLowerCase()} atoms` : 'of this atom';
  };
  /** Changes the count, or says why it can't. Returns false when refused. */
  function stepCount(how: 'min' | 'less' | 'more' | 'max'): boolean {
    const max = maxCollect(ctx.progress);
    if (!max) return false;
    const down = how === 'min' || how === 'less';
    if (down ? count <= 1 : count >= max) {
      sound.play('deny');
      say(
        down
          ? 'You are already making 1, the fewest you can collect. Tap + or Max to make more at once.'
          : `${max} is the most you can make right now: you have particles for ${max} ${benchName()}. Collect more in the Particle Collector to make more.`,
      );
      return false;
    }
    count = how === 'min' ? 1 : how === 'max' ? max : count + (down ? -1 : 1);
    if (how === 'less') sound.play('remove');
    else if (how === 'more') sound.play('tap', 1 + Math.min(count, 20) * 0.03);
    else sound.play('toggle');
    show();
    return true;
  }
  holdRepeat($<HTMLButtonElement>('count-less'), () => stepCount('less'));
  holdRepeat($<HTMLButtonElement>('count-more'), () => stepCount('more'));
  $('count-min').addEventListener('click', () => stepCount('min'));
  $('count-max').addEventListener('click', () => stepCount('max'));

  const sa = $('sa');
  sa.innerHTML = `<defs><radialGradient id="shade" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".65"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#17323a" stop-opacity=".4"/></radialGradient><radialGradient id="cloud"><stop offset=".15" stop-color="#ffe45c" stop-opacity=".5"/><stop offset="1" stop-color="#ffe45c" stop-opacity="0"/></radialGradient></defs><ellipse id="fog" cy="12" rx="150" ry="122" fill="url(#cloud)"/><g id="gn"></g><g id="ge"></g>`;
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

  function show(): void {
    const { bench, particles } = ctx.progress;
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
    $('facts').innerHTML = `Mass number ${v.massNumber}<br>Charge ${q > 0 ? '+' + q : q < 0 ? '−' + -q : 0}<br>${!bench.p ? 'No nucleus yet' : v.stable ? 'Stable' : 'Unstable'}`;
    say(v.message);
    for (const k of KINDS) {
      $(`n-${k}`).textContent = String(bench[k]);
      $(`left-${k}`).textContent = `${particles[k]} left`;
    }
    $<HTMLButtonElement>('collect').disabled = !v.collect;
    const max = maxCollect(ctx.progress);
    count = Math.max(1, Math.min(count, max));
    $('count').textContent = String(count);
    for (const id of ['count-min', 'count-less', 'count-more', 'count-max']) $<HTMLButtonElement>(id).disabled = !max;
    $('collect').textContent = count > 1 && max ? `Collect ${count} atoms` : 'Collect atom';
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
    const big = bench.p + bench.n > 20;
    for (const [key, t] of want) {
      let o = drawn.get(key);
      if (o && (o.t !== t || o.g.dataset.big !== String(big))) {
        o.g.remove();
        drawn.delete(key);
        o = undefined;
      }
      if (!o) {
        const g = svgEl('g');
        const r = t === 'e' ? 9 : big ? 11 : 15;
        const c = PARTICLE_LOOK[t];
        g.dataset.big = String(big);
        g.innerHTML = `<circle r="${r}" fill="${c.color}"/><circle r="${r}" fill="url(#shade)"/><text y="${t === 'e' ? 5 : big ? 5 : 6}" text-anchor="middle" font-size="${t === 'e' ? 15 : big ? 15 : 19}" fill="#17323a">${c.sign}</text>`;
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
    const spacing = N > 20 ? 9.9 : 13.5;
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
    const made = collectAtom(ctx.progress, count);
    if (!made) return;
    last = recipe;
    lastSymbol = made.element.symbol;
    ctx.save();
    show();
    ctx.refresh();
    say(made.message);
    if (!made.first) {
      sound.play('craft');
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
      sound.play('deny');
      ctx.save();
      show();
      ctx.refresh();
      say(problem);
      return;
    }
    sound.play('ready');
    ctx.save();
    show();
    ctx.refresh();
  });
  $('empty').addEventListener('click', () => {
    emptyBench(ctx.progress);
    sound.play('remove', 0.8);
    ctx.save();
    show();
    ctx.refresh();
    say('The particles are back in your inventory. Add a proton to start again.');
  });

  return { show, draw, say };
}
