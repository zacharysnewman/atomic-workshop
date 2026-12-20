//! The Molecule Builder workspace: atoms placed from the inventory, joined by bonds, then collected as a molecule.
//! Both apps keep a `Workspace` and send it here with each action; every action returns what to say and which
//! feedback to play (`Reply`). The layout (`step`) keeps bond lengths and angles and pushes loose atoms apart.
use crate::chem::{analyse, Analysis, Bond, Graph};
use crate::craft::{collect_molecules, max_molecules};
use crate::data::{data, points};
use crate::progress::Progress;
use crate::text::sub;
use crate::words::{counted, item, t};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::f64::consts::PI;

fn rule() -> &'static crate::rules::Workspace {
    &crate::rules::rules().workspace
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Atom {
    pub id: u32,
    pub el: String,
    pub x: f64,
    pub y: f64,
    /// Name of the finished molecule this atom is part of. Finished molecules are already in the inventory.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub done: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct WBond {
    pub a: u32,
    pub b: u32,
    /// Bond order: 1 single, 2 double, 3 triple.
    pub o: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Snapshot {
    pub atoms: Vec<Atom>,
    pub bonds: Vec<WBond>,
}

/// A molecule that was just collected: its atoms stay on view, ringed, until the next atom is placed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Won {
    pub ids: Vec<u32>,
    pub molecule: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub atoms: Vec<Atom>,
    pub bonds: Vec<WBond>,
    pub next_id: u32,
    pub hist: Vec<Snapshot>,
    pub sel: Option<u32>,
    pub won: Option<Won>,
    /// Size of the drawing area, in the same units as the atom positions.
    pub w: f64,
    pub h: f64,
}

impl Default for Workspace {
    fn default() -> Self {
        Workspace {
            atoms: vec![],
            bonds: vec![],
            next_id: 1,
            hist: vec![],
            sel: None,
            won: None,
            w: 360.0,
            h: 300.0,
        }
    }
}

/// What an action did: the message to show (None keeps the current one) and the feedback to play.
#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub say: Option<String>,
    /// A sound and effect name for `feel()`, with its pitch, and the atom it happens at.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feel: Option<String>,
    pub pitch: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<u32>,
    /// An atom that refused the action, to shake.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shake: Option<u32>,
    /// The id of a molecule collected for the first time, to celebrate. The celebration plays its own sound.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discovered: Option<String>,
    /// The "How many" count goes back to 1.
    pub reset_count: bool,
}

impl Reply {
    fn feel(name: &str, pitch: f64, at: Option<u32>) -> Reply {
        Reply {
            feel: Some(name.into()),
            pitch,
            at,
            ..Default::default()
        }
    }
    fn saying(mut self, text: String) -> Reply {
        self.say = Some(text);
        self
    }
}

/// Everything the player can do on the workspace.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Action {
    Add { el: String },
    TapAtom { id: u32 },
    Join { a: u32, b: u32 },
    TapBond { index: usize },
    Remove,
    Clear,
    Undo,
    Collect { count: u64 },
}

pub fn name_of(el: &str) -> String {
    data().by_symbol(el).map_or_else(|| el.to_string(), |e| e.name.clone())
}
fn lower(el: &str) -> String {
    name_of(el).to_lowercase()
}

/// An atom's radius on the workspace, from data/elements.json.
pub fn radius(el: &str) -> f64 {
    data().by_symbol(el).and_then(|e| e.radius).unwrap_or(40) as f64
}

/// Why an element can't join molecules here.
pub fn no_bond_reason(el: &str) -> String {
    let key = match data().by_symbol(el).map(|e| e.kind.as_str()) {
        Some("noble gas") => "molecule.nobleGas",
        Some("metal") => "molecule.metal",
        _ => "molecule.otherRule",
    };
    t(key, &[("name", name_of(el))])
}

impl Workspace {
    pub fn at(&self, id: u32) -> Option<&Atom> {
        self.atoms.iter().find(|a| a.id == id)
    }
    fn at_mut(&mut self, id: u32) -> Option<&mut Atom> {
        self.atoms.iter_mut().find(|a| a.id == id)
    }
    fn bonds_of(&self, id: u32) -> impl Iterator<Item = &WBond> {
        self.bonds.iter().filter(move |b| b.a == id || b.b == id)
    }
    fn used(&self, id: u32) -> u32 {
        self.bonds_of(id).map(|b| b.o).sum()
    }
    /// Unused connection points of an atom. Negative when it has too many bonds.
    pub fn free(&self, id: u32) -> i64 {
        self.at(id).map_or(0, |a| points(&a.el) as i64 - self.used(id) as i64)
    }
    fn len(&self, b: &WBond) -> f64 {
        let r = |id| self.at(id).map_or(40.0, |a| radius(&a.el));
        r(b.a) + r(b.b) + rule().bond_length.gap - (b.o as f64 - 1.0) * rule().bond_length.shorter_per_order
    }
    fn live(&self) -> Vec<Atom> {
        self.atoms.iter().filter(|a| a.done.is_none()).cloned().collect()
    }
    pub fn is_empty(&self) -> bool {
        self.atoms.is_empty()
    }

    /// Saves the atoms still being worked on for Undo. Finished molecules are in the inventory, so are left out.
    fn push(&mut self) {
        let live = self.live();
        let ids: HashSet<u32> = live.iter().map(|a| a.id).collect();
        let bonds = self.bonds.iter().filter(|b| ids.contains(&b.a)).copied().collect();
        self.hist.push(Snapshot { atoms: live, bonds });
        if self.hist.len() > rule().history {
            self.hist.remove(0);
        }
        self.won = None;
    }

    /// The atoms joined to `id`, starting with it.
    pub fn component(&self, id: u32) -> Vec<u32> {
        let mut seen = vec![id];
        let mut stack = vec![id];
        while let Some(k) = stack.pop() {
            for b in self.bonds_of(k) {
                let o = if b.a == k { b.b } else { b.a };
                if !seen.contains(&o) {
                    seen.push(o);
                    stack.push(o);
                }
            }
        }
        seen
    }

    fn graph_of(&self, ids: &[u32]) -> Graph {
        let index = |id: u32| ids.iter().position(|&x| x == id);
        Graph {
            atoms: ids.iter().map(|&id| self.at(id).map(|a| a.el.clone()).unwrap_or_default()).collect(),
            bonds: self
                .bonds
                .iter()
                .filter_map(|b| {
                    Some(Bond {
                        a: index(b.a)?,
                        b: index(b.b)?,
                        o: b.o,
                    })
                })
                .collect(),
        }
    }

    /// The first finished, known molecule on the workspace that has not been collected yet.
    pub fn ready(&self) -> Option<Won> {
        let mut seen = HashSet::new();
        for a in self.live() {
            if seen.contains(&a.id) {
                continue;
            }
            let ids = self.component(a.id);
            seen.extend(ids.iter().copied());
            if let Analysis::Known { molecule } = analyse(&self.graph_of(&ids)) {
                return Some(Won { ids, molecule });
            }
        }
        None
    }

    /// The most that can be collected at once: the one built, plus copies from the inventory. 1 when nothing is ready.
    pub fn max_count(&self, progress: &Progress) -> u64 {
        self.ready()
            .and_then(|r| data().molecule(&r.molecule).map(|m| 1 + max_molecules(progress, m)))
            .unwrap_or(1)
    }

    fn refund(progress: &mut Progress, atoms: &[Atom]) {
        for a in atoms.iter().filter(|a| a.done.is_none()) {
            *progress.atoms.entry(a.el.clone()).or_insert(0) += 1;
        }
    }

    /// Clears finished molecules off the workspace.
    fn sweep_done(&mut self) {
        let gone: HashSet<u32> = self.atoms.iter().filter(|a| a.done.is_some()).map(|a| a.id).collect();
        if gone.is_empty() {
            return;
        }
        self.atoms.retain(|a| !gone.contains(&a.id));
        self.bonds.retain(|b| !gone.contains(&b.a));
        self.won = None;
    }

    fn sync_placed(&self, progress: &mut Progress) {
        progress.placed = self.live().into_iter().map(|a| a.el).collect();
    }

    fn deny(&self, id: u32, text: String) -> Reply {
        Reply {
            shake: Some(id),
            ..Reply::feel("deny", 1.0, None).saying(text)
        }
    }

    fn finished_text(a: &Atom) -> String {
        t("molecule.finished", &[("name", a.done.clone().unwrap_or_default().to_lowercase())])
    }

    fn full_text(a: &Atom) -> String {
        let p = points(&a.el);
        let used = match p {
            1 => "molecule.used1",
            2 => "molecule.used2",
            _ => "molecule.usedMany",
        };
        t(
            "molecule.allUsed",
            &[
                ("name", name_of(&a.el)),
                ("points", counted(p, &t("molecule.connectionPoint", &[]))),
                ("used", t(used, &[])),
            ],
        )
    }

    pub fn act(&mut self, progress: &mut Progress, action: Action) -> Reply {
        let reply = match action {
            Action::Add { el } => self.add(progress, &el),
            Action::TapAtom { id } => self.tap_atom(progress, id),
            Action::Join { a, b } => self.join(progress, a, b),
            Action::TapBond { index } => self.tap_bond(progress, index),
            Action::Remove => self.remove(progress),
            Action::Clear => self.clear(progress),
            Action::Undo => self.undo(progress),
            Action::Collect { count } => self.collect(progress, count),
        };
        if self.sel.is_some_and(|s| self.at(s).is_none()) {
            self.sel = None;
        }
        reply
    }

    fn add(&mut self, progress: &mut Progress, el: &str) -> Reply {
        if points(el) == 0 {
            return Reply::feel("deny", 1.0, None).saying(no_bond_reason(el));
        }
        if progress.atoms.get(el).copied().unwrap_or(0) < 1 {
            return Reply::feel("deny", 1.0, None).saying(t("molecule.noneLeft", &[("name", lower(el))]));
        }
        self.sweep_done();
        if self.atoms.len() >= rule().max_atoms {
            return Reply::feel("deny", 1.0, None).saying(t("molecule.full", &[("max", rule().max_atoms.to_string())]));
        }
        self.push();
        *progress.atoms.get_mut(el).expect("checked above") -= 1;
        let n = self.atoms.len();
        let id = self.next_id;
        self.next_id += 1;
        let a = n as f64 * 2.4;
        let spread = if n > 0 { 1.0 } else { 0.0 };
        self.atoms.push(Atom {
            id,
            el: el.into(),
            x: self.w / 2.0 + a.cos() * self.w * 0.26 * spread,
            y: self.h * 0.42 + a.sin() * self.h * 0.24 * spread,
            done: None,
        });
        self.sync_placed(progress);
        let say = if n > 0 {
            t("molecule.placedMore", &[])
        } else {
            t(
                "molecule.placedFirst",
                &[("name", name_of(el)), ("points", counted(points(el), &t("molecule.connectionPoint", &[])))],
            )
        };
        Reply::feel("place", 1.0 + (n % 4) as f64 * 0.06, Some(id)).saying(say)
    }

    fn join(&mut self, progress: &mut Progress, i: u32, k: u32) -> Reply {
        let (Some(a), Some(b)) = (self.at(i).cloned(), self.at(k).cloned()) else {
            return Reply::default();
        };
        if i == k {
            return Reply::default();
        }
        for x in [&a, &b] {
            if x.done.is_some() {
                return self.deny(x.id, Self::finished_text(x));
            }
        }
        for x in [&a, &b] {
            if self.free(x.id) < 1 {
                return self.deny(x.id, Self::full_text(x));
            }
        }
        let old = self.bonds.iter().position(|q| (q.a == i && q.b == k) || (q.a == k && q.b == i));
        if old.is_some_and(|o| self.bonds[o].o >= rule().max_bond_order) {
            return self.deny(a.id, t("molecule.triple", &[]));
        }
        self.push();
        let order = match old {
            Some(o) => {
                self.bonds[o].o += 1;
                self.bonds[o].o
            }
            None => {
                self.bonds.push(WBond { a: i, b: k, o: 1 });
                1
            }
        };
        let (ready, mut reply) = self.check(progress, i);
        if !ready {
            let pitch = if old.is_some() { 1.0 + (order as f64 - 1.0) * 0.25 } else { 1.0 };
            reply.feel = Some("bond".into());
            reply.pitch = pitch;
            reply.at = Some(k);
        }
        reply
    }

    /// Says what the group of atoms around `id` still lacks, or that it is ready to collect. True when ready.
    fn check(&self, progress: &Progress, id: u32) -> (bool, Reply) {
        let ids = self.component(id);
        let atom_of = |i: usize| self.at(ids[i]).map(|a| a.el.clone()).unwrap_or_default();
        match analyse(&self.graph_of(&ids)) {
            Analysis::Over { atom, .. } => (false, Reply::default().saying(t("molecule.tooMany", &[("name", name_of(&atom_of(atom)))]))),
            Analysis::Open { atom, free } => {
                let pair = self
                    .bonds
                    .iter()
                    .find(|b| ids.contains(&b.a) && b.o < rule().max_bond_order && self.free(b.a) > 0 && self.free(b.b) > 0);
                let hint = match pair {
                    Some(p) => t(
                        "molecule.makeStronger",
                        &[
                            ("a", lower(&self.at(p.a).map(|a| a.el.clone()).unwrap_or_default())),
                            ("b", lower(&self.at(p.b).map(|a| a.el.clone()).unwrap_or_default())),
                            ("order", t(if p.o == 1 { "molecule.double" } else { "molecule.tripleWord" }, &[])),
                        ],
                    ),
                    None => t("molecule.addAnother", &[]),
                };
                let say = t(
                    "molecule.notFinished",
                    &[
                        ("name", name_of(&atom_of(atom))),
                        ("free", counted(free, &t("molecule.freeConnectionPoint", &[]))),
                        ("hint", hint),
                    ],
                );
                (false, Reply::default().saying(say))
            }
            Analysis::Unknown => (false, Reply::default().saying(t("molecule.unknown", &[]))),
            Analysis::Known { molecule } => {
                let m = data().molecule(&molecule).expect("identify returns known molecules");
                // Like elements, a molecule's name stays hidden until it is first collected.
                let say = if progress.found.contains(&molecule) {
                    t("molecule.readyKnown", &[("name", m.name.to_lowercase()), ("formula", sub(&m.formula))])
                } else {
                    t("molecule.readyNew", &[])
                };
                let mut reply = Reply::feel("ready", 1.0, None).saying(say);
                reply.reset_count = true;
                (true, reply)
            }
        }
    }

    fn tap_atom(&mut self, progress: &mut Progress, id: u32) -> Reply {
        match self.sel {
            Some(s) if s != id => {
                self.sel = None;
                self.join(progress, s, id)
            }
            _ => {
                self.sel = if self.sel == Some(id) { None } else { Some(id) };
                let mut reply = Reply::feel("tap", if self.sel.is_none() { 0.85 } else { 1.0 }, None);
                if self.sel.is_some() {
                    reply.say = Some(t(
                        "molecule.selected",
                        &[("name", name_of(&self.at(id).map(|a| a.el.clone()).unwrap_or_default()))],
                    ));
                }
                reply
            }
        }
    }

    fn tap_bond(&mut self, progress: &mut Progress, index: usize) -> Reply {
        let Some(b) = self.bonds.get(index).copied() else {
            return Reply::default();
        };
        let (Some(a), Some(c)) = (self.at(b.a).cloned(), self.at(b.b).cloned()) else {
            return Reply::default();
        };
        if a.done.is_some() {
            return self.deny(a.id, Self::finished_text(&a));
        }
        if self.free(a.id) > 0 && self.free(c.id) > 0 && b.o < rule().max_bond_order {
            return self.join(progress, b.a, b.b);
        }
        self.push();
        self.bonds.remove(index);
        Reply::feel("break", 1.0, None).saying(t("molecule.broken", &[("a", lower(&a.el)), ("b", lower(&c.el))]))
    }

    fn remove(&mut self, progress: &mut Progress) -> Reply {
        let Some(picked) = self.sel.and_then(|s| self.at(s).cloned()) else {
            return Reply::default();
        };
        self.sel = None;
        let say = if let Some(done) = &picked.done {
            self.sweep_done();
            t("molecule.putAway", &[("name", done.to_lowercase())])
        } else {
            self.push();
            self.bonds.retain(|b| b.a != picked.id && b.b != picked.id);
            self.atoms.retain(|a| a.id != picked.id);
            Self::refund(progress, std::slice::from_ref(&picked));
            t("molecule.removed", &[("name", name_of(&picked.el))])
        };
        self.sync_placed(progress);
        Reply::feel("remove", 1.0, None).saying(say)
    }

    fn clear(&mut self, progress: &mut Progress) -> Reply {
        self.push();
        Self::refund(progress, &self.atoms);
        self.atoms.clear();
        self.bonds.clear();
        self.won = None;
        self.sync_placed(progress);
        Reply::feel("remove", 0.8, None).saying(t("molecule.cleared", &[]))
    }

    fn undo(&mut self, progress: &mut Progress) -> Reply {
        let Some(last) = self.hist.pop() else {
            return Reply::default();
        };
        // Atoms that the undo takes off the workspace go back to the inventory, and ones it brings back come out of it.
        Self::refund(progress, &self.atoms);
        for a in &last.atoms {
            *progress.atoms.entry(a.el.clone()).or_insert(0) -= 1;
        }
        self.atoms = last.atoms;
        self.bonds = last.bonds;
        self.won = None;
        self.sync_placed(progress);
        Reply::feel("remove", 1.0, None).saying(t("molecule.undone", &[]))
    }

    fn collect(&mut self, progress: &mut Progress, count: u64) -> Reply {
        let Some(r) = self.ready() else {
            self.won = None;
            let key = if self.live().is_empty() {
                "molecule.nothingPlaced"
            } else {
                "molecule.nothingYet"
            };
            return Reply::feel("deny", 1.0, None).saying(t(key, &[]));
        };
        let m = data().molecule(&r.molecule).expect("ready returns known molecules");
        let result = collect_molecules(progress, m, count);
        if !result.ok {
            return Reply::feel("deny", 1.0, None).saying(result.message);
        }
        for &i in &r.ids {
            if let Some(a) = self.at_mut(i) {
                a.done = Some(m.name.clone());
            }
        }
        self.hist.clear();
        self.sel = None;
        self.won = Some(r.clone());
        self.sync_placed(progress);
        let mut reply = if result.first == Some(true) {
            Reply {
                discovered: Some(r.molecule),
                pitch: 1.0,
                ..Default::default()
            }
        } else {
            Reply::feel("molecule", 0.9, None)
        };
        reply.say = Some(result.message);
        reply.reset_count = true;
        reply
    }

    /// Moves a dragged atom, keeping it inside the workspace.
    pub fn drag(&mut self, id: u32, x: f64, y: f64) {
        let (w, h) = (self.w, self.h);
        if let Some(a) = self.at_mut(id) {
            let r = radius(&a.el) + 8.0;
            a.x = x.clamp(r, (w - r).max(r));
            a.y = y.clamp(r, (h - r).max(r));
        }
    }

    /// The closest atom outside `id`'s molecule that it would join if dropped now.
    pub fn nearest(&self, id: u32) -> Option<u32> {
        let a = self.at(id)?;
        let c = self.component(id);
        let mut best = None;
        let mut bd = 1e9;
        for b in &self.atoms {
            if c.contains(&b.id) {
                continue;
            }
            let d = (a.x - b.x).hypot(a.y - b.y);
            if d < radius(&a.el) + radius(&b.el) + 36.0 && d < bd {
                bd = d;
                best = Some(b.id);
            }
        }
        best
    }

    /// Fits the atoms to a new drawing size.
    pub fn resize(&mut self, w: f64, h: f64) {
        if w <= 0.0 || h <= 0.0 {
            return;
        }
        let (fx, fy) = (w / self.w, h / self.h);
        if (fx - 1.0).abs() > 0.01 || (fy - 1.0).abs() > 0.01 {
            for a in &mut self.atoms {
                a.x *= fx;
                a.y *= fy;
            }
        }
        self.w = w;
        self.h = h;
    }

    /// One step of the layout: keeps bond lengths and bond angles, and pushes loose atoms apart.
    /// `hold` is an atom being dragged, which stays where the pointer is.
    pub fn step(&mut self, hold: Option<u32>) {
        let hc: Option<HashSet<u32>> = hold.map(|h| self.component(h).into_iter().collect());
        let idx = |ws: &Workspace, id: u32| ws.atoms.iter().position(|a| a.id == id);
        let fix = |atoms: &mut [Atom], ia: usize, ib: usize, d: f64, k: f64, only_if_closer: bool| {
            let (ax, ay, bx, by) = (atoms[ia].x, atoms[ia].y, atoms[ib].x, atoms[ib].y);
            let (mut dx, mut dy) = (bx - ax, by - ay);
            let mut l = dx.hypot(dy);
            if l < 0.5 {
                dx = 0.6;
                dy = 0.8;
                l = 1.0;
            }
            if only_if_closer && l >= d {
                return;
            }
            let f = (l - d) / l * k;
            let wa = if Some(atoms[ia].id) == hold {
                0.0
            } else if Some(atoms[ib].id) == hold {
                1.0
            } else {
                0.5
            };
            let wb = 1.0 - wa;
            atoms[ia].x += dx * f * wa;
            atoms[ia].y += dy * f * wa;
            atoms[ib].x -= dx * f * wb;
            atoms[ib].y -= dy * f * wb;
        };
        let chord = |l1: f64, l2: f64, deg: f64| (l1 * l1 + l2 * l2 - 2.0 * l1 * l2 * (deg * PI / 180.0).cos()).sqrt();
        for _ in 0..4 {
            let mut near: HashSet<(u32, u32)> = HashSet::new();
            let mark = |near: &mut HashSet<(u32, u32)>, u: u32, v: u32| {
                near.insert((u, v));
                near.insert((v, u));
            };
            for bi in 0..self.bonds.len() {
                let b = self.bonds[bi];
                let d = self.len(&b);
                if let (Some(ia), Some(ib)) = (idx(self, b.a), idx(self, b.b)) {
                    fix(&mut self.atoms, ia, ib, d, 0.35, false);
                }
                mark(&mut near, b.a, b.b);
            }
            for ai in 0..self.atoms.len() {
                let id = self.atoms[ai].id;
                let bs: Vec<WBond> = self.bonds_of(id).copied().collect();
                let other = |b: &WBond| if b.a == id { b.b } else { b.a };
                if bs.len() < 2 {
                    continue;
                }
                if bs.len() == 2 {
                    let (u, v) = (other(&bs[0]), other(&bs[1]));
                    if near.contains(&(u, v)) {
                        continue;
                    }
                    // Straight with a triple bond or two double bonds, bent like water for oxygen and sulfur, otherwise 120°.
                    let angle = if self.used(id) >= 4 {
                        rule().angles.straight
                    } else if points(&self.atoms[ai].el) == 2 {
                        rule().angles.bent_like_water
                    } else {
                        rule().angles.flat
                    };
                    let d = chord(self.len(&bs[0]), self.len(&bs[1]), angle);
                    if let (Some(iu), Some(iv)) = (idx(self, u), idx(self, v)) {
                        fix(&mut self.atoms, iu, iv, d, 0.3, false);
                    }
                    mark(&mut near, u, v);
                } else {
                    // Three or four neighbours spread out evenly on the flat workspace.
                    let angle = 360.0 / bs.len() as f64;
                    for x in 0..bs.len() {
                        for y in x + 1..bs.len() {
                            let (u, v) = (other(&bs[x]), other(&bs[y]));
                            if near.contains(&(u, v)) {
                                continue;
                            }
                            let d = chord(self.len(&bs[x]), self.len(&bs[y]), angle) * 0.98;
                            if let (Some(iu), Some(iv)) = (idx(self, u), idx(self, v)) {
                                fix(&mut self.atoms, iu, iv, d, 0.3, true);
                            }
                            mark(&mut near, u, v);
                        }
                    }
                }
            }
            for i in 0..self.atoms.len() {
                for j in i + 1..self.atoms.len() {
                    let (a, b) = (&self.atoms[i], &self.atoms[j]);
                    if near.contains(&(a.id, b.id)) || hc.as_ref().is_some_and(|hc| hc.contains(&a.id) != hc.contains(&b.id)) {
                        continue;
                    }
                    let d = radius(&a.el) + radius(&b.el) + 30.0;
                    if (a.x - b.x).hypot(a.y - b.y) < d {
                        fix(&mut self.atoms, i, j, d, 0.12, false);
                    }
                }
            }
            let (w, h) = (self.w, self.h);
            for a in &mut self.atoms {
                let r = radius(&a.el) + 8.0;
                a.x = a.x.clamp(r, (w - r).max(r));
                a.y = a.y.clamp(r, (h - r).max(r));
            }
        }
    }

    /// Directions (in radians) of an atom's unused connection points, spread into the gaps between its bonds.
    pub fn knobs(&self, id: u32) -> Vec<f64> {
        let Some(a) = self.at(id) else { return vec![] };
        let f = self.free(id);
        if f <= 0 {
            return vec![];
        }
        let f = f as usize;
        let mut neighbours: Vec<u32> = vec![];
        for b in self.bonds_of(id) {
            let o = if b.a == id { b.b } else { b.a };
            if !neighbours.contains(&o) {
                neighbours.push(o);
            }
        }
        if neighbours.is_empty() {
            if f == 2 {
                return vec![0.66, 2.48];
            }
            return (0..f).map(|i| -PI / 2.0 + i as f64 * 2.0 * PI / f as f64).collect();
        }
        let dirs: Vec<f64> = neighbours.iter().filter_map(|&n| self.at(n)).map(|o| (o.y - a.y).atan2(o.x - a.x)).collect();
        if points(&a.el) == 2 && neighbours.len() == 1 && f == 1 {
            return vec![dirs[0] + 1.824];
        }
        let slots = neighbours.len() + f;
        let gap = |x: f64, y: f64| (x - y).sin().atan2((x - y).cos()).abs();
        let mut candidates: Vec<(f64, f64)> = (0..slots - 1)
            .map(|i| {
                let c = dirs[0] + (i + 1) as f64 * 2.0 * PI / slots as f64;
                (c, dirs.iter().map(|&d| gap(c, d)).fold(f64::INFINITY, f64::min))
            })
            .collect();
        candidates.sort_by(|x, y| y.1.partial_cmp(&x.1).unwrap_or(std::cmp::Ordering::Equal));
        candidates.into_iter().take(f).map(|(c, _)| c).collect()
    }

    /// What the screen needs to draw the workspace: each atom's radius, free points and knob directions,
    /// each bond's label, and what is ready to collect.
    pub fn view(&self, progress: &Progress) -> View {
        let ready = self.ready();
        View {
            atoms: self
                .atoms
                .iter()
                .map(|a| AtomView {
                    id: a.id,
                    r: radius(&a.el),
                    free: self.free(a.id),
                    knobs: self.knobs(a.id),
                    label: t("molecule.atomLabel", &[("name", name_of(&a.el)), ("free", self.free(a.id).to_string())]),
                })
                .collect(),
            bonds: self
                .bonds
                .iter()
                .map(|b| {
                    let el = |id| self.at(id).map(|a| a.el.clone()).unwrap_or_default();
                    t(
                        "molecule.bondLabel",
                        &[
                            ("order", item("molecule.orders", b.o as usize)),
                            ("a", name_of(&el(b.a))),
                            ("b", name_of(&el(b.b))),
                        ],
                    )
                })
                .collect(),
            max: self.max_count(progress),
            known: ready.as_ref().is_some_and(|r| progress.found.contains(&r.molecule)),
            ready,
            can_undo: !self.hist.is_empty(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AtomView {
    pub id: u32,
    pub r: f64,
    pub free: i64,
    pub knobs: Vec<f64>,
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub atoms: Vec<AtomView>,
    /// Labels for the bonds, in order, such as "Double bond between oxygen and carbon".
    pub bonds: Vec<String>,
    pub ready: Option<Won>,
    /// The ready molecule has been collected before, so its name can be shown.
    pub known: bool,
    pub max: u64,
    pub can_undo: bool,
}
