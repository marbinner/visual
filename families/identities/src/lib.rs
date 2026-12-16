//! Gaussian pairings and score-based sampling.
mod langevin;
use sampling::SplitMix64;
normal::export_math!();

#[unsafe(no_mangle)]
pub extern "C" fn pairs(seed: u32, count: u32) -> *const f32 {
    normal::output(2 * count.min(65_536) as usize, |out| {
        SplitMix64(seed.into()).fill_standard(out)
    })
}

// Remove the lowest numbered factor and match it with each remaining factor.
// The stack stores a flattened list of edges. Odd totals have no matching.
#[derive(Default)]
struct Pairings {
    count: usize,
    classes: [u32; 6],
    selected: [u8; 10],
}

impl Pairings {
    fn walk(
        &mut self,
        mask: u16,
        x: u8,
        position: usize,
        edges: &mut [u8; 10],
        depth: usize,
        cross: usize,
    ) {
        if mask == 0 {
            self.classes[cross] += 1;
            if position == self.count {
                self.selected = *edges;
            }
            self.count += 1;
            return;
        }
        let first = mask.trailing_zeros() as u8;
        let left = mask & (mask - 1);
        let mut rest = left;
        while rest != 0 {
            let j = rest.trailing_zeros() as u8;
            edges[depth] = first;
            edges[depth + 1] = j;
            self.walk(
                left ^ (1 << j),
                x,
                position,
                edges,
                depth + 2,
                cross + usize::from(first < x && j >= x),
            );
            rest &= rest - 1;
        }
    }
}

fn enumerate(x: u8, y: u8, position: usize) -> Pairings {
    let mut result = Pairings::default();
    if (x + y).is_multiple_of(2) {
        let mut edges = [0; 10];
        result.walk((1 << (x + y)) - 1, x, position, &mut edges, 0, 0);
    }
    result
}

#[unsafe(no_mangle)]
pub extern "C" fn matchings(x: u32, y: u32, index: u32) -> *const f32 {
    let p = enumerate(x.min(5) as u8, y.min(5) as u8, index as usize);
    normal::output(17, |out| {
        out[0] = p.count as f32;
        out[1..7].copy_from_slice(&p.classes.map(|n| n as f32));
        out[7..].copy_from_slice(&p.selected.map(f32::from));
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fourth_and_sixth_moments() {
        assert_eq!(enumerate(2, 2, 0).classes, [1, 0, 2, 0, 0, 0]);
        assert_eq!(enumerate(3, 3, 0).classes, [0, 9, 0, 6, 0, 0]);
        assert_eq!(enumerate(3, 2, 0).count, 0);
        assert_eq!(enumerate(0, 0, 0).count, 1);
    }
    #[test]
    fn tenth_moment_and_complete_matchings() {
        let terms = enumerate(5, 5, 0);
        assert_eq!(terms.count, 945);
        let mut seen = std::collections::BTreeSet::new();
        for j in 0..terms.count {
            let mut e = enumerate(5, 5, j).selected;
            assert!(seen.insert(e));
            e.sort_unstable();
            assert_eq!(e, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
        }
    }
}
