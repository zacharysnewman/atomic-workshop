// The Atom Builder can collect several copies of an atom at once.
import { expect, test } from '@playwright/test';
import { closeCelebration, expectText, open, press } from './helpers';

test('collect several hydrogen atoms at once with the count buttons', async ({ page }) => {
  const errors = await open(page, { particles: { p: 5, n: 0, e: 4 }, own: ['H'], atoms: { H: 1 } });
  await press(page, 'tabA');
  // Nothing to count until an atom is ready.
  await expect(page.locator('#count-more')).toBeDisabled();
  await press(page, 'more-p');
  await press(page, 'more-e');
  await expect(page.locator('#count')).toHaveText('1');
  await expect(page.locator('#collect')).toHaveText('Collect atom');

  // The fewest is 1, and going below it says so.
  await press(page, 'count-less');
  await expectText(page, 'msgA', 'the fewest you can collect');
  await press(page, 'count-more', 2);
  await expect(page.locator('#count')).toHaveText('3');
  await expect(page.locator('#collect')).toHaveText('Collect 3 atoms');

  // 4 protons and 3 electrons are left, so the most is 1 on the bench + 3 more.
  await press(page, 'count-max');
  await expect(page.locator('#count')).toHaveText('4');
  await press(page, 'count-more');
  await expectText(page, 'msgA', 'particles for 4 hydrogen atoms');
  await press(page, 'count-min');
  await expect(page.locator('#count')).toHaveText('1');
  await press(page, 'count-max');

  await press(page, 'collect');
  await expectText(page, 'msgA', '4 more hydrogen atoms. You now have 5');
  await expect(page.locator('#qty-H')).toHaveText('×5');
  await expect(page.locator('#have-p')).toHaveText('1');
  await expect(page.locator('#have-e')).toHaveText('0');
  await expect(page.locator('#count-more')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('a first craft of several atoms is still celebrated once', async ({ page }) => {
  const errors = await open(page, { particles: { p: 3, n: 3, e: 3 } });
  await press(page, 'tabA');
  await press(page, 'more-p');
  await press(page, 'more-n');
  await press(page, 'more-e');
  await expectText(page, 'msgA', 'stable, neutral atom with 1 proton');
  // The name is still hidden in the limit message.
  await press(page, 'count-max');
  await press(page, 'count-max');
  await expectText(page, 'msgA', 'particles for 3 of this atom');
  await expect(page.locator('#viewA')).not.toContainText('Hydrogen');
  await press(page, 'collect');
  await closeCelebration(page, 'Hydrogen');
  await expectText(page, 'msgA', 'You made 3 atoms');
  await expect(page.locator('#qty-H')).toHaveText('×3');
  expect(errors).toEqual([]);
});
