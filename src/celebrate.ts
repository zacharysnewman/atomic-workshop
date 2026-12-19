// The celebration overlay, used when the player discovers an element or completes a level.
// Celebrations queue, so two at once are shown one after the other.
import { $ } from './app';
import { sub } from './chem';
import type { ElementData, MoleculeData } from './data';
import { elementLook } from './theme';
import { type Sfx } from './sound';
import { feel } from './feel';
import { t } from './text';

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
  const look = elementLook(element.symbol);
  return {
    kicker: t('celebrate.element'),
    title: element.name,
    tile: { big: element.symbol, small: String(element.protons), fill: look.fill, ink: look.ink },
    lines: [
      t('celebrate.isotope', {
        name: element.name,
        mass: element.protons + neutrons,
        protons: word(element.protons, 'proton'),
        neutrons: word(neutrons, 'neutron'),
        electrons: word(element.protons, 'electron'),
      }),
      count >= total ? t('celebrate.allElements', { total }) : t('celebrate.elementsFound', { count, total }),
    ],
    button: t('celebrate.continue'),
    sfx: 'discover',
    onClose,
  };
}

/** The celebration for a molecule built for the first time. */
export function moleculeDiscovery(m: MoleculeData, count: number, total: number, onClose?: () => void): Celebration {
  return {
    kicker: t('celebrate.molecule'),
    title: m.name,
    tile: { big: sub(m.formula), small: '', fill: 'var(--glow)', ink: 'var(--ink)' },
    lines: [m.fact, count >= total ? t('celebrate.allMolecules', { total }) : t('celebrate.moleculesFound', { count, total })],
    button: t('celebrate.continue'),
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
      const colours = ['var(--pp)', 'var(--pn)', 'var(--pe)', 'var(--sun)', 'var(--card)'];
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
    feel(c.sfx);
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
