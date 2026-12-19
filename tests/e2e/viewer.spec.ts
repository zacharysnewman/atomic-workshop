import { expect, test } from '@playwright/test';
import { closeCelebration, expectText, NEW_MOLECULE, open, placedAtoms, press, stocked, tapAtom } from './helpers';

const transforms = (page: import('@playwright/test').Page) => page.locator('#vscene .v-atom').evaluateAll((els) => els.map((e) => e.getAttribute('transform')).join('|'));

test('a finished molecule can be turned in 3D', async ({ page }) => {
  const errors = await open(page, stocked(['H', 'O']));
  await press(page, 'tabM');
  await press(page, 'add-O');
  await press(page, 'add-H');
  await press(page, 'add-H');
  const [o, h1, h2] = await placedAtoms(page);
  await tapAtom(page, h1);
  await tapAtom(page, o);
  await tapAtom(page, h2);
  await tapAtom(page, o);
  await press(page, 'collectM');
  // Closing the discovery leaves the focus on the 3D button.
  await closeCelebration(page, 'Water', NEW_MOLECULE);
  await expect(page.locator('#view3d')).toBeFocused();
  await press(page, 'view3d');

  await expect(page.locator('#viewer')).toBeVisible();
  await expectText(page, 'viewer-title', 'Water, H₂O');
  await expectText(page, 'viewer-shape', 'Bent, with bonds about 104.5° apart');
  await expect(page.locator('#vscene .v-atom')).toHaveCount(3);
  await expect(page.locator('#viewer-close')).toBeFocused();

  // It turns on its own, and by dragging or with the arrow keys.
  const a = await transforms(page);
  await expect.poll(() => transforms(page)).not.toBe(a);
  const box = (await page.locator('#v3d').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  const b = await transforms(page);
  await page.waitForTimeout(300);
  expect(await transforms(page)).toBe(b);
  await page.locator('#v3d').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await transforms(page)).not.toBe(b);

  await page.keyboard.press('Escape');
  await expect(page.locator('#viewer')).toBeHidden();
  await expect(page.locator('#view3d')).toBeFocused();
  expect(errors).toEqual([]);
});

test('found molecules open in 3D from the inventory, without spinning under reduced motion', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 360, height: 700 } });
  const page = await context.newPage();
  const errors = await open(page, { found: ['ethanol', 'methane'], molecules: { ethanol: 1 } });
  await press(page, 'tabI');
  await expect(page.locator('#mol-water')).not.toHaveRole('button');
  await page.click('#mol-methane');
  await expectText(page, 'viewer-shape', 'Tetrahedral');
  await expect(page.locator('#vscene .v-atom')).toHaveCount(5);
  const a = await transforms(page);
  await page.waitForTimeout(400);
  expect(await transforms(page)).toBe(a);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await press(page, 'viewer-close');
  await page.click('#mol-ethanol');
  await expect(page.locator('#vscene .v-atom[data-el="C"]')).toHaveCount(2);
  await expectText(page, 'viewer-shape', 'Each inner atom');
  await page.mouse.click(5, 5);
  await expect(page.locator('#viewer')).toBeHidden();
  expect(errors).toEqual([]);
  await context.close();
});
