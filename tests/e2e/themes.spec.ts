// The theme setting: every theme applies, is remembered, and keeps text inside its buttons on a narrow phone.
import { expect, test } from '@playwright/test';
import { THEMES } from '../../src/theme';
import { open, press, stocked, reload } from './helpers';

test('every theme can be picked, is remembered, and fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  const errors = await open(page, { ...stocked(['H', 'C', 'O']), found: ['water'], molecules: { water: 1 } });
  for (const t of THEMES) {
    await press(page, 'tabI');
    await press(page, `theme-${t.id}`);
    await expect(page.locator('html')).toHaveAttribute('data-theme', t.id);
    await expect(page.locator(`#theme-${t.id}`)).toHaveAttribute('aria-pressed', 'true');
    for (const tab of ['tabC', 'tabF', 'tabA', 'tabM', 'tabI']) {
      await press(page, tab);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      // Fitted labels never spill out of their box.
      await expect
        .poll(() =>
          page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>('.fit')]
              .filter((el) => el.offsetParent && el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.textContent),
          ),
        )
        .toEqual([]);
      // Fishing fills the screen, over the tabs: leave it with Back.
      if (tab === 'tabF') await press(page, 'fishBack');
    }
  }
  const last = THEMES[THEMES.length - 1].id;
  await reload(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', last);
  expect(errors).toEqual([]);
});
