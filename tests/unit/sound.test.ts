import { afterEach, describe, expect, it } from 'vitest';
import { RECIPES, sound, type Sfx } from '../../src/sound';

/** A stand-in for the Web Audio API that counts the sounds started. */
class FakeContext {
  static started = 0;
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  private node() {
    const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    return { gain: param, frequency: param, type: '', buffer: null, connect: (n: unknown) => n, start: () => FakeContext.started++, stop() {} };
  }
  createGain = () => this.node();
  createOscillator = () => this.node();
  createBufferSource = () => this.node();
  createBiquadFilter = () => this.node();
  createDynamicsCompressor = () => this.node();
  createBuffer = (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
  resume() {}
}

const g = globalThis as { window?: unknown; __sfxLog?: string[] };

afterEach(() => {
  delete g.window;
  delete g.__sfxLog;
  sound.enabled = true;
});

describe('sound', () => {
  it.each(Object.keys(RECIPES) as Sfx[])('%s has a short, audible recipe', (name) => {
    const parts = RECIPES[name];
    expect(parts.length).toBeGreaterThan(0);
    for (const p of parts) {
      expect(p.dur).toBeGreaterThan(0);
      expect((p.delay ?? 0) + p.dur).toBeLessThan(1.5);
      expect(p.vol ?? 0.2).toBeLessThanOrEqual(0.5);
    }
  });

  it('plays every sound through Web Audio', () => {
    g.window = { AudioContext: FakeContext };
    for (const name of Object.keys(RECIPES) as Sfx[]) sound.play(name);
    const parts = Object.values(RECIPES).reduce((n, r) => n + r.length, 0);
    expect(FakeContext.started).toBe(parts);
  });

  it('stays silent when muted', () => {
    g.window = { AudioContext: FakeContext };
    g.__sfxLog = [];
    const before = FakeContext.started;
    sound.enabled = false;
    sound.play('discover');
    expect(FakeContext.started).toBe(before);
    expect(g.__sfxLog).toEqual([]);
  });

  it('does nothing, without errors, where Web Audio is missing', () => {
    expect(() => sound.play('hit')).not.toThrow();
  });
});
