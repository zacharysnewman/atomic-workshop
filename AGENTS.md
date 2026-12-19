# Instructions for coding agents

Read `docs/handoff.md` before changing anything. `docs/research.md` explains the reasons behind the design.

## Rules

- Follow the build order in `docs/handoff.md`. Ask the owner before changing the v1 scope or the tech stack.
- The audience is anyone curious about chemistry, not primarily children. Assume no prior knowledge and use a plain adult tone.
- Never write that atoms "want" or "need" electrons. Explain bonds as attraction between nuclei and shared electrons.
- Do not show electron shells or valence electrons in v1. They are planned for v2.
- Do not present salt (NaCl) as a molecule.
- Every failed action must tell the player what went wrong and what to try.
- The app is mobile first. Keep touch, mouse and keyboard all working, with no sideways scrolling at 360 px wide.
- Respect `prefers-reduced-motion`.
- Make every feature data-driven. The content and the variations live as data (JSON in `data/`, or a typed list such as `LEVELS`, `RECIPES` or `THEMES`), and one shared system module reads that data and does the work (examples: sounds in `src/sound.ts`, celebrations in `src/celebrate.ts`, themes in `src/theme.ts`, count steppers in `src/stepper.ts`). Adding an element, molecule, level, sound or theme should mean adding an entry, not writing new code. Before writing something a second time, turn it into data plus a system and use it in both places.
- Never hard-code colours or fonts in features. Read them from the theme system: CSS variables in stylesheets and markup, and `tokens()` from `src/theme.ts` in canvas and script drawing. A new theme is one new entry in `THEMES`, and it must work on every screen.
- Every action needs a sound effect, including failed ones. Buttons whose action has no sound of its own fall back to the shared `tap` sound in `src/sound.ts`, so new buttons get one automatically. Add new effects as recipes in `RECIPES`, and keep the mute button working.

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
```

Locally, `npm run e2e` uses the Chromium that matches the pinned `@playwright/test`. Run `npx playwright install chromium` if it is missing.
