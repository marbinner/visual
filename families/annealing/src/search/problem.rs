//! Problem instances are independent of the proposal seed. All supported
//! edits sample positions without looking at their values. Each edit and
//! its inverse therefore have the same probability.
use super::exact;
use sampling::SplitMix64;

pub const MAX: usize = 32;
pub type State = [u8; MAX];
pub type Matrix = [[u8; MAX]; MAX];

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Kind {
    Tour,
    Queens,
    Cut,
    Partition,
    Coloring,
}
impl Kind {
    pub const ALL: [Self; 5] = [
        Self::Tour,
        Self::Queens,
        Self::Cut,
        Self::Partition,
        Self::Coloring,
    ];
    pub fn valid(self, n: usize) -> bool {
        match self {
            Self::Cut => (4..=16).contains(&n),
            Self::Coloring => (6..=18).contains(&n),
            _ => (4..=MAX).contains(&n),
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Id {
    pub kind: Kind,
    pub n: usize,
    pub instance: usize,
}

#[derive(Clone, Copy, Debug)]
pub struct Edit {
    pub i: usize,
    pub j: usize,
    pub shift: u8,
}

// Fixed layout shared with the drawings in web/search/model.ts. Distances
// and weights are integers, so ties and best records are exact.
#[derive(Default)]
#[repr(C, align(8))]
pub struct Data {
    pub points: [[u8; 2]; MAX],
    pub weights: Matrix,
}

pub struct Problem {
    pub id: Id,
    pub data: Data,
    pub start: State,
    pub bound: i32,
    pub exact: bool,
    edges: Vec<(usize, usize, i32)>,
}

fn index(rng: &mut SplitMix64, n: usize) -> usize {
    (rng.open_unit() * n as f64) as usize
}
fn shuffle<T>(rng: &mut SplitMix64, x: &mut [T]) {
    for i in (1..x.len()).rev() {
        x.swap(i, index(rng, i + 1));
    }
}

impl Problem {
    pub fn new(id: Id) -> Self {
        use Kind::*;
        let Id { kind, n, instance } = id;
        let mut rng = SplitMix64(0x51ea_7180 + instance as u64);
        let mut data = Data::default();
        let mut start = [0; MAX];
        let mut edges: Vec<(usize, usize, i32)> = Vec::new();
        match kind {
            Tour | Queens => {
                for (i, v) in start[..n].iter_mut().enumerate() {
                    *v = i as u8;
                }
                shuffle(&mut rng, &mut start[usize::from(kind == Tour)..n]);
                if kind == Tour {
                    // Stratified jitter leaves space between city markers.
                    let mut grid: [usize; 40] = std::array::from_fn(|i| i);
                    shuffle(&mut rng, &mut grid);
                    for (p, &cell) in data.points.iter_mut().zip(&grid[..n]) {
                        *p = [
                            (16 * (cell % 8) + index(&mut rng, 9)) as u8,
                            (18 * (cell / 8) + index(&mut rng, 9)) as u8,
                        ];
                    }
                    for i in 0..n {
                        for j in 0..i {
                            let [a, b] = data.points[i];
                            let [x, y] = data.points[j];
                            let d = ((a.abs_diff(x) as f64).powi(2)
                                + (b.abs_diff(y) as f64).powi(2))
                            .sqrt()
                            .round() as u8;
                            data.weights[i][j] = d;
                            data.weights[j][i] = d;
                        }
                    }
                }
            }
            Cut | Coloring => {
                let colors = kind == Coloring;
                let mut witness = [0; MAX];
                for i in 1..n {
                    witness[i] = (witness[i - 1] + 1 + index(&mut rng, 2)) % 3;
                }
                if witness[n - 1] == witness[0] {
                    witness[n - 1] = 3 - witness[n - 2] - witness[0];
                }
                if !colors && n == 4 {
                    // Same pinned four-vertex instance as the eight-state cube.
                    edges.extend([
                        (0, 1, 2),
                        (0, 2, 1),
                        (0, 3, 3),
                        (1, 2, 4),
                        (1, 3, 1),
                        (2, 3, 2),
                    ]);
                } else {
                    let mut chords = vec![];
                    for i in 0..n {
                        for j in i + 1..n {
                            if colors && witness[i] == witness[j] {
                                continue;
                            }
                            let w = if colors {
                                1
                            } else {
                                1 + index(&mut rng, 5) as i32
                            };
                            if j == i + 1 || i == 0 && j == n - 1 {
                                edges.push((i, j, w));
                            } else {
                                chords.push((i, j, w));
                            }
                        }
                    }
                    shuffle(&mut rng, &mut chords);
                    edges.extend(chords.into_iter().take(if colors { n + 1 } else { n - 1 }));
                }
                for &(i, j, w) in &edges {
                    data.weights[i][j] = w as u8;
                    data.weights[j][i] = w as u8;
                }
                for x in &mut start[usize::from(!colors)..n] {
                    *x = index(&mut rng, if colors { 3 } else { 2 }) as u8;
                }
                if !colors && n == 4 {
                    start.fill(0);
                }
            }
            Partition => {
                for p in &mut data.points[..n] {
                    p[0] = (10 + index(&mut rng, 90)) as u8;
                }
                for x in &mut start[1..n] {
                    *x = index(&mut rng, 2) as u8;
                }
            }
        }
        let mut problem = Self {
            id,
            data,
            start,
            bound: 0,
            exact: true,
            edges,
        };
        let (bound, exact) = exact::reference(&problem);
        problem.bound = bound;
        problem.exact = exact;
        problem
    }

    pub fn cost(&self, s: &State) -> i32 {
        let n = self.id.n;
        match self.id.kind {
            Kind::Tour => {
                let mut prev = s[n - 1] as usize;
                let mut cost = 0;
                for &city in &s[..n] {
                    cost += self.data.weights[prev][city as usize] as i32;
                    prev = city as usize;
                }
                cost
            }
            Kind::Queens => {
                let mut diagonals = [0; 4 * MAX];
                let mut pairs = 0;
                for (i, &v) in s[..n].iter().enumerate() {
                    for d in [i + v as usize, 3 * MAX + i - v as usize] {
                        pairs += diagonals[d];
                        diagonals[d] += 1;
                    }
                }
                pairs
            }
            Kind::Cut | Kind::Coloring => self
                .edges
                .iter()
                .map(|&(i, j, w)| if s[i] == s[j] { w } else { 0 })
                .sum(),
            Kind::Partition => self.data.points[..n]
                .iter()
                .zip(s)
                .map(|(p, &x)| (p[0] as i32) * (1 - 2 * x as i32))
                .sum::<i32>()
                .abs(),
        }
    }

    pub fn edit(&self, rng: &mut SplitMix64, alternate: bool) -> Edit {
        use Kind::*;
        let Id { kind, n, .. } = self.id;
        // The anchor removes cyclic rotations of a tour or a global exchange
        // of sides in a binary partition. A small move can still reach every solution.
        let anchor = usize::from(matches!(kind, Tour | Cut | Partition));
        if kind == Queens && alternate {
            let i = index(rng, n - 1);
            return Edit {
                i,
                j: i + 1,
                shift: 1,
            };
        }
        let two = matches!(kind, Tour | Queens) || alternate && index(rng, 2) == 1;
        let (i, j) = loop {
            let a = anchor + index(rng, n - anchor);
            if !two {
                break (a, a);
            }
            let b = anchor + index(rng, n - anchor - 1);
            let b = b + usize::from(b >= a);
            let pair = (a.min(b), a.max(b));
            // Avoid a reversal equivalent to traversing the whole tour backwards.
            if kind != Tour || alternate || pair != (1, n - 1) {
                break pair;
            }
        };
        let shift = if kind == Coloring {
            1 + index(rng, 2) as u8
        } else {
            1
        };
        Edit { i, j, shift }
    }

    pub fn apply(&self, s: &mut State, e: Edit, alternate: bool) {
        match self.id.kind {
            Kind::Tour if !alternate => s[e.i..=e.j].reverse(),
            Kind::Tour | Kind::Queens => s.swap(e.i, e.j),
            kind => {
                let base = if kind == Kind::Coloring { 3 } else { 2 };
                s[e.i] = (s[e.i] + e.shift) % base;
                if e.j != e.i {
                    s[e.j] = (s[e.j] + e.shift) % base;
                }
            }
        }
    }
}
