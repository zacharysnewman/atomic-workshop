// Everything the screens say, from data/text.json (shared with the app).
// t('molecule.full', { max: 12 }) fills in {max}. A missing key throws, so a typo shows up in tests.
import textFile from '../data/text.json' with { type: 'json' };

type Tree = { [key: string]: string | string[] | Tree };
const TEXT = textFile as unknown as Tree;

function find(key: string): unknown {
  let node: unknown = TEXT;
  for (const part of key.split('.')) node = (node as Tree | undefined)?.[part];
  if (node === undefined) throw new Error(`No text for "${key}" in data/text.json`);
  return node;
}

/** The text for a key, with {name} placeholders filled from vars. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  const s = find(key);
  if (typeof s !== 'string') throw new Error(`"${key}" in data/text.json is not a single text`);
  return s.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** A list of texts, such as the bond order words. */
export const list = (key: string): string[] => find(key) as string[];

/** "one connection point", "two connection points", "5 connection points". */
export function counted(n: number, word: string): string {
  const numbers = list('numbers');
  return `${n > 0 && n < numbers.length ? numbers[n] : n} ${word}${n === 1 ? '' : 's'}`;
}

/** Fills the page's fixed text: data-text sets the text, data-aria the label and data-title the tooltip. */
export function applyText(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-text]')) el.textContent = t(el.dataset.text!);
  for (const el of root.querySelectorAll<HTMLElement>('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria!));
  for (const el of root.querySelectorAll<HTMLElement>('[data-title]')) el.title = t(el.dataset.title!);
}
