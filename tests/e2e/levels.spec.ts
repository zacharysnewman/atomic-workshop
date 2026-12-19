import { expect, test } from '@playwright/test';
import { closeCelebration, expectText, open, placedAtoms, press, tapAtom } from './helpers';

test('level 1: build atoms, make an ion, then celebrate the level', async ({ page }) => {
  const errors = await open(page, { particles: { p: 3, n: 1, e: 3 }, collected: 10, levelsShown: 0 });
  await expectText(page, 'levelTitle', 'Level 1 of 5');
  await expectText(page, 'levelCount', '1/4');
  // A level already under way starts folded. The explanation opens on a tap.
  await expect(page.locator('#levelBody')).toBeHidden();
  await press(page, 'levelToggle');
  await expect(page.locator('#levelToggle')).toHaveAttribute('aria-expanded', 'true');
  await expectText(page, 'levelIntro', 'The number of protons decides which element it is');
  await expectText(page, 'levelGoals', 'Craft element 2');
  await press(page, 'levelToggle');
  await expect(page.locator('#levelBody')).toBeHidden();

  // The panel points to where the next goal happens.
  await expect(page.locator('#goto')).toHaveText('Open the Atom Builder');
  await press(page, 'goto');
  await expect(page.locator('#tabA')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#goto')).toBeHidden();

  await press(page, 'more-p');
  await press(page, 'more-e');
  await press(page, 'collect');
  await closeCelebration(page, 'Hydrogen');
  await expectText(page, 'levelCount', '2/4');

  // Helium with one electron missing is an ion.
  await press(page, 'more-p', 2);
  await press(page, 'more-n');
  await press(page, 'more-e');
  await expectText(page, 'levelCount', '3/4');
  await press(page, 'more-e');
  await press(page, 'collect');
  await closeCelebration(page, 'Helium');

  // The level celebration follows the element discovery.
  await expect(page.locator('#celebrate')).toBeVisible();
  await expectText(page, 'celebrate-title', 'Level 1 complete');
  await expectText(page, 'c-name', 'Build your first atoms');
  await expectText(page, 'c-count', 'Next: level 2, stabilise the nucleus');
  await expect(page.locator('#celebrate-close')).toHaveText('Next level');
  await press(page, 'celebrate-close');
  await expect(page.locator('#celebrate')).toBeHidden();
  await expectText(page, 'levelTitle', 'Level 2 of 5: Stabilise the nucleus');
  await expect(page.locator('#levelBody')).toBeVisible();

  // The completed level is not celebrated again after a reload.
  await page.reload();
  await expect(page.locator('#celebrate')).toBeHidden();
  await expectText(page, 'levelTitle', 'Level 2 of 5');
  await page.setViewportSize({ width: 360, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(errors).toEqual([]);
});

test('level 3: one, two and three bonds', async ({ page }) => {
  const errors = await open(page, {
    collected: 10,
    own: ['H', 'He', 'C', 'N', 'O'],
    atoms: { H: 2, O: 2, N: 2 },
    flags: ['ion', 'unstable'],
    isotopes: ['H-1', 'H-2'],
    levelsShown: 2,
  });
  await expectText(page, 'levelTitle', 'Level 3 of 5: Make your first molecules');
  await press(page, 'goto');
  await expect(page.locator('#tabM')).toHaveAttribute('aria-selected', 'true');
  for (const [s, bonds] of [['H', 1], ['O', 2], ['N', 3]] as const) {
    await press(page, `add-${s}`);
    await press(page, `add-${s}`);
    const [a, b] = (await placedAtoms(page)).slice(-2);
    for (let i = 0; i < bonds; i++) {
      await tapAtom(page, a);
      await tapAtom(page, b);
    }
  }
  await expectText(page, 'celebrate-title', 'Level 3 complete');
  await press(page, 'celebrate-close');
  await expectText(page, 'levelTitle', 'Level 4 of 5: Mix elements');
  // Water takes atoms that are used up, so the panel points back to the Atom Builder.
  await expectText(page, 'quest', 'Build 2 hydrogen and 1 oxygen more');
  await expect(page.locator('#goto')).toHaveText('Open the Atom Builder');
  expect(errors).toEqual([]);
});

test('an old save with everything done goes straight to free play', async ({ page }) => {
  await open(page, {
    collected: 50,
    own: ['H', 'He', 'C', 'N', 'O'],
    flags: ['ion', 'unstable'],
    isotopes: ['H-1', 'H-2'],
    found: ['hydrogen', 'oxygen', 'nitrogen', 'water', 'ammonia', 'methane', 'carbon-dioxide', 'ethanol', 'dimethyl-ether'],
  });
  await expect(page.locator('#celebrate')).toBeHidden();
  await expectText(page, 'levelTitle', 'Free play');
  await expectText(page, 'quest', '5 of 20 elements and 9 of 25 molecules');
});
