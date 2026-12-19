// Crafts and collects every element through the interface, one test per element.
import { expect, test } from '@playwright/test';
import elements from '../../data/elements.json' with { type: 'json' };
import { expectText, open, press } from './helpers';

for (const el of elements.elements) {
  test(`craft and collect ${el.name} (${el.symbol})`, async ({ page }) => {
    const p = el.protons;
    const n = el.commonNeutrons;
    const errors = await open(page, { particles: { p, n, e: p } });
    await press(page, 'tabA');
    await expect(page.locator(`#get-${el.symbol}`)).toHaveClass(/off/);

    await press(page, 'more-p', p);
    await press(page, 'more-n', n);
    await press(page, 'more-e', p);
    await expect(page.locator('#sym')).toHaveText(el.symbol);
    await expect(page.locator('#nam')).toHaveText(el.name);
    await expectText(page, 'facts', `Mass number ${p + n}`);
    await expectText(page, 'msgA', `${el.name.toLowerCase()}-${p + n}, stable and neutral`);

    // Every particle is now on the bench, so adding one more says where to get more.
    await press(page, 'more-e');
    await expectText(page, 'msgA', 'Particle Collector');

    await press(page, 'collect');
    await expectText(page, 'msgA', `${el.name} is in your inventory for good`);
    await expect(page.locator(`#get-${el.symbol}`)).not.toHaveClass(/off/);
    for (const k of ['p', 'n', 'e']) await expect(page.locator(`#have-${k}`)).toHaveText('0');

    // Unlocked atoms go to the Molecule Builder, or explain why they can't.
    await press(page, `get-${el.symbol}`);
    if (el.connectionPoints) {
      await expect(page.locator(`#sm .atom[data-el="${el.symbol}"]`)).toHaveCount(1);
    } else {
      await expect(page.locator('#sm .atom')).toHaveCount(0);
      await expectText(page, 'msgM', /Try hydrogen/);
    }
    expect(errors).toEqual([]);
  });
}
