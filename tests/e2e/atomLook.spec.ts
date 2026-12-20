// The Atom Builder shows how close the atom is to stable and neutral without words: the nucleus shakes harder the
// further off its neutrons are, the shells show empty places and loose electrons, and a stable nucleus glows gold.
import { expect, test } from '@playwright/test';
import { open, press } from './helpers';

test('shake, shells and the golden glow follow the atom', async ({ page }) => {
  // Carbon: 6 protons, stable with 6 or 7 neutrons, shells 2 and 4.
  const errors = await open(page, { particles: { p: 0, n: 10, e: 10 }, bench: { p: 6, n: 2, e: 0 } });
  await press(page, 'tabA');
  const sa = page.locator('#sa');
  const shake = async () => Number(await sa.getAttribute('data-shake'));
  const far = await shake();
  await press(page, 'more-n', 3);
  const near = await shake();
  expect(near).toBeGreaterThan(0.3);
  expect(near).toBeLessThan(far);
  await expect(page.locator('#halo-c')).toHaveAttribute('opacity', '0');
  // One more neutron and the shake stops dead, and the nucleus glows.
  await press(page, 'more-n');
  await expect(sa).toHaveAttribute('data-shake', '0.00');
  await expect(sa).toHaveAttribute('data-stable', 'true');
  await expect(page.locator('#halo-c')).toHaveAttribute('opacity', '1');
  // A bare nucleus shows the six empty places its electrons fill, on two rings.
  await expect(sa).toHaveAttribute('data-empty', '6');
  await expect(page.locator('#rings circle')).toHaveCount(2);
  await expect(page.locator('#gg circle')).toHaveCount(6);
  await press(page, 'more-e', 6);
  await expect(sa).toHaveAttribute('data-empty', '0');
  await expect(sa).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#rings circle').first()).toHaveAttribute('style', 'stroke:var(--sun)');
  // An extra electron sits loose.
  await press(page, 'more-e');
  await expect(sa).toHaveAttribute('data-loose', '1');
  await expect(sa).toHaveAttribute('data-ready', 'false');
  expect(errors).toEqual([]);
});

test('without motion, an unsettled nucleus gets a spiky outline instead of a shake', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 780 } });
  const page = await context.newPage();
  await open(page, { particles: { p: 0, n: 10, e: 10 }, bench: { p: 6, n: 2, e: 6 } });
  await press(page, 'tabA');
  await expect(page.locator('#spikes')).not.toHaveAttribute('d', '');
  await press(page, 'more-n', 4);
  await expect(page.locator('#spikes')).toHaveAttribute('d', '');
  await context.close();
});

test('the proton guide leads to the element the level asks for', async ({ page }) => {
  // Level 1 asks for hydrogen: one proton.
  const errors = await open(page, { particles: { p: 5, n: 5, e: 5 }, collected: 10 });
  await press(page, 'tabA');
  const guide = page.locator('#guide');
  await expect(guide).toBeVisible();
  await expect(guide).toHaveAttribute('data-target', '1');
  await expect(guide.locator('i.goal')).toHaveCount(1);
  await expect(guide.locator('i.on')).toHaveCount(0);
  await press(page, 'more-p');
  await expect(guide.locator('i.on')).toHaveCount(1);
  await expect(guide).toHaveClass(/hit/);
  // One too many shows in red.
  await press(page, 'more-p');
  await expect(guide.locator('i.over')).toHaveCount(1);
  await expect(guide).toHaveAttribute('aria-label', 'Protons: 2 of the 1 the next element to craft takes');
  expect(errors).toEqual([]);
});

test('adding a neutron moves the particles already there instead of replacing them', async ({ page }) => {
  // Six protons and two neutrons: the next neutron goes in among the protons, and the nucleus grows.
  await open(page, { particles: { p: 0, n: 40, e: 0 }, bench: { p: 6, n: 2, e: 0 } });
  await press(page, 'tabA');
  await page.evaluate(() => {
    (window as unknown as { __kept: Element[] }).__kept = [...document.querySelectorAll('#gn > g')];
  });
  await press(page, 'more-n', 30);
  const kept = await page.evaluate(() => (window as unknown as { __kept: Element[] }).__kept.every((g) => g.isConnected));
  expect(kept).toBe(true);
  await expect(page.locator('#gn > g')).toHaveCount(38);
});
