// "Make more": crafting known molecules from atoms in the inventory.
import { expect, test } from '@playwright/test';
import { expectText, open, press } from './helpers';

test('known molecules are made from atoms, with a count', async ({ page }) => {
  const errors = await open(page, { own: ['H', 'O'], atoms: { H: 6, O: 2 }, found: ['water'], molecules: { water: 1 } });
  await press(page, 'tabM');
  await press(page, 'pick-water');
  await expect(page.locator('#pick-water')).toHaveAttribute('aria-pressed', 'true');
  // Two oxygen atoms make at most two waters.
  await press(page, 'mcount-max');
  await expect(page.locator('#mcount')).toHaveText('2');
  await press(page, 'make');
  await expectText(page, 'msgMake', 'You made 2 water molecules from 4 hydrogen atoms and 2 oxygen atoms. You now have 3.');
  await expect(page.locator('#mqty-water')).toHaveText('×3');
  await expect(page.locator('#have-mols')).toHaveText('3');
  // With no oxygen left, Make says what is missing and where to get it.
  await press(page, 'make');
  await expectText(page, 'msgMake', 'Atom Builder');
  await expect(page.locator('#mqty-water')).toHaveText('×3');
  expect(errors).toEqual([]);
});
