//! Gaussian conditioning on grid observations. See GPML §2.2, Algorithm 2.1.
//! Only observation locations, kernel parameters or noise affect this factor.
use super::{
    N,
    prior::{Prior, dot},
};
use sampling::SplitMix64;

#[derive(Clone, PartialEq)]
pub struct Design {
    pub sites: Vec<usize>,
    pub noise: f64,
}

pub struct Posterior {
    pub design: Design,
    pub jitter: f64,
    pub covariance: Vec<f32>,
    pub deviation: Vec<f64>,
    weights: Vec<f64>,
}

const MIN_VARIANCE: f64 = 1e-11;

// Factor K(X,X) + variance*I. Reject ill-conditioned pivots before division.
fn factor(k: &[f64], sites: &[usize], variance: f64) -> Option<Vec<f64>> {
    let m = sites.len();
    let mut l = vec![0.; m * m];
    for (i, &x) in sites.iter().enumerate() {
        for (j, &y) in sites[..=i].iter().enumerate() {
            let r = k[x * N + y] - dot(&l[i * m..i * m + j], &l[j * m..j * m + j]);
            l[i * m + j] = if i == j {
                if r + variance <= MIN_VARIANCE {
                    return None;
                }
                (r + variance).sqrt()
            } else {
                r / l[j * m + j]
            };
        }
    }
    // A pivot only sees earlier observations. Check the variance of each
    // site given *all* the others as well. Its reciprocal is ||L⁻¹ e_i||².
    // With measurement noise this variance is at least the noise variance.
    if variance <= MIN_VARIANCE {
        let mut column = vec![0.; m];
        for i in 0..m {
            column[i] = 1. / l[i * m + i];
            for j in i + 1..m {
                column[j] = -dot(&l[j * m + i..j * m + j], &column[i..j]) / l[j * m + j];
            }
            if dot(&column[i..], &column[i..]) >= 1. / MIN_VARIANCE {
                return None;
            }
        }
    }
    Some(l)
}

impl Posterior {
    pub fn new(prior: &Prior, design: Design) -> Option<Self> {
        // Retry the entire solve if the factor or resulting variance is
        // unreliable. Report any added variance separately from noise.
        [0., 1e-9, 1e-7]
            .into_iter()
            .find_map(|extra| Self::condition(prior, &design, extra))
    }

    fn condition(prior: &Prior, design: &Design, jitter: f64) -> Option<Self> {
        let k = &prior.covariance;
        let sites = &design.sites;
        let m = sites.len();
        let variance = design.noise.powi(2);
        let l = factor(k, sites, variance + jitter)?;
        let mut v = vec![0.; N * m];
        let mut weights = vec![0.; N * m];
        let mut covariance = vec![0.; N * N];
        let mut deviation = vec![0.; N];
        for i in 0..N {
            // Forward and backward solves reuse a small triangular factor.
            let a = &mut v[i * m..(i + 1) * m];
            let b = &mut weights[i * m..(i + 1) * m];
            for (j, &x) in sites.iter().enumerate() {
                a[j] = (k[i * N + x] - dot(&l[j * m..j * m + j], &a[..j])) / l[j * m + j];
            }
            for j in (0..m).rev() {
                let mut r = a[j];
                for h in j + 1..m {
                    r -= l[h * m + j] * b[h];
                }
                b[j] = r / l[j * m + j];
            }
            let a = &v[i * m..(i + 1) * m];
            for j in 0..=i {
                let raw = k[i * N + j] - dot(a, &v[j * m..(j + 1) * m]);
                if !raw.is_finite() || (i == j && raw < -1e-8) {
                    return None;
                }
                let value = if i == j { raw.max(0.) } else { raw };
                covariance[i * N + j] = value as f32;
                covariance[j * N + i] = value as f32;
            }
            deviation[i] = f64::from(covariance[i * N + i]).sqrt();
        }
        // Mathematically exact noiseless observations are deterministic.
        // Remove residual round-off at those grid coordinates.
        if variance + jitter == 0. {
            for (index, &x) in sites.iter().enumerate() {
                for j in 0..N {
                    covariance[x * N + j] = 0.;
                    covariance[j * N + x] = 0.;
                }
                deviation[x] = 0.;
                weights[x * m..(x + 1) * m].fill(0.);
                weights[x * m + index] = 1.;
            }
        }
        Some(Self {
            design: design.clone(),
            jitter,
            covariance,
            deviation,
            weights,
        })
    }

    pub fn mean(&self, targets: &[f64], out: &mut [f64]) {
        let m = self.design.sites.len();
        for (i, y) in out.iter_mut().enumerate() {
            *y = dot(&self.weights[i * m..(i + 1) * m], targets);
        }
    }

    // Condition a prior draw by subtracting its prediction from simulated
    // noisy observations. Add the true posterior mean separately so target
    // edits require no matrix solve or random sampling.
    pub fn residuals(&self, seed: u32, draws: &[f64], out: &mut Vec<f64>) {
        let sites = &self.design.sites;
        let m = sites.len();
        let scale = (self.design.noise.powi(2) + self.jitter).sqrt();
        out.resize(draws.len(), 0.);
        let mut y = vec![0.; m];
        for (index, (path, result)) in draws
            .chunks_exact(N)
            .zip(out.chunks_exact_mut(N))
            .enumerate()
        {
            let mut rng =
                SplitMix64(u64::from(seed) ^ 0x9f9e_e00a_5a1b_50ec ^ ((index as u64) << 32));
            for (obs, &site) in y.iter_mut().zip(sites) {
                *obs = path[site] + scale * f64::from(rng.next_point()[0]);
            }
            for (i, z) in result.iter_mut().enumerate() {
                *z = path[i] - dot(&self.weights[i * m..(i + 1) * m], &y);
            }
        }
    }
}
