//! When a slider changes the shape of a distribution, replay the same
//! random stream. Cache the expensive normal transform by *word position*.
//! Rejection sampling can use a different mix of normals and uniforms on
//! every pass, so indexing by sample number would corrupt seeded results.
use super::SplitMix64;
use std::cell::RefCell;

pub trait Variates {
    fn normal(&mut self) -> f32;
    fn uniform(&mut self) -> f64;
}

impl Variates for SplitMix64 {
    fn normal(&mut self) -> f32 {
        self.next_point()[0]
    }

    fn uniform(&mut self) -> f64 {
        self.open_unit()
    }
}

#[derive(Default)]
pub struct Replay {
    seed: u32,
    word: usize,
    normals: Vec<f32>,
}

impl Variates for Replay {
    fn normal(&mut self) -> f32 {
        let mut rng = SplitMix64::at(self.seed, self.word);
        let index = self.word;
        self.word += 2;
        let Some(value) = self.normals.get_mut(index) else {
            return rng.normal();
        };
        if value.is_nan() {
            *value = rng.normal();
        }
        *value
    }

    fn uniform(&mut self) -> f64 {
        let mut rng = SplitMix64::at(self.seed, self.word);
        self.word += 1;
        rng.uniform()
    }
}

/// Retain at most one seed per Wasm instance and 1 MiB of transformed values.
/// Draws beyond the cached prefix continue directly from the same stream.
pub fn replay(seed: u32, words: usize, run: impl FnOnce(&mut Replay)) {
    thread_local! {static STREAM: RefCell<Replay> = RefCell::new(Replay::default());}
    STREAM.with_borrow_mut(|stream| {
        if stream.seed != seed {
            stream.seed = seed;
            stream.normals.clear();
        }
        let length = words.min(262_144);
        if stream.normals.len() < length {
            stream.normals.reserve_exact(length - stream.normals.len());
            stream.normals.resize(length, f32::NAN);
        }
        stream.word = 0;
        run(stream);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mixed_draws_match_the_uninterrupted_stream() {
        for (seed, words, gap) in [(0, 12, 3), (0, 120, 2), (0, 32, 5), (42, 100, 7), (0, 0, 1)] {
            replay(seed, words, |stream| {
                let mut original = SplitMix64(seed.into());
                for i in 0..150 {
                    if i % gap == 0 {
                        assert_eq!(stream.uniform(), original.open_unit());
                    } else {
                        assert_eq!(stream.normal(), original.next_point()[0]);
                    }
                }
            });
        }
    }
}
