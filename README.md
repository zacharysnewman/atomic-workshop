# Atomic Sailor

*Atomic Sailor* is the working title. The repository and web address still use the earlier name, `atomic-workshop`, and saved games keep their `atom-workshop-` storage keys.

A browser game that teaches chemistry by building. Players collect protons, neutrons and electrons in a shooter-style Particle Collector or by fishing for them from a sailboat, build atoms from them, then join atoms into molecules.

It covers all 118 elements and 25 starter molecules, with six visual themes.

## Play it

The game is hosted on GitHub Pages under the custom domain **dropkickarcade.com**, at https://dropkickarcade.com/atomic-workshop/.

Pushes to `main` publish it through `.github/workflows/pages.yml`. The repository's Pages source must be set to **GitHub Actions**. The custom domain is set in the GitHub Pages settings, not in this repository. The build uses relative paths, so it works under any domain or path.

## Develop

The screens are written in TypeScript and built with Vite. The game rules are a Rust library in `core/`, compiled to WebAssembly. You need Node 22 or later and Rust, plus two Rust tools:

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130   # the version pinned in core/Cargo.toml
```

`npm run dev`, `build`, `typecheck` and `test` rebuild the WebAssembly first (`npm run core`).

```sh
npm ci
npm run dev       # local server with live reload
npm run build     # production build in dist/
```

## Test it

```sh
npm run typecheck
npm test                                    # unit tests, one block per element and per molecule
cargo test --manifest-path core/Cargo.toml # the game rules, in Rust
npx playwright install chromium             # once
npm run e2e                                 # browser tests on a phone-sized screen
pip install -r tests/requirements.txt
python tests/check_data.py                  # checks the molecule data with RDKit
python tests/check_iaea.py                  # checks element data against IAEA (needs nds.iaea.org; not run in CI)
```

## What's here

| Path | Contents |
| --- | --- |
| `index.html` | Page markup. Vite's entry point |
| `src/main.ts` | Tabs, inventory, collection and goals |
| `src/collector/` | Particle Collector: `game.ts` is the pure simulation, `view.ts` draws it and handles input |
| `src/fishing/` | Fishing: `game.ts` calls the rules in `core/src/fishing.rs`, `view.ts` draws the ocean and handles input |
| `src/atomBuilder.ts`, `src/bench.ts` | Atom Builder screen, and the rules for moving particles between the inventory and the atom |
| `src/moleculeBuilder.ts` | Molecule Builder workspace |
| `src/chem.ts` | Chemistry: stability, charge, SMILES parsing and molecule matching, calling the Rust core |
| `src/data.ts`, `data/*.json` | All 118 elements and 25 starter molecules |
| `tools/build_elements.py` | Generates `data/elements.json` from IAEA data and the `mendeleev` package |
| `src/theme.ts`, `src/fit.ts` | Themes as data, and text that shrinks to fit its button |
| `src/craft.ts` | Collecting molecules, with copies made from inventory atoms |
| `src/stepper.ts`, `src/celebrate.ts`, `src/sound.ts`, `src/feel.ts` | Shared systems: count controls, celebrations, sound, and game feel (haptics and screen effects) |
| `src/store.ts` | Saved progress in `localStorage` |
| `core/` | All game rules, as a Rust library. The web game runs it as WebAssembly (`src/core.ts`), and the app through `app/rust` |
| `app/` | The Flutter + Flame app for iOS and Android, on the same core and data. See `app/README.md` |
| `data/themes.json`, `data/sounds.json`, `data/feedback.json`, `data/text.json` | Themes, sound recipes, feedback and all on-screen text, shared by both apps |
| `data/rules.json` | Tuning numbers for the rules: the collector's sizes and speeds, the Molecule Builder's limits and layout, the bench limits |
| `data/levels.json` | The five levels and their goals |
| `tests/unit/` | Vitest unit tests |
| `tests/e2e/` | Playwright browser tests |
| `tests/check_data.py` | Data checks with RDKit |
| `tests/check_iaea.py` | Element data check against the IAEA LiveChart of Nuclides |
| `docs/handoff.md` | Scope, known limits, build order and definition of done. **Start here to continue the work** |
| `docs/native-port.md`, `docs/game-feel.md` | Research: a native mobile port, and game feel |
| `docs/research.md` | Chemistry, teaching evidence, similar apps and sources |
| `AGENTS.md` | Instructions for coding agents |
