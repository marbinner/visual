//! A path raster for the exact graph most recently computed on this Wasm
//! instance. Path 0 is the visible proposal-by-proposal walk. For other
//! paths sample directly from each row of P_t with one uniform draw.
use super::{LAST, N, STRIDE, TRACE};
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

fn sample(trace: &[f64], count: usize, paths: &mut Paths) {
    let mut current = [trace[1] as u8; MAX];
    for (t, row) in trace.chunks_exact(STRIDE).enumerate() {
        current[0] = row[1] as u8;
        paths.states[count * t..count * (t + 1)].copy_from_slice(&current[..count]);
        if t == LAST || count == 1 {
            continue;
        }
        let uniforms = &paths.draws[t * (count - 1)..(t + 1) * (count - 1)];
        let mut cdf = [[0.; N]; N];
        for (i, dist) in cdf.iter_mut().enumerate() {
            let mut total = 0.;
            for (j, x) in dist.iter_mut().enumerate() {
                total += row[32 + N * i + j];
                *x = total;
            }
            // When the last nonzero entry lands just below 1 in floating
            // point, any rounding remainder belongs there.
            for j in (0..N).rev() {
                dist[j] = 1.;
                if row[32 + N * i + j] > 0. {
                    break;
                }
            }
        }
        for (state, &u) in current[1..count].iter_mut().zip(uniforms) {
            let d = &cdf[*state as usize];
            let mut i = 4 * usize::from(u >= d[3]);
            i += 2 * usize::from(u >= d[i + 1]);
            *state = (i + usize::from(u >= d[i])) as u8;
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
    fn number_of_walks_does_not_resample_existing_paths() {
        let first = 4;
        graph_trace(0xacf8923, 0x35012346, 1, 1, 4., 32, 0, first, 27, 42);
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
