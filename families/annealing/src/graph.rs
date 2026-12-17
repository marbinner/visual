//! Eight visible vertices. A row stores the law BEFORE a move and the
//! matrix used for that move, plus a reproducible realization of the chain.
use crate::kernel::{Rule, Schedule};
use sampling::SplitMix64;
use std::cell::RefCell;

const N: usize = 8;
const LAST: usize = 512;
const STRIDE: usize = 160;
const LENGTH: usize = N * N + (LAST + 1) * STRIDE;
type Vector = [f64; N];
type Matrix = [Vector; N];

#[derive(Clone, Copy, Debug, PartialEq)]
enum Proposal {
    Symmetric, // give every edge the same probability, propose self for the unused slots
    Hastings,  // uniform over actual neighbors, with degree correction
    Raw,       // ignore the degree correction to demonstrate its effect
}

struct Graph {
    energy: Vector,
    optimum: f64,
    degrees: Vector,
    q: Matrix,
    correction: Matrix,
    proposal: Proposal,
}

impl Graph {
    /// The upper triangle in row order uses 28 bits. Energies use one
    /// hexadecimal digit per vertex. A disconnected graph is allowed.
    fn new(links: u32, energies: u32, proposal: Proposal) -> Self {
        let energy = std::array::from_fn(|i| ((energies >> (4 * i)) & 15) as f64);
        let mut q = [[0.; N]; N];
        let mut bit = 1;
        for i in 0..N {
            let (first, rest) = q.split_at_mut(i + 1);
            for (j, row) in rest.iter_mut().enumerate() {
                if links & bit != 0 {
                    first[i][i + 1 + j] = 1.;
                    row[i] = 1.;
                }
                bit <<= 1;
            }
        }
        let degrees: Vector = q.map(|row| row.iter().sum::<f64>().max(1.));
        let maximum = degrees.into_iter().fold(1., f64::max);
        let mut correction = [[0.; N]; N];
        for (i, row) in q.iter_mut().enumerate() {
            let denominator = if proposal == Proposal::Symmetric {
                maximum
            } else {
                degrees[i]
            };
            let slack = denominator - row.iter().sum::<f64>();
            for (j, x) in row.iter_mut().enumerate() {
                *x /= denominator;
                if proposal == Proposal::Hastings {
                    correction[i][j] = (degrees[i] / degrees[j]).ln();
                }
            }
            row[i] = slack / denominator;
        }
        Self {
            energy,
            optimum: energy.into_iter().fold(f64::INFINITY, f64::min),
            degrees,
            q,
            correction,
            proposal,
        }
    }

    // At fixed T the first three acceptance rules are reversible with
    // these weights. For greedy and threshold this is only a Gibbs reference.
    fn target(&self, temp: f64, rule: Rule) -> Vector {
        let biased =
            self.proposal == Proposal::Raw && !matches!(rule, Rule::Greedy | Rule::Threshold);
        let mut weights = std::array::from_fn(|i| {
            let d = self.energy[i] - self.optimum;
            let mass = if d == 0. { 1. } else { (-d / temp.abs()).exp() };
            if biased { mass * self.degrees[i] } else { mass }
        });
        let z = weights.iter().sum::<f64>();
        for x in &mut weights {
            *x /= z;
        }
        weights
    }

    fn transition(&self, temp: f64, rule: Rule) -> Transition {
        let mut p = [[0.; N]; N];
        let mut alpha = [[0.; N]; N];
        for (i, row) in self.q.iter().enumerate() {
            p[i][i] = row[i];
            for (j, &q) in row.iter().enumerate() {
                if i == j || q == 0. {
                    continue;
                }
                let a = rule.accept(self.energy[j] - self.energy[i], temp, self.correction[i][j]);
                alpha[i][j] = a;
                p[i][j] = q * a;
                p[i][i] += q * (1. - a);
            }
        }
        Transition {
            p,
            alpha,
            target: self.target(temp, rule),
        }
    }
}

struct Transition {
    p: Matrix,
    alpha: Matrix,
    target: Vector,
}

fn choose(row: &Vector, uniform: f64) -> usize {
    let mut left = uniform;
    let mut last = 0;
    for (j, &q) in row.iter().enumerate() {
        if q > 0. {
            if left < q {
                return j;
            }
            left -= q;
            last = j;
        }
    }
    last
}

struct Settings {
    schedule: Schedule,
    initial: f64,
    half: usize,
    rule: Rule,
    start: usize,
    region: u32,
    seed: u32,
}

impl Graph {
    fn run(&self, s: &Settings, output: &mut [f64]) {
        output[..N * N].copy_from_slice(self.q.as_flattened());
        let inside = |i: usize| s.region & (1 << i) != 0;
        let mut rng = SplitMix64(u64::from(s.seed));
        let mut x = s.start;
        let mut best = x;
        let mut mass = [0.; N];
        mass[x] = 1.;
        let mut unvisited = [0.; N];
        let mut hit = f64::from(inside(x));
        unvisited[x] = 1. - hit;
        let mut kernel = self.transition(s.initial, s.rule);
        let mut last = s.initial;
        for (t, row) in output[N * N..].chunks_exact_mut(STRIDE).enumerate() {
            let temp = s.schedule.temperature(t, s.initial, s.half);
            if temp != last {
                kernel = self.transition(temp, s.rule);
                last = temp;
            }
            let Transition { p, alpha, target } = &kernel;
            let y = choose(&self.q[x], rng.open_unit());
            let u = rng.open_unit();
            let moved = x != y && u < alpha[x][y];
            row[..8].copy_from_slice(&[
                temp,
                x as f64,
                y as f64,
                u,
                f64::from(moved),
                best as f64,
                0.,
                hit.min(1.),
            ]);
            row[8..16].fill(0.);
            row[16..24].copy_from_slice(&mass);
            row[24..32].copy_from_slice(target);
            row[32..96].copy_from_slice(p.as_flattened());
            row[96..160].copy_from_slice(alpha.as_flattened());

            let mut next = [0.; N];
            let mut surviving = [0.; N];
            for i in 0..N {
                if inside(i) {
                    row[6] += mass[i];
                    row[8] += target[i];
                }
                row[11] += 0.5 * (mass[i] - target[i]).abs();
                row[12] += mass[i] * self.energy[i];
                if self.energy[i] == self.optimum {
                    row[13] += mass[i];
                }
                for (j, &prob) in p[i].iter().enumerate() {
                    if prob == 0. {
                        continue;
                    }
                    let flow = mass[i] * prob;
                    next[j] += flow;
                    if inside(j) {
                        // Count first arrivals directly to retain tiny hit
                        // probabilities when survival rounds to exactly one.
                        hit += unvisited[i] * prob;
                        if !inside(i) {
                            row[9] += flow;
                        }
                    } else {
                        surviving[j] += unvisited[i] * prob;
                        if inside(i) {
                            row[10] += flow;
                        }
                    }
                }
                row[14] += mass[i] * (1. - p[i][i]);
            }
            if moved {
                x = y;
            }
            if self.energy[x] < self.energy[best] {
                best = x;
            }
            row[15] = x as f64;
            mass = next;
            unvisited = surviving;
        }
    }
}

thread_local! {
    static TRACE: RefCell<Vec<f64>> = const {RefCell::new(Vec::new())};
}

mod curve;
mod walks;

#[allow(clippy::too_many_arguments)]
fn prepare(
    links: u32,
    energies: u32,
    proposal: usize,
    schedule: usize,
    initial: f64,
    half: usize,
    rule: usize,
    start: usize,
    region: u32,
    seed: u32,
) -> Option<(Graph, Settings)> {
    if links >= 1 << 28
        || start >= N
        || region >= 1 << N
        || !(1..=LAST).contains(&half)
        || !(0. ..=100.).contains(&initial)
    {
        return None;
    }
    let proposal = *[Proposal::Symmetric, Proposal::Hastings, Proposal::Raw].get(proposal)?;
    let schedule = *Schedule::ALL.get(schedule)?;
    let rule = *Rule::ALL.get(rule)?;
    Some((
        Graph::new(links, energies, proposal),
        Settings {
            schedule,
            initial,
            half,
            rule,
            start,
            region,
            seed,
        },
    ))
}
#[unsafe(no_mangle)]
pub extern "C" fn graph_trace(
    links: u32,
    energies: u32,
    proposal: usize,
    schedule: usize,
    initial: f64,
    half: usize,
    rule: usize,
    start: usize,
    region: u32,
    seed: u32,
) -> *const f64 {
    let Some((g, s)) = prepare(
        links, energies, proposal, schedule, initial, half, rule, start, region, seed,
    ) else {
        return std::ptr::null();
    };
    TRACE.with_borrow_mut(|output| {
        output.resize(LENGTH, 0.);
        g.run(&s, output);
        output.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn graph_last() -> usize {
    LAST
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings() -> Settings {
        Settings {
            schedule: Schedule::Fixed,
            initial: 2.,
            half: 32,
            rule: Rule::Metropolis,
            start: 0,
            region: 2,
            seed: 42,
        }
    }
    fn rows(s: &Settings, g: &Graph, length: usize) -> Vec<f64> {
        let mut output = vec![0.; N * N + length * STRIDE];
        g.run(s, &mut output);
        output.drain(..N * N);
        output
    }

    #[test]
    fn occupancy_can_fall_while_first_passage_only_grows() {
        // Only A--B, with E(B)-E(A)=2. From B, the next move must leave.
        let graph = Graph::new(1, 0x20, Proposal::Symmetric);
        let trace = rows(&settings(), &graph, 3);
        let k = (-1_f64).exp();
        let b = &trace[STRIDE..];
        assert_eq!(b[6], k);
        assert_eq!(b[7], k);
        let c = &trace[2 * STRIDE..];
        assert!((c[6] - k * (1. - k)).abs() < 1e-14);
        assert!((c[7] - (2. - k) * k).abs() < 1e-14);
        assert_eq!(c[10], c[6]);
        let frozen = rows(
            &Settings {
                initial: 0.,
                ..settings()
            },
            &graph,
            3,
        );
        assert_eq!(frozen[2 * STRIDE + 7], 0.);
    }

    #[test]
    fn the_degree_correction_removes_the_hub_bias() {
        // A is connected to every other node in this flat star.
        for proposal in [Proposal::Symmetric, Proposal::Hastings, Proposal::Raw] {
            let graph = Graph::new(127, 0, proposal);
            let k = graph.transition(1., Rule::Metropolis);
            assert_eq!(
                k.target[0],
                if proposal == Proposal::Raw {
                    0.5
                } else {
                    0.125
                }
            );
            assert_eq!(
                k.p[1][0],
                if proposal == Proposal::Raw {
                    1.
                } else {
                    1. / 7.
                }
            );
        }
    }

    #[test]
    fn stochasticity_balance_and_zero_temperature() {
        for proposal in [Proposal::Symmetric, Proposal::Hastings, Proposal::Raw] {
            for links in [0, 7, 0x45abf1, (1 << 28) - 1] {
                let graph = Graph::new(links, 0x86908631, proposal);
                for rule in Rule::ALL {
                    for t in [0., 1e-11, 0.3, 2., 14.] {
                        let k = graph.transition(t, rule);
                        assert!((k.target.iter().sum::<f64>() - 1.).abs() < 1e-12);
                        for i in 0..N {
                            assert!((k.p[i].iter().sum::<f64>() - 1.).abs() < 1e-12);
                            for j in 0..N {
                                assert!(k.p[i][j] >= 0.);
                                if !matches!(rule, Rule::Threshold | Rule::Greedy) {
                                    let flux = k.p[i][j] * k.target[i] - k.p[j][i] * k.target[j];
                                    assert!(flux.abs() < 1e-12);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn conserve_mass_and_count_each_first_visit_once() {
        for schedule in Schedule::ALL {
            let g = Graph::new(0xbda0d57, 0x41295638, Proposal::Hastings);
            for region in [0, 1, 0x3a, 0xf0, 255] {
                let s = Settings {
                    schedule,
                    region,
                    ..settings()
                };
                let a = rows(&s, &g, LAST + 1);
                let mut prior: Option<&[f64]> = None;
                for r in a.chunks_exact(STRIDE) {
                    assert!(r.iter().all(|x| x.is_finite()));
                    assert!((r[16..24].iter().sum::<f64>() - 1.).abs() < 1e-12);
                    assert!(r[6] <= r[7] + 1e-12 && r[7] <= 1.);
                    if let Some(p) = prior {
                        assert!((r[6] - p[6] - p[9] + p[10]).abs() < 1e-12);
                        assert!(r[7] >= p[7]);
                        assert_eq!(p[15], r[1]);
                        assert!(g.energy[r[5] as usize] <= g.energy[p[5] as usize]);
                    }
                    prior = Some(r);
                }
            }
        }
    }
}
