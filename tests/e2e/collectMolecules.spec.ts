// Collecting molecules works like collecting atoms: build one by hand, then collect it, with a count for copies.
import { expect, test } from '@playwright/test';
import { expectText, open, placedAtoms, press, tapAtom } from './helpers';

test('build one water, then collect it with copies made from your atoms', async ({ page }) => {
  const errors = await open(page, { own: ['H', 'O'], atoms: { H: 6, O: 3 }, found: ['water'], molecules: { water: 1 } });
  await press(page, 'tabM');

  // Nothing to collect until a molecule is finished.
  await press(page, 'collectM');
  await expectText(page, 'msgM', 'Nothing to collect yet');

  await press(page, 'add-O');
  await press(page, 'add-H');
  await press(page, 'add-H');
  const [o, h1, h2] = await placedAtoms(page);
  await tapAtom(page, h1);
  await tapAtom(page, o);
  await tapAtom(page, h2);
  await tapAtom(page, o);
  // A known molecule is named, and waits to be collected.
  await expectText(page, 'msgM', "That's water");
  await expect(page.locator('#collectM')).toHaveText('Collect 1 water');
  await expect(page.locator('#mqty-water')).toHaveText('×1');

  // The built one plus copies from 4 hydrogen and 2 oxygen atoms left: 3 at most.
  await press(page, 'mcount-max');
  await expect(page.locator('#mcount')).toHaveText('3');
  await press(page, 'mcount-more');
  await expectText(page, 'msgM', '3 is the most');
  await expect(page.locator('#collectM')).toHaveText('Collect 3 water');
  await press(page, 'collectM');
  await expectText(page, 'win', 'You collected 3 water molecules: the one you built, plus 2 made from 4 hydrogen atoms and 2 oxygen atoms. You now have 4.');
  await expect(page.locator('#mqty-water')).toHaveText('×4');
  await expect(page.locator('#have-mols')).toHaveText('4');
  await expect(page.locator('#qty-H')).toHaveText('×0');
  await expect(page.locator('#qty-O')).toHaveText('×0');
  await expect(page.locator('#mcount')).toHaveText('1');

  // It is collected, so there is nothing more to collect.
  await press(page, 'collectM');
  await expectText(page, 'msgM', 'Nothing to collect yet');
  expect(errors).toEqual([]);
});
