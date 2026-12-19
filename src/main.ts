import './styles.css';
import { $, type Ctx, type Tab } from './app';
import { initAtomBuilder } from './atomBuilder';
import { PARTICLES } from './collector/game';
import { initCollector } from './collector/view';
import { sub } from './chem';
import { BY_SYMBOL, ELEMENTS, MOLECULES, moleculeId } from './data';
import { ELEMENT_LOOK, PARTICLE_LOOK, noBondReason } from './look';
import { initMoleculeBuilder } from './moleculeBuilder';
import { freshProgress, loadProgress, saveProgress } from './store';

const TABS: Tab[] = ['C', 'A', 'M'];

const ctx: Ctx = {
  progress: loadProgress(),
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  tab: 'C',
  save: () => saveProgress(ctx.progress),
  refresh: () => {
    shelf();
    quest();
  },
  showTab: (t) => showTab(t),
};

const collector = initCollector(ctx);
const atomBuilder = initAtomBuilder(ctx);
const molecules = initMoleculeBuilder(ctx);

function quest(): void {
  const { own, found, particles, bench } = ctx.progress;
  const t = ctx.tab;
  let text: string;
  if (!own.includes('H')) {
    const canBuild = particles.p + bench.p >= 1 && particles.e + bench.e >= 1;
    text = !canBuild
      ? t === 'C'
        ? '<b>Goal 1:</b> start a run and collect at least one proton and one electron.'
        : '<b>Goal 1:</b> collect protons and electrons in the Particle Collector.'
      : t === 'A'
        ? '<b>Goal 2:</b> craft your first atom, the simplest there is: one proton and one electron.'
        : '<b>Goal 2:</b> open the Atom Builder and craft your first atom.';
  } else if (!own.includes('O')) {
    text = '<b>Goal 3:</b> craft the element with 8 protons. Its nucleus also has neutrons to hold it together.';
  } else if (!found.includes('water')) {
    text = t === 'M' ? '<b>Goal 4:</b> make water from two hydrogens and one oxygen.' : '<b>Goal 4:</b> open the Molecule Builder and make water.';
  } else if (own.length < ELEMENTS.length || found.length < MOLECULES.length) {
    text = `<b>Keep going:</b> ${own.length} of ${ELEMENTS.length} atoms and ${found.length} of ${MOLECULES.length} molecules found.`;
  } else {
    text = `<b>All done.</b> You crafted all ${ELEMENTS.length} atoms and found all ${MOLECULES.length} molecules.`;
  }
  $('quest').innerHTML = text;
}

function craftHint(symbol: string): string {
  const el = BY_SYMBOL.get(symbol)!;
  const p = el.protons;
  return `Craft element ${p} first: ${p} proton${p > 1 ? 's' : ''} and the same number of electrons${p > 1 ? ', plus enough neutrons to hold the nucleus together' : ''}.`;
}

function shelf(): void {
  const { own, found, particles } = ctx.progress;
  $('parts').innerHTML = PARTICLES.map((k) => {
    const l = PARTICLE_LOOK[k];
    return `<div class="pslot"><span class="dot big" style="background:${l.color}">${l.sign}</span><span><b id="have-${k}">${particles[k]}</b><small>${l.name}</small></span></div>`;
  }).join('');
  $('atoms').innerHTML = ELEMENTS.map((e) => {
    const on = own.includes(e.symbol);
    const k = ELEMENT_LOOK[e.symbol];
    return `<button class="slot el${on ? '' : ' off'}" id="get-${e.symbol}" aria-label="${on ? `${e.name}. Add to the Molecule Builder` : `Element ${e.protons}, not crafted yet`}"><i style="${on ? `background:${k.fill};color:${k.ink}` : 'border:2px dashed'}">${on ? e.symbol : e.protons}</i><small>${on ? e.name : 'Not crafted'}</small></button>`;
  }).join('');
  $('mols').innerHTML = MOLECULES.map((m) => {
    const on = found.includes(moleculeId(m));
    return `<div class="slot${on ? '' : ' off'}"><span>${on ? `<b>${sub(m.formula)}</b><small>${m.name}</small>` : '<b>?</b><small>Not found</small>'}</span></div>`;
  }).join('');
  const bonding = ELEMENTS.filter((e) => e.connectionPoints && own.includes(e.symbol));
  $('palette').innerHTML = bonding.length
    ? bonding
        .map((e) => {
          const k = ELEMENT_LOOK[e.symbol];
          return `<button id="add-${e.symbol}" style="background:${k.fill};color:${k.ink}" aria-label="Add ${e.name.toLowerCase()}">${e.symbol}</button>`;
        })
        .join('')
    : '<p>Atoms you craft appear here.</p>';
  for (const e of bonding) $(`add-${e.symbol}`).addEventListener('click', () => molecules.addAtom(e.symbol));
  for (const e of ELEMENTS) {
    $(`get-${e.symbol}`).addEventListener('click', () => {
      if (!ctx.progress.own.includes(e.symbol)) {
        showTab('A');
        atomBuilder.say(craftHint(e.symbol));
        return;
      }
      if (ctx.tab !== 'M') showTab('M');
      if (!e.connectionPoints) molecules.say(noBondReason(e.symbol, e.name));
      else molecules.addAtom(e.symbol);
      document.getElementById(`get-${e.symbol}`)?.focus({ preventScroll: true });
    });
  }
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
          ? 'Tap an atom below to place it. Yellow knobs are connection points. A molecule is finished when none are left free.'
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

shelf();
atomBuilder.show();
showTab('C');
requestAnimationFrame(loop);
