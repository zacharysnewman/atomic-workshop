//! One test per element and per molecule, like tests/unit in the web game.
use atomic_core::bench::{collect_atom, max_collect};
use atomic_core::chem::{analyse, judge_atom, parse_smiles, Analysis, AtomStatus};
use atomic_core::craft::{collect_molecules, recipe};
use atomic_core::data::{craft_neutrons, data, molecule_id};
use atomic_core::progress::{Counts, Progress};
use std::collections::HashSet;

#[test]
fn every_element_can_be_built_and_collected() {
    let d = data();
    assert_eq!(d.elements.len(), 118);
    for el in &d.elements {
        let p = el.protons as i64;
        let none = HashSet::new();
        for n in craft_neutrons(el) {
            let v = judge_atom(p, n as i64, p, &none);
            assert_eq!(v.status, AtomStatus::Ready, "{} with {n} neutrons", el.name);
            assert_eq!(v.radioactive, el.longest_lived.is_some(), "{}", el.name);
            // The name stays a surprise until the element is found.
            assert!(!v.message.contains(&el.name), "{}", el.name);
        }
        let lo = *craft_neutrons(el).iter().min().unwrap() as i64;
        if lo > 0 {
            assert_eq!(judge_atom(p, lo - 1, p, &none).status, AtomStatus::TooFewNeutrons, "{}", el.name);
        }
        assert_eq!(
            judge_atom(p, el.common_neutrons as i64, p + 1, &none).status,
            AtomStatus::Charged,
            "{}",
            el.name
        );

        let n = el.common_neutrons as u64;
        let mut progress = Progress {
            bench: Counts { p: p as u64, n, e: p as u64 },
            particles: Counts { p: p as u64, n, e: p as u64 },
            ..Default::default()
        };
        assert_eq!(max_collect(&progress), 2, "{}", el.name);
        let c = collect_atom(&mut progress, 2).unwrap();
        assert!(c.first && c.made == 2, "{}", el.name);
        assert!(c.message.starts_with(&format!("{} is in your inventory.", el.name)), "{}", c.message);
        assert_eq!(progress.atoms[&el.symbol], 2);
        assert_eq!(progress.particles, Counts::default());
    }
}

#[test]
fn every_molecule_is_recognised_and_collected() {
    let d = data();
    assert_eq!(d.molecules.len(), 25);
    for m in &d.molecules {
        let id = molecule_id(m);
        let g = parse_smiles(&m.smiles).unwrap();
        assert_eq!(analyse(&g), Analysis::Known { molecule: id.clone() }, "{}", m.name);
        let mut progress = Progress::default();
        for (s, n) in recipe(m) {
            progress.atoms.insert(s, n * 2);
        }
        let c = collect_molecules(&mut progress, m, 3);
        assert!(c.ok, "{}", m.name);
        assert_eq!(progress.molecules[&id], 3);
        assert!(progress.atoms.values().all(|&n| n == 0), "{}", m.name);
        assert!(!collect_molecules(&mut progress, m, 2).ok, "{}", m.name);
    }
}
