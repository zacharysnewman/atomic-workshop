# Game feel ("juice") for Atomic Workshop

Research into what makes games feel good to play — visual effects, sound, haptics and motion — and how to add it here. Written December 2026.

## What "juice" is

"Juice" is extra feedback that confirms an action happened and makes it satisfying, without changing the rules. Effects are layered on each event: a hit flashes, pops, makes a sound, buzzes and throws sparks. The idea was popularised by the talks *Juice it or lose it* (Jonasson and Purho) and *The art of screenshake* (Jan Willem Nijman of Vlambeer).

## Principles

1. **Stack two or three channels for each event, then add more until it reads** ([game-feel guide](https://skills.sh/gamedev-skills/awesome-gamedev-agent-skills/game-feel)). Channels are sound, visuals, motion and haptics.
2. **Scale the feedback to how much the event matters.** A tap gets a click. Discovering a new element gets everything. Screen shake and hit-stop are the strongest and most abused tools: keep them short and never use them on routine actions.
3. **Keep hit-stop under about 0.1–0.15 s,** or input starts to feel laggy. Let shake and UI tweens keep running through the freeze.
4. **Respond on the same frame as the input.** Delayed feedback reads as lag. Start the sound and the visual on press, not on release.
5. **Anticipation, action, follow-through.** Squash before a jump, stretch while moving, settle with a slight overshoot. Ease-out curves (fast start, soft stop) feel responsive.
6. **Co-design sound, visuals and haptics** so they start together and share a rhythm ([Android haptics principles](https://developer.android.com/develop/ui/views/haptics/haptics-principles)).
7. **Vary repeated feedback.** Small random pitch and size changes stop repeated sounds and effects becoming grating. Rising pitch on streaks (we already do this) rewards combos.
8. **Accessibility is part of feel.** Offer reduced shake and flash, and honour the system's reduced-motion setting ([Xbox guideline 117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117)). Avoid more than three flashes a second over large areas ([Xbox guideline 118](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118), WCAG 2.3.1).

## The toolbox

| Technique | What it does | Good uses here | Caution |
| --- | --- | --- | --- |
| **Hit flash** | The target turns white for 1 to 3 frames | A particle hit in the Collector; a bond forming | Keep it small, not full screen |
| **Screen shake** | A short, decaying random offset of the camera | The ship losing a shield; a heavy element discovery | Small amplitude, under 0.3 s, and off under reduced motion |
| **Hit-stop (freeze frame)** | Pause the action for 40 to 120 ms | The last particle of a wave; a molecule completing | Never on every hit |
| **Particles and sparks** | Bursts on impact or creation | Hits, bonds snapping together, collecting an atom | Cap the counts on low-end phones |
| **Squash and stretch** | Scale on impact, then recover with overshoot | Buttons on press, atoms landing on the workspace, nucleus particles snapping in | Keep the area roughly constant |
| **Easing and overshoot** | Springy movement in and out | Panels, tab changes, counts ticking up | Short durations (150 to 300 ms) |
| **Number pops** | "+1 proton" rising and fading; counters that roll | Inventory chips at the top bump when they change | Fine already; make them punchier |
| **Trails and streaks** | Motion lines behind fast objects | Shots and diving particles in the Collector | Light on the GPU |
| **Light and glow pulses** | A short bloom or glow on success | Molecule complete, level complete | Respect the theme tokens |
| **Camera kick** | A tiny push opposite the firing direction | Each shot in the Collector | One or two pixels only |
| **Sound layering** | Transient + body + tail, with a random pitch of about ±5% | Hits, bonds, crafting | Duck music under big moments |
| **Haptics** | Short taps for clicks, heavier thumps for impacts, patterns for rewards | Every button, each hit, bonds, discoveries | Less is more: overuse tires the hands ([Android](https://developer.android.com/develop/ui/views/haptics/haptics-principles)) |

## Haptics on the web today

- `navigator.vibrate()` works in Android browsers. Safari on iOS still does not support it as of 2026 ([caniuse](https://caniuse.com/mdn-api_navigator_vibrate), [W3C report](https://w3c.github.io/vibration/reports/implementation.html)).
- On iOS 17.5 and later, toggling a hidden `<input type="checkbox" switch>` inside a user's tap triggers the system haptic. Libraries such as WebHaptics use this trick ([browser support notes](https://www.mintlify.com/lochie/web-haptics/advanced/browser-support)). It only fires on direct taps, not on game events such as a hit.
- In a native wrapper or engine, use the platform APIs: Android's `HapticFeedbackConstants` and primitives ([Android](https://source.android.com/docs/core/interaction/haptics/haptics-ux-design?hl=en)), and Core Haptics on iOS (see `docs/native-port.md`).

## Recommended plan for this game

**Status: built.** `src/feel.ts` implements the system below, with the Vibration and Screen effects settings. The ideas by screen are partly done: sparks, shake, the red flash, freeze frames, recoil, squash and wobble are in; particles flying from the inventory chips into the nucleus and counts that roll up are still to do.

Add one data-driven **feedback system** (`src/feel.ts`), in line with `AGENTS.md`. A `FEEDBACK` table maps each game event to its effects, and one module plays them. Sound, celebrations and the new effects then fire together:

```ts
// Sketch: each event lists its channels. Adding juice to an event is editing a row.
export const FEEDBACK = {
  tap:       { sfx: 'tap',      haptic: 'light' },
  hit:       { sfx: 'hit',      haptic: 'light',  flash: 60, sparks: 8 },
  shieldHit: { sfx: 'hurt',     haptic: 'heavy',  shake: { px: 6, ms: 250 }, flash: 120 },
  waveClear: { sfx: 'wave',     haptic: 'success', hitStop: 80 },
  bond:      { sfx: 'bond',     haptic: 'medium', squash: 0.15, sparks: 6 },
  molecule:  { sfx: 'molecule', haptic: 'success', glow: 400, hitStop: 60 },
  discover:  { sfx: 'discover', haptic: 'success', shake: { px: 3, ms: 200 }, confetti: true },
  deny:      { sfx: 'deny',     haptic: 'error',  wobble: 200 },
} as const;
```

- `haptic` names map to `navigator.vibrate` patterns on Android, the switch trick on iOS for direct taps, and native APIs later.
- `shake`, `flash`, `hitStop`, `squash` and `wobble` are skipped under reduced motion. A "Screen shake" and "Vibration" toggle sits next to the theme setting.
- Every value is read from theme tokens where it involves colour.

The table below lists ideas by screen, in order of payoff:

| Screen | Ideas |
| --- | --- |
| Particle Collector | Hit flash and sparks on every hit, a camera kick on each shot, shake and a red flash on losing a shield, a brief hit-stop and fanfare when a wave is cleared, inventory chips that bump as particles arrive, light haptics on hits |
| Atom Builder | Particles fly in from the inventory chip and snap into the nucleus with squash, a pop and a click. The electron cloud pulses when the atom becomes neutral. "Stable" lights up with a chime. Collecting sends the atom flying to the inventory chip, which bumps |
| Molecule Builder | Atoms land with squash, bonds snap with sparks and a click plus a medium haptic, a failed join wobbles with a soft buzz, and a finished molecule glows, holds for a beat, then celebrates |
| Everywhere | Buttons squash on press, counts roll up instead of jumping, tabs slide, and every action keeps a sound (already a rule) |

Before shipping, measure the effects on a low-end Android phone, check that flashes stay under three a second, and test with reduced motion on.
