// Checks which sound effects play. The app records sound names when window.__sfxLog exists.
import { expect, test, type Page } from '@playwright/test';
import { closeCelebration, NEW_MOLECULE, open, press, tapAtom, placedAtoms, reload } from './helpers';

const log = (page: Page) => page.evaluate(() => (window as unknown as { __sfxLog: string[] }).__sfxLog.splice(0));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __sfxLog: string[] }).__sfxLog = [];
  });
});

test('every part of the game makes sound, and mute silences it', async ({ page }) => {
  const errors = await open(page, { particles: { p: 1, n: 0, e: 2 }, own: ['H', 'O'], atoms: { H: 1, O: 1 } });

  await press(page, 'play');
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __sfxLog: string[] }).__sfxLog.join(' ')))).toMatch(/start.*shoot/);
  await press(page, 'pause');
  await log(page);

  await press(page, 'tabA');
  await press(page, 'more-p');
  await press(page, 'more-n');
  expect(await log(page)).toEqual(['tap', 'add-p', 'deny']);
  await press(page, 'more-e');
  expect(await log(page)).toEqual(['ready']);
  await press(page, 'collect');
  expect(await log(page)).toEqual(['craft']);

  // Buttons without their own sound use the shared tap.
  await press(page, 'tabM');
  expect(await log(page)).toEqual(['tap']);

  await press(page, 'add-H');
  await press(page, 'add-O');
  await press(page, 'add-H');
  const [h1, o, h2] = await placedAtoms(page);
  await tapAtom(page, h1);
  await tapAtom(page, o);
  await tapAtom(page, h2);
  await tapAtom(page, o);
  // A finished molecule is ready to collect. The first water collected is a discovery, with its own fanfare.
  expect(await log(page)).toEqual(['place', 'place', 'place', 'tap', 'bond', 'tap', 'ready']);
  await press(page, 'collectM');
  expect(await log(page)).toEqual(['discover']);
  await closeCelebration(page, 'Water', NEW_MOLECULE);
  await log(page);
  await tapAtom(page, h1);
  await tapAtom(page, h2);
  expect(await log(page)).toEqual(['tap', 'deny']);

  // Mute is remembered after a reload.
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'sound');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await press(page, 'clear');
  expect(await log(page)).toEqual([]);
  await reload(page);
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await press(page, 'sound');
  expect(await log(page)).toEqual(['toggle']);
  expect(errors).toEqual([]);
});

test('discovering an element plays a fanfare', async ({ page }) => {
  await open(page, { particles: { p: 1, n: 0, e: 1 } });
  await press(page, 'tabA');
  await press(page, 'more-p');
  await press(page, 'more-e');
  await log(page);
  await press(page, 'collect');
  expect(await log(page)).toEqual(['discover']);
  await press(page, 'celebrate-close');
  expect(await log(page)).toEqual(['tap']);
});

test('a tap on a phone starts the sound, even where only gestures may start audio', async ({ playwright, baseURL }) => {
  const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 }, baseURL });
  const page = await context.newPage();
  await open(page, { particles: { p: 5, n: 5, e: 5 } });
  await page.locator('#tabA').dispatchEvent('click');
  // The + buttons repeat while held, so they act on pointerdown, which alone may not start audio on a phone.
  await page.tap('#more-p');
  await expect(page.locator('html')).toHaveAttribute('data-audio', 'running');
  await browser.close();
});
