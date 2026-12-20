// Crafts and collects every element through the interface, one test per element.
// The first 20 are built by pressing every button. Heavier atoms need hundreds of presses, so their
// particles start on the bench, and the test checks the rest of the journey.
import { expect, test } from '@playwright/test';
import elements from '../../data/elements.json' with { type: 'json' };
import { closeCelebration, expectText, open, press } from './helpers';

for (const el of elements.elements) {
  test(`craft and collect ${el.name} (${el.symbol})`, async ({ page }) => {
    const p = el.protons;
    const n = el.commonNeutrons;
    const byHand = p <= 20;
    const errors = await open(page, byHand ? { particles: { p, n, e: p } } : { bench: { p, n, e: p } });
    await press(page, 'tabA');
    await expect(page.locator(`#get-${el.symbol}`)).toHaveClass(/off/);

    if (byHand) {
      await press(page, 'more-p', p);
      await press(page, 'more-n', n);
      await press(page, 'more-e', p);
    }
    // The element stays a mystery until it is crafted.
    await expect(page.locator('#sym')).toHaveText('?');
    await expect(page.locator('#nam')).toHaveText(`Element ${p}`);
    await expectText(page, 'facts', `Mass number ${p + n}`);
    if (el.stableNeutrons.length) await expectText(page, 'msgA', 'This atom holds together');
    else await expectText(page, 'msgA', 'this one lasts longest. It is radioactive');
    await expect(page.locator('#sa')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('#viewA')).not.toContainText(el.name);

    // Every particle is now on the bench, so adding one more says where to get more.
    await press(page, 'more-e');
    await expectText(page, 'msgA', 'Particle Collector');

    await press(page, 'collect');
    await expectText(page, 'c-count', `1 of ${elements.elements.length} elements discovered`);
    await closeCelebration(page, el.name);
    await expect(page.locator('#again')).toBeFocused();
    await expectText(page, 'msgA', `${el.name} is in your inventory`);
    await expect(page.locator('#sym')).toHaveText('?');
    await expect(page.locator(`#get-${el.symbol}`)).not.toHaveClass(/off/);
    await expect(page.locator(`#qty-${el.symbol}`)).toHaveText('×1');
    for (const k of ['p', 'n', 'e']) await expect(page.locator(`#have-${k}`)).toHaveText('0');

    // It can be built again at once, given enough particles.
    await expect(page.locator('#again')).toHaveText(`Build another ${el.name.toLowerCase()}`);
    await press(page, 'again');
    await expectText(page, 'msgA', 'short of building that again');

    // Unlocked atoms go to the Molecule Builder, or explain why they can't.
    await press(page, 'tabI');
    await press(page, `get-${el.symbol}`);
    if (el.connectionPoints) {
      await expect(page.locator(`#sm .atom[data-el="${el.symbol}"]`)).toHaveCount(1);
      // Placing it used the only one.
      await expect(page.locator(`#qty-${el.symbol}`)).toHaveText('×0');
    } else {
      await expect(page.locator('#sm .atom')).toHaveCount(0);
      await expectText(page, 'msgM', /Try one of the other atoms/);
    }
    expect(errors).toEqual([]);
  });
}
