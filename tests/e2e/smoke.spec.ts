// Plays the whole loop on a phone-sized screen: collect particles, build atoms, make molecules.
import { expect, test } from '@playwright/test';
import { closeCelebration, expectText, NEW_MOLECULE, open, placedAtoms, press, reload } from './helpers';

test('collect particles in the Particle Collector', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#tabC')).toHaveAttribute('aria-selected', 'true');
  await expectText(page, 'levelTitle', 'Level 1 of 5: Build your first atoms');
  await expectText(page, 'quest', 'start a run. 10 to go');
  // A brand-new player sees the level's explanation.
  await expect(page.locator('#levelBody')).toBeVisible();
  await press(page, 'play');
  await expect(page.locator('#arcadeCard')).toBeHidden();
  // The collector fires by itself, so it collects particles without help.
  await expect
    .poll(async () => Number(await page.locator('#run-p').textContent()) + Number(await page.locator('#run-n').textContent()) + Number(await page.locator('#run-e').textContent()), { timeout: 20_000 })
    .toBeGreaterThan(0);
  const box = (await page.locator('#arena').boundingBox())!;
  await page.mouse.click(box.x + 40, box.y + box.height - 30);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowRight');
  await press(page, 'pause');
  await expect(page.locator('#arcadeCard')).toContainText('Paused');
  const banked = Number(await page.locator('#have-p').textContent()) + Number(await page.locator('#have-n').textContent()) + Number(await page.locator('#have-e').textContent());
  expect(banked).toBeGreaterThan(0);
  // Leaving the tab pauses the game, and the particles are saved.
  await press(page, 'tabA');
  await reload(page);
  const saved = Number(await page.locator('#have-p').textContent()) + Number(await page.locator('#have-n').textContent()) + Number(await page.locator('#have-e').textContent());
  expect(saved).toBe(banked);
  expect(errors).toEqual([]);
});

test('core loop: build hydrogen and oxygen, then water', async ({ page }) => {
  const errors = await open(page, { particles: { p: 10, n: 8, e: 10 }, collected: 10 });
  await press(page, 'tabA');
  await expectText(page, 'quest', 'give it 1 proton and 1 electron');
  await press(page, 'more-p');
  await expectText(page, 'msgA', 'This atom has a positive charge. Add electrons to fill the empty places');
  await expect(page.locator('#sa')).toHaveAttribute('data-empty', '1');
  await expect(page.locator('#nam')).toHaveText('Element 1');
  await press(page, 'more-e');
  await press(page, 'collect');
  await closeCelebration(page, 'Hydrogen');
  // Hydrogen can be built again straight away. Only the first one is celebrated.
  await press(page, 'again');
  await expectText(page, 'msgA', 'Collect it to add another hydrogen atom');
  await press(page, 'collect');
  await expect(page.locator('#celebrate')).toBeHidden();
  await expectText(page, 'msgA', 'Another hydrogen atom. You now have 2');
  await expect(page.locator('#qty-H')).toHaveText('×2');
  await press(page, 'more-p', 8);
  await expectText(page, 'msgA', 'Too few neutrons');
  await press(page, 'more-n', 9);
  await expectText(page, 'msgA', 'You have no neutrons left');
  await press(page, 'more-e', 8);
  await expectText(page, 'msgA', 'This atom holds together. Collect it to discover which element it is');
  await expect(page.locator('#sa')).toHaveAttribute('data-ready', 'true');
  await press(page, 'collect');
  // Escape also closes the celebration.
  await expectText(page, 'c-name', 'Oxygen');
  await page.keyboard.press('Escape');
  await expect(page.locator('#celebrate')).toBeHidden();
  await expect(page.locator('#sym')).toHaveText('?');

  // Drag atoms together with a mouse.
  await press(page, 'tabM');
  await press(page, 'add-O');
  await press(page, 'add-H');
  await press(page, 'add-H');
  await page.waitForTimeout(800);
  const [o, h1, h2] = await placedAtoms(page);
  const centre = async (id: string) => {
    const b = (await page.locator(`#${id} .ball .body`).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  const drag = async (a: string, b: string) => {
    const [x, y] = await centre(a);
    const [u, v] = await centre(b);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(u + (x - u) * 0.35, v + (y - v) * 0.35, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(600);
  };
  await drag(h1, o);
  await expectText(page, 'msgM', 'not finished');
  await drag(h2, o);
  await expectText(page, 'msgM', 'Collect it to discover');
  await expect(page.locator('#have-mols')).toHaveText('0');
  await press(page, 'collectM');
  await expectText(page, 'win', 'Water');
  await closeCelebration(page, 'Water', NEW_MOLECULE);
  await expect(page.locator('#mqty-water')).toHaveText('×1');
  await expect(page.locator('#qty-H')).toHaveText('×0');
  await expect(page.locator('#qty-O')).toHaveText('×0');
  // A finished molecule can't be undone: it is already in the inventory.
  await expect(page.locator('#undo')).toBeDisabled();

  // Progress survives a reload, and nothing overflows a narrow phone.
  await reload(page);
  await expect(page.locator('#get-O')).not.toHaveClass(/off/);
  await expect(page.locator('#mqty-water')).toHaveText('×1');
  await page.setViewportSize({ width: 360, height: 700 });
  for (const tab of ['tabC', 'tabF', 'tabA', 'tabM', 'tabI']) {
    await press(page, tab);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    // Fishing fills the screen, over the tabs: leave it with Back.
    if (tab === 'tabF') await press(page, 'fishBack');
  }
  expect(errors).toEqual([]);
});

test('reduced motion still plays', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 360, height: 700 } });
  const page = await context.newPage();
  const errors = await open(page, { particles: { p: 1, n: 0, e: 1 } });
  await press(page, 'play');
  await page.waitForTimeout(500);
  await press(page, 'tabA');
  await press(page, 'more-p');
  await press(page, 'more-e');
  await press(page, 'collect');
  await closeCelebration(page, 'Hydrogen');
  await expect(page.locator('#confetti span')).toHaveCount(0);
  await expect(page.locator('#get-H')).not.toHaveClass(/off/);
  expect(errors).toEqual([]);
  await context.close();
});

test('reset needs two taps', async ({ page }) => {
  await open(page, { particles: { p: 5, n: 5, e: 5 }, own: ['H'] });
  await press(page, 'tabI');
  await press(page, 'reset');
  await expect(page.locator('#reset')).toHaveText('Tap again to erase');
  await press(page, 'reset');
  await expect(page.locator('#get-H')).toHaveClass(/off/);
  await expect(page.locator('#have-p')).toHaveText('0');
});

test('the footer credits the IAEA as the source of the isotope data', async ({ page }) => {
  const errors = await open(page);
  const credit = page.locator('footer a', { hasText: 'IAEA LiveChart of Nuclides' });
  await expect(credit).toHaveAttribute('href', /^https:\/\/nds\.iaea\.org\//);
  expect(errors).toEqual([]);
});
