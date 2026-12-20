# Instructions for coding agents

Read `docs/handoff.md` before changing anything. `docs/research.md` explains the reasons behind the design.

## Rules

- Follow the build order in `docs/handoff.md`. Ask the owner before changing the v1 scope or the tech stack.
- The audience is anyone curious about chemistry, not primarily children. Assume no prior knowledge and use a plain adult tone.
- Never write that atoms "want" or "need" electrons. Explain bonds as attraction between nuclei and shared electrons.
- Electron shells are shown in the Atom Builder (brought forward from v2 with the owner's approval): electrons sit on rings, filled as the element's real shells are. Valence electrons, and using shells to explain connection points, are still planned for later. Never say an atom "wants" a full shell.
- Do not present salt (NaCl) as a molecule.
- Put every piece of on-screen text in `data/text.json` and read it with `t(key)` from `src/text.ts` (or `data-text`, `data-aria` and `data-title` attributes in `index.html`). Never write player-facing text in code.
- Every failed action must tell the player what went wrong and what to try.
- The app is mobile first. Keep touch, mouse and keyboard all working, with no sideways scrolling at 360 px wide.
- Respect `prefers-reduced-motion`.
- Make every feature data-driven. The content and the variations live as data (JSON in `data/`, such as the elements, molecules, levels, themes (`themes.json`), sounds (`sounds.json`), feedback (`feedback.json`), all on-screen text (`text.json`) and the tuning numbers (`rules.json`: the collector's sizes and speeds, the Fishing tab's ocean, boat, bites and reeling, the Molecule Builder's limits and layout, the bench limits)). The web game and the Flutter app read the same files, and one shared system module reads that data and does the work (examples: sounds in `src/sound.ts`, game feel in `src/feel.ts`, celebrations in `src/celebrate.ts`, themes in `src/theme.ts`, count steppers in `src/stepper.ts`). Adding an element, molecule, level, sound or theme should mean adding an entry, not writing new code. Before writing something a second time, turn it into data plus a system and use it in both places.
- Never hard-code colours or fonts in features. Read them from the theme system: CSS variables in stylesheets and markup, and `tokens()` from `src/theme.ts` in canvas and script drawing. A new theme is one new entry in `data/themes.json`, and it must work on every screen.
- Every action needs feedback, including failed ones. Play it with `feel(name)` from `src/feel.ts`, not `sound.play`. One call plays the sound from `data/sounds.json` and the haptic and screen effects from the matching row of `data/feedback.json`. Buttons whose action has no feedback of their own fall back to the shared `tap`, so new buttons get one automatically. A new effect is a new sound plus a new feedback row. Keep the mute button and the Vibration and Screen effects settings working, and drop motion effects under reduced motion.

## Shipping changes

The owner has given standing approval: when a full change is ready and every check below passes, open a pull request to `main` and merge it once CI passes, without asking first. Merging to `main` publishes the game.

## Hosting

The game is published to GitHub Pages on the custom domain dropkickarcade.com (https://dropkickarcade.com/atomic-workshop/). Keep asset paths relative (`base: './'` in `vite.config.ts`).

## Checks

Run all of these before finishing a change, and extend them when you add behaviour. CI runs the same steps.

```sh
npm ci
npm run typecheck
npm test          # unit tests: one block per element and per molecule
npm run e2e       # browser tests in a phone-sized Chromium
pip install -r tests/requirements.txt && python tests/check_data.py
cargo test --manifest-path core/Cargo.toml   # the game rules, in Rust
cd app && flutter analyze && flutter test    # the Flutter app, run against the real Rust core
```

The app checks need Flutter (the version in `.github/workflows/app.yml`) and rustup; the build hook installs the Rust toolchain pinned in `app/rust/rust-toolchain.toml`. CI also builds the Android APK and an unsigned iOS build (`.github/workflows/app.yml`).

## The Flutter app

`app/` is the same game for iOS and Android, built with Flutter and Flame. It has no rules or text of its own: the rules come from the Rust core through `app/lib/core.dart`, and the text, themes, sounds and feedback from the `sharedData` command (the `data/` files). Its screens mirror the web game's (`app/lib/screens/`), and it saves under the same keys. A change to a feature should reach both: change the shared core or data first, then both screens. Play feedback with `feel(name)` from `app/lib/game/feel.dart`, and read colours and fonts from the theme (`context.theme` in `app/lib/ui/palette.dart`), as on the web.

The game rules are written once, in Rust, in `core/`. The web game calls them through WebAssembly: `src/core.ts` loads the build, and `src/chem.ts`, `src/bench.ts`, `src/craft.ts`, `src/store.ts`, `src/levels.ts`, `src/geometry.ts` and `src/collector/game.ts` are thin wrappers over its commands (`core/src/api.rs`). The Molecule Builder's workspace (joining, breaking, undo, collecting and the layout) is `core/src/workspace.rs`; `src/moleculeBuilder.ts` only draws it and passes on input. The Flutter app calls the same commands through the C library in `app/rust`. Change rules in `core/`, never by adding logic to the wrappers. The core holds only the logic: its messages are keys in `data/text.json` (filled with `words::t`, or `words::n` for a count with `one` and `many` forms), and its numbers are in `data/rules.json` (read through `core/src/rules.rs`). A Rust test checks that every text key the core uses exists, and `tests/check_data.py` checks the rules. `npm run core` builds the WebAssembly, and `dev`, `build`, `typecheck` and `test` run it first. It needs Rust, the `wasm32-unknown-unknown` target and `wasm-bindgen-cli` at the version pinned in `core/Cargo.toml`.

Locally, `npm run e2e` uses the Chromium that matches the pinned `@playwright/test`. Run `npx playwright install chromium` if it is missing.
