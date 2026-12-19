// Buttons that act once on a tap and keep acting while held, such as + and − steppers.

/** The pause before repeating starts, and the repeat speed: it starts slow and speeds up for big counts. */
export const HOLD = { delay: 450, first: 120, fastest: 35, speedUp: 0.93 } as const;

/** Tap to act once; hold to keep acting, faster and faster, while the action returns true. */
export function holdRepeat(b: HTMLButtonElement, act: () => boolean): void {
  let timer = 0;
  let held = false;
  const stop = () => clearTimeout(timer);
  b.addEventListener('pointerdown', () => {
    held = false;
    stop();
    let every: number = HOLD.first;
    const repeat = () => {
      held = true;
      if (act()) timer = window.setTimeout(repeat, every);
      every = Math.max(HOLD.fastest, every * HOLD.speedUp);
    };
    timer = window.setTimeout(repeat, HOLD.delay);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  b.addEventListener('click', () => {
    stop();
    if (held) held = false;
    else act();
  });
}
