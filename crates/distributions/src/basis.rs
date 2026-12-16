//! Principal components of a small, dense covariance on a fixed grid.
//! Orthogonal Jacobi rotations also handle singular kernels without jitter.
pub struct Basis {
    /// Descending, with roundoff-size modes set to zero.
    pub values: Vec<f64>,
    /// One unit eigenvector per consecutive row.
    pub modes: Vec<f64>,
}

fn rotate(a: f64, b: f64, c: f64, s: f64) -> (f64, f64) {
    (c * a - s * b, s * a + c * b)
}

pub fn decompose(mut matrix: Vec<f64>, n: usize) -> Basis {
    assert_eq!(matrix.len(), n * n);
    let mut modes = vec![0.; n * n];
    let mut scale = 0_f64;
    for i in 0..n {
        modes[i * n + i] = 1.;
        scale = scale.max(matrix[i * n + i]);
    }
    let tol = scale * 1e-13;
    for _ in 0..35 {
        let mut done = true;
        for i in 0..n {
            for j in i + 1..n {
                let h = matrix[i * n + j];
                if h.abs() <= tol {
                    continue;
                }
                done = false;
                let u = matrix[i * n + i];
                let v = matrix[j * n + j];
                let tau = (v - u) / (2. * h);
                // |h| exceeds the relative tolerance. For these covariance
                // matrices that bounds |tau| far below the overflow threshold.
                let t = 1. / (tau + (1. + tau * tau).sqrt().copysign(tau));
                let c = 1. / (1. + t * t).sqrt();
                let s = t * c;
                matrix[i * n + i] = u - t * h;
                matrix[j * n + j] = v + t * h;
                matrix[i * n + j] = 0.;
                matrix[j * n + i] = 0.;
                for k in 0..n {
                    let (a, b) = rotate(modes[i * n + k], modes[j * n + k], c, s);
                    modes[i * n + k] = a;
                    modes[j * n + k] = b;
                    if k == i || k == j {
                        continue;
                    }
                    let (x, y) = rotate(matrix[i * n + k], matrix[j * n + k], c, s);
                    matrix[i * n + k] = x;
                    matrix[k * n + i] = x;
                    matrix[j * n + k] = y;
                    matrix[k * n + j] = y;
                }
            }
        }
        if done {
            break;
        }
    }
    let mut order: Vec<_> = (0..n).collect();
    order.sort_by(|i, j| matrix[*j * n + *j].total_cmp(&matrix[*i * n + *i]));
    let mut values = Vec::with_capacity(n);
    let mut vectors = Vec::with_capacity(n * n);
    for i in order {
        let row = &modes[i * n..(i + 1) * n];
        // Fix the sign at the first substantial coordinate for reproducible
        // comparisons of nearby kernels. Degenerate eigenspaces may still rotate.
        let sign = row.iter().find(|v| v.abs() > 1e-6).unwrap().signum();
        vectors.extend(row.iter().map(|v| sign * v));
        let value = matrix[i * n + i];
        assert!(value >= -tol * n as f64);
        values.push(if value < tol * n as f64 { 0. } else { value });
    }
    Basis {
        values,
        modes: vectors,
    }
}

/// K[i,j] = K[n-1-i,n-1-j] makes reflections commute with K.
/// Even and odd vectors therefore form independent blocks. Two half-size
/// eigensolves take about a quarter of the work of one full solve.
pub fn reflected(matrix: &[f64], n: usize) -> Basis {
    let mid = n / 2;
    let mut pairs = Vec::with_capacity(n);
    for parity in [1., -1.] {
        let m = mid + usize::from(n % 2 == 1 && parity > 0.);
        let mut block = vec![0.; m * m];
        for i in 0..m {
            for j in 0..m {
                let x = matrix[i * n + j];
                block[i * m + j] = if i == mid && j == mid {
                    x
                } else if i == mid || j == mid {
                    std::f64::consts::SQRT_2 * x
                } else {
                    x + parity * matrix[i * n + n - 1 - j]
                };
            }
        }
        let basis = decompose(block, m);
        for (lambda, half) in basis.values.into_iter().zip(basis.modes.chunks(m)) {
            let mut full = vec![0.; n];
            for i in 0..mid {
                full[i] = half[i] * std::f64::consts::FRAC_1_SQRT_2;
                full[n - 1 - i] = parity * full[i];
            }
            if m > mid {
                full[mid] = half[mid];
            }
            pairs.push((lambda, full));
        }
    }
    pairs.sort_by(|x, y| y.0.total_cmp(&x.0));
    let mut modes = Vec::with_capacity(n * n);
    let mut values = Vec::with_capacity(n);
    for (value, row) in pairs {
        values.push(value);
        modes.extend(row);
    }
    Basis { values, modes }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preserves_rank_and_orthogonality() {
        let b = decompose(vec![2., 2., 0., 2., 2., 0., 0., 0., 1.], 3);
        assert_eq!(b.values, [4., 1., 0.]);
        for (i, x) in b.modes.chunks(3).enumerate() {
            for (j, y) in b.modes.chunks(3).enumerate() {
                let inner: f64 = x.iter().zip(y).map(|(a, b)| a * b).sum();
                assert!((inner - f64::from(i == j)).abs() < 1e-13);
            }
        }
    }
}
