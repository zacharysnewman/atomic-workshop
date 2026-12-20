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

/** Waits, frame by frame, until the sweeping marker is well inside the gold zone (or well outside it), then presses Reel in. */
async function pressWhen(page: Page, inside: boolean): Promise<void> {
  await page.evaluate(
    (inside) =>
      new Promise<void>((done) => {
        const g = (window as unknown as { __fish: { game: { line: { marker: number; zone: number } } } }).__fish.game;
        const size = 0.18; // the smallest zone in data/rules.json
        const tick = () => {
          const d = Math.abs(g.line.marker - g.line.zone);
          if (inside ? d < size * 0.25 : d > size * 1.5) {
            document.getElementById('fishAct')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            setTimeout(done, 100);
          } else requestAnimationFrame(tick);
        };
        tick();
      }),
    inside,
  );
}

async function hook(page: Page): Promise<string> {
  await press(page, 'tabF');
  const kind = await faceSchool(page);
  await press(page, 'fishAct');
  await expectText(page, 'msgF', 'in a school of');
  await expect(line(page)).toHaveAttribute('data-line', 'bite', { timeout: 30000 });
  await expect(page.locator('#fishAct')).toHaveText('Reel in');
  await press(page, 'fishAct');
  await expect(line(page)).toHaveAttribute('data-line', 'reeling');
  await expect(page.locator('#reel')).toBeVisible();
  await expectText(page, 'msgF', 'Hooked');
  return kind;
}

const marker = (page: Page) => page.evaluate(() => (window as unknown as { __fish: { game: { line: { marker: number } } } }).__fish.game.line.marker);

test('the marker sweeps back and forth by itself, and presses in the gold zone land the catch', async ({ page }) => {
  const errors = await open(page);
  const kind = await hook(page);
  // With no presses, the marker keeps moving and nothing is lost.
  const seen = new Set<number>();
  for (let i = 0; i < 12; i++) {
    seen.add(Math.round((await marker(page)) * 10));
    await page.waitForTimeout(150);
  }
  expect(seen.size).toBeGreaterThan(4);
  await expect(line(page)).toHaveAttribute('data-line', 'reeling');

  await pressWhen(page, true);
  await expectText(page, 'msgF', 'In the zone. 2 more');
  await pressWhen(page, true);
  await expectText(page, 'msgF', 'One more lands it');
  await pressWhen(page, true);
  await expect(line(page)).toHaveAttribute('data-line', 'idle');
  await expectText(page, 'msgF', 'You caught');
  const amount = { p: 3, n: 3, e: 4 }[kind]!;
  await expect(page.locator(`#have-${kind}`)).toHaveText(String(amount));
  await expect(page.locator(`#trip-${kind}`)).toHaveText(String(amount));
  expect(errors).toEqual([]);
});

test('presses outside the gold zone let the particle get away', async ({ page }) => {
  const errors = await open(page);
  await hook(page);
  await pressWhen(page, false);
  await expectText(page, 'msgF', '2 misses left');
  await pressWhen(page, false);
  await expectText(page, 'msgF', 'One more miss');
  await pressWhen(page, false);
  await expect(line(page)).toHaveAttribute('data-line', 'idle');
  await expectText(page, 'msgF', 'got away');
  expect(errors).toEqual([]);
});

test('fishing fills the screen, with its controls over the ocean, and Back or Escape returns to the last tab', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  const errors = await open(page);
  await press(page, 'tabA');
  await press(page, 'tabF');
  // The ocean covers the whole screen, and the button sits on top of it.
  const ocean = await page.locator('#ocean').boundingBox();
  expect(ocean?.height).toBeGreaterThanOrEqual(690);
  const act = await page.locator('#fishAct').boundingBox();
  expect(act!.y + act!.height).toBeLessThanOrEqual(700);
  expect(act!.y).toBeGreaterThan(ocean!.y);
  // Nothing else shows through: the tab bar is underneath it.
  const tabsCovered = await page.evaluate(() => {
    const r = document.querySelector('.tabs')!.getBoundingClientRect();
    return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#viewF');
  });
  expect(tabsCovered).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // The keyboard is on the ocean straight away.
  await expect(page.locator('#ocean')).toBeFocused();

  await press(page, 'fishBack');
  await expect(page.locator('#viewF')).toBeHidden();
  await expect(page.locator('#viewA')).toBeVisible();
  await expect(page.locator('#tabA')).toBeFocused();

  await press(page, 'tabF');
  await page.keyboard.press('Escape');
  await expect(page.locator('#viewF')).toBeHidden();
  await expect(page.locator('#viewA')).toBeVisible();
  expect(errors).toEqual([]);
});
