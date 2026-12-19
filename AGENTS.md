# Instructions for coding agents

Read `docs/handoff.md` before changing anything. `docs/research.md` explains the reasons behind the design.

## Rules

- Follow the build order in `docs/handoff.md`. Ask the owner before changing the v1 scope or the tech stack.
- The audience is anyone curious about chemistry, not primarily children. Assume no prior knowledge and use a plain adult tone.
- Never write that atoms "want" or "need" electrons. Explain bonds as attraction between nuclei and shared electrons.
- Do not show electron shells or valence electrons in v1. They are planned for v2.
- Do not present salt (NaCl) as a molecule.
- Every failed action must tell the player what went wrong and what to try.
- Keep touch, mouse and keyboard all working, with no sideways scrolling at 360 px wide.
- Respect `prefers-reduced-motion`.

## Checks

Run both before finishing a change, and extend them when you add behaviour:

```sh
python tests/smoke_test.py
python tests/check_data.py
```
