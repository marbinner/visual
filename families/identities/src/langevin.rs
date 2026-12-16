use sampling::SplitMix64;
use std::cell::RefCell;

#[derive(PartialEq, Copy, Clone)]
struct Target {
    seed: u32,
    count: usize,
    separation: f64,
    variance: f64,
    // step size in units of the variance of one noisy component
    rate: f64,
}

impl Target {
    fn score(self, y: f64) -> f64 {
        let a = self.separation;
        (a * (a * y / self.variance).tanh() - y) / self.variance
    }
}
struct Chain {
    target: Target,
    history: Vec<f32>,
    rng: SplitMix64,
}
impl Chain {
    fn new(target: Target) -> Self {
        let mut rng = SplitMix64(target.seed.into());
        let mut history = vec![0.; target.count];
        rng.fill_standard(&mut history);
        for x in &mut history {
            *x *= 0.25;
        }
        Self {
            target,
            history,
            rng,
        }
    }
    fn at(&mut self, step: usize) -> &[f32] {
        let n = self.target.count;
        let h = self.target.rate * self.target.variance;
        let scale = (2. * h).sqrt();
        while self.history.len() < (step + 1) * n {
            let next = self.history.len();
            self.history.resize(next + n, 0.);
            let (earlier, frame) = self.history.split_at_mut(next);
            self.rng.fill_standard(frame);
            for (v, &x) in frame.iter_mut().zip(&earlier[next - n..]) {
                let y = f64::from(x);
                *v = (y + h * self.target.score(y) + scale * f64::from(*v)) as f32;
            }
        }
        &self.history[step * n..(step + 1) * n]
    }
}
thread_local! {static CACHE:RefCell<Option<Chain>>=const {RefCell::new(None)};}
#[unsafe(no_mangle)]
pub extern "C" fn langevin(
    seed: u32,
    count: u32,
    separation: f64,
    variance: f64,
    rate: f64,
    step: u32,
) -> *const f32 {
    let target = Target {
        seed,
        count: count.clamp(1, 4096) as usize,
        separation,
        variance,
        rate,
    };
    CACHE.with_borrow_mut(|slot| {
        if slot.as_ref().is_none_or(|c| c.target != target) {
            *slot = Some(Chain::new(target));
        }
        let values = slot.as_mut().unwrap().at(step.min(128) as usize);
        normal::output(values.len(), |out| out.copy_from_slice(values))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn target() -> Target {
        Target {
            seed: 73,
            count: 4096,
            separation: 0.,
            variance: 2.,
            rate: 0.5,
        }
    }
    #[test]
    fn backwards_and_forward_scrubs_recover_every_particle() {
        let mut chain = Chain::new(target());
        let v = chain.at(3).to_vec();
        chain.at(20);
        assert_eq!(chain.at(3), v);
        assert_eq!(chain.at(21), Chain::new(target()).at(21));
    }
    #[test]
    fn single_normal_exhibits_the_exact_discretization_bias() {
        let target = target();
        let mut chain = Chain::new(target);
        let expected = target.variance / (1. - target.rate / 2.);
        let second = chain
            .at(50)
            .iter()
            .map(|v| f64::from(*v).powi(2))
            .sum::<f64>()
            / target.count as f64;
        assert!((second / expected - 1.).abs() < 0.06);
    }
}
