# Atomic Workshop

A browser game that teaches chemistry by building. Players make atoms from protons, neutrons and electrons, collect them, then join them into molecules.

This is an early prototype. It covers hydrogen and oxygen, which make four molecules: H₂, O₂, H₂O and H₂O₂.

## Run it

Open `index.html` in a browser. There is no build step and nothing to install. The page loads one web font from Google Fonts and falls back to a system font offline.

## Test it

```sh
pip install -r tests/requirements.txt
playwright install chromium
python tests/smoke_test.py
python tests/check_data.py
```

## What's here

| Path | Contents |
| --- | --- |
| `index.html` | The whole app: markup, styles and script |
| `data/elements.json` | First 20 elements. Not used by the app yet |
| `data/molecules.json` | 25 starter molecules. Not used by the app yet |
| `docs/handoff.md` | Scope, known limits, build order and definition of done. **Start here to continue the work** |
| `docs/research.md` | Chemistry, teaching evidence, similar apps and sources |
| `AGENTS.md` | Instructions for coding agents |
| `tests/` | Browser smoke test and data checks |
