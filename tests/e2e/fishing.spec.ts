import { expect, test, type Page } from '@playwright/test';
import { expectText, open, press } from './helpers';

const speed = async (page: Page) => Number(await page.locator('#ocean').getAttribute('data-speed'));
const line = (page: Page) => page.locator('#ocean');

/** Turns the boat to face the nearest school from just outside it, so the next cast lands in it. Returns its kind. */
async function faceSchool(page: Page): Promise<string> {
  return page.evaluate(() => {
    const fish = (window as unknown as { __fish: { game: { x: number; y: number; heading: number }; schools: () => { x: number; y: number; kind: string }[] } }).__fish;
    const s = fish.schools().sort((a, b) => Math.hypot(a.x - fish.game.x, a.y - fish.game.y) - Math.hypot(b.x - fish.game.x, b.y - fish.game.y))[0];
    const dir = Math.atan2(s.x - fish.game.x, -(s.y - fish.game.y));
    fish.game.x = s.x - Math.sin(dir) * 78;
    fish.game.y = s.y + Math.cos(dir) * 78;
    fish.game.heading = dir;
    return s.kind;
  });
}

test('sail by holding, stop by letting go, and cast only when stopped', async ({ page }) => {
  const errors = await open(page);
  await press(page, 'tabF');
  await expect(page.locator('#viewF')).toBeVisible();
  await expectText(page, 'msgF', 'Hold and drag');
  await expect(page.locator('#fishAct')).toHaveText('Cast');

  // Holding an arrow key sails; the boat speeds up gradually.
  await page.locator('#ocean').focus();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(300);
  const early = await speed(page);
  await page.waitForTimeout(1200);
  expect(await speed(page)).toBeGreaterThan(early);
  await page.keyboard.press('Space');
  await expectText(page, 'msgF', 'still moving');
  await expect(line(page)).toHaveAttribute('data-line', 'idle');

  // Letting go stops it, and then the line can be cast.
  await page.keyboard.up('ArrowUp');
  await expect.poll(() => speed(page), { timeout: 5000 }).toBe(0);
  await expectText(page, 'msgF', 'stopped');
  await press(page, 'fishAct');
  await expect(line(page)).toHaveAttribute('data-line', 'waiting');
  await expect(page.locator('#fishAct')).toHaveText('Pull in');
  await press(page, 'fishAct');
  await expect(line(page)).toHaveAttribute('data-line', 'idle');
  await expectText(page, 'msgF', 'pulled your line in');
  expect(errors).toEqual([]);
});

test('dragging on the water sails and steers, and setting off brings the line in', async ({ page }) => {
  const errors = await open(page);
  await press(page, 'tabF');
  await press(page, 'fishAct');
  await expect(line(page)).toHaveAttribute('data-line', 'waiting');
  const box = (await page.locator('#ocean').boundingBox())!;
  const heading = () => page.evaluate(() => (window as unknown as { __fish: { game: { heading: number } } }).__fish.game.heading);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 });
  await expect(line(page)).toHaveAttribute('data-line', 'idle');
  await expectText(page, 'msgF', 'set sail');
  await expect.poll(heading).toBeGreaterThan(0.5);
  await expect.poll(() => speed(page)).toBeGreaterThan(5);
  await page.mouse.up();
  await expect.poll(() => speed(page), { timeout: 5000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('a bite is hooked and reeled in, and the catch goes into the inventory', async ({ page }) => {
  const errors = await open(page);
  await press(page, 'tabF');
  const kind = await faceSchool(page);
  await press(page, 'fishAct');
  await expectText(page, 'msgF', 'in a school of');
  await expect(line(page)).toHaveAttribute('data-line', 'bite', { timeout: 30000 });
  await expect(page.locator('#fishAct')).toHaveText('Reel in');
  await press(page, 'fishAct');
  await expect(line(page)).toHaveAttribute('data-line', 'reeling');
  await expect(page.locator('#reel')).toBeVisible();
  await expect(page.locator('#fishAct')).toHaveText('Hold to reel');
  // Nearly landed, with the marker in the zone: holding the button keeps it there long enough to land it.
  const button = (await page.locator('#fishAct').boundingBox())!;
  await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
  await page.evaluate(() => {
    const g = (window as unknown as { __fish: { game: { line: { meter: number; marker: number; zone: number; target: number } } } }).__fish.game;
    g.line.meter = 0.99;
    g.line.marker = g.line.zone = g.line.target = 0.5;
  });
  await page.mouse.down();
  await expect(line(page)).toHaveAttribute('data-line', 'idle');
  await page.mouse.up();
  await expectText(page, 'msgF', 'You caught');
  const amount = { p: 3, n: 3, e: 4 }[kind]!;
  await expect(page.locator(`#have-${kind}`)).toHaveText(String(amount));
  await expect(page.locator(`#trip-${kind}`)).toHaveText(String(amount));
  expect(errors).toEqual([]);
});

test('a hooked particle escapes when the meter runs out', async ({ page }) => {
  const errors = await open(page);
  await press(page, 'tabF');
  await faceSchool(page);
  await press(page, 'fishAct');
  await expect(line(page)).toHaveAttribute('data-line', 'bite', { timeout: 30000 });
  await press(page, 'fishAct');
  await page.evaluate(() => {
    const g = (window as unknown as { __fish: { game: { line: { meter: number; marker: number; zone: number; target: number } } } }).__fish.game;
    g.line.meter = 0.02;
    g.line.zone = g.line.target = 0.9;
    g.line.marker = 0;
  });
  await expect(line(page)).toHaveAttribute('data-line', 'idle');
  await expectText(page, 'msgF', 'got away');
  expect(errors).toEqual([]);
});
