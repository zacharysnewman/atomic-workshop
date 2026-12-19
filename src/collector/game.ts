// Particle Collector simulation. Deterministic for a given seed, so it can be unit tested.
// Particles fly in, settle into a formation and swoop at the collector. Every particle the player hits is collected.
// The simulation is in the shared Rust core (core/src/collector.rs). A game is plain data: each step sends it to
// the core and copies the new state back.
import { call } from '../core';

export type Particle = 'p' | 'n' | 'e';
export const PARTICLES: readonly Particle[] = ['p', 'n', 'e'];

const C = call<{
  width: number;
  height: number;
  shipY: number;
  shipRadius: number;
  shields: number;
  maxShots: number;
  cols: number;
  top: number;
  radius: Record<Particle, number>;
  formation: { sway: number; swaySpeed: number; breathe: number; breatheSpeed: number };
}>('collectorConstants');

export const WIDTH = C.width;
export const HEIGHT = C.height;
export const SHIP_Y = C.shipY;
export const SHIP_RADIUS = C.shipRadius;
export const SHIELDS = C.shields;
/** The collector holds fire while this many shots are on screen. */
export const MAX_SHOTS = C.maxShots;
export const COLS = C.cols;
export const RADIUS: Readonly<Record<Particle, number>> = C.radius;
/** How the formation moves while it waits: it sways side to side and breathes, spreading out and drawing in. */
export const FORMATION: Readonly<typeof C.formation> = C.formation;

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

export const createGame = (seed = Date.now(), calm = false): Game => call('createGame', { seed: seed | 0, calm });

export function start(game: Game): void {
  Object.assign(game, call<Game>('startGame', { game }));
}

/** Where a particle's formation slot is right now. Reduced motion keeps the grid still. */
export const slot = (game: Game, e: Pick<Enemy, 'hx' | 'hy'>): Point => call('slot', { game, hx: e.hx, hy: e.hy });

/** Moves the game on by dt seconds. Returns what happened, for sounds and effects. */
export function step(game: Game, dt: number, input: Input): GameEvent[] {
  if (game.status !== 'playing') return [];
  const out = call<{ game: Game; events: GameEvent[] }>('stepGame', { game, dt, input });
  Object.assign(game, out.game);
  return out.events;
}
