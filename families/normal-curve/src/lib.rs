use sampling::SplitMix64;

normal::export_math!();

/// A sorted stream supports interval counts, empirical quantiles and
/// cumulative plots in logarithmic time while a boundary is dragged.
fn samples(seed: u32, data: &mut [f32]) {
    let mut rng = SplitMix64(seed.into());
    for pair in data.chunks_mut(2) {
        pair.copy_from_slice(&rng.next_point()[..pair.len()]);
    }
    data.sort_unstable_by(f32::total_cmp);
}

#[unsafe(no_mangle)]
pub extern "C" fn draw_normal(seed: u32, count: u32) -> *const f32 {
    normal::output(count.min(65536) as usize, |data| samples(seed, data))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn empirical_standard_normal() {
        let mut x = vec![0.; 65535];
        samples(42, &mut x);
        assert!(x.is_sorted());
        assert!(x[32767].abs() < 0.02);
        assert!((x[63896] - 1.96).abs() < 0.04);
        assert!(x[0] < -3. && x[65534] > 3.);
    }
}
