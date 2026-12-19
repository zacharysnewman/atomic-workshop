import { describe, expect, it } from 'vitest';
import { parseSmiles } from '../../src/chem';
import { MOLECULES } from '../../src/data';
import { angle, describeShape, layout, shapeAround, type Vec } from '../../src/geometry';

const place = (smiles: string) => {
  const g = parseSmiles(smiles);
  return { g, pos: layout(g, () => 100) };
};
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The angle at the first atom between its first two neighbours. */
function centreAngle(smiles: string): number {
  const { g, pos } = place(smiles);
  const ns = g.bonds.filter((b) => b.a === 0 || b.b === 0).map((b) => (b.a === 0 ? b.b : b.a));
  return angle(pos, ns[0], 0, ns[1]);
}

describe.each(MOLECULES.map((m) => [m.name, m] as const))('%s in 3D', (_, m) => {
  const { g, pos } = place(m.smiles);

  it('places every atom, with bonds the right length', () => {
    expect(pos).toHaveLength(g.atoms.length);
    for (const p of pos) for (const v of p) expect(Number.isFinite(v)).toBe(true);
    for (const b of g.bonds) expect(dist(pos[b.a], pos[b.b])).toBeCloseTo(100, 5);
  });

  it('keeps atoms apart', () => {
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) expect(dist(pos[i], pos[j])).toBeGreaterThan(80);
  });

  it('is centred and has a description', () => {
    const c = pos.reduce((s, p) => s + p[0] + p[1] + p[2], 0);
    expect(Math.abs(c)).toBeLessThan(1e-6);
    expect(describeShape(g)).toMatch(/\w/);
    expect(describeShape(g)).not.toMatch(/lone|valence|shell/i);
  });
});

describe('shapes from docs/research.md', () => {
  it.each([
    ['O', 'Water', 104.5, 'Bent'],
    ['N', 'Ammonia', 107, 'Trigonal pyramidal'],
    ['C', 'Methane', 109.47, 'Tetrahedral'],
    ['C(=O)=O', 'Carbon dioxide', 180, 'Linear'],
    ['C=C', 'Ethene', 120, 'Trigonal planar'],
    ['C#C', 'Ethyne', 180, 'Linear'],
  ])('%s (%s) has bonds %f° apart', (smiles, _name, deg, shape) => {
    expect(centreAngle(smiles)).toBeCloseTo(deg, 1);
    expect(describeShape(parseSmiles(smiles)).toLowerCase()).toContain(shape.toLowerCase());
  });

  it('names the shape around one atom', () => {
    expect(shapeAround('O', 2).name).toBe('Bent');
    expect(shapeAround('C', 4).name).toBe('Tetrahedral');
    expect(shapeAround('C', 3).name).toBe('Trigonal planar');
    expect(shapeAround('C', 2).name).toBe('Linear');
    expect(describeShape(parseSmiles('O'))).toBe('Bent, with bonds about 104.5° apart.');
    expect(describeShape(parseSmiles('C'))).toBe('Tetrahedral, with bonds about 109.5° apart.');
    expect(describeShape(parseSmiles('[H][H]'))).toContain('straight line');
    expect(describeShape(parseSmiles('CCO'))).toContain('Each inner atom');
  });
});
