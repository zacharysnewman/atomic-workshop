# Plan: more molecules

Status: **plan only, not started.** The owner asked for 100–150 familiar molecules. The game has 25 (`data/molecules.json`).

## What limits the list

- **Nine elements** can bond in the Molecule Builder: H, C, N, O, F, Si, P, S and Cl.
- **Fixed connection points:** each element has one bond count (H 1, O 2, N 3, C 4, Si 4, P 3, S 2, F 1, Cl 1). This is chemistry's standard valence. It covers most simple and organic molecules, but not all (see Phases 3 and 4).
- **At most 12 atoms**, hydrogens included (`workspace.maxAtoms` in `data/rules.json`).
- **No rings yet:** the core's SMILES reader (`core/src/chem.rs`) has no ring closures, and none of the current molecules has a ring.

For scale: PubChem lists over 100 million known compounds, most of them made from these kinds of elements. The GDB-17 enumeration counts about 166 billion possible molecules with up to 17 non-hydrogen atoms. The game only needs the well-known small ones.

## How the list was made

The candidates were checked with RDKit against the game's rules: elements, connection points per atom, the 12-atom cap, and not already in the game. Rare, unstable or obscure ones were left out, for example trioxidane, cyclobutadiene and dioxygen difluoride. Each phase below lists molecules that passed for that phase.

## Phase 1: 105 molecules buildable today (data only)

Taking the game from 25 to 130 molecules. Each is a new row in `data/molecules.json`: formula, name, SMILES and a one-line fact. No rule changes.

- **Hydrocarbons** (8): Propane (C3H8), Propene (C3H6), Propyne (C3H4), 1,3-Butadiene (C4H6), 1-Butyne (C4H6), 2-Butyne (C4H6), 1-Butene (C4H8), Isobutene (C4H8)
- **Alcohols and ethers** (6): Propanol (C3H8O), Isopropanol (C3H8O), Ethylene glycol (C2H6O2), Allyl alcohol (C3H6O), Methyl ethyl ether (C3H8O), Propargyl alcohol (C3H4O)
- **Aldehydes and ketones** (7): Acetaldehyde (C2H4O), Acetone (C3H6O), Propanal (C3H6O), Acrolein (C3H4O), Glyoxal (C2H2O2), Ketene (C2H2O), Glycolaldehyde (C2H4O2)
- **Acids and esters** (14): Formic acid (CH2O2), Carbonic acid (CH2O3), Oxalic acid (C2H2O4), Glycolic acid (C2H4O3), Propionic acid (C3H6O2), Acrylic acid (C3H4O2), Pyruvic acid (C3H4O3), Lactic acid (C3H6O3), Methyl formate (C2H4O2), Methyl acetate (C3H6O2), Ethyl formate (C3H6O2), Malonic acid (C3H4O4), Peracetic acid (C2H4O3), Dimethyl carbonate (C3H6O3)
- **Nitrogen** (20): Methylamine (CH5N), Dimethylamine (C2H7N), Ethylamine (C2H7N), Hydrogen cyanide (CHN), Acetonitrile (C2H3N), Cyanogen (C2N2), Acrylonitrile (C3H3N), Cyanamide (CH2N2), Methanimine (CH3N), Hydroxylamine (H3NO), Urea (CH4N2O), Formamide (CH3NO), Acetamide (C2H5NO), Glycine (C2H5NO2), Isocyanic acid (CHNO), Methyl isocyanate (C2H3NO), Methylhydrazine (CH6N2), Guanidine (CH5N3), Ethylenediamine (C2H8N2), Nitrous acid (HNO2)
- **Halogens** (28): Chloromethane (CH3Cl), Dichloromethane (CH2Cl2), Chloroform (CHCl3), Carbon tetrachloride (CCl4), Fluoromethane (CH3F), Difluoromethane (CH2F2), Fluoroform (CHF3), Carbon tetrafluoride (CF4), Chlorine monofluoride (ClF), Phosgene (CCl2O), Carbonyl fluoride (CF2O), Vinyl chloride (C2H3Cl), Vinyl fluoride (C2H3F), Tetrafluoroethylene (C2F4), Tetrachloroethylene (C2Cl4), Trichloroethylene (C2HCl3), Chloroethane (C2H5Cl), Dichlorodifluoromethane (Freon-12) (CCl2F2), Trichlorofluoromethane (Freon-11) (CCl3F), Chlorodifluoromethane (HCFC-22) (CHClF2), Hypochlorous acid (HClO), Oxygen difluoride (F2O), Nitrogen trifluoride (F3N), Nitrogen trichloride (Cl3N), Cyanogen chloride (CClN), Acetyl chloride (C2H3ClO), Chloroacetic acid (C2H3ClO2), Trifluoroacetic acid (C2HF3O2)
- **Sulfur** (8): Methanethiol (CH4S), Ethanethiol (C2H6S), Dimethyl sulfide (C2H6S), Carbonyl sulfide (COS), Sulfur dichloride (Cl2S), Thiourea (CH4N2S), Dimethyl disulfide (C2H6S2), Methyl isothiocyanate (C2H3NS)
- **Phosphorus and silicon** (7): Phosphorus trichloride (Cl3P), Phosphorus trifluoride (F3P), Phosphorous acid (H3O3P), Silicon tetrachloride (Cl4Si), Silicon tetrafluoride (F4Si), Disilane (H6Si2), Silicic acid (H4O4Si)
- **Biology and everyday** (7): Glyceraldehyde (C3H6O3), Dihydroxyacetone (C3H6O3), Allyl mercaptan (garlic) (C3H6S), Allyl isothiocyanate (mustard oil) (C4H5NS), Fumaric acid (C4H4O4), Biuret (C2H5N3O2), Propiolic acid (C3H2O2)

Work for Phase 1:

1. **Data:**
   - Write the rows.
   - Facts in a plain adult tone, keeping to the wording rules (no atoms that "want" anything).
   - Check each fact against a reliable source.
2. **Data check:** `tests/check_data.py` asserts exactly 25 molecules and 25 unique structures. Change it to check uniqueness for any count.
3. **Tests:** the unit and browser tests make one block per molecule, so they grow on their own. Check the run time in CI, and sample the browser tests if it gets too long.
4. **Collection screen:** a shelf of 130 needs grouping or a filter, for example by the categories above, which could be a new `category` field in the data. It must still have no sideways scrolling at 360 px. The same applies in the app.
5. **Molecule Builder:** check the layout and the "no bond" messages with the bigger 10–12-atom molecules, such as lactic acid, propanol and ethylenediamine.
6. **3D viewer:** check shapes and descriptions for molecules with several inner atoms.
7. **Levels:** decide whether new levels use some of the new molecules (data in `data/levels.json`).
8. **Isomers:** several new molecules share a formula with an existing or new one. For example, C₃H₆O₂ is propionic acid, methyl acetate and ethyl formate. The game already tells molecules apart by structure, but the hints and messages should help the player see which one they made.

## Phase 2: 17 molecules with rings

Benzene, pyridine and the other rings need code work first:

- **SMILES reader:** ring closures in `core/src/chem.rs`, written with explicit single and double bonds rather than lowercase aromatic notation.
- **Molecule Builder:** closing a ring by joining two atoms that are already connected through others, and a layout that draws rings well (`core/src/workspace.rs`).
- **3D viewer:** `core/src/geometry.rs` places atoms along a tree, so it needs ring geometry.

- **Hydrocarbons** (4): Cyclopropane (C3H6), Cyclobutene (C4H6), Benzene (C6H6), Cyclopentadiene (C5H6)
- **Alcohols and ethers** (2): Ethylene oxide (C2H4O), Furan (C4H4O)
- **Nitrogen** (6): Aziridine (C2H5N), Pyrrole (C4H5N), Pyridine (C5H5N), Imidazole (C3H4N2), Pyrazine (C4H4N2), Pyrimidine (C4H4N2)
- **Sulfur** (2): Thiophene (C4H4S), Thiirane (C2H4S)
- **Biology and everyday** (3): Maleic anhydride (C4H2O3), Uracil (C4H4N2O2), Hydantoin (C3H4N2O2)

## Phase 3: 14 molecules with flexible connection points (data plus a small rule change)

Sulfur and phosphorus can form more bonds than their usual count: sulfur 2, 4 or 6, and phosphorus 3 or 5. Letting an element list several counts in `data/elements.json` unlocks very well-known molecules. The core's completeness check and the Molecule Builder's messages need updating to match.

- **Sulfur** (10): Sulfur dioxide (O2S), Sulfur trioxide (O3S), Sulfuric acid (H2O4S), Sulfurous acid (H2O3S), Sulfur hexafluoride (F6S), Sulfur tetrafluoride (F4S), Thionyl chloride (Cl2OS), Sulfuryl chloride (Cl2O2S), Dimethyl sulfoxide (C2H6OS), Methanesulfonic acid (CH4O3S)
- **Phosphorus and silicon** (4): Phosphorus pentachloride (Cl5P), Phosphorus pentafluoride (F5P), Phosphoric acid (H3O4P), Phosphoryl chloride (Cl3OP)

## Phase 4: molecules that need charges on atoms (with valence electrons, v2)

These need formal charges, or electrons that stay unpaired, so they fit with the planned valence-electron work:

Hydrogen isocyanide (CHN), Dinitrogen tetroxide (N2O4), Nitric acid (HNO3), Nitromethane (CH3NO2), Carbon monoxide (CO), Ozone (O3), Nitrous oxide (N2O), Hydrogen azide (HN3)

## Not planned: over 12 atoms

These would need a bigger workspace. The limit is `workspace.maxAtoms` in `data/rules.json`, but the screen space and the layout at 360 px set the real limit:

Butane (C4H10, 14 atoms), Isobutane (C4H10, 14 atoms), Pentane (C5H12, 17 atoms), Glycerol (C3H8O3, 14 atoms), Butanone (C4H8O, 13 atoms), Trimethylamine (C3H9N, 13 atoms), Alanine (C3H7NO2, 13 atoms), Tetramethylsilane (C4H12Si, 17 atoms), Acetic anhydride (C4H6O3, 13 atoms), Serine (C3H7NO3, 14 atoms), Cysteine (C3H7NO2S, 14 atoms), Taurine (C2H7NO3S, 14 atoms), Succinic acid (C4H6O4, 14 atoms)

## Totals

| | Molecules | Running total |
|-|-|-|
| Now | 25 | 25 |
| Phase 1 | 105 | 130 |
| Phase 2 | 17 | 147 |
| Phase 3 | 14 | 161 |
