# Floating-point arithmetic

[Open the 17 experiments](https://marbinner.github.io/visual/#/catalog?course=floating-point). Start with this question. **If I move a number just a little, does the computer notice?**

Click the plot to focus it. Press `[` and `]` to change formats. Use `,` and `.` for neighboring values or steps, `e` to try and undo a comparison, `f` to read the equations, and `{` and `}` for adjacent lessons. **Challenge** gives feedback on a prediction. **Share** saves the current settings in a URL.

## 1. Build 1.375, then try one tenth

[Start with FP8 E4M3](https://marbinner.github.io/visual/#/floating-point). The initial pattern is `0 0111 011`. The sign is positive. The biased exponent 7 selects scale $2^{7-7}=1$. Add the implicit leading 1 to the fraction $0/2+1/4+1/8$. You get $1.375$. Flip the last bit, then put it back. Can you double the number by editing the blue field alone?

[Switch to FP64 and enter 0.1](https://marbinner.github.io/visual/#/floating-point?dtype=fp64&value=0.1). Open **Exact reading**. The fraction for the stored value is $3602879701896397/36028797018963968$. Subtract $1/10$ and a positive $1/180143985094819840$ remains. Every finite binary float is an integer times a power of two. A reduced denominator containing a factor of five, like 10, cannot fit exactly.

Small decimals can be typed directly, including scientific notation. **Next**, **Previous** and bit edits use a tagged raw word such as `fp64:0x3FB999999999999A` whenever the exact stored value needs more than 19 significant decimal digits. This keeps the selected number exact when you switch formats. The bit editor also accepts `Infinity`, `-Infinity` and `NaN`. In FP16, try **Max**, then **Next**. Flip a fraction bit to turn infinity into NaN.

## 2. Compare precision and range

[Compare one input across formats](https://marbinner.github.io/visual/#/float-formats). Try 1.001 and 65536. With a fixed number of bits, spending more on the exponent leaves fewer for the fraction. The step above 1 measures precision. The smallest positive and largest finite values measure reach.

| Format | Exponent bits | Fraction bits | Step above 1 | Smallest positive | Largest finite |
|---|---:|---:|---:|---:|---:|
| FP4 E2M1 | 2 | 1 | 2⁻¹ | 2⁻¹ | 6 |
| FP6 E2M3 | 2 | 3 | 2⁻³ | 2⁻³ | 7.5 |
| FP6 E3M2 | 3 | 2 | 2⁻² | 2⁻⁴ | 28 |
| FP8 E4M3 | 4 | 3 | 2⁻³ | 2⁻⁹ | 448 |
| FP8 E5M2 | 5 | 2 | 2⁻² | 2⁻¹⁶ | 57,344 |
| FP16, binary16 | 5 | 10 | 2⁻¹⁰ | 2⁻²⁴ | 65,504 |
| BF16, bfloat16 | 8 | 7 | 2⁻⁷ | 2⁻¹³³ | ≈ 3.38953 × 10³⁸ |
| FP32, binary32 | 8 | 23 | 2⁻²³ | 2⁻¹⁴⁹ | ≈ 3.40282 × 10³⁸ |
| FP64, binary64 | 11 | 52 | 2⁻⁵² | 2⁻¹⁰⁷⁴ | ≈ 1.79769 × 10³⁰⁸ |

The small formats follow the [OCP MX specification, sections 5.3 and 5.4](https://www.opencompute.org/documents/ocp-microscaling-formats-mx-v1-0-spec-final-pdf/). E2M1 and both six-bit formats are finite-only. E4M3 reserves one magnitude for NaN. E5M2 has infinities and NaNs. The bit editor offers FP8 saturation and overflow policies. The other experiments saturate formats through eight bits. Finite-only formats have no encoding for an invalid operation such as zero divided by zero.

[Compare ranges on a log scale](https://marbinner.github.io/visual/#/float-range). The table assumes gradual underflow. Hardware and conversion policies can change the effective minimum. For example, [Google documents flushing BF16 subnormals on Cloud TPU](https://docs.cloud.google.com/tpu/docs/bfloat16). Compare both policies in [the underflow lab](https://marbinner.github.io/visual/#/float-tiny?dtype=bf16).

## 3. Count the gaps

[Start with the entire FP4 number line](https://marbinner.github.io/visual/#/float-density). Sixteen patterns yield fifteen distinct finite values because the two signed zeros share a position. The bar above each interval counts points. Select a bar and press **Zoom ×16** to make that interval fill the plot.

[Count FP32 values from 0 to 1](https://marbinner.github.io/visual/#/float-density?dtype=fp32&tile=0&bandwidth=0&column=0). There are $127\cdot 2^{23}$ values including 0 and excluding 1. Between 1 and 2 there are only $2^{23}$. In a normal band beginning at $2^k$ there are $2^m$ possible fractions spread across width $2^k$, so the spacing is $2^{k-m}$. The top band can lose codes to special values.

Open [the FP32 microscope at 16,777,216](https://marbinner.github.io/visual/#/float-spacing?dtype=fp32&power=24&offset=1). Why does the integer on the left fit while the next one on the right does not? Check the [Oracle numerical guide on spacing, ULPs and gradual underflow](https://docs.oracle.com/cd/E19957-01/806-3568/ncg_math.html).

[Round a midpoint](https://marbinner.github.io/visual/#/float-rounding). Try 0.5 and 1.5 steps above a power of two. Both round toward the adjacent result whose last bit is zero. A nonzero sticky bit means there is still information beyond the displayed guard and round bits.

## 4. Find the first source of error

1. [Add 0.1 to 0.2 in binary64](https://marbinner.github.io/visual/#/float-arithmetic?dtype=fp64&left=0.1&right=0.2&phase=3). Which part of the error came from storing the inputs? Switch to division and try 1/3. The views show the mathematical stages a correctly rounded operation must account for. Physical circuits can use different algorithms.
2. [Subtract two nearby numbers](https://marbinner.github.io/visual/#/float-cancellation). Look for a nonzero input difference, an exact subtraction and a relative error of 100% in the same example.
3. [Fuse a product and addition](https://marbinner.github.io/visual/#/float-fma). The product $1.125\times0.875$ is $63/64$. Rounding it to E4M3 gives 1. Subtracting 1 before that rounding keeps $-1/64$. Compare the [NVIDIA floating-point guide](https://docs.nvidia.com/cuda/floating-point/index.html).
4. [Change parentheses](https://marbinner.github.io/visual/#/float-order). Then [add 4096 ones](https://marbinner.github.io/visual/#/float-sum?step=4096). Compare a serial sum with a balanced tree, compensation and an FP32 accumulator.
5. [Separate inherited and local errors](https://marbinner.github.io/visual/#/float-propagation). The ideal iteration is $x_{j+1}=ax_j+b$. If a stored step introduces error $r_{j+1}$, the total error satisfies $e_{j+1}=ae_j+r_{j+1}$. The effect of one earlier error depends on both the size and sign of the gain.

## 5. Follow a number through training

* [Dot product](https://marbinner.github.io/visual/#/float-dot). Predict the effect of widening the accumulator. Press **Tiny inputs**. What happens to terms that were already converted to zero?
* [Block scaling](https://marbinner.github.io/visual/#/float-blocks). Change the outlier and watch weight 11. The examples use a shared power of two, MX-style groups of 32, or an NVFP4-style hierarchy with an E4M3 scale per 16 and one global multiplier. The last recipe uses idealized scale arithmetic. Compare the [cuDNN block quantization recipes](https://docs.nvidia.com/cudnn/latest/operations/BlockScaling/batch_invariant_mx_quantize) for the actual sequence of rounding operations.
* [Loss scaling](https://marbinner.github.io/visual/#/float-gradients). Try preserving all 34 gradients with just one scale. This isolates one conversion, followed by wide unscaling. The [mixed precision training guide](https://docs.nvidia.com/deeplearning/performance/mixed-precision-training/index.html) explains how overflow detection fits into training.
* [Weight updates](https://marbinner.github.io/visual/#/float-updates). Subtract $2^{-10}$ from 1.5 repeatedly. The BF16 spacing here is $2^{-7}$. Stochastic rounding takes a full downward step with probability $1/8$ on the first update. Compare a single run with 128 runs averaged, then inspect the copy derived from the FP32 master.

## Implementation and checks

The [exact arithmetic](web/exact.ts) uses signed rational numbers with BigInt, so a typed decimal is never pre-rounded through the host float. [Encoding](web/formats.ts) uses the quotient, remainder and retained parity. [Density](web/density.ts) counts ordered codes with integer endpoints and merges signed zeros. The [recurrence](web/recurrence.ts) keeps both the ideal and stored trajectories as fractions.

The [Rust/Wasm model](src/lib.rs) and [cached paths](src/history.rs) handle the longer experiments. They model explicit rounding boundaries with binary64 working arithmetic. The dot product uses small dyadic factors and an exact binary64 reference. The tenths sum compares to the prefix length divided by ten in binary64. These training experiments illustrate individual numerical effects. They do not claim bitwise agreement with a particular accelerator.

Run `cargo test -p floating`, `npm run build` and `node --test tests/floating.test.mjs`. The tests include round trips, midpoint choices, exceptional values, native single and double arithmetic, density counts, error decomposition, teaching examples and browser interactions.
