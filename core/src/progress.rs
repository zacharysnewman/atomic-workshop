//! The player's progress: the same fields, and the same JSON, as `Progress` in `src/store.ts`.
use crate::data::{data, molecule_id};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Particle {
    #[serde(rename = "p")]
    Proton,
    #[serde(rename = "n")]
    Neutron,
    #[serde(rename = "e")]
    Electron,
}

pub const PARTICLES: [Particle; 3] = [Particle::Proton, Particle::Neutron, Particle::Electron];

impl Particle {
    /// The plural name, lower case: "protons".
    /// The particle's key in saves and in data/text.json.
    pub fn key(self) -> &'static str {
        match self {
            Particle::Proton => "p",
            Particle::Neutron => "n",
            Particle::Electron => "e",
        }
    }
    /// "protons", from data/text.json.
    pub fn name(self) -> String {
        crate::words::t(&format!("particles.{}.many", self.key()), &[])
    }
    /// "proton", from data/text.json.
    pub fn one(self) -> String {
        crate::words::t(&format!("particles.{}.one", self.key()), &[])
    }
}

/// "1 proton", "3 neutrons", like `particleWord` in `src/look.ts`.
pub fn particle_word(k: Particle, n: u64) -> String {
    format!("{n} {}", if n == 1 { k.one() } else { k.name() })
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Counts {
    pub p: u64,
    pub n: u64,
    pub e: u64,
}

impl Counts {
    pub fn get(&self, k: Particle) -> u64 {
        match k {
            Particle::Proton => self.p,
            Particle::Neutron => self.n,
            Particle::Electron => self.e,
        }
    }
    pub fn get_mut(&mut self, k: Particle) -> &mut u64 {
        match k {
            Particle::Proton => &mut self.p,
            Particle::Neutron => &mut self.n,
            Particle::Electron => &mut self.e,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    /// Particles in the inventory.
    pub particles: Counts,
    /// Particles in the atom on the Atom Builder bench.
    pub bench: Counts,
    /// Atoms in the inventory, by symbol.
    pub atoms: IndexMap<String, u64>,
    /// Elements discovered so far.
    pub own: Vec<String>,
    /// Molecules in the inventory, by id.
    pub molecules: IndexMap<String, u64>,
    /// Molecules discovered so far, by id.
    pub found: Vec<String>,
    /// Atoms sitting in the Molecule Builder.
    pub placed: Vec<String>,
    /// Particles collected over all runs.
    pub collected: u64,
    /// Things the player has tried, for level goals: "ion" and "unstable".
    pub flags: Vec<String>,
    /// Every isotope collected, such as "H-2".
    pub isotopes: Vec<String>,
    /// Levels whose completion has been celebrated.
    pub levels_shown: u64,
}

/// The localStorage key the web game saves under.
pub const SAVE_KEY: &str = "atom-workshop-v1";

/// A positive whole number, or 0 for anything else, like `count()` in `src/store.ts`.
fn count(v: Option<&Value>) -> u64 {
    match v.and_then(Value::as_f64) {
        Some(n) if n.is_finite() && n > 0.0 => n.floor() as u64,
        _ => 0,
    }
}

fn counts(v: Option<&Value>, valid: impl Fn(&str) -> bool) -> IndexMap<String, u64> {
    let mut out = IndexMap::new();
    if let Some(Value::Object(o)) = v {
        for (k, n) in o {
            let n = count(Some(n));
            if valid(k) && n > 0 {
                out.insert(k.clone(), n);
            }
        }
    }
    out
}

/// The strings in a list that pass `valid`, without repeats, in their first order.
fn strings(v: Option<&Value>, valid: impl Fn(&str) -> bool) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    if let Some(Value::Array(a)) = v {
        for s in a.iter().filter_map(Value::as_str) {
            if valid(s) && !out.iter().any(|x| x == s) {
                out.push(s.to_string());
            }
        }
    }
    out
}

fn is_isotope(s: &str) -> bool {
    let Some((symbol, mass)) = s.split_once('-') else { return false };
    let c: Vec<char> = symbol.chars().collect();
    let shape = matches!(c.as_slice(), [a] if a.is_ascii_uppercase()) || matches!(c.as_slice(), [a, b] if a.is_ascii_uppercase() && b.is_ascii_lowercase());
    shape && !mass.is_empty() && mass.chars().all(|d| d.is_ascii_digit()) && data().by_symbol(symbol).is_some()
}

/// Reads a save, dropping anything unknown, like `parseProgress` in `src/store.ts`. A broken save starts fresh.
/// The prototype saved molecules by formula, so those are mapped to ids.
pub fn parse_progress(raw: Option<&str>) -> Progress {
    let mut progress = Progress::default();
    let Some(raw) = raw.filter(|r| !r.is_empty()) else { return progress };
    let Ok(o) = serde_json::from_str::<Value>(raw) else { return progress };
    if o.is_null() {
        return progress;
    }
    let d = data();
    let known = |s: &str| d.by_symbol(s).is_some();
    let field = |k: &str| o.get(k);
    if let Some(p @ Value::Object(_)) = field("particles") {
        progress.particles = Counts {
            p: count(p.get("p")),
            n: count(p.get("n")),
            e: count(p.get("e")),
        };
    }
    if let Some(b @ Value::Object(_)) = field("bench") {
        progress.bench = Counts {
            p: count(b.get("p")).min(d.max_protons as u64),
            n: count(b.get("n")).min(d.max_neutrons as u64),
            e: count(b.get("e")).min(d.max_electrons as u64),
        };
    }
    progress.own = strings(field("own"), known);
    if let Some(Value::Array(found)) = field("found") {
        let mut ids: Vec<String> = vec![];
        for f in found.iter().filter_map(Value::as_str) {
            let id = if d.molecule(f).is_some() {
                Some(f.to_string())
            } else {
                let by_formula: Vec<_> = d.molecules.iter().filter(|m| m.formula == f).collect();
                (by_formula.len() == 1).then(|| molecule_id(by_formula[0]))
            };
            if let Some(id) = id {
                if !ids.contains(&id) {
                    ids.push(id);
                }
            }
        }
        progress.found = ids;
    }
    match field("atoms") {
        // Older saves unlocked atoms for good. Give a few of each instead.
        None => {
            for s in &progress.own {
                progress.atoms.insert(s.clone(), crate::rules::rules().save.migrated_atoms);
            }
        }
        atoms => progress.atoms = counts(atoms, known),
    }
    progress.molecules = counts(field("molecules"), |k| d.molecule(k).is_some());
    if let Some(Value::Array(placed)) = field("placed") {
        for s in placed.iter().filter_map(Value::as_str).filter(|s| known(s)) {
            *progress.atoms.entry(s.to_string()).or_insert(0) += 1;
        }
    }
    // Anything in the inventory counts as discovered.
    for s in progress.atoms.keys() {
        if !progress.own.contains(s) {
            progress.own.push(s.clone());
        }
    }
    for id in progress.molecules.keys() {
        if !progress.found.contains(id) {
            progress.found.push(id.clone());
        }
    }
    progress.collected = count(field("collected"));
    progress.flags = strings(field("flags"), |s| s == "ion" || s == "unstable");
    progress.isotopes = strings(field("isotopes"), is_isotope);
    // Saves from before levels existed don't celebrate the levels they had already finished.
    let complete = crate::levels::levels_complete(&progress) as u64;
    progress.levels_shown = match field("levelsShown") {
        None => complete,
        v => count(v).min(complete),
    };
    progress
}
