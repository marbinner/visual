//! Spectrum of X Xᵀ / n with independent standard-normal entries.
//! The real Laguerre bidiagonal model (Dumitriu & Edelman) has exactly the
//! same eigenvalue law. Only O(min(d,n)) random entries need to be stored.
use super::chi_square;
use sampling::SplitMix64;

/// Implicit shifted QL on a symmetric tridiagonal matrix. Only eigenvalues
/// are needed, so each rotation updates two diagonals and one off-diagonal.
/// The extra zero at the end of e absorbs the final rotation of a block.
fn spectrum(d: &mut [f64], e: &mut [f64]) {
    for left in 0..d.len() {
        for iteration in 0..64 {
            let mut right = left;
            while right + 1 < d.len()
                && e[right].abs() > f64::EPSILON * (d[right].abs() + d[right + 1].abs())
            {
                right += 1;
            }
            if right == left {
                break;
            }
            assert!(iteration < 63, "tridiagonal iteration failed to converge");
            let delta = (d[left + 1] - d[left]) * 0.5;
            let den = delta + delta.hypot(e[left]).copysign(delta);
            let shift = d[left] - e[left] * (e[left] / den);
            let mut g = d[right] - shift;
            let (mut sin, mut cos, mut carry) = (1., 1., 0.);
            for i in (left..right).rev() {
                let f = sin * e[i];
                let b = cos * e[i];
                let h = g.hypot(f);
                e[i + 1] = h;
                if h == 0. {
                    sin = 0.;
                    cos = 1.;
                } else {
                    sin = f / h;
                    cos = g / h;
                }
                let value = d[i + 1] - carry;
                let change = (d[i] - value) * sin + 2. * cos * b;
                carry = sin * change;
                d[i + 1] = value + carry;
                g = cos * change - b;
            }
            d[left] -= carry;
            e[left] = g;
            e[right] = 0.;
        }
    }
    d.sort_unstable_by(f64::total_cmp);
}

/// Return eigenvalues in ascending order, including the null space when d>n.
pub fn eigenvalues(seed: u32, n: u32, output: &mut [f32]) {
    let d = output.len() as u32;
    let size = d.min(n) as usize;
    let mut rng = SplitMix64(seed.into());
    let mut main = vec![0.; size];
    let mut edge = vec![0.; size];
    let mut previous = 0.;
    for i in 0..size {
        let square = chi_square(&mut rng, d.max(n) - i as u32);
        main[i] = square + previous;
        previous = chi_square(&mut rng, (size - i - 1) as u32);
        edge[i] = (square * previous).sqrt();
    }
    spectrum(&mut main, &mut edge);
    let (zeros, positive) = output.split_at_mut(output.len() - size);
    zeros.fill(0.);
    for (out, x) in positive.iter_mut().zip(main) {
        *out = (x.max(0.) / f64::from(n)) as f32;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn known_laplacian_and_split_blocks() {
        for n in [1, 2, 3, 15, 64, 128] {
            let mut d = vec![2.; n];
            let mut e = vec![-1.; n];
            e[n - 1] = 0.;
            spectrum(&mut d, &mut e);
            for (j, x) in d.iter().enumerate() {
                let theta = std::f64::consts::PI * (j + 1) as f64 / (n + 1) as f64;
                assert!((x - 2. + 2. * theta.cos()).abs() < 1e-13);
            }
        }
        let mut d = [1., 5., 5., 2.];
        spectrum(&mut d, &mut [0., 3., 0., 0.]);
        assert!(
            d.iter()
                .zip([1., 2., 2., 8.])
                .all(|(x, y)| (x - y).abs() < 1e-13)
        );
    }
    #[test]
    fn gaussian_sample_covariance_rank_and_second_moment() {
        for (d, n) in [(8, 32), (32, 8), (32, 32), (64, 64)] {
            let mut sample = vec![0.; d];
            let (mut sum, mut square) = (0., 0.);
            for seed in 1..=256 {
                eigenvalues(seed, n, &mut sample);
                assert_eq!(
                    sample.iter().filter(|x| **x > 0.).count(),
                    d.min(n as usize)
                );
                assert!(sample.windows(2).all(|p| p[0] <= p[1]));
                for &x in &sample {
                    sum += f64::from(x);
                    square += f64::from(x).powi(2);
                }
            }
            let count = (256 * d) as f64;
            let expectation = 1. + (d + 1) as f64 / f64::from(n);
            assert!((sum / count - 1.).abs() < 0.02);
            assert!((square / count / expectation - 1.).abs() < 0.04);
        }
    }
}
