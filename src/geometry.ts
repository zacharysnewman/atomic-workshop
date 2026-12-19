// 3D positions for a molecule, from how its atoms connect: the electron-domain model in docs/research.md.
// Lone pairs shape the geometry, but they are never drawn: valence electrons are planned for v2.
// The rules are in the shared Rust core (core/src/geometry.rs).
import type { Graph } from './chem';
import { call } from './core';

export type Vec = [number, number, number];

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec): Vec => scale(a, 1 / (Math.hypot(...a) || 1));

/** Angle in degrees between the bonds from atom b to atoms a and c. */
export function angle(pos: Vec[], a: number, b: number, c: number): number {
  const u = norm(add(pos[a], scale(pos[b], -1)));
  const v = norm(add(pos[c], scale(pos[b], -1)));
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180) / Math.PI;
}

export interface Shape {
  name: string;
  angle: number;
}

/** Shape around one atom, named as in docs/research.md. */
export const shapeAround = (symbol: string, neighbours: number): Shape => call('shapeAround', { symbol, neighbours });

/**
 * Places every atom in 3D. `bondLength(a, b)` gives the distance between two bonded atoms.
 * The result is centred on the origin.
 */
export function layout(graph: Graph, bondLength: (a: number, b: number) => number): Vec[] {
  const lengths = graph.bonds.map((b) => ({ a: b.a, b: b.b, length: bondLength(b.a, b.b) }));
  return call('layout', { graph, lengths });
}

/** A one-line description of the molecule's shape. */
export const describeShape = (graph: Graph): string => call('describeShape', { graph });
