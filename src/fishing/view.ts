// Draws the Fishing tab on a canvas and wires up touch, mouse and keyboard.
// The ocean is drawn in perspective from behind and above the boat, which stays put on screen while the sea moves.
// Holding anywhere on the water sails; the drag from where the finger landed steers. Letting go stops the boat.
import { $, type Ctx } from '../app';
import { particleWord } from '../look';
import { onTheme, particleColor, tokens } from '../theme';
import { PARTICLES } from '../collector/game';
import { FISHING, createGame, schoolsNear, step, type FishEvent, type Game, type Input, type School, type Vec2 } from './game';
import { feel, type Feedback } from '../feel';
import { t } from '../text';

const V = FISHING.view;
/** The view is `width` units across; its height follows the screen's shape, since the ocean fills the screen. */
const W = V.width;
let H = W * (4 / 3);
let HORIZON = 0;
/** Chosen so the boat (no distance ahead) sits at `boatAt` of the height. */
let FOCAL = 0;
function frameView(height: number): void {
  H = height;
  HORIZON = H * V.horizon;
  FOCAL = ((V.boatAt * H - HORIZON) * V.behind) / V.camera;
}
frameView(H);
/** The drag, in pixels, at which the drawn knob reaches the edge of its ring. */
const KNOB = 36;
/** Each particle's name in data/rules.json. */
const RULE = { p: 'proton', n: 'neutron', e: 'electron' } as const;

interface Point {
  x: number;
  y: number;
  /** Pixels per ocean unit here. */
  s: number;
  /** How much the ground is squashed here, from 0 to 1. */
  k: number;
  /** Distance ahead of the boat. */
  z: number;
}

interface Popup {
  text: string;
  color: string;
  x: number;
  y: number;
  age: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  color: string;
}

export interface Fishing {
  /** Called when the tab is shown or hidden. */
  setActive(active: boolean): void;
  readonly game: Game;
}

/** A steady pseudo-random number from 0 to 1 for a pair of integers, for placing waves. */
const hash = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function initFishing(ctx: Ctx): Fishing {
  const canvas = $<HTMLCanvasElement>('ocean');
  const act = $<HTMLButtonElement>('fishAct');
  const msg = $('msgF');
  const reel = $('reel');
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas is not supported');

  const game = createGame(Date.now(), ctx.reducedMotion);
  const input: Input = { steer: null, act: false };
  const keys = new Set<string>();
  let schools: School[] = schoolsNear(game);
  let pointer: { id: number; origin: Vec2; at: Vec2 } | null = null;
  let trail: Vec2[] = [];
  let popups: Popup[] = [];
  let sparks: Spark[] = [];
  let shakePx = 0;
  let shakeLeft = 0;
  let active = false;
  let frame = 0;
  let last = 0;
  let scale = 1;

  /** Tests drive the game directly. Only when the browser is automated. */
  if (navigator.webdriver) (window as unknown as { __fish: unknown }).__fish = { game, schools: () => schoolsNear(game) };

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    scale = rect.width / W;
    frameView((W * rect.height) / rect.width);
    // Every theme draws at the screen's full resolution, so the ocean stays sharp.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    g!.setTransform(dpr * scale, 0, 0, dpr * (rect.height / H), 0, 0);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  onTheme(resize);
  const font = (size: number) => `600 ${size}px ${tokens().font}`;

  // ---------- projection ----------
  function project(wx: number, wy: number): Point | null {
    const z = game.y - wy;
    const zc = z + V.behind;
    if (zc < 30) return null;
    const s = FOCAL / zc;
    return { x: W / 2 + (wx - game.x) * s, y: HORIZON + V.camera * s, s, k: Math.min(1, V.camera / zc), z };
  }
  const fog = (p: Point) => Math.max(0, Math.min(1, 1 - p.z / V.range));
  const dir = (h: number): Vec2 => ({ x: Math.sin(h), y: -Math.cos(h) });

  // ---------- feedback ----------
  function fx(f: Feedback, x: number, y: number, color = tokens().sun): void {
    if (f.sparks) {
      for (let i = 0; i < f.sparks; i++) {
        const a = (i / f.sparks) * Math.PI * 2 + Math.random() * 0.5;
        const v = 50 + Math.random() * 70;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, color });
      }
    }
    if (f.shake && f.shake >= shakePx) {
      shakePx = f.shake;
      shakeLeft = 0.25;
    }
  }

  function floatScreen(): Vec2 {
    const l = game.line;
    const p = l.state === 'idle' ? null : project(l.x, l.y);
    return p ?? { x: W / 2, y: V.boatAt * H };
  }

  function handle(events: FishEvent[], say: string | null): void {
    if (say) msg.textContent = say;
    const f = floatScreen();
    let changed = false;
    for (const ev of events) {
      switch (ev.kind) {
        case 'cast':
          fx(feel('cast', { el: act }), f.x, f.y);
          break;
        case 'lineIn':
        case 'sailedOff':
          feel('linein', { el: ev.kind === 'lineIn' ? act : null });
          break;
        case 'moving':
          feel('deny', { el: act });
          break;
        case 'bite':
          fx(feel('bite', { drawn: true }), f.x, f.y);
          break;
        case 'missed':
        case 'escape':
          fx(feel('escape', { el: act }), f.x, f.y);
          break;
        case 'hook':
          feel('hook', { el: act });
          break;
        case 'reelHit':
          // Each hit rises in pitch, towards the catch.
          feel('hook', { el: 'reelZone', pitch: 2 ** ((FISHING.reel.hits - ev.left) / 6) });
          break;
        case 'reelMiss':
          feel('deny', { el: 'reel' });
          break;
        case 'catch': {
          fx(feel('catch', { el: null }), f.x, f.y, particleColor(ev.particle));
          ctx.progress.particles[ev.particle] += ev.amount;
          ctx.progress.collected += ev.amount;
          changed = true;
          popups.push({
            text: t('fishing.popup', { count: particleWord(ev.particle, ev.amount) }),
            color: particleColor(ev.particle),
            x: f.x,
            y: f.y,
            age: 0,
          });
          break;
        }
        case 'stopped':
          break;
      }
    }
    if (changed) {
      ctx.save();
      ctx.refresh();
    }
    if (events.length) hud();
  }

  function hud(): void {
    for (const k of PARTICLES) $(`trip-${k}`).textContent = String(game.trip[k]);
    const l = game.line;
    act.textContent = t(l.state === 'idle' ? 'fishing.cast' : l.state === 'waiting' ? 'fishing.pullIn' : 'fishing.reel');
    act.classList.toggle('alert', l.state === 'bite');
    reel.hidden = l.state !== 'reeling';
    canvas.dataset.line = l.state;
  }

  function meter(): void {
    const l = game.line;
    if (l.state !== 'reeling') return;
    const size = FISHING.reel.zone[RULE[l.particle]];
    const zone = $('reelZone');
    zone.style.left = `${(l.zone - size / 2) * 100}%`;
    zone.style.width = `${size * 100}%`;
    $('reelMarker').style.left = `${l.marker * 100}%`;
    const landed = l.hits / FISHING.reel.hits;
    $('reelFill').style.width = `${landed * 100}%`;
    const inside = Math.abs(l.marker - l.zone) <= size / 2;
    reel.classList.toggle('inside', inside);
    reel.setAttribute('aria-valuenow', String(Math.round(landed * 100)));
  }

  // ---------- the loop ----------
  function steerFromKeys(): Vec2 | null {
    if (!keys.size) return null;
    const x = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const y = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    // Holding a key with no direction (two opposite keys) sails straight on.
    return { x: x * 100, y: y * 100 };
  }

  function loop(): void {
    cancelAnimationFrame(frame);
    last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      input.steer = steerFromKeys() ?? (pointer ? { x: (pointer.at.x - pointer.origin.x) * scale, y: (pointer.at.y - pointer.origin.y) * scale } : null);
      const out = step(game, dt, input);
      input.act = false;
      schools = out.schools;
      handle(out.events, out.say);
      const lastPoint = trail[trail.length - 1];
      if (!lastPoint || Math.hypot(lastPoint.x - game.x, lastPoint.y - game.y) > 5) {
        trail.push({ x: game.x, y: game.y });
        if (trail.length > V.trail) trail = trail.slice(-V.trail);
      }
      for (const p of popups) p.age += dt;
      popups = popups.filter((p) => p.age < 1.2);
      for (const k of sparks) {
        k.age += dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.vx *= 0.92;
        k.vy *= 0.92;
      }
      sparks = sparks.filter((k) => k.age < 0.5);
      shakeLeft = Math.max(0, shakeLeft - dt);
      canvas.dataset.speed = game.speed.toFixed(1);
      meter();
      draw();
      if (active) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  // ---------- drawing ----------
  function waves(k: ReturnType<typeof tokens>): void {
    const gap = V.waveGap;
    const time = game.calm ? 0 : game.time;
    g!.strokeStyle = k.foam;
    g!.lineCap = 'round';
    const zFar = V.range;
    const zNear = -(V.behind - V.camera * 0.5);
    for (let gy = Math.floor((game.y - zFar) / gap); gy <= Math.ceil((game.y - zNear) / gap); gy++) {
      const z = game.y - gy * gap;
      const s = FOCAL / (z + V.behind);
      const half = W / 2 / s + gap;
      for (let gx = Math.floor((game.x - half) / gap); gx <= Math.ceil((game.x + half) / gap); gx++) {
        const r = hash(gx, gy);
        const wx = (gx + r) * gap + Math.sin(time * 0.8 + r * 6) * 3;
        const wy = (gy + hash(gy, gx)) * gap;
        const p = project(wx, wy);
        if (!p) continue;
        const w = 7 * p.s;
        g!.globalAlpha = 0.45 * fog(p);
        g!.lineWidth = Math.max(0.7, 1.4 * p.s);
        g!.beginPath();
        g!.moveTo(p.x - w, p.y);
        g!.quadraticCurveTo(p.x, p.y - w * 0.5 * p.k - 1, p.x + w, p.y);
        g!.stroke();
      }
    }
    g!.globalAlpha = 1;
  }

  function ellipse(x: number, y: number, rx: number, ry: number): void {
    g!.beginPath();
    g!.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    g!.fill();
  }

  function school(sc: School, k: ReturnType<typeof tokens>): void {
    const p = project(sc.x, sc.y);
    if (!p) return;
    const f = fog(p);
    if (f <= 0) return;
    // A soft dark patch under the whole school.
    g!.fillStyle = k.shadow;
    for (const [grow, a] of [
      [1.25, 0.08],
      [1.05, 0.1],
      [0.85, 0.12],
    ] as const) {
      g!.globalAlpha = a * f;
      ellipse(p.x, p.y, sc.r * grow * p.s, sc.r * grow * p.s * p.k);
    }
    const swim = game.calm ? 0 : game.time * V.swim[RULE[sc.kind]];
    const size = V.member[RULE[sc.kind]];
    const colour = particleColor(sc.kind);
    for (let i = 0; i < sc.members; i++) {
      const a = sc.phase * Math.PI * 2 + i * 2.39996 + swim;
      const rad = sc.r * 0.8 * Math.sqrt((i + 0.5) / sc.members);
      const m = project(sc.x + Math.cos(a) * rad, sc.y + Math.sin(a) * rad * 0.8);
      if (!m) continue;
      const rx = size * m.s;
      const ry = rx * Math.max(0.45, m.k);
      g!.globalAlpha = 0.7 * f;
      g!.fillStyle = k.shadow;
      ellipse(m.x, m.y, rx, ry);
      g!.globalAlpha = 0.35 * f;
      g!.fillStyle = colour;
      ellipse(m.x, m.y, rx * 0.8, ry * 0.8);
      if (sc.kind === 'e' && !game.calm) {
        // Quick electrons leave a short streak.
        const back = project(sc.x + Math.cos(a - 0.35) * rad, sc.y + Math.sin(a - 0.35) * rad * 0.8);
        if (back) {
          g!.globalAlpha = 0.35 * f;
          g!.strokeStyle = k.shadow;
          g!.lineWidth = Math.max(0.6, rx * 0.5);
          g!.beginPath();
          g!.moveTo(m.x, m.y);
          g!.lineTo(back.x, back.y);
          g!.stroke();
        }
      }
    }
    g!.globalAlpha = 1;
  }

  function wake(k: ReturnType<typeof tokens>): void {
    // The path sailed, fading behind the boat.
    g!.strokeStyle = k.foam;
    g!.lineCap = 'round';
    g!.lineJoin = 'round';
    let prev: Point | null = null;
    trail.forEach((pt, i) => {
      const p = project(pt.x, pt.y);
      if (p && prev) {
        g!.globalAlpha = 0.32 * (i / trail.length) * fog(p);
        g!.lineWidth = Math.max(1, 1.5 * p.s);
        g!.beginPath();
        g!.moveTo(prev.x, prev.y);
        g!.lineTo(p.x, p.y);
        g!.stroke();
      }
      prev = p;
    });
    // A V of foam while moving.
    const along = game.speed / FISHING.boat.top;
    if (along > 0.05) {
      const d = dir(game.heading);
      const half = V.boat / 2;
      const stern = { x: game.x - d.x * half * 0.8, y: game.y - d.y * half * 0.8 };
      const len = 30 * along;
      for (const side of [-1, 1]) {
        const a = project(stern.x + -d.y * side * 3, stern.y + d.x * side * 3);
        const b = project(stern.x - d.x * len + -d.y * side * len * 0.5, stern.y - d.y * len + d.x * side * len * 0.5);
        if (!a || !b) continue;
        g!.globalAlpha = 0.65 * along;
        g!.lineWidth = Math.max(1, 1.6 * a.s);
        g!.beginPath();
        g!.moveTo(a.x, a.y);
        g!.lineTo(b.x, b.y);
        g!.stroke();
      }
    }
    g!.globalAlpha = 1;
  }

  function lineAndFloat(k: ReturnType<typeof tokens>, rodTip: Vec2): void {
    const l = game.line;
    if (l.state === 'idle') return;
    const p = project(l.x, l.y);
    if (!p) return;
    const time = game.calm ? 0 : game.time;
    const biting = l.state === 'bite';
    const tug = l.state === 'reeling' && !game.calm ? Math.sin(game.time * 23) * 1.5 : 0;
    const bob = biting ? 2.5 + Math.abs(Math.sin(time * 18)) * 2 : Math.sin(time * 2.6) * 1;
    const x = p.x + tug;
    const y = p.y + bob;
    const r = Math.max(2.2, 3.2 * p.s);
    // Ripples.
    g!.strokeStyle = k.foam;
    g!.lineWidth = 1;
    g!.globalAlpha = 0.6;
    g!.beginPath();
    g!.ellipse(p.x, p.y + 1, r * 3, r * 3 * p.k, 0, 0, Math.PI * 2);
    g!.stroke();
    if (biting || l.state === 'reeling') {
      g!.globalAlpha = 0.35;
      g!.beginPath();
      g!.ellipse(p.x, p.y + 1, r * 5, r * 5 * p.k, 0, 0, Math.PI * 2);
      g!.stroke();
    }
    g!.globalAlpha = 1;
    // The line, sagging a little.
    g!.strokeStyle = k.foam;
    g!.lineWidth = 0.9;
    g!.beginPath();
    g!.moveTo(rodTip.x, rodTip.y);
    g!.quadraticCurveTo((rodTip.x + x) / 2, Math.max(rodTip.y, y) + (l.state === 'reeling' ? 0 : 10), x, y - r);
    g!.stroke();
    // The float: red over white.
    g!.fillStyle = k.red;
    g!.beginPath();
    g!.arc(x, y, r, Math.PI, 0);
    g!.fill();
    g!.fillStyle = k.sail;
    g!.beginPath();
    g!.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI);
    g!.fill();
    if (biting) {
      // A gold ring with a "!" asks for the press.
      const cy = y - r - 14;
      g!.strokeStyle = k.sun;
      g!.lineWidth = 2.5;
      g!.beginPath();
      g!.arc(x, cy, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, l.left / FISHING.bite.window));
      g!.stroke();
      g!.fillStyle = k.sun;
      g!.font = font(13);
      g!.textAlign = 'center';
      g!.textBaseline = 'middle';
      g!.fillText('!', x, cy + 1);
    }
  }

  /** Draws the boat; returns where the rod's tip is. */
  function boat(k: ReturnType<typeof tokens>): Vec2 {
    const p = project(game.x, game.y)!;
    const ahead = project(game.x + dir(game.heading).x * 10, game.y + dir(game.heading).y * 10)!;
    const angle = Math.atan2(ahead.x - p.x, -(ahead.y - p.y));
    const u = (V.boat / 90) * p.s; // the hull path below is 90 units long
    g!.save();
    g!.translate(p.x, p.y);
    g!.rotate(angle);
    g!.scale(u, u);
    g!.fillStyle = k.shadow;
    g!.globalAlpha = 0.35;
    ellipse(4, 34, 30, 10);
    g!.globalAlpha = 1;
    const hull = (s: number) => {
      g!.beginPath();
      g!.moveTo(-24 * s, 6 * s);
      g!.quadraticCurveTo(-26 * s, -26 * s, 0, -54 * s);
      g!.quadraticCurveTo(26 * s, -26 * s, 24 * s, 6 * s);
      g!.quadraticCurveTo(22 * s, 30 * s, 0, 36 * s);
      g!.quadraticCurveTo(-22 * s, 30 * s, -24 * s, 6 * s);
      g!.closePath();
      g!.fill();
    };
    g!.fillStyle = k.hull;
    hull(1);
    g!.fillStyle = k.deck;
    hull(0.86);
    g!.fillStyle = k.sail;
    g!.fillRect(-9, 8, 18, 12);
    // The sailor.
    g!.fillStyle = k.dark;
    g!.beginPath();
    g!.arc(-4, 12, 5, 0, Math.PI * 2);
    g!.fill();
    g!.restore();

    // Mast and sail stand upright on screen. The sail goes up as the throttle opens and comes down to stop.
    const up = 0.18 + 0.82 * game.throttle;
    const mast = { x: p.x + Math.sin(angle) * 6 * u, y: p.y - Math.cos(angle) * 6 * u };
    const top = { x: mast.x, y: mast.y - 110 * u };
    // The boom swings out to one side, so the sail shows its face whichever way the boat points.
    const boom = angle + Math.PI - 0.7;
    const back = { x: mast.x + Math.sin(boom) * 36 * u, y: mast.y - Math.cos(boom) * 36 * u };
    const head = { x: mast.x, y: mast.y - 110 * u * up };
    g!.fillStyle = k.sail;
    g!.strokeStyle = k.hull;
    g!.lineWidth = Math.max(1, 1.2 * u);
    g!.beginPath();
    g!.moveTo(head.x, head.y);
    g!.quadraticCurveTo(back.x + (head.x - mast.x) * 0.2 + 18 * u * up, (head.y + back.y) / 2, back.x, back.y - 4 * u);
    g!.lineTo(mast.x, mast.y - 4 * u);
    g!.closePath();
    g!.fill();
    g!.lineWidth = Math.max(1.4, 3 * u);
    g!.lineCap = 'round';
    g!.beginPath();
    g!.moveTo(mast.x, mast.y);
    g!.lineTo(top.x, top.y);
    g!.moveTo(mast.x, mast.y - 4 * u);
    g!.lineTo(back.x, back.y - 4 * u);
    g!.stroke();
    g!.fillStyle = k.red;
    g!.beginPath();
    g!.moveTo(top.x, top.y);
    g!.lineTo(top.x + 12 * u, top.y + 4 * u);
    g!.lineTo(top.x, top.y + 8 * u);
    g!.fill();

    // The rod points at the float, or out over the side.
    const seat = { x: p.x + (Math.cos(angle) * -4 - Math.sin(angle) * 12) * u, y: p.y + (Math.sin(angle) * -4 + Math.cos(angle) * 12) * u };
    const f = game.line.state === 'idle' ? null : project(game.line.x, game.line.y);
    const toward = f ? Math.atan2(f.y - seat.y, f.x - seat.x) : angle - Math.PI;
    const tip = { x: seat.x + Math.cos(toward) * 40 * u, y: seat.y + Math.sin(toward) * 40 * u - 10 * u };
    g!.strokeStyle = k.hull;
    g!.lineWidth = Math.max(1, 2.2 * u);
    g!.beginPath();
    g!.moveTo(seat.x, seat.y);
    g!.lineTo(tip.x, tip.y);
    g!.stroke();
    return tip;
  }

  function joystick(k: ReturnType<typeof tokens>): void {
    if (!pointer) return;
    const o = pointer.origin;
    const dx = pointer.at.x - o.x;
    const dy = pointer.at.y - o.y;
    const len = Math.hypot(dx, dy);
    const c = len > KNOB ? KNOB / len : 1;
    g!.globalAlpha = 0.18;
    g!.fillStyle = k.shadow;
    ellipse(o.x, o.y, KNOB, KNOB);
    g!.globalAlpha = 0.55;
    g!.strokeStyle = k.foam;
    g!.lineWidth = 2;
    g!.beginPath();
    g!.arc(o.x, o.y, KNOB, 0, Math.PI * 2);
    g!.stroke();
    g!.globalAlpha = 0.9;
    g!.fillStyle = k.card;
    ellipse(o.x + dx * c, o.y + dy * c, 14, 14);
    g!.globalAlpha = 1;
  }

  function draw(): void {
    const k = tokens();
    g!.save();
    g!.clearRect(0, 0, W, H);
    if (shakeLeft > 0 && !game.calm) {
      const m = shakePx * (shakeLeft / 0.25);
      g!.translate((Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m);
    }
    const sea = g!.createLinearGradient(0, HORIZON, 0, H);
    sea.addColorStop(0, k.sea);
    sea.addColorStop(1, k.seaDeep);
    g!.fillStyle = sea;
    g!.fillRect(-10, HORIZON, W + 20, H - HORIZON + 10);
    const sky = g!.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, k.sky);
    sky.addColorStop(1, k.sea);
    g!.fillStyle = sky;
    g!.fillRect(-10, -10, W + 20, HORIZON + 10);
    waves(k);
    // Far schools first, so near ones sit on top.
    for (const sc of [...schools].sort((a, b) => a.y - b.y)) school(sc, k);
    wake(k);
    const tip = boat(k);
    lineAndFloat(k, tip);
    g!.textAlign = 'center';
    g!.textBaseline = 'middle';
    g!.font = font(14);
    for (const p of popups) {
      g!.globalAlpha = 1 - p.age / 1.2;
      g!.fillStyle = p.color;
      g!.fillText(p.text, p.x, p.y - 20 - (game.calm ? 0 : p.age * 30));
    }
    for (const s of sparks) {
      g!.globalAlpha = 1 - s.age / 0.5;
      g!.fillStyle = s.color;
      g!.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    g!.globalAlpha = 1;
    joystick(k);
    g!.restore();
  }

  // ---------- input ----------
  const toView = (e: PointerEvent): Vec2 => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const setSail = () => {
    if (game.throttle === 0) feel('sail', { drawn: true });
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (pointer) return;
    const at = toView(e);
    pointer = { id: e.pointerId, origin: at, at };
    setSail();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Not every pointer can be captured.
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer && e.pointerId === pointer.id) pointer.at = toView(e);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(type, (e) => {
      if (pointer && e.pointerId === pointer.id) pointer = null;
    });
  }
  const keyName = (k: string) =>
    k === 'ArrowLeft' || k === 'a' || k === 'A'
      ? 'left'
      : k === 'ArrowRight' || k === 'd' || k === 'D'
        ? 'right'
        : k === 'ArrowUp' || k === 'w' || k === 'W'
          ? 'up'
          : k === 'ArrowDown' || k === 's' || k === 'S'
            ? 'down'
            : null;
  const press = () => (input.act = true);
  canvas.addEventListener('keydown', (e) => {
    const k = keyName(e.key);
    if (k) {
      if (!keys.size) setSail();
      keys.add(k);
      e.preventDefault();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) press();
    }
  });
  canvas.addEventListener('keyup', (e) => {
    const k = keyName(e.key);
    if (k) keys.delete(k);
  });
  canvas.addEventListener('blur', () => keys.clear());
  // The main button acts the moment it is pressed, not on release, so timing a press in the gold zone is exact.
  act.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    press();
  });
  act.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) press();
    }
  });
  // The press already acted and played its feedback, so the click that follows must not play the shared tap too.
  act.addEventListener('click', (e) => e.stopPropagation());

  hud();
  msg.textContent = t('fishing.howTo');

  return {
    game,
    setActive(on: boolean) {
      active = on;
      if (!on) {
        cancelAnimationFrame(frame);
        pointer = null;
        keys.clear();
        return;
      }
      resize();
      loop();
      // The ocean fills the screen: put the keyboard on it, so the arrow keys sail at once.
      canvas.focus({ preventScroll: true });
    },
  };
}
