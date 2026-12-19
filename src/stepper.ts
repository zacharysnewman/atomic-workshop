// The "How many" count control: Min, −, the count, + and Max. One system used wherever the player picks a quantity.
// Each use passes data (an id, how to find the maximum, what to say at either end); this module does the rest.
import { $ } from './app';
import { holdRepeat } from './hold';
import { feel } from './feel';
import { t } from './text';

export type StepHow = 'min' | 'less' | 'more' | 'max';

/** The count after a step, or which end refused it. Pure, so it can be unit tested. */
export function nextCount(count: number, max: number, how: StepHow): { count: number } | { refused: 'fewest' | 'most' } {
  const down = how === 'min' || how === 'less';
  if (down ? count <= 1 : count >= max) return { refused: down ? 'fewest' : 'most' };
  return { count: how === 'min' ? 1 : how === 'max' ? max : count + (down ? -1 : 1) };
}

export interface StepperOptions {
  /** Prefix for element ids: the container is `${id}-box`, the number `${id}`, the buttons `${id}-min` and so on. */
  id: string;
  /** Read aloud for the Max button, such as "Make as many as your particles allow". */
  maxLabel: string;
  /** The most that can be made now. 0 disables the control. */
  max(): number;
  /** Says why the count can't go lower or higher, and what to try. */
  say(text: string): void;
  fewest: string;
  most(max: number): string;
  /** Called after the count changes. */
  onChange(): void;
}

export interface Stepper {
  readonly value: number;
  /** Keeps the count within 1 and the maximum, and redraws it. Call when the maximum may have changed. */
  sync(): void;
  reset(): void;
}

export function createStepper(o: StepperOptions): Stepper {
  const box = $(`${o.id}-box`);
  box.setAttribute('role', 'group');
  box.setAttribute('aria-labelledby', `${o.id}-label`);
  box.innerHTML =
    `<span id="${o.id}-label">${t('count.label')}</span>` +
    `<button id="${o.id}-min" aria-label="${t('count.fewestLabel')}">${t('count.min')}</button>` +
    `<button id="${o.id}-less" aria-label="${t('count.lessLabel')}">−</button>` +
    `<output id="${o.id}" aria-live="polite">1</output>` +
    `<button id="${o.id}-more" aria-label="${t('count.moreLabel')}">+</button>` +
    `<button id="${o.id}-max" aria-label="${o.maxLabel}">${t('count.max')}</button>`;
  let count = 1;

  function sync(): void {
    const max = o.max();
    count = Math.max(1, Math.min(count, max));
    $(o.id).textContent = String(count);
    for (const how of ['min', 'less', 'more', 'max']) $<HTMLButtonElement>(`${o.id}-${how}`).disabled = !max;
  }

  function step(how: StepHow): boolean {
    const max = o.max();
    if (!max) return false;
    const next = nextCount(count, max, how);
    if ('refused' in next) {
      feel('deny');
      o.say(next.refused === 'fewest' ? o.fewest : o.most(max));
      return false;
    }
    count = next.count;
    if (how === 'less') feel('remove');
    else if (how === 'more') feel('tap', { pitch: 1 + Math.min(count, 20) * 0.03 });
    else feel('toggle');
    sync();
    o.onChange();
    return true;
  }

  holdRepeat($<HTMLButtonElement>(`${o.id}-less`), () => step('less'));
  holdRepeat($<HTMLButtonElement>(`${o.id}-more`), () => step('more'));
  $(`${o.id}-min`).addEventListener('click', () => step('min'));
  $(`${o.id}-max`).addEventListener('click', () => step('max'));

  return {
    get value() {
      return count;
    },
    sync,
    reset() {
      count = 1;
      sync();
    },
  };
}
