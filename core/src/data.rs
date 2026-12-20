//! The element and molecule data, read from the same JSON files as the web game.
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::OnceLock;

#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LongestLived {
    pub neutrons: u32,
    pub half_life_seconds: f64,
}

#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Element {
    pub protons: u32,
    pub symbol: String,
    pub name: String,
    /// Every neutron count that gives a stable nucleus.
    pub stable_neutrons: Vec<u32>,
    /// Neutron count of the most common stable isotope, or of the longest-lived one if none is stable.
    pub common_neutrons: u32,
    /// Only for elements with no stable isotope: the form that lasts longest.
    #[serde(default)]
    pub longest_lived: Option<LongestLived>,
    /// "metal", "noble gas" or "nonmetal".
    pub kind: String,
    /// Electrons per shell. For v2, not shown in v1.
    pub shells: Vec<u32>,
    /// How many bonds the atom makes in the Molecule Builder, or None if it joins none of the starter molecules.
    pub connection_points: Option<u32>,
    pub color: String,
    #[serde(default)]
    pub radius: Option<u32>,
}

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct Molecule {
    pub formula: String,
    pub name: String,
    pub smiles: String,
    pub fact: String,
}

#[derive(Deserialize)]
struct ElementsFile {
    elements: Vec<Element>,
}
#[derive(Deserialize)]
struct MoleculesFile {
    molecules: Vec<Molecule>,
}

pub struct Data {
    pub elements: Vec<Element>,
    pub molecules: Vec<Molecule>,
    by_symbol: HashMap<String, usize>,
    by_protons: HashMap<u32, usize>,
    by_id: HashMap<String, usize>,
    pub max_protons: u32,
    pub max_neutrons: u32,
    pub max_electrons: u32,
}

const ELEMENTS_JSON: &str = include_str!("../../data/elements.json");
const MOLECULES_JSON: &str = include_str!("../../data/molecules.json");

/// The game data, loaded once.
pub fn data() -> &'static Data {
    static DATA: OnceLock<Data> = OnceLock::new();
    DATA.get_or_init(|| {
        let elements = serde_json::from_str::<ElementsFile>(ELEMENTS_JSON).expect("data/elements.json").elements;
        let molecules = serde_json::from_str::<MoleculesFile>(MOLECULES_JSON).expect("data/molecules.json").molecules;
        let by_symbol = elements.iter().enumerate().map(|(i, e)| (e.symbol.clone(), i)).collect();
        let by_protons = elements.iter().enumerate().map(|(i, e)| (e.protons, i)).collect();
        let by_id = molecules.iter().enumerate().map(|(i, m)| (molecule_id(m), i)).collect();
        let max_protons = elements.iter().map(|e| e.protons).max().unwrap_or(0);
        let max_neutrons = elements.iter().flat_map(craft_neutrons).max().unwrap_or(0) + crate::rules::rules().bench.extra_neutrons;
        Data {
            elements,
            molecules,
            by_symbol,
            by_protons,
            by_id,
            max_protons,
            max_neutrons,
            max_electrons: max_protons + crate::rules::rules().bench.extra_electrons,
        }
    })
}

impl Data {
    pub fn by_symbol(&self, symbol: &str) -> Option<&Element> {
        self.by_symbol.get(symbol).map(|&i| &self.elements[i])
    }
    pub fn by_protons(&self, protons: u32) -> Option<&Element> {
        self.by_protons.get(&protons).map(|&i| &self.elements[i])
    }
    pub fn molecule(&self, id: &str) -> Option<&Molecule> {
        self.by_id.get(id).map(|&i| &self.molecules[i])
    }
}

/// Neutron counts the game accepts for an element: its stable isotopes, or, if it has none, its longest-lived isotope.
pub fn craft_neutrons(e: &Element) -> Vec<u32> {
    if !e.stable_neutrons.is_empty() {
        e.stable_neutrons.clone()
    } else {
        vec![
            e.longest_lived
                .as_ref()
                .expect("an element with no stable isotope has a longest-lived one")
                .neutrons,
        ]
    }
}

/// A stable id for a molecule, used in saves. Formulas are not unique, so use the name.
pub fn molecule_id(m: &Molecule) -> String {
    m.name.to_lowercase().split_whitespace().collect::<Vec<_>>().join("-")
}

/// Connection points for an element symbol, 0 for none.
pub fn points(symbol: &str) -> u32 {
    data().by_symbol(symbol).and_then(|e| e.connection_points).unwrap_or(0)
}
