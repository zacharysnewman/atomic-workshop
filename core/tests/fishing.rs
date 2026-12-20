use atomic_core::fishing::{cast_point, create_game, say, school_at, schools_near, step, stopped, Event, Game, Input, Line, Vec2};
use atomic_core::progress::Particle;
use atomic_core::rules::rules;

const DT: f64 = 1.0 / 60.0;

fn hold(dx: f64, dy: f64) -> Input {
    Input {
        steer: Some(Vec2 { x: dx, y: dy }),
        ..Input::default()
    }
}

fn run(g: &mut Game, secs: f64, input: Input) -> Vec<Event> {
    let mut all = vec![];
    for _ in 0..(secs / DT).round() as usize {
        all.extend(step(g, DT, input));
    }
    all
}

fn act() -> Input {
    Input { act: true, ..Input::default() }
}

/// Sails to just outside a school and turns to face it, then stops, so a cast lands in it.
fn stop_facing_a_school(g: &mut Game) -> Particle {
    let s = schools_near(g, 400.0).into_iter().next().expect("a school near the start");
    let d = rules().fishing.cast.distance;
    let dir = (s.x - g.x).atan2(-(s.y - g.y));
    g.x = s.x - dir.sin() * d;
    g.y = s.y + dir.cos() * d;
    g.heading = dir;
    assert!(school_at(g, cast_point(g).x, cast_point(g).y).is_some());
    s.kind
}

#[test]
fn holding_speeds_up_slowly_and_smoothly_and_letting_go_stops_more_quickly() {
    let b = &rules().fishing.boat;
    let mut g = create_game(1, false);
    step(&mut g, DT, hold(0.0, -50.0));
    let first = g.speed;
    assert!(first > 0.0 && first < b.top * 0.01, "eases in: {first}");
    let mut ups = 0.0;
    while g.speed < b.top {
        step(&mut g, DT, hold(0.0, -50.0));
        ups += DT;
    }
    assert!((ups - b.speed_up).abs() < 0.05);
    let y = g.y;
    let mut downs = 0.0;
    while g.speed > 0.0 {
        step(&mut g, DT, Input::default());
        downs += DT;
    }
    assert!(downs < ups, "slowing down ({downs}) is quicker than speeding up ({ups})");
    assert!((downs - b.slow_down).abs() < 0.05);
    assert!(g.y < y, "it glides on while slowing");
}

#[test]
fn the_drag_steers_and_a_tiny_drag_sails_straight() {
    let mut g = create_game(1, false);
    run(&mut g, 3.0, hold(80.0, 0.0));
    assert!((g.heading - std::f64::consts::FRAC_PI_2).abs() < 0.01, "turned to the right: {}", g.heading);
    let h = g.heading;
    run(&mut g, 1.0, hold(2.0, 3.0));
    assert_eq!(g.heading, h);
    let x = g.x;
    run(&mut g, 1.0, hold(2.0, 3.0));
    assert!(g.x > x + 50.0);
}

#[test]
fn the_line_can_only_be_cast_once_the_boat_has_stopped() {
    let mut g = create_game(1, false);
    run(&mut g, 1.0, hold(0.0, -40.0));
    let ev = step(&mut g, DT, act());
    assert_eq!(ev, vec![Event::Moving]);
    assert_eq!(g.line, Line::Idle);
    let ev = run(&mut g, 2.0, Input::default());
    assert!(ev.contains(&Event::Stopped));
    assert!(stopped(&g));
    let ev = step(&mut g, DT, act());
    assert!(matches!(ev[0], Event::Cast { .. }));
    assert!(matches!(g.line, Line::Waiting { .. }));
    // Pressing again pulls it in, and setting sail brings it in too.
    assert_eq!(step(&mut g, DT, act()), vec![Event::LineIn]);
    step(&mut g, DT, act());
    assert_eq!(step(&mut g, DT, hold(0.0, -40.0)), vec![Event::SailedOff]);
    assert_eq!(g.line, Line::Idle);
}

#[test]
fn schools_are_the_same_for_everyone_and_go_on_forever() {
    let a = create_game(1, false);
    let mut b = create_game(999, false);
    assert_eq!(schools_near(&a, 600.0), schools_near(&b, 600.0));
    assert!(!schools_near(&a, 300.0).is_empty(), "the start has schools nearby");
    b.x = 1.0e6;
    b.y = -3.0e6;
    let far = schools_near(&b, 1500.0);
    assert!(far.len() > 3, "far away there are still schools: {}", far.len());
    for k in [Particle::Proton, Particle::Neutron, Particle::Electron] {
        let mut c = create_game(1, false);
        let seen = (0..40).any(|i| {
            c.x = i as f64 * 2000.0;
            schools_near(&c, 600.0).iter().any(|s| s.kind == k)
        });
        assert!(seen, "{k:?} schools exist");
    }
}

#[test]
fn reduced_motion_keeps_schools_still() {
    let mut g = create_game(1, true);
    let before = schools_near(&g, 400.0);
    run(&mut g, 5.0, Input::default());
    assert_eq!(before, schools_near(&g, 400.0));
    let mut m = create_game(1, false);
    run(&mut m, 5.0, Input::default());
    assert_ne!(before, schools_near(&m, 400.0));
}

/// Casts at a school, waits for a bite and hooks it. Returns the particle.
fn hook(g: &mut Game) -> Particle {
    let kind = stop_facing_a_school(g);
    step(g, DT, act());
    for _ in 0..60 * 60 {
        let ev = step(g, DT, Input::default());
        if let Some(Event::Bite { particle }) = ev.first() {
            assert_eq!(*particle, kind);
            assert!(matches!(step(g, DT, act())[0], Event::Hook { .. }));
            return kind;
        }
    }
    panic!("no bite in a minute at a school");
}

#[test]
fn a_school_bites_far_more_often_than_open_water() {
    let mut school = 0;
    let mut open = 0;
    for seed in 0..20 {
        let mut g = create_game(seed, false);
        stop_facing_a_school(&mut g);
        step(&mut g, DT, act());
        school += run(&mut g, 10.0, Input::default()).iter().filter(|e| matches!(e, Event::Bite { .. })).count();
        let mut o = create_game(seed, false);
        // Find open water: a cast point outside every school.
        while school_at(&o, cast_point(&o).x, cast_point(&o).y).is_some() || !schools_near(&o, 1.0).is_empty() {
            o.x += 37.0;
        }
        o.x += 5000.0;
        while school_at(&o, cast_point(&o).x, cast_point(&o).y).is_some() {
            o.x += 37.0;
        }
        step(&mut o, DT, act());
        open += run(&mut o, 10.0, Input::default()).iter().filter(|e| matches!(e, Event::Bite { .. })).count();
    }
    assert!(school > open * 5, "school bites {school}, open water {open}");
    assert!(school > 20);
}

#[test]
fn an_unhooked_bite_lets_go() {
    let mut g = create_game(3, false);
    stop_facing_a_school(&mut g);
    step(&mut g, DT, act());
    let ev = run(&mut g, 60.0, Input::default());
    assert!(ev.iter().any(|e| matches!(e, Event::Missed { .. })));
    assert!(matches!(g.line, Line::Waiting { .. } | Line::Bite { .. }));
}

/// Steps until the marker is inside the zone (or outside it, when `inside` is false), then presses.
fn press_when(g: &mut Game, inside: bool) -> Vec<Event> {
    let size = |k| rules().fishing.reel.zone.get(k);
    for _ in 0..60 * 10 {
        if let Line::Reeling { marker, zone, particle, .. } = g.line {
            // Well inside, or well outside, so one more step cannot carry it across the edge.
            let d = (marker - zone).abs();
            if (inside && d < size(particle) * 0.3) || (!inside && d > size(particle)) {
                return step(g, DT, act());
            }
        }
        step(g, DT, Input::default());
    }
    panic!("the marker never got there");
}

#[test]
fn the_marker_sweeps_back_and_forth_without_input() {
    let mut g = create_game(2, false);
    hook(&mut g);
    let mut turned = 0;
    let mut last = 1.0;
    for _ in 0..60 * 6 {
        step(&mut g, DT, Input::default());
        let Line::Reeling { marker, dir, .. } = g.line else { panic!("still reeling") };
        assert!((0.0..=1.0).contains(&marker));
        if dir != last {
            turned += 1;
            last = dir;
        }
    }
    assert!(turned >= 4, "it bounced {turned} times");
    assert!(matches!(g.line, Line::Reeling { hits: 0, misses: 0, .. }), "waiting is not a miss");
}

#[test]
fn presses_in_the_zone_land_the_catch_and_thin_the_school() {
    let need = rules().fishing.reel.hits;
    for seed in 0..6 {
        let mut g = create_game(seed, false);
        let kind = hook(&mut g);
        let at = cast_point(&g);
        let members = |g: &Game| school_at(g, at.x, at.y).map(|(s, _)| (s.id, s.members)).unwrap();
        let (id, before) = members(&g);
        for left in (1..need).rev() {
            assert_eq!(press_when(&mut g, true), vec![Event::ReelHit { particle: kind, left }]);
        }
        let amount = rules().fishing.catch.get(kind) as u64;
        assert_eq!(press_when(&mut g, true), vec![Event::Catch { particle: kind, amount }], "seed {seed}");
        assert_eq!(g.trip.get(kind), amount);
        assert_eq!(members(&g), (id, before - 1));
        // The school wins its particle back in time.
        run(&mut g, rules().fishing.school.regrow + 1.0, Input::default());
        assert!(g.taken.is_empty());
    }
}

#[test]
fn presses_outside_the_zone_let_the_particle_escape() {
    let misses = rules().fishing.reel.misses;
    let mut g = create_game(5, false);
    let kind = hook(&mut g);
    for left in (1..misses).rev() {
        assert_eq!(press_when(&mut g, false), vec![Event::ReelMiss { particle: kind, left }]);
    }
    assert_eq!(press_when(&mut g, false), vec![Event::Escape { particle: kind }]);
    assert_eq!(g.line, Line::Idle);
    assert_eq!(g.trip.get(kind), 0);
}

#[test]
fn every_event_has_a_message() {
    let k = Particle::Electron;
    for e in [
        Event::Cast { school: Some(k) },
        Event::Cast { school: None },
        Event::LineIn,
        Event::SailedOff,
        Event::Moving,
        Event::Stopped,
        Event::Bite { particle: k },
        Event::Missed { particle: k },
        Event::Hook { particle: k, need: 3 },
        Event::Hook { particle: k, need: 1 },
        Event::ReelHit { particle: k, left: 2 },
        Event::ReelHit { particle: k, left: 1 },
        Event::ReelMiss { particle: k, left: 2 },
        Event::ReelMiss { particle: k, left: 1 },
        Event::Catch { particle: k, amount: 4 },
        Event::Escape { particle: k },
    ] {
        let s = say(&e).unwrap();
        assert!(!s.contains('{'), "{s}");
    }
    assert_eq!(
        say(&Event::Catch { particle: k, amount: 4 }).unwrap(),
        "You caught 4 electrons. They're in your inventory, ready for the Atom Builder."
    );
}
