//! Lightweight probability projection for comparing schedules. Each
//! undirected edge contributes in both directions. No sampled paths,
//! dense matrix histories or equilibrium vectors are needed here.
use super::{Graph, LAST, N, Settings, prepare};
use std::cell::RefCell;

struct Link {
    i: usize,
    j: usize,
    // Uphill orientation lets edges with the same cost and proposal
    // ratio share both acceptance probabilities.
    rate: usize,
}
const WIDTH: usize = 5;

impl Graph {
    pub(super) fn curve(&self, s: &Settings, out: &mut [f64]) {
        let mut links = Vec::new();
        let mut kinds = Vec::new();
        for a in 0..N {
            for b in a + 1..N {
                if self.q[a][b] == 0. {
                    continue;
                }
                let (i, j) = if self.energy[a] <= self.energy[b] {
                    (a, b)
                } else {
                    (b, a)
                };
                let key = (self.energy[j] - self.energy[i], self.correction[i][j]);
                let rate = kinds.iter().position(|k| *k == key).unwrap_or_else(|| {
                    kinds.push(key);
                    kinds.len() - 1
                });
                links.push(Link { i, j, rate });
            }
        }
        let mut rates = vec![[0.; 2]; kinds.len()];
        let mut previous = -1.;
        let mut mass = [0.; N];
        mass[s.start] = 1.;
        let mut live = mass;
        let hold: [f64; N] = std::array::from_fn(|i| self.q[i][i]);
        let mut hit: f64 = 0.;
        for (t, row) in out.chunks_exact_mut(WIDTH).enumerate() {
            let temp = s.schedule.temperature(t, s.initial, s.half);
            if previous != temp {
                for (&(d, h), r) in kinds.iter().zip(&mut rates) {
                    *r = s.rule.directions(d, temp, h);
                }
                previous = temp;
            }
            let mut region = 0.;
            let mut low = 0.;
            let mut mean = 0.;
            for i in 0..N {
                if s.region & (1 << i) != 0 {
                    region += mass[i];
                    hit += live[i];
                    live[i] = 0.;
                }
                mean += mass[i] * self.energy[i];
                if self.energy[i] == self.optimum {
                    low += mass[i];
                }
            }
            row.copy_from_slice(&[temp, region, hit.min(1.), low, mean]);
            let mut next = [0.; N];
            let mut unvisited = [0.; N];
            let mut stay = hold;
            for &Link { i, j, rate } in &links {
                let [a, b] = rates[rate];
                let p = self.q[i][j] * a;
                let q = self.q[j][i] * b;
                next[j] += mass[i] * p;
                next[i] += mass[j] * q;
                unvisited[j] += live[i] * p;
                unvisited[i] += live[j] * q;
                stay[i] += self.q[i][j] * (1. - a);
                stay[j] += self.q[j][i] * (1. - b);
            }
            for i in 0..N {
                mass[i] = next[i] + mass[i] * stay[i];
                live[i] = unvisited[i] + live[i] * stay[i];
            }
        }
    }
}

thread_local! {static CURVE: RefCell<Vec<f64>> = const {RefCell::new(Vec::new())};}

#[unsafe(no_mangle)]
pub extern "C" fn graph_curve(
    links: u32,
    energies: u32,
    proposal: usize,
    schedule: usize,
    initial: f64,
    half: usize,
    rule: usize,
    start: usize,
    region: u32,
) -> *const f64 {
    let Some((g, s)) = prepare(
        links, energies, proposal, schedule, initial, half, rule, start, region, 0,
    ) else {
        return std::ptr::null();
    };
    CURVE.with_borrow_mut(|out| {
        out.resize(WIDTH * (LAST + 1), 0.);
        g.curve(&s, out);
        out.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        graph::{LENGTH, Proposal, STRIDE},
        kernel::{Rule, Schedule},
    };
    #[test]
    fn sparse_comparison_agrees_with_full_matrices() {
        for proposal in [Proposal::Symmetric, Proposal::Hastings, Proposal::Raw] {
            for (links, energies) in [
                (0x08e0_af42, 0x8351_23ad),
                (0, 0x1234_5678),
                (0x0fff_ffff, 0x1122_3344),
            ] {
                let g = Graph::new(links, energies, proposal);
                let mut all = vec![0.; LENGTH];
                let mut reduced = vec![0.; (LAST + 1) * WIDTH];
                for rule in Rule::ALL {
                    for schedule in Schedule::ALL {
                        let s = Settings {
                            schedule,
                            rule,
                            initial: 3.,
                            half: 60,
                            start: 3,
                            region: 149,
                            seed: 42,
                        };
                        g.run(&s, &mut all);
                        g.curve(&s, &mut reduced);
                        for (a, b) in all[N * N..]
                            .chunks_exact(STRIDE)
                            .zip(reduced.chunks_exact(WIDTH))
                        {
                            for (key, &value) in [0, 6, 7, 13, 12].into_iter().zip(b) {
                                assert!(
                                    (value - a[key]).abs() < 1e-11,
                                    "{schedule:?} {rule:?} {proposal:?} {key} {value} {}",
                                    a[key]
                                );
                            }
                        }
                    }
                }
            }
        }
    }
}
