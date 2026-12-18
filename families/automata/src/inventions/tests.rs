use super::*;

fn run(kind: Kind, w: usize, initial: usize, [a, b, c]: [usize; 3], seed: u32) -> World {
    World::new(
        Config {
            kind,
            w,
            h: w / 2,
            initial,
            a,
            b,
            c,
        },
        seed,
    )
}

#[test]
fn fork_rotates_before_inheritance_and_a_collision_blocks_both_children() {
    let mut r = run(Script, 64, 3, [1, 18, 0], 42);
    let center = 16 * 64 + 32;
    r.now.cells[center] = packet(1, 0);
    r.seek(1, 1);
    assert_eq!(r.now.cells[center - 65], packet(128, 7));
    assert_eq!(r.now.cells[center - 63], packet(129, 1));
    assert_eq!(r.now.aux[center], 18.);
    let mut r = run(Script, 64, 3, [0, 2, 8], 42);
    r.now.cells[center - 1] = packet(0, 2);
    r.now.cells[center + 1] = packet(0, 6);
    r.seek(1, 1);
    assert_eq!(r.now.cells[center], -2049.);
    r.seek(3, 2);
    assert!(r.now.cells.iter().all(|&v| v == 0.));
}

#[test]
fn a_longer_trail_can_end_growth() {
    for (life, tips) in [(18, 176), (26, 0)] {
        let mut r = run(Script, 160, 0, [96, life, 6], 42);
        r.seek(132, 132);
        assert_eq!(r.now.cells.iter().filter(|&&v| v > 0.).count(), tips);
    }
}

#[test]
fn all_turns_are_lane_permutations_even_with_leaks() {
    let rays = |r: &World| {
        r.now
            .cells
            .iter()
            .map(|&v| (v as u32 & 15).count_ones())
            .sum::<u32>()
    };
    for hand in 0..3 {
        for threshold in [2, 7] {
            let mut r = run(Glass, 64, hand, [threshold, hand, hand * 2], 57);
            let total = rays(&r);
            assert!(total > 0);
            for step in 1..=100 {
                r.seek(step, 1);
                assert_eq!(rays(&r), total);
                assert!(r.now.aux.iter().all(|q| q.abs() < threshold as f32));
            }
        }
    }
}

#[test]
fn all_three_gates_recover_both_planes_exactly_and_errors_stay_on_the_right() {
    for gate in 0..3 {
        for (flips, plane) in [(0, 0), (1, 0), (3, 1)] {
            let mut r = run(Rewind, 80, 0, [gate, flips, plane], 17);
            let start = r.now.clone();
            let mismatches = |r: &World| {
                [&r.now.cells, &r.now.aux]
                    .into_iter()
                    .map(|bits| {
                        bits.chunks_exact(80)
                            .map(|row| (0..40).filter(|&x| row[x] != row[x + 40]).count())
                            .sum::<usize>()
                    })
                    .sum::<usize>()
            };
            r.seek(63, 63);
            assert_eq!(mismatches(&r), 0);
            r.seek(64, 1);
            assert_eq!(mismatches(&r), flips);
            r.seek(128, 64);
            assert_eq!(mismatches(&r) == 0, flips == 0);
            for (before, after) in [(&start.cells, &r.now.cells), (&start.aux, &r.now.aux)] {
                for (a, b) in before.chunks_exact(80).zip(after.chunks_exact(80)) {
                    assert_eq!(a[..40], b[..40]);
                }
            }
        }
    }
}

#[test]
fn opposite_velocities_leave_the_same_mark() {
    let mut r = run(Rails, 64, 1, [148, 91, 0], 42);
    r.now.agents = vec![[3., 4., 1., 0.], [5., 4., -1., 0.]];
    r.seek(1, 1);
    assert_eq!(r.now.cells[4 * 64 + 4], 0.72);
    assert_eq!(r.now.aux[4 * 64 + 4], 0.);
    assert_eq!(r.now.agents[0][2] + r.now.agents[1][2], 0.);
}

#[test]
fn memory_brush_preserves_brightness_and_only_fatigue_breaks_uniformity() {
    for (fatigue, expected) in [(0, 0.5), (114, 0.272)] {
        let mut r = run(Lace, 64, 3, [3, 146, fatigue], 42);
        r.now.edit_invention(r.cfg, 0, 3);
        assert_eq!(r.now.cells[0], 0.5);
        assert_eq!(r.now.aux[0], 1.);
        r.seek(1, 1);
        assert!((r.now.cells[0] - expected).abs() < 1e-6);
        r.now.edit_invention(r.cfg, 0, 0);
        assert_eq!(r.now.cells[0], 0.5);
        assert_eq!(r.now.aux[0], 0.5);
    }
}

#[test]
fn a_clock_reads_the_short_signed_gap_across_the_phase_seam() {
    let mut r = run(Choir, 64, 3, [4, 100, 0], 42);
    r.now.cells[4] = 0.98;
    r.seek(1, 1);
    assert!((r.now.cells[0] - 0.9925).abs() < 1e-6);
}

#[test]
fn field_runs_stay_bounded_and_replay_the_same_edits() {
    for (kind, args) in [
        (Rails, [300, 99, 180]),
        (Lace, [14, 260, 220]),
        (Choir, [24, 100, 100]),
    ] {
        for seed in 1..=3 {
            let mut r = run(kind, 64, 0, args, seed);
            r.seek(34, 34);
            r.paint(Mark {
                t: 34,
                tool: 2,
                from: 8,
                to: 32,
            });
            r.seek(268, 268);
            let end = r.now.clone();
            for &v in &end.cells {
                match kind {
                    Rails => assert!(v.is_finite()),
                    Lace => assert!((0.0..=1.).contains(&v)),
                    Choir => assert!((0.0..1.).contains(&v)),
                    _ => unreachable!(),
                }
            }
            for &[x, y, dx, dy] in &end.agents {
                assert!((0.0..64.).contains(&x) && (0.0..32.).contains(&y));
                assert!((dx * dx + dy * dy - 1.).abs() < 0.0001);
            }
            r.seek(10, 10);
            r.seek(35, 35);
            r.checkpoints.truncate(2);
            r.seek(268, 268);
            assert_eq!(r.now.cells, end.cells);
            assert_eq!(r.now.aux, end.aux);
            assert_eq!(r.now.agents, end.agents);
        }
    }
}
