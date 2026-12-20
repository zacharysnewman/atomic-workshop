//! Particle Collector simulation, like `src/collector/game.ts`. Deterministic for a given seed.
//! Particles fly in, settle into a formation and swoop at the collector. Every particle the player hits is collected.
use crate::progress::{Counts, Particle};
use crate::rules;
use serde::{Deserialize, Serialize};

fn c() -> &'static rules::Collector {
    &rules::rules().collector
}

pub fn radius(k: Particle) -> f64 {
    let r = &c().radius;
    match k {
        Particle::Proton => r.proton,
        Particle::Neutron => r.neutron,
        Particle::Electron => r.electron,
    }
}

fn dive_speed(k: Particle) -> f64 {
    let s = &c().dive_speed;
    match k {
        Particle::Proton => s.proton,
        Particle::Neutron => s.neutron,
        Particle::Electron => s.electron,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Wait,
    Enter,
    Form,
    Dive,
    Return,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Enemy {
    pub id: u64,
    #[serde(rename = "type")]
    pub kind: Particle,
    pub x: f64,
    pub y: f64,
    /// Home position in the formation, before it sways and breathes.
    pub hx: f64,
    pub hy: f64,
    pub mode: Mode,
    /// Progress along the current path, 0 to 1.
    pub t: f64,
    /// Seconds the current path takes.
    pub dur: f64,
    pub path: Vec<Point>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Shot {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum GameEvent {
    Shoot,
    Collect { particle: Particle, x: f64, y: f64 },
    Hit { shields: i64 },
    Wave { wave: u64 },
    Over,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Input {
    /// -1 left, 1 right, 0 still. From the keyboard.
    pub dir: f64,
    /// Where a finger or mouse is pointing, in game units.
    pub target_x: Option<f64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Ready,
    Playing,
    Paused,
    Over,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Game {
    pub status: Status,
    /// Fewer moving effects for players who prefer reduced motion.
    pub calm: bool,
    pub time: f64,
    pub seed: i32,
    pub ship_x: f64,
    pub shields: i64,
    pub invulnerable: f64,
    pub wave: u64,
    pub wave_pause: f64,
    pub fire_timer: f64,
    pub dive_timer: f64,
    pub next_id: u64,
    pub enemies: Vec<Enemy>,
    pub shots: Vec<Shot>,
    /// Particles collected this run.
    pub run: Counts,
}

/// Small seeded random number generator (mulberry32), the same numbers as the TypeScript.
pub fn random(game: &mut Game) -> f64 {
    game.seed = game.seed.wrapping_add(0x6d2b79f5);
    let mut t = game.seed as u32;
    t = (t ^ (t >> 15)).wrapping_mul(t | 1);
    t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    (t ^ (t >> 14)) as f64 / 4294967296.0
}

pub fn create_game(seed: i32, calm: bool) -> Game {
    Game {
        status: Status::Ready,
        calm,
        time: 0.0,
        seed,
        ship_x: c().width / 2.0,
        shields: c().shields,
        invulnerable: 0.0,
        wave: 0,
        wave_pause: 0.0,
        fire_timer: 0.0,
        dive_timer: 3.0,
        next_id: 1,
        enemies: vec![],
        shots: vec![],
        run: Counts::default(),
    }
}

pub fn start(game: &mut Game) {
    *game = Game {
        status: Status::Playing,
        ..create_game(game.seed, game.calm)
    };
    spawn_wave(game);
}

fn bezier(path: &[Point], t: f64) -> Point {
    let mut pts = path.to_vec();
    while pts.len() > 1 {
        pts = pts
            .windows(2)
            .map(|w| Point {
                x: w[0].x + (w[1].x - w[0].x) * t,
                y: w[0].y + (w[1].y - w[0].y) * t,
            })
            .collect();
    }
    pts[0]
}

pub fn spawn_wave(game: &mut Game) {
    game.wave += 1;
    let rows = if game.wave == 1 { 3 } else { 4 };
    let mut order = 0.0;
    for r in 0..rows {
        for col in 0..c().cols {
            let roll = random(game);
            let kind = if roll < 1.0 / 3.0 {
                Particle::Proton
            } else if roll < 2.0 / 3.0 {
                Particle::Neutron
            } else {
                Particle::Electron
            };
            let hx = c().width / 2.0 + (col as f64 - (c().cols as f64 - 1.0) / 2.0) * c().col_gap;
            let hy = c().top + r as f64 * c().row_gap;
            let from_left = (r + col) % 2 == 0;
            let sx = if from_left { -30.0 } else { c().width + 30.0 };
            let id = game.next_id;
            game.next_id += 1;
            game.enemies.push(Enemy {
                id,
                kind,
                x: sx,
                y: -30.0,
                hx,
                hy,
                mode: Mode::Wait,
                // Negative progress staggers the entry: each particle waits its turn.
                t: -order * 0.06,
                dur: 1.6,
                path: vec![
                    Point { x: sx, y: -30.0 },
                    Point {
                        x: if from_left { c().width * 0.8 } else { c().width * 0.2 },
                        y: c().height * 0.45,
                    },
                    Point { x: hx, y: hy },
                ],
            });
            order += 1.0;
        }
    }
    game.dive_timer = 3.2;
}

/// Where a particle's formation slot is right now. Reduced motion keeps the grid still.
pub fn slot(game: &Game, hx: f64, hy: f64) -> Point {
    if game.calm {
        return Point { x: hx, y: hy };
    }
    let spread = 1.0 + c().formation.breathe * (0.5 - 0.5 * (game.time * c().formation.breathe_speed).cos());
    Point {
        x: c().width / 2.0 + (hx - c().width / 2.0) * spread + (game.time * c().formation.sway_speed).sin() * c().formation.sway,
        y: c().top + (hy - c().top) * spread,
    }
}

fn start_dive(game: &mut Game, i: usize) {
    let ship_x = game.ship_x;
    let speed = dive_speed(game.enemies[i].kind) * (1.0 + ((game.wave as f64) - 1.0).min(6.0) * 0.08) * if game.calm { 0.7 } else { 1.0 };
    let e = &mut game.enemies[i];
    let side = if e.x < ship_x { -1.0 } else { 1.0 };
    e.mode = Mode::Dive;
    e.t = 0.0;
    e.dur = 2.6 / speed;
    e.path = vec![
        Point { x: e.x, y: e.y },
        Point {
            x: e.x + side * 70.0,
            y: e.y - 50.0,
        },
        Point {
            x: ship_x,
            y: c().height * 0.62,
        },
        Point {
            x: ship_x - side * 50.0,
            y: c().height + 40.0,
        },
    ];
}

/// JavaScript's Math.sign: 0 stays 0.
fn sign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        0.0
    }
}

pub fn step(game: &mut Game, dt: f64, input: Input) -> Vec<GameEvent> {
    let mut events = vec![];
    if game.status != Status::Playing {
        return events;
    }
    let dt = dt.min(0.05);
    game.time += dt;

    // Move the collector.
    match input.target_x {
        Some(tx) => {
            let d = tx - game.ship_x;
            game.ship_x += sign(d) * d.abs().min(c().ship_speed_pointer * dt);
        }
        None => game.ship_x += input.dir * c().ship_speed_keys * dt,
    }
    game.ship_x = (c().width - c().ship_radius - 4.0).min(game.ship_x).max(c().ship_radius + 4.0);
    game.invulnerable = (game.invulnerable - dt).max(0.0);

    // Fire automatically, so one thumb is enough to play.
    game.fire_timer -= dt;
    if game.fire_timer <= 0.0 && game.shots.len() < c().max_shots && game.wave_pause <= 0.0 {
        game.shots.push(Shot {
            x: game.ship_x,
            y: c().ship_y() - c().ship_radius,
        });
        game.fire_timer = c().shot_interval;
        events.push(GameEvent::Shoot);
    }
    for s in &mut game.shots {
        s.y -= c().shot_speed * dt;
    }
    game.shots.retain(|s| s.y > -10.0);

    // Move the particles.
    for i in 0..game.enemies.len() {
        if game.enemies[i].mode == Mode::Wait {
            let e = &mut game.enemies[i];
            e.t += dt / e.dur;
            if e.t >= 0.0 {
                e.mode = Mode::Enter;
            } else {
                continue;
            }
        }
        let (hx, hy) = (game.enemies[i].hx, game.enemies[i].hy);
        let at = slot(game, hx, hy);
        let e = &mut game.enemies[i];
        if e.mode == Mode::Form {
            e.x = at.x;
            e.y = at.y;
            continue;
        }
        e.t = (e.t + dt / e.dur).min(1.0);
        let p = if e.mode == Mode::Enter || e.mode == Mode::Return {
            let mut path = e.path[..e.path.len() - 1].to_vec();
            path.push(at);
            bezier(&path, e.t)
        } else {
            bezier(&e.path, e.t)
        };
        e.x = p.x;
        e.y = p.y;
        if e.t >= 1.0 {
            if e.mode == Mode::Dive {
                e.mode = Mode::Return;
                e.t = 0.0;
                e.dur = 1.2;
                e.path = vec![Point { x: e.hx, y: -30.0 }, Point { x: e.hx, y: e.hy }];
                e.x = e.hx;
                e.y = -30.0;
            } else {
                e.mode = Mode::Form;
            }
        }
    }

    // Start new dives once the formation has settled.
    game.dive_timer -= dt;
    if game.dive_timer <= 0.0 {
        let mut ready: Vec<usize> = (0..game.enemies.len()).filter(|&i| game.enemies[i].mode == Mode::Form).collect();
        let count = ready.len().min(if game.wave >= 3 { 2 } else { 1 });
        for _ in 0..count {
            let k = (random(game) * ready.len() as f64).floor() as usize;
            let i = ready.remove(k);
            start_dive(game, i);
        }
        let gap = (2.8 - (game.wave as f64 - 1.0) * 0.3).max(1.1);
        game.dive_timer = gap * if game.calm { 1.4 } else { 1.0 };
    }

    // Shots collect particles.
    for si in 0..game.shots.len() {
        let s = game.shots[si].clone();
        let hit = game
            .enemies
            .iter()
            .position(|e| e.mode != Mode::Wait && e.y > -10.0 && (e.x - s.x).hypot(e.y - s.y) < radius(e.kind) + 4.0);
        if let Some(h) = hit {
            game.shots[si].y = -100.0;
            let e = game.enemies.remove(h);
            *game.run.get_mut(e.kind) += 1;
            events.push(GameEvent::Collect {
                particle: e.kind,
                x: e.x,
                y: e.y,
            });
        }
    }
    game.shots.retain(|s| s.y > -10.0);

    // Diving particles knock out a shield.
    if game.invulnerable <= 0.0 {
        let (sx, sy) = (game.ship_x, c().ship_y());
        let crash = game
            .enemies
            .iter()
            .position(|e| e.mode == Mode::Dive && (e.x - sx).hypot(e.y - sy) < radius(e.kind) + c().ship_radius - 3.0);
        if let Some(hit) = crash {
            game.enemies.remove(hit);
            game.shields -= 1;
            game.invulnerable = c().invulnerable;
            events.push(GameEvent::Hit { shields: game.shields });
            if game.shields <= 0 {
                game.status = Status::Over;
                game.shots.clear();
                events.push(GameEvent::Over);
                return events;
            }
        }
    }

    // Next wave.
    if game.enemies.is_empty() {
        if game.wave_pause <= 0.0 {
            game.wave_pause = c().wave_pause;
        } else {
            game.wave_pause -= dt;
            if game.wave_pause <= 0.0 {
                game.wave_pause = 0.0;
                spawn_wave(game);
                events.push(GameEvent::Wave { wave: game.wave });
            }
        }
    }
    events
}
