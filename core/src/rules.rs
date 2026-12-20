//! Tuning numbers from data/rules.json: the collector's sizes and speeds, the workspace limits and layout, the bench limits.
use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PerParticle {
    pub proton: f64,
    pub neutron: f64,
    pub electron: f64,
}

/// How the formation moves while it waits: it sways side to side and breathes, spreading out and drawing in.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Formation {
    /// Side-to-side sway, in game units, and its speed in radians per second.
    pub sway: f64,
    pub sway_speed: f64,
    /// How far the grid spreads at its widest, as a fraction of its size, and the breathing speed.
    pub breathe: f64,
    pub breathe_speed: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Collector {
    pub width: f64,
    pub height: f64,
    pub ship_from_bottom: f64,
    pub ship_radius: f64,
    pub shields: i64,
    pub ship_speed_keys: f64,
    pub ship_speed_pointer: f64,
    pub shot_speed: f64,
    pub shot_interval: f64,
    /// The collector holds fire while this many shots are on screen.
    pub max_shots: usize,
    pub invulnerable: f64,
    pub wave_pause: f64,
    pub cols: usize,
    pub col_gap: f64,
    pub row_gap: f64,
    pub top: f64,
    pub formation: Formation,
    pub radius: PerParticle,
    /// Electrons are light and quick, neutrons slow.
    pub dive_speed: PerParticle,
}

impl Collector {
    pub fn ship_y(&self) -> f64 {
        self.height - self.ship_from_bottom
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BondLength {
    pub gap: f64,
    pub shorter_per_order: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Angles {
    pub straight: f64,
    pub bent_like_water: f64,
    pub flat: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub max_atoms: usize,
    pub history: usize,
    pub max_bond_order: u32,
    pub bond_length: BondLength,
    pub angles: Angles,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bench {
    /// How far past the heaviest element's neutrons and electrons the bench goes.
    pub extra_neutrons: u32,
    pub extra_electrons: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Save {
    /// Atoms given for each element discovered in a save from before atoms were counted.
    pub migrated_atoms: u64,
}

#[derive(Debug, Deserialize)]
pub struct Rules {
    pub collector: Collector,
    pub workspace: Workspace,
    pub bench: Bench,
    pub save: Save,
}

/// The rules, loaded once.
pub fn rules() -> &'static Rules {
    static R: OnceLock<Rules> = OnceLock::new();
    R.get_or_init(|| serde_json::from_str(include_str!("../../data/rules.json")).expect("data/rules.json is valid"))
}
