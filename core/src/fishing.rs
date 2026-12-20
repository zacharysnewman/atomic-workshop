//! Fishing: sail an endless ocean and fish for particles. Deterministic for a given seed.
//!
//! The ocean is made of square cells. Each cell's schools come from the shared world seed and the cell's place, so
//! they are always in the same spots, for every player, however far the boat sails. Holding the screen sails the boat:
//! it speeds up smoothly and slowly, and slows down smoothly and more quickly when the player lets go. The line can be
//! cast only once the boat has stopped. A cast into a school is likely to get a bite; open water rarely does. A bite
//! is hooked by pressing the main button. Then a marker sweeps back and forth along a bar, and the player presses the
//! button while it is inside a gold zone: enough good presses land the particle, too many misses and it gets away.
use crate::progress::{particle_word, Counts, Particle, PARTICLES};
use crate::rules;
use crate::words::t;
use serde::{Deserialize, Serialize};
use std::f64::consts::{PI, TAU};

fn f() -> &'static rules::Fishing {
    &rules::rules().fishing
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct Vec2 {
    pub x: f64,
    pub y: f64,
}

/// A school of one kind of particle, as it is now. Its home is fixed by the world seed, and it wanders around it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct School {
    pub id: String,
    pub kind: Particle,
    pub x: f64,
    pub y: f64,
    pub r: f64,
    /// Particles left in the school. A fished school wins them back slowly.
    pub members: u32,
    /// A number from 0 to 1, different for every school, for drawing its members.
    pub phase: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum Line {
    /// Not cast.
    Idle,
    /// Cast, with the float at x, y. `wait` is the time since the cast.
    Waiting { x: f64, y: f64, wait: f64 },
    /// Something took the bait. It lets go after `left` seconds unless it is hooked.
    Bite { x: f64, y: f64, particle: Particle, left: f64 },
    /// Hooked. `marker` sweeps from 0 to 1 and back (`dir` is 1 or -1); a press while it is inside the gold zone
    /// (centred on `zone`) is a hit, and any other press a miss.
    Reeling {
        x: f64,
        y: f64,
        particle: Particle,
        marker: f64,
        dir: f64,
        zone: f64,
        hits: u32,
        misses: u32,
    },
}

/// How many particles a school has lost, and when it last lost one.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Taken {
    pub id: String,
    pub n: u32,
    pub at: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Game {
    /// Fewer moving effects for players who prefer reduced motion: schools stay put.
    pub calm: bool,
    pub time: f64,
    pub seed: i32,
    /// The boat's place in the ocean, its heading (radians clockwise from north, which is up the screen), how far the
    /// throttle is open (0 to 1) and its speed.
    pub x: f64,
    pub y: f64,
    pub heading: f64,
    pub throttle: f64,
    pub speed: f64,
    pub line: Line,
    /// Particles caught since the tab was opened.
    pub trip: Counts,
    pub taken: Vec<Taken>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Input {
    /// While the player holds the screen (or an arrow key): how far they have dragged from where they first touched,
    /// in screen pixels. Holding sails the boat; the drag steers it.
    pub steer: Option<Vec2>,
    /// The main button was pressed this step: cast, pull the line in, hook a bite, or reel.
    pub act: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Event {
    /// The line went in, into a school of this kind or open water.
    Cast {
        school: Option<Particle>,
    },
    LineIn,
    /// The player set sail with the line out, so it came in (and anything on it got away).
    SailedOff,
    /// The player tried to cast while the boat was moving.
    Moving,
    /// The boat came to rest.
    Stopped,
    Bite {
        particle: Particle,
    },
    Missed {
        particle: Particle,
    },
    Hook {
        particle: Particle,
        need: u32,
    },
    /// A press with the marker in the gold zone. `left` more land the particle.
    ReelHit {
        particle: Particle,
        left: u32,
    },
    /// A press with the marker outside the gold zone. `left` more misses and the particle gets away.
    ReelMiss {
        particle: Particle,
        left: u32,
    },
    Catch {
        particle: Particle,
        amount: u64,
    },
    Escape {
        particle: Particle,
    },
}

/// What to tell the player after an event, from data/text.json.
pub fn say(e: &Event) -> Option<String> {
    let one = |k: &Particle| vec![("one", k.one())];
    Some(match e {
        Event::Cast { school: Some(k) } => t("fishing.castSchool", &[("name", k.name())]),
        Event::Cast { school: None } => t("fishing.castOpen", &[]),
        Event::LineIn => t("fishing.lineIn", &[]),
        Event::SailedOff => t("fishing.sailedOff", &[]),
        Event::Moving => t("fishing.moving", &[]),
        Event::Stopped => t("fishing.stopped", &[]),
        Event::Bite { particle } => t("fishing.bite", &one(particle)),
        Event::Missed { particle } => t("fishing.missed", &one(particle)),
        Event::Hook { particle, need } => crate::words::n("fishing.hook", *need as i64, &[("one", particle.one())]),
        Event::ReelHit { left, .. } => crate::words::n("fishing.hit", *left as i64, &[]),
        Event::ReelMiss { left, .. } => crate::words::n("fishing.miss", *left as i64, &[]),
        Event::Catch { particle, amount } => t("fishing.caught", &[("count", particle_word(*particle, *amount))]),
        Event::Escape { particle } => t("fishing.escape", &one(particle)),
    })
}

/// Small seeded random number generator (mulberry32), like the Particle Collector's.
fn next(seed: &mut i32) -> f64 {
    *seed = seed.wrapping_add(0x6d2b79f5);
    let mut t = *seed as u32;
    t = (t ^ (t >> 15)).wrapping_mul(t | 1);
    t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    (t ^ (t >> 14)) as f64 / 4294967296.0
}

/// A seed for one cell of the ocean, mixed from the world seed and the cell's place.
fn cell_seed(cx: i64, cy: i64) -> i32 {
    let mut h = (f().world_seed as u64) ^ 0x9e37_79b9_7f4a_7c15;
    for v in [cx as u64, cy as u64] {
        h ^= v.wrapping_add(0x9e37_79b9_7f4a_7c15).wrapping_add(h << 6).wrapping_add(h >> 2);
        h = (h ^ (h >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        h = (h ^ (h >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        h ^= h >> 31;
    }
    h as i32
}

fn pick_kind(roll: f64) -> Particle {
    let k = &f().kinds;
    let total = k.proton + k.neutron + k.electron;
    let mut acc = 0.0;
    for p in PARTICLES {
        acc += k.get(p) / total;
        if roll < acc {
            return p;
        }
    }
    Particle::Electron
}

fn between(r: &rules::Range, roll: f64) -> f64 {
    r.least + (r.most - r.least) * roll
}

/// A school's home, before it wanders: (id, kind, x, y, radius, members, phase).
struct Home {
    id: String,
    kind: Particle,
    x: f64,
    y: f64,
    r: f64,
    members: u32,
    phase: f64,
}

/// The schools that live in one cell. The starting cell always has the most, so a new player finds one quickly.
fn homes(cx: i64, cy: i64) -> Vec<Home> {
    let fi = f();
    let mut seed = cell_seed(cx, cy);
    let spread = fi.schools_per_cell.most - fi.schools_per_cell.least + 1.0;
    let count = if cx == 0 && cy == 0 {
        fi.schools_per_cell.most
    } else {
        fi.schools_per_cell.least + (next(&mut seed) * spread).floor().min(spread - 1.0)
    } as usize;
    (0..count)
        .map(|i| {
            // Each school keeps to its own band of the cell, so schools in one cell never sit on top of each other.
            let band = (i as f64 + 0.2 + next(&mut seed) * 0.6) / count as f64;
            let x = (cx as f64 + 0.15 + next(&mut seed) * 0.7) * fi.cell;
            let y = (cy as f64 + 0.1 + band * 0.8) * fi.cell;
            Home {
                id: format!("{cx},{cy},{i}"),
                kind: pick_kind(next(&mut seed)),
                x,
                y,
                r: between(&fi.school.radius, next(&mut seed)),
                members: between(&fi.school.members, next(&mut seed)).round() as u32,
                phase: next(&mut seed),
            }
        })
        .collect()
}

/// How many particles a school has lost and not yet won back.
fn missing(game: &Game, id: &str) -> u32 {
    game.taken.iter().find(|t| t.id == id).map_or(0, |t| {
        let back = ((game.time - t.at) / f().school.regrow).floor().max(0.0) as u32;
        t.n.saturating_sub(back)
    })
}

/// The schools within `range` of the boat, where they are now. Fished-out schools are left out.
pub fn schools_near(game: &Game, range: f64) -> Vec<School> {
    let cell = f().cell;
    let (x0, x1) = (((game.x - range) / cell).floor() as i64, ((game.x + range) / cell).floor() as i64);
    let (y0, y1) = (((game.y - range) / cell).floor() as i64, ((game.y + range) / cell).floor() as i64);
    let wander = if game.calm { 0.0 } else { f().school.wander };
    let w = f().school.wander_speed;
    let mut out = vec![];
    for cy in y0..=y1 {
        for cx in x0..=x1 {
            for h in homes(cx, cy) {
                let members = h.members.saturating_sub(missing(game, &h.id));
                if members == 0 {
                    continue;
                }
                let a = game.time * w + h.phase * TAU;
                out.push(School {
                    x: h.x + a.cos() * wander,
                    y: h.y + (a * 0.7).sin() * wander * 0.6,
                    id: h.id,
                    kind: h.kind,
                    r: h.r,
                    members,
                    phase: h.phase,
                });
            }
        }
    }
    out
}

/// The school a point is inside, if any, and how far from its middle it is (0 in the middle, 1 at the edge).
pub fn school_at(game: &Game, x: f64, y: f64) -> Option<(School, f64)> {
    schools_near(game, f().cell)
        .into_iter()
        .map(|s| {
            let d = (s.x - x).hypot(s.y - y) / s.r;
            (s, d)
        })
        .filter(|(_, d)| *d < 1.0)
        .min_by(|a, b| a.1.total_cmp(&b.1))
}

pub fn create_game(seed: i32, calm: bool) -> Game {
    let middle = f().cell / 2.0;
    Game {
        calm,
        time: 0.0,
        seed,
        x: middle,
        y: middle,
        heading: 0.0,
        throttle: 0.0,
        speed: 0.0,
        line: Line::Idle,
        trip: Counts::default(),
        taken: vec![],
    }
}

/// Eases in and out, so the boat neither lurches off nor stops dead.
fn smooth(t: f64) -> f64 {
    t * t * (3.0 - 2.0 * t)
}

/// An angle wrapped into -π..π.
fn wrap(a: f64) -> f64 {
    (a + PI).rem_euclid(TAU) - PI
}

pub fn stopped(game: &Game) -> bool {
    game.speed <= f().boat.stopped
}

/// Where the float lands if the line is cast now: ahead of the boat.
pub fn cast_point(game: &Game) -> Vec2 {
    let d = f().cast.distance;
    Vec2 {
        x: game.x + game.heading.sin() * d,
        y: game.y - game.heading.cos() * d,
    }
}

/// Lands a hooked particle: it goes into the trip's catch, and the school it came from loses one.
fn land(game: &mut Game, x: f64, y: f64, particle: Particle, events: &mut Vec<Event>) {
    let amount = f().catch.get(particle).round() as u64;
    *game.trip.get_mut(particle) += amount;
    if let Some((s, _)) = school_at(game, x, y) {
        take_from_school(game, &s.id);
    }
    game.line = Line::Idle;
    events.push(Event::Catch { particle, amount });
}

fn take_from_school(game: &mut Game, id: &str) {
    let have = missing(game, id);
    game.taken.retain(|t| t.id != id);
    game.taken.push(Taken {
        id: id.to_string(),
        n: have + 1,
        at: game.time,
    });
}

/// Moves the game on by dt seconds. Returns what happened, for sounds, effects and messages.
pub fn step(game: &mut Game, dt: f64, input: Input) -> Vec<Event> {
    let fi = f();
    let b = &fi.boat;
    let mut events = vec![];
    let dt = dt.clamp(0.0, 0.05);
    game.time += dt;
    let was_moving = !stopped(game);

    // Sailing: holding opens the throttle slowly, letting go closes it more quickly. Speed eases in and out.
    let holding = input.steer.is_some();
    game.throttle = if holding {
        (game.throttle + dt / b.speed_up).min(1.0)
    } else {
        (game.throttle - dt / b.slow_down).max(0.0)
    };
    game.speed = b.top * smooth(game.throttle);
    if let Some(v) = input.steer {
        if v.x.hypot(v.y) > b.dead_zone {
            let want = v.x.atan2(-v.y);
            let rate = b.turn_stopped + (b.turn - b.turn_stopped) * (game.speed / b.top);
            let turn = wrap(want - game.heading).clamp(-rate * dt, rate * dt);
            game.heading = wrap(game.heading + turn);
        }
    }
    game.x += game.heading.sin() * game.speed * dt;
    game.y -= game.heading.cos() * game.speed * dt;
    game.taken.retain(|t| (game.time - t.at) < t.n as f64 * fi.school.regrow);

    // Setting off brings the line in.
    if holding && game.line != Line::Idle {
        game.line = Line::Idle;
        events.push(Event::SailedOff);
    }
    if was_moving && stopped(game) && !holding && game.line == Line::Idle {
        events.push(Event::Stopped);
    }

    // The main button.
    if input.act {
        match game.line.clone() {
            Line::Idle if holding || !stopped(game) => events.push(Event::Moving),
            Line::Idle => {
                let at = cast_point(game);
                let school = school_at(game, at.x, at.y).map(|(s, _)| s.kind);
                game.line = Line::Waiting { x: at.x, y: at.y, wait: 0.0 };
                events.push(Event::Cast { school });
            }
            Line::Waiting { .. } => {
                game.line = Line::Idle;
                events.push(Event::LineIn);
            }
            Line::Bite { x, y, particle, .. } => {
                // The marker starts at the left and the first zone sits in the right half, so there is time to watch it come.
                let size = fi.reel.zone.get(particle);
                let zone = 0.5 + size / 2.0 + next(&mut game.seed) * (0.5 - size);
                game.line = Line::Reeling {
                    x,
                    y,
                    particle,
                    marker: 0.0,
                    dir: 1.0,
                    zone,
                    hits: 0,
                    misses: 0,
                };
                events.push(Event::Hook { particle, need: fi.reel.hits });
            }
            Line::Reeling {
                x,
                y,
                particle,
                marker,
                dir,
                zone,
                hits,
                misses,
            } => {
                let r = &fi.reel;
                let size = r.zone.get(particle);
                if (marker - zone).abs() <= size / 2.0 {
                    let hits = hits + 1;
                    if hits >= r.hits {
                        land(game, x, y, particle, &mut events);
                    } else {
                        // The zone jumps somewhere new, away from the marker.
                        let room = 1.0 - size;
                        let mut zone = size / 2.0 + next(&mut game.seed) * room;
                        if (zone - marker).abs() < size * 1.5 {
                            zone = size / 2.0 + (zone - size / 2.0 + room / 2.0) % room;
                        }
                        game.line = Line::Reeling {
                            x,
                            y,
                            particle,
                            marker,
                            dir,
                            zone,
                            hits,
                            misses,
                        };
                        events.push(Event::ReelHit { particle, left: r.hits - hits });
                    }
                } else {
                    let misses = misses + 1;
                    if misses >= r.misses {
                        game.line = Line::Idle;
                        events.push(Event::Escape { particle });
                    } else {
                        game.line = Line::Reeling {
                            x,
                            y,
                            particle,
                            marker,
                            dir,
                            zone,
                            hits,
                            misses,
                        };
                        events.push(Event::ReelMiss {
                            particle,
                            left: r.misses - misses,
                        });
                    }
                }
            }
        }
        if events.iter().any(|e| !matches!(e, Event::Stopped)) {
            return events;
        }
    }

    match game.line.clone() {
        Line::Idle => {}
        Line::Waiting { x, y, wait } => {
            let wait = wait + dt;
            game.line = Line::Waiting { x, y, wait };
            if wait >= fi.bite.wait {
                let found = school_at(game, x, y);
                let rate = match &found {
                    Some((_, d)) => fi.bite.in_school * (1.0 - 0.5 * d),
                    None => fi.bite.open_water,
                };
                if next(&mut game.seed) < 1.0 - (-rate * dt).exp() {
                    let particle = match found {
                        Some((s, _)) => s.kind,
                        None => pick_kind(next(&mut game.seed)),
                    };
                    game.line = Line::Bite {
                        x,
                        y,
                        particle,
                        left: fi.bite.window,
                    };
                    events.push(Event::Bite { particle });
                }
            }
        }
        Line::Bite { x, y, particle, left } => {
            let left = left - dt;
            if left <= 0.0 {
                game.line = Line::Waiting { x, y, wait: 0.0 };
                events.push(Event::Missed { particle });
            } else {
                game.line = Line::Bite { x, y, particle, left };
            }
        }
        Line::Reeling {
            x,
            y,
            particle,
            marker,
            dir,
            zone,
            hits,
            misses,
        } => {
            // The marker sweeps back and forth, a little faster after each hit.
            let r = &fi.reel;
            let speed = r.speed.get(particle) * (1.0 + r.speed_up * hits as f64);
            let mut marker = marker + dir * speed * dt;
            let mut dir = dir;
            if marker > 1.0 {
                marker = 2.0 - marker;
                dir = -1.0;
            } else if marker < 0.0 {
                marker = -marker;
                dir = 1.0;
            }
            game.line = Line::Reeling {
                x,
                y,
                particle,
                marker,
                dir,
                zone,
                hits,
                misses,
            };
        }
    }
    events
}
