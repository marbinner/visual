//! Orthogonal projection in L² of standard Gaussian measure.
//! The recurrence uses the normalized probabilists' Hermite polynomials.
pub const DEGREE: usize = 32;

pub fn activation(kind: u32, x: f64) -> f64 {
    match kind {
        1 => x.signum(),
        2 => x.sin(),
        3 => x * x,
        4 => x.tanh(),
        _ => x.max(0.),
    }
}

pub fn polynomial(x: f64, basis: &mut [f64; DEGREE + 1]) {
    basis[0] = 1.;
    basis[1] = x;
    for k in 1..DEGREE {
        let order = k as f64;
        basis[k + 1] = (x * basis[k] - order.sqrt() * basis[k - 1]) / (order + 1.).sqrt();
    }
}

/// Integrate symmetric pairs so the sign discontinuity is an endpoint.
/// The extra slot contains E[φ²] for the Parseval denominator.
fn coefficients(kind: u32, scale: f64) -> [f64; DEGREE + 2] {
    let mut basis = [0.; DEGREE + 1];
    let mut result = [0.; DEGREE + 2];
    let m = 3072;
    let h = 12. / f64::from(m);
    for i in 0..=m {
        let x = f64::from(i) * h;
        polynomial(x, &mut basis);
        let plus = activation(kind, scale * x);
        let minus = activation(kind, -scale * x);
        let factor = if i == 0 || i == m {
            1.
        } else if i % 2 == 1 {
            4.
        } else {
            2.
        };
        let weight = factor * h / 3. * normal::pdf(x);
        for (j, p) in basis.iter().enumerate() {
            let f = if j % 2 == 0 {
                plus + minus
            } else {
                plus - minus
            };
            result[j] += weight * p * f;
        }
        result[DEGREE + 1] += weight * (plus * plus + minus * minus);
    }
    result
}

#[unsafe(no_mangle)]
pub extern "C" fn expansion(kind: u32, scale: f64) -> *const f32 {
    let coeff = coefficients(kind, scale);
    // Subtract energies before converting to f32. Smooth activations can
    // have a significant tail well below the relative precision of f32.
    normal::output(2 * DEGREE + 3, |out| {
        let (weights, errors) = out.split_at_mut(DEGREE + 2);
        weights.copy_from_slice(&coeff.map(|v| v as f32));
        let total = coeff[DEGREE + 1];
        let mut remaining = total;
        for (i, error) in errors.iter_mut().enumerate() {
            remaining -= coeff[i] * coeff[i];
            *error = if remaining < 1e-13 * total {
                0.
            } else {
                remaining as f32
            };
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::PI;
    #[test]
    fn known_low_order_terms() {
        let relu = coefficients(0, 1.);
        assert!((relu[0] - normal::PEAK).abs() < 1e-10);
        assert!((relu[1] - 0.5).abs() < 1e-11);
        let sign = coefficients(1, 1.);
        assert!((sign[1] - (2. / PI).sqrt()).abs() < 1e-10);
        assert_eq!(sign[0], 0.);
        let square = coefficients(3, 1.);
        assert!((square[2] - 2_f64.sqrt()).abs() < 1e-12);
        assert!(square[3..=DEGREE].iter().all(|x| x.abs() < 1e-11));
    }
    #[test]
    fn parseval_bound() {
        for kind in 0..=4 {
            for scale in [0.25, 1., 3.] {
                let v = coefficients(kind, scale);
                let sum: f64 = v[..=DEGREE].iter().map(|x| x * x).sum();
                assert!(sum <= v[DEGREE + 1] + 1e-9);
            }
        }
    }
}
