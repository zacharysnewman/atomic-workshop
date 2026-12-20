import './styles.css';
import { $, type Ctx, type Tab } from './app';
import { initAtomBuilder } from './atomBuilder';
import { PARTICLES } from './collector/game';
import { initCollector } from './collector/view';
import { initFishing } from './fishing/view';
import { sub } from './chem';
import { BY_SYMBOL, ELEMENTS, MOLECULES, moleculeId } from './data';
import { PARTICLE_LOOK } from './look';
import { PARTICLE_VAR, THEMES, applyTheme, elementLook, loadTheme, onTheme, theme } from './theme';
import { initCelebration } from './celebrate';
import { LEVELS, currentLevel, levelsComplete, nextGoal } from './levels';
import { initFit } from './fit';
import { initMoleculeBuilder } from './moleculeBuilder';
import { initViewer } from './viewer';
import { initSoundToggle } from './sound';
import { freshProgress, loadProgress, saveProgress } from './store';
import { bump, feel, feelState, FEEL_SETTINGS, initFeel, setFeel } from './feel';
import { applyText, t } from './text';

const TABS: Tab[] = ['C', 'F', 'A', 'M', 'I'];

// The page's fixed text, from data/text.json.
applyText();
$<HTMLAnchorElement>('credit-link').href = t('collection.creditUrl');

// Apply the saved theme before anything is drawn.
applyTheme(loadTheme(), false);
// Feel settings and the spark layer, before any action can play feedback.
initFeel();

const ctx: Ctx = {
  progress: loadProgress(),
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  tab: 'C',
  save: () => saveProgress(ctx.progress),
  refresh: () => {
    shelf();
    quest();
    // After the current action, so an element discovery shows before a level celebration.
    queueMicrotask(checkLevels);
  },
  showTab: (t) => showTab(t),
  celebrate: initCelebration(matchMedia('(prefers-reduced-motion: reduce)').matches),
  openViewer: initViewer(matchMedia('(prefers-reduced-motion: reduce)').matches),
};

const collector = initCollector(ctx);
const fishing = initFishing(ctx);
const atomBuilder = initAtomBuilder(ctx);
const molecules = initMoleculeBuilder(ctx);

let shownLevel = -1;

/** Draws the level panel: the level, its goals and the next thing to do. */
function quest(): void {
  const p = ctx.progress;
  const level = currentLevel(p);
  if (!level) {
    $('levelTitle').textContent = t('level.freePlay');
    $('levelCount').textContent = `${p.own.length}/${ELEMENTS.length} · ${p.found.length}/${MOLECULES.length}`;
    $('levelIntro').textContent = t('level.freePlayIntro');
    $('levelGoals').innerHTML = '';
    $('quest').innerHTML =
      p.own.length >= ELEMENTS.length && p.found.length >= MOLECULES.length
        ? `<b>${t('level.allDone')}</b> ${t('level.allDoneText', { elements: ELEMENTS.length, molecules: MOLECULES.length })}`
        : `<b>${t('level.freePlay')}:</b> ${t('level.freePlayText', { own: p.own.length, elements: ELEMENTS.length, found: p.found.length, molecules: MOLECULES.length })}`;
    return;
  }
  const doneCount = level.goals.filter((g) => g.done(p)).length;
  $('levelTitle').textContent = t('level.title', { number: level.number, total: LEVELS.length, title: level.title });
  $('levelCount').textContent = `${doneCount}/${level.goals.length}`;
  $('levelIntro').textContent = level.intro;
  $('levelGoals').innerHTML = level.goals
    .map((g) => {
      const done = g.done(p);
      return `<li class="${done ? 'done' : ''}"><span aria-hidden="true">${done ? '✓' : '○'}</span>${g.label(p)}<span class="sr">${done ? t('level.done') : ''}</span></li>`;
    })
    .join('');
  const goal = nextGoal(level, p)!;
  $('quest').innerHTML = `<b>${t('level.next')}</b> ${goal.hint(p)}`;
  // Open the panel when a new level starts, so its explanation is read. On load, open it only if the level is untouched.
  if (shownLevel !== level.number) {
    setExpanded(shownLevel !== -1 || doneCount === 0);
    shownLevel = level.number;
  }
}

function setExpanded(open: boolean): void {
  $('levelToggle').setAttribute('aria-expanded', String(open));
  $('levelBody').hidden = !open;
}

/** Celebrates each newly completed level, in order. */
function checkLevels(): void {
  const p = ctx.progress;
  const complete = levelsComplete(p);
  while (p.levelsShown < complete) {
    const level = LEVELS[p.levelsShown];
    p.levelsShown++;
    const next = LEVELS[p.levelsShown];
    ctx.celebrate({
      kicker: t('level.complete', { number: level.number }),
      title: level.title,
      tile: { big: String(level.number), small: t('level.tileSmall'), fill: 'var(--go)', ink: 'var(--go-ink)' },
      lines: [level.learned, next ? t('level.nextLevel', { number: next.number, title: next.title.toLowerCase() }) : t('level.lastLevel')],
      button: next ? t('level.nextButton') : t('level.keepPlaying'),
      sfx: 'level',
    });
  }
  ctx.save();
}

function craftHint(symbol: string): string {
  const el = BY_SYMBOL.get(symbol)!;
  const p = el.protons;
  const start = ctx.progress.own.includes(symbol) ? t('atom.craftHintKnown', { name: el.name.toLowerCase() }) : t('atom.craftHintNew', { protons: p });
  return t('atom.craftHint', { start, protons: p, s: p > 1 ? 's' : '', more: p > 1 ? t('atom.craftHintMore') : '' });
}

function shelf(): void {
  const { own, found, particles, atoms, molecules: made } = ctx.progress;
  const keep = document.activeElement?.id;
  // Always on screen at the top, so counts can be read without scrolling. Nothing here needs a tap.
  const total = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);
  const chip = (id: string, n: number, label: string, mark: string) =>
    `<span class="chip"><span>${mark}<b id="${id}">${n}</b></span><small>${label}</small></span>`;
  const before = new Map([...document.querySelectorAll<HTMLElement>('#parts b')].map((b) => [b.id, Number(b.textContent)]));
  $('parts').innerHTML =
    PARTICLES.map((k) => {
      const l = PARTICLE_LOOK[k];
      return chip(`have-${k}`, particles[k], l.name.toLowerCase(), `<span class="dot" style="background:var(${PARTICLE_VAR[k]})" aria-hidden="true"></span>`);
    }).join('') +
    chip('have-atoms', total(atoms), t('app.atoms'), '<span class="dot ring" aria-hidden="true"></span>') +
    chip('have-mols', total(made), t('app.molecules'), '<span class="dot ring double" aria-hidden="true"></span>');
  // Counts that went up bump, so the player sees where things went.
  for (const b of document.querySelectorAll<HTMLElement>('#parts b')) if (Number(b.textContent) > (before.get(b.id) ?? Infinity)) bump(b.closest('.chip'));
  $('atoms').innerHTML = ELEMENTS.map((e) => {
    const on = own.includes(e.symbol);
    const k = elementLook(e.symbol);
    const n = atoms[e.symbol] ?? 0;
    return `<button class="slot el${on ? '' : ' off'}${on && !n ? ' empty' : ''}" id="get-${e.symbol}" aria-label="${on ? t('collection.atomLabel', { name: e.name, count: n }) : t('collection.atomUnknown', { protons: e.protons })}"><i style="${on ? `background:${k.fill};color:${k.ink}` : 'border:2px dashed'}">${on ? e.symbol : e.protons}</i>${on ? `<em class="qty" id="qty-${e.symbol}">×${n}</em>` : ''}${on ? `<small>${e.name}</small>` : ''}</button>`;
  }).join('');
  $('mols').innerHTML = MOLECULES.map((m) => {
    const id = moleculeId(m);
    const on = found.includes(id);
    const n = made[id] ?? 0;
    return on
      ? `<button class="slot" id="mol-${id}" aria-label="${t('collection.moleculeLabel', { name: m.name, count: n })}"><span><b>${sub(m.formula)} <em class="qty" id="mqty-${id}">×${n}</em></b><small>${m.name}</small></span></button>`
      : `<div class="slot off" id="mol-${id}"><span><b>?</b><small>${t('collection.notFound')}</small></span></div>`;
  }).join('');
  const bonding = ELEMENTS.filter((e) => e.connectionPoints && own.includes(e.symbol));
  $('palette').innerHTML = bonding.length
    ? bonding
        .map((e) => {
          const k = elementLook(e.symbol);
          const n = atoms[e.symbol] ?? 0;
          return `<button id="add-${e.symbol}" class="${n ? '' : 'empty'}" style="background:${k.fill};color:${k.ink}" aria-label="${t('collection.addLabel', { name: e.name.toLowerCase(), count: n })}">${e.symbol}<em class="qty">${n}</em></button>`;
        })
        .join('')
    : '';
  for (const m of MOLECULES) {
    const id = moleculeId(m);
    if (!found.includes(id)) continue;
    $(`mol-${id}`).addEventListener('click', () => ctx.openViewer(m, () => document.getElementById(`mol-${id}`)?.focus({ preventScroll: true })));
  }
  for (const e of bonding) $(`add-${e.symbol}`).addEventListener('click', () => molecules.addAtom(e.symbol));
  for (const e of ELEMENTS) {
    $(`get-${e.symbol}`).addEventListener('click', () => {
      if (!ctx.progress.own.includes(e.symbol) || !(ctx.progress.atoms[e.symbol] ?? 0)) {
        showTab('A');
        atomBuilder.say(craftHint(e.symbol));
        return;
      }
      if (ctx.tab !== 'M') showTab('M');
      molecules.addAtom(e.symbol);
      document.getElementById(`get-${e.symbol}`)?.focus({ preventScroll: true });
    });
  }
  molecules.sync();
  // Rebuilding the inventory would drop keyboard focus, so put it back.
  if (keep && keep !== document.activeElement?.id) document.getElementById(keep)?.focus({ preventScroll: true });
}

/** The tab to go back to from the full-screen Fishing view. */
let lastTab: Tab = 'C';

function showTab(tab: Tab): void {
  if (ctx.tab !== 'F') lastTab = ctx.tab;
  ctx.tab = tab;
  // Fishing fills the screen, so the page behind it must not scroll.
  document.documentElement.classList.toggle('sea', tab === 'F');
  for (const k of TABS) {
    $(`view${k}`).hidden = k !== tab;
    $(`tab${k}`).setAttribute('aria-selected', String(k === tab));
    $(`tab${k}`).tabIndex = k === tab ? 0 : -1;
  }
  collector.setActive(tab === 'C');
  fishing.setActive(tab === 'F');
  if (tab === 'A') atomBuilder.show();
  if (tab === 'M') {
    molecules.show();
    if (!$('msgM').textContent) {
      molecules.say(
        ctx.progress.own.length ? t('molecule.first') : t('molecule.noAtoms'),
      );
    }
  }
  quest();
}

$('fishBack').addEventListener('click', () => {
  showTab(lastTab === 'F' ? 'C' : lastTab);
  $(`tab${ctx.tab}`).focus({ preventScroll: true });
});
$('viewF').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $('fishBack').click();
});

TABS.forEach((k, i) => {
  const tab = $(`tab${k}`);
  tab.addEventListener('click', () => showTab(k));
  tab.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const n = TABS[(i + d + TABS.length) % TABS.length];
    showTab(n);
    // Fishing covers the tab bar and takes the keyboard itself.
    if (n !== 'F') $(`tab${n}`).focus();
  });
});

let armed = 0;
$('reset').addEventListener('click', () => {
  const button = $('reset');
  if (!armed) {
    armed = window.setTimeout(() => {
      armed = 0;
      button.textContent = t('collection.reset');
    }, 3000);
    button.textContent = t('collection.resetConfirm');
    return;
  }
  clearTimeout(armed);
  armed = 0;
  button.textContent = t('collection.reset');
  ctx.progress = freshProgress();
  ctx.save();
  molecules.reset();
  ctx.refresh();
  atomBuilder.show();
  showTab('C');
});

function loop(time: number): void {
  if (ctx.tab === 'A') atomBuilder.draw(time);
  else if (ctx.tab === 'M') {
    // Under reduced motion the layout settles at once (step runs it many times).
    molecules.step();
    molecules.draw();
  }
  requestAnimationFrame(loop);
}

initSoundToggle($<HTMLButtonElement>('sound'));

/** The Feel settings, built from FEEL_SETTINGS. */
function feelPicker(): void {
  $('feelset').innerHTML = FEEL_SETTINGS.map((f) => {
    const on = feelState()[f.id];
    return `<button id="feel-${f.id}" class="theme setting" aria-pressed="${on}"><b>${f.name}: ${on ? t('collection.on') : t('collection.off')}</b><small>${f.about}</small></button>`;
  }).join('');
  for (const f of FEEL_SETTINGS) {
    $(`feel-${f.id}`).addEventListener('click', () => {
      setFeel(f.id, !feelState()[f.id]);
      feelPicker();
      feel('toggle', { el: $(`feel-${f.id}`) });
      $(`feel-${f.id}`).focus({ preventScroll: true });
    });
  }
}
feelPicker();
// The header's Settings button opens the Collection tab at its Settings section.
$('settings').addEventListener('click', () => {
  showTab('I');
  const heading = $('settings-title');
  heading.scrollIntoView({ behavior: feelState().reducedMotion ? 'auto' : 'smooth', block: 'start' });
  heading.focus({ preventScroll: true });
});

/** The theme picker, built from THEMES. Each button shows a few of its theme's colours. */
function themePicker(): void {
  $('themes').innerHTML = THEMES.map((th) => {
    const k = th.tokens;
    const swatch = [k.pp, k.pn, k.pe].map((c) => `<i style="background:${c}"></i>`).join('');
    return `<button id="theme-${th.id}" class="theme" aria-pressed="${th.id === theme().id}" style="--tb:${k.bg};--tbi:${k.bgImage};--tg:${k.go};--tgi:${k.goInk};--tf:${k.font}"><span class="tswatch" aria-hidden="true">${swatch}<em>${t('collection.go')}</em></span><b>${th.name}</b><small>${th.about}</small></button>`;
  }).join('');
  for (const th of THEMES) {
    $(`theme-${th.id}`).addEventListener('click', () => {
      applyTheme(th);
      feel('toggle');
      $(`theme-${th.id}`).focus({ preventScroll: true });
    });
  }
}
// Drawings that bake in colours redraw when the theme changes.
onTheme(() => {
  themePicker();
  refit();
  shelf();
  atomBuilder.show();
  // The Molecule Builder measures its workspace, so only redraw it while it is on screen. Opening the tab redraws it.
  if (ctx.tab === 'M') molecules.show();
});
themePicker();
const refit = initFit(document.body);
$('levelToggle').addEventListener('click', () => setExpanded($('levelToggle').getAttribute('aria-expanded') !== 'true'));
shelf();
atomBuilder.show();
showTab('C');
requestAnimationFrame(loop);
// Everything is wired up: tests (and anything else) can wait for this.
document.documentElement.dataset.ready = 'true';
