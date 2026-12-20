//! The five levels, read from data/levels.json, like `src/levels.ts`. Goals are hints only: nothing waits for them.
use crate::data::{craft_neutrons, data, Molecule};
use crate::progress::Progress;
use crate::text::{and_list, sub};
use crate::words::{n as n_, t};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

/// One goal as written in data/levels.json.
#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum GoalData {
    Collect {
        count: u64,
    },
    Craft {
        elements: Vec<String>,
    },
    Flag {
        flag: String,
        label: String,
        hint: String,
    },
    Isotopes {
        label: String,
        hint: String,
    },
    Make {
        molecules: Vec<String>,
        #[serde(default)]
        tip: String,
    },
}

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct LevelData {
    pub title: String,
    pub intro: String,
    pub learned: String,
    pub goals: Vec<GoalData>,
}

#[derive(Deserialize)]
struct LevelsFile {
    levels: Vec<LevelData>,
}

pub fn levels() -> &'static [LevelData] {
    static LEVELS: OnceLock<Vec<LevelData>> = OnceLock::new();
    LEVELS.get_or_init(|| {
        serde_json::from_str::<LevelsFile>(include_str!("../../data/levels.json"))
            .expect("data/levels.json")
            .levels
    })
}

/// Particles collected over all runs needed for level 1.
pub fn first_particles() -> u64 {
    levels()[0]
        .goals
        .iter()
        .find_map(|g| match g {
            GoalData::Collect { count } => Some(*count),
            _ => None,
        })
        .unwrap_or(0)
}

fn known(p: &Progress, s: &str) -> bool {
    p.own.iter().any(|x| x == s)
}

fn element_name(p: &Progress, s: &str) -> String {
    let el = data().by_symbol(s).expect("level element");
    if known(p, s) {
        el.name.to_lowercase()
    } else {
        t("verdict.unknownLabel", &[("protons", el.protons.to_string())])
    }
}

/// The element's name at the start of a sentence.
fn element_title(p: &Progress, s: &str) -> String {
    let el = data().by_symbol(s).expect("level element");
    if known(p, s) {
        el.name.clone()
    } else {
        t("goal.unknownName", &[("protons", el.protons.to_string())])
    }
}

fn molecule(id: &str) -> &'static Molecule {
    data()
        .molecule(id)
        .unwrap_or_else(|| panic!("data/levels.json names an unknown molecule: {id}"))
}

fn craft_hint(p: &Progress, s: &str) -> String {
    let el = data().by_symbol(s).expect("level element");
    let z = el.protons;
    let n = *craft_neutrons(el).iter().min().unwrap() as u64;
    let (z64, part, bench) = (z as u64, &p.particles, &p.bench);
    let enough = part.p + bench.p >= z64 && part.e + bench.e >= z64 && part.n + bench.n >= n;
    if !enough {
        return n_("goal.craftCollect", z as i64, &[("Name", element_title(p, s))]);
    }
    n_("goal.craftBuild", z as i64, &[])
}

/// Atoms still to build before this molecule can be made, counting atoms on the workspace, in formula order.
pub fn atoms_short(p: &Progress, m: &Molecule) -> Vec<(String, u64)> {
    crate::craft::recipe(m)
        .into_iter()
        .filter_map(|(s, n)| {
            let have = p.atoms.get(&s).copied().unwrap_or(0) + p.placed.iter().filter(|x| **x == s).count() as u64;
            (have < n).then(|| (s, n - have))
        })
        .collect()
}

/// True when some element has been collected with two different neutron counts.
pub fn has_isotopes(p: &Progress) -> bool {
    let mut seen: HashMap<&str, HashSet<&str>> = HashMap::new();
    for iso in &p.isotopes {
        let symbol = iso.split('-').next().unwrap_or("");
        seen.entry(symbol).or_default().insert(iso);
    }
    seen.values().any(|set| set.len() > 1)
}

impl GoalData {
    pub fn id(&self) -> String {
        match self {
            GoalData::Collect { .. } => "collect".into(),
            GoalData::Craft { elements } => format!("craft-{}", elements.join("-")),
            GoalData::Flag { flag, .. } => flag.clone(),
            GoalData::Isotopes { .. } => "isotopes".into(),
            GoalData::Make { molecules, .. } => format!("make-{}", molecules.join("-")),
        }
    }

    pub fn done(&self, p: &Progress) -> bool {
        match self {
            GoalData::Collect { count } => p.collected >= *count,
            GoalData::Craft { elements } => elements.iter().all(|s| known(p, s)),
            GoalData::Flag { flag, .. } => p.flags.contains(flag),
            GoalData::Isotopes { .. } => has_isotopes(p),
            GoalData::Make { molecules, .. } => molecules.iter().all(|id| p.found.contains(id)),
        }
    }

    /// What to do. Element names stay hidden until discovered.
    pub fn label(&self, p: &Progress) -> String {
        match self {
            GoalData::Collect { count } => t("goal.collect", &[("count", count.to_string())]),
            GoalData::Craft { elements } => t(
                "goal.craft",
                &[("elements", and_list(&elements.iter().map(|s| element_name(p, s)).collect::<Vec<_>>()))],
            ),
            GoalData::Flag { label, .. } | GoalData::Isotopes { label, .. } => label.clone(),
            GoalData::Make { molecules, .. } => {
                let names: Vec<String> = molecules
                    .iter()
                    .map(|id| molecule(id))
                    .map(|m| t("goal.molecule", &[("name", m.name.to_lowercase()), ("formula", sub(&m.formula))]))
                    .collect();
                t("goal.make", &[("molecules", and_list(&names))])
            }
        }
    }

    /// What to do next, shown while this is the next goal.
    pub fn hint(&self, p: &Progress) -> String {
        match self {
            GoalData::Collect { count } => t("goal.collectHint", &[("left", count.saturating_sub(p.collected).to_string())]),
            GoalData::Craft { elements } => craft_hint(p, elements.iter().find(|s| !known(p, s)).unwrap_or(&elements[0])),
            GoalData::Flag { hint, .. } | GoalData::Isotopes { hint, .. } => hint.clone(),
            GoalData::Make { molecules, tip } => {
                let mols: Vec<&Molecule> = molecules.iter().map(|id| molecule(id)).collect();
                let m = mols.iter().find(|m| !p.found.contains(&crate::data::molecule_id(m))).unwrap_or(&mols[0]);
                let missing: Vec<String> = atoms_short(p, m)
                    .iter()
                    .map(|(s, n)| t("goal.atomCount", &[("n", n.to_string()), ("name", element_name(p, s))]))
                    .collect();
                if !missing.is_empty() {
                    let missing = missing.join(&t("words.and", &[]));
                    return t("goal.atomsShort", &[("Name", m.name.clone()), ("missing", missing)]);
                }
                t(
                    "goal.makeHint",
                    &[("name", m.name.to_lowercase()), ("formula", sub(&m.formula)), ("tip", tip.clone())],
                )
            }
        }
    }
}

pub fn level_done(level: &LevelData, p: &Progress) -> bool {
    level.goals.iter().all(|g| g.done(p))
}

/// How many levels are complete, counting in order from level 1.
pub fn levels_complete(p: &Progress) -> usize {
    levels().iter().take_while(|l| level_done(l, p)).count()
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct GoalView {
    pub id: String,
    pub done: bool,
    pub label: String,
    pub hint: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LevelView {
    pub number: usize,
    pub title: String,
    pub intro: String,
    pub learned: String,
    pub goals: Vec<GoalView>,
    /// Index of the next goal to do, if any is left.
    pub next: Option<usize>,
}

/// Everything the screen shows about one level, for this progress.
pub fn level_view(index: usize, p: &Progress) -> Option<LevelView> {
    let l = levels().get(index)?;
    let goals: Vec<GoalView> = l
        .goals
        .iter()
        .map(|g| GoalView {
            id: g.id(),
            done: g.done(p),
            label: g.label(p),
            hint: g.hint(p),
        })
        .collect();
    let next = goals.iter().position(|g| !g.done);
    Some(LevelView {
        number: index + 1,
        title: l.title.clone(),
        intro: l.intro.clone(),
        learned: l.learned.clone(),
        goals,
        next,
    })
}

/// The element the current level asks the player to craft next, for the Atom Builder's proton guide: its proton
/// count, and a tap pitch that rises as the protons on the bench get closer to it. None when no goal asks for one.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ProtonGuide {
    pub target: u32,
    pub pitch: f64,
}

pub fn proton_guide(p: &Progress) -> Option<ProtonGuide> {
    let level = levels().get(levels_complete(p))?;
    let target = level.goals.iter().find_map(|g| match g {
        GoalData::Craft { elements } => elements.iter().find(|s| !known(p, s)),
        _ => None,
    })?;
    let protons = data().by_symbol(target)?.protons;
    let pitch = crate::chem::closeness_pitch(p.bench.p as i64 - protons as i64);
    Some(ProtonGuide { target: protons, pitch })
}

/// The level being played, or None when all are complete.
pub fn current_level(p: &Progress) -> Option<LevelView> {
    level_view(levels_complete(p), p)
}
