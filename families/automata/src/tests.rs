use super::*;

fn world(kind: Kind, initial: usize, a: usize, b: usize, c: usize) -> World {
    World::new(
        Config {
            kind,
            w: 64,
            h: 32,
            initial,
            a,
            b,
            c,
        },
        42,
    )
}
fn live(r: &World) -> Vec<usize> {
    r.now
        .cells
        .iter()
        .enumerate()
        .filter_map(|(i, &x)| (x == 1.).then_some(i))
        .collect()
}
fn tap(time: usize, tool: usize, at: usize) -> Mark {
    Mark {
        t: time,
        tool,
        from: at,
        to: at,
    }
}

#[test]
fn life_translates_and_oscillates() {
    let mut glider = world(Life, 1, 8, 12, 0);
    let shifted: Vec<_> = live(&glider).iter().map(|i| i + 65).collect();
    assert_eq!(shifted.len(), 5);
    glider.seek(4, 4);
    assert_eq!(live(&glider), shifted);
    let mut blinker = world(Life, 2, 8, 12, 0);
    let old = live(&blinker);
    blinker.seek(1, 1);
    assert_eq!(live(&blinker), [992, 1056, 1120]);
    blinker.seek(2, 1);
    assert_eq!(live(&blinker), old);
}

#[test]
fn rule_90_is_xor_even_across_wrapped_rows_and_columns() {
    let mut r = world(Line, 1, 90, 0, 0);
    for t in 0..100 {
        let previous = r.now.cells[t % 32 * 64..][..64].to_vec();
        r.seek(t + 1, 1);
        for x in 0..64 {
            assert_eq!(
                r.now.cells[(t + 1) % 32 * 64 + x],
                (previous[(x + 63) % 64] != previous[(x + 1) % 64]) as u8 as f32
            );
        }
    }
}
#[test]
fn firing_requires_a_pair_and_is_followed_by_rest() {
    let mut r = world(Brain, 2, 2, 0, 0);
    r.paint(tap(0, 1, 0));
    r.paint(tap(0, 1, 1));
    r.seek(1, 1);
    assert_eq!(live(&r), [64, 65, 1984, 1985]);
    assert_eq!(r.now.cells[0], 2.);
    r.seek(2, 1);
    assert_eq!(r.now.cells[0], 0.);
}
#[test]
fn cyclic_threshold_and_phase_wrap() {
    let mut r = world(Cyclic, 0, 5, 5, 4);
    let init = r.now.cells.clone();
    r.seek(5, 5);
    assert_eq!(r.now.cells, init);
    r.cfg.b = 1;
    r.now.cells.fill(0.);
    r.now.cells[0] = 4.;
    r.seek(6, 1);
    assert_eq!(r.now.cells[0], 0.);
}
#[test]
fn ants_four_turns_then_a_translating_highway() {
    let mut r = World::new(
        Config {
            kind: Ant,
            w: 192,
            h: 96,
            initial: 0,
            a: 0,
            b: 0,
            c: 0,
        },
        42,
    );
    r.seek(4, 4);
    assert_eq!(live(&r).len(), 4);
    assert_eq!(r.now.agents[0], [96., 48., 0., -1.]);
    r.seek(10800, 10800);
    let [x, y, u, v] = r.now.agents[0];
    r.seek(10904, 104);
    let [xx, yy, uu, vv] = r.now.agents[0];
    assert_eq!([(xx - x).abs(), (yy - y).abs(), uu, vv], [2., 2., u, v]);
}
#[test]
fn fire_moves_one_edge_per_tick() {
    let mut r = world(Fire, 0, 0, 0, 100);
    for t in 0..10 {
        r.seek(t, 1);
        for (i, &v) in r.now.cells.iter().enumerate() {
            let distance = (i % 64).abs_diff(32) + (i / 64).abs_diff(16);
            assert_eq!(
                v,
                if distance == t {
                    2.
                } else if distance < t {
                    0.
                } else {
                    1.
                }
            );
        }
    }
}
#[test]
fn sand_accounts_for_all_input_and_edge_losses() {
    let mut r = world(Sand, 0, 0, 0, 0);
    r.paint(tap(0, 1, 0));
    r.seek(1, 1);
    assert_eq!(r.now.loss, 2);
    assert_eq!(live(&r), [1, 64]);
    let mut r = world(Sand, 2, 6000, 7, 0);
    for t in 1..100 {
        if t == 42 {
            r.paint(tap(t - 1, 0, 100));
        }
        r.seek(t, 1);
        let left = r.now.cells.iter().sum::<f32>();
        assert_eq!(left as usize + r.now.loss, r.now.added);
    }
}
#[test]
fn reaction_has_a_uniform_fixed_point_and_local_conversion() {
    let mut r = world(Dye, 1, 260, 610, 0);
    r.now.cells.fill(0.);
    r.now.aux.fill(1.);
    r.seek(1, 1);
    assert!(r.now.cells.iter().all(|&v| v == 0.));
    r.now.cells.fill(0.5);
    r.seek(2, 1);
    assert!((r.now.cells[0] - 0.7065).abs() < 0.00001);
    assert!((r.now.aux[0] - 0.75).abs() < 0.00001);
}
#[test]
fn walls_hold_and_block_waves() {
    let mut r = world(Wave, 3, 68, 0, 18);
    r.paint(Mark {
        t: 0,
        tool: 3,
        from: 32,
        to: 31 * 64 + 32,
    });
    r.paint(tap(0, 1, 16 * 64 + 24));
    r.seek(80, 80);
    for y in 1..31 {
        assert_eq!(r.now.cells[y * 64 + 32], WALL);
        assert!(
            r.now.cells[y * 64 + 33..(y + 1) * 64]
                .iter()
                .all(|&v| v == 0.)
        );
    }
    assert!(r.now.cells.iter().any(|&v| v > 0.01));
}
#[test]
fn headings_stay_normalized_and_positions_stay_on_the_board() {
    let mut r = world(Flock, 1, 165, 110, 240);
    r.seek(50, 50);
    for &[x, y, u, v] in &r.now.agents {
        assert!((0.0..64.).contains(&x) && (0.0..32.).contains(&y));
        assert!((u * u + v * v - 1.).abs() < 1e-5);
    }
}
#[test]
fn editing_a_checkpoint_discards_later_history_and_replays_every_channel() {
    for mut r in [
        world(Fire, 0, 140, 120, 80),
        world(Dye, 1, 260, 610, 0),
        world(Wave, 2, 55, 4, 18),
        world(Flock, 1, 165, 110, 240),
        world(Sand, 1, 80, 2, 0),
    ] {
        let mut fresh = World::new(r.cfg, 42);
        let stroke = tap(64, 1, 16 * 64 + 27);
        r.seek(100, 100);
        r.seek(64, 10);
        r.paint(stroke);
        r.seek(98, 98);
        fresh.paint(stroke);
        while fresh.seek(98, 7) < 98 {}
        for t in [98, 12, 64, 87, 98] {
            r.seek(t, 100);
            fresh.seek(t, 100);
            assert_eq!(r.now.cells, fresh.now.cells);
            assert_eq!(r.now.aux, fresh.now.aux);
            assert_eq!(r.now.agents, fresh.now.agents);
            assert_eq!(r.now.seed, fresh.now.seed);
            assert_eq!(r.now.loss, fresh.now.loss);
        }
    }
}
