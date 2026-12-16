//! Prior covariance and a reusable square root on the uniform grid.
use super::{N, STEPS};
use sampling::SplitMix64;

#[derive(Clone, Copy, PartialEq)]
pub enum Kernel {
    Brownian,
    SquaredExponential(f64),
}

pub struct Prior {
    pub kernel: Kernel,
    pub covariance: Vec<f64>,
    root: Vec<f64>,
}

impl Prior {
    pub fn new(kernel: Kernel) -> Self {
        let mut covariance = vec![0.; N * N];
        let mut root = Vec::new();
        match kernel {
            Kernel::Brownian => {
                for i in 0..N {
                    for j in 0..N {
                        covariance[i * N + j] = i.min(j) as f64 / STEPS as f64;
                    }
                }
            }
            Kernel::SquaredExponential(length) => {
                let s = (1.0 / (length * STEPS as f64)).powi(2);
                let lag: Vec<_> = (0..N).map(|i| (-0.5 * s * (i * i) as f64).exp()).collect();
                let factor: Vec<_> = (0..N).map(|i| -(-s * i as f64).exp_m1()).collect();
                let mut reciprocal = [0.; N];
                for i in 1..N {
                    reciprocal[i] = 1.0 / factor[i].sqrt();
                }
                // K_ij = exp(-s i²/2) exp(s i j) exp(-s j²/2).
                // The middle matrix is Vandermonde. Taking the ratio of
                // leading minors with last row i vs j gives, for i >= j,
                // L_ij = K_ij P_i / (P_(i-j) sqrt(P_j)), where
                // P_i = product_{k=1..i} (1-exp(-s k)). Evaluate by the
                // ratio L_ij / L_(i-1,j-1) to avoid tiny products and
                // reduce the number of exponentials from O(N²) to O(N).
                root.resize(N * N, 0.);
                for i in 0..N {
                    root[i * N] = lag[i];
                    for j in 0..=i {
                        covariance[i * N + j] = lag[i - j];
                        covariance[j * N + i] = lag[i - j];
                    }
                    for j in 1..=i {
                        root[i * N + j] = root[(i - 1) * N + j - 1] * factor[i] * reciprocal[j];
                    }
                }
            }
        }
        Self {
            kernel,
            covariance,
            root,
        }
    }

    pub fn sample(
        &self,
        seed: u32,
        count: usize,
        innovations: &mut Vec<f64>,
        draws: &mut Vec<f64>,
    ) {
        draws.resize(count * N, 0.);
        let mut rng = SplitMix64(u64::from(seed));
        match self.kernel {
            Kernel::Brownian => {
                let mut path = [[0.; 4]; N];
                for out in draws.chunks_exact_mut(N) {
                    rng.walk_xyz(&mut path, false);
                    for (y, p) in out.iter_mut().zip(path) {
                        *y = f64::from(p[0]);
                    }
                }
            }
            Kernel::SquaredExponential(_) => {
                // Drop only tails whose combined weights are below one unit
                // of roundoff for a unit-variance row. The cutoff bounds
                // their contribution to the standard deviation by f64::EPSILON.
                let tiny = f64::EPSILON / N as f64;
                let mut spans = [(0, 0); N];
                for (i, row) in self.root.chunks_exact(N).enumerate() {
                    let row = &row[..=i];
                    let left = row.iter().position(|&w| w > tiny).unwrap_or(0);
                    let right = row.iter().rposition(|&w| w > tiny).unwrap_or(i);
                    spans[i] = (left, right + 1);
                }
                if innovations.is_empty() {
                    innovations.resize(count * N, 0.);
                    for z in innovations.chunks_exact_mut(N) {
                        for pair in z.chunks_mut(2) {
                            let [a, b, _] = rng.next_point();
                            pair[0] = f64::from(a);
                            if pair.len() == 2 {
                                pair[1] = f64::from(b);
                            }
                        }
                    }
                }
                for (path, z) in draws.chunks_exact_mut(N).zip(innovations.chunks_exact(N)) {
                    for (i, row) in self.root.chunks_exact(N).enumerate() {
                        let (start, end) = spans[i];
                        path[i] = dot(&row[start..end], &z[start..end]);
                    }
                }
            }
        }
    }
}

#[inline]
pub fn dot(a: &[f64], b: &[f64]) -> f64 {
    debug_assert_eq!(a.len(), b.len());
    let (ac, ar) = a.as_chunks::<8>();
    let (bc, br) = b.as_chunks::<8>();
    let mut sum = 0.;
    for (u, v) in ac.iter().zip(bc) {
        for k in 0..8 {
            sum += u[k] * v[k];
        }
    }
    for (x, y) in ar.iter().zip(br) {
        sum += x * y;
    }
    sum
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cached_normals_match_the_dense_product_after_length_edits() {
        let mut normals = Vec::new();
        let mut draws = Vec::new();
        for length in [0.03, 0.05, 0.16, 0.65] {
            let prior = Prior::new(Kernel::SquaredExponential(length));
            prior.sample(17, 8, &mut normals, &mut draws);
            for (path, z) in draws.chunks_exact(N).zip(normals.chunks_exact(N)) {
                for (row, &y) in prior.root.chunks_exact(N).zip(path) {
                    let dense = dot(row, z);
                    assert!((y - dense).abs() <= 16. * f64::EPSILON);
                }
            }
        }
    }

    #[test]
    fn analytic_grid_factor_reconstructs_the_full_kernel() {
        for length in [0.03, 0.07, 0.18, 0.45, 0.65] {
            let prior = Prior::new(Kernel::SquaredExponential(length));
            for (i, a) in prior.root.chunks_exact(N).enumerate() {
                for (j, b) in prior.root.chunks_exact(N).enumerate().take(i + 1) {
                    let actual = dot(&a[..=j], &b[..=j]);
                    let distance = (i - j) as f64 / STEPS as f64;
                    let expected = (-0.5 * (distance / length).powi(2)).exp();
                    assert!(
                        (actual - expected).abs() < 2e-11,
                        "{length} {i} {j} {actual} {expected}"
                    );
                }
            }
        }
    }
}
