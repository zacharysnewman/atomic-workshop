// Builds every starter molecule through the interface, one test per molecule.
import { expect, test } from '@playwright/test';
import { parseSmiles } from '../../src/chem';
import { ELEMENTS, MOLECULES } from '../../src/data';
import { closeCelebration, expectText, NEW_MOLECULE, open, placedAtoms, press, stocked, tapAtom, reload } from './helpers';

const all = ELEMENTS.map((e) => e.symbol);

for (const m of MOLECULES) {
  test(`build ${m.name}`, async ({ page }) => {
    const errors = await open(page, stocked(all));
    await press(page, 'tabM');
    const g = parseSmiles(m.smiles);
    for (const s of g.atoms) await press(page, `add-${s}`);
    const ids = await placedAtoms(page);
    expect(ids).toHaveLength(g.atoms.length);
    // Joining the same pair again raises the bond order.
    for (const b of g.bonds) {
      for (let o = 0; o < b.o; o++) {
        await tapAtom(page, ids[b.a]);
        await tapAtom(page, ids[b.b]);
      }
    }
    // A finished molecule waits to be collected, and stays unnamed until then.
    await expectText(page, 'msgM', 'Collect it to discover which one it is');
    await expect(page.locator('#viewM')).not.toContainText(m.name);
    await press(page, 'collectM');
    await expectText(page, 'win', m.name);
    // A first collect is a discovery.
    await expectText(page, 'c-count', `1 of ${MOLECULES.length} molecules discovered`);
    await closeCelebration(page, m.name, NEW_MOLECULE);
    await expect(page.locator('#mols')).toContainText(m.name);
    await expect(page.locator(`#mqty-${m.name.toLowerCase().replace(/\s+/g, '-')}`)).toHaveText('×1');
    // Its atoms were used up.
    for (const s of new Set(g.atoms)) {
      await expect(page.locator(`#qty-${s}`)).toHaveText(`×${10 - g.atoms.filter((x) => x === s).length}`);
    }
    expect(errors).toEqual([]);
  });
}

test('ethanol and dimethyl ether are different molecules', async ({ page }) => {
  await open(page, { ...stocked(all), found: ['ethanol'], molecules: { ethanol: 1 } });
  await press(page, 'tabM');
  const g = parseSmiles('COC');
  for (const s of g.atoms) await press(page, `add-${s}`);
  const ids = await placedAtoms(page);
  for (const b of g.bonds) {
    await tapAtom(page, ids[b.a]);
    await tapAtom(page, ids[b.b]);
  }
  await press(page, 'collectM');
  await expectText(page, 'win', 'Dimethyl ether');
  await expectText(page, 'c-count', `2 of ${MOLECULES.length} molecules discovered`);
  await closeCelebration(page, 'Dimethyl ether', NEW_MOLECULE);
});

test('failed joins say which atom and why', async ({ page }) => {
  await open(page, stocked(all));
  await press(page, 'tabM');
  await press(page, 'add-H');
  await press(page, 'add-H');
  await press(page, 'add-H');
  const [a, b, c] = await placedAtoms(page);
  await tapAtom(page, a);
  await tapAtom(page, b);
  await press(page, 'collectM');
  await expectText(page, 'win', 'Hydrogen');
  await closeCelebration(page, 'Hydrogen', NEW_MOLECULE);
  await tapAtom(page, c);
  await tapAtom(page, a);
  await expectText(page, 'msgM', 'That hydrogen is finished and in your inventory');

  await press(page, 'clear');
  await press(page, 'add-O');
  await press(page, 'add-O');
  await press(page, 'add-O');
  const [x, y, z] = await placedAtoms(page);
  await tapAtom(page, x);
  await tapAtom(page, y);
  await expectText(page, 'msgM', 'make it double');
  await tapAtom(page, y);
  await tapAtom(page, z);
  await tapAtom(page, z);
  await tapAtom(page, x);
  await expectText(page, 'msgM', "isn't one of the molecules");

  await press(page, 'tabI');
  await press(page, 'get-Na');
  await expectText(page, 'msgM', 'Sodium is a metal');
});

test('atoms come from the inventory and go back when unused', async ({ page }) => {
  const errors = await open(page, { own: ['H', 'O'], atoms: { H: 2, O: 2 } });
  await press(page, 'tabM');
  await press(page, 'add-H');
  await press(page, 'add-H');
  await expect(page.locator('#qty-H')).toHaveText('×0');
  await press(page, 'add-H');
  await expectText(page, 'msgM', 'You have no hydrogen atoms left. Build more in the Atom Builder');

  // Undo and remove give atoms back.
  await press(page, 'undo');
  await expect(page.locator('#qty-H')).toHaveText('×1');
  await press(page, 'add-O');
  const [h, o] = await placedAtoms(page);
  await tapAtom(page, o);
  await press(page, 'remove');
  await expectText(page, 'msgM', 'Oxygen is back in your inventory');
  await expect(page.locator('#qty-O')).toHaveText('×2');

  // A reload gives back atoms left on the workspace.
  expect(h).toBeTruthy();
  await reload(page);
  await expect(page.locator('#qty-H')).toHaveText('×2');
  await expect(page.locator('#sm .atom')).toHaveCount(0);

  // Two oxygens make oxygen gas. Tapping a bond between atoms with free points makes it double.
  await press(page, 'tabM');
  await press(page, 'add-O');
  await press(page, 'add-O');
  await page.waitForTimeout(800);
  const [x, y] = await placedAtoms(page);
  await tapAtom(page, x);
  await tapAtom(page, y);
  await page.waitForTimeout(600);
  const centre = async (id: string) => {
    const b = (await page.locator(`#${id} .ball .body`).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  const [x1, y1] = await centre(x);
  const [x2, y2] = await centre(y);
  await page.locator('#sm').scrollIntoViewIfNeeded();
  const [a1, b1] = await centre(x);
  const [a2, b2] = await centre(y);
  expect(x1 + y1 + x2 + y2).toBeTruthy();
  await page.mouse.click((a1 + a2) / 2, (b1 + b2) / 2);
  await press(page, 'collectM');
  await expectText(page, 'win', 'Oxygen');
  await closeCelebration(page, 'Oxygen', NEW_MOLECULE);
  await expect(page.locator('#mqty-oxygen')).toHaveText('×1');
  await expect(page.locator('#qty-O')).toHaveText('×0');
  // Finished molecules stay in view, and go when the next atom is placed.
  await press(page, 'add-H');
  await expect(page.locator('#sm .atom')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a second molecule adds to the count', async ({ page }) => {
  await open(page, stocked(['H'], 4));
  await press(page, 'tabM');
  for (const n of [1, 2]) {
    await press(page, 'add-H');
    await press(page, 'add-H');
    const ids = (await placedAtoms(page)).slice(-2);
    await tapAtom(page, ids[0]);
    await tapAtom(page, ids[1]);
    await press(page, 'collectM');
    await expect(page.locator('#mqty-hydrogen')).toHaveText(`×${n}`);
    // Only the first one is a discovery.
    if (n === 1) await closeCelebration(page, 'Hydrogen', NEW_MOLECULE);
    else await expect(page.locator('#celebrate')).toBeHidden();
  }
  await expectText(page, 'win', 'Hydrogen is in your inventory. You now have 2.');
});
