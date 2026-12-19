// The celebration overlay, used when the player discovers an element or completes a level.
// Celebrations queue, so two at once are shown one after the other.
import { $ } from './app';
import { sub } from './chem';
import type { ElementData, MoleculeData } from './data';
import { ELEMENT_LOOK, PARTICLE_LOOK } from './look';
import { sound, type Sfx } from './sound';

export interface Celebration {
  kicker: string;
  title: string;
  tile: { big: string; small: string; fill: string; ink: string };
  lines: [string, string];
  button: string;
  sfx: Sfx;
  onClose?: () => void;
}

const word = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function discovery(element: ElementData, neutrons: number, count: number, total: number, onClose?: () => void): Celebration {
  const look = ELEMENT_LOOK[element.symbol];
  return {
    kicker: 'You discovered a new Atomic Element',
    title: element.name,
    tile: { big: element.symbol, small: String(element.protons), fill: look.fill, ink: look.ink },
    lines: [
      `${element.name}-${element.protons + neutrons}: ${word(element.protons, 'proton')}, ${word(neutrons, 'neutron')} and ${word(element.protons, 'electron')}.`,
      count >= total ? `That's all ${total} elements in the workshop.` : `${count} of ${total} elements discovered.`,
    ],
    button: 'Continue',
    sfx: 'discover',
    onClose,
  };
}

/** The celebration for a molecule built for the first time. */
export function moleculeDiscovery(m: MoleculeData, count: number, total: number, onClose?: () => void): Celebration {
  return {
    kicker: 'You discovered a new Molecule',
    title: m.name,
    tile: { big: sub(m.formula), small: '', fill: '#17a09a', ink: '#fff' },
    lines: [m.fact, count >= total ? `That's all ${total} molecules in the workshop.` : `${count} of ${total} molecules discovered.`],
    button: 'Continue',
    sfx: 'discover',
    onClose,
  };
}

export type Celebrate = (c: Celebration) => void;

export function initCelebration(reducedMotion: boolean): Celebrate {
  const overlay = $('celebrate');
  const close = $<HTMLButtonElement>('celebrate-close');
  const confetti = $('confetti');
  const main = document.querySelector('main')!;
  const queue: Celebration[] = [];
  let current: Celebration | null = null;

  function hide(): void {
    if (!current) return;
    const done = current;
    current = null;
    overlay.hidden = true;
    main.inert = false;
    confetti.replaceChildren();
    document.body.classList.remove('locked');
    done.onClose?.();
    if (queue.length) show(queue.shift()!);
  }

  close.addEventListener('click', hide);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) hide();
  });
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
    // The button is the only control, so keep focus on it.
    if (e.key === 'Tab') {
      e.preventDefault();
      close.focus();
    }
  });

  function show(c: Celebration): void {
    current = c;
    $('celebrate-title').textContent = c.kicker;
    $('c-name').textContent = c.title;
    $('c-sym').textContent = c.tile.big;
    $('c-z').textContent = c.tile.small;
    const tile = $('c-tile');
    tile.classList.toggle('wide', c.tile.big.length > 2);
    tile.style.background = c.tile.fill;
    tile.style.color = c.tile.ink;
    $('c-iso').textContent = c.lines[0];
    $('c-count').textContent = c.lines[1];
    close.textContent = c.button;

    confetti.replaceChildren();
    if (!reducedMotion) {
      const colours = [PARTICLE_LOOK.p.color, PARTICLE_LOOK.n.color, PARTICLE_LOOK.e.color, c.tile.fill, '#fff7e6'];
      for (let i = 0; i < 48; i++) {
        const bit = document.createElement('span');
        const angle = (i / 48) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 120 + Math.random() * 180;
        bit.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
        bit.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
        bit.style.setProperty('--s', `${6 + Math.random() * 10}px`);
        bit.style.setProperty('--c', colours[i % colours.length]);
        bit.style.setProperty('--d', `${Math.random() * 0.25 + (i % 2) * 0.35}s`);
        confetti.append(bit);
      }
    }
    sound.play(c.sfx);
    main.inert = true;
    document.body.classList.add('locked');
    overlay.hidden = false;
    close.focus();
  }

  return (c) => {
    if (current) queue.push(c);
    else show(c);
  };
}
