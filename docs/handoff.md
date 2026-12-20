# Handoff

## Where things stand

The app is written in TypeScript and built with Vite. It has five tabs. On phones they sit in a bar at the bottom of the screen, within reach of a thumb, and a sticky bar at the top always shows the inventory: protons, neutrons, electrons, atoms and molecules.

1. **Particle Collector.** A shooter-style game. Particles fly into a formation and swoop at the player's collector, which fires by itself. At most 4 shots can be on screen; it holds fire until one hits or leaves the top. Every hit adds a proton, neutron or electron to the inventory. Diving particles knock out one of three shields. The formation sways side to side and breathes, spreading out and drawing in (`FORMATION` in `src/collector/game.ts`), and stars stream down so the collector seems to fly upward. Both stop under reduced motion.
2. **Fishing** (a second way to gather particles, tabbed for now). The player sails an ocean that goes on forever, seen from behind and above a small sailboat, and fishes for particles. The ocean is made of square cells; each cell's schools come from a shared world seed (`worldSeed` in `data/rules.json`), so the schools are in the same places for every player, which leaves room for multiplayer later. Schools show as dark shapes under the water, tinted by their particle: electrons are small and quick and leave streaks, neutrons large and slow. Steering works like Paper.io 2 (owner's reference): hold anywhere on the water and drag, and the boat heads the way of the drag from where the finger landed; a faint ring and knob show under the finger. Holding sails, and letting go stops the boat (owner's choice: fishing needs a still boat). The boat speeds up slowly and smoothly and slows down more quickly, also smoothly, and the sail rises and falls with the throttle. The line can be cast only once the boat has stopped, and anywhere: in a school a bite is likely, in open water rare, and the message says which. A bite must be hooked by pressing Reel in before it lets go. Reeling is a timing game (owner's choice): a marker sweeps back and forth along a bar by itself, faster for electrons, and the player presses Reel in while it is inside a gold zone. Three good presses land the particle, and the zone jumps and the marker speeds up after each; three misses and it gets away. The button acts the moment it is pressed, not on release. A catch adds a few particles to the inventory and thins the school, which wins them back slowly. The path sailed stays behind the boat as a fading trail. Fishing fills the whole screen, over the tabs and the inventory (owner's choice), with its controls on the ocean: a Back button and the trip's catch at the top, and the message, reel meter and main button at the bottom. Back, or Escape, returns to the tab the player came from. The view is a fixed width of ocean and its height follows the screen's shape; on a wide screen it sits in a centred column. The arrow keys or WASD steer and Space casts and reels. Both canvas games (the Particle Collector and Fishing) draw at full resolution in every theme; pixel themes keep their square shapes and font but are not upscaled. Under reduced motion the schools and waves stay still. The rules are in `core/src/fishing.rs`, the numbers in the `fishing` part of `data/rules.json` (its `view` part is how it is drawn), and the ocean's colours are theme tokens (`sky`, `sea`, `seaDeep`, `foam`, `shadow`, `hull`, `deck`, `sail`). It was inspired by the open ocean, fishing and exploring of 1sland; nothing is copied from it.
3. **Atom Builder.** Adding a particle to the atom takes it from the inventory, and "Start over" gives it back. Collecting an atom adds one to the inventory and uses up its particles. A "How many" count (−, +, Min and Max) collects several copies at once, building the extra ones from the inventory; Max is as many as the particles allow. "Build another" rebuilds the last atom from the inventory in one tap. All 118 elements can be crafted and collected. Elements with no stable form (technetium, promethium, and bismuth onwards) are crafted as their longest-lasting isotope, and the message says how long it lasts. Holding + or − repeats faster and faster (`HOLD` in `src/hold.ts`), so heavy atoms are quick to build. It never stops by itself: the player lets go, cued by the ready sound and buzz when the atom passes a stable form (owner's choice). Neutron hints say how many to add or take away to reach the nearest stable form. The bench allows up to 179 neutrons, two more than oganesson needs. An element's name and symbol stay hidden ("Element 8") until it is crafted, in the tile, the messages and the goals. Crafting a new element opens a celebration overlay (`src/celebrate.ts`) that reveals it.
4. **Molecule Builder.** Atoms with connection points can be joined into all 25 starter molecules, with single, double and triple bonds. Molecules are matched by how the atoms connect, so ethanol and dimethyl ether are told apart. Crafting works like the Atom Builder: a finished molecule is ready to collect, and "Collect" adds it to the inventory. The How many count collects copies at once, made from atoms in the inventory (`collectMolecules()` in `src/craft.ts`). A new molecule stays unnamed until it is first collected, which opens a discovery celebration like the one for elements.
5. **Collection.** The atom and molecule grids, the theme setting, the data credit and the reset button.

**Levels.** The levels are data in `data/levels.json`. A panel at the top shows the current level of five, its explanation, a checklist of goals and the next thing to do, with no shortcut buttons: the tabs are the way around. It opens when a new level starts and folds to one line on phones. Goals are hints only and never lock anything. Finishing a level shows a celebration with what it taught, queued after any element discovery. After level 5 the panel shows free play. Level 1 counts particles collected over all runs, and levels 1 and 2 also check things the player has tried: making an ion, seeing an unstable nucleus and collecting two isotopes of one element.

**3D view.** A finished molecule's card and its shelf slot open a 3D view. Atoms are placed with ideal bond angles from the electron-domain model (`src/geometry.ts`), drawn as shaded spheres in SVG and sorted by depth. The view turns by itself unless reduced motion is on, and the player can turn it by dragging or with the arrow keys. It names the shape, such as tetrahedral or bent, and adds a short fact from `data/molecules.json`. Lone pairs shape the angles but are not drawn, since valence electrons come in v2.

**Themes.** Six looks can be picked in the Collection tab: Classic, Vector Glow, Four Colour, Pocket Green, Arcade Neon and 16-bit Sunset. Each is one entry in `data/themes.json`, read by `src/theme.ts`: a set of colour and font tokens, written to CSS variables, plus traits such as `pixel` or `glow` that the stylesheet and the canvas read. Themes with a small palette snap element colours to it. The choice is saved under `atom-workshop-theme`. Labels that could outgrow their button in a wide font are shrunk to fit by `src/fit.ts`.

**Shared data.** Themes, sounds, feedback and every piece of on-screen text live in `data/` (`themes.json`, `sounds.json`, `feedback.json`, `text.json`), and the tuning numbers in `rules.json`, so the web game and the Flutter app show the same words, colours and effects. `src/text.ts` reads the text; a unit test checks that every key the code uses exists and that the text keeps to the wording rules. The Rust core writes its messages from the same file (`core/src/words.rs`), with no sentences of its own, and reads its numbers from `rules.json` (`core/src/rules.rs`).

**Showing, not telling, in the Atom Builder.** The verdict from the core says how far off the atom is (`neutronsOff`, `shake`, the pitches and the shells), and both apps draw it: the nucleus shakes harder the further its neutrons are from stable, and stops dead when they are right. Too few neutrons spread the protons apart, and too many leave extras loose on the surface. A stable nucleus glows gold, and the rings turn gold when the atom is also neutral. Missing electrons show as dashed empty places on their shell, and extra ones sit loose. Without motion, a spiky outline stands in for the shake. The messages only say what the pictures cannot. A proton guide (dots at the bottom of the stage) leads to the proton count of the element the current level asks for, and the element card has a stripe in the element's colour; this part is on trial and may be rolled back. The numbers are in the `atom` part of `data/rules.json`.

**Game feel.** Every action plays its feedback through `feel()` in `src/feel.ts`. The table in `data/feedback.json` gives each sound a haptic and screen effects: shake, flash, squash, wobble, sparks, plus a freeze frame and recoil in the Particle Collector, which draws its effects on its canvas. Haptics use a native plugin when the game runs in an app shell such as Capacitor, `navigator.vibrate` on Android, and a hidden switch control on iOS Safari for direct taps. Inventory counts bump when they go up. The **Settings** button in the header opens the Collection tab at Settings: Theme, Vibration and Screen effects. Screen effects are always off under reduced motion; haptics are not motion, so they stay. See `docs/game-feel.md`.

Sound effects are synthesised with the Web Audio API in `src/sound.ts`, so there are no audio files. Each sound is a short recipe of tones and noise. A speaker button in the header mutes them, and the choice is saved under `atom-workshop-sound`. Audio starts on the first tap or key press, as browsers require.

Unit tests cover every element and every molecule. Browser tests craft every element and build every molecule through the interface on a phone-sized screen; for elements above calcium the particles start on the bench, to save hundreds of presses. A browser test opens every screen in every theme at 360 px wide. The owner has tried it on a real phone. It has not been tested with players.

## Decisions made

- **Working title: Atomic Sailor (owner, December 2026).** The repository, the web address and the save keys keep the old name, so existing saves still load.

- **Tech stack (owner, December 2026):** TypeScript, built with Vite, tested with Vitest and Playwright, deployed to GitHub Pages by GitHub Actions.
- **Native port (owner, December 2026):** the game rules move into a shared Rust library first (`core/`), then a Flutter + Flame app is built on it (`app/`). The web game uses the same library through WebAssembly. Same repository, the web game stays live, both iOS and Android, and no Capacitor step (owner confirmed these defaults).
- **Particle Collector (owner, December 2026):** a shooter-style game in the first tab fills the particle inventory. The app is mobile first.
- **Audience:** anyone curious about chemistry. Children are not the primary audience.
- **Purpose:** equal parts game and teaching tool.
- **V1 is about simple molecules.** Electron shells are now drawn in the Atom Builder (brought forward from v2). Valence electrons, and using shells to explain connection points, come later.
- **Atoms and molecules are quantities (owner, December 2026).** Each craft adds one atom to the inventory, and the same element can be crafted again at any time. Placing an atom in the Molecule Builder uses it, and taking it off gives it back. A finished molecule adds one to its count and keeps its atoms. This replaces the earlier rule that crafting unlocked an atom for good.
- **Every action has a sound (owner, December 2026).** Buttons without their own effect use the shared tap sound.
- **All 118 elements (owner, December 2026).** Every element can be crafted. What to do about very short-lived elements is a decision for later.
- **Themes and data-driven features (owner, December 2026).** Features are data plus one shared system, and themes are a system. See `AGENTS.md`.
- **Molecules are crafted like atoms (owner, December 2026).** Every molecule is built by hand on the workspace, then collected. A count collects copies at once from inventory atoms. There is no way to make molecules without building one.
- **Goals are hints only.** They never stop the player crafting any element.
- **Connection points stand in for valence electrons.** Hydrogen has one, oxygen two, nitrogen three and carbon four. A molecule is complete when every point is used.

## Assumptions the owner has not confirmed

- Progress is saved on the device, with no accounts in v1.
- Collecting an atom uses up its particles. Crafting the first 20 elements once takes about 650 particles, and all 118 take tens of thousands. If that feels like a grind in playtests, make collecting free and keep the particles in the atom.

## V1 scope

All 118 elements, 25 molecules and five levels:

1. **Build your first atoms.** Protons set the element, and matching electrons make it neutral.
2. **Stabilise the nucleus.** Find the neutron counts that hold together.
3. **Make your first molecules.** Join matching atoms into H₂, O₂ and N₂, with one, two and three bonds.
4. **Mix elements.** Make water, ammonia, methane and carbon dioxide.
5. **Same atoms, different molecule.** Build ethanol, then rearrange it into dimethyl ether.

## Roadmap

| Version | Adds | What it teaches |
| --- | --- | --- |
| V1 | Atom Builder, inventory, simple molecules | What atoms and molecules are made of |
| V2 | Electron shells and valence electrons | Why each atom has its number of connection points |
| V3 | Ions and a salt lattice mode | Why salt is not a molecule |
| Later | Radioactive decay, balancing reactions, quarks | How atoms and molecules change, and what is inside a proton |

More molecules are planned in `docs/molecules-plan.md` (plan only, not started).

If playtesters ask early why oxygen makes two bonds, consider an optional "why?" panel before v2.

## Known limits

| Limit | Where | Change needed |
| --- | --- | --- |
| Bond angles are a flat approximation: 104.5° for oxygen and sulfur, straight for a triple bond or two double bonds, otherwise spread evenly | `step()` in `src/moleculeBuilder.ts` | The 3D view shows the real shape; the flat builder stays simple on purpose |
| Elements without connection points (noble gases, metals and boron) can be collected but not placed in the Molecule Builder | `noBondReason()` in `src/look.ts` | Salt lattices are planned for v3 |
| The Particle Collector has no music, high score or difficulty setting | `src/collector/` | Add after playtesting |
| Fishing has no wind, no map, no saved position and no multiplayer; the boat starts in the same spot each visit | `core/src/fishing.rs` | The shared world seed is ready for these |

## How the code works

- Rules live in the Rust core (`core/`, below). The TypeScript modules that call them have no DOM, so they can be unit tested.
- `src/main.ts` creates a shared `Ctx` (see `src/app.ts`) and passes it to each tab.
- Saved progress is `{particles, bench, atoms, own, molecules, found, placed}`. `atoms` and `molecules` are counts, while `own` and `found` list what has been discovered. `placed` lists the atoms on the Molecule Builder workspace, which a reload gives back. `collected`, `flags` and `isotopes` feed the level goals, and `levelsShown` counts levels already celebrated. Saves from before levels existed don't celebrate levels they had already finished. Saves from before atoms were counted get two of each discovered element. The earlier format was `{particles, bench, own, found}` in `localStorage` under `atom-workshop-v1`. Found molecules are saved by id (the name, lowercased with dashes). Old saves that used formulas are converted.
- In the Molecule Builder, atoms are `{id, el, x, y}` and bonds `{a, b, o}`, where `o` is the bond order. `step()` runs every frame to keep bond lengths and angles and push loose atoms apart. `show()` rebuilds the SVG after a change, and `draw()` only moves existing shapes.
- The Particle Collector simulates in fixed game units (360 × 480) with a seeded random number generator, and `view.ts` scales it to the canvas. With reduced motion, the formation stops swaying, the stars stop moving and dives slow down.
- `data/elements.json` is generated by `tools/build_elements.py` from the IAEA LiveChart of Nuclides and the `mendeleev` package (names, groups, colours). `craftNeutrons()` in `src/data.ts` gives the neutron counts that count as stable for crafting: the stable isotopes, or the longest-lived one.
- The JSON data is imported at build time, so no local server is needed for data.
- **Rust core (`core/`).** All game rules are in Rust: elements and atoms (`chem.rs`, `bench.rs`), molecules (`chem.rs`, `craft.rs`), saves (`progress.rs`), levels (`levels.rs`, reading `data/levels.json`), 3D shapes (`geometry.rs`), the Particle Collector simulation (`collector.rs`) and Fishing (`fishing.rs`). `api.rs` exposes them as commands that take and give JSON, with the same field names as the TypeScript. The web game loads the WebAssembly build in `src/boot.ts` before anything else runs, and the rule modules in `src/` call it through `call()` in `src/core.ts`. A collector step sends the whole game state and gets it back, which takes about 0.1 ms. The page sets `data-ready` on `<html>` once the game is running, and the browser tests wait for it. The WebAssembly is about 140 kB gzipped.

## Build order

1. ~~Load the data files, then replace the stability and molecule-matching logic.~~ Done.
2. ~~Add carbon and nitrogen, with methane, ammonia and carbon dioxide.~~ Done.
3. ~~Add the remaining elements and starter molecules.~~ Done, with the Particle Collector.
4. ~~Build the five levels.~~ Done: `src/levels.ts`.
5. ~~Add the 3D view.~~ Done: `src/geometry.ts` and `src/viewer.ts`.

Native port (see `docs/native-port.md`):

1. ~~Shared Rust core.~~ Done: every rule is in `core/`.
2. ~~The web game uses the Rust core through WebAssembly.~~ Done: the TypeScript rule modules are wrappers, and the unit tests run against Rust.
3. ~~A Flutter + Flame app in `app/` on the Rust core.~~ Done: every screen, levels, celebrations, the 3D viewer, themes, sound, haptics and settings. It calls the same JSON commands through `dart:ffi` (`app/rust/src/lib.rs`) instead of `flutter_rust_bridge`, so the web and the app share one small interface and no generated code. Sounds are rendered to WAV by the core (`core/src/synth.rs`).
4. Next for the app: try it on real phones (the APK is a download on each run of the App workflow), then signing and store listings, which need the owner's Apple and Google developer accounts.

## Done when

- [x] All 118 elements can be crafted and collected.
- [x] All 25 starter molecules can be built and are named correctly.
- [x] Ethanol and dimethyl ether are recognised as different molecules.
- [x] Every failed join says which atom caused it and why.
- [ ] The app works by touch, mouse and keyboard, down to a 360 px wide screen. Automated checks pass. Try it on a real phone.
- [x] Progress survives closing and reopening the browser.
- [x] Element data matches the IAEA download, and its terms of use are confirmed. Checked on 2026-12-19 with `tests/check_iaea.py`. The IAEA terms allow use in free and commercial products if the IAEA is credited and no endorsement is implied, so the footer credits it.
- [ ] No text says that atoms "want" or "need" electrons.

## Open questions

- [ ] Are the assumptions above right?
- [ ] What should happen with very short-lived elements? Oganesson lasts under a millisecond, yet it can be collected like any other.
- [ ] Heavy elements need hundreds of particles each. Should the Particle Collector give more per hit later in the game?
- [ ] Does a first-time player finish water without help? Test this before adding many more molecules.
- [ ] Which licence should this repository use?
