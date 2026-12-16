# Kernel eigenfunctions

Each path lives on a uniform grid of 49 points in [0,1]. For every kernel, the model diagonalizes the grid covariance with orthogonal Jacobi rotations. A mode in the visualization is a discrete unit eigenvector scaled by the square root of its eigenvalue. This is a finite-grid version of the [eigenfunction expansion](https://gaussianprocess.org/gpml/chapters/RW4.pdf#page=18). The modes and eigenvalues refer to the same unweighted grid.

The dashed full draw and the gold truncation share all their normal coefficients. Orthogonality gives the [mean-square truncation error](https://jmlr.csail.mit.edu/papers/volume22/20-1260/20-1260.pdf#page=13) by summing omitted eigenvalues. Divide by 49 to compare that expectation with the average squared difference for a particular sample.

The numerical rank omits components whose eigenvalues are at most roundoff scale relative to the diagonal and grid size. Singular kernels require no diagonal jitter. The centered linear kernel with an intercept has rank two. The periodic kernel of period ½ has only 24 distinct grid phases. Eigenvectors inside a repeated eigenspace are not unique and can rotate when the kernel changes. The total covariance is invariant under that rotation.

The RBF, exponential, Matérn, periodic and linear-with-intercept covariance matrices are invariant under reversing both grid axes. The solver uses an orthonormal change of basis into even and odd parts, diagonalizes each block separately, then merges the sorted modes. The Brownian kernel uses the full matrix since it depends on absolute time. The Rust tests reconstruct each covariance after the decomposition.
