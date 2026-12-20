// Fishing: sail an endless ocean and fish for particles. The rules are in the shared Rust core (core/src/fishing.rs).
// A game is plain data: each step sends it to the core and copies the new state back.
import rulesFile from '../../data/rules.json' with { type: 'json' };
import { call } from '../core';
import type { Particle } from '../collector/game';

/** The tuning numbers, including the drawing numbers in `view`. */
export const FISHING = rulesFile.fishing;

export interface Vec2 {
  x: number;
  y: number;
}

export interface School {
  id: string;
  kind: Particle;
  x: number;
  y: number;
  r: number;
  members: number;
  /** A number from 0 to 1, different for every school, for drawing its members. */
  phase: number;
}

export type Line =
  | { state: 'idle' }
  | { state: 'waiting'; x: number; y: number; wait: number }
  | { state: 'bite'; x: number; y: number; particle: Particle; left: number }
  | { state: 'reeling'; x: number; y: number; particle: Particle; marker: number; dir: number; zone: number; hits: number; misses: number };

export interface Game {
  calm: boolean;
  time: number;
  seed: number;
  x: number;
  y: number;
  /** Radians clockwise from north, which is up the screen. */
  heading: number;
  throttle: number;
  speed: number;
  line: Line;
  /** Particles caught since the game was opened. */
  trip: Record<Particle, number>;
  taken: { id: string; n: number; at: number }[];
}

export interface Input {
  /** While the screen (or an arrow key) is held: the drag from where the finger first touched, in pixels. */
  steer: Vec2 | null;
  /** The main button was pressed this step: cast, pull in, hook, or reel when the marker is in the gold zone. */
  act: boolean;
}

export type FishEvent =
  | { kind: 'cast'; school: Particle | null }
  | { kind: 'lineIn' }
  | { kind: 'sailedOff' }
  | { kind: 'moving' }
  | { kind: 'stopped' }
  | { kind: 'bite'; particle: Particle }
  | { kind: 'missed'; particle: Particle }
  | { kind: 'hook'; particle: Particle; need: number }
  | { kind: 'reelHit'; particle: Particle; left: number }
  | { kind: 'reelMiss'; particle: Particle; left: number }
  | { kind: 'catch'; particle: Particle; amount: number }
  | { kind: 'escape'; particle: Particle };

export const createGame = (seed = Date.now(), calm = false): Game => call('fishNew', { seed: seed | 0, calm });

export const schoolsNear = (game: Game, range = FISHING.view.range): School[] => call('fishSchools', { game, range });

/** True when the boat is slow enough to cast. */
export const stopped = (game: Game): boolean => game.speed <= FISHING.boat.stopped;

/** Moves the game on by dt seconds. Returns what happened, what to tell the player, and the schools in view. */
export function step(game: Game, dt: number, input: Input): { events: FishEvent[]; say: string | null; schools: School[] } {
  const out = call<{ game: Game; events: FishEvent[]; say: string | null; schools: School[] }>('fishStep', {
    game,
    dt,
    input,
    range: FISHING.view.range,
  });
  Object.assign(game, out.game);
  return out;
}
