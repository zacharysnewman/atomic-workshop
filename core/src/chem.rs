//! Chemistry rules: judging an atom on the bench, reading SMILES, and recognising molecules.
use crate::data::{craft_neutrons, data, points, Element, Molecule};
use crate::text::half_life_text;
use crate::rules::rules;
use crate::words::t;
use serde::Serialize;
use std::collections::{BTreeMap, HashSet};

// ---------- atoms ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum AtomStatus {
    Empty,
    TooFewNeutrons,
    TooManyNeutrons,
    UnstableGap,
    Charged,
    Ready,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AtomVerdict {
    pub status: AtomStatus,
    /// The element's symbol, when the proton count names one.
    pub element: Option<String>,
    pub mass_number: i64,
    pub charge: i64,
    /// The nucleus holds together: a stable isotope, or the longest-lived one of an element with none.
    pub stable: bool,
    /// The nucleus holds together but is radioactive (the element has no stable isotope).
    pub radioactive: bool,
    /// Symbol the player can collect now.
    pub collect: Option<String>,
    pub message: String,
    /// Neutrons minus the nearest stable count: negative for too few, positive for too many, 0 when stable.
    pub neutrons_off: i64,
    /// How hard the nucleus shakes, from 0 (stable) to 1. One neutron off already shakes clearly.
    pub shake: f64,
    /// Sound pitches that rise as the neutrons, and the electrons, get closer to right.
    pub neutron_pitch: f64,
    pub electron_pitch: f64,
    /// The electron shells, innermost first: electrons held, empty places a neutral atom fills, and extra electrons.
    pub shells: Vec<ShellView>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct ShellView {
    pub held: u32,
    pub empty: u32,
    pub loose: u32,
}

/// From 0 when `off` is 0, jumping to `least` at one step off and growing towards 1.
pub fn closeness_shake(off: i64) -> f64 {
    let s = &rules().atom.shake;
    if off == 0 {
        return 0.0;
    }
    let d = off.unsigned_abs() as f64 - 1.0;
    s.least + (1.0 - s.least) * (1.0 - (-d / s.scale).exp())
}

pub fn closeness_pitch(off: i64) -> f64 {
    let p = &rules().atom.pitch;
    p.near - (p.near - p.far) * closeness_shake(off)
}

/// The electron shells, innermost first. A neutral atom's electrons fill them as the element's do; an ion has
/// electrons taken from, or added to, the outermost shells. Empty places show where taken electrons were.
pub fn shell_view(protons: u32, electrons: u32) -> Vec<ShellView> {
    let neutral: Vec<u32> = data().by_protons(protons).map(|e| e.shells.clone()).unwrap_or_default();
    let mut view: Vec<ShellView> = neutral.iter().map(|&full| ShellView { held: full, empty: 0, loose: 0 }).collect();
    let total: u32 = neutral.iter().sum();
    if electrons >= total {
        if view.is_empty() {
            view.push(ShellView { held: 0, empty: 0, loose: 0 });
        }
        view.last_mut().unwrap().loose = electrons - total;
        return view;
    }
    let mut missing = total - electrons;
    for shell in view.iter_mut().rev() {
        let take = missing.min(shell.held);
        shell.held -= take;
        shell.empty = take;
        missing -= take;
    }
    // Too many empty places would crowd the stage: show the outermost ones only.
    let mut ghosts_left = rules().atom.max_ghosts;
    for shell in view.iter_mut().rev() {
        shell.empty = shell.empty.min(ghosts_left);
        ghosts_left -= shell.empty;
    }
    view
}

/// True for the neutron counts the game accepts: see `craft_neutrons`.
pub fn is_stable(element: &Element, neutrons: u32) -> bool {
    craft_neutrons(element).contains(&neutrons)
}

pub fn isotope_name(element: &Element, neutrons: u32) -> String {
    t(
        "verdict.isotope",
        &[("name", element.name.to_lowercase()), ("mass", (element.protons + neutrons).to_string())],
    )
}

/// Judges the atom on the bench. `owned` lists the elements discovered so far: their names show; others stay a surprise.
/// Counts are signed so that any input gets an answer, as in the TypeScript.
pub fn judge_atom(protons: i64, neutrons: i64, electrons: i64, owned: &HashSet<String>) -> AtomVerdict {
    let d = data();
    let element = if protons <= 0 || protons > u32::MAX as i64 {
        None
    } else {
        d.by_protons(protons as u32)
    };
    let mass_number = protons + neutrons;
    let charge = protons - electrons;
    let neutrons_off = element.map_or(0, |el| {
        craft_neutrons(el).iter().map(|&c| neutrons - c as i64).min_by_key(|off| off.abs()).unwrap_or(0)
    });
    let counts = |n: i64| n.clamp(0, u32::MAX as i64) as u32;
    let shells = shell_view(counts(protons), counts(electrons));
    let verdict = |status, stable, radioactive, collect: Option<String>, message: String| AtomVerdict {
        status,
        element: element.map(|e| e.symbol.clone()),
        mass_number,
        charge,
        stable,
        radioactive,
        collect,
        message,
        neutrons_off,
        shake: closeness_shake(neutrons_off),
        neutron_pitch: closeness_pitch(neutrons_off),
        electron_pitch: closeness_pitch(charge),
        shells: shells.clone(),
    };
    let Some(element) = element else {
        let message = if protons > d.max_protons as i64 {
            t("verdict.tooHeavy", &[("max", d.max_protons.to_string())])
        } else {
            t("verdict.start", &[])
        };
        return verdict(AtomStatus::Empty, false, false, None, message);
    };
    // Until the player has crafted an element, its name stays a surprise.
    let known = owned.contains(&element.symbol);
    let label = if known {
        element.name.to_lowercase()
    } else {
        t("verdict.unknownLabel", &[("protons", protons.to_string())])
    };
    let stable_counts = craft_neutrons(element);
    let lasting = element.longest_lived.as_ref();
    let lo = *stable_counts.iter().min().unwrap() as i64;
    let hi = *stable_counts.iter().max().unwrap() as i64;
    if neutrons < lo {
        return verdict(AtomStatus::TooFewNeutrons, false, false, None, t("verdict.tooFew", &[]));
    }
    if neutrons > hi {
        return verdict(AtomStatus::TooManyNeutrons, false, false, None, t("verdict.tooMany", &[]));
    }
    if !stable_counts.iter().any(|&c| c as i64 == neutrons) {
        let who = if known {
            isotope_name(element, neutrons as u32)
        } else {
            t("verdict.thisNucleus", &[])
        };
        return verdict(AtomStatus::UnstableGap, false, false, None, t("verdict.gap", &[("who", who)]));
    }
    let radioactive = lasting.is_some();
    let decay = lasting.map_or(String::new(), |l| t("verdict.decay", &[("time", half_life_text(l.half_life_seconds))]));
    if charge != 0 {
        let start = if known {
            t("verdict.startKnown", &[("label", label)])
        } else {
            t("verdict.startUnknown", &[])
        };
        let key = if charge > 0 { "verdict.moreProtons" } else { "verdict.extraElectrons" };
        let message = t(key, &[("start", start)]);
        return verdict(AtomStatus::Charged, true, radioactive, None, message);
    }
    let collect = Some(element.symbol.clone());
    let message = if known {
        let key = if radioactive { "verdict.readyKnownLasting" } else { "verdict.readyKnown" };
        t(key, &[("isotope", isotope_name(element, neutrons as u32)), ("label", label), ("decay", decay)])
    } else {
        let key = if radioactive { "verdict.readyNewLasting" } else { "verdict.readyNew" };
        t(key, &[("decay", decay)])
    };
    verdict(AtomStatus::Ready, true, radioactive, collect, message)
}

// ---------- molecules ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, serde::Deserialize)]
pub struct Bond {
    pub a: usize,
    pub b: usize,
    /// Bond order: 1 single, 2 double, 3 triple.
    pub o: u32,
}

/// Atoms are element symbols; bonds refer to atoms by index.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, serde::Deserialize)]
pub struct Graph {
    pub atoms: Vec<String>,
    pub bonds: Vec<Bond>,
}

const ORGANIC: [&str; 10] = ["Cl", "Br", "B", "C", "N", "O", "P", "S", "F", "I"];

/// Parses the small SMILES subset used in data/molecules.json: plain and bracketed atoms, single, double and
/// triple bonds, and branches. Implicit hydrogens follow the game's connection points, and are added as atoms.
pub fn parse_smiles(smiles: &str) -> Result<Graph, String> {
    let s: Vec<char> = smiles.chars().collect();
    let mut atoms: Vec<String> = vec![];
    let mut bonds: Vec<Bond> = vec![];
    let mut explicit_h: Vec<u32> = vec![];
    let mut bracket: Vec<bool> = vec![];
    let mut stack: Vec<Option<usize>> = vec![];
    let mut prev: Option<usize> = None;
    let mut order = 1;
    let mut i = 0;
    let mut add = |symbol: String, hydrogens: u32, is_bracket: bool, prev: &mut Option<usize>, order: &mut u32| {
        let index = atoms.len();
        atoms.push(symbol);
        explicit_h.push(hydrogens);
        bracket.push(is_bracket);
        if let Some(p) = *prev {
            bonds.push(Bond { a: p, b: index, o: *order });
        }
        *prev = Some(index);
        *order = 1;
    };
    while i < s.len() {
        let c = s[i];
        match c {
            '-' | '=' | '#' => {
                order = match c {
                    '-' => 1,
                    '=' => 2,
                    _ => 3,
                };
                i += 1;
            }
            '(' => {
                stack.push(prev);
                i += 1;
            }
            ')' => {
                prev = stack.pop().ok_or_else(|| format!("Unbalanced \")\" in {smiles}"))?;
                i += 1;
            }
            '[' => {
                let end = s[i..]
                    .iter()
                    .position(|&x| x == ']')
                    .map(|p| p + i)
                    .ok_or_else(|| format!("Cannot read bracket atom in {smiles}"))?;
                let inner: String = s[i + 1..end].iter().collect();
                let (symbol, hydrogens) = read_bracket(&inner).ok_or_else(|| format!("Cannot read bracket atom in {smiles}"))?;
                add(symbol, hydrogens, true, &mut prev, &mut order);
                i = end + 1;
            }
            _ => {
                let rest: String = s[i..].iter().collect();
                let symbol = ORGANIC
                    .iter()
                    .find(|o| rest.starts_with(*o))
                    .ok_or_else(|| format!("Cannot read \"{c}\" in {smiles}"))?;
                add(symbol.to_string(), 0, false, &mut prev, &mut order);
                i += symbol.chars().count();
            }
        }
    }
    let heavy = atoms.len();
    for k in 0..heavy {
        let used: u32 = bonds.iter().filter(|b| b.a == k || b.b == k).map(|b| b.o).sum();
        let hydrogens = if bracket[k] { explicit_h[k] } else { points(&atoms[k]).saturating_sub(used) };
        for _ in 0..hydrogens {
            atoms.push("H".into());
            bonds.push(Bond {
                a: k,
                b: atoms.len() - 1,
                o: 1,
            });
        }
    }
    Ok(Graph { atoms, bonds })
}

/// Reads "C", "Na", "NH4" or "H" inside brackets: the symbol and its explicit hydrogens.
fn read_bracket(inner: &str) -> Option<(String, u32)> {
    let c: Vec<char> = inner.chars().collect();
    if c.is_empty() || !c[0].is_ascii_uppercase() {
        return None;
    }
    let mut n = 1;
    if c.len() > 1 && c[1].is_ascii_lowercase() {
        n = 2;
    }
    let symbol: String = c[..n].iter().collect();
    let rest: String = c[n..].iter().collect();
    let digits = if rest.is_empty() { "" } else { rest.strip_prefix('H')? };
    if !digits.chars().all(|d| d.is_ascii_digit()) {
        return None;
    }
    // Same rule as the TypeScript: any "H" in the bracket (even in "Hg") counts as hydrogens, except on hydrogen itself.
    let h = if inner.contains('H') && symbol != "H" {
        if digits.is_empty() {
            1
        } else {
            digits.parse().ok()?
        }
    } else {
        0
    };
    Some((symbol, h))
}

/// Counts each element, in the order they first appear, for example [("C", 2), ("H", 6), ("O", 1)].
pub fn count_atoms(atoms: &[String]) -> Vec<(String, u32)> {
    let mut out: Vec<(String, u32)> = vec![];
    for a in atoms {
        match out.iter_mut().find(|(s, _)| s == a) {
            Some((_, n)) => *n += 1,
            None => out.push((a.clone(), 1)),
        }
    }
    out
}

/// Writes a formula with carbon first, then hydrogen, then the rest alphabetically.
pub fn formula(atoms: &[String]) -> String {
    let mut counts = count_atoms(atoms);
    let has_c = counts.iter().any(|(s, _)| s == "C");
    let rank = |s: &str| {
        if has_c {
            if s == "C" {
                0
            } else if s == "H" {
                1
            } else {
                2
            }
        } else {
            2
        }
    };
    counts.sort_by(|(x, _), (y, _)| rank(x).cmp(&rank(y)).then_with(|| x.cmp(y)));
    counts.iter().map(|(s, n)| if *n > 1 { format!("{s}{n}") } else { s.clone() }).collect()
}

fn neighbours(g: &Graph) -> Vec<BTreeMap<usize, u32>> {
    let mut adj = vec![BTreeMap::new(); g.atoms.len()];
    for b in &g.bonds {
        *adj[b.a].entry(b.b).or_insert(0) += b.o;
        *adj[b.b].entry(b.a).or_insert(0) += b.o;
    }
    adj
}

/// True when both graphs have the same atoms connected in the same way.
pub fn same_structure(x: &Graph, y: &Graph) -> bool {
    if x.atoms.len() != y.atoms.len() {
        return false;
    }
    let ax = neighbours(x);
    let ay = neighbours(y);
    let signature = |g: &Graph, adj: &[BTreeMap<usize, u32>], i: usize| {
        let mut parts: Vec<String> = adj[i].iter().map(|(&j, &o)| format!("{}{}", g.atoms[j], o)).collect();
        parts.sort();
        format!("{}:{}", g.atoms[i], parts.join(","))
    };
    let sx: Vec<String> = (0..x.atoms.len()).map(|i| signature(x, &ax, i)).collect();
    let sy: Vec<String> = (0..y.atoms.len()).map(|i| signature(y, &ay, i)).collect();
    let (mut a, mut b) = (sx.clone(), sy.clone());
    a.sort();
    b.sort();
    if a != b {
        return false;
    }
    Matcher {
        sx: &sx,
        sy: &sy,
        ax: &ax,
        ay: &ay,
        map: vec![usize::MAX; x.atoms.len()],
        used: vec![false; x.atoms.len()],
    }
    .place(0)
}

/// Tries to map each atom of one graph onto a matching atom of the other, keeping every bond.
struct Matcher<'a> {
    sx: &'a [String],
    sy: &'a [String],
    ax: &'a [BTreeMap<usize, u32>],
    ay: &'a [BTreeMap<usize, u32>],
    map: Vec<usize>,
    used: Vec<bool>,
}

impl Matcher<'_> {
    fn place(&mut self, i: usize) -> bool {
        let n = self.sx.len();
        if i == n {
            return true;
        }
        for j in 0..n {
            if self.used[j] || self.sx[i] != self.sy[j] {
                continue;
            }
            let fits = self.ax[i].iter().all(|(&k, &o)| k >= i || self.ay[j].get(&self.map[k]) == Some(&o));
            if !fits {
                continue;
            }
            self.map[i] = j;
            self.used[j] = true;
            if self.place(i + 1) {
                return true;
            }
            self.used[j] = false;
        }
        self.map[i] = usize::MAX;
        false
    }
}

/// Finds the starter molecule with exactly this structure.
pub fn identify(g: &Graph) -> Option<&'static Molecule> {
    use std::sync::OnceLock;
    static CATALOGUE: OnceLock<Vec<Graph>> = OnceLock::new();
    let d = data();
    let cat = CATALOGUE.get_or_init(|| d.molecules.iter().map(|m| parse_smiles(&m.smiles).expect("molecules.json SMILES")).collect());
    cat.iter().position(|c| same_structure(c, g)).map(|i| &d.molecules[i])
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Analysis {
    Open { atom: usize, free: u32 },
    Over { atom: usize, extra: u32 },
    Known { molecule: String },
    Unknown,
}

pub fn free_points(g: &Graph, atom: usize) -> i64 {
    points(&g.atoms[atom]) as i64 - g.bonds.iter().filter(|b| b.a == atom || b.b == atom).map(|b| b.o as i64).sum::<i64>()
}

/// Checks one connected group of atoms, following the steps in docs/research.md.
/// A known molecule is reported by its id (see `molecule_id`).
pub fn analyse(g: &Graph) -> Analysis {
    for i in 0..g.atoms.len() {
        let free = free_points(g, i);
        if free < 0 {
            return Analysis::Over {
                atom: i,
                extra: (-free) as u32,
            };
        }
    }
    for i in 0..g.atoms.len() {
        let free = free_points(g, i);
        if free > 0 {
            return Analysis::Open { atom: i, free: free as u32 };
        }
    }
    match identify(g) {
        Some(m) => Analysis::Known {
            molecule: crate::data::molecule_id(m),
        },
        None => Analysis::Unknown,
    }
}
