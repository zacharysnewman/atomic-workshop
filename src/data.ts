import elementsFile from '../data/elements.json' with { type: 'json' };
import moleculesFile from '../data/molecules.json' with { type: 'json' };
import { call } from './core';

export interface ElementData {
  protons: number;
  symbol: string;
  name: string;
  /** Every neutron count that gives a stable nucleus. */
  stableNeutrons: number[];
  /** Neutron count of the most common stable isotope, or of the longest-lived one if none is stable. */
  commonNeutrons: number;
  /** Only for elements with no stable isotope: the form that lasts longest. */
  longestLived?: { neutrons: number; halfLifeSeconds: number };
  /** Used to explain why an element makes no molecules here. */
  kind: 'metal' | 'noble gas' | 'nonmetal';
  /** Electrons per shell. For v2, not shown in v1. */
  shells: number[];
  /** How many bonds the atom makes in the Molecule Builder, or null if it joins none of the starter molecules. */
  connectionPoints: number | null;
  /** Colour of the element's atoms. Themes with few colours snap it to their palette. */
  color: string;
  /** Size in the Molecule Builder, for elements that join molecules. */
  radius?: number;
}

export interface MoleculeData {
  formula: string;
  name: string;
  smiles: string;
  fact: string;
}

export const ELEMENTS: readonly ElementData[] = elementsFile.elements as ElementData[];
export const MOLECULES: readonly MoleculeData[] = moleculesFile.molecules;

export const BY_SYMBOL: ReadonlyMap<string, ElementData> = new Map(ELEMENTS.map((e) => [e.symbol, e]));
export const BY_PROTONS: ReadonlyMap<number, ElementData> = new Map(ELEMENTS.map((e) => [e.protons, e]));

/** Limits from the shared Rust core: the heaviest element, and how many particles the bench holds. */
const LIMITS = call<{ maxProtons: number; maxNeutrons: number; maxElectrons: number; migratedAtoms: number }>('limits');
export const MAX_PROTONS = LIMITS.maxProtons;
export const MAX_NEUTRONS = LIMITS.maxNeutrons;
export const MAX_ELECTRONS = LIMITS.maxElectrons;
/** Atoms given for each element discovered in a save from before atoms were counted. */
export const MIGRATED_ATOMS = LIMITS.migratedAtoms;
/**
 * Neutron counts the game accepts for an element: its stable isotopes, or, if it has none, its longest-lived isotope.
 * Short-lived elements are a decision for later; for now they can be collected like the rest.
 */
export const craftNeutrons = (e: ElementData): number[] => (e.stableNeutrons.length ? e.stableNeutrons : [e.longestLived!.neutrons]);

/** A stable id for a molecule, used in saves. Formulas are not unique, so use the name. */
export const moleculeId = (m: MoleculeData): string => m.name.toLowerCase().replace(/\s+/g, '-');
export const MOLECULE_BY_ID: ReadonlyMap<string, MoleculeData> = new Map(MOLECULES.map((m) => [moleculeId(m), m]));

export function points(symbol: string): number {
  return BY_SYMBOL.get(symbol)?.connectionPoints ?? 0;
}
