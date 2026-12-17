//! A path raster for the exact graph most recently computed on this Wasm
//! instance. Path 0 is the visible proposal-by-proposal walk. For other
//! paths sample directly from each row of P_t with one uniform draw.
use super::{LAST, Matrix, N, STRIDE, TRACE, Vector};
use sampling::SplitMix64;
use std::cell::RefCell;

const MAX: usize = 512;
#[derive(Default)]
struct Paths {
    states: Vec<u8>,
    draws: Vec<f64>,
    seed: u32,
}
thread_local! {static PATHS:RefCell<Paths>=RefCell::default();}
impl Paths {
    // The random draws are independent of the graph, rule and temperature.
    // Retain them across slider inputs instead of regenerating a full tape.
    fn prepare(&mut self, count: usize, seed: u32) {
        self.states.resize((LAST + 1) * count, 0);
        let size = LAST * (count - 1);
        if self.seed == seed && self.draws.len() == size {
            return;
        }
        self.draws.clear();
        self.seed = seed;
        for t in 0..LAST {
            let mut rng = SplitMix64(((t as u64 + 1) << 32) | u64::from(seed));
            for _ in 1..count {
                self.draws.push(rng.open_unit());
            }
        }
    }
}

// Convert each row of the transition matrix to cumulative probabilities.
fn cumulative(row: &[f64]) -> Matrix {
    let mut cdf = [[0.; N]; N];
    for (i, dist) in cdf.iter_mut().enumerate() {
        let p = &row[32 + N * i..][..N];
        let mut total = 0.;
        for (x, &mass) in dist.iter_mut().zip(p) {
            total += mass;
            *x = total;
        }
        // Give any rounding remainder to the last reachable destination.
        for j in (0..N).rev() {
            dist[j] = 1.;
            if p[j] > 0. {
                break;
            }
        }
    }
    cdf
}

// Binary search for the first cumulative probability strictly above u.
fn destination(d: &Vector, u: f64) -> u8 {
    let mut i = 4 * usize::from(u >= d[3]);
    i += 2 * usize::from(u >= d[i + 1]);
    (i + usize::from(u >= d[i])) as u8
}

const BINS: usize = 256;
const SPLIT: u8 = u8::MAX;

// At fixed temperature the same matrix serves every step. Cache only
// intervals [b/256, (b+1)/256) that lie entirely in one destination.
// Splitting at powers of two keeps endpoints exact in binary.
fn lookup(dist: Vector) -> [u8; BINS] {
    let mut j = 0;
    std::array::from_fn(|b| {
        while dist[j] <= b as f64 / BINS as f64 {
            j += 1;
        }
        if dist[j] >= (b + 1) as f64 / BINS as f64 {
            j as u8
        } else {
            SPLIT
        }
    })
}

fn cached(dist: &Vector, bins: &[u8; BINS], u: f64) -> u8 {
    let j = bins[(u * BINS as f64) as usize];
    if j == SPLIT { destination(dist, u) } else { j }
}

fn sample(trace: &[f64], count: usize, paths: &mut Paths) {
    let mut current = [trace[1] as u8; MAX];
    let mut cdf = cumulative(trace);
    let fixed = count > 1 && trace.chunks_exact(STRIDE).all(|row| row[0] == trace[0]);
    let table = fixed.then(|| cdf.map(lookup));
    for (t, row) in trace.chunks_exact(STRIDE).enumerate() {
        current[0] = row[1] as u8;
        paths.states[count * t..count * (t + 1)].copy_from_slice(&current[..count]);
        if t == LAST || count == 1 {
            continue;
        }
        let uniforms = &paths.draws[t * (count - 1)..(t + 1) * (count - 1)];
        let steps = current[1..count].iter_mut().zip(uniforms);
        if let Some(bins) = &table {
            for (state, &u) in steps {
                let i = *state as usize;
                *state = cached(&cdf[i], &bins[i], u);
            }
        } else {
            if t > 0 {
                cdf = cumulative(row);
            }
            for (state, &u) in steps {
                *state = destination(&cdf[*state as usize], u);
            }
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn graph_walks(count: usize, seed: u32) -> *const u8 {
    TRACE.with_borrow(|trace| {
        if trace.is_empty() || !(1..=MAX).contains(&count) {
            return std::ptr::null();
        }
        PATHS.with_borrow_mut(|paths| {
            paths.prepare(count, seed);
            sample(&trace[N * N..], count, paths);
            paths.states.as_ptr()
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::graph::{LENGTH, graph_trace};
    #[test]
    fn lookup_preserves_exact_cutoffs_ties_and_rare_moves() {
        // States with zero mass and successive thresholds in one bin
        // exercise both the direct lookup and its exact fallback.
        for d in [
            [0., 0.125, 0.125, 0.5, 0.75, 0.75, 1., 1.],
            [
                1e-20,
                0.001,
                0.0011,
                0.002,
                0.003,
                0.9,
                1.0_f64.next_down(),
                1.,
            ],
            [0., 0., 0., 0., 0., 0., 0., 1.],
        ] {
            let bins = lookup(d);
            let edges = (0..=BINS).map(|b| b as f64 / BINS as f64);
            for x in edges.chain(d) {
                for u in [x.next_down(), x, x.next_up()] {
                    if (0.0..1.0).contains(&u) {
                        let expected = d.iter().position(|&cut| u < cut).unwrap() as u8;
                        assert_eq!(destination(&d, u), expected);
                        assert_eq!(cached(&d, &bins, u), expected);
                    }
                }
            }
        }
    }

    #[test]
    fn number_of_walks_does_not_resample_existing_paths() {
        for schedule in [0, 1] {
            check_nested_samples(schedule);
        }
    }

    fn check_nested_samples(schedule: usize) {
        let first = 4;
        graph_trace(0xacf8923, 0x35012346, 1, schedule, 4., 32, 0, first, 27, 42);
        TRACE.with_borrow(|data| {
            assert_eq!(data.len(), LENGTH);
            let trace = &data[N * N..];
            let mut paths = Paths::default();
            paths.prepare(8, 42);
            sample(trace, 8, &mut paths);
            let a = paths.states.clone();
            paths.prepare(MAX, 42);
            sample(trace, MAX, &mut paths);
            let b = paths.states;
            for t in 0..=LAST {
                assert_eq!(a[t * 8] as f64, trace[STRIDE * t + 1]);
                assert_eq!(a[t * 8..(t + 1) * 8], b[t * MAX..t * MAX + 8]);
                for k in 0..MAX {
                    let i = b[t * MAX + k] as usize;
                    if t == 0 {
                        assert_eq!(i, first);
                    }
                    if t < LAST {
                        let j = b[(t + 1) * MAX + k] as usize;
                        assert!(trace[t * STRIDE + 32 + i * N + j] > 0.);
                    }
                }
            }
        });
    }
}
