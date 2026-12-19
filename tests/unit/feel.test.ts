import { describe, expect, it } from 'vitest';
import { FEEDBACK, FEEL_SETTINGS, HAPTICS, plan } from '../../src/feel';
import { RECIPES } from '../../src/sound';

const all = { vibration: true, effects: true, reducedMotion: false };

describe('feedback table', () => {
  it('gives every sound a row, and every row a sound', () => {
    expect(Object.keys(FEEDBACK).sort()).toEqual(Object.keys(RECIPES).sort());
  });

  for (const [name, f] of Object.entries(FEEDBACK)) {
    it(`${name} uses known haptics and sensible sizes`, () => {
      if (f.haptic) expect(HAPTICS[f.haptic]).toBeTruthy();
      // Freeze frames stay short, or input feels laggy. Shakes stay small.
      expect(f.hitStop ?? 0).toBeLessThanOrEqual(150);
      expect(f.shake ?? 0).toBeLessThanOrEqual(8);
      expect(f.squash ?? 0).toBeLessThan(0.2);
    });
  }

  it('saves the strongest feedback for the biggest moments', () => {
    expect(FEEDBACK.tap.shake).toBeUndefined();
    expect(FEEDBACK.shoot.haptic).toBeUndefined();
    expect(FEEDBACK.hit.haptic).toBe('heavy');
    expect(FEEDBACK.deny.wobble).toBe(true);
  });

  it('every haptic has a vibration pattern and a native call', () => {
    for (const h of Object.values(HAPTICS)) {
      expect([h.pattern].flat().every((n) => n > 0 && n <= 60)).toBe(true);
      expect(Object.keys(h.native)).toHaveLength(1);
    }
  });
});

describe('plan', () => {
  it('plays everything when allowed', () => {
    expect(plan('hit', all)).toEqual(FEEDBACK.hit);
  });
  it('keeps haptics but drops motion when the device asks for reduced motion', () => {
    expect(plan('hit', { ...all, reducedMotion: true })).toEqual({ haptic: 'heavy' });
  });
  it('drops screen effects when they are turned off', () => {
    expect(plan('molecule', { ...all, effects: false })).toEqual({ haptic: 'success' });
  });
  it('drops haptics when vibration is off', () => {
    const p = plan('bond', { ...all, vibration: false });
    expect(p.haptic).toBeUndefined();
    expect(p.sparks).toBe(FEEDBACK.bond.sparks);
  });
  it('has a setting for each switch', () => {
    expect(FEEL_SETTINGS.map((s) => s.id)).toEqual(['vibration', 'effects']);
  });
});
