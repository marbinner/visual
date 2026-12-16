//! Finite-grid Gaussian processes, with separate caches for the prior,
//! conditioning geometry, random draws, and fit to the target values.
mod condition;
mod prior;

use condition::{Design, Posterior};
use prior::{Kernel, Prior};
use std::cell::RefCell;

const STEPS: usize = 256;
const N: usize = STEPS + 1;
const MAX_OBSERVATIONS: usize = 32;
const MAX_DRAWS: usize = 32;
const SQUARED_EXPONENTIAL: u32 = 0;
const BROWNIAN: u32 = 1;
type Vertex = [f32; 4];

#[derive(Default)]
struct Model {
    inputs: [[f32; 2]; MAX_OBSERVATIONS],
    prior: Option<Prior>,
    posterior: Option<Posterior>,
    seed_count: Option<(u32, usize)>,
    revision: u32,
    innovations: Vec<f64>,
    prior_draws: Vec<f64>,
    residuals: Vec<f64>,
    band: Vec<[f32; 2]>,
    paths: Vec<Vertex>,
}

impl Model {
    fn update(
        &mut self,
        kernel: Kernel,
        noise: f64,
        seed: u32,
        count: usize,
        n: usize,
    ) -> Option<()> {
        if n > MAX_OBSERVATIONS
            || !(1..=MAX_DRAWS).contains(&count)
            || !(0.0..=0.5).contains(&noise)
        {
            return None;
        }
        // Observations live on distinct positive grid sites, sorted by time.
        let mut sites = Vec::with_capacity(n);
        let mut targets = Vec::with_capacity(n);
        for &[x, y] in &self.inputs[..n] {
            let site = x as usize;
            if x != site as f32
                || site > STEPS
                || site <= *sites.last().unwrap_or(&0)
                || !(-2.5..=2.5).contains(&y)
            {
                return None;
            }
            sites.push(site);
            targets.push(f64::from(y));
        }
        let kernel_changed = self.prior.as_ref().is_none_or(|p| p.kernel != kernel);
        if kernel_changed {
            self.prior = Some(Prior::new(kernel));
            self.posterior = None;
        }
        let prior = self.prior.as_ref()?;
        let resample = self.seed_count != Some((seed, count));
        if resample {
            self.innovations.clear();
            self.seed_count = Some((seed, count));
        }
        if resample || kernel_changed {
            prior.sample(seed, count, &mut self.innovations, &mut self.prior_draws);
        }
        let design = Design { sites, noise };
        let refit = self.posterior.as_ref().is_none_or(|p| p.design != design);
        if refit {
            self.posterior = Some(Posterior::new(prior, design)?);
            self.revision = self.revision.wrapping_add(1);
        }
        let posterior = self.posterior.as_ref()?;
        if refit || resample {
            posterior.residuals(seed, &self.prior_draws, &mut self.residuals);
        }
        let mut mean = [0.; N];
        posterior.mean(&targets, &mut mean);
        self.band.resize(N, [0.; 2]);
        for (i, point) in self.band.iter_mut().enumerate() {
            *point = [mean[i] as f32, posterior.deviation[i] as f32];
        }
        self.paths.resize(count * N, [0.; 4]);
        for (i, path) in self.paths.chunks_exact_mut(N).enumerate() {
            for (j, point) in path.iter_mut().enumerate() {
                let y = mean[j] + self.residuals[i * N + j];
                *point = [y as f32, 0., 0., j as f32 / STEPS as f32];
            }
        }
        Some(())
    }
}

thread_local! {
    static MODEL: RefCell<Model> = RefCell::new(Model::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn steps() -> usize {
    STEPS
}

/// Writable pairs of [grid index, observed value] for the next solve.
#[unsafe(no_mangle)]
pub extern "C" fn inputs() -> *mut [f32; 2] {
    MODEL.with_borrow_mut(|model| model.inputs.as_mut_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn solve(
    kind: u32,
    length: f64,
    noise: f64,
    seed: u32,
    count: usize,
    n: usize,
) -> *const Vertex {
    let kernel = match kind {
        SQUARED_EXPONENTIAL if (0.03..=0.65).contains(&length) => {
            Kernel::SquaredExponential(length)
        }
        BROWNIAN => Kernel::Brownian,
        _ => return std::ptr::null(),
    };
    MODEL.with_borrow_mut(|model| {
        if model.update(kernel, noise, seed, count, n).is_some() {
            model.paths.as_ptr()
        } else {
            std::ptr::null()
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn band() -> *const [f32; 2] {
    MODEL.with_borrow(|model| model.band.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn covariance() -> *const f32 {
    MODEL.with_borrow(|model| {
        model
            .posterior
            .as_ref()
            .map_or(std::ptr::null(), |p| p.covariance.as_ptr())
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn revision() -> u32 {
    MODEL.with_borrow(|model| model.revision)
}

#[unsafe(no_mangle)]
pub extern "C" fn stabilizer() -> f64 {
    MODEL.with_borrow(|model| model.posterior.as_ref().map_or(0., |p| p.jitter))
}

#[cfg(test)]
mod tests;
