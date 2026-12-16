//! A sampled helix. The browser reads one contiguous [x, y, z, time] buffer.
use std::cell::RefCell;
use std::f32::consts::TAU;

const SEGMENTS: usize = 512;

thread_local! {
    static CURVE: RefCell<Vec<[f32; 4]>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn steps() -> usize {
    SEGMENTS
}

#[unsafe(no_mangle)]
pub extern "C" fn generate(turns: f32) -> *const [f32; 4] {
    if !(1.0..=8.0).contains(&turns) {
        return std::ptr::null();
    }
    CURVE.with_borrow_mut(|curve| {
        curve.resize(SEGMENTS + 1, [0.0; 4]);
        for (i, point) in curve.iter_mut().enumerate() {
            let t = i as f32 / SEGMENTS as f32;
            let (y, z) = (TAU * turns * t).sin_cos();
            *point = [4.0 * t - 2.0, y, z, t];
        }
        curve.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unit_radius_and_normalized_time() {
        assert!(generate(f32::NAN).is_null());
        assert!(!generate(3.0).is_null());
        CURVE.with_borrow(|curve| {
            assert_eq!(curve.len(), steps() + 1);
            assert_eq!(curve[0][3], 0.0);
            assert_eq!(curve[steps()][3], 1.0);
            for &[_, y, z, _] in curve {
                assert!((y * y + z * z - 1.0).abs() < 1e-6);
            }
        });
    }
}
