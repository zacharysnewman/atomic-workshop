import { describe, expect, it } from 'vitest';
import { COLS, HEIGHT, SHIELDS, SHIP_Y, WIDTH, createGame, start, step, type Game, type GameEvent, type Input } from '../../src/collector/game';

const still: Input = { dir: 0, targetX: null };

function run(game: Game, seconds: number, input: Input = still): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...step(game, 1 / 60, input));
  return events;
}

describe('Particle Collector', () => {
  it('starts with a formation of protons, neutrons and electrons', () => {
    const game = createGame(42);
    start(game);
    expect(game.status).toBe('playing');
    expect(game.wave).toBe(1);
    expect(game.enemies).toHaveLength(3 * COLS);
    expect(new Set(game.enemies.map((e) => e.type))).toEqual(new Set(['p', 'n', 'e']));
    expect(game.shields).toBe(SHIELDS);
  });

  it('fires by itself, and reports each shot for its sound', () => {
    const game = createGame(4);
    start(game);
    const shots = run(game, 1).filter((e) => e.kind === 'shoot');
    expect(shots.length).toBeGreaterThanOrEqual(3);
  });

  it('does nothing before it starts', () => {
    const game = createGame(1);
    expect(step(game, 0.1, still)).toEqual([]);
  });

  it.each(['p', 'n', 'e'] as const)('collects a %s it hits', (type) => {
    const game = createGame(7);
    start(game);
    game.enemies = [{ id: 1, type, x: WIDTH / 2, y: SHIP_Y - 120, hx: WIDTH / 2, hy: SHIP_Y - 120, mode: 'form', t: 1, dur: 1, path: [] }];
    game.diveTimer = 99;
    game.time = Math.PI / 0.8; // no sway at this moment
    game.calm = true;
    const events = run(game, 1);
    expect(events).toContainEqual(expect.objectContaining({ kind: 'collect', particle: type }));
    expect(game.run[type]).toBe(1);
  });

  it('moves with the keyboard and follows a finger, staying on screen', () => {
    const game = createGame(3);
    start(game);
    run(game, 3, { dir: -1, targetX: null });
    expect(game.shipX).toBeGreaterThan(0);
    expect(game.shipX).toBeLessThan(WIDTH / 2);
    run(game, 2, { dir: 0, targetX: WIDTH - 40 });
    expect(game.shipX).toBeCloseTo(WIDTH - 40, 0);
    run(game, 2, { dir: 0, targetX: 10_000 });
    expect(game.shipX).toBeLessThan(WIDTH);
  });

  it('loses a shield when a diving particle reaches the collector, and ends at zero', () => {
    const game = createGame(9);
    start(game);
    game.enemies = [];
    const events: GameEvent[] = [];
    for (let i = 0; i < SHIELDS; i++) {
      game.invulnerable = 0;
      game.shots = [];
      game.fireTimer = 99;
      game.enemies.push({ id: 100 + i, type: 'p', x: game.shipX, y: SHIP_Y, hx: 0, hy: 0, mode: 'dive', t: 0.5, dur: 100, path: [{ x: game.shipX, y: SHIP_Y }, { x: game.shipX, y: SHIP_Y }] });
      events.push(...step(game, 1 / 60, still));
    }
    expect(events.filter((e) => e.kind === 'hit')).toHaveLength(SHIELDS);
    expect(events.at(-1)).toEqual({ kind: 'over' });
    expect(game.status).toBe('over');
  });

  it('sends the next wave after one is cleared', () => {
    const game = createGame(5);
    start(game);
    game.enemies = [];
    const events = run(game, 2);
    expect(events).toContainEqual({ kind: 'wave', wave: 2 });
    expect(game.enemies).toHaveLength(4 * COLS);
  });

  it('collects particles over a short run with no help', () => {
    const game = createGame(11);
    start(game);
    run(game, 20);
    expect(game.run.p + game.run.n + game.run.e).toBeGreaterThan(0);
    for (const e of game.enemies) expect(e.y).toBeLessThan(HEIGHT + 100);
  });

  it('is gentler with reduced motion', () => {
    const calm = createGame(2, true);
    start(calm);
    expect(calm.calm).toBe(true);
  });
});
