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

/// Every text key the core names exists in data/text.json, and a key read by count has `one` and `many` forms.
#[test]
fn every_text_key_the_core_uses_exists() {
    let text: serde_json::Value = serde_json::from_str(include_str!("../../data/text.json")).unwrap();
    let find = |key: &str| key.split('.').try_fold(&text, |node, part| node.get(part));
    let sources = [
        include_str!("../src/bench.rs"),
        include_str!("../src/chem.rs"),
        include_str!("../src/craft.rs"),
        include_str!("../src/geometry.rs"),
        include_str!("../src/levels.rs"),
        include_str!("../src/progress.rs"),
        include_str!("../src/text.rs"),
        include_str!("../src/workspace.rs"),
    ];
    let mut checked = 0;
    for src in sources {
        for call in ["t(", "n(", "n_(", "item("] {
            for (at, _) in src.match_indices(call) {
                if src[..at].chars().last().is_some_and(|c| c.is_alphanumeric() || c == '_') {
                    continue;
                }
                let Some(rest) = src[at + call.len()..].trim_start().strip_prefix('"') else {
                    continue;
                };
                let key = &rest[..rest.find('"').unwrap()];
                let node = find(key).unwrap_or_else(|| panic!("{key} is missing from data/text.json"));
                if call.starts_with('n') {
                    assert!(node["one"].is_string() && node["many"].is_string(), "{key} needs one and many");
                } else if call == "t(" {
                    assert!(node.is_string(), "{key} is not a single text");
                }
                checked += 1;
            }
        }
    }
    assert!(checked > 60, "only {checked} keys found");
    // Keys the core builds from parts.
    for k in ["p", "n", "e"] {
        assert!(find(&format!("particles.{k}.one")).is_some() && find(&format!("particles.{k}.many")).is_some());
    }
    for unit in [
        "billionBillionYears",
        "billionYears",
        "millionYears",
        "years",
        "days",
        "hours",
        "minutes",
        "seconds",
        "milliseconds",
        "microseconds",
    ] {
        assert!(find(&format!("halfLife.{unit}")).is_some(), "halfLife.{unit}");
    }
    for shape in ["linear", "trigonalPlanar", "bent", "tetrahedral", "trigonalPyramidal"] {
        assert!(find(&format!("shape.names.{shape}.name")).is_some() && find(&format!("shape.names.{shape}.inline")).is_some());
    }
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

#[test]
fn notes_ions_and_unstable_nuclei_once() {
    use atomic_core::bench::note_tried;
    let mut p = atomic_core::progress::Progress::default();
    p.bench = atomic_core::progress::Counts { p: 1, n: 0, e: 1 };
    assert!(!note_tried(&mut p), "neutral hydrogen is neither");
    p.bench = atomic_core::progress::Counts { p: 2, n: 2, e: 1 };
    assert!(note_tried(&mut p));
    assert_eq!(p.flags, ["ion"]);
    assert!(!note_tried(&mut p), "noted only once");
    p.bench = atomic_core::progress::Counts { p: 1, n: 5, e: 1 };
    assert!(note_tried(&mut p));
    assert_eq!(p.flags, ["ion", "unstable"]);
}

mod workspace {
    use atomic_core::progress::Progress;
    use atomic_core::workspace::{Action, Workspace};

    fn with_atoms(list: &[(&str, u64)]) -> Progress {
        let mut p = Progress::default();
        for (s, n) in list {
            p.atoms.insert(s.to_string(), *n);
            p.own.push(s.to_string());
        }
        p
    }

    #[test]
    fn builds_and_collects_water() {
        let mut p = with_atoms(&[("H", 4), ("O", 3)]);
        let mut ws = Workspace::default();
        let r = ws.act(&mut p, Action::Add { el: "O".into() });
        assert_eq!(r.feel.as_deref(), Some("place"));
        assert_eq!(r.say.unwrap(), "Oxygen has two connection points. Add another atom to connect it to.");
        ws.act(&mut p, Action::Add { el: "H".into() });
        ws.act(&mut p, Action::Add { el: "H".into() });
        assert_eq!(p.placed, ["O", "H", "H"]);
        assert_eq!(p.atoms["H"], 2);
        let r = ws.act(&mut p, Action::Join { a: 1, b: 2 });
        assert_eq!(r.feel.as_deref(), Some("bond"));
        assert!(r
            .say
            .unwrap()
            .starts_with("Joined, but not finished. Oxygen still has one free connection point."));
        let r = ws.act(&mut p, Action::TapAtom { id: 3 });
        assert_eq!(ws.sel, Some(3));
        assert_eq!(r.say.unwrap(), "Hydrogen selected. Tap another atom to join them.");
        let r = ws.act(&mut p, Action::TapAtom { id: 1 });
        assert_eq!(r.feel.as_deref(), Some("ready"));
        assert!(r.reset_count);
        assert_eq!(ws.view(&p).max, 2, "the one built plus one from the inventory");
        let r = ws.act(&mut p, Action::Collect { count: 2 });
        assert_eq!(r.discovered.as_deref(), Some("water"));
        assert_eq!(p.molecules["water"], 2);
        assert_eq!(p.atoms["H"], 0);
        assert!(p.placed.is_empty());
        assert!(ws.won.is_some());
        // The next atom clears the finished molecule away.
        ws.act(&mut p, Action::Add { el: "O".into() });
        assert_eq!(ws.atoms.len(), 1);
        assert!(ws.won.is_none());
    }

    #[test]
    fn refusals_say_why_and_undo_gives_atoms_back() {
        let mut p = with_atoms(&[("H", 3), ("He", 1)]);
        let mut ws = Workspace::default();
        let r = ws.act(&mut p, Action::Add { el: "He".into() });
        assert_eq!(r.feel.as_deref(), Some("deny"));
        assert!(r.say.unwrap().contains("almost never forms bonds"));
        let r = ws.act(&mut p, Action::Collect { count: 1 });
        assert_eq!(r.feel.as_deref(), Some("deny"));
        assert_eq!(r.say.unwrap(), "Nothing to collect yet. Place atoms and join them into a molecule first.");
        for _ in 0..3 {
            ws.act(&mut p, Action::Add { el: "H".into() });
        }
        let r = ws.act(&mut p, Action::Add { el: "H".into() });
        assert_eq!(r.say.unwrap(), "You have no hydrogen atoms left. Build more in the Atom Builder.");
        ws.act(&mut p, Action::Join { a: 1, b: 2 });
        let r = ws.act(&mut p, Action::Join { a: 3, b: 1 });
        assert_eq!(r.shake, Some(1));
        assert!(r.say.unwrap().starts_with("Hydrogen has one connection point, and it is already used."));
        let r = ws.act(&mut p, Action::TapBond { index: 0 });
        assert_eq!(r.feel.as_deref(), Some("break"));
        assert!(ws.bonds.is_empty());
        ws.act(&mut p, Action::Undo);
        assert_eq!(ws.bonds.len(), 1);
        ws.act(&mut p, Action::Clear);
        assert_eq!(p.atoms["H"], 3);
        assert!(ws.atoms.is_empty());
    }

    #[test]
    fn layout_keeps_atoms_inside_and_bonds_near_their_length() {
        let mut p = with_atoms(&[("C", 1), ("H", 4)]);
        let mut ws = Workspace::default();
        ws.act(&mut p, Action::Add { el: "C".into() });
        for i in 0..4 {
            ws.act(&mut p, Action::Add { el: "H".into() });
            ws.act(&mut p, Action::Join { a: 1, b: i + 2 });
        }
        for _ in 0..200 {
            ws.step(None);
        }
        for a in &ws.atoms {
            assert!(a.x > 0.0 && a.x < ws.w && a.y > 0.0 && a.y < ws.h);
        }
        let c = ws.at(1).unwrap().clone();
        for a in ws.atoms.iter().skip(1) {
            let d = (a.x - c.x).hypot(a.y - c.y);
            assert!((d - 90.0).abs() < 25.0, "C-H distance {d}");
        }
        assert!(ws.knobs(1).is_empty());
        assert_eq!(ws.view(&p).ready.unwrap().molecule, "methane");
    }
}

mod closeness {
    use atomic_core::chem::{closeness_shake, judge_atom, shell_view, ShellView};
    use std::collections::HashSet;

    #[test]
    fn the_shake_grows_with_distance_and_stops_when_stable() {
        assert_eq!(closeness_shake(0), 0.0);
        let one = closeness_shake(1);
        assert!(one >= 0.3, "one neutron off must still shake clearly: {one}");
        let mut last = 0.0;
        for d in 1..40 {
            let s = closeness_shake(d);
            assert!(s > last && s <= 1.0, "{d}: {s}");
            assert_eq!(s, closeness_shake(-d));
            last = s;
        }
    }

    #[test]
    fn the_verdict_says_how_far_off_and_which_way() {
        let none = HashSet::new();
        // Carbon is stable with 6 or 7 neutrons.
        assert_eq!(judge_atom(6, 3, 6, &none).neutrons_off, -3);
        assert_eq!(judge_atom(6, 6, 6, &none).neutrons_off, 0);
        assert_eq!(judge_atom(6, 7, 6, &none).shake, 0.0);
        assert_eq!(judge_atom(6, 9, 6, &none).neutrons_off, 2);
        let near = judge_atom(6, 5, 6, &none);
        let far = judge_atom(6, 1, 6, &none);
        assert!(near.shake < far.shake && near.neutron_pitch > far.neutron_pitch);
        assert!(judge_atom(6, 6, 5, &none).electron_pitch > judge_atom(6, 6, 2, &none).electron_pitch);
    }

    #[test]
    fn shells_show_empty_places_and_loose_electrons() {
        let v = |held, empty, loose| ShellView { held, empty, loose };
        // Neutral sodium: 2, 8, 1.
        assert_eq!(shell_view(11, 11), [v(2, 0, 0), v(8, 0, 0), v(1, 0, 0)]);
        // A sodium ion is missing its outer electron.
        assert_eq!(shell_view(11, 10), [v(2, 0, 0), v(8, 0, 0), v(0, 1, 0)]);
        // A chloride ion holds one extra.
        assert_eq!(shell_view(17, 18), [v(2, 0, 0), v(8, 0, 0), v(7, 0, 1)]);
        // A bare nucleus shows where its electrons go.
        assert_eq!(shell_view(3, 0), [v(0, 2, 0), v(0, 1, 0)]);
        assert!(shell_view(118, 120).iter().map(|s| s.held + s.loose).sum::<u32>() == 120);
        // Copper loses its outer electron first: one empty place for a charge of +1.
        assert_eq!(shell_view(29, 28), [v(2, 0, 0), v(8, 0, 0), v(18, 0, 0), v(0, 1, 0)]);
        // Electrons with no nucleus are all loose.
        assert_eq!(shell_view(0, 2), [v(0, 0, 2)]);
    }
}

#[test]
fn the_proton_guide_points_at_the_next_element_to_craft() {
    use atomic_core::levels::proton_guide;
    let mut p = Progress::default();
    // Level 1 asks for hydrogen.
    let g = proton_guide(&p).unwrap();
    assert_eq!(g.target, 1);
    p.bench.p = 4;
    let far = proton_guide(&p).unwrap().pitch;
    p.bench.p = 2;
    assert!(proton_guide(&p).unwrap().pitch > far);
    // Once hydrogen is crafted, the guide moves on to the level's next element, or goes away.
    p.own = vec!["H".into()];
    assert_ne!(proton_guide(&p).map(|g| g.target), Some(1));
}
