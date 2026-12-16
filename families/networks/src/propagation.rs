//! Equal-width fully connected Gaussian layers.
//! Conditional on the previous layer, the next layer consists of iid
//! zero-mean normals. Track the conditional variance in place of an n×n matrix.
use sampling::SplitMix64;

pub const DEPTH: usize = 64;
pub fn slope(kind: u32) -> f64 {
    match kind {
        1 => 1.,
        2 => 0.2,
        _ => 0.,
    }
}

// All three activations are positively homogeneous. A layer's draw for
// conditional variance q is √q times a fixed standard-normal vector. Compute
// the two half-axis sums once, then a gain change costs O(depth).
struct Layers {
    seed: u32,
    width: usize,
    data: Vec<f32>,
    halves: [[f64; 2]; DEPTH + 1],
}
impl Layers {
    fn draw(seed: u32, width: usize) -> Self {
        let mut rng = SplitMix64(seed.into());
        let mut data = vec![0.; (width + 3) * (DEPTH + 1)];
        let mut halves = [[0.; 2]; DEPTH + 1];
        for (layer, stats) in data.chunks_exact_mut(width + 3).zip(halves.iter_mut()) {
            let z = &mut layer[3..];
            rng.fill_standard(z);
            for &u in z.iter() {
                stats[usize::from(u < 0.)] += f64::from(u).powi(2);
            }
        }
        Self {
            seed,
            width,
            data,
            halves,
        }
    }
    fn evaluate(&mut self, kind: u32, gain: f64, bias: f64) -> &[f32] {
        let alpha = slope(kind);
        let factor = gain * (1. + alpha * alpha) * 0.5;
        let (mut limit, mut conditional) = (1., 1.);
        for (layer, &[positive, negative]) in
            self.data.chunks_exact_mut(self.width + 3).zip(&self.halves)
        {
            let average = (positive + negative) / self.width as f64;
            layer[0] = limit as f32;
            layer[1] = conditional as f32;
            layer[2] = (conditional * average) as f32;
            limit = factor * limit + bias * bias;
            conditional = gain * conditional * (positive + alpha * alpha * negative)
                / self.width as f64
                + bias * bias;
        }
        &self.data
    }
}
thread_local! {static CACHE:std::cell::RefCell<Option<Layers>>=const {std::cell::RefCell::new(None)};}

#[unsafe(no_mangle)]
pub extern "C" fn propagate(seed: u32, width: u32, kind: u32, gain: f64, bias: f64) -> *const f32 {
    let width = width.clamp(1, 2048) as usize;
    CACHE.with_borrow_mut(|slot| {
        if slot
            .as_ref()
            .is_none_or(|layers| layers.seed != seed || layers.width != width)
        {
            *slot = Some(Layers::draw(seed, width));
        }
        slot.as_mut().unwrap().evaluate(kind, gain, bias).as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn matched_variance_scales_and_bias_increments() {
        let mut layers = Layers::draw(42, 64);
        let out = layers.evaluate(0, 2., 0.);
        for row in out.chunks(67) {
            assert_eq!(row[0], 1.);
        }
        let out = layers.evaluate(1, 1., 0.5);
        assert_eq!(out[11 * 67], 3.75);
        let out = layers.evaluate(0, 1., 0.);
        assert_eq!(out[11 * 67], 2_f32.powi(-11));
    }
}
