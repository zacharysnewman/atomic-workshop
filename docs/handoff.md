# Handoff

## Where things stand

The prototype in `index.html` covers the core loop: craft hydrogen and oxygen, collect them, and join them into H₂, O₂, H₂O and H₂O₂. Players can build any element up to neon, but can only collect those two.

It has passed an automated run in a phone-sized Chromium window. It has not been tested on a real phone or with players.

## Decisions made

- **Audience:** anyone curious about chemistry. Children are not the primary audience.
- **Purpose:** equal parts game and teaching tool.
- **V1 is about simple molecules.** Shells and valence electrons come in v2.
- **Crafting unlocks an atom permanently.** Players never rebuild hydrogen for each molecule.
- **Connection points stand in for valence electrons.** Hydrogen has one, oxygen two, nitrogen three and carbon four. A molecule is complete when every point is used.

## Assumptions the owner has not confirmed

- Progress is saved on the device, with no accounts in v1.
- The prototype is extended, not rebuilt in a framework.

## V1 scope

The first 20 elements, 25 molecules and five levels:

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

If playtesters ask early why oxygen makes two bonds, consider an optional "why?" panel before v2.

## Known limits in the prototype

| Limit | Where | Change needed |
| --- | --- | --- |
| Molecules are identified by formula, so ethanol and dimethyl ether would look identical | `check()`, `MOL` | Compare how the atoms are connected |
| Stability is a lowest and highest neutron count, but chlorine is stable with 18 or 20 neutrons and not 19 | `EL`, `judge()` | Use the `stableNeutrons` lists in `data/elements.json` |
| Angles and connection points only cover hydrogen and oxygen | `step()`, `knobs()`, `LEN` | Define geometry per atom and per bond order |
| Collectable atoms are hard-coded | `KIT` | Generate from element data |
| Only single and double bonds can be drawn | `drawMol()` | Add triple bonds for N₂ and ethyne |
| The workspace holds at most 10 atoms | `addAtom()` | Ethanol uses 9, so raise it for comfort |
| Particle counts stop at 10 protons, 14 neutrons and 12 electrons | `PART` | Raise for elements up to calcium |
| The workspace is flat, so tetrahedral shapes cannot be shown properly | `drawMol()` | Add a 3D view of finished molecules |

## How the code works

- All state lives in `S`. `fresh()` shows its shape.
- Atoms in the workspace are `{id, el, x, y}`. Bonds are `{a, b, o}`, where `o` is the bond order.
- `step()` runs every frame. It keeps bond lengths and the oxygen angle, and pushes loose atoms apart.
- `showMol()` rebuilds the SVG after a change. `drawMol()` only moves existing shapes.
- Collected atoms and found molecules are saved in `localStorage` under `atom-workshop-v1`.
- `window.claude.hot` lets the hosted prototype keep its state on reload. It does nothing elsewhere and can be removed.

## Build order

1. Load the data files, then replace the stability and molecule-matching logic. Loading JSON with `fetch` needs a local web server, so either document one or embed the data.
2. Add carbon and nitrogen, with methane, ammonia and carbon dioxide.
3. Add the remaining elements and starter molecules.
4. Build the five levels.
5. Add the 3D view.

## Done when

- [ ] All 20 elements can be crafted and collected.
- [ ] All 25 starter molecules can be built and are named correctly.
- [ ] Ethanol and dimethyl ether are recognised as different molecules.
- [ ] Every failed join says which atom caused it and why.
- [ ] The app works by touch, mouse and keyboard, down to a 360 px wide screen.
- [ ] Progress survives closing and reopening the browser.
- [ ] Element data matches the IAEA download, and its terms of use are confirmed.
- [ ] No text says that atoms "want" or "need" electrons.

## Open questions

- [ ] Are the two assumptions above right?
- [ ] Does a first-time player finish water without help? Test this before adding many more molecules.
- [ ] Which licence should this repository use?
