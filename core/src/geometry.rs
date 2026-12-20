//! 3D positions for a molecule, from how its atoms connect, like `src/geometry.ts`.
//! Each atom's bonds spread out by the electron-domain model in docs/research.md. Lone pairs shape the
//! geometry but are never drawn: valence electrons are planned for v2.
use crate::chem::Graph;
use crate::data::points;
use crate::words::t;
use serde::Serialize;
use std::collections::VecDeque;

pub type Vec3 = [f64; 3];

pub fn add(a: Vec3, b: Vec3) -> Vec3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
pub fn scale(a: Vec3, k: f64) -> Vec3 {
    [a[0] * k, a[1] * k, a[2] * k]
}
pub fn dot(a: Vec3, b: Vec3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: Vec3, b: Vec3) -> Vec3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn hypot3(a: Vec3) -> f64 {
    (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt()
}
fn norm(a: Vec3) -> Vec3 {
    let h = hypot3(a);
    scale(a, 1.0 / if h == 0.0 { 1.0 } else { h })
}
const DEG: f64 = std::f64::consts::PI / 180.0;

/// Angle in degrees between the bonds from atom b to atoms a and c.
pub fn angle(pos: &[Vec3], a: usize, b: usize, c: usize) -> f64 {
    let u = norm(add(pos[a], scale(pos[b], -1.0)));
    let v = norm(add(pos[c], scale(pos[b], -1.0)));
    dot(u, v).clamp(-1.0, 1.0).acos() / DEG
}

/// Electron domains that hold no bond: 4 minus connection points for the elements here, none for hydrogen.
fn lone_pairs(symbol: &str) -> usize {
    if symbol == "H" {
        0
    } else {
        4usize.saturating_sub(points(symbol) as usize)
    }
}

/// The bond angle around an atom with this many neighbours.
pub fn ideal_angle(symbol: &str, neighbours: usize) -> f64 {
    let domains = neighbours + lone_pairs(symbol);
    if domains <= 2 {
        180.0
    } else if domains == 3 {
        120.0
    } else if neighbours >= 4 {
        109.47
    } else if neighbours == 3 {
        107.0
    } else {
        104.5
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Shape {
    pub name: String,
    pub angle: f64,
    /// The shape's key under `shape.names` in data/text.json.
    #[serde(skip)]
    pub id: &'static str,
}

impl Shape {
    fn new(id: &'static str, angle: f64) -> Shape {
        Shape {
            name: t(&format!("shape.names.{id}.name"), &[]),
            angle,
            id,
        }
    }
    /// The name in the middle of a sentence, such as "trigonal planar".
    pub fn inline(&self) -> String {
        t(&format!("shape.names.{}.inline", self.id), &[])
    }
}

/// Shape around one atom, named as in docs/research.md.
pub fn shape_around(symbol: &str, neighbours: usize) -> Shape {
    let a = ideal_angle(symbol, neighbours);
    let domains = neighbours + lone_pairs(symbol);
    let id = if domains <= 2 {
        return Shape::new("linear", 180.0);
    } else if domains == 3 {
        return Shape::new(if neighbours == 3 { "trigonalPlanar" } else { "bent" }, 120.0);
    } else if neighbours >= 4 {
        "tetrahedral"
    } else if neighbours == 3 {
        "trigonalPyramidal"
    } else {
        "bent"
    };
    Shape::new(id, a)
}

/// Unit vectors for k bonds with the given angle between them, spread around the -z axis.
fn directions(k: usize, deg: f64) -> Vec<Vec3> {
    if k == 1 {
        return vec![[0.0, 0.0, -1.0]];
    }
    if k >= 4 {
        return [[1.0, 1.0, 1.0], [1.0, -1.0, -1.0], [-1.0, 1.0, -1.0], [-1.0, -1.0, 1.0]]
            .into_iter()
            .map(norm)
            .collect();
    }
    let c = (deg * DEG).cos();
    // Half-angle of the cone the bonds sit on.
    let sin2 = if k == 2 { (1.0 - c) / 2.0 } else { (1.0 - c) / 1.5 };
    let alpha = sin2.sqrt().min(1.0).asin();
    (0..k)
        .map(|i| {
            let phi = (i as f64 * 2.0 * std::f64::consts::PI) / k as f64;
            [alpha.sin() * phi.cos(), alpha.sin() * phi.sin(), -alpha.cos()]
        })
        .collect()
}

/// Rotation that turns unit vector a onto unit vector b (Rodrigues' formula).
fn rotate(a: Vec3, b: Vec3, v: Vec3) -> Vec3 {
    let c = dot(a, b);
    if c > 0.999999 {
        return v;
    }
    if c < -0.999999 {
        // Half turn about any axis at right angles to a.
        let axis = norm(if a[0].abs() < 0.9 {
            cross(a, [1.0, 0.0, 0.0])
        } else {
            cross(a, [0.0, 1.0, 0.0])
        });
        return add(scale(axis, 2.0 * dot(axis, v)), scale(v, -1.0));
    }
    let k = norm(cross(a, b));
    let s = (1.0 - c * c).sqrt();
    add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1.0 - c)))
}

/// Places every atom in 3D, centred on the origin. `bond_length(a, b)` gives the distance between two bonded atoms.
pub fn layout(g: &Graph, bond_length: impl Fn(usize, usize) -> f64) -> Vec<Vec3> {
    let n = g.atoms.len();
    let mut adj: Vec<Vec<usize>> = vec![vec![]; n];
    for b in &g.bonds {
        if !adj[b.a].contains(&b.b) {
            adj[b.a].push(b.b);
        }
        if !adj[b.b].contains(&b.a) {
            adj[b.b].push(b.a);
        }
    }
    let mut pos: Vec<Option<Vec3>> = vec![None; n];
    // Start from the atom with the most neighbours, so the middle of the molecule is placed first.
    let mut root = 0;
    for (i, ns) in adj.iter().enumerate() {
        if ns.len() > adj[root].len() {
            root = i;
        }
    }
    pos[root] = Some([0.0; 3]);
    let mut queue: VecDeque<(usize, Option<usize>)> = VecDeque::from([(root, None)]);
    while let Some((atom, parent)) = queue.pop_front() {
        let ns = &adj[atom];
        let mut dirs = directions(ns.len(), ideal_angle(&g.atoms[atom], ns.len()));
        if let Some(parent) = parent {
            // Turn the set so one direction points back at the parent, and use the rest for the children.
            let here = pos[atom].unwrap();
            let back = norm(add(pos[parent].unwrap(), scale(here, -1.0)));
            let first = dirs[0];
            dirs = dirs.into_iter().map(|d| rotate(first, back, d)).skip(1).collect();
        }
        let slots: Vec<usize> = ns.iter().copied().filter(|&x| Some(x) != parent && pos[x].is_none()).collect();
        for (i, child) in slots.into_iter().enumerate() {
            let d = dirs.get(i).copied().unwrap_or_else(|| norm([(i as f64).cos(), (i as f64).sin(), 0.3]));
            pos[child] = Some(add(pos[atom].unwrap(), scale(d, bond_length(atom, child))));
            queue.push_back((child, Some(atom)));
        }
    }
    let placed: Vec<Vec3> = pos.into_iter().map(|p| p.unwrap_or([0.0; 3])).collect();
    let centre = scale(placed.iter().fold([0.0; 3], |s, &p| add(s, p)), 1.0 / n as f64);
    placed.into_iter().map(|p| add(p, scale(centre, -1.0))).collect()
}

/// A one-line description of the molecule's shape.
pub fn describe_shape(g: &Graph) -> String {
    let mut adj: Vec<std::collections::BTreeSet<usize>> = vec![Default::default(); g.atoms.len()];
    for b in &g.bonds {
        adj[b.a].insert(b.b);
        adj[b.b].insert(b.a);
    }
    if g.atoms.len() == 2 {
        return t("shape.twoAtoms", &[]);
    }
    let centres: Vec<(&str, usize)> = g
        .atoms
        .iter()
        .enumerate()
        .map(|(i, s)| (s.as_str(), adj[i].len()))
        .filter(|c| c.1 >= 2)
        .collect();
    if centres.len() == 1 {
        let shape = shape_around(centres[0].0, centres[0].1);
        let a = if shape.angle == 109.47 {
            "109.5".to_string()
        } else {
            shape.angle.to_string()
        };
        return t("shape.one", &[("shape", shape.name), ("angle", a)]);
    }
    let mut names: Vec<String> = vec![];
    for (s, k) in centres {
        let name = shape_around(s, k).inline();
        if !names.contains(&name) {
            names.push(name);
        }
    }
    t("shape.many", &[("shapes", names.join(&t("words.comma", &[])))])
}
