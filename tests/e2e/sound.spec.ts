// Checks which sound effects play. The app records sound names when window.__sfxLog exists.
import { expect, test, type Page } from '@playwright/test';
import { closeCelebration, open, press, tapAtom, placedAtoms } from './helpers';

const log = (page: Page) => page.evaluate(() => (window as unknown as { __sfxLog: string[] }).__sfxLog.splice(0));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __sfxLog: string[] }).__sfxLog = [];
  });
});

test('every part of the game makes sound, and mute silences it', async ({ page }) => {
  const errors = await open(page, { particles: { p: 1, n: 0, e: 2 }, own: ['O'] });

  await press(page, 'play');
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __sfxLog: string[] }).__sfxLog.join(' ')))).toMatch(/start.*shoot/);
  await press(page, 'pause');
  await log(page);

  await press(page, 'tabA');
  await press(page, 'more-p');
  await press(page, 'more-n');
  expect(await log(page)).toEqual(['add-p', 'deny']);
  await press(page, 'more-e');
  expect(await log(page)).toEqual(['ready']);
  await press(page, 'collect');
  expect(await log(page)).toEqual(['discover']);
  await closeCelebration(page, 'Hydrogen');

  await press(page, 'tabM');
  await press(page, 'add-H');
  await press(page, 'add-O');
  await press(page, 'add-H');
  const [h1, o, h2] = await placedAtoms(page);
  await tapAtom(page, h1);
  await tapAtom(page, o);
  await tapAtom(page, h2);
  await tapAtom(page, o);
  expect(await log(page)).toEqual(['place', 'place', 'place', 'bond', 'molecule']);
  await tapAtom(page, h1);
  await tapAtom(page, h2);
  expect(await log(page)).toEqual(['deny']);

  // Mute is remembered after a reload.
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'sound');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await press(page, 'clear');
  expect(await log(page)).toEqual([]);
  await page.reload();
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await press(page, 'sound');
  expect(await log(page)).toEqual(['toggle']);
  expect(errors).toEqual([]);
});
