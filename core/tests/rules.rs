//! Levels, saves, geometry and the Particle Collector, tested from Rust. The web game's unit tests
//! (tests/unit in the repository) also run against this crate through WebAssembly.
use atomic_core::chem::parse_smiles;
use atomic_core::collector::{create_game, start, step, GameEvent, Input, Status};
use atomic_core::data::data;
use atomic_core::geometry::{angle, describe_shape, layout};
use atomic_core::levels::{current_level, level_view, levels, levels_complete, GoalData};
use atomic_core::progress::{parse_progress, Progress};

#[test]
fn levels_name_real_elements_and_molecules_and_read_plainly() {
    let d = data();
    assert_eq!(levels().len(), 5);
    let p = Progress::default();
    for (i, l) in levels().iter().enumerate() {
        for g in &l.goals {
            match g {
                GoalData::Craft { elements } => assert!(elements.iter().all(|s| d.by_symbol(s).is_some()), "{elements:?}"),
                GoalData::Make { molecules, .. } => assert!(molecules.iter().all(|m| d.molecule(m).is_some()), "{molecules:?}"),
                _ => {}
            }
        }
        let v = level_view(i, &p).unwrap();
        let text = format!(
            "{} {} {}",
            v.intro,
            v.learned,
            v.goals.iter().map(|g| format!("{} {}", g.label, g.hint)).collect::<String>()
        );
        for word in [" want", " need", "shell", "valence"] {
            assert!(!text.to_lowercase().contains(word), "level {}: {word}", i + 1);
        }
    }
    assert_eq!(current_level(&p).unwrap().goals[0].hint, "In the Particle Collector, start a run. 10 to go.");
}

#[test]
fn saves_are_read_safely() {
    assert_eq!(parse_progress(None), Progress::default());
    assert_eq!(parse_progress(Some("{oops")), Progress::default());
    let p = parse_progress(Some(r#"{"own":["H","O"],"found":["H2O"],"placed":["C"],"collected":12.7,"flags":["ion","x"]}"#));
    assert_eq!(p.found, vec!["water"]);
    assert_eq!(p.atoms.get("H"), Some(&2));
    assert_eq!(p.atoms.get("C"), Some(&1));
    assert_eq!(p.own, vec!["H", "O", "C"]);
    assert_eq!(p.collected, 12);
    assert_eq!(p.flags, vec!["ion"]);
    assert_eq!(levels_complete(&p), 0);
}

#[test]
fn water_is_bent_and_methane_tetrahedral() {
    let water = parse_smiles("O").unwrap();
    let pos = layout(&water, |_, _| 100.0);
    assert!((angle(&pos, 1, 0, 2) - 104.5).abs() < 0.01);
    assert_eq!(describe_shape(&water), "Bent, with bonds about 104.5° apart.");
    let methane = parse_smiles("C").unwrap();
    assert_eq!(describe_shape(&methane), "Tetrahedral, with bonds about 109.5° apart.");
}

#[test]
fn the_collector_plays_the_same_for_a_seed() {
    let run = || {
        let mut g = create_game(42, false);
        start(&mut g);
        let mut collected = 0;
        for i in 0..3000 {
            let target = 60.0 + (i % 240) as f64;
            for e in step(
                &mut g,
                1.0 / 60.0,
                Input {
                    dir: 0.0,
                    target_x: Some(target),
                },
            ) {
                if matches!(e, GameEvent::Collect { .. }) {
                    collected += 1;
                }
            }
            if g.status != Status::Playing {
                break;
            }
        }
        (collected, g.run, g.wave)
    };
    let a = run();
    assert!(a.0 > 0, "sweeping the collector collects particles");
    assert_eq!(a, run());
}
