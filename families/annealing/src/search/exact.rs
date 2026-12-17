//! Reference costs depend only on the instance. Compute them once and
//! keep them independent of the sampler, including its initial state.
use super::problem::{Kind, MAX, Matrix, Problem};

pub fn reference(p: &Problem) -> (i32, bool) {
    let n = p.id.n;
    match p.id.kind {
        Kind::Queens | Kind::Coloring => (0, true),
        Kind::Partition => {
            let set = &p.data.points[..n];
            let total = set.iter().map(|a| a[0] as usize).sum::<usize>();
            let mut possible = vec![false; total / 2 + 1];
            possible[0] = true;
            for &[weight, _] in set {
                let w = weight as usize;
                for v in (w..possible.len()).rev() {
                    possible[v] |= possible[v - w];
                }
            }
            let smaller = possible.iter().rposition(|&x| x).unwrap();
            ((total - 2 * smaller) as i32, true)
        }
        Kind::Cut => {
            // Gray-code order flips just one vertex each time. Keep vertex 0 fixed.
            let mut state = [0; MAX];
            let mut cost = p.cost(&state);
            let mut best = cost;
            for k in 1usize..1 << (n - 1) {
                let i = 1 + k.trailing_zeros() as usize;
                for j in 0..n {
                    let w = p.data.weights[i][j] as i32;
                    cost += if state[i] == state[j] { -w } else { w };
                }
                state[i] ^= 1;
                best = best.min(cost);
            }
            (best, true)
        }
        Kind::Tour if n <= 12 => (held_karp(&p.data.weights, n), true),
        Kind::Tour => (one_tree(&p.data.weights, n), false),
    }
}

/// Minimum cost to visit a subset of the non-anchor cities and end at j.
fn held_karp(w: &Matrix, n: usize) -> i32 {
    let width = n - 1;
    let all = (1 << width) - 1;
    let mut best = vec![i32::MAX / 2; (all + 1) * width];
    for j in 0..width {
        best[(1 << j) * width + j] = w[0][j + 1] as i32;
    }
    let mut result = i32::MAX;
    for s in 1..=all {
        for i in 0..width {
            if s & (1 << i) == 0 {
                continue;
            }
            let d = best[s * width + i];
            if s == all {
                result = result.min(d + w[i + 1][0] as i32);
            }
            let mut left = all ^ s;
            while left != 0 {
                let j = left.trailing_zeros() as usize;
                left &= left - 1;
                let next = (s | (1 << j)) * width + j;
                best[next] = best[next].min(d + w[i + 1][j + 1] as i32);
            }
        }
    }
    result
}

/// Removing a city from a tour leaves a spanning path. Its cost is at
/// least that of an MST. Reattach the city via its two cheapest edges.
/// The strongest such bound is still a lower bound on the optimal tour.
fn one_tree(w: &Matrix, n: usize) -> i32 {
    (0..n)
        .map(|root| {
            let mut taken = [false; MAX];
            taken[root] = true;
            let mut keys = [u8::MAX; MAX];
            keys[(root + 1) % n] = 0;
            let mut cost = 0;
            for _ in 1..n {
                let v = (0..n)
                    .filter(|&i| !taken[i])
                    .min_by_key(|&i| keys[i])
                    .unwrap();
                taken[v] = true;
                cost += keys[v] as i32;
                for (key, &weight) in keys[..n].iter_mut().zip(&w[v]) {
                    *key = (*key).min(weight);
                }
            }
            let mut row = w[root];
            row[root] = u8::MAX;
            row[..n].sort_unstable();
            cost + row[0] as i32 + row[1] as i32
        })
        .max()
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::search::problem::Id;
    #[test]
    fn tree_bound_valid_on_small_instances() {
        for instance in 1..=8 {
            let p = Problem::new(Id {
                kind: Kind::Tour,
                n: 10,
                instance,
            });
            assert!(one_tree(&p.data.weights, p.id.n) <= p.bound);
        }
    }
}
