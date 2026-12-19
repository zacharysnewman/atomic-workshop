// Particle Collector simulation. Pure and deterministic for a given seed, so it can be unit tested.
// Particles fly in, settle into a formation and swoop at the collector. Every particle the player hits is collected.

export type Particle = 'p' | 'n' | 'e';
export const PARTICLES: readonly Particle[] = ['p', 'n', 'e'];

export const WIDTH = 360;
export const HEIGHT = 480;
export const SHIP_Y = HEIGHT - 44;
export const SHIP_RADIUS = 15;
export const SHIELDS = 3;
const SHIP_SPEED_KEYS = 300;
const SHIP_SPEED_POINTER = 520;
const SHOT_SPEED = 560;
const SHOT_INTERVAL = 0.24;
/** The collector holds fire while this many shots are on screen. */
export const MAX_SHOTS = 4;
const INVULNERABLE = 1.5;
const WAVE_PAUSE = 1.4;

export const RADIUS: Record<Particle, number> = { p: 12, n: 12, e: 8 };
/** Electrons are light and quick, neutrons slow. */
const DIVE_SPEED: Record<Particle, number> = { p: 1, n: 0.85, e: 1.3 };

type Point = { x: number; y: number };

export interface Enemy {
  id: number;
  type: Particle;
  x: number;
  y: number;
  /** Home position in the formation, before it sways and breathes. */
  hx: number;
  hy: number;
  mode: 'wait' | 'enter' | 'form' | 'dive' | 'return';
  /** Progress along the current path, 0 to 1. */
  t: number;
  /** Seconds the current path takes. */
  dur: number;
  path: Point[];
}

export interface Shot {
  x: number;
  y: number;
}

export type GameEvent =
  | { kind: 'shoot' }
  | { kind: 'collect'; particle: Particle; x: number; y: number }
  | { kind: 'hit'; shields: number }
  | { kind: 'wave'; wave: number }
  | { kind: 'over' };

export interface Input {
  /** -1 left, 1 right, 0 still. From the keyboard. */
  dir: number;
  /** Where a finger or mouse is pointing, in game units, or null. */
  targetX: number | null;
}

export interface Game {
  status: 'ready' | 'playing' | 'paused' | 'over';
  /** Fewer moving effects for players who prefer reduced motion. */
  calm: boolean;
  time: number;
  seed: number;
  shipX: number;
  shields: number;
  invulnerable: number;
  wave: number;
  wavePause: number;
  fireTimer: number;
  diveTimer: number;
  nextId: number;
  enemies: Enemy[];
  shots: Shot[];
  /** Particles collected this run. */
  run: Record<Particle, number>;
}

/** Small seeded random number generator (mulberry32). */
export function random(game: Game): number {
  game.seed = (game.seed + 0x6d2b79f5) | 0;
  let t = game.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createGame(seed = Date.now(), calm = false): Game {
  return {
    status: 'ready',
    calm,
    time: 0,
    seed: seed | 0,
    shipX: WIDTH / 2,
    shields: SHIELDS,
    invulnerable: 0,
    wave: 0,
    wavePause: 0,
    fireTimer: 0,
    diveTimer: 3,
    nextId: 1,
    enemies: [],
    shots: [],
    run: { p: 0, n: 0, e: 0 },
  };
}

export function start(game: Game): void {
  const calm = game.calm;
  Object.assign(game, createGame(game.seed, calm), { status: 'playing' });
  spawnWave(game);
}

function bezier(path: Point[], t: number): Point {
  let pts = path;
  while (pts.length > 1) {
    pts = pts.slice(1).map((p, i) => ({ x: pts[i].x + (p.x - pts[i].x) * t, y: pts[i].y + (p.y - pts[i].y) * t }));
  }
  return pts[0];
}

export const COLS = 8;
const COL_GAP = 38;
const ROW_GAP = 36;
const TOP = 56;

export function spawnWave(game: Game): void {
  game.wave++;
  const rows = game.wave === 1 ? 3 : 4;
  let order = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS; c++) {
      const roll = random(game);
      const type: Particle = roll < 1 / 3 ? 'p' : roll < 2 / 3 ? 'n' : 'e';
      const hx = WIDTH / 2 + (c - (COLS - 1) / 2) * COL_GAP;
      const hy = TOP + r * ROW_GAP;
      const fromLeft = (r + c) % 2 === 0;
      const sx = fromLeft ? -30 : WIDTH + 30;
      game.enemies.push({
        id: game.nextId++,
        type,
        x: sx,
        y: -30,
        hx,
        hy,
        mode: 'wait',
        // Negative progress staggers the entry: each particle waits its turn.
        t: -order * 0.06,
        dur: 1.6,
        path: [
          { x: sx, y: -30 },
          { x: fromLeft ? WIDTH * 0.8 : WIDTH * 0.2, y: HEIGHT * 0.45 },
          { x: hx, y: hy },
        ],
      });
      order++;
    }
  }
  game.diveTimer = 3.2;
}

/** How the formation moves while it waits: it sways side to side and breathes, spreading out and drawing in. */
export const FORMATION = {
  /** Side-to-side sway, in game units, and its speed in radians per second. */
  sway: 16,
  swaySpeed: 0.8,
  /** How far the grid spreads at its widest, as a fraction of its size, and the breathing speed. */
  breathe: 0.12,
  breatheSpeed: 1.3,
} as const;

/** Where a particle's formation slot is right now. Reduced motion keeps the grid still. */
export function slot(game: Game, e: Pick<Enemy, 'hx' | 'hy'>): { x: number; y: number } {
  if (game.calm) return { x: e.hx, y: e.hy };
  const spread = 1 + FORMATION.breathe * (0.5 - 0.5 * Math.cos(game.time * FORMATION.breatheSpeed));
  return {
    x: WIDTH / 2 + (e.hx - WIDTH / 2) * spread + Math.sin(game.time * FORMATION.swaySpeed) * FORMATION.sway,
    y: TOP + (e.hy - TOP) * spread,
  };
}

function startDive(game: Game, e: Enemy): void {
  const side = e.x < game.shipX ? -1 : 1;
  e.mode = 'dive';
  e.t = 0;
  const speed = DIVE_SPEED[e.type] * (1 + Math.min(game.wave - 1, 6) * 0.08) * (game.calm ? 0.7 : 1);
  e.dur = 2.6 / speed;
  e.path = [
    { x: e.x, y: e.y },
    { x: e.x + side * 70, y: e.y - 50 },
    { x: game.shipX, y: HEIGHT * 0.62 },
    { x: game.shipX - side * 50, y: HEIGHT + 40 },
  ];
}

export function step(game: Game, dt: number, input: Input): GameEvent[] {
  const events: GameEvent[] = [];
  if (game.status !== 'playing') return events;
  dt = Math.min(dt, 0.05);
  game.time += dt;

  // Move the collector.
  if (input.targetX !== null) {
    const d = input.targetX - game.shipX;
    game.shipX += Math.sign(d) * Math.min(Math.abs(d), SHIP_SPEED_POINTER * dt);
  } else {
    game.shipX += input.dir * SHIP_SPEED_KEYS * dt;
  }
  game.shipX = Math.max(SHIP_RADIUS + 4, Math.min(WIDTH - SHIP_RADIUS - 4, game.shipX));
  game.invulnerable = Math.max(0, game.invulnerable - dt);

  // Fire automatically, so one thumb is enough to play.
  game.fireTimer -= dt;
  if (game.fireTimer <= 0 && game.shots.length < MAX_SHOTS && game.wavePause <= 0) {
    game.shots.push({ x: game.shipX, y: SHIP_Y - SHIP_RADIUS });
    game.fireTimer = SHOT_INTERVAL;
    events.push({ kind: 'shoot' });
  }
  for (const s of game.shots) s.y -= SHOT_SPEED * dt;
  game.shots = game.shots.filter((s) => s.y > -10);

  // Move the particles.
  for (const e of game.enemies) {
    if (e.mode === 'wait') {
      e.t += dt / e.dur;
      if (e.t >= 0) e.mode = 'enter';
      else continue;
    }
    if (e.mode === 'form') {
      const at = slot(game, e);
      e.x = at.x;
      e.y = at.y;
      continue;
    }
    e.t = Math.min(1, e.t + dt / e.dur);
    const end = e.mode === 'enter' || e.mode === 'return' ? [slot(game, e)] : [];
    const p = bezier(end.length ? [...e.path.slice(0, -1), ...end] : e.path, e.t);
    e.x = p.x;
    e.y = p.y;
    if (e.t >= 1) {
      if (e.mode === 'dive') {
        e.mode = 'return';
        e.t = 0;
        e.dur = 1.2;
        e.path = [{ x: e.hx, y: -30 }, { x: e.hx, y: e.hy }];
        e.x = e.hx;
        e.y = -30;
      } else {
        e.mode = 'form';
      }
    }
  }

  // Start new dives once the formation has settled.
  game.diveTimer -= dt;
  if (game.diveTimer <= 0) {
    const ready = game.enemies.filter((e) => e.mode === 'form');
    const count = Math.min(ready.length, game.wave >= 3 ? 2 : 1);
    for (let k = 0; k < count; k++) {
      const i = Math.floor(random(game) * ready.length);
      startDive(game, ready.splice(i, 1)[0]);
    }
    const gap = Math.max(1.1, 2.8 - (game.wave - 1) * 0.3);
    game.diveTimer = gap * (game.calm ? 1.4 : 1);
  }

  // Shots collect particles.
  for (const s of game.shots) {
    const hit = game.enemies.find((e) => e.mode !== 'wait' && e.y > -10 && Math.hypot(e.x - s.x, e.y - s.y) < RADIUS[e.type] + 4);
    if (hit) {
      s.y = -100;
      game.enemies = game.enemies.filter((e) => e !== hit);
      game.run[hit.type]++;
      events.push({ kind: 'collect', particle: hit.type, x: hit.x, y: hit.y });
    }
  }
  game.shots = game.shots.filter((s) => s.y > -10);

  // Diving particles knock out a shield.
  if (game.invulnerable <= 0) {
    const crash = game.enemies.find((e) => e.mode === 'dive' && Math.hypot(e.x - game.shipX, e.y - SHIP_Y) < RADIUS[e.type] + SHIP_RADIUS - 3);
    if (crash) {
      game.enemies = game.enemies.filter((e) => e !== crash);
      game.shields--;
      game.invulnerable = INVULNERABLE;
      events.push({ kind: 'hit', shields: game.shields });
      if (game.shields <= 0) {
        game.status = 'over';
        game.shots = [];
        events.push({ kind: 'over' });
        return events;
      }
    }
  }

  // Next wave.
  if (!game.enemies.length) {
    if (game.wavePause <= 0) game.wavePause = WAVE_PAUSE;
    else {
      game.wavePause -= dt;
      if (game.wavePause <= 0) {
        game.wavePause = 0;
        spawnWave(game);
        events.push({ kind: 'wave', wave: game.wave });
      }
    }
  }
  return events;
}
