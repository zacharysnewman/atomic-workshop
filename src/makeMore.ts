// "Make more" in the Molecule Builder: make extra copies of a found molecule from inventory atoms.
// The rules live in craft.ts.
import { $, type Ctx } from './app';
import { sub } from './chem';
import { maxMolecules, makeMolecules, recipeText } from './craft';
import { MOLECULES, MOLECULE_BY_ID, moleculeId } from './data';
import { createStepper } from './stepper';
import { sound } from './sound';

export interface MakeMore {
  show(): void;
}

export function initMakeMore(ctx: Ctx): MakeMore {
  const say = (text: string) => {
    $('msgMake').textContent = text;
  };
  let picked = '';

  const molecule = () => MOLECULE_BY_ID.get(picked);
  const name = () => molecule()!.name.toLowerCase();
  const count = createStepper({
    id: 'mcount',
    maxLabel: 'Make as many as your atoms allow',
    max: () => {
      const m = molecule();
      // With too few atoms, the count stays usable so Make can say what is missing.
      return m ? Math.max(1, maxMolecules(ctx.progress, m)) : 0;
    },
    say,
    fewest: 'You are already making 1, the fewest you can make. Tap + or Max to make more at once.',
    most: (max) => {
      const m = molecule()!;
      if (!maxMolecules(ctx.progress, m)) return makeMolecules(ctx.progress, m, 1).message; // Fails without changing anything.
      return `${max} is the most you can make right now: you have atoms for ${max} ${name()} molecule${max === 1 ? '' : 's'}. Build more atoms in the Atom Builder to make more.`;
    },
    onChange: () => show(),
  });

  function show(): void {
    const found = MOLECULES.filter((m) => ctx.progress.found.includes(moleculeId(m)));
    if (!found.some((m) => moleculeId(m) === picked)) picked = found.length ? moleculeId(found[found.length - 1]) : '';
    $('recipes').innerHTML = found
      .map((m) => {
        const id = moleculeId(m);
        return `<button id="pick-${id}" aria-pressed="${id === picked}" aria-label="${m.name}">${sub(m.formula)}</button>`;
      })
      .join('');
    for (const m of found) $(`pick-${moleculeId(m)}`).addEventListener('click', () => pick(moleculeId(m)));
    const m = molecule();
    const max = m ? maxMolecules(ctx.progress, m) : 0;
    count.sync();
    $('recipe').textContent = m
      ? `${m.name} uses ${recipeText(m)}. You have ${ctx.progress.molecules[picked] ?? 0}, and atoms for ${max} more.`
      : 'Build a molecule by hand once, then make more of it here.';
    $<HTMLButtonElement>('make').disabled = !m;
    $('make').textContent = m ? `Make ${count.value} ${m.name.toLowerCase()}` : 'Make';
  }

  function pick(id: string): void {
    picked = id;
    count.reset();
    say('');
    sound.play('toggle');
    show();
    document.getElementById(`pick-${id}`)?.focus({ preventScroll: true });
  }

  $('make').addEventListener('click', () => {
    const m = molecule();
    if (!m) return;
    const result = makeMolecules(ctx.progress, m, count.value);
    if (!result.ok) {
      sound.play('deny');
      say(result.message);
      return;
    }
    sound.play('molecule');
    ctx.save();
    ctx.refresh();
    say(result.message);
  });

  return { show };
}
