use super::*;

#[test]
fn a_noiseless_endpoint_gives_the_brownian_bridge() {
    let mut m = Model::default();
    let b = 1.125;
    m.inputs[0] = [STEPS as f32, b];
    m.update(Kernel::Brownian, 0., 42, 8, 1).unwrap();
    let cov = &m.posterior.as_ref().unwrap().covariance;
    for i in 0..N {
        let s = i as f32 / STEPS as f32;
        assert_eq!(m.band[i][0], s * b);
        assert!((m.band[i][1].powi(2) - s * (1. - s)).abs() < 1e-6);
        for j in 0..N {
            let t = j as f32 / STEPS as f32;
            assert_eq!(cov[i * N + j], s.min(t) - s * t);
        }
        for (path, free) in m.paths.chunks_exact(N).zip(m.prior_draws.chunks_exact(N)) {
            let reference = free[i] as f32 + s * (b - free[STEPS] as f32);
            assert!((path[i][0] - reference).abs() < 1e-6);
        }
    }
}

#[test]
fn one_noisy_observation_matches_the_scalar_formula() {
    let mut m = Model::default();
    let site = 109;
    m.inputs[0] = [site as f32, -0.75];
    for kernel in [Kernel::Brownian, Kernel::SquaredExponential(0.18)] {
        for noise in [0., 0.05, 0.5] {
            m.update(kernel, noise, 42, 8, 1).unwrap();
            let k = &m.prior.as_ref().unwrap().covariance;
            let post = m.posterior.as_ref().unwrap();
            assert_eq!(post.jitter, 0.);
            let d = k[site * N + site] + noise * noise;
            for i in 0..N {
                let weight = k[i * N + site] / d;
                assert!((f64::from(m.band[i][0]) + weight * 0.75).abs() < 1e-6);
                let expected = k[i * N + i] - weight * k[i * N + site];
                assert!((post.deviation[i].powi(2) - expected).abs() < 1e-6);
            }
            if noise == 0. {
                for path in m.paths.chunks_exact(N) {
                    assert_eq!(path[site][0], -0.75);
                }
            }
        }
    }
}

#[test]
fn target_edits_and_resampling_reuse_the_factor_and_match_a_fresh_solve() {
    let mut m = Model::default();
    let k = Kernel::SquaredExponential(0.22);
    m.inputs[0] = [64., -1.];
    m.inputs[1] = [180., 0.5];
    m.update(k, 0.1, 131, 8, 2).unwrap();
    let revision = m.revision;
    let prior = m.prior_draws.clone();
    let old = m.paths.clone();
    let residuals = m.residuals.clone();
    m.inputs[0][1] = 1.;
    m.update(k, 0.1, 131, 8, 2).unwrap();
    assert_ne!(old, m.paths);
    assert_eq!(residuals, m.residuals);
    assert_eq!(m.revision, revision);
    let mut fresh = Model {
        inputs: m.inputs,
        ..Model::default()
    };
    fresh.update(k, 0.1, 131, 8, 2).unwrap();
    assert_eq!(m.paths, fresh.paths);
    assert_eq!(m.band, fresh.band);
    m.update(k, 0.1, 777, 8, 2).unwrap();
    assert_eq!(m.revision, revision);
    assert_ne!(m.prior_draws, prior);
    assert_ne!(m.paths, fresh.paths);
    assert_eq!(m.band, fresh.band);
    let new_prior = m.prior_draws.clone();
    m.inputs[0][0] = 80.;
    m.update(k, 0.1, 777, 8, 2).unwrap();
    assert_eq!(m.prior_draws, new_prior);
    assert_eq!(m.revision, revision + 1);
    m.update(k, 0., 777, 8, 2).unwrap();
    assert_eq!(m.revision, revision + 2);
    m.update(Kernel::SquaredExponential(0.15), 0., 777, 8, 2)
        .unwrap();
    assert_eq!(m.revision, revision + 3);
}

#[test]
fn noisy_draws_reproduce_the_latent_posterior_moments() {
    // A draw needs its own simulated observation noise. Omitting it
    // would make the sample variance at the observed site far too small.
    let mut m = Model::default();
    m.inputs[0] = [96., 0.8];
    for k in [Kernel::Brownian, Kernel::SquaredExponential(0.16)] {
        let mut sum = [0.; 4];
        for seed in 300..316 {
            m.update(k, 0.5, seed, 32, 1).unwrap();
            for path in m.paths.chunks_exact(N) {
                let x = f64::from(path[96][0]) - f64::from(m.band[96][0]);
                let y = f64::from(path[128][0]) - f64::from(m.band[128][0]);
                sum[0] += x;
                sum[1] += x * x;
                sum[2] += x * y;
                sum[3] += y * y;
            }
        }
        let cov = &m.posterior.as_ref().unwrap().covariance;
        for (value, expected) in
            sum.into_iter()
                .zip([0., cov[96 * N + 96], cov[96 * N + 128], cov[128 * N + 128]])
        {
            assert!(
                (value / 512. - f64::from(expected)).abs() < 0.055,
                "{} vs {expected}",
                value / 512.
            );
        }
    }
}

#[test]
fn malformed_designs_are_rejected_and_clustered_data_have_a_visible_stabilizer() {
    let mut m = Model::default();
    let kernel = Kernel::SquaredExponential(0.65);
    for (i, row) in m.inputs.iter_mut().enumerate() {
        *row = [(i + 1) as f32, if i % 2 == 0 { 1. } else { -1. }];
    }
    m.update(kernel, 0., 3, 4, MAX_OBSERVATIONS).unwrap();
    let fit = m.posterior.as_ref().unwrap();
    assert!(fit.jitter > 0.);
    assert!(m.band.iter().flatten().all(|v| v.is_finite()));
    assert!(fit.covariance.iter().all(|v| v.is_finite()));
    for site in [0., f32::NAN, 1.5, 257., 2.] {
        m.inputs[0][0] = site;
        assert!(m.update(kernel, 0., 3, 4, 2).is_none());
    }
    assert!(m.update(kernel, 0., 3, 4, MAX_OBSERVATIONS + 1).is_none());
    assert!(m.update(kernel, 0., 3, 0, 0).is_none());
    assert!(m.update(kernel, f64::NAN, 3, 4, 0).is_none());
    assert!(solve(4, 0.2, 0., 1, 4, 0).is_null());
}

#[test]
fn conditioning_checks_sites_even_when_the_final_pivot_is_large() {
    // Forward pivots only condition on earlier sites. Some of these sites
    // become predictable to machine precision once later ones are included.
    let designs: [(f64, &[u16]); 2] = [
        (
            0.09,
            &[
                6, 14, 15, 23, 40, 52, 56, 70, 75, 101, 110, 113, 119, 152, 171, 175, 191, 192,
                193, 197, 199, 215, 223, 230, 247, 253,
            ],
        ),
        (
            0.04,
            &[
                27, 32, 33, 34, 35, 43, 48, 51, 54, 56, 65, 66, 72, 75, 77, 78, 79, 83, 84, 85, 87,
            ],
        ),
    ];
    for (length, sites) in designs {
        let mut m = Model::default();
        for (i, &x) in sites.iter().enumerate() {
            m.inputs[i] = [f32::from(x), if i % 2 == 0 { 1. } else { -1. }];
        }
        let kernel = Kernel::SquaredExponential(length);
        m.update(kernel, 0., 42, 8, sites.len()).unwrap();
        let fit = m.posterior.as_ref().unwrap();
        assert_eq!(fit.jitter, 1e-9);
        assert!(m.paths.iter().flatten().all(|x| x.is_finite()));
        assert!(fit.deviation.iter().all(|&s| (0.0..=1.0).contains(&s)));
        m.update(kernel, 0.01, 42, 8, sites.len()).unwrap();
        assert_eq!(m.posterior.as_ref().unwrap().jitter, 0.);
    }
}
