// The Molecule Builder tab: a workspace where collected atoms are dragged or tapped together.
// Like the Atom Builder, a molecule is built by hand, then collected, with a count to collect copies at once.
import { $, type Ctx } from './app';
import { analyse, sub, type Graph } from './chem';
import { BY_SYMBOL, MOLECULES, moleculeId, points, type MoleculeData } from './data';
import { noBondReason } from './look';
import { ball, shadeGradient } from './sprite';
import { elementLook } from './theme';
import { moleculeDiscovery } from './celebrate';
import { feel } from './feel';
import { collectMolecules, maxMolecules } from './craft';
import { createStepper } from './stepper';

export const MAX_ATOMS = 12;

interface Atom {
  id: number;
  el: string;
  x: number;
  y: number;
  /** Name of the finished molecule this atom is part of. Finished molecules are already in the inventory. */
  done?: string;
}
interface WBond {
  a: number;
  b: number;
  o: number;
}

export interface MoleculeBuilder {
  show(): void;
  step(): void;
  draw(): void;
  addAtom(el: string): void;
  say(text: string): void;
  reset(): void;
  /** Updates the count and Collect button after the inventory changes. */
  sync(): void;
  readonly empty: boolean;
}

const nameOf = (el: string) => BY_SYMBOL.get(el)?.name ?? el;
const plural = (n: number, word: string) => `${n === 1 ? 'one' : n === 2 ? 'two' : n === 3 ? 'three' : n === 4 ? 'four' : n} ${word}${n === 1 ? '' : 's'}`;
const ORDER_WORD = ['', 'Single', 'Double', 'Triple'];

export function initMoleculeBuilder(ctx: Ctx): MoleculeBuilder {
  const svg = $('sm') as unknown as SVGSVGElement;
  const msg = $('msgM');
  let atoms: Atom[] = [];
  let bonds: WBond[] = [];
  let nextId = 1;
  let hist: string[] = [];
  let sel: number | null = null;
  let drag: { id: number; pid: number; dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;
  let cand: number | null = null;
  let shake: number | null = null;
  let won: { ids: number[]; molecule: MoleculeData } | null = null;
  let justDragged = false;
  let W = 360;
  let H = 300;

  const say = (t: string) => {
    msg.textContent = t;
  };
  const at = (id: number) => atoms.find((a) => a.id === id);
  const look = (a: Atom) => elementLook(a.el);
  const bondsOf = (id: number) => bonds.filter((b) => b.a === id || b.b === id);
  const other = (b: WBond, id: number) => (b.a === id ? b.b : b.a);
  const used = (id: number) => bondsOf(id).reduce((s, b) => s + b.o, 0);
  const free = (a: Atom) => points(a.el) - used(a.id);
  const len = (b: WBond) => look(at(b.a)!).r + look(at(b.b)!).r + 21 - (b.o - 1) * 8;
  const live = () => atoms.filter((a) => !a.done);
  /** Undo history holds only atoms still being worked on, since finished molecules are in the inventory. */
  const push = () => {
    const ids = new Set(live().map((a) => a.id));
    hist.push(JSON.stringify([live(), bonds.filter((b) => ids.has(b.a))]));
    if (hist.length > 60) hist.shift();
    won = null;
  };

  function comp(id: number): number[] {
    const seen = new Set([id]);
    const queue = [id];
    while (queue.length) {
      const k = queue.pop()!;
      for (const b of bondsOf(k)) {
        const o = other(b, k);
        if (!seen.has(o)) {
          seen.add(o);
          queue.push(o);
        }
      }
    }
    return [...seen];
  }

  function graphOf(ids: number[]): Graph {
    const index = new Map(ids.map((id, i) => [id, i]));
    return {
      atoms: ids.map((id) => at(id)!.el),
      bonds: bonds.filter((b) => index.has(b.a)).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, o: b.o })),
    };
  }

  /** Remembers which atoms are on the workspace, so a reload gives them back. */
  function syncPlaced(): void {
    ctx.progress.placed = live().map((a) => a.el);
    ctx.save();
    ctx.refresh();
  }
  /** Gives atoms back to the inventory. Atoms in finished molecules are not given back. */
  function refund(list: Atom[]): void {
    for (const a of list) if (!a.done) ctx.progress.atoms[a.el] = (ctx.progress.atoms[a.el] ?? 0) + 1;
  }
  /** Clears finished molecules off the workspace. */
  function sweepDone(): void {
    const gone = new Set(atoms.filter((a) => a.done).map((a) => a.id));
    if (!gone.size) return;
    atoms = atoms.filter((a) => !gone.has(a.id));
    bonds = bonds.filter((b) => !gone.has(b.a));
    won = null;
  }
  const finishedText = (a: Atom) => `That ${a.done!.toLowerCase()} is finished and in your inventory. Place new atoms to build another.`;

  function addAtom(el: string): void {
    if (!points(el)) {
      feel('deny');
      say(noBondReason(el, nameOf(el)));
      return;
    }
    if ((ctx.progress.atoms[el] ?? 0) < 1) {
      feel('deny');
      say(`You have no ${nameOf(el).toLowerCase()} atoms left. Build more in the Atom Builder.`);
      return;
    }
    sweepDone();
    if (atoms.length >= MAX_ATOMS) {
      feel('deny');
      say(`The workspace holds ${MAX_ATOMS} atoms. Clear it or remove an atom first.`);
      return;
    }
    push();
    ctx.progress.atoms[el]--;
    feel('place', { pitch: 1 + (atoms.length % 4) * 0.06, el: `a${nextId}` });
    const n = atoms.length;
    const a = n * 2.4;
    atoms.push({ id: nextId++, el, x: W / 2 + Math.cos(a) * (n ? W * 0.26 : 0), y: H * 0.42 + Math.sin(a) * (n ? H * 0.24 : 0) });
    say(
      n
        ? 'Drag one atom onto another to join them, or tap one and then the other.'
        : `${nameOf(el)} has ${plural(points(el), 'connection point')}. Add another atom to connect it to.`,
    );
    syncPlaced();
    show();
  }

  function deny(a: Atom, text: string): void {
    feel('deny');
    shake = a.id;
    say(text);
    show();
    setTimeout(() => {
      shake = null;
    }, 400);
  }

  const fullText = (a: Atom) => {
    const p = points(a.el);
    return `${nameOf(a.el)} has ${plural(p, 'connection point')}, and ${p === 1 ? 'it is' : p === 2 ? 'both are' : 'all are'} already used. Join a different atom, or tap a bond to break it.`;
  };

  function join(i: number, k: number): void {
    const a = at(i);
    const b = at(k);
    if (!a || !b || i === k) return;
    for (const x of [a, b]) {
      if (x.done) {
        deny(x, finishedText(x));
        return;
      }
    }
    for (const x of [a, b]) {
      if (free(x) < 1) {
        deny(x, fullText(x));
        return;
      }
    }
    const old = bonds.find((q) => (q.a === i && q.b === k) || (q.a === k && q.b === i));
    if (old && old.o >= 3) {
      deny(a, 'Two atoms can share at most a triple bond. Join one of them to another atom instead.');
      return;
    }
    push();
    if (old) old.o++;
    else bonds.push({ a: i, b: k, o: 1 });
    if (!check(i)) feel('bond', { pitch: old ? 1 + (old.o - 1) * 0.25 : 1, el: `a${k}` });
    show();
  }

  function tapBond(b: WBond): void {
    const a = at(b.a)!;
    const c = at(b.b)!;
    if (a.done) {
      deny(a, finishedText(a));
      return;
    }
    if (free(a) > 0 && free(c) > 0 && b.o < 3) {
      join(b.a, b.b);
      return;
    }
    push();
    bonds = bonds.filter((x) => x !== b);
    feel('break');
    say(`Bond between ${nameOf(a.el).toLowerCase()} and ${nameOf(c.el).toLowerCase()} broken. Breaking a bond always takes energy.`);
    show();
  }

  /** The first finished, known molecule on the workspace that has not been collected yet. */
  function ready(): { ids: number[]; molecule: MoleculeData } | null {
    const seen = new Set<number>();
    for (const a of live()) {
      if (seen.has(a.id)) continue;
      const ids = comp(a.id);
      for (const i of ids) seen.add(i);
      const result = analyse(graphOf(ids));
      if (result.kind === 'known') return { ids, molecule: result.molecule };
    }
    return null;
  }

  const count = createStepper({
    id: 'mcount',
    maxLabel: 'Collect as many as your atoms allow',
    max: () => {
      const r = ready();
      return r ? 1 + maxMolecules(ctx.progress, r.molecule) : 1;
    },
    say,
    fewest: 'You are already collecting 1, the fewest you can collect. Tap + or Max to collect more at once.',
    most: (max) => {
      const r = ready();
      if (!r) return 'Finish a molecule first. Then you can collect copies of it, made from atoms in your inventory.';
      const name = r.molecule.name.toLowerCase();
      return max === 1
        ? `You have no spare atoms for another ${name}. Build more in the Atom Builder to collect more at once.`
        : `${max} is the most: the one you built, plus ${max - 1} from your atoms. Build more atoms in the Atom Builder to collect more.`;
    },
    onChange: () => syncCollect(),
  });

  function syncCollect(): void {
    const r = ready();
    count.sync();
    const known = r && ctx.progress.found.includes(moleculeId(r.molecule));
    $('collectM').textContent = known ? `Collect ${count.value} ${r.molecule.name.toLowerCase()}` : count.value > 1 ? `Collect ${count.value} molecules` : 'Collect molecule';
  }

  function collect(): void {
    const r = ready();
    if (!r) {
      // The finished-molecule card hides messages, so put it away first.
      if (won) {
        won = null;
        show();
      }
      feel('deny');
      say(
        live().length
          ? 'Nothing to collect yet. Join atoms until no yellow knobs are left and the shape is one of the molecules in this game.'
          : 'Nothing to collect yet. Place atoms and join them into a molecule first.',
      );
      return;
    }
    const m = r.molecule;
    const result = collectMolecules(ctx.progress, m, count.value);
    if (!result.ok) {
      feel('deny');
      say(result.message);
      return;
    }
    // The atoms now belong to the molecule, which is in the inventory. It stays in view until the next atom is placed.
    for (const i of r.ids) at(i)!.done = m.name;
    hist = [];
    sel = null;
    won = r;
    count.reset();
    say(result.message);
    syncPlaced();
    if (result.first) {
      // A first collect gets the same fanfare as a new element. It plays its own sound.
      ctx.celebrate(
        moleculeDiscovery(m, ctx.progress.found.length, MOLECULES.length, () => document.getElementById('view3d')?.focus({ preventScroll: true })),
      );
    } else feel('molecule', { pitch: 0.9, el: svg });
    show();
    if (won) $('win').querySelector('.have')!.textContent = result.message;
  }

  /** Returns true when the group became a known molecule, ready to collect. */
  function check(id: number): boolean {
    const ids = comp(id);
    const result = analyse(graphOf(ids));
    if (result.kind === 'open' || result.kind === 'over') {
      const a = at(ids[result.atom])!;
      if (result.kind === 'over') {
        say(`${nameOf(a.el)} has too many bonds. Tap one of its bonds to break it.`);
        return false;
      }
      const pair = bonds.find((b) => ids.includes(b.a) && b.o < 3 && free(at(b.a)!) > 0 && free(at(b.b)!) > 0);
      const hint = pair
        ? ` Add more atoms, or tap the bond between ${nameOf(at(pair.a)!.el).toLowerCase()} and ${nameOf(at(pair.b)!.el).toLowerCase()} to make it ${pair.o === 1 ? 'double' : 'triple'}.`
        : ' Add another atom to use it.';
      say(`Joined, but not finished. ${nameOf(a.el)} still has ${plural(result.free, 'free connection point')}.${hint}`);
      return false;
    }
    if (result.kind === 'unknown') {
      say("Every connection point is used, but this isn't one of the molecules in this game. Tap a bond to break it and try a different arrangement.");
      return false;
    }
    const m = result.molecule;
    // Finished, but not yet in the inventory: the player collects it, like an atom.
    count.reset();
    // Like elements, a molecule's name stays hidden until it is first collected.
    say(
      ctx.progress.found.includes(moleculeId(m))
        ? `That's ${m.name.toLowerCase()}, ${sub(m.formula)}. Collect it to add it to your inventory, or set a count to collect more at once.`
        : 'Every connection point is used, and this is a molecule in the game. Collect it to discover which one it is.',
    );
    feel('ready', { el: svg });
    return true;
  }

  // Position-based layout: keeps bond lengths and bond angles, and pushes loose atoms apart.
  function step(): void {
    const hold = drag && drag.moved ? drag.id : null;
    const hc = hold ? new Set(comp(hold)) : null;
    const fix = (a: Atom, b: Atom, d: number, k: number, onlyIfCloser = false) => {
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let l = Math.hypot(dx, dy);
      if (l < 0.5) {
        dx = 0.6;
        dy = 0.8;
        l = 1;
      }
      if (onlyIfCloser && l >= d) return;
      const f = ((l - d) / l) * k;
      const wa = a.id === hold ? 0 : b.id === hold ? 1 : 0.5;
      const wb = 1 - wa;
      a.x += dx * f * wa;
      a.y += dy * f * wa;
      b.x -= dx * f * wb;
      b.y -= dy * f * wb;
    };
    const chord = (l1: number, l2: number, deg: number) => Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos((deg * Math.PI) / 180));
    for (let it = 0; it < 4; it++) {
      const near = new Set<string>();
      const mark = (u: number, v: number) => near.add(u + ',' + v).add(v + ',' + u);
      for (const b of bonds) {
        fix(at(b.a)!, at(b.b)!, len(b), 0.35);
        mark(b.a, b.b);
      }
      for (const a of atoms) {
        const bs = bondsOf(a.id);
        if (bs.length < 2) continue;
        if (bs.length === 2) {
          const [p, q] = bs;
          const u = other(p, a.id);
          const v = other(q, a.id);
          if (near.has(u + ',' + v)) continue;
          // Straight with a triple bond or two double bonds, bent like water for oxygen and sulfur, otherwise 120°.
          const angle = used(a.id) >= 4 ? 180 : points(a.el) === 2 ? 104.5 : 120;
          fix(at(u)!, at(v)!, chord(len(p), len(q), angle), 0.3);
          mark(u, v);
        } else {
          // Three or four neighbours spread out evenly on the flat workspace.
          const angle = 360 / bs.length;
          for (let x = 0; x < bs.length; x++) {
            for (let y = x + 1; y < bs.length; y++) {
              const u = other(bs[x], a.id);
              const v = other(bs[y], a.id);
              if (near.has(u + ',' + v)) continue;
              fix(at(u)!, at(v)!, chord(len(bs[x]), len(bs[y]), angle) * 0.98, 0.3, true);
              mark(u, v);
            }
          }
        }
      }
      for (let i = 0; i < atoms.length; i++) {
        for (let j = i + 1; j < atoms.length; j++) {
          const a = atoms[i];
          const b = atoms[j];
          if (near.has(a.id + ',' + b.id) || (hc && hc.has(a.id) !== hc.has(b.id))) continue;
          const d = look(a).r + look(b).r + 30;
          if (Math.hypot(a.x - b.x, a.y - b.y) < d) fix(a, b, d, 0.12);
        }
      }
      for (const a of atoms) {
        const r = look(a).r + 8;
        a.x = Math.max(r, Math.min(W - r, a.x));
        a.y = Math.max(r, Math.min(H - r, a.y));
      }
    }
  }

  /** Directions of unused connection points, spread into the gaps between bonds. */
  function knobs(a: Atom): number[] {
    const f = free(a);
    if (f <= 0) return [];
    const neighbours = [...new Set(bondsOf(a.id).map((b) => other(b, a.id)))].map((id) => at(id)!);
    if (!neighbours.length) {
      if (f === 2) return [0.66, 2.48];
      return Array.from({ length: f }, (_, i) => -Math.PI / 2 + (i * 2 * Math.PI) / f);
    }
    const dirs = neighbours.map((o) => Math.atan2(o.y - a.y, o.x - a.x));
    if (points(a.el) === 2 && neighbours.length === 1 && f === 1) return [dirs[0] + 1.824];
    const slots = neighbours.length + f;
    const gap = (x: number, y: number) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
    const candidates = Array.from({ length: slots - 1 }, (_, i) => dirs[0] + ((i + 1) * 2 * Math.PI) / slots);
    return candidates
      .map((c) => ({ c, d: Math.min(...dirs.map((d) => gap(c, d))) }))
      .sort((x, y) => y.d - x.d)
      .slice(0, f)
      .map((x) => x.c);
  }

  function show(): void {
    const keep = document.activeElement?.id;
    if (sel !== null && !at(sel)) sel = null;
    svg.innerHTML =
      `<defs>${shadeGradient('mshade')}</defs>` +
      `<line id="link" style="stroke:var(--sun)" stroke-width="8" stroke-linecap="round" stroke-dasharray="3 13" visibility="hidden"/>` +
      bonds
        .map((b, i) => {
          const lines = Array.from({ length: b.o }, () => `<line class="v" style="stroke:var(--bond)" stroke-width="${b.o === 3 ? 8 : 11}" stroke-linecap="round"/>`).join('');
          return `<g class="bond" id="b${i}" data-b="${i}" tabindex="0" role="button" aria-label="${ORDER_WORD[b.o]} bond between ${nameOf(at(b.a)!.el)} and ${nameOf(at(b.b)!.el)}"><line stroke="transparent" stroke-width="44"/>${lines}</g>`;
        })
        .join('') +
      atoms
        .map((a) => {
          const k = look(a);
          const r = k.r;
          const ring = (won && won.ids.includes(a.id)) || sel === a.id;
          const knobsSvg = knobs(a)
            .map(() => '<g class="kn"><line style="stroke:var(--sun)" stroke-width="11" stroke-linecap="round"/><circle class="free" r="8" style="fill:var(--sun)"/></g>')
            .join('');
          return `<g class="atom" id="a${a.id}" data-a="${a.id}" data-el="${a.el}" tabindex="0" role="button" aria-pressed="${sel === a.id}" aria-label="${nameOf(a.el)}, ${free(a)} free connection points"><g class="${shake === a.id ? 'no' : ''}">${ring ? `<circle r="${r + 9}" fill="none" style="stroke:var(--sun)" stroke-width="5"/>` : ''}${knobsSvg}${ball({ r, color: k.fill, ink: k.ink, label: a.el, fontSize: a.el.length > 1 ? r * 0.75 : r * 0.9, shade: 'mshade' })}</g></g>`;
        })
        .join('');
    $('hint').hidden = atoms.length > 0;
    $<HTMLButtonElement>('undo').disabled = !hist.length;
    $<HTMLButtonElement>('remove').disabled = sel === null;
    $<HTMLButtonElement>('clear').disabled = !atoms.length;
    $('win').hidden = !won;
    msg.hidden = !!won;
    if (won) $('win').innerHTML = `<b>${won.molecule.name}, ${sub(won.molecule.formula)}</b><p>${won.molecule.fact}</p><p class="have">You have ${ctx.progress.molecules[moleculeId(won.molecule)] ?? 0}.</p><button id="view3d" class="go">See it in 3D</button>`;
    syncCollect();
    if (keep && /^[ab]\d+$/.test(keep) && document.getElementById(keep)) document.getElementById(keep)!.focus();
    draw();
  }

  function setLine(l: Element, x1: number, y1: number, x2: number, y2: number): void {
    l.setAttribute('x1', x1.toFixed(1));
    l.setAttribute('y1', y1.toFixed(1));
    l.setAttribute('x2', x2.toFixed(1));
    l.setAttribute('y2', y2.toFixed(1));
  }

  const OFFSETS: Record<number, number[]> = { 1: [0], 2: [-9, 9], 3: [-12, 0, 12] };
  function draw(): void {
    bonds.forEach((b, i) => {
      const g = document.getElementById('b' + i);
      if (!g) return;
      const a = at(b.a)!;
      const c = at(b.b)!;
      const l = Math.hypot(c.x - a.x, c.y - a.y) || 1;
      const nx = -(c.y - a.y) / l;
      const ny = (c.x - a.x) / l;
      g.querySelectorAll('line').forEach((ln, j) => {
        const o = j ? OFFSETS[b.o][j - 1] : 0;
        setLine(ln, a.x + nx * o, a.y + ny * o, c.x + nx * o, c.y + ny * o);
      });
    });
    for (const a of atoms) {
      const g = document.getElementById('a' + a.id);
      if (!g) continue;
      g.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})`);
      const ks = knobs(a);
      g.querySelectorAll('.kn').forEach((e, i) => {
        const r = look(a).r;
        const c = Math.cos(ks[i] ?? 0);
        const s = Math.sin(ks[i] ?? 0);
        setLine(e.firstElementChild!, c * (r - 4), s * (r - 4), c * (r + 9), s * (r + 9));
        e.lastElementChild!.setAttribute('cx', String(c * (r + 10)));
        e.lastElementChild!.setAttribute('cy', String(s * (r + 10)));
      });
    }
    const link = document.getElementById('link');
    if (link) {
      const a = drag && at(drag.id);
      const b = cand !== null ? at(cand) : undefined;
      link.setAttribute('visibility', a && b ? 'visible' : 'hidden');
      if (a && b) setLine(link, a.x, a.y, b.x, b.y);
    }
  }

  // ---------- input ----------
  const pos = (e: PointerEvent): [number, number] => {
    const r = svg.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function nearest(id: number): number | null {
    const a = at(id)!;
    const c = new Set(comp(id));
    let best: number | null = null;
    let bd = 1e9;
    for (const b of atoms) {
      if (c.has(b.id)) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < look(a).r + look(b).r + 36 && d < bd) {
        bd = d;
        best = b.id;
      }
    }
    return best;
  }
  function tapAtom(id: number): void {
    if (sel !== null && sel !== id) {
      const s = sel;
      sel = null;
      join(s, id);
    } else {
      sel = sel === id ? null : id;
      feel('tap', { pitch: sel === null ? 0.85 : 1 });
      if (sel !== null) say(`${nameOf(at(id)!.el)} selected. Tap another atom to join them.`);
      show();
    }
  }
  svg.addEventListener('pointerdown', (e) => {
    if (drag) return;
    const g = (e.target as Element).closest<SVGGElement>('.atom');
    if (!g) return;
    const [x, y] = pos(e);
    const a = at(Number(g.dataset.a))!;
    drag = { id: a.id, pid: e.pointerId, dx: a.x - x, dy: a.y - y, x, y, moved: false };
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Not every pointer can be captured.
    }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const [x, y] = pos(e);
    const a = at(drag.id);
    if (!a) return;
    if (Math.hypot(x - drag.x, y - drag.y) > 7) drag.moved = true;
    if (drag.moved) {
      const r = look(a).r + 8;
      a.x = Math.max(r, Math.min(W - r, x + drag.dx));
      a.y = Math.max(r, Math.min(H - r, y + drag.dy));
      cand = nearest(drag.id);
    }
  });
  const drop = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag;
    const c = cand;
    drag = null;
    cand = null;
    justDragged = true;
    setTimeout(() => {
      justDragged = false;
    }, 0);
    if (e.type === 'pointercancel' || !at(d.id)) return;
    if (!d.moved) tapAtom(d.id);
    else if (c !== null) join(d.id, c);
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);
  svg.addEventListener('click', (e) => {
    const g = (e.target as Element).closest<SVGGElement>('.bond');
    if (g && !justDragged) tapBond(bonds[Number(g.dataset.b)]);
  });
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const a = (e.target as Element).closest<SVGGElement>('.atom');
    const b = (e.target as Element).closest<SVGGElement>('.bond');
    if (a || b) e.preventDefault();
    if (a) tapAtom(Number(a.dataset.a));
    else if (b) tapBond(bonds[Number(b.dataset.b)]);
  });
  $('win').addEventListener('click', (e) => {
    if (won && (e.target as Element).closest('#view3d')) ctx.openViewer(won.molecule, () => document.getElementById('view3d')?.focus({ preventScroll: true }));
  });
  $('collectM').addEventListener('click', collect);
  $('undo').addEventListener('click', () => {
    const last = hist.pop();
    if (!last) return;
    const [restored, restoredBonds] = JSON.parse(last) as [Atom[], WBond[]];
    // Atoms that the undo takes off the workspace go back to the inventory, and ones it brings back come out of it.
    for (const a of live()) ctx.progress.atoms[a.el] = (ctx.progress.atoms[a.el] ?? 0) + 1;
    for (const a of restored) ctx.progress.atoms[a.el] = (ctx.progress.atoms[a.el] ?? 0) - 1;
    atoms = restored;
    bonds = restoredBonds;
    won = null;
    feel('remove');
    say('Undone.');
    syncPlaced();
    show();
  });
  $('remove').addEventListener('click', () => {
    if (sel === null) return;
    const picked = at(sel)!;
    sel = null;
    feel('remove');
    if (picked.done) {
      say(`The finished ${picked.done.toLowerCase()} is put away. It stays in your inventory.`);
      sweepDone();
    } else {
      push();
      bonds = bonds.filter((b) => b.a !== picked.id && b.b !== picked.id);
      atoms = atoms.filter((a) => a.id !== picked.id);
      refund([picked]);
      say(`${nameOf(picked.el)} is back in your inventory.`);
    }
    syncPlaced();
    show();
  });
  $('clear').addEventListener('click', () => {
    push();
    refund(atoms);
    atoms = [];
    bonds = [];
    won = null;
    feel('remove', { pitch: 0.8 });
    say('Workspace cleared. Unfinished atoms are back in your inventory.');
    syncPlaced();
    show();
  });

  function size(): void {
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const fx = r.width / W;
    const fy = r.height / H;
    if (Math.abs(fx - 1) > 0.01 || Math.abs(fy - 1) > 0.01) {
      for (const a of atoms) {
        a.x *= fx;
        a.y *= fy;
      }
    }
    W = r.width;
    H = r.height;
  }
  new ResizeObserver(size).observe(svg);

  return {
    show() {
      size();
      show();
    },
    step,
    draw,
    addAtom,
    say,
    reset() {
      atoms = [];
      bonds = [];
      hist = [];
      sel = null;
      won = null;
      msg.textContent = '';
      show();
    },
    sync: syncCollect,
    get empty() {
      return !atoms.length;
    },
  };
}

export const MOLECULE_COUNT = MOLECULES.length;
