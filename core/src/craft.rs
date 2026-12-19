//! Collecting molecules: the one built by hand, plus copies made from atoms in the inventory, like `src/craft.ts`.
use crate::chem::{count_atoms, parse_smiles};
use crate::data::{data, molecule_id, Molecule};
use crate::progress::Progress;
use crate::text::and_list;
use serde::Serialize;

/// The atoms one molecule uses, in the order its formula writes them: (symbol, count).
pub fn recipe(m: &Molecule) -> Vec<(String, u64)> {
    let want = count_atoms(&parse_smiles(&m.smiles).expect("molecules.json SMILES").atoms);
    let order = formula_symbols(&m.formula);
    let pos = |s: &str| order.iter().position(|o| o == s).map_or(-1, |p| p as i64);
    let mut out: Vec<(String, u64)> = want.into_iter().map(|(s, n)| (s, n as u64)).collect();
    out.sort_by_key(|(s, _)| pos(s));
    out
}

fn formula_symbols(formula: &str) -> Vec<String> {
    let c: Vec<char> = formula.chars().collect();
    let mut out = vec![];
    for i in 0..c.len() {
        if c[i].is_ascii_uppercase() {
            let mut s = c[i].to_string();
            if i + 1 < c.len() && c[i + 1].is_ascii_lowercase() {
                s.push(c[i + 1]);
            }
            out.push(s);
        }
    }
    out
}

fn atom_word(symbol: &str, n: u64) -> String {
    format!(
        "{n} {} atom{}",
        data().by_symbol(symbol).unwrap().name.to_lowercase(),
        if n == 1 { "" } else { "s" }
    )
}

/// What one molecule uses, such as "2 hydrogen atoms and 1 oxygen atom".
pub fn recipe_text(m: &Molecule) -> String {
    and_list(&recipe(m).iter().map(|(s, n)| atom_word(s, *n)).collect::<Vec<_>>())
}

/// How many of this molecule the atoms in the inventory can make.
pub fn max_molecules(progress: &Progress, m: &Molecule) -> u64 {
    recipe(m)
        .iter()
        .map(|(s, n)| progress.atoms.get(s).copied().unwrap_or(0) / n)
        .min()
        .unwrap_or(0)
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Collected {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub made: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub have: Option<u64>,
    pub message: String,
}

/// Collects a molecule the player has just built by hand, plus copies. Each extra copy uses inventory atoms.
pub fn collect_molecules(progress: &mut Progress, m: &Molecule, count: u64) -> Collected {
    let id = molecule_id(m);
    let name = m.name.to_lowercase();
    let want = count.max(1);
    let extra = want - 1;
    let r = recipe(m);
    let short: Vec<String> = r
        .iter()
        .filter_map(|(s, n)| {
            let missing = (n * extra) as i64 - progress.atoms.get(s).copied().unwrap_or(0) as i64;
            (missing > 0).then(|| atom_word(s, missing as u64))
        })
        .collect();
    if !short.is_empty() {
        return Collected {
            ok: false,
            made: None,
            first: None,
            have: None,
            message: format!(
                "You are {} short of {extra} more {name} molecule{}. Collect fewer, or build more atoms in the Atom Builder.",
                and_list(&short),
                if extra == 1 { "" } else { "s" }
            ),
        };
    }
    if extra > 0 {
        for (s, n) in &r {
            *progress.atoms.get_mut(s).expect("checked above") -= n * extra;
        }
    }
    let first = !progress.found.contains(&id);
    if first {
        progress.found.push(id.clone());
    }
    let have = progress.molecules.get(&id).copied().unwrap_or(0) + want;
    progress.molecules.insert(id, have);
    let message = if extra > 0 {
        format!(
            "You collected {want} {name} molecules: the one you built, plus {extra} made from {}. You now have {have}.",
            and_list(&r.iter().map(|(s, n)| atom_word(s, n * extra)).collect::<Vec<_>>())
        )
    } else {
        format!("{} is in your inventory. You now have {have}.", m.name)
    };
    Collected {
        ok: true,
        made: Some(want),
        first: Some(first),
        have: Some(have),
        message,
    }
}
