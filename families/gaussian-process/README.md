# Gaussian processes

[Open the explorer](https://marbinner.github.io/visual/#/gaussian-process). Drag one gold observation vertically. The mean and the function draws move together, but the covariance map stays fixed. Drag the same point horizontally. The region of low uncertainty follows the observation.

The model uses a zero-mean prior on 257 times `i / 256` over [0, 1]. Choose up to 32 observations and 32 function draws. The two panels share a seed, the observation list and the selected times `s` and `t`. Click **Clear** to inspect the prior.

## What the plot shows

- The white curve is the posterior mean. The colored curves are individual conditional draws. At each time the shaded band extends 1.96 posterior standard deviations above and below the mean. This gives pointwise 95% coverage for the latent function. A whole path can leave the band.
- The second panel shows the latent covariance `C(s,t)`. The diagonal gives the variance at each time. Color and height use the largest diagonal entry as a common scale. The numerical readout uses the full matrix. The 3D view uses a 64 × 64 mesh that can drop to 32 × 32 cells during motion.
- The noise slider controls the standard deviation of independent Gaussian measurement errors. The point coordinates are time indices 1 through 256 and values from −2.50 to 2.50. Keeping time zero free lets both kernels use the same observations, including the Brownian prior with its deterministic starting point.
- Shared links encode observations as `site:hundredths` in increasing time order. For example, `64:50,256:-25` sets observations at (0.25, 0.5) and (1, −0.25). The [codec](web/observations.ts) rejects duplicates, oversized lists and out-of-range values.

## Conditioning

For observation sites `X`, values `y` and noise standard deviation `σ`, [condition.rs](src/condition.rs) uses the Cholesky solves in [Gaussian Processes for Machine Learning, Algorithm 2.1](https://gaussianprocess.org/gpml/chapters/RW2.pdf#page=13). Here `K` is the prior covariance on the full grid and `K[:,X]` selects the observed columns.

```text
A = K[X,X] + σ² I = L Lᵀ
V = solve(L, K[X,:])
W = solve(Lᵀ, V)ᵀ
mean = W y
C = K − Vᵀ V
```

The solver computes in `f64` and exposes `f32` views to the renderer. It solves triangular systems and keeps the weights `W`. To draw from the posterior, take a prior sample `g` and independent simulated measurement noise `e`, then calculate `g − W (g[X] + e) + mean`. The first two terms have covariance `C` and can be reused when just `y` changes. Omitting `e` would underestimate uncertainty around noisy measurements.

Closely spaced observations with zero noise can be numerically singular. The solver checks each Cholesky pivot, the conditional variance of each site given all others, and the variance of the prediction. If needed it retries with `10⁻⁹` and then `10⁻⁷` extra diagonal variance. The panel reports any added variance. Extreme, conflicting observations can also produce large excursions even when the solve is well conditioned. Try a shorter length scale or more noise.

## Sampling the prior

**Brownian motion** uses `k(s,t) = min(s,t)` and the [same seeded increments](../../crates/sampling/src/lib.rs) as the walks family. [One noiseless observation](https://marbinner.github.io/visual/#/gaussian-process?v=1&kernel=brownian&noise=0&obs=256%3A0&s=64&t=192) at time 1 with value `b` gives a bridge. A prior path `g(t)` becomes `g(t) + t (b − g(1))` with mean `tb` and covariance `min(s,t) − st`. The [Wasm test](../../tests/gp-model.test.mjs) compares the actual paths across the two independently compiled families.

**Squared exponential** uses `k(s,t) = exp(−(s − t)² / (2ℓ²))`. On the uniform grid, let `h = (256ℓ)⁻²`. Then `K[i,j] = exp(−hi²/2) exp(hij) exp(−hj²/2)`. The middle matrix is Vandermonde with nodes `exp(hi)`. In the determinant for the leading `j + 1` rows and columns, replace row `j` by row `i ≥ j`. Dividing by the geometric mean of the two consecutive leading principal determinants gives the lower triangular entry

```text
P₀ = 1
Pᵢ = product over r = 1…i of (1 − exp(−hr))
L[i,j] = K[i,j] Pᵢ / (Pᵢ₋ⱼ sqrt(Pⱼ))
```

The products can underflow. [prior.rs](src/prior.rs) instead uses `L[i,0] = K[i,0]` and the diagonal recurrence `L[i,j] = L[i−1,j−1] (1 − exp(−hi)) / sqrt(1 − exp(−hj))`. It needs quadratic work and only a linear number of exponentials. A test reconstructs the kernel over the entire grid for five length scales.

The sampler keeps the independent normals when only the length scale changes. In each row of the factor it skips leading and trailing weights at most `f64::EPSILON / 257`. The sum of their magnitudes is at most one `f64::EPSILON`. A separate test compares these draws with the dense matrix product.

## What each edit recomputes

| Edit | Work |
| --- | --- |
| Camera, time markers, selection, band visibility | Repaint the changed annotations or projection. No solve or path upload. |
| Observation value | Recalculate the mean and translate the cached residual paths. |
| Seed or draw count | Sample new prior paths and conditional residuals using the same weights. |
| Observation time or noise | Rebuild the small factor, covariance, weights and residuals. Reuse the prior draws. |
| Kernel or active length scale | Rebuild the prior and its dependent quantities. |

Run `cargo test -p gaussian-process` for numerical tests. After building, `npm run benchmark -- --scene gaussian-process --renderer canvas` measures length-scale changes, target edits and camera motion separately.
