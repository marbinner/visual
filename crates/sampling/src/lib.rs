//! Deterministic streams shared by the probability experiments. Changing
//! this sequence would change the samples in existing shared links.
mod replay;
pub use replay::{Replay, Variates, replay};
use std::f64::consts::TAU;

pub struct SplitMix64(pub u64);

impl SplitMix64 {
    const STEP: u64 = 0x9e37_79b9_7f4a_7c15;
    fn at(seed: u32, word: usize) -> Self {
        Self(u64::from(seed).wrapping_add(Self::STEP.wrapping_mul(word as u64)))
    }

    pub fn word(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(Self::STEP);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    pub fn open_unit(&mut self) -> f64 {
        let z = self.word();
        ((z >> 12) as f64 + 0.5) * (1.0 / (1_u64 << 52) as f64)
    }

    pub fn next_point(&mut self) -> [f32; 3] {
        // Box–Muller gives us relative density exp(-r²/2) for free.
        let height = self.open_unit();
        let r = (-2.0 * height.ln()).sqrt();
        let (sin, cos) = (TAU * self.open_unit()).sin_cos();
        [(r * cos) as f32, (r * sin) as f32, height as f32]
    }

    /// Fill a row-major array of independent standard normals. A point's
    /// third component is its relative density, so only consume the pair.
    pub fn fill_standard(&mut self, values: &mut [f32]) {
        for row in values.chunks_mut(2) {
            row.copy_from_slice(&self.next_point()[..row.len()]);
        }
    }

    /// Unit-time walk on a regular grid. The first coordinate is the
    /// Brownian prior used by the Gaussian process explorer for the same seed.
    pub fn walk_xyz(&mut self, path: &mut [[f32; 4]], symmetric: bool) {
        assert!(
            path.len() >= 2,
            "a walk needs a starting point and at least one step"
        );
        let steps = path.len() - 1;
        let scale = 1.0 / (steps as f32).sqrt();
        path[0] = [0.0; 4];
        let mut pos = [0.; 3];
        let mut spare = None;
        for (i, point) in path.iter_mut().enumerate().skip(1) {
            for axis in &mut pos {
                let increment = if symmetric {
                    if self.open_unit() < 0.5 { -1. } else { 1. }
                } else if let Some(z) = spare.take() {
                    z
                } else {
                    let [x, y, _] = self.next_point();
                    spare = Some(y);
                    x
                };
                *axis += increment * scale;
            }
            *point = [pos[0], pos[1], pos[2], i as f32 / steps as f32];
        }
    }
}
