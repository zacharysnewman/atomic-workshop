//! Checks the Rust core against fixtures the TypeScript game writes (`npm run parity`).
//! Every message must match word for word.
use atomic_core::bench::{build_again, collect_atom, empty_bench, max_collect, move_particle};
use atomic_core::chem::{analyse, formula, judge_atom, parse_smiles, same_structure, Graph};
use atomic_core::craft::{collect_molecules, max_molecules, recipe, recipe_text};
use atomic_core::data::data;
use atomic_core::progress::{Counts, Particle, Progress};
use atomic_core::text::half_life_text;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::sync::OnceLock;

fn fixtures() -> &'static Value {
    static F: OnceLock<Value> = OnceLock::new();
    F.get_or_init(|| serde_json::from_str(include_str!("fixtures/parity.json")).expect("fixtures/parity.json"))
}

fn u(v: &Value) -> u64 {
    v.as_u64().unwrap()
}

#[test]
fn limits() {
    let f = fixtures();
    let d = data();
    assert_eq!(d.max_protons as u64, u(&f["maxProtons"]));
    assert_eq!(d.max_neutrons as u64, u(&f["maxNeutrons"]));
    assert_eq!(d.max_electrons as u64, u(&f["maxElectrons"]));
}

#[test]
fn half_lives() {
    for c in fixtures()["halfLives"].as_array().unwrap() {
        assert_eq!(half_life_text(c["seconds"].as_f64().unwrap()), c["text"].as_str().unwrap(), "{}", c["seconds"]);
    }
}

#[test]
fn judge_atom_matches() {
    let cases = fixtures()["judge"].as_array().unwrap();
    // Every element is covered, known and not yet known.
    let elements: HashSet<u64> = cases.iter().map(|c| u(&c["p"])).collect();
    assert!(elements.len() >= data().elements.len());
    for c in cases {
        let owned: HashSet<String> = c["owned"].as_array().unwrap().iter().map(|s| s.as_str().unwrap().to_string()).collect();
        let v = judge_atom(u(&c["p"]) as u32, u(&c["n"]) as u32, u(&c["e"]) as u32, &owned);
        assert_eq!(
            serde_json::to_value(&v).unwrap(),
            c["verdict"],
            "p={} n={} e={} owned={:?}",
            c["p"],
            c["n"],
            c["e"],
            owned
        );
    }
}

#[test]
fn molecules_match() {
    let d = data();
    let cases = fixtures()["molecules"].as_array().unwrap();
    assert_eq!(cases.len(), d.molecules.len());
    for c in cases {
        let id = c["id"].as_str().unwrap();
        let m = d.molecule(id).unwrap_or_else(|| panic!("molecule {id}"));
        let g = parse_smiles(&m.smiles).unwrap();
        assert_eq!(serde_json::to_value(&g).unwrap(), c["graph"], "{id} graph");
        assert_eq!(formula(&g.atoms), c["formula"].as_str().unwrap(), "{id} formula");
        assert_eq!(json!(recipe(m)), c["recipe"], "{id} recipe");
        assert_eq!(recipe_text(m), c["recipeText"].as_str().unwrap(), "{id} recipe text");
        assert_eq!(serde_json::to_value(analyse(&g)).unwrap(), c["analysis"], "{id} analysis");
        for v in c["variants"].as_array().unwrap() {
            let vg: Graph = serde_json::from_value(v["graph"].clone()).unwrap();
            assert_eq!(serde_json::to_value(analyse(&vg)).unwrap(), v["analysis"], "{id} variant analysis");
            assert_eq!(same_structure(&g, &vg), v["same"].as_bool().unwrap(), "{id} variant same");
        }
    }
}

fn particle(v: &Value) -> Particle {
    serde_json::from_value(v.clone()).unwrap()
}

fn counts(v: &Value) -> Counts {
    serde_json::from_value(v.clone()).unwrap()
}

/// Replays one step on the Rust side and returns its result as the TypeScript would write it.
fn step(progress: &mut Progress, s: &Value) -> Value {
    let d = data();
    match s["op"].as_str().unwrap() {
        "move" => json!(move_particle(progress, particle(&s["k"]), s["d"].as_i64().unwrap() > 0)),
        "build" => {
            let r = counts(&s["recipe"]);
            let mut first = None;
            for k in atomic_core::progress::PARTICLES {
                for _ in 0..r.get(k) {
                    let m = move_particle(progress, k, true);
                    if first.is_none() {
                        first = m;
                    }
                }
            }
            json!(first)
        }
        "empty" => {
            empty_bench(progress);
            Value::Null
        }
        "collect" => json!(collect_atom(progress, u(&s["count"]))),
        "max" => json!(max_collect(progress)),
        "again" => json!(build_again(progress, counts(&s["recipe"]))),
        "collectMolecules" => {
            let m = d.molecule(s["id"].as_str().unwrap()).unwrap();
            json!(collect_molecules(progress, m, u(&s["count"])))
        }
        "maxMolecules" => json!(max_molecules(progress, d.molecule(s["id"].as_str().unwrap()).unwrap())),
        op => panic!("unknown step {op}"),
    }
}

#[test]
fn scenarios_match() {
    for (i, sc) in fixtures()["scenarios"].as_array().unwrap().iter().enumerate() {
        let mut progress: Progress = serde_json::from_value(sc["start"].clone()).unwrap();
        for (j, r) in sc["results"].as_array().unwrap().iter().enumerate() {
            let got = step(&mut progress, &r["step"]);
            assert_eq!(got, r["result"], "scenario {i} step {j}: {}", r["step"]);
            assert_eq!(
                serde_json::to_value(&progress).unwrap(),
                r["progress"],
                "scenario {i} step {j} progress: {}",
                r["step"]
            );
        }
    }
}
