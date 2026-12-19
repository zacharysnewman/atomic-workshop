// 3D positions for a molecule, from how its atoms connect. Pure, so shapes can be unit tested.
// Each atom's bonds spread out according to how many neighbours it has and how many connection
// points are used by bonds to them: the electron-domain model in docs/research.md. Lone pairs
// shape the geometry here, but they are never drawn: valence electrons are planned for v2.
import type { Graph } from './chem';
import { points } from './data';

export type Vec = [number, number, number];

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => scale(a, 1 / (Math.hypot(...a) || 1));
const DEG = Math.PI / 180;

/** Angle in degrees between the bonds from atom b to atoms a and c. */
export function angle(pos: Vec[], a: number, b: number, c: number): number {
  const u = norm(add(pos[a], scale(pos[b], -1)));
  const v = norm(add(pos[c], scale(pos[b], -1)));
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / DEG;
}

/** Electron domains that hold no bond: 4 minus connection points for the elements here, none for hydrogen. */
const lonePairs = (symbol: string) => (symbol === 'H' ? 0 : Math.max(0, 4 - points(symbol)));

/** The bond angle around an atom with this many neighbours. */
export function idealAngle(symbol: string, neighbours: number): number {
  const domains = neighbours + lonePairs(symbol);
  if (domains <= 2) return 180;
  if (domains === 3) return 120;
  if (neighbours >= 4) return 109.47;
  if (neighbours === 3) return 107;
  return 104.5;
}

export interface Shape {
  name: string;
  angle: number;
}

/** Shape around one atom, named as in docs/research.md. */
export function shapeAround(symbol: string, neighbours: number): Shape {
  const a = idealAngle(symbol, neighbours);
  const domains = neighbours + lonePairs(symbol);
  if (domains <= 2) return { name: 'Linear', angle: 180 };
  if (domains === 3) return { name: neighbours === 3 ? 'Trigonal planar' : 'Bent', angle: 120 };
  if (neighbours >= 4) return { name: 'Tetrahedral', angle: a };
  if (neighbours === 3) return { name: 'Trigonal pyramidal', angle: a };
  return { name: 'Bent', angle: a };
}

/** Unit vectors for k bonds with the given angle between them, spread around the -z axis. */
function directions(k: number, deg: number): Vec[] {
  if (k === 1) return [[0, 0, -1]];
  if (k >= 4) {
    const t: Vec[] = [
      [1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
    ];
    return t.map(norm);
  }
  const c = Math.cos(deg * DEG);
  // Half-angle of the cone the bonds sit on.
  const sin2 = k === 2 ? (1 - c) / 2 : (1 - c) / 1.5;
  const alpha = Math.asin(Math.min(1, Math.sqrt(sin2)));
  return Array.from({ length: k }, (_, i) => {
    const phi = (i * 2 * Math.PI) / k;
    return [Math.sin(alpha) * Math.cos(phi), Math.sin(alpha) * Math.sin(phi), -Math.cos(alpha)] as Vec;
  });
}

/** Rotation that turns unit vector a onto unit vector b (Rodrigues' formula). */
function rotation(a: Vec, b: Vec): (v: Vec) => Vec {
  const c = dot(a, b);
  if (c > 0.999999) return (v) => v;
  if (c < -0.999999) {
    // Half turn about any axis at right angles to a.
    const axis = norm(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
    return (v) => add(scale(axis, 2 * dot(axis, v)), scale(v, -1));
  }
  const k = norm(cross(a, b));
  const s = Math.sqrt(1 - c * c);
  return (v) => add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/**
 * Places every atom in 3D. `bondLength(a, b)` gives the distance between two bonded atoms.
 * The result is centred on the origin.
 */
export function layout(g: Graph, bondLength: (a: number, b: number) => number): Vec[] {
  const n = g.atoms.length;
  const adj = g.atoms.map(() => [] as number[]);
  for (const b of g.bonds) {
    if (!adj[b.a].includes(b.b)) adj[b.a].push(b.b);
    if (!adj[b.b].includes(b.a)) adj[b.b].push(b.a);
  }
  const pos: (Vec | null)[] = new Array(n).fill(null);
  // Start from the atom with the most neighbours, so the middle of the molecule is placed first.
  const root = adj.reduce((best, ns, i) => (ns.length > adj[best].length ? i : best), 0);
  pos[root] = [0, 0, 0];
  const queue: { atom: number; parent: number | null }[] = [{ atom: root, parent: null }];
  while (queue.length) {
    const { atom, parent } = queue.shift()!;
    const ns = adj[atom];
    let dirs = directions(ns.length, idealAngle(g.atoms[atom], ns.length));
    let slots = ns.filter((x) => x !== parent);
    if (parent !== null) {
      // Turn the set so one direction points back at the parent, and use the rest for the children.
      const back = norm(add(pos[parent]!, scale(pos[atom]!, -1)));
      const turn = rotation(dirs[0], back);
      dirs = dirs.map(turn).slice(1);
    }
    slots = slots.filter((x) => pos[x] === null);
    slots.forEach((child, i) => {
      const d = dirs[i] ?? norm([Math.cos(i), Math.sin(i), 0.3]);
      pos[child] = add(pos[atom]!, scale(d, bondLength(atom, child)));
      queue.push({ atom: child, parent: atom });
    });
  }
  const placed = pos.map((p) => p ?? ([0, 0, 0] as Vec));
  const centre = scale(placed.reduce(add, [0, 0, 0] as Vec), 1 / n);
  return placed.map((p) => add(p, scale(centre, -1)));
}

/** A one-line description of the molecule's shape. */
export function describeShape(g: Graph): string {
  const adj = g.atoms.map(() => new Set<number>());
  for (const b of g.bonds) {
    adj[b.a].add(b.b);
    adj[b.b].add(b.a);
  }
  if (g.atoms.length === 2) return 'Linear: two atoms always sit on a straight line.';
  const centres = g.atoms.map((s, i) => ({ s, k: adj[i].size })).filter((c) => c.k >= 2);
  if (centres.length === 1) {
    const { s, k } = centres[0];
    const shape = shapeAround(s, k);
    return `${shape.name}, with bonds about ${shape.angle === 109.47 ? '109.5' : shape.angle}° apart.`;
  }
  const names = [...new Set(centres.map((c) => shapeAround(c.s, c.k).name.toLowerCase()))];
  return `Each inner atom has its own shape: ${names.join(', ')}. Turn it to see them.`;
}
