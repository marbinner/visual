# Dependence and conditioning

All five lessons reuse triples of independent standard Gaussian draws. For the same seed each coordinate keeps its sample index. A conditional sample reuses the independent innovation at the fixed value of X. A finite-width strip of points would introduce a bias that depends on the strip width.

The precision scene uses X = aZ + pU and Y = bZ + qV, with p² = 1 − a², q² = 1 − b², and corr(U,V) = r. The variable Z is independent of (U,V). All three variables have unit variance. Thus corr(X,Y) = ab + pqr. This construction stays positive definite throughout the control ranges. Selecting **Control for Z** plots U and V.

The matrix is ordered X, Y, Z. The graph labels show pairwise correlations after controlling for the remaining variable. They come from the same precision matrix displayed above the graph. The Rust tests check the matrix inverse at both positive and negative correlations. For the Gaussian connection between missing edges and zero precision entries, see [Brillinger, Graphical models for time series](https://www.stat.berkeley.edu/~brill/Papers/graphmodels.pdf#page=10).

In the independence scene, the sign of a third independent normal supplies a fair sign. Its absolute value selects the shared-magnitude component at the desired probability. This keeps the signed correlation zero for every mixture weight.
