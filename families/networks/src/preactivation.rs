use sampling::SplitMix64;

// Return a sum of independent standardized signs. 64 fan-in terms share
// one random word. For sparse signs each term is active with probability 1/8.
fn sign_sum(rng: &mut SplitMix64, mut width: u32, sparse: bool) -> f64 {
    let mut sum = 0;
    while width > 0 {
        let bits = width.min(64);
        let mut mask = u64::MAX >> (64 - bits);
        if sparse {
            mask &= rng.word() & rng.word() & rng.word();
        }
        let positive = (mask & rng.word()).count_ones() as i32;
        sum += 2 * positive - mask.count_ones() as i32;
        width -= bits;
    }
    f64::from(sum) * if sparse { 8_f64.sqrt() } else { 1. }
}

fn rows(seed: u32, width: u32, kind: u32, out: &mut [f32]) {
    let mut rng = SplitMix64(seed.into());
    let scale = f64::from(width - 1).sqrt();
    for row in out.chunks_exact_mut(2) {
        // The first coordinate is kept separate so one input may dominate.
        if kind == 2 {
            let [x, y, _] = rng.next_point();
            row[0] = x;
            row[1] = y;
        } else {
            row[0] = sign_sum(&mut rng, 1, kind == 1) as f32;
            row[1] = (sign_sum(&mut rng, width - 1, kind == 1) / scale) as f32;
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn contributions(seed: u32, width: u32, kind: u32, count: u32) -> *const f32 {
    normal::output(count.min(32_768) as usize * 2, |out| {
        rows(seed, width.clamp(2, 4096), kind, out)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_widths_keep_unit_variance_with_sparse_and_dense_terms() {
        let mut out = vec![0.; 40_000];
        for d in [2, 65, 128, 257] {
            for kind in 0..3 {
                rows(7, d, kind, &mut out);
                for i in 0..2 {
                    let values = out.iter().skip(i).step_by(2).map(|v| f64::from(*v));
                    assert!(values.clone().sum::<f64>().abs() < 600.);
                    assert!((values.map(|x| x * x).sum::<f64>() - 20000.).abs() < 1200.);
                }
            }
        }
    }
}
