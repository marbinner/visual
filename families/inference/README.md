# Gaussian inference

The fitting scene starts with independent N(0,1) observations. A fixed first observation of 6 is an optional diagnostic perturbation. The left panel traces contours of constant log likelihood loss from the MLE by solving for the allowed mean at each positive standard deviation. The normal quantile plot uses plotting positions (i − ½)/n.

For repeated samples, the [Gaussian independence of sample mean and sample variance](https://online.stat.psu.edu/stat414/Lesson26) allows direct sampling with one normal draw and one chi-square draw per replicate. The variance estimate here has denominator n−1. In the coverage scene all three methods share those draws, so switching methods also pairs up the interval centers.

The two-sided Student probability uses the substitution t = √ν tan θ. Integration by parts gives a recurrence for the integral of cos⁽ᵛ⁻¹⁾ θ. Inverting that probability gives the critical value. The tests compare against tabulated cutoffs and repeated-sample coverage. The running fraction uses all observations at each plotted replicate count, with a logarithmic horizontal axis.

The mean update assumes known measurement variance and an independent conjugate normal prior. The regression scene uses [the Gaussian linear model in weight space](https://gaussianprocess.org/gpml/chapters/RW2.pdf) with an isotropic prior on intercept and slope. Its two-dimensional update returns the posterior mean and a lower triangular square root of the posterior covariance. This maps the same normal draws into both panels. Uncertainty about a future response includes observation noise in addition to latent uncertainty.
