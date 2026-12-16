# Gaussian networks at initialization

The [signal propagation equations](https://arxiv.org/abs/1611.01232) describe idealized random, fully connected layers before training. Each scene specifies its normalization. None of the experiments fits weights by gradient descent.

## Second moments

An outgoing preactivation conditioned on the previous layer has mean zero and variance g² times the mean squared activation plus the bias variance. The sampler uses this conditional distribution with independent weights across neurons and layers. It stores standardized draws for each layer. Varying g² reuses the seed. The second moment after the nonlinearity can differ from its variance. At equal input and output widths and zero bias, g² = 1 is [Xavier scaling](https://proceedings.mlr.press/v9/glorot10a) and g² = 2 is [He scaling for ReLU](https://arxiv.org/abs/1502.01852).

## Preactivation sums

Each standardized summand is a fair sign, a sparse sign (zero with probability 7/8, otherwise ±√8), or a standard normal. The sign sampler uses 64 bits at once. Gaussian sums are sampled from their exact law. The CDF gap is a finite-sample diagnostic at 361 fixed thresholds. It includes sampling error and does not measure the exact Kolmogorov distance.

## Network prior

The one-hidden-layer model has independent N(0,1) weights and a √(2/m) output factor. All finite outputs in a frame share a hidden layer and use independent Gaussian readouts. A [Gaussian process limit](https://arxiv.org/abs/1711.00165) follows at fixed grid size as width increases. The analytic kernel uses the ReLU feature product on a unit semicircle. The limiting draws use a separate random stream and a square root of the population kernel matrix. The angle control is in degrees and the equation uses radians.

## Correlations

At each layer, samples of correlated Gaussians are transformed by an activation and each feature vector is divided by its root mean square. A common independent Gaussian bias contributes a fraction b of the next variance. The finite-layer calculation uses the sample cosine, with a zero contribution for a feature vector that vanishes. The infinite-width result uses the ratio of population moments. The [dual activation](https://arxiv.org/abs/1602.05897) is an uncentered product normalized by the second moment.

## Local stability

The edge-of-chaos example normalizes every preactivation to population variance one. For the error function let u = 2β²/(1+2β²). Its normalized kernel is asin(uc)/asin(u). For sine the kernel is sinh(β²c)/sinh(β²). Including the bias, the correlation map is C(c) = b + (1−b)K(c). The plotted linearization has slope C′(1). An independent simulation of the squared derivative estimates this gain for comparison. The log plot clips gaps below 10⁻¹⁴ to its numerical floor. The classification refers to infinitesimal correlation perturbations at initialization.
