//! Fast path for plots. The decimal and bit editors use a second, exact
//! rational implementation so even binary64 rounding is visible.

mod history;

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}

#[derive(Clone, Copy, Debug)]
struct Format {
    m: i32,
    emin: i32,
    max: f64,
    clamp: bool,
}

impl Format {
    // ID = 100 * exponent bits + fraction bits. FP4 and FP6 saturate.
    fn from(code: u32) -> Self {
        let (m, emin, max, clamp) = match code {
            201 => (1, 0, 6., true),
            203 => (3, 0, 7.5, true),
            302 => (2, -2, 28., true),
            403 => (3, -6, 448., true),
            502 => (2, -14, 57344., true),
            510 => (10, -14, 65504., false),
            807 => (7, -126, f32::from_bits(0x7f7f0000) as f64, false),
            823 => (23, -126, f32::MAX as f64, false),
            _ => (52, -1022, f64::MAX, false),
        };
        Self {
            m,
            emin,
            max,
            clamp,
        }
    }
    fn round(self, x: f64) -> f64 {
        if self.m == 52 || x.is_nan() {
            return x;
        }
        if self.m == 23 {
            return f64::from(x as f32);
        }
        let e = exponent(x);
        // Every target spacing here is a normal binary64 value.
        let gap = pow2(e.max(self.emin) - self.m);
        let y = (x / gap).round_ties_even() * gap;
        if y.abs() > self.max {
            if self.clamp { self.max } else { f64::INFINITY }.copysign(x)
        } else {
            y
        }
    }
}
fn pow2(e: i32) -> f64 {
    f64::from_bits(((e + 1023) as u64) << 52)
}
fn exponent(x: f64) -> i32 {
    ((x.to_bits() >> 52) & 2047) as i32 - 1023
}

#[unsafe(no_mangle)]
pub extern "C" fn quantize(code: u32, x: f64) -> f64 {
    Format::from(code).round(x)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ties_even_gradual_and_overflow() {
        assert_eq!(quantize(201, 1.25), 1.);
        assert_eq!(quantize(201, 1.75), 2.);
        assert_eq!(quantize(201, -100.), -6.);
        assert_eq!(quantize(403, 1. / 1024.), 0.);
        assert_eq!(quantize(403, 3. / 1024.), 1. / 256.);
        assert_eq!(quantize(510, 65519.), 65504.);
        assert_eq!(quantize(510, 65520.), f64::INFINITY);
        assert!(quantize(807, -1e-45).is_sign_negative());
        assert_eq!(quantize(807, 1. + 1. / 256.), 1.);
        assert_eq!(quantize(823, 16777217.), 16777216.);
        assert_eq!(quantize(1152, 16777217.), 16777217.);
    }
}
