//! Deterministic streams shared by the probability experiments. Changing
//! this sequence would change the samples in existing shared links.
use std::f64::consts::TAU;

pub struct SplitMix64(pub u64);

impl SplitMix64 {
    pub fn open_unit(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^= z >> 31;
        ((z >> 12) as f64 + 0.5) * (1.0 / (1_u64 << 52) as f64)
    }

    pub fn next_point(&mut self) -> [f32; 3] {
        // Box–Muller gives us relative density exp(-r²/2) for free.
        let height = self.open_unit();
        let r = (-2.0 * height.ln()).sqrt();
        let (sin, cos) = (TAU * self.open_unit()).sin_cos();
        [(r * cos) as f32, (r * sin) as f32, height as f32]
    }
}
