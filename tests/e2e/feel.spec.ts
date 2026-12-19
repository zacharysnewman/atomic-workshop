// Game feel: haptics follow the feedback table, the settings switch them off, and Settings is one tap away.
import { expect, test, type Page } from '@playwright/test';
import { open, press, reload } from './helpers';

const haptics = (page: Page) => page.evaluate(() => (window as unknown as { __hapticLog: string[] }).__hapticLog.splice(0));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __hapticLog: string[] }).__hapticLog = [];
  });
});

test('actions buzz, and the Vibration setting turns it off', async ({ page }) => {
  const errors = await open(page, { particles: { p: 1, n: 0, e: 1 } });
  await press(page, 'tabA');
  await haptics(page);
  await press(page, 'more-p');
  await page.waitForTimeout(60);
  await press(page, 'less-n');
  expect(await haptics(page)).toEqual(['tick', 'error']);

  // The header's Settings button opens the settings.
  await press(page, 'settings');
  await expect(page.locator('#tabI')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#settings-title')).toBeFocused();
  await expect(page.locator('#settings-title')).toBeInViewport();
  await press(page, 'feel-vibration');
  await expect(page.locator('#feel-vibration')).toHaveAttribute('aria-pressed', 'false');
  await haptics(page);
  await press(page, 'tabA');
  await press(page, 'more-e');
  expect(await haptics(page)).toEqual([]);

  // Settings are remembered.
  await reload(page);
  await press(page, 'tabI');
  await expect(page.locator('#feel-vibration')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#feel-effects')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('screen effects throw sparks, and stop under reduced motion', async ({ browser }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const context = await browser.newContext({ reducedMotion, viewport: { width: 390, height: 780 } });
    const page = await context.newPage();
    const errors = await open(page, { own: ['H', 'O'], atoms: { H: 2, O: 1 } });
    await press(page, 'tabM');
    await press(page, 'add-O');
    await press(page, 'add-H');
    // Bonding (without finishing a molecule) throws sparks into the spark layer.
    const ids = await page.locator('#sm .atom').evaluateAll((els) => els.map((e) => e.id));
    await page.locator(`#${ids[0]}`).focus();
    await page.keyboard.press('Enter');
    await page.locator(`#${ids[1]}`).focus();
    await page.keyboard.press('Enter');
    const sparks = await page.evaluate(() => new Promise<number>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.querySelectorAll('#sparks i').length)))));
    if (reducedMotion === 'reduce') expect(sparks).toBe(0);
    else expect(sparks).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    await context.close();
  }
});
