import './styles.css';
import { $, type Ctx, type Tab } from './app';
import { initAtomBuilder } from './atomBuilder';
import { PARTICLES } from './collector/game';
import { initCollector } from './collector/view';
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

const TABS: Tab[] = ['C', 'A', 'M', 'I'];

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
const atomBuilder = initAtomBuilder(ctx);
const molecules = initMoleculeBuilder(ctx);

let shownLevel = -1;

/** Draws the level panel: the level, its goals and the next thing to do. */
function quest(): void {
  const p = ctx.progress;
  const level = currentLevel(p);
  if (!level) {
    $('levelTitle').textContent = 'Free play';
    $('levelCount').textContent = `${p.own.length}/${ELEMENTS.length} · ${p.found.length}/${MOLECULES.length}`;
    $('levelIntro').textContent = 'All five levels are complete. Keep exploring: craft every element and make every molecule.';
    $('levelGoals').innerHTML = '';
    $('quest').innerHTML =
      p.own.length >= ELEMENTS.length && p.found.length >= MOLECULES.length
        ? `<b>All done.</b> You crafted all ${ELEMENTS.length} elements and found all ${MOLECULES.length} molecules.`
        : `<b>Free play:</b> ${p.own.length} of ${ELEMENTS.length} elements and ${p.found.length} of ${MOLECULES.length} molecules found.`;
    return;
  }
  const doneCount = level.goals.filter((g) => g.done(p)).length;
  $('levelTitle').textContent = `Level ${level.number} of ${LEVELS.length}: ${level.title}`;
  $('levelCount').textContent = `${doneCount}/${level.goals.length}`;
  $('levelIntro').textContent = level.intro;
  $('levelGoals').innerHTML = level.goals
    .map((g) => {
      const done = g.done(p);
      return `<li class="${done ? 'done' : ''}"><span aria-hidden="true">${done ? '✓' : '○'}</span>${g.label(p)}<span class="sr">${done ? ', done' : ''}</span></li>`;
    })
    .join('');
  const goal = nextGoal(level, p)!;
  $('quest').innerHTML = `<b>Next:</b> ${goal.hint(p)}`;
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
      kicker: `Level ${level.number} complete`,
      title: level.title,
      tile: { big: String(level.number), small: 'Level', fill: 'var(--go)', ink: 'var(--go-ink)' },
      lines: [level.learned, next ? `Next: level ${next.number}, ${next.title.toLowerCase()}.` : 'That was the last level. Keep exploring in free play.'],
      button: next ? 'Next level' : 'Keep playing',
      sfx: 'level',
    });
  }
  ctx.save();
}

function craftHint(symbol: string): string {
  const el = BY_SYMBOL.get(symbol)!;
  const p = el.protons;
  const start = ctx.progress.own.includes(symbol) ? `You have no ${el.name.toLowerCase()} atoms left. Build another` : `Craft element ${p} first`;
  return `${start}: ${p} proton${p > 1 ? 's' : ''} and the same number of electrons${p > 1 ? ', plus enough neutrons to hold the nucleus together' : ''}.`;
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
    chip('have-atoms', total(atoms), 'atoms', '<span class="dot ring" aria-hidden="true"></span>') +
    chip('have-mols', total(made), 'molecules', '<span class="dot ring double" aria-hidden="true"></span>');
  // Counts that went up bump, so the player sees where things went.
  for (const b of document.querySelectorAll<HTMLElement>('#parts b')) if (Number(b.textContent) > (before.get(b.id) ?? Infinity)) bump(b.closest('.chip'));
  $('atoms').innerHTML = ELEMENTS.map((e) => {
    const on = own.includes(e.symbol);
    const k = elementLook(e.symbol);
    const n = atoms[e.symbol] ?? 0;
    return `<button class="slot el${on ? '' : ' off'}${on && !n ? ' empty' : ''}" id="get-${e.symbol}" aria-label="${on ? `${e.name}, ${n} in your inventory` : `Element ${e.protons}, not crafted yet`}"><i style="${on ? `background:${k.fill};color:${k.ink}` : 'border:2px dashed'}">${on ? e.symbol : e.protons}</i>${on ? `<em class="qty" id="qty-${e.symbol}">×${n}</em>` : ''}${on ? `<small>${e.name}</small>` : ''}</button>`;
  }).join('');
  $('mols').innerHTML = MOLECULES.map((m) => {
    const id = moleculeId(m);
    const on = found.includes(id);
    const n = made[id] ?? 0;
    return on
      ? `<button class="slot" id="mol-${id}" aria-label="${m.name}, ${n} in your inventory. See it in 3D"><span><b>${sub(m.formula)} <em class="qty" id="mqty-${id}">×${n}</em></b><small>${m.name}</small></span></button>`
      : `<div class="slot off" id="mol-${id}"><span><b>?</b><small>Not found</small></span></div>`;
  }).join('');
  const bonding = ELEMENTS.filter((e) => e.connectionPoints && own.includes(e.symbol));
  $('palette').innerHTML = bonding.length
    ? bonding
        .map((e) => {
          const k = elementLook(e.symbol);
          const n = atoms[e.symbol] ?? 0;
          return `<button id="add-${e.symbol}" class="${n ? '' : 'empty'}" style="background:${k.fill};color:${k.ink}" aria-label="Add ${e.name.toLowerCase()}, ${n} left">${e.symbol}<em class="qty">${n}</em></button>`;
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

function showTab(t: Tab): void {
  ctx.tab = t;
  for (const k of TABS) {
    $(`view${k}`).hidden = k !== t;
    $(`tab${k}`).setAttribute('aria-selected', String(k === t));
    $(`tab${k}`).tabIndex = k === t ? 0 : -1;
  }
  collector.setActive(t === 'C');
  if (t === 'A') atomBuilder.show();
  if (t === 'M') {
    molecules.show();
    if (!$('msgM').textContent) {
      molecules.say(
        ctx.progress.own.length
          ? 'Yellow knobs are connection points. A molecule is finished when none are left free.'
          : 'You need atoms first. Craft one in the Atom Builder.',
      );
    }
  }
  quest();
}

TABS.forEach((k, i) => {
  const tab = $(`tab${k}`);
  tab.addEventListener('click', () => showTab(k));
  tab.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const n = TABS[(i + d + TABS.length) % TABS.length];
    showTab(n);
    $(`tab${n}`).focus();
  });
});

let armed = 0;
$('reset').addEventListener('click', () => {
  const button = $('reset');
  if (!armed) {
    armed = window.setTimeout(() => {
      armed = 0;
      button.textContent = 'Reset progress';
    }, 3000);
    button.textContent = 'Tap again to erase';
    return;
  }
  clearTimeout(armed);
  armed = 0;
  button.textContent = 'Reset progress';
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
    for (let i = 0; i < (ctx.reducedMotion ? 30 : 1); i++) molecules.step();
    molecules.draw();
  }
  requestAnimationFrame(loop);
}

initSoundToggle($<HTMLButtonElement>('sound'));

/** The Feel settings, built from FEEL_SETTINGS. */
function feelPicker(): void {
  $('feelset').innerHTML = FEEL_SETTINGS.map((f) => {
    const on = feelState()[f.id];
    return `<button id="feel-${f.id}" class="theme setting" aria-pressed="${on}"><b>${f.name}: ${on ? 'on' : 'off'}</b><small>${f.about}</small></button>`;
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
  $('themes').innerHTML = THEMES.map((t) => {
    const k = t.tokens;
    const swatch = [k.pp, k.pn, k.pe].map((c) => `<i style="background:${c}"></i>`).join('');
    return `<button id="theme-${t.id}" class="theme" aria-pressed="${t.id === theme().id}" style="--tb:${k.bg};--tbi:${k.bgImage};--tg:${k.go};--tgi:${k.goInk};--tf:${k.font}"><span class="tswatch" aria-hidden="true">${swatch}<em>Go</em></span><b>${t.name}</b><small>${t.about}</small></button>`;
  }).join('');
  for (const t of THEMES) {
    $(`theme-${t.id}`).addEventListener('click', () => {
      applyTheme(t);
      feel('toggle');
      $(`theme-${t.id}`).focus({ preventScroll: true });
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
