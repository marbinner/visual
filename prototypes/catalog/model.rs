// Small stand-in for a probability family. Both markers are on a Brownian path.
#[unsafe(no_mangle)]
pub extern "C" fn correlation(s: f64, t: f64) -> f64 {
    if s > 0.0 && t > 0.0 && s.is_finite() && t.is_finite() {
        (s.min(t) / s.max(t)).sqrt()
    } else {
        f64::NAN
    }
}
