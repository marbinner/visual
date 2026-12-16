# Gaussian features and comparison

## Hermite series

For Z standard normal, hₖ = Heₖ/√(k!) uses the probabilists’ convention. Projection needs the Gaussian inner product. Simpson integration runs over symmetric pairs between −12 and 12, splitting at zero for the sign function. The tail error plot uses the independently integrated second moment minus the sum of retained coefficient squares. This includes energy in degrees above 32. The displayed numerical floor is 10⁻¹³ of the second moment. The separate Monte Carlo estimate can miss rare but important events.

## Matching a Gaussian feature

The [dual activation identity](https://arxiv.org/abs/1602.05897) expresses the expected product of two features as a power series in their input correlation c. Centering removes the constant term. Replacing the nonlinear residual by an independent normal with the same variance matches marginal mean, variance and input covariance. For distinct features it loses ∑ₖ≥₂ aₖ² cᵏ. The labels “nonlinear” and “Gaussian” refer to the feature pair in the scatterplot.

Even at c = 1 the two surrogate residuals are independent. The true features coincide then. The circle of ideas around [universality for random features](https://arxiv.org/abs/2009.07669) concerns specific high-dimensional models, losses, regularity conditions and scaling. Two matched moments alone cannot establish universality.

## Random weights

Read the [finite-sample Wishart sampler](../dimensions/README.md) for the calculation of squared gains. For the positive singular values, change variables from λ to s = √λ with density 2s p(s²). A d by n matrix in this experiment has n ≥ d. Its d gains refer to vectors perpendicular to its null space. The near-zero edge at n = d illustrates why unit expected squared gain does not ensure good conditioning.

## Input noise

This scene is an exact linear case of [noise regularization](https://pages.cs.wisc.edu/~yliang/cs760_fall18/Bishop_Noise.pdf). The training plot uses the actual residual sum of squares of a fixed sample with unit inputs. The experiment on the right uses the distribution of the sufficient statistic, ȳ ∼ N(1, σ²/n), to simulate as many as 32,768 independent fits. The repeated-sampling risk omits independent test-label noise. Adding it would shift every risk by σ².

## Gaussian comparison

For independent standard normals the expected maximum equals the integral of x d φ(x) Φ(x)ᵈ⁻¹ over the real line, with d denoting the dimension. Simpson integration on [−9, 9] agrees with the exact two-variable answer 1/√π. The simulation stores each row maximum and common shift once, then reuses them as ρ changes. The standard error uses the unbiased sample variance divided by the number of trials.

For a proof beyond this equicorrelated family see [Vershynin, High-Dimensional Probability, Gaussian comparison](https://www.math.uci.edu/~rvershyn/papers/HDP-book/HDP-2.pdf). For the log-sum-exp approximation with β positive the derivative of its expectation along this path is −(β/2) E[1−∑ᵢpᵢ²], where pᵢ are the softmax weights. Equal variances eliminate the diagonal Hessian terms. The approximation differs from the maximum by at most log(d)/β.
