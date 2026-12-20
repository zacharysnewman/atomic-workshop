import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import textFile from '../../data/text.json' with { type: 'json' };
import { counted, t } from '../../src/text';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

it('has every key the screens use', () => {
  const src = [...files('src').map((f) => readFileSync(f, 'utf8')), readFileSync('index.html', 'utf8')].join('\n');
  const keys = new Set([...src.matchAll(/\bt\(\s*'([\w.]+)'/g), ...src.matchAll(/data-(?:text|aria|title)="([\w.]+)"/g)].map((m) => m[1]));
  expect(keys.size).toBeGreaterThan(100);
  for (const key of keys) expect(() => t(key), key).not.toThrow();
});

it('fills placeholders and counts in words', () => {
  expect(t('molecule.full', { max: 12 })).toBe('The workspace holds 12 atoms. Clear it or remove an atom first.');
  expect(counted(1, 'connection point')).toBe('one connection point');
  expect(counted(4, 'connection point')).toBe('four connection points');
  expect(counted(7, 'bond')).toBe('7 bonds');
});

it('keeps to the plain-wording rules', () => {
  const { note: _note, ...rest } = textFile;
  const all = JSON.stringify(rest);
  expect(all).not.toMatch(/\b(atoms?|nucle(us|i)|it|they) (wants?|needs?)\b/i);
  expect(all).not.toMatch(/\b(wants?|needs?) (an? |more |to (gain|lose|share) )?electrons?\b/i);
  // Shells are drawn now, but valence electrons come later, and atoms never "want" a full shell.
  expect(all).not.toMatch(/valence/i);
  expect(all).not.toMatch(/\b(wants?|needs?) (an? )?(full|complete) shell/i);
});
