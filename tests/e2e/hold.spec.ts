// Holding + adds particles faster and faster, and stops on its own when the atom becomes stable.
import { expect, test } from '@playwright/test';
import { expectText, open } from './helpers';

test('holding + on neutrons stops exactly at stable gold', async ({ page }) => {
  // 79 protons and electrons on the bench, 100 neutrons: gold needs 118.
  const errors = await open(page, { particles: { p: 0, n: 100, e: 0 }, bench: { p: 79, n: 100, e: 79 } });
  await page.click('#tabA');
  await expectText(page, 'msgA', '18 more neutrons reach the lightest stable form');
  const more = page.locator('#more-n');
  await more.scrollIntoViewIfNeeded();
  const box = (await more.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // Long enough to run far past 118 if it did not stop.
  await page.waitForTimeout(4000);
  await page.mouse.up();
  await expect(page.locator('#n-n')).toHaveText('118');
  await expectText(page, 'msgA', 'stable, neutral atom with 79 protons and mass number 197');
  expect(errors).toEqual([]);
});
