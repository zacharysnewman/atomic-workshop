// Buttons that act once on a tap and keep acting while held, such as + and − steppers.

/** Tap to act once; hold to keep acting while the action succeeds. */
export function holdRepeat(b: HTMLButtonElement, act: () => boolean): void {
  let timer = 0;
  let held = false;
  const stop = () => clearTimeout(timer);
  b.addEventListener('pointerdown', () => {
    held = false;
    stop();
    const repeat = () => {
      held = true;
      if (act()) timer = window.setTimeout(repeat, 120);
    };
    timer = window.setTimeout(repeat, 450);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  b.addEventListener('click', () => {
    stop();
    if (held) held = false;
    else act();
  });
}
