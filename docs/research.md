# Research

Compiled on 18 December 2026. Scope and plans are in [handoff.md](handoff.md).

## What it means for the design

- **Explain bonds by attraction, not by what atoms "want".** In one small study, strong students' understanding got worse after the octet rule was taught as the reason bonds form.
- **Use data for stability and rules for bonding.** Which nuclei are stable needs a lookup table. Which simple molecules are possible can mostly be checked by counting bonds.
- **Keep salt out of the Molecule Builder.** Treating NaCl as a molecule is a well-documented misconception.
- **Games can teach chemistry,** though the measured benefit may be inflated by publication bias.
- **The idea has competition.** Small games already combine both builders.

## Atoms

| Player changes | What changes | Term to teach |
| --- | --- | --- |
| Protons | Which element it is | Atomic number |
| Neutrons | Mass and nuclear stability | Isotope |
| Electrons | Charge and bonding behaviour | Ion |

Mass number is protons plus neutrons. Charge is protons minus electrons.

### Stability

Only about 250 of the thousands of known nuclides are stable ([OpenStax 21.1](https://openstax.org/books/chemistry-2e/pages/21-1-nuclear-structure-and-stability)).

- Light stable nuclei have roughly equal protons and neutrons. Nitrogen-14 has 7 of each.
- Heavy nuclei need extra neutrons. Lead-207 has 82 protons and 125 neutrons.
- No element above atomic number 83 has a stable isotope.
- Certain "magic" counts (2, 8, 20, 28, 50, 82, 126) are especially stable.

The strong nuclear force holds the nucleus together against the protons' mutual repulsion. It only works at very short range, about 10⁻¹⁵ m.

### Electron shells (v2)

For the first 20 elements, shells fill in the order 2, 8, 8, 2. The outermost electrons are the valence electrons, and they largely determine bonding. Ring diagrams are a simplification, so offer a cloud view beside them.

### A simplification to admit

Adding a proton is a nuclear reaction, the kind that happens in stars. Chemistry never changes one element into another. The prototype says this in its footer.

## Molecules

A molecule is a group of atoms held together by covalent bonds. A compound contains at least two elements.

| Substance | Molecule? | Compound? |
| --- | --- | --- |
| O₂ | Yes | No, one element |
| H₂O | Yes | Yes |
| NaCl (salt) | No, an ionic lattice | Yes |
| Diamond | No, a covalent network | No, one element |

### Bond counts

Typical counts ([OpenStax 7.3](https://openstax.org/books/chemistry-2e/pages/7-3-lewis-symbols-and-structures)). A double bond counts as two and a triple bond as three.

| Atom | Bonds | Example |
| --- | --- | --- |
| H | 1 | H₂ |
| F, Cl, Br, I | 1 | HCl |
| O | 2 | H₂O |
| N | 3 | NH₃ |
| C | 4 | CH₄ |

The starter set also uses 2 for sulfur, 3 for phosphorus and 4 for silicon. Real molecules that break the simple count must be hand-listed or left out: CO, NO, BF₃ and SF₆.

### Shape

Electron regions around an atom spread apart, and that sets the 3D shape ([OpenStax 7.6](https://openstax.org/books/chemistry-2e/pages/7-6-molecular-structure-and-polarity)).

| Molecule | Shape | Bond angle |
| --- | --- | --- |
| CO₂ | Linear | 180° |
| BF₃ | Trigonal planar | 120° |
| CH₄ | Tetrahedral | 109.5° |
| NH₃ | Trigonal pyramidal | 106.8° |
| H₂O | Bent | 104.5° |

### Isomers and energy

C₂H₆O is either ethanol or dimethyl ether, so molecules must be identified by their connections.

Forming a bond releases energy and breaking one costs energy. A small release effect when atoms join would show this.

### How the molecule check should work

1. Confirm all atoms are connected.
2. Add up each atom's bonds and compare with its allowed count.
3. Match the connections against the catalogue.
4. Return a named molecule, a valid structure not in the catalogue, or the specific atom with too many or too few bonds.

## Teaching through play

A [2022 meta-analysis of 34 studies](https://researchinformation.umcutrecht.nl/en/publications/game-based-learning-has-good-chemistry-with-chemistry-education-a/) compared chemistry games with non-game teaching:

| Outcome | Effect size (g) |
| --- | --- |
| Learning | 0.70 |
| Retention | 0.59 |
| Motivation | 0.35 |

Results varied widely and the authors flag possible publication bias. Too few studies compared individual game features to say which work best.

### Misconceptions to design against

| Misconception | Design response |
| --- | --- |
| Atoms "want" a full shell | Show the attraction between nuclei and shared electrons |
| Salt is made of NaCl molecules | Give ionic compounds their own lattice mode |
| Single and double bonds are interchangeable | Show the electron pairs in each bond |
| Electrons are always shared equally | Shift the electron cloud towards the stronger-pulling atom |

The octet point comes from [a study that followed one student cohort](https://edu.rsc.org/education-research/avoiding-bonding-misconceptions/3009377.article). Its follow-up interviewed only eight students, so treat it as a warning sign. The others come from [an RSC review](https://edu.rsc.org/resources/students-ideas-about-chemical-bonding-beyond-appearances/4017806.article).

The US middle-school standard [MS-PS1-1](https://www2.cde.ca.gov/cacs/id/web/29096) covers simple molecules but excludes valence electrons from assessment. It is a useful reference for teaching bond counts before shells, not a target for this app.

## Similar apps

These notes come from store pages and teacher guides, not from playing them.

| App | Atoms | Molecules | Worth studying |
| --- | --- | --- | --- |
| [PhET Build an Atom](https://phet.colorado.edu/files/teachers-guide/build-an-atom-html-guide_en.pdf) | Yes | No | Live element, charge, mass and stability readouts |
| [PhET Build a Molecule](https://phet.colorado.edu/files/teachers-guide/build-a-molecule-html-guide_en.pdf) | No | Yes | Collection goals and 3D views |
| [Nuclear](https://apps.apple.com/us/app/-/id509546625) | Yes | Not mentioned | Unlocking elements, watching isotopes decay |
| [My Molecularium](https://apps.apple.com/us/app/my-molecularium/id1272875040?ls=1) | No | Yes | Arcade play with 30+ molecules |
| [Up and Atom!](https://addictedtogames.itch.io/up-and-atom) | Yes | Yes | Closest to this idea: duplicates build molecules |
| [Mole Maker](https://kbrought.itch.io/mole-maker) | Yes | Yes | Staged path from atoms to reactions |

PhET's guide notes that some fifth graders drew water with its hydrogens on opposite sides after using the molecule sim. Show the bent shape as soon as a molecule is complete.

## Data and tools

V1 can ship all its data as static files.

| Need | Source | Notes |
| --- | --- | --- |
| Isotopes, half-lives, decay modes, abundance | [IAEA LiveChart API](https://nds.iaea.org/relnsd/vcharthtml/api_v0_guide.html) | CSV. The [IAEA terms of use](https://nucleus.iaea.org/Pages/Others/Terms-Of-Use.aspx) allow use in free and commercial products with credit to the IAEA, as long as no IAEA endorsement is implied |
| Molecule names, formulas, structures | [PubChem](https://pubchem.ncbi.nlm.nih.gov/docs/programmatic-access) | Limit of 5 requests per second. Fetch once and store |
| Structure matching and 2D drawings | [RDKit.js](https://github.com/rdkit/rdkit-js) | BSD 3-Clause. Optional for 25 molecules |
