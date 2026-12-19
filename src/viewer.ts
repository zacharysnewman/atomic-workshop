// A 3D view of a finished molecule, drawn in SVG. Drag, or use the arrow keys, to turn it.
import { $ } from './app';
import { parseSmiles, sub } from './chem';
import type { MoleculeData } from './data';
import { describeShape, layout, type Vec } from './geometry';
import { ELEMENT_LOOK } from './look';
import { sound } from './sound';

export type OpenViewer = (m: MoleculeData, onClose?: () => void) => void;

export function initViewer(reducedMotion: boolean): OpenViewer {
  const overlay = $('viewer');
  const svg = $('v3d') as unknown as SVGSVGElement;
  const close = $<HTMLButtonElement>('viewer-close');
  const main = document.querySelector('main')!;
  let atoms: string[] = [];
  let bonds: { a: number; b: number; o: number }[] = [];
  let pos: Vec[] = [];
  let yaw = 0.6;
  let pitch = -0.35;
  let spin = !reducedMotion;
  let frame = 0;
  let drag: { x: number; y: number; yaw: number; pitch: number; id: number } | null = null;
  let after: (() => void) | undefined;

  function project(p: Vec): [number, number, number] {
    const [x, y, z] = p;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    const k = 420 / (420 + z2);
    return [x1 * k, y2 * k, z2];
  }

  function draw(): void {
    const pts = pos.map(project);
    const items: { z: number; svg: string }[] = [];
    for (const b of bonds) {
      const [x1, y1, z1] = pts[b.a];
      const [x2, y2, z2] = pts[b.b];
      const l = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / l;
      const ny = (x2 - x1) / l;
      const offsets = b.o === 1 ? [0] : b.o === 2 ? [-5, 5] : [-7, 0, 7];
      const lines = offsets
        .map((o) => `<line x1="${(x1 + nx * o).toFixed(1)}" y1="${(y1 + ny * o).toFixed(1)}" x2="${(x2 + nx * o).toFixed(1)}" y2="${(y2 + ny * o).toFixed(1)}" stroke="#fff7e6" stroke-width="${b.o === 1 ? 8 : 5}" stroke-linecap="round"/>`)
        .join('');
      items.push({ z: (z1 + z2) / 2 + 1, svg: lines });
    }
    atoms.forEach((s, i) => {
      const [x, y, z] = pts[i];
      const look = ELEMENT_LOOK[s];
      const r = look.r * 0.62 * (420 / (420 + z));
      items.push({
        z,
        svg: `<g class="v-atom" data-el="${s}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${r.toFixed(1)}" fill="${look.fill}"/><circle r="${r.toFixed(1)}" fill="url(#vshade)"/><text y="${(r * 0.32).toFixed(1)}" text-anchor="middle" font-size="${(r * (s.length > 1 ? 0.75 : 0.9)).toFixed(1)}" fill="${look.ink}">${s}</text></g>`,
      });
    });
    // Furthest first, so nearer atoms cover the ones behind.
    items.sort((a, b) => b.z - a.z);
    $('vscene').innerHTML = items.map((i) => i.svg).join('');
  }

  function loop(): void {
    cancelAnimationFrame(frame);
    const tick = () => {
      if (overlay.hidden) return;
      if (spin && !drag) {
        yaw += 0.008;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function hide(): void {
    if (overlay.hidden) return;
    overlay.hidden = true;
    main.inert = false;
    document.body.classList.remove('locked');
    cancelAnimationFrame(frame);
    after?.();
    after = undefined;
  }

  close.addEventListener('click', hide);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) hide();
  });
  overlay.addEventListener('keydown', (e) => {
    const turn: Record<string, [number, number]> = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] };
    if (e.key === 'Escape') hide();
    else if (turn[e.key] && e.target === svg) {
      e.preventDefault();
      spin = false;
      yaw += turn[e.key][0];
      pitch = Math.max(-1.4, Math.min(1.4, pitch + turn[e.key][1]));
      sound.play('tap', 0.8);
      draw();
    }
  });
  svg.addEventListener('pointerdown', (e) => {
    spin = false;
    drag = { x: e.clientX, y: e.clientY, yaw, pitch, id: e.pointerId };
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Not every pointer can be captured.
    }
    sound.play('tap', 0.8);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.012;
    pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.012));
    draw();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) svg.addEventListener(type, () => (drag = null));

  return (m, onClose) => {
    const g = parseSmiles(m.smiles);
    atoms = g.atoms;
    bonds = g.bonds;
    pos = layout(g, (a, b) => (ELEMENT_LOOK[g.atoms[a]].r + ELEMENT_LOOK[g.atoms[b]].r) * 0.95 - 4);
    // Fit the molecule in the view.
    const extent = Math.max(40, ...pos.map((p) => Math.hypot(...p) + 24));
    const half = Math.max(120, extent);
    svg.setAttribute('viewBox', `${-half} ${-half} ${half * 2} ${half * 2}`);
    yaw = 0.6;
    pitch = -0.35;
    spin = !reducedMotion;
    $('viewer-title').textContent = `${m.name}, ${sub(m.formula)}`;
    $('viewer-shape').textContent = describeShape(g);
    $('viewer-fact').textContent = m.fact;
    after = onClose;
    main.inert = true;
    document.body.classList.add('locked');
    overlay.hidden = false;
    draw();
    loop();
    close.focus();
  };
}
