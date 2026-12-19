//! Moving particles between the inventory and the atom on the bench, like `src/bench.ts`.
use crate::chem::{judge_atom, AtomVerdict};
use crate::data::data;
use crate::progress::{particle_word, Counts, Particle, Progress, PARTICLES};
use crate::text::and_list;
use serde::Serialize;
use std::collections::HashSet;

fn limit(k: Particle) -> u64 {
    let d = data();
    (match k {
        Particle::Proton => d.max_protons,
        Particle::Neutron => d.max_neutrons,
        Particle::Electron => d.max_electrons,
    }) as u64
}

fn heaviest() -> String {
    let d = data();
    d.by_protons(d.max_protons).unwrap().name.to_lowercase()
}

pub fn verdict(progress: &Progress) -> AtomVerdict {
    let owned: HashSet<String> = progress.own.iter().cloned().collect();
    judge_atom(progress.bench.p as i64, progress.bench.n as i64, progress.bench.e as i64, &owned)
}

/// Records what the player has tried with the atom on the bench, for the level goals: an unstable nucleus
/// ("unstable") and a stable atom with a charge ("ion"). Returns true if a new flag was added.
pub fn note_tried(progress: &mut Progress) -> bool {
    let v = verdict(progress);
    let b = progress.bench;
    let mut tried = vec![];
    if b.p > 0 && !v.stable && v.element.is_some() {
        tried.push("unstable");
    }
    if b.p > 0 && b.e > 0 && v.stable && v.charge != 0 {
        tried.push("ion");
    }
    let mut added = false;
    for f in tried {
        if !progress.flags.iter().any(|x| x == f) {
            progress.flags.push(f.to_string());
            added = true;
        }
    }
    added
}

/// Adds (`add` true) or removes one particle. Returns a message saying what went wrong, or None if it worked.
pub fn move_particle(progress: &mut Progress, k: Particle, add: bool) -> Option<String> {
    let d = data();
    let name = k.name();
    if add {
        if progress.bench.get(k) >= limit(k) {
            return Some(match k {
                Particle::Proton => format!(
                    "This game stops at {} protons, which is {}. Take some away to make a lighter element.",
                    d.max_protons,
                    heaviest()
                ),
                Particle::Neutron => format!(
                    "{} neutrons is the most this game allows: even the heaviest element, {}, needs only {}. Take some away; the message above says how many.",
                    d.max_neutrons,
                    heaviest(),
                    d.max_neutrons - 2
                ),
                Particle::Electron => format!("That's as many {name} as this game allows. Take some away."),
            });
        }
        if progress.particles.get(k) == 0 {
            return Some(format!(
                "You have no {name} left. Collect more in the Particle Collector, or take some off this atom."
            ));
        }
        *progress.particles.get_mut(k) -= 1;
        *progress.bench.get_mut(k) += 1;
    } else {
        if progress.bench.get(k) == 0 {
            return Some(format!("This atom has no {name} to take away. Add some first."));
        }
        *progress.bench.get_mut(k) -= 1;
        *progress.particles.get_mut(k) += 1;
    }
    None
}

/// Puts every particle on the bench back in the inventory.
pub fn empty_bench(progress: &mut Progress) {
    for k in PARTICLES {
        *progress.particles.get_mut(k) += progress.bench.get(k);
    }
    progress.bench = Counts::default();
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Collected {
    pub element: String,
    pub neutrons: u64,
    /// True the first time this element is made.
    pub first: bool,
    /// How many atoms were made.
    pub made: u64,
    pub message: String,
}

/// How many copies of the atom on the bench can be collected at once: the one on the bench, plus as many more
/// as the particles in the inventory allow. 0 when the bench can't be collected.
pub fn max_collect(progress: &Progress) -> u64 {
    if verdict(progress).collect.is_none() {
        return 0;
    }
    let (b, p) = (&progress.bench, &progress.particles);
    1 + PARTICLES.iter().filter(|&&k| b.get(k) > 0).map(|&k| p.get(k) / b.get(k)).min().unwrap_or(0)
}

/// Collects the atom on the bench, and `count - 1` more built from the inventory, limited by `max_collect`.
pub fn collect_atom(progress: &mut Progress, count: u64) -> Option<Collected> {
    let v = verdict(progress);
    let symbol = v.collect?;
    let made = count.min(max_collect(progress)).max(1);
    let el = data().by_symbol(&symbol).unwrap();
    let bench = progress.bench;
    let used: Vec<String> = PARTICLES
        .iter()
        .filter(|&&k| bench.get(k) > 0)
        .map(|&k| particle_word(k, bench.get(k) * made))
        .collect();
    let used_text = and_list(&used);
    let first = !progress.own.contains(&symbol);
    if first {
        progress.own.push(symbol.clone());
    }
    for k in PARTICLES {
        *progress.particles.get_mut(k) -= bench.get(k) * (made - 1);
    }
    let have = progress.atoms.get(&symbol).copied().unwrap_or(0) + made;
    progress.atoms.insert(symbol.clone(), have);
    let neutrons = bench.n;
    let iso = format!("{symbol}-{}", el.protons as u64 + neutrons);
    if !progress.isotopes.contains(&iso) {
        progress.isotopes.push(iso);
    }
    progress.bench = Counts::default();
    let name = el.name.to_lowercase();
    let message = match (first, made) {
        (true, 1) => format!("{} is in your inventory. Building it used {used_text}. Build it again to make more.", el.name),
        (true, _) => format!("{} is in your inventory. You made {made} atoms, which used {used_text}.", el.name),
        (false, 1) => format!("Another {name} atom. You now have {have}. Building it used {used_text}."),
        (false, _) => format!("{made} more {name} atoms. You now have {have}. Building them used {used_text}."),
    };
    Some(Collected {
        element: symbol,
        neutrons,
        first,
        made,
        message,
    })
}

/// Puts the last atom built back on the bench, taking its particles from the inventory.
/// Returns a message saying what went wrong, or None if it worked.
pub fn build_again(progress: &mut Progress, recipe: Counts) -> Option<String> {
    empty_bench(progress);
    let short: Vec<Particle> = PARTICLES.into_iter().filter(|&k| progress.particles.get(k) < recipe.get(k)).collect();
    if !short.is_empty() {
        let missing = short
            .iter()
            .map(|&k| particle_word(k, recipe.get(k) - progress.particles.get(k)))
            .collect::<Vec<_>>()
            .join(" and ");
        return Some(format!(
            "You are {missing} short of building that again. Collect more in the Particle Collector."
        ));
    }
    for k in PARTICLES {
        *progress.particles.get_mut(k) -= recipe.get(k);
    }
    progress.bench = recipe;
    None
}
