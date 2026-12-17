use super::problem::{Edit, MAX};
use super::*;

const RUN: Settings = Settings {
    schedule: Schedule::Geometric,
    temp: 4.,
    half: 336,
    rule: Rule::Metropolis,
    alternate: false,
    seed: 42,
};

#[test]
fn frame_layout_and_reject_bad_arguments() {
    assert_eq!(size_of::<Data>(), 64 + 32 * 32);
    assert_eq!(search_stride(), 160);
    for (kind, n) in [(5, 8), (1, 33), (0, 3), (2, 17), (4, 19)] {
        assert!(search_trace(kind, n, 0, 0, 1, 2., 48, 0, 1).is_null());
    }
    assert!(search_trace(0, 8, 1, 0, 1, f64::NAN, 48, 0, 1).is_null());
    assert!(search_trace(1, 12, 2, 0, 1, 2., 0, 0, 1).is_null());
}
#[test]
fn recorded_states_match_every_edit_and_monotone_records() {
    let mut rows = vec![];
    for kind in Kind::ALL {
        for alternate in [false, true] {
            let p = Problem::new(Id {
                kind,
                n: 10,
                instance: 2,
            });
            simulate(&p, Settings { alternate, ..RUN }, &mut rows);
            let mut record = 0;
            for (t, row) in rows.iter().enumerate() {
                assert_eq!(row.energy, p.cost(&row.current) as f64);
                assert_eq!(row.greedy, p.cost(&row.control) as f64);
                assert!(row.energy >= p.bound as f64 && row.greedy >= p.bound as f64);
                if row.energy < rows[record].energy {
                    record = t;
                }
                assert_eq!(row.record, record as f64);
                let e = Edit {
                    i: row.i as usize,
                    j: row.j as usize,
                    shift: row.shift as u8,
                };
                let mut next = row.current;
                p.apply(&mut next, e, alternate);
                let before = row.energy;
                assert_eq!(row.delta, p.cost(&next) as f64 - before);
                assert_eq!(row.accepted, f64::from(row.uniform < row.chance));
                let mut inverse = next;
                let shift = if kind == Kind::Coloring {
                    3 - e.shift
                } else {
                    1
                };
                p.apply(&mut inverse, Edit { shift, ..e }, alternate);
                assert_eq!(inverse, row.current);
                if let Some(after) = rows.get(t + 1) {
                    assert!(after.greedy <= row.greedy);
                    assert_eq!(
                        after.current,
                        if row.accepted == 1. {
                            next
                        } else {
                            row.current
                        }
                    );
                }
            }
        }
    }
}
#[test]
fn changing_the_rule_preserves_the_proposals_and_the_control() {
    let p = Problem::new(Id {
        kind: Kind::Queens,
        n: 16,
        instance: 1,
    });
    let mut hot = vec![];
    let mut cold = vec![];
    simulate(&p, RUN, &mut hot);
    simulate(
        &p,
        Settings {
            rule: Rule::Greedy,
            ..RUN
        },
        &mut cold,
    );
    for (a, b) in hot.iter().zip(&cold) {
        assert_eq!((a.i, a.j, a.uniform), (b.i, b.j, b.uniform));
        assert_eq!(a.control, b.current);
        assert_eq!(b.current, b.control);
    }
    simulate(&p, Settings { temp: 0., ..RUN }, &mut cold);
    for b in cold {
        assert_eq!(b.current, b.control);
    }
}

#[test]
fn small_exact_references_match_brute_force() {
    fn tours(p: &Problem, s: &mut State, i: usize) -> i32 {
        if i == p.id.n {
            return p.cost(s);
        }
        (i..p.id.n)
            .map(|j| {
                s.swap(i, j);
                let d = tours(p, s, i + 1);
                s.swap(i, j);
                d
            })
            .min()
            .unwrap()
    }
    for instance in 1..=4 {
        for kind in Kind::ALL {
            let n = 8;
            let p = Problem::new(Id { kind, n, instance });
            let best = match kind {
                Kind::Tour | Kind::Queens => {
                    let mut order = p.start;
                    tours(&p, &mut order, usize::from(kind == Kind::Tour))
                }
                _ => {
                    let radix: usize = if kind == Kind::Coloring { 3 } else { 2 };
                    (0..radix.pow(n as u32))
                        .map(|mut x| {
                            let mut state = [0; MAX];
                            for a in &mut state[..n] {
                                *a = (x % radix) as u8;
                                x /= radix;
                            }
                            p.cost(&state)
                        })
                        .min()
                        .unwrap()
                }
            };
            assert!(p.exact);
            assert_eq!(p.bound, best, "{kind:?} #{instance}");
        }
    }
}
