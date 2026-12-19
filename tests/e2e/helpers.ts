import { expect, type Page } from '@playwright/test';

export const SAVE_KEY = 'atom-workshop-v1';

export interface Seed {
  particles?: { p: number; n: number; e: number };
  /** Particles already in the atom on the Atom Builder bench. */
  bench?: { p: number; n: number; e: number };
  atoms?: Record<string, number>;
  own?: string[];
  molecules?: Record<string, number>;
  found?: string[];
  collected?: number;
  flags?: string[];
  isotopes?: string[];
  levelsShown?: number;
}

/** Ten of every element in this list, all discovered. */
export function stocked(symbols: string[], n = 10): Seed {
  return { own: symbols, atoms: Object.fromEntries(symbols.map((s) => [s, n])) };
}

/** Opens the app with a saved game. The save is written once, so a reload keeps the player's own progress. */
export async function open(page: Page, seed?: Seed): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  if (seed) {
    await page.addInitScript(
      ([key, value]) => {
        if (!sessionStorage.getItem('seeded')) {
          localStorage.setItem(key, value);
          sessionStorage.setItem('seeded', '1');
        }
      },
      [SAVE_KEY, JSON.stringify({ particles: { p: 0, n: 0, e: 0 }, atoms: {}, own: [], molecules: {}, found: [], ...seed })],
    );
  }
  await page.goto('./');
  await ready(page);
  return errors;
}

/** Waits until the game rules (WebAssembly) have loaded and the screens are wired up. */
export async function ready(page: Page): Promise<void> {
  await page.locator('html[data-ready="true"]').waitFor({ state: 'attached' });
}

/** Reloads the page and waits for the game to start again. */
export async function reload(page: Page): Promise<void> {
  await page.reload();
  await ready(page);
}

export async function press(page: Page, id: string, times = 1): Promise<void> {
  for (let i = 0; i < times; i++) await page.click(`#${id}`);
}

export async function expectText(page: Page, id: string, text: string | RegExp): Promise<void> {
  await expect(page.locator(`#${id}`)).toContainText(text);
}

/** Taps an atom in the Molecule Builder with the keyboard, which avoids atoms overlapping mid-layout. */
export async function tapAtom(page: Page, id: string): Promise<void> {
  await page.locator(`#${id}`).focus();
  await page.keyboard.press('Enter');
}

export async function placedAtoms(page: Page): Promise<string[]> {
  return page.locator('#sm .atom').evaluateAll((els) => els.map((e) => e.id));
}

export const NEW_ELEMENT = 'You discovered a new Atomic Element';
export const NEW_MOLECULE = 'You discovered a new Molecule';

/** Checks a discovery celebration (an element unless told otherwise), then closes it. */
export async function closeCelebration(page: Page, name?: string, kicker = NEW_ELEMENT): Promise<void> {
  const overlay = page.locator('#celebrate');
  await expect(overlay).toBeVisible();
  await expect(overlay).toContainText(kicker);
  if (name) await expect(page.locator('#c-name')).toHaveText(name);
  await expect(page.locator('#celebrate-close')).toBeFocused();
  await page.click('#celebrate-close');
  // It closes, unless a queued celebration, such as a level complete, takes its place.
  await expect.poll(async () => (await overlay.isHidden()) || !(await overlay.textContent())?.includes(kicker)).toBe(true);
}
