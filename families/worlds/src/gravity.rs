use super::*;
use std::f32::consts::TAU;
pub fn seed(mut rng: u32) -> Vec<[f32; 9]> {
    let mut sample = || {
        rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
        (rng >> 8) as f32 / 16777216.
    };
    (0..1440)
        .map(|_| {
            let (y, x) = (sample() * TAU).sin_cos();
            let r = 0.15 + sample() * 0.83;
            let z = (sample() - 0.5) * 0.33;
            [
                r * x,
                r * y,
                z,
                -y * 0.043,
                x * 0.043,
                (sample() - 0.5) * 0.026,
                r * x,
                r * y,
                z,
            ]
        })
        .collect()
}
pub fn step(state: &mut State, attraction: usize, fade: u8) {
    let mut wells = [[0.; 4]; 12];
    for (j, site) in state.sites.iter_mut().enumerate() {
        let angle = j as f32 * TAU / 12.;
        let (y, x) = angle.sin_cos();
        wells[j] = [
            x * 0.77,
            y * 0.77,
            (angle * 3.).sin() * 0.32,
            site.age as f32 * attraction as f32 * 0.000000105,
        ];
        site.age = site.age.saturating_sub(fade);
    }
    for (i, p) in state.particles.iter_mut().enumerate() {
        // Each particle belongs to a pitch class and feels its fifth as well.
        for j in [i % 12, (i + 7) % 12] {
            let w = wells[j];
            if w[3] == 0. {
                continue;
            }
            let r2 = (w[0] - p[0]).powi(2) + (w[1] - p[1]).powi(2) + (w[2] - p[2]).powi(2) + 0.05;
            let gain = w[3] / (r2 * r2.sqrt());
            for k in 0..3 {
                p[k + 3] += gain * (w[k] - p[k])
            }
        }
        // A steady tangential drive offsets damping. Each particle has
        // its own orbital plane and preferred speed even between notes.
        let a = (i * 23 % 97) as f32 * 0.009 - 0.43;
        let b = (i * 71 % 103) as f32 * 0.009 - 0.46;
        let tangent = [b * p[2] - p[1], p[0] - a * p[2], a * p[1] - b * p[0]];
        let norm = (tangent.iter().map(|v| v * v).sum::<f32>() + 0.0001).sqrt();
        let drive = (0.00053 + (i * 17 % 113) as f32 * 0.0000062) / norm;
        for k in 0..3 {
            p[k + 6] += 0.2 * (p[k] - p[k + 6]);
            p[k + 3] = 0.981 * p[k + 3] - 0.0036 * p[k] + drive * tangent[k];
            p[k] += p[k + 3];
        }
    }
}
