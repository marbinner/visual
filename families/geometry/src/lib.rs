//! Gaussian covariance, including the positive semidefinite boundary.
use sampling::SplitMix64;
normal::export_math!();

/// Three independent coordinates. The density height in the older
/// bivariate plot cannot serve as an independent third coordinate.
fn cloud(seed: u32, points: &mut [f32]) {
    let mut rng = SplitMix64(seed.into());
    for row in points.chunks_mut(2) {
        row.copy_from_slice(&rng.next_point()[..row.len()]);
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn coordinates(seed: u32, count: u32) -> *const f32 {
    normal::output(3 * count.min(200_000) as usize, |data| cloud(seed, data))
}

/// Major and minor eigenvalue, major axis angle, then Cholesky entries.
/// A negative eigenvalue is retained for showing invalid input matrices.
fn axes(a: f64, c: f64, b: f64) -> [f64; 6] {
    let gap = (a - b).hypot(2. * c);
    let large = 0.5 * (a + b + gap);
    // det/large is more accurate near a rank-one boundary.
    let small = if large > 0. {
        (a * b - c * c) / large
    } else {
        0.5 * (a + b - gap)
    };
    let theta = if gap == 0. {
        0.
    } else {
        0.5 * (2. * c).atan2(a - b)
    };
    let x = a.max(0.).sqrt();
    let y = if x > 0. { c / x } else { 0. };
    let z = if small.abs() < 1e-12 && x > 0. {
        0.
    } else {
        (b - y * y).max(0.).sqrt()
    };
    [
        large,
        if small.abs() < 1e-12 { 0. } else { small },
        theta,
        x,
        y,
        z,
    ]
}

#[unsafe(no_mangle)]
pub extern "C" fn decompose(a: f64, c: f64, b: f64) -> *const f32 {
    normal::output(6, |data| {
        data.copy_from_slice(&axes(a, c, b).map(|x| x as f32))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn both_factorizations_reconstruct_covariance() {
        for (a, b) in [(1., 1.), (2., 1.), (0., 2.), (0., 0.), (0.25, 4.)] {
            for rho in [-1., -0.78, 0., 0.3, 1.] {
                let c = rho * f64::sqrt(a * b);
                let [l, s, theta, x, y, z] = axes(a, c, b);
                let (sn, cs) = theta.sin_cos();
                assert!(l >= s && s >= 0.);
                for (actual, target) in [
                    (x * x, a),
                    (x * y, c),
                    (y * y + z * z, b),
                    (l * cs * cs + s * sn * sn, a),
                    ((l - s) * sn * cs, c),
                    (l * sn * sn + s * cs * cs, b),
                ] {
                    assert!((actual - target).abs() < 1e-12);
                }
            }
        }
        assert!(axes(1., 2., 1.)[1] < 0.);
    }
    #[test]
    fn volume_and_slice() {
        let n = 100000;
        let mut data = vec![0.; n * 3];
        cloud(42, &mut data);
        let mut count = 0;
        let mut cross = [0.; 3];
        for row in data.chunks_exact(3) {
            if row.iter().map(|x| x * x).sum::<f32>() <= 4. {
                count += 1;
            }
            for i in 0..3 {
                cross[i] += row[i] * row[(i + 1) % 3] / n as f32;
            }
        }
        for v in cross {
            assert!(v.abs() < 0.012);
        }
        let target = normal::mass(-2., 2.) - 4. * normal::pdf(2.);
        assert!((count as f64 / n as f64 - target).abs() < 0.006);
    }
}
