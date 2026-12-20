// Holding + adds particles faster and faster until the player lets go. Passing a stable form plays the ready cue.
import { expect, test } from '@playwright/test';
import { expectText, open, press } from './helpers';

test('holding + speeds up, keeps going past stable gold, and the shake leads back', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __sfxLog: string[] }).__sfxLog = [];
  });
  // 79 protons and electrons on the bench, 100 neutrons: gold needs 118.
  const errors = await open(page, { particles: { p: 0, n: 100, e: 0 }, bench: { p: 79, n: 100, e: 79 } });
  await press(page, 'tabA');
  await expectText(page, 'msgA', 'Too few neutrons');
  const farShake = Number(await page.locator('#sa').getAttribute('data-shake'));
  expect(farShake).toBeGreaterThan(0.5);
  const more = page.locator('#more-n');
  await more.scrollIntoViewIfNeeded();
  const box = (await more.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(3500);
  await page.mouse.up();
  // It did not stop at 118: the player decides when to let go. Speeding up got well past it.
  const n = Number(await page.locator('#n-n').textContent());
  expect(n).toBeGreaterThan(130);
  // Passing stable gold played the ready cue on the way.
  expect(await page.evaluate(() => (window as unknown as { __sfxLog: string[] }).__sfxLog)).toContain('ready');
  await expectText(page, 'msgA', 'Too many neutrons');
  await expect(page.locator('#sa')).toHaveAttribute('data-stable', 'false');
  expect(errors).toEqual([]);
});
