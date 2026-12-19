// Fit text: shrinks one-line labels until they fit their box, so wide fonts (pixel themes, long names)
// never spill off a button. Which elements are fitted is data: add a selector to FIT to cover more.
// Fitted elements stay on one line and centred (see ".fit" rules in styles.css).

/** One-line labels that must stay inside their box. Inline ones are made blocks, since only boxes have a width to fit. */
export const FIT: readonly string[] = [
  '.tabs button',
  '.chip small',
  '.bin strong',
  '.bin output',
  '.count button',
  '.count output',
  '.row button',
  '.go',
  '.recipes button',
  '.slot.el small',
  '.slot small',
  '.tile b',
  '.tile span',
  '.ctile b',
  '.theme b',
  '#undo',
  '#remove',
  '#clear',
  'footer button',
];
const SELECTOR = FIT.join(', ');
/** Never shrink below this, in pixels. */
const SMALLEST = 8;

/** Shrinks one element's text until it fits its width, or reaches the smallest size. */
export function fit(el: HTMLElement): void {
  el.classList.add('fit');
  if (getComputedStyle(el).display === 'inline') el.classList.add('fit-block');
  el.style.fontSize = '';
  if (!el.clientWidth) return;
  let size = parseFloat(getComputedStyle(el).fontSize);
  for (let i = 0; i < 24 && el.scrollWidth > el.clientWidth + 0.5 && size > SMALLEST; i++) {
    size = Math.max(SMALLEST, size * 0.92);
    el.style.fontSize = `${size.toFixed(1)}px`;
  }
}

/** Fits every matching element inside root. */
export function fitAll(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>(SELECTOR).forEach(fit);
}

/** Keeps text fitted as the page changes: on resize, font loading and whenever text or markup changes. */
/** Returns a function that fits everything again, for changes the observers cannot see (a new theme). */
export function initFit(root: HTMLElement): () => void {
  let all = false;
  const pending = new Set<HTMLElement>();
  let queued = false;
  const run = () => {
    queued = false;
    if (all) fitAll(root);
    else pending.forEach((el) => el.isConnected && fit(el));
    all = false;
    pending.clear();
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(run);
    }
  };
  const everything = () => {
    all = true;
    queue();
  };
  new MutationObserver((records) => {
    for (const r of records) {
      const node = r.target instanceof HTMLElement ? r.target : r.target.parentElement;
      if (!node) continue;
      // New markup can hold many labels; changed text only affects the label around it.
      if (r.type === 'childList' && r.addedNodes.length && node.querySelector(SELECTOR)) {
        node.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => pending.add(el));
      }
      const label = node.closest<HTMLElement>(SELECTOR);
      if (label) pending.add(label);
    }
    if (pending.size) queue();
  }).observe(root, { subtree: true, childList: true, characterData: true });
  new ResizeObserver(everything).observe(root);
  document.fonts?.addEventListener?.('loadingdone', everything);
  // Hidden tabs and overlays measure 0 wide, so fit everything again when one opens.
  const opens = new MutationObserver(everything);
  root.querySelectorAll('.view, .celebrate, .viewer').forEach((el) => opens.observe(el, { attributes: true, attributeFilter: ['hidden'] }));
  everything();
  return everything;
}
