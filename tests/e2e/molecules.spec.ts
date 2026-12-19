// Builds every starter molecule through the interface, one test per molecule.
import { expect, test } from '@playwright/test';
import { parseSmiles } from '../../src/chem';
import { ELEMENTS, MOLECULES } from '../../src/data';
import { expectText, open, placedAtoms, press, tapAtom } from './helpers';

const all = ELEMENTS.map((e) => e.symbol);

for (const m of MOLECULES) {
  test(`build ${m.name}`, async ({ page }) => {
    const errors = await open(page, { own: all });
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
    await expectText(page, 'win', m.name);
    await expect(page.locator('#mols')).toContainText(m.name);
    expect(errors).toEqual([]);
  });
}

test('ethanol and dimethyl ether are different molecules', async ({ page }) => {
  await open(page, { own: all, found: ['ethanol'] });
  await press(page, 'tabM');
  const g = parseSmiles('COC');
  for (const s of g.atoms) await press(page, `add-${s}`);
  const ids = await placedAtoms(page);
  for (const b of g.bonds) {
    await tapAtom(page, ids[b.a]);
    await tapAtom(page, ids[b.b]);
  }
  await expectText(page, 'win', 'Dimethyl ether');
  await expectText(page, 'msgM', 'New molecule');
});

test('failed joins say which atom and why', async ({ page }) => {
  await open(page, { own: all });
  await press(page, 'tabM');
  await press(page, 'add-H');
  await press(page, 'add-H');
  await press(page, 'add-H');
  const [a, b, c] = await placedAtoms(page);
  await tapAtom(page, a);
  await tapAtom(page, b);
  await expectText(page, 'win', 'Hydrogen');
  await tapAtom(page, c);
  await tapAtom(page, a);
  await expectText(page, 'msgM', 'Hydrogen has one connection point, and it is already used');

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

  await press(page, 'get-Na');
  await expectText(page, 'msgM', 'Sodium is a metal');
});
