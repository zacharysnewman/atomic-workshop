import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../../src/data';
import { THEMES, TRAITS, nearest, parseTheme } from '../../src/theme';

const keys = Object.keys(THEMES[0].tokens).sort();

describe('themes', () => {
  it('have unique ids, a name and a description', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const t of THEMES) expect(t.name && t.about).toBeTruthy();
  });

  for (const t of THEMES) {
    it(`${t.name} sets every token and uses known traits`, () => {
      expect(Object.keys(t.tokens).sort()).toEqual(keys);
      for (const v of Object.values(t.tokens)) expect(v).not.toBe('');
      for (const tr of t.traits) expect(TRAITS).toContain(tr);
      for (const c of t.palette ?? []) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    });
  }

  it('falls back to Classic for missing or unknown saves', () => {
    expect(parseTheme(null).id).toBe('classic');
    expect(parseTheme('no-such-theme').id).toBe('classic');
    expect(parseTheme('cga').id).toBe('cga');
  });

  it('snaps colours to the nearest palette entry', () => {
    expect(nearest('#fe0101', ['#000000', '#ff0000', '#ffffff'])).toBe('#ff0000');
    expect(nearest('#101010', ['#000000', '#ff0000', '#ffffff'])).toBe('#000000');
  });

  it('gives every element a colour to snap', () => {
    for (const e of ELEMENTS) expect(e.color).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
