// The overlay shown when the player discovers a new element.
import { $ } from './app';
import type { ElementData } from './data';
import { ELEMENT_LOOK, PARTICLE_LOOK } from './look';

export interface Discovery {
  element: ElementData;
  neutrons: number;
  /** Elements discovered so far, including this one. */
  count: number;
  total: number;
}

const word = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function initCelebration(reducedMotion: boolean): (d: Discovery, onClose?: () => void) => void {
  const overlay = $('celebrate');
  const close = $<HTMLButtonElement>('celebrate-close');
  const confetti = $('confetti');
  const main = document.querySelector('main')!;
  let after: (() => void) | undefined;

  function hide(): void {
    if (overlay.hidden) return;
    overlay.hidden = true;
    main.inert = false;
    confetti.replaceChildren();
    document.body.classList.remove('locked');
    after?.();
    after = undefined;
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

  return (d, onClose) => {
    const { element, neutrons } = d;
    const look = ELEMENT_LOOK[element.symbol];
    $('c-name').textContent = element.name;
    $('c-sym').textContent = element.symbol;
    $('c-z').textContent = String(element.protons);
    const tile = $('c-tile');
    tile.style.background = look.fill;
    tile.style.color = look.ink;
    $('c-iso').textContent = `${element.name}-${element.protons + neutrons}: ${word(element.protons, 'proton')}, ${word(neutrons, 'neutron')} and ${word(element.protons, 'electron')}.`;
    $('c-count').textContent =
      d.count >= d.total ? `That's all ${d.total} elements in the workshop.` : `${d.count} of ${d.total} elements discovered.`;

    confetti.replaceChildren();
    if (!reducedMotion) {
      const colours = [PARTICLE_LOOK.p.color, PARTICLE_LOOK.n.color, PARTICLE_LOOK.e.color, look.fill, '#fff7e6'];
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
    after = onClose;
    main.inert = true;
    document.body.classList.add('locked');
    overlay.hidden = false;
    close.focus();
  };
}
