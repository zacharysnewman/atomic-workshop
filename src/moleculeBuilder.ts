// The Molecule Builder tab: a workspace where collected atoms are dragged or tapped together.
// Like the Atom Builder, a molecule is built by hand, then collected, with a count to collect copies at once.
// The workspace rules, messages and layout are in the shared Rust core (core/src/workspace.rs); this draws it and passes on input.
import { $, type Ctx } from './app';
import { sub } from './chem';
import { call } from './core';
import { MOLECULE_BY_ID, MOLECULES, type MoleculeData } from './data';
import { ball, shadeGradient } from './sprite';
import { elementLook } from './theme';
import { moleculeDiscovery } from './celebrate';
import { feel, type FeelOptions } from './feel';
import type { Sfx } from './sound';
import { createStepper } from './stepper';
import type { Progress } from './store';
import { t } from './text';

interface Atom {
  id: number;
  el: string;
  x: number;
  y: number;
  /** Name of the finished molecule this atom is part of. Finished molecules are already in the inventory. */
  done?: string;
}
interface Workspace {
  atoms: Atom[];
  bonds: { a: number; b: number; o: number }[];
  sel: number | null;
  won: { ids: number[]; molecule: string } | null;
  w: number;
  h: number;
}
interface View {
  atoms: { id: number; r: number; free: number; knobs: number[]; label: string }[];
  bonds: string[];
  ready: { ids: number[]; molecule: string } | null;
  known: boolean;
  max: number;
  canUndo: boolean;
}
interface Reply {
  say?: string;
  feel?: Sfx;
  pitch: number;
  at?: number;
  shake?: number;
  discovered?: string;
  resetCount: boolean;
}
type Action =
  | { kind: 'add'; el: string }
  | { kind: 'tapAtom'; id: number }
  | { kind: 'join'; a: number; b: number }
  | { kind: 'tapBond'; index: number }
  | { kind: 'remove' | 'clear' | 'undo' }
  | { kind: 'collect'; count: number };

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

export function initMoleculeBuilder(ctx: Ctx): MoleculeBuilder {
  const svg = $('sm') as unknown as SVGSVGElement;
  const msg = $('msgM');
  let ws = call<Workspace>('workspaceNew');
  let view = call<View>('workspaceView', { ws, progress: ctx.progress });
  let drag: { id: number; pid: number; dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;
  let cand: number | null = null;
  let shake: number | null = null;
  let justDragged = false;

  const say = (text: string) => {
    msg.textContent = text;
  };
  const at = (id: number) => ws.atoms.find((a) => a.id === id);
  const viewOf = (id: number) => view.atoms.find((a) => a.id === id);
  const refreshView = () => {
    view = call<View>('workspaceView', { ws, progress: ctx.progress });
  };

  /** Sends an action to the core, then plays its feedback and shows its message. */
  function act(action: Action): Reply {
    const out = call<{ ws: Workspace; progress: Progress; reply: Reply }>('workspaceAct', { ws, progress: ctx.progress, action });
    ws = out.ws;
    Object.assign(ctx.progress, out.progress);
    const r = out.reply;
    refreshView();
    if (r.resetCount) count.reset();
    if (r.feel) {
      const opts: FeelOptions = { pitch: r.pitch };
      if (r.at !== undefined) opts.el = `a${r.at}`;
      else if (r.feel === 'ready' || r.feel === 'molecule') opts.el = svg;
      // Draw the new atom first, so its effect has somewhere to play.
      show();
      feel(r.feel, opts);
    }
    if (r.shake !== undefined) {
      shake = r.shake;
      setTimeout(() => {
        shake = null;
      }, 400);
    }
    if (r.say) say(r.say);
    ctx.save();
    ctx.refresh();
    show();
    // After a collect, the finished-molecule card says what was collected.
    if (action.kind === 'collect' && ws.won && r.say) $('win').querySelector('.have')!.textContent = r.say;
    if (r.discovered) {
      // A first collect gets the same fanfare as a new element. It plays its own sound.
      ctx.celebrate(
        moleculeDiscovery(MOLECULE_BY_ID.get(r.discovered)!, ctx.progress.found.length, MOLECULES.length, () =>
          document.getElementById('view3d')?.focus({ preventScroll: true }),
        ),
      );
    }
    return r;
  }

  const addAtom = (el: string) => void act({ kind: 'add', el });
  const readyMolecule = (): MoleculeData | null => (view.ready ? MOLECULE_BY_ID.get(view.ready.molecule)! : null);

  const count = createStepper({
    id: 'mcount',
    maxLabel: t('molecule.countMax'),
    max: () => view.max,
    say,
    fewest: t('molecule.fewest'),
    most: (max) => {
      const m = readyMolecule();
      if (!m) return t('molecule.finishFirst');
      return max === 1 ? t('molecule.noSpare', { name: m.name.toLowerCase() }) : t('molecule.most', { max, more: max - 1 });
    },
    onChange: () => syncCollect(),
  });

  function syncCollect(): void {
    const m = readyMolecule();
    count.sync();
    $('collectM').textContent =
      m && view.known
        ? t('molecule.collectNamed', { count: count.value, name: m.name.toLowerCase() })
        : count.value > 1
          ? t('molecule.collectMany', { count: count.value })
          : t('molecule.collect');
  }

  function show(): void {
    const keep = document.activeElement?.id;
    svg.innerHTML =
      `<defs>${shadeGradient('mshade')}</defs>` +
      `<line id="link" style="stroke:var(--sun)" stroke-width="8" stroke-linecap="round" stroke-dasharray="3 13" visibility="hidden"/>` +
      ws.bonds
        .map((b, i) => {
          const lines = Array.from({ length: b.o }, () => `<line class="v" style="stroke:var(--bond)" stroke-width="${b.o === 3 ? 8 : 11}" stroke-linecap="round"/>`).join('');
          return `<g class="bond" id="b${i}" data-b="${i}" tabindex="0" role="button" aria-label="${view.bonds[i] ?? ''}"><line stroke="transparent" stroke-width="44"/>${lines}</g>`;
        })
        .join('') +
      ws.atoms
        .map((a) => {
          const k = elementLook(a.el);
          const v = viewOf(a.id);
          const r = v?.r ?? k.r;
          const ring = (ws.won && ws.won.ids.includes(a.id)) || ws.sel === a.id;
          const knobsSvg = (v?.knobs ?? [])
            .map(() => '<g class="kn"><line style="stroke:var(--sun)" stroke-width="11" stroke-linecap="round"/><circle class="free" r="8" style="fill:var(--sun)"/></g>')
            .join('');
          return `<g class="atom" id="a${a.id}" data-a="${a.id}" data-el="${a.el}" tabindex="0" role="button" aria-pressed="${ws.sel === a.id}" aria-label="${v?.label ?? a.el}"><g class="${shake === a.id ? 'no' : ''}">${ring ? `<circle r="${r + 9}" fill="none" style="stroke:var(--sun)" stroke-width="5"/>` : ''}${knobsSvg}${ball({ r, color: k.fill, ink: k.ink, label: a.el, fontSize: a.el.length > 1 ? r * 0.75 : r * 0.9, shade: 'mshade' })}</g></g>`;
        })
        .join('');
    $('hint').hidden = ws.atoms.length > 0;
    $<HTMLButtonElement>('undo').disabled = !view.canUndo;
    $<HTMLButtonElement>('remove').disabled = ws.sel === null;
    $<HTMLButtonElement>('clear').disabled = !ws.atoms.length;
    const won = ws.won && MOLECULE_BY_ID.get(ws.won.molecule);
    $('win').hidden = !won;
    msg.hidden = !!won;
    if (won) {
      $('win').innerHTML = `<b>${won.name}, ${sub(won.formula)}</b><p>${won.fact}</p><p class="have">${t('molecule.have', { count: ctx.progress.molecules[ws.won!.molecule] ?? 0 })}</p><button id="view3d" class="go">${t('molecule.see3d')}</button>`;
    }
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
    ws.bonds.forEach((b, i) => {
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
    for (const a of ws.atoms) {
      const g = document.getElementById('a' + a.id);
      if (!g) continue;
      g.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})`);
      const v = viewOf(a.id);
      if (!v) continue;
      g.querySelectorAll('.kn').forEach((e, i) => {
        const c = Math.cos(v.knobs[i] ?? 0);
        const s = Math.sin(v.knobs[i] ?? 0);
        setLine(e.firstElementChild!, c * (v.r - 4), s * (v.r - 4), c * (v.r + 9), s * (v.r + 9));
        e.lastElementChild!.setAttribute('cx', String(c * (v.r + 10)));
        e.lastElementChild!.setAttribute('cy', String(s * (v.r + 10)));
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

  /** Runs the layout. Knob directions follow the atoms, so the view is refreshed too. */
  function step(times = 1): void {
    if (!ws.atoms.length) return;
    ws = call<Workspace>('workspaceStep', { ws, hold: drag && drag.moved ? drag.id : null, times });
    refreshView();
  }

  // ---------- input ----------
  const pos = (e: PointerEvent): [number, number] => {
    const r = svg.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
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
    if (!at(drag.id)) return;
    if (Math.hypot(x - drag.x, y - drag.y) > 7) drag.moved = true;
    if (drag.moved) {
      const out = call<{ ws: Workspace; nearest: number | null }>('workspaceDrag', { ws, id: drag.id, x: x + drag.dx, y: y + drag.dy });
      ws = out.ws;
      cand = out.nearest;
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
    if (!d.moved) act({ kind: 'tapAtom', id: d.id });
    else if (c !== null) act({ kind: 'join', a: d.id, b: c });
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);
  svg.addEventListener('click', (e) => {
    const g = (e.target as Element).closest<SVGGElement>('.bond');
    if (g && !justDragged) act({ kind: 'tapBond', index: Number(g.dataset.b) });
  });
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const a = (e.target as Element).closest<SVGGElement>('.atom');
    const b = (e.target as Element).closest<SVGGElement>('.bond');
    if (a || b) e.preventDefault();
    if (a) act({ kind: 'tapAtom', id: Number(a.dataset.a) });
    else if (b) act({ kind: 'tapBond', index: Number(b.dataset.b) });
  });
  $('win').addEventListener('click', (e) => {
    const won = ws.won && MOLECULE_BY_ID.get(ws.won.molecule);
    if (won && (e.target as Element).closest('#view3d')) ctx.openViewer(won, () => document.getElementById('view3d')?.focus({ preventScroll: true }));
  });
  $('collectM').addEventListener('click', () => {
    // The core puts the finished-molecule card away on a refused collect, since the card hides messages.
    act({ kind: 'collect', count: count.value });
  });
  $('undo').addEventListener('click', () => act({ kind: 'undo' }));
  $('remove').addEventListener('click', () => act({ kind: 'remove' }));
  $('clear').addEventListener('click', () => act({ kind: 'clear' }));

  function size(): void {
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    ws = call<Workspace>('workspaceResize', { ws, w: r.width, h: r.height });
  }
  new ResizeObserver(size).observe(svg);

  return {
    show() {
      size();
      refreshView();
      show();
    },
    step: () => step(ctx.reducedMotion ? 30 : 1),
    draw,
    addAtom,
    say,
    reset() {
      ws = call<Workspace>('workspaceNew');
      refreshView();
      msg.textContent = '';
      show();
    },
    sync() {
      refreshView();
      syncCollect();
    },
    get empty() {
      return !ws.atoms.length;
    },
  };
}
