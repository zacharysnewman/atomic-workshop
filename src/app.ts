import type { Celebrate } from './celebrate';
import type { Progress } from './store';
import type { OpenViewer } from './viewer';

export type Tab = 'C' | 'F' | 'A' | 'M' | 'I';

/** What every part of the app shares. Created in main.ts. */
export interface Ctx {
  progress: Progress;
  readonly reducedMotion: boolean;
  tab: Tab;
  save(): void;
  /** Redraw the inventory and the goal line. */
  refresh(): void;
  showTab(tab: Tab): void;
  /** Shows a celebration, after any already showing. */
  celebrate: Celebrate;
  /** Opens the 3D view of a molecule. */
  openViewer: OpenViewer;
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

export const svgEl = (name: string): SVGElement => document.createElementNS('http://www.w3.org/2000/svg', name);
