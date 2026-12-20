import { describe, expect, it } from 'vitest';
import { FISHING, createGame, schoolsNear, step, stopped, type FishEvent, type Game, type Input } from '../../src/fishing/game';

const none: Input = { steer: null, act: false, reel: false };
const hold: Input = { steer: { x: 0, y: -50 }, act: false, reel: false };

function run(game: Game, seconds: number, input: Input = none): FishEvent[] {
  const events: FishEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...step(game, 1 / 60, input).events);
  return events;
}

describe('Fishing', () => {
  it('starts stopped in the same ocean for everyone, with schools nearby', () => {
    const a = createGame(1);
    const b = createGame(2);
    expect(stopped(a)).toBe(true);
    expect(schoolsNear(a)).toEqual(schoolsNear(b));
    expect(schoolsNear(a, 300).length).toBeGreaterThan(0);
  });

  it('sails north while held and glides to a stop when let go', () => {
    const game = createGame(1);
    run(game, FISHING.boat.speedUp, hold);
    expect(game.speed).toBeCloseTo(FISHING.boat.top);
    const y = game.y;
    const events = run(game, FISHING.boat.slowDown + 0.1);
    expect(game.speed).toBe(0);
    expect(game.y).toBeLessThan(y);
    expect(events).toContainEqual({ kind: 'stopped' });
  });

  it('refuses to cast while moving, with a message that says what to do', () => {
    const game = createGame(1);
    run(game, 1, hold);
    const out = step(game, 1 / 60, { ...hold, act: true });
    expect(out.events).toContainEqual({ kind: 'moving' });
    expect(out.say).toMatch(/still moving.*wait for it to stop/);
  });

  it('casts once stopped and reports where the line went', () => {
    const game = createGame(1);
    const out = step(game, 1 / 60, { ...none, act: true });
    expect(out.events[0].kind).toBe('cast');
    expect(game.line.state).toBe('waiting');
    expect(out.say).toBeTruthy();
  });
});
