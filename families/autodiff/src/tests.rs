use super::*;
use crate::dual::Dual;

fn near(x: f64, y: f64) {
    assert!((x - y).abs() < 2e-8 * (1. + y.abs()), "{x} versus {y}");
}

#[test]
fn rejects_forward_unknown_or_oversized_references() {
    assert!(plan(8193, 0).is_null());
    assert!(plan(1, 65537).is_null());
    assert!(compile().is_null());
    for code in [
        [1., 1., 0., -1., 1.],
        [1., 1., -2., -1., 1.],
        [0., 1., -1., -1., 1.],
        [1., 1., -1., -1., f64::NAN],
        [7., 1., -1., -1., 1.],
        [1., 2., -1., -1., 1.],
    ] {
        assert!(Tape::decode(1, &code).is_none());
    }
    assert!(Tape::decode(2, &[0., 0., 1., 1., 0.5, -1., 1.]).is_none());
}

#[test]
fn repeated_uses_accumulate_both_product_factors() {
    // z=x*x, y=z+x. dy/dx=2x+1 and the Hessian is 2.
    let mut t = Tape::decode(
        3,
        &[0., 0., 1., 1., 1., 2., 0., 0., 1., 1., -1., 1., 0., -1., 1.],
    )
    .unwrap();
    t.seeds[0].input = Dual { x: 3., dx: -4. };
    t.seeds[2].bar = 2.;
    for _ in 0..2 {
        t.run();
        near(t.values[2].y.x, 12.);
        near(t.values[2].y.dx, -28.);
        near(t.values[0].bar.x, 14.);
        near(t.values[0].bar.dx, -16.);
    }
}

#[test]
fn directional_and_reverse_derivatives_agree_with_finite_differences() {
    // Nonlinear combinations, both a global row reduction and an
    // independently seeded intermediate. Check H*v against differences of g.
    for gate in [1., 2., 3., 4., 5., 6., 7., 8.] {
        let mut t = Tape::decode(
            5,
            &[
                0., 0., 0., 0., 1., 2., gate, 3., 2., 2., 0., 1., -0.4, 1., -1., 1.2, 0., -1., 1.,
                1., -1., 1., 2., -1., 1., 2., 3., -0.5, 3., -1., 1.6,
            ],
        )
        .unwrap();
        let mut run = |h: f64| {
            t.seeds[0].input = Dual {
                x: -0.25 + 0.8 * h,
                dx: 0.8,
            };
            t.seeds[1].input = Dual {
                x: 1.1 - 0.7 * h,
                dx: -0.7,
            };
            t.seeds[3].bar = -0.6;
            t.seeds[4].bar = 1.2;
            t.run();
            t.values.clone()
        };
        let h = 1e-5;
        let (v, a, b) = (run(0.), run(h), run(-h));
        near(
            v[0].bar.x * 0.8 - v[1].bar.x * 0.7,
            1.2 * v[4].y.dx - 0.6 * v[3].y.dx,
        );
        for (i, u) in v[..5].iter().enumerate() {
            near(u.y.dx, (a[i].y.x - b[i].y.x) / (2. * h));
            near(u.bar.dx, (a[i].bar.x - b[i].bar.x) / (2. * h));
        }
    }
}

#[test]
fn softmax_is_stable_and_annihilates_a_common_shift() {
    let mut t = Tape::decode(3, &[0., 0., 0., 0., 6., 2., 0., -1., 1., 1., -1., 1.]).unwrap();
    for offset in [-10000., 0., 10000.] {
        t.seeds[0].input = Dual { x: offset, dx: 1. };
        t.seeds[1].input = Dual {
            x: offset + 1.,
            dx: 1.,
        };
        t.seeds[2].bar = 1.;
        t.run();
        let p = 1. / (1. + 1_f64.exp());
        near(t.values[2].y.x, p);
        near(t.values[2].y.dx, 0.);
        near(t.values[0].bar.x, p * (1. - p));
        near(t.values[1].bar.x, -p * (1. - p));
        near(t.values[0].bar.dx, 0.);
    }
}

#[test]
fn relu_returns_zero_at_its_kink() {
    let mut t = Tape::decode(2, &[0., 0., 3., 1., 0., -1., 1.]).unwrap();
    t.seeds[0].input = Dual { x: 0., dx: 1. };
    t.seeds[1].bar = 1.;
    t.run();
    near(t.values[0].bar.x, 0.);
    near(t.values[1].y.dx, 0.);
}

#[test]
fn masked_training_steps_are_simultaneous() {
    // L = w v + x w. Inputs w and v train. x is held fixed.
    let mut t = Tape::decode(4, &[0., 0., 0., 0., 0., 0., 1., 2., 0., 1., 1., 2., 0., 1.]).unwrap();
    for (s, x) in t.seeds.iter_mut().zip([2., 3., -1.]) {
        s.input = Dual { x, dx: 0. };
    }
    t.seeds[0].train = 1.;
    t.seeds[1].train = 1.;
    t.seeds[3].bar = 1.;
    t.run();
    near(t.values[2].bar.x, 2.);
    t.advance(0.25);
    near(t.values[0].y.x, 1.5);
    near(t.values[1].y.x, 2.5);
    near(t.values[2].y.x, -1.);
    near(t.values[3].y.x, 2.25);
    near(t.values[2].bar.x, 1.5);
}
