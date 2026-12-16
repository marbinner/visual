//! Gaussian algebra with shared base draws for smooth parameter changes.
use sampling::SplitMix64;
normal::export_math!();

#[derive(Clone, Copy)]
struct Gaussian {
    mean: f64,
    variance: f64,
}
impl Gaussian {
    fn new(mean: f64, sd: f64) -> Self {
        Self {
            mean,
            variance: sd * sd,
        }
    }
    fn affine(self, a: f64, b: f64) -> Self {
        Self {
            mean: a * self.mean + b,
            variance: a * a * self.variance,
        }
    }
    fn sum(self, other: Self, correlation: f64) -> Self {
        Self {
            mean: self.mean + other.mean,
            variance: (self.variance
                + other.variance
                + 2. * correlation * (self.variance * other.variance).sqrt())
            .max(0.),
        }
    }
    fn fuse(self, other: Self) -> Self {
        let variance = 1. / (1. / self.variance + 1. / other.variance);
        Self {
            mean: variance * (self.mean / self.variance + other.mean / other.variance),
            variance,
        }
    }
    fn density(self, x: f64) -> f64 {
        let sd = self.variance.sqrt();
        normal::pdf((x - self.mean) / sd) / sd
    }
    fn mix(self, other: Self, weight: f64) -> Self {
        let rest = 1. - weight;
        Self {
            mean: weight * self.mean + rest * other.mean,
            variance: weight * self.variance
                + rest * other.variance
                + weight * rest * (self.mean - other.mean).powi(2),
        }
    }
}
fn product(a: Gaussian, b: Gaussian) -> Gaussian {
    Gaussian {
        mean: a.mean * b.mean,
        variance: a.variance * b.variance
            + a.variance * b.mean.powi(2)
            + b.variance * a.mean.powi(2),
    }
}

#[derive(Clone, Copy)]
struct Pair {
    a: Gaussian,
    b: Gaussian,
    kind: u32,
    k: f64,
    rho: f64,
}

impl Pair {
    fn law(self) -> Gaussian {
        let Self { a, b, kind, k, rho } = self;
        match kind {
            0 => a.affine(k, b.mean),
            1 => a.sum(b.affine(k, 0.), rho * k.signum()),
            2 => a.sum(b, 0.),
            3 => a.fuse(b),
            4 => a.mix(b, k),
            _ => product(a, b),
        }
    }
    fn apply(self, data: &mut [f32], noise: &[[f32; 3]]) {
        let Self { a, b, kind, k, rho } = self;
        let law = self.law();
        data[0] = law.mean as f32;
        data[1] = law.variance.sqrt() as f32;
        data[2] = Gaussian {
            mean: b.mean,
            variance: a.variance + b.variance,
        }
        .density(a.mean) as f32;
        let rho = if kind == 1 { rho.clamp(-1., 1.) } else { 0. };
        let residual = (1. - rho * rho).sqrt();
        for (row, random) in data[3..].chunks_exact_mut(4).zip(noise) {
            let [u, v, p] = random.map(f64::from);
            let x = a.mean + a.variance.sqrt() * u;
            let y = b.mean + b.variance.sqrt() * (rho * u + residual * v);
            let result = match kind {
                0 => k * x + b.mean,
                1 => x + k * y,
                2 => x + y,
                3 => law.mean + law.variance.sqrt() * u,
                4 => {
                    if p < k || k >= 1. {
                        x
                    } else {
                        y
                    }
                }
                _ => x * y,
            };
            row.copy_from_slice(&[
                x as f32,
                y as f32,
                result as f32,
                if kind == 4 {
                    f32::from(p < k || k >= 1.)
                } else {
                    (x * y) as f32
                },
            ]);
        }
    }
}

#[derive(Default)]
struct Base {
    seed: u32,
    points: Vec<[f32; 3]>,
}
impl Base {
    fn fill(&mut self, seed: u32, count: usize) {
        if self.seed == seed && self.points.len() == count {
            return;
        }
        self.seed = seed;
        let mut rng = SplitMix64(seed.into());
        self.points = (0..count)
            .map(|_| {
                let [u, v, _] = rng.next_point();
                // A mixture must choose its component independently of both draws.
                [u, v, rng.open_unit() as f32]
            })
            .collect();
    }
}

/// Header contains mean, standard deviation and density overlap. Each
/// remaining row contains X, Y, transformed draw, and a diagnostic.
#[unsafe(no_mangle)]
pub extern "C" fn transform(
    seed: u32,
    count: u32,
    kind: u32,
    a: f64,
    sx: f64,
    b: f64,
    sy: f64,
    k: f64,
    rho: f64,
) -> *const f32 {
    thread_local! {static BASE:std::cell::RefCell<Base>=std::cell::RefCell::new(Base::default());}
    let count = count.min(32768) as usize;
    let pair = Pair {
        a: Gaussian::new(a, sx),
        b: Gaussian::new(b, sy),
        kind,
        k,
        rho,
    };
    normal::output(3 + 4 * count, |data| {
        BASE.with_borrow_mut(|base| {
            base.fill(seed, count);
            pair.apply(data, &base.points);
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn normalization_and_degeneracy() {
        let a = Gaussian::new(-1., 1.5);
        let b = Gaussian::new(2., 0.6);
        let g = a.fuse(b);
        let z = Gaussian {
            mean: b.mean,
            variance: a.variance + b.variance,
        }
        .density(a.mean);
        for x in [-2., -1., 0., 2., 3.] {
            assert!((a.density(x) * b.density(x) - z * g.density(x)).abs() < 1e-14);
        }
        assert_eq!(a.sum(a, -1.).variance, 0.);
        assert_eq!(a.affine(0., 3.).mean, 3.);
        assert_eq!(a.affine(0., 3.).variance, 0.);
    }
    #[test]
    fn transformed_moments_and_correlation_sign() {
        let mut base = Base::default();
        let n = 32768;
        base.fill(123, n);
        let mut data = vec![0.; 3 + 4 * n];
        for (kind, k) in [
            (0, -2.),
            (1, -1.),
            (1, 1.),
            (2, 1.),
            (3, 0.),
            (4, 0.23),
            (5, 0.),
        ] {
            let pair = Pair {
                a: Gaussian::new(-1., 1.25),
                b: Gaussian::new(1., 0.7),
                kind,
                k,
                rho: 0.7,
            };
            pair.apply(&mut data, &base.points);
            let values = data[3..].chunks_exact(4).map(|row| row[2] as f64);
            let m = values.clone().sum::<f64>() / n as f64;
            let v = values.map(|x| (x - m).powi(2)).sum::<f64>() / n as f64;
            let law = pair.law();
            assert!((m - law.mean).abs() < 0.04);
            assert!((v / law.variance - 1.).abs() < 0.04);
        }
    }
}
