// "Make more" in the Molecule Builder: make extra copies of a found molecule from inventory atoms.
// The rules live in craft.ts.
import { $, type Ctx } from './app';
import { sub } from './chem';
import { maxMolecules, makeMolecules, recipeText } from './craft';
import { MOLECULES, MOLECULE_BY_ID, moleculeId } from './data';
import { holdRepeat } from './hold';
import { sound } from './sound';

export interface MakeMore {
  show(): void;
}

export function initMakeMore(ctx: Ctx): MakeMore {
  const say = (text: string) => {
    $('msgMake').textContent = text;
  };
  let picked = '';
  let count = 1;

  const molecule = () => MOLECULE_BY_ID.get(picked);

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
    count = Math.max(1, Math.min(count, Math.max(max, 1)));
    $('recipe').textContent = m
      ? `${m.name} uses ${recipeText(m)}. You have ${ctx.progress.molecules[picked] ?? 0}, and atoms for ${max} more.`
      : 'Molecules you build by hand show up here. Then you can make more of them from your atoms in one go.';
    $('mcount').textContent = String(count);
    for (const id of ['mcount-min', 'mcount-less', 'mcount-more', 'mcount-max', 'make']) $<HTMLButtonElement>(id).disabled = !m;
    $('make').textContent = m ? `Make ${count} ${m.name.toLowerCase()}` : 'Make';
  }

  function pick(id: string): void {
    picked = id;
    count = 1;
    say('');
    sound.play('toggle');
    show();
    document.getElementById(`pick-${id}`)?.focus({ preventScroll: true });
  }

  /** Changes the count, or says why it can't. Returns false when refused. */
  function stepCount(how: 'min' | 'less' | 'more' | 'max'): boolean {
    const m = molecule();
    if (!m) return false;
    const max = maxMolecules(ctx.progress, m);
    const down = how === 'min' || how === 'less';
    if (down ? count <= 1 : count >= max) {
      sound.play('deny');
      if (down) say('You are already making 1, the fewest you can make. Tap + or Max to make more at once.');
      else if (max === 0) say(makeMolecules(ctx.progress, m, 1).message); // Fails without changing anything, and says what is missing.
      else say(`${max} is the most you can make right now: you have atoms for ${max} ${m.name.toLowerCase()} molecule${max === 1 ? '' : 's'}. Build more atoms in the Atom Builder to make more.`);
      return false;
    }
    count = how === 'min' ? 1 : how === 'max' ? max : count + (down ? -1 : 1);
    if (how === 'less') sound.play('remove');
    else if (how === 'more') sound.play('tap', 1 + Math.min(count, 20) * 0.03);
    else sound.play('toggle');
    show();
    return true;
  }
  holdRepeat($<HTMLButtonElement>('mcount-less'), () => stepCount('less'));
  holdRepeat($<HTMLButtonElement>('mcount-more'), () => stepCount('more'));
  $('mcount-min').addEventListener('click', () => stepCount('min'));
  $('mcount-max').addEventListener('click', () => stepCount('max'));

  $('make').addEventListener('click', () => {
    const m = molecule();
    if (!m) return;
    const result = makeMolecules(ctx.progress, m, count);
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
