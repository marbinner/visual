//! Independent, reproducible paths on a fixed time grid. Each vertex is
//! (x, y, z, time) so the same sample works in 2D, 3D and every renderer.
use sampling::SplitMix64;
use std::cell::RefCell;

const STEPS: usize = 256;
const STRIDE: usize = STEPS + 1;
const MAX_PATHS: usize = 256;
const DT_SQRT: f32 = 1.0 / 16.0;
type Point = [f32; 4];

// Public process IDs in shared links are translated to this stable ABI.
const GAUSSIAN: u32 = 0;
const SYMMETRIC: u32 = 1;
const BRIDGE: u32 = 2;

/// Increment on an incompatible change to the browser interface.
#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}

thread_local! {
    static PATHS: RefCell<Vec<Point>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn steps() -> usize {
    STEPS
}

/// 0 = independent Gaussian increments, 1 = symmetric increments on each
/// axis, 2 = standard Brownian bridge. Volatility and drift are applied later.
#[unsafe(no_mangle)]
pub extern "C" fn generate(count: usize, seed: u32, kind: u32) -> *const Point {
    if count == 0 || count > MAX_PATHS || !matches!(kind, GAUSSIAN | SYMMETRIC | BRIDGE) {
        return std::ptr::null();
    }
    let mut rng = SplitMix64(u64::from(seed));
    PATHS.with_borrow_mut(|data| {
        data.resize(count * STRIDE, [0.; 4]);
        for path in data.chunks_exact_mut(STRIDE) {
            let mut pos = [0.; 3];
            let mut spare = None;
            for (i, point) in path.iter_mut().enumerate().skip(1) {
                for axis in &mut pos {
                    let increment = if kind == SYMMETRIC {
                        if rng.open_unit() < 0.5 { -1. } else { 1. }
                    } else if let Some(z) = spare.take() {
                        z
                    } else {
                        let [x, y, _] = rng.next_point();
                        spare = Some(y);
                        x
                    };
                    *axis += increment * DT_SQRT;
                }
                *point = [pos[0], pos[1], pos[2], i as f32 / STEPS as f32];
            }
            if kind == BRIDGE {
                // B(t) - t B(1) has variance t(1-t) and is exactly zero at 1.
                for p in &mut path[1..] {
                    for k in 0..3 {
                        p[k] -= p[3] * pos[k];
                    }
                }
            }
        }
        data.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministic_prefix_and_symmetry() {
        generate(3, 404, 1);
        let first = PATHS.with_borrow(Clone::clone);
        generate(8, 404, 1);
        PATHS.with_borrow(|p| {
            assert_eq!(&p[..first.len()], first);
            for path in p.chunks_exact(STRIDE) {
                assert_eq!(path[0], [0.; 4]);
                assert_eq!(path[STEPS][3], 1.);
                for pair in path.windows(2) {
                    for (before, after) in pair[0][..3].iter().zip(&pair[1]) {
                        assert_eq!((after - before).abs(), DT_SQRT);
                    }
                }
            }
        });
        assert!(generate(0, 3, 1).is_null());
        assert!(generate(MAX_PATHS + 1, 3, 1).is_null());
        assert!(generate(1, 3, 3).is_null());
    }

    #[test]
    fn bridge_is_the_same_path_conditioned_on_its_endpoint() {
        generate(4, 42, 0);
        let free = PATHS.with_borrow(Clone::clone);
        generate(4, 42, 2);
        PATHS.with_borrow(|p| {
            for (path, original) in p.chunks_exact(STRIDE).zip(free.chunks_exact(STRIDE)) {
                assert_eq!(path[STEPS], [0., 0., 0., 1.]);
                for (point, source) in path.iter().zip(original) {
                    for k in 0..3 {
                        assert_eq!(point[k], source[k] - source[3] * original[STEPS][k]);
                    }
                }
            }
        });
    }

    #[test]
    fn variance_and_two_time_covariance() {
        for kind in 0..=2 {
            let mut moments = [0.0_f64; 4];
            for seed in 0..8 {
                generate(256, seed, kind);
                PATHS.with_borrow(|p| {
                    for path in p.chunks_exact(STRIDE) {
                        for (&a, &b) in path[STEPS / 4][..3].iter().zip(&path[STEPS / 2]) {
                            let (a, b) = (f64::from(a), f64::from(b));
                            for (m, z) in moments.iter_mut().zip([a, a * a, b * b, a * b]) {
                                *m += z / (256. * 8. * 3.);
                            }
                        }
                    }
                });
            }
            let expected = if kind == BRIDGE {
                [0., 0.1875, 0.25, 0.125]
            } else {
                [0., 0.25, 0.5, 0.25]
            };
            for (actual, target) in moments.into_iter().zip(expected) {
                assert!(
                    (actual - target).abs() < 0.025,
                    "{kind}: {actual} vs {target}"
                );
            }
        }
    }
}
