//! A cell is a leaf, a gated sum of products or one entry of a row
//! normalization. Front ends supply explicit index maps. One factor slot
//! per summand preserves repeated uses (including both factors of x*x).
use crate::dual::{Dual, ONE, ZERO, constant};
use std::ops::Range;

#[derive(Debug)]
enum Op {
    Input,
    Sum,
    Tanh,
    Relu,
    InverseRoot,
    LogSumExp,
    Softmax(usize),
}

struct Cell {
    op: Op,
    parts: Range<usize>,
}

struct Product {
    // Index n is the constant 1. It cannot participate as a variable.
    a: usize,
    b: usize,
    scale: Dual,
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
pub struct Seed {
    pub input: Dual,
    pub bar: f64,
    pub train: f64,
}

#[derive(Default, Clone, Copy)]
#[repr(C)]
pub struct Value {
    pub y: Dual,
    pub bar: Dual,
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
struct Partial {
    a: Dual,
    b: Dual,
}

#[derive(Default)]
pub struct Tape {
    cells: Vec<Cell>,
    products: Vec<Product>,
    pub seeds: Vec<Seed>,
    pub values: Vec<Value>,
    partials: Vec<Partial>,
    // Only the two primal local derivatives need cross into the diagram.
    pub slopes: Vec<[f64; 2]>,
}

fn index(v: f64) -> Option<usize> {
    (v >= 0. && v <= u32::MAX as f64 && v.fract() == 0.).then_some(v as usize)
}

impl Tape {
    // The contract is two numbers per scalar node followed by triples
    // (left, right, multiplier). Invalid references include cycles.
    pub fn decode(n: usize, plan: &[f64]) -> Option<Self> {
        if n == 0 || n > plan.len() / 2 {
            return None;
        }
        let (headers, triples) = plan.split_at(2 * n);
        let mut cells = Vec::with_capacity(n);
        let mut products = Vec::with_capacity(triples.len() / 3);
        let mut j = 0;
        for (i, row) in headers.chunks_exact(2).enumerate() {
            let count = index(row[1])?;
            let op = match index(row[0])? {
                0 if count == 0 => Op::Input,
                1 => Op::Sum,
                2 => Op::Tanh,
                3 => Op::Relu,
                4 => Op::InverseRoot,
                5 if count > 0 => Op::LogSumExp,
                pos if pos >= 6 && pos - 6 < count => Op::Softmax(pos - 6),
                _ => return None,
            };
            let begin = products.len();
            if count > (triples.len() - j) / 3 {
                return None;
            }
            for _ in 0..count {
                let arg = |x| {
                    if x == -1. {
                        Some(n)
                    } else {
                        index(x).filter(|&u| u < i)
                    }
                };
                let a = arg(triples[j])?;
                let b = arg(triples[j + 1])?;
                let m = triples[j + 2];
                if !m.is_finite() {
                    return None;
                }
                products.push(Product {
                    a,
                    b,
                    scale: constant(m),
                });
                j += 3;
            }
            cells.push(Cell {
                op,
                parts: begin..products.len(),
            });
        }
        if j != triples.len() {
            return None;
        }
        let size = products.len();
        Some(Self {
            cells,
            products,
            seeds: vec![Seed::default(); n],
            values: vec![Value::default(); n + 1],
            partials: vec![Partial::default(); size],
            slopes: vec![[0.; 2]; size],
        })
    }

    // Compute every update from the same backward pass.
    pub fn advance(&mut self, rate: f64) {
        for (seed, value) in self.seeds.iter_mut().zip(self.values.iter()) {
            if seed.train != 0. {
                seed.input.x -= rate * value.bar.x;
            }
        }
        self.run();
    }

    // Each cell is visited once in each direction. No Jacobian is stored.
    pub fn run(&mut self) {
        let n = self.cells.len();
        let v = &mut self.values;
        v[n] = Value { y: ONE, bar: ZERO };
        for (i, cell) in self.cells.iter().enumerate() {
            let seed = self.seeds[i];
            v[i].bar = constant(seed.bar);
            let product = |j: usize| {
                let p = &self.products[j];
                p.scale * v[p.a].y * v[p.b].y
            };
            let parts = cell.parts.clone();
            let (y, common) = match cell.op {
                Op::Input => {
                    v[i].y = seed.input;
                    continue;
                }
                Op::LogSumExp | Op::Softmax(_) => {
                    // Treat the max used for numerical stability as a
                    // constant. Its derivative cancels in both functions.
                    let shift = constant(
                        parts
                            .clone()
                            .map(|j| product(j).x)
                            .fold(f64::NEG_INFINITY, f64::max),
                    );
                    let mut z = ZERO;
                    for j in parts.clone() {
                        let e = (product(j) - shift).exp();
                        z += e;
                        self.partials[j].a = e;
                    }
                    let inv = z.reciprocal();
                    let y = match cell.op {
                        Op::Softmax(k) => self.partials[parts.start + k].a * inv,
                        _ => shift + z.log(),
                    };
                    for j in parts.clone() {
                        let p = self.partials[j].a * inv;
                        self.partials[j].a = match cell.op {
                            Op::Softmax(k) => {
                                y * ((if j == parts.start + k { ONE } else { ZERO }) - p)
                            }
                            _ => p,
                        };
                    }
                    (y, None)
                }
                _ => {
                    let x = parts.clone().fold(ZERO, |s, j| s + product(j));
                    let (y, slope) = match cell.op {
                        Op::Sum => (x, ONE),
                        Op::Tanh => {
                            let y = x.tanh();
                            (y, ONE - y * y)
                        }
                        Op::Relu => {
                            if x.x > 0. {
                                (x, ONE)
                            } else {
                                (ZERO, ZERO)
                            }
                        }
                        Op::InverseRoot => {
                            let y = x.rsqrt();
                            (y, constant(-0.5) * y * y * y)
                        }
                        _ => unreachable!(),
                    };
                    (y, Some(slope))
                }
            };
            v[i].y = y;
            for j in parts {
                let p = &self.products[j];
                let g = common.unwrap_or(self.partials[j].a) * p.scale;
                let a = if p.a == n { ZERO } else { g * v[p.b].y };
                let b = if p.b == n { ZERO } else { g * v[p.a].y };
                self.partials[j] = Partial { a, b };
                self.slopes[j] = [a.x, b.x];
            }
        }
        for (i, cell) in self.cells.iter().enumerate().rev() {
            let bar = v[i].bar;
            for j in cell.parts.clone() {
                let p = &self.products[j];
                let slope = self.partials[j];
                v[p.a].bar += bar * slope.a;
                v[p.b].bar += bar * slope.b;
            }
        }
    }
}
