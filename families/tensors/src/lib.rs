//! Small, exact integer contractions with a trace for one selected entry.
//! Each nonzero nibble is a dimension (1..=4) or a one-based label number.
//! Reading from the low end preserves the written, left-to-right axis order.
use sampling::SplitMix64;
use std::cell::RefCell;

const LABELS: usize = 6;
const RANK: usize = 4;
type Coordinates = [usize; LABELS];

#[derive(Clone, Copy, Default)]
struct Layout {
    stride: Coordinates,
    len: usize,
}

impl Layout {
    fn new(axes: u32, shape: &Coordinates, output: bool) -> Option<Self> {
        if axes >> (4 * RANK) != 0 {
            return None;
        }
        let mut layout = Self {
            stride: [0; LABELS],
            len: 1,
        };
        for pos in (0..RANK).rev() {
            let id = ((axes >> (4 * pos)) & 15) as usize;
            if id == 0 {
                if axes >> (4 * pos) != 0 {
                    return None;
                }
                continue;
            }
            let i = id - 1;
            if i >= LABELS || shape[i] == 0 || output && layout.stride[i] != 0 {
                return None;
            }
            // A repeated label selects a diagonal. Advancing its one index
            // moves along all axes on which it appears.
            layout.stride[i] += layout.len;
            layout.len *= shape[i];
        }
        Some(layout)
    }

    fn offset(&self, index: &Coordinates) -> usize {
        self.stride.iter().zip(index).map(|(s, i)| s * i).sum()
    }
}

struct Plan {
    shape: Coordinates,
    factors: Vec<Layout>,
    output: Layout,
    assignments: usize,
}

impl Plan {
    fn new(dims: u32, inputs: [u32; 3], result: u32) -> Option<Self> {
        if dims == 0
            || dims >> (4 * LABELS) != 0
            || inputs[0] == 0
            || (inputs[1] == 0 && inputs[2] != 0)
        {
            return None;
        }
        let mut shape = [0; LABELS];
        let mut assignments = 1;
        for (i, d) in shape.iter_mut().enumerate() {
            let tail = dims >> (4 * i);
            if tail == 0 {
                break;
            }
            *d = (tail & 15) as usize;
            if !(1..=4).contains(d) {
                return None;
            }
            assignments *= *d;
        }
        let factors = inputs
            .into_iter()
            .take_while(|&axes| axes != 0)
            .map(|axes| Layout::new(axes, &shape, false))
            .collect::<Option<Vec<_>>>()?;
        for (i, &d) in shape.iter().enumerate() {
            if d > 0 && !factors.iter().any(|f| f.stride[i] > 0) {
                return None;
            }
        }
        let output = Layout::new(result, &shape, true)?;
        Some(Self {
            shape,
            factors,
            output,
            assignments,
        })
    }

    fn size(&self) -> usize {
        self.factors.iter().map(|f| f.len).sum()
    }

    /// Values are row-major. The final block lists the local input offsets
    /// of the factors of each term, with the last reduced label moving fastest.
    fn evaluate(&self, values: &mut Vec<f32>, selected: usize) {
        let size = self.size();
        debug_assert_eq!(values.len(), size);
        let total = self.output.len;
        // A pullback may scatter into the diagonal of an input. The
        // other cells receive no products, even for a repeated label.
        let terms = self
            .shape
            .iter()
            .zip(self.output.stride)
            .filter(|&(n, stride)| *n > 0 && stride == 0)
            .map(|(n, _)| *n)
            .product::<usize>();
        values.resize(size + total + terms * self.factors.len(), 0.);
        let (inputs, tail) = values.split_at_mut(size);
        let (result, trace) = tail.split_at_mut(total);
        let mut index = [0; LABELS];
        let mut pos = 0;
        for _ in 0..self.assignments {
            let target = self.output.offset(&index);
            let mut product = 1.;
            let mut start = 0;
            for layout in &self.factors {
                let offset = layout.offset(&index);
                product *= inputs[start + offset];
                start += layout.len;
                if target == selected {
                    trace[pos] = offset as f32;
                    pos += 1;
                }
            }
            result[target] += product;
            for (&limit, k) in self.shape.iter().zip(&mut index).rev() {
                *k += 1;
                if *k < limit {
                    break;
                }
                *k = 0;
            }
        }
        debug_assert!(pos == 0 || pos == trace.len());
        values.truncate(size + total + pos);
    }
}

thread_local! {static DATA:RefCell<Vec<f32>>=const{RefCell::new(Vec::new())};}

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}

fn sample(rng: &mut SplitMix64, entries: u32) -> f32 {
    match entries {
        1 => (rng.word() % 7) as f32 - 3.,
        2 => (rng.word() % 2) as f32,
        _ => (rng.word() % 4) as f32 + 1.,
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn contract(
    seed: u32,
    entries: u32,
    dims: u32,
    a: u32,
    b: u32,
    c: u32,
    output: u32,
    selected: u32,
) -> *const f32 {
    let Some(plan) = Plan::new(dims, [a, b, c], output) else {
        return std::ptr::null();
    };
    if selected as usize >= plan.output.len {
        return std::ptr::null();
    }
    DATA.with_borrow_mut(|values| {
        let mut rng = SplitMix64(seed.into());
        values.clear();
        values.extend((0..plan.size()).map(|_| sample(&mut rng, entries)));
        plan.evaluate(values, selected as usize);
        values.as_ptr()
    })
}

// In each forward product, replace the differentiated factor by the
// incoming derivative of its output. The factor's original address now
// receives that term. This works at zero and for repeated index labels.
#[unsafe(no_mangle)]
pub extern "C" fn pullback(
    seed: u32,
    entries: u32,
    dims: u32,
    a: u32,
    b: u32,
    c: u32,
    output: u32,
    selected: u32,
    source: u32,
    incoming: u32,
) -> *const f32 {
    let Some(mut plan) = Plan::new(dims, [a, b, c], output) else {
        return std::ptr::null();
    };
    let t = source as usize;
    if t >= plan.factors.len() || selected as usize >= plan.factors[t].len || incoming > 2 {
        return std::ptr::null();
    }
    DATA.with_borrow_mut(|values| {
        let mut rng = SplitMix64(seed.into());
        values.clear();
        // Draw the complete forward operands first so the other entries
        // are identical for every choice of differentiation target.
        values.extend((0..plan.size()).map(|_| sample(&mut rng, entries)));
        let base: usize = plan.factors[..t].iter().map(|f| f.len).sum();
        let end = base + plan.factors[t].len;
        let upstream = (0..plan.output.len).map(|i| match incoming {
            1 => 1.,
            2 => {
                if i == 0 {
                    1.
                } else {
                    0.
                }
            }
            _ => sample(&mut rng, entries),
        });
        values.splice(base..end, upstream);
        std::mem::swap(&mut plan.output, &mut plan.factors[t]);
        plan.evaluate(values, selected as usize);
        values.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(
        dims: u32,
        axes: [u32; 3],
        out: u32,
        selected: usize,
        x: &[f32],
    ) -> (Vec<f32>, Vec<f32>) {
        let plan = Plan::new(dims, axes, out).unwrap();
        let mut data = x.to_vec();
        plan.evaluate(&mut data, selected);
        let offsets = data.split_off(x.len() + plan.output.len);
        (data.split_off(x.len()), offsets)
    }
    #[test]
    fn trace_pullback_scatters_only_to_the_diagonal() {
        let mut p = Plan::new(3, [0x11, 0, 0], 0).unwrap();
        std::mem::swap(&mut p.output, &mut p.factors[0]);
        for selected in [0, 1, 4, 8] {
            let mut data = vec![7.];
            p.evaluate(&mut data, selected);
            assert_eq!(&data[1..10], &[7., 0., 0., 0., 7., 0., 0., 0., 7.]);
            assert_eq!(data.len(), if selected == 1 { 10 } else { 11 });
        }
        assert!(pullback(42, 0, 3, 0x11, 0, 0, 0, 9, 0, 1).is_null());
        assert!(pullback(42, 0, 3, 0x11, 0, 0, 0, 0, 1, 1).is_null());
    }

    #[test]
    fn matrix_product_and_cell_witness() {
        // ik,kj->ij with sizes 2,3,2.
        let (y, trace) = run(
            0x232,
            [0x21, 0x32, 0],
            0x31,
            2,
            &[1., 2., 3., 4., 5., 6., 7., 8., 9., 10., 11., 12.],
        );
        assert_eq!(y, [58., 64., 139., 154.]);
        assert_eq!(trace, [3., 0., 4., 2., 5., 4.]);
    }
    #[test]
    fn diagonal_trace_and_permutation() {
        let x = &[1., 2., 3., 4.];
        assert_eq!(run(2, [0x11, 0, 0], 1, 1, x), (vec![1., 4.], vec![3.]));
        assert_eq!(run(2, [0x11, 0, 0], 0, 0, x), (vec![5.], vec![0., 3.]));
        assert_eq!(
            run(0x22, [0x21, 0, 0], 0x12, 1, x),
            (vec![1., 3., 2., 4.], vec![2.])
        );
    }
    #[test]
    fn shared_batch_axis_is_kept() {
        // b i k, b k j -> b i j. Two independent row-by-column products.
        let (y, trace) = run(
            0x1212,
            [0x321, 0x431, 0],
            0x421,
            1,
            &[2., 3., 4., 5., -1., 1., 3., 0.],
        );
        assert_eq!(y, [1., 12.]);
        assert_eq!(trace, [2., 2., 3., 3.]);
    }
    #[test]
    fn three_factors_and_two_sums() {
        let (y, trace) = run(0x22, [1, 0x21, 2], 0, 0, &[2., 3., 1., 2., 3., 4., -1., 1.]);
        assert_eq!(y, [5.]);
        assert_eq!(trace, [0., 0., 0., 0., 1., 1., 1., 2., 0., 1., 3., 1.]);
    }
    #[test]
    fn invalid_codes_and_out_of_range_selection_are_rejected() {
        for (dims, a, out) in [
            (0, 1, 0),
            (2, 2, 0),
            (5, 1, 0),
            (2, 1, 0x11),
            (2, 0x101, 1),
            (2, 1, 2),
            (0x22, 1, 0),
            (0x11, 0x11111, 1),
            (0x12, 0x1f, 0),
        ] {
            assert!(Plan::new(dims, [a, 0, 0], out).is_none());
        }
        assert!(contract(42, 0, 2, 1, 0, 0, 1, 2).is_null());
    }
    #[test]
    fn largest_trace_is_bounded_and_exact() {
        let p = Plan::new(0x444444, [0x4321, 0x6543, 0x1265], 0).unwrap();
        assert_eq!(p.assignments, 4096);
        let n = p.size();
        let mut data = vec![4.; n];
        p.evaluate(&mut data, 0);
        assert_eq!(data.len(), n + 1 + 4096 * 3);
        assert_eq!(data[n], 262144.);
    }
}
