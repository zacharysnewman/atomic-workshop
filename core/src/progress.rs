//! The player's progress: the same fields, and the same JSON, as `Progress` in `src/store.ts`.
//! Reading old saves (`parseProgress`) comes with the levels in a later step.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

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
    pub fn name(self) -> &'static str {
        match self {
            Particle::Proton => "protons",
            Particle::Neutron => "neutrons",
            Particle::Electron => "electrons",
        }
    }
    pub fn one(self) -> &'static str {
        match self {
            Particle::Proton => "proton",
            Particle::Neutron => "neutron",
            Particle::Electron => "electron",
        }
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
    pub atoms: BTreeMap<String, u64>,
    /// Elements discovered so far.
    pub own: Vec<String>,
    /// Molecules in the inventory, by id.
    pub molecules: BTreeMap<String, u64>,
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
