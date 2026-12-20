//! One entry point for every other language: a command name and JSON arguments in, JSON out.
//! The web game calls it through WebAssembly (`wasm.rs`) and the Flutter app through C functions (`app/rust/src/lib.rs`).
//! The JSON uses the same field names as the TypeScript (`camelCase`), so saves and game states pass straight through.
//! The answer is `{"ok": value}`, or `{"error": message}` for a bad command or bad arguments.
use crate::progress::{Counts, Particle, Progress};
use crate::{bench, chem, collector, craft, data, fishing, geometry, levels, progress, rules, text, workspace};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

fn arg<T: DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    serde_json::from_value(args.get(key).cloned().unwrap_or(Value::Null)).map_err(|e| format!("argument \"{key}\": {e}"))
}

fn molecule(args: &Value) -> Result<&'static data::Molecule, String> {
    let id: String = arg(args, "id")?;
    data::data().molecule(&id).ok_or_else(|| format!("unknown molecule \"{id}\""))
}

#[derive(Deserialize)]
struct Length {
    a: usize,
    b: usize,
    length: f64,
}

/// Runs one command. See `COMMANDS` for the list.
pub fn run(command: &str, args: &Value) -> Result<Value, String> {
    let d = data::data();
    let progress_arg = || arg::<Progress>(args, "progress");
    // Commands that change progress answer with the new progress next to their result.
    let changed = |result: Value, p: &Progress| json!({ "result": result, "progress": p });
    Ok(match command {
        "limits" => {
            json!({ "maxProtons": d.max_protons, "maxNeutrons": d.max_neutrons, "maxElectrons": d.max_electrons, "migratedAtoms": rules::rules().save.migrated_atoms })
        }
        "halfLifeText" => json!(text::half_life_text(arg(args, "seconds")?)),
        "judgeAtom" => {
            let owned: HashSet<String> = arg(args, "owned")?;
            json!(chem::judge_atom(arg(args, "p")?, arg(args, "n")?, arg(args, "e")?, &owned))
        }
        "parseSmiles" => json!(chem::parse_smiles(&arg::<String>(args, "smiles")?)?),
        "formula" => json!(chem::formula(&arg::<Vec<String>>(args, "atoms")?)),
        "sameStructure" => json!(chem::same_structure(&arg(args, "x")?, &arg(args, "y")?)),
        "identify" => json!(chem::identify(&arg(args, "graph")?).map(data::molecule_id)),
        "analyse" => json!(chem::analyse(&arg(args, "graph")?)),
        "freePoints" => json!(chem::free_points(&arg(args, "graph")?, arg(args, "atom")?)),
        "moveParticle" => {
            let mut p = progress_arg()?;
            let k: Particle = arg(args, "k")?;
            let r = bench::move_particle(&mut p, k, arg::<i64>(args, "d")? > 0);
            changed(json!(r), &p)
        }
        "emptyBench" => {
            let mut p = progress_arg()?;
            bench::empty_bench(&mut p);
            changed(Value::Null, &p)
        }
        "noteTried" => {
            let mut p = progress_arg()?;
            let added = bench::note_tried(&mut p);
            changed(json!(added), &p)
        }
        "maxCollect" => json!(bench::max_collect(&progress_arg()?)),
        "collectAtom" => {
            let mut p = progress_arg()?;
            let r = bench::collect_atom(&mut p, arg::<Option<u64>>(args, "count")?.unwrap_or(1));
            changed(json!(r), &p)
        }
        "buildAgain" => {
            let mut p = progress_arg()?;
            let r = bench::build_again(&mut p, arg::<Counts>(args, "recipe")?);
            changed(json!(r), &p)
        }
        "recipe" => json!(craft::recipe(molecule(args)?)),
        "recipeText" => json!(craft::recipe_text(molecule(args)?)),
        "maxMolecules" => json!(craft::max_molecules(&progress_arg()?, molecule(args)?)),
        "collectMolecules" => {
            let mut p = progress_arg()?;
            let r = craft::collect_molecules(&mut p, molecule(args)?, arg(args, "count")?);
            changed(json!(r), &p)
        }
        "parseProgress" => json!(progress::parse_progress(arg::<Option<String>>(args, "raw")?.as_deref())),
        "freshProgress" => json!(Progress::default()),
        "levelCount" => json!(levels::levels().len()),
        "levelView" => json!(levels::level_view(arg(args, "index")?, &progress_arg()?)),
        "protonGuide" => json!(levels::proton_guide(&progress_arg()?)),
        "levelsComplete" => json!(levels::levels_complete(&progress_arg()?)),
        "atomsShort" => json!(levels::atoms_short(&progress_arg()?, molecule(args)?)),
        "hasIsotopes" => json!(levels::has_isotopes(&progress_arg()?)),
        "layout" => {
            let g: chem::Graph = arg(args, "graph")?;
            let lengths: Vec<Length> = arg(args, "lengths")?;
            let map: HashMap<(usize, usize), f64> = lengths.iter().flat_map(|l| [((l.a, l.b), l.length), ((l.b, l.a), l.length)]).collect();
            json!(geometry::layout(&g, |a, b| map.get(&(a, b)).copied().unwrap_or(1.0)))
        }
        "shapeAround" => json!(geometry::shape_around(&arg::<String>(args, "symbol")?, arg(args, "neighbours")?)),
        "describeShape" => json!(geometry::describe_shape(&arg(args, "graph")?)),
        "collectorConstants" => {
            use collector::radius;
            let c = &rules::rules().collector;
            let f = &c.formation;
            json!({
                "width": c.width, "height": c.height, "shipY": c.ship_y(), "shipRadius": c.ship_radius, "shields": c.shields, "maxShots": c.max_shots,
                "cols": c.cols, "top": c.top,
                "radius": { "p": radius(Particle::Proton), "n": radius(Particle::Neutron), "e": radius(Particle::Electron) },
                "formation": { "sway": f.sway, "swaySpeed": f.sway_speed, "breathe": f.breathe, "breatheSpeed": f.breathe_speed },
            })
        }
        "createGame" => json!(collector::create_game(arg(args, "seed")?, arg::<Option<bool>>(args, "calm")?.unwrap_or(false))),
        "startGame" => {
            let mut g: collector::Game = arg(args, "game")?;
            collector::start(&mut g);
            json!(g)
        }
        "stepGame" => {
            let mut g: collector::Game = arg(args, "game")?;
            let events = collector::step(&mut g, arg(args, "dt")?, arg(args, "input")?);
            json!({ "game": g, "events": events })
        }
        "slot" => json!(collector::slot(&arg(args, "game")?, arg(args, "hx")?, arg(args, "hy")?)),
        "fishNew" => json!(fishing::create_game(arg(args, "seed")?, arg::<Option<bool>>(args, "calm")?.unwrap_or(false))),
        "fishStep" => {
            let mut g: fishing::Game = arg(args, "game")?;
            let events = fishing::step(&mut g, arg(args, "dt")?, arg(args, "input")?);
            let say = events.iter().filter_map(fishing::say).last();
            let schools = fishing::schools_near(&g, arg(args, "range")?);
            json!({ "game": g, "events": events, "say": say, "schools": schools })
        }
        "fishSchools" => json!(fishing::schools_near(&arg(args, "game")?, arg(args, "range")?)),
        "fishCastPoint" => json!(fishing::cast_point(&arg(args, "game")?)),
        "workspaceNew" => json!(workspace::Workspace::default()),
        "workspaceAct" => {
            let mut ws: workspace::Workspace = arg(args, "ws")?;
            let mut p = progress_arg()?;
            let reply = ws.act(&mut p, arg(args, "action")?);
            json!({ "ws": ws, "progress": p, "reply": reply })
        }
        "workspaceView" => json!(arg::<workspace::Workspace>(args, "ws")?.view(&progress_arg()?)),
        "workspaceStep" => {
            let mut ws: workspace::Workspace = arg(args, "ws")?;
            for _ in 0..arg::<Option<u32>>(args, "times")?.unwrap_or(1) {
                ws.step(arg(args, "hold")?);
            }
            json!(ws)
        }
        "workspaceDrag" => {
            let mut ws: workspace::Workspace = arg(args, "ws")?;
            let id: u32 = arg(args, "id")?;
            ws.drag(id, arg(args, "x")?, arg(args, "y")?);
            let near = ws.nearest(id);
            json!({ "ws": ws, "nearest": near })
        }
        "workspaceResize" => {
            let mut ws: workspace::Workspace = arg(args, "ws")?;
            ws.resize(arg(args, "w")?, arg(args, "h")?);
            json!(ws)
        }
        "noBondReason" => json!(workspace::no_bond_reason(&arg::<String>(args, "el")?)),
        #[cfg(not(target_arch = "wasm32"))]
        "sharedData" => crate::shared::all(),
        #[cfg(not(target_arch = "wasm32"))]
        "soundWav" => json!(crate::synth::sound_wav(
            &arg::<String>(args, "name")?,
            arg::<Option<f64>>(args, "pitch")?.unwrap_or(1.0)
        )?),
        _ => return Err(format!("unknown command \"{command}\"")),
    })
}

/// Every command `run` knows, for documentation and tests.
pub const COMMANDS: &[&str] = &[
    "workspaceNew",
    "workspaceAct",
    "workspaceView",
    "workspaceStep",
    "workspaceDrag",
    "workspaceResize",
    "noBondReason",
    "sharedData",
    "soundWav",
    "limits",
    "halfLifeText",
    "judgeAtom",
    "parseSmiles",
    "formula",
    "sameStructure",
    "identify",
    "analyse",
    "freePoints",
    "moveParticle",
    "emptyBench",
    "noteTried",
    "maxCollect",
    "collectAtom",
    "buildAgain",
    "recipe",
    "recipeText",
    "maxMolecules",
    "collectMolecules",
    "parseProgress",
    "freshProgress",
    "levelCount",
    "levelView",
    "protonGuide",
    "levelsComplete",
    "atomsShort",
    "hasIsotopes",
    "layout",
    "shapeAround",
    "describeShape",
    "collectorConstants",
    "createGame",
    "startGame",
    "stepGame",
    "slot",
    "fishNew",
    "fishStep",
    "fishSchools",
    "fishCastPoint",
];

/// The string form used across language boundaries.
pub fn call(command: &str, args_json: &str) -> String {
    let answer = serde_json::from_str::<Value>(args_json)
        .map_err(|e| format!("arguments are not JSON: {e}"))
        .and_then(|args| run(command, &args));
    match answer {
        Ok(v) => json!({ "ok": v }).to_string(),
        Err(e) => json!({ "error": e }).to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_command_is_known_and_errors_are_reported() {
        for c in COMMANDS {
            let out: Value = serde_json::from_str(&call(c, "{}")).unwrap();
            assert!(out.get("ok").is_some() || !out["error"].as_str().unwrap().starts_with("unknown command"), "{c}");
        }
        assert_eq!(call("nope", "{}"), r#"{"error":"unknown command \"nope\""}"#);
        assert!(call("judgeAtom", "not json").contains("not JSON"));
    }

    #[test]
    fn judges_and_collects_through_json() {
        let v: Value = serde_json::from_str(&call("judgeAtom", r#"{"p":1,"n":0,"e":1,"owned":[]}"#)).unwrap();
        assert_eq!(v["ok"]["status"], "ready");
        let p = json!({"particles":{"p":1,"n":0,"e":1},"bench":{"p":1,"n":0,"e":1},"atoms":{},"own":[],"molecules":{},"found":[],"placed":[],"collected":0,"flags":[],"isotopes":[],"levelsShown":0});
        let v: Value = serde_json::from_str(&call("collectAtom", &json!({"progress": p, "count": 2}).to_string())).unwrap();
        assert_eq!(v["ok"]["result"]["made"], 2);
        assert_eq!(v["ok"]["progress"]["atoms"]["H"], 2);
    }
}
