# Tensor practice

[Open the trainer](https://marbinner.github.io/visual/#/tensors). Each exercise draws small integer tensors. The highlighted output is a question. Solid input cells belong to the current summand, while outlines mark other contributors in view. Coordinates start at zero.

Use **Operation** to choose what to compute and **Exercise** to choose what to predict. Read the prompt below the grids, type your answer and press Enter. If you get stuck, select **Hint**. Click a formula or press **f** on the plot for an explanation of the operation. While you practice finding the summed labels, this shows the general rule until you answer correctly or reveal the solution. After checking, step through the sum again to match each highlighted product to its input cells. Press **p** to see the value range and shuffle options.

## Reading a contraction

In `ijk,kl->ijl`, choose one output entry, for example Y[1, 0, 0]. The indices i, j and l are now fixed. For each possible k take A[1, 0, k] times B[k, 0], then sum the products. If k has length three, the result contains three terms. Increasing the length of i increases the number of outputs while preserving the number of terms per output.

- [Fill the output](https://marbinner.github.io/visual/#/tensors?task=fill) keeps other entries hidden while you complete a whole tensor. Press Enter after a correct answer to advance to the next empty cell. Revealed cells count as filled and are tracked separately from the cells you solved.
- [Double contraction](https://marbinner.github.io/visual/#/tensors?operation=double&task=explore) sums over two labels. Step through the terms to see the last summed index move fastest.
- [Batched multiplication](https://marbinner.github.io/visual/#/tensors?operation=batch&task=axes) keeps the shared batch label. Use the output to decide what to sum.
- [Trace](https://marbinner.github.io/visual/#/tensors?operation=trace) and [diagonal](https://marbinner.github.io/visual/#/tensors?operation=diagonal) have identical input labels. The output decides whether the diagonal is added up.
- [Write einsum](https://marbinner.github.io/visual/#/tensors?operation=scores&task=notation) asks for the indices of an operation. A consistent renaming of all labels is accepted.
- [Mixed practice](https://marbinner.github.io/visual/#/tensors?task=mixed&shuffle=true&values=signed) draws new problems across operations and question types. Choose a fixed operation to focus on just one skill.

Use **i** on the plot to focus the answer, Enter to check and Escape to return. **[** and **]** change output entry. **,** and **.** step through the sum. **n** draws the next exercise. The usual count prefixes apply to the entry and term shortcuts.

The first-try score counts one attempt per answered prompt. An incorrect answer or showing the solution breaks a streak. Using a hint makes the attempt assisted. Malformed input can be corrected without penalty. Scores stay in local browser storage when available. Share includes the problem, seed and selection. It omits scores, typed answers and solution visibility.

## Gradient practice

Choose **Find a gradient** in any preset or custom contraction. [Start with a matrix product](https://marbinner.github.io/visual/#/tensors?operation=matmul&task=gradient&wrt=1). The first formula shows the original operation. The second formula gives the chain rule for one input number. The grids show the factors for the reverse sum. Press `b` with the plot focused to cycle through the inputs and back to the forward question. **Learn** opens a related lesson.

For $Y=AB$ and incoming gradient $G=\partial L/\partial Y$, fixing $B_{kj}$ leaves $\sum_i A_{ik}G_{ij}$. Choose **∇B**. The two columns in the grids give exactly those pairs. At the default seed 42, the highlighted cell ∇B[1,1] is $4\cdot2+3\cdot4+3\cdot3=29$. No value of B is needed because each forward product is linear in that factor.

Use **G · all ones** to differentiate the sum of all outputs, or **G · first only** for just the first output. **G · sampled** draws entries from the selected value range and corresponds to the loss $\sum_q G_qY_q$ for a fixed G. Keeping the same seed keeps the same forward inputs. The [autodiff guide](../autodiff/README.md) explains the shape of a gradient and how to get it with a reverse pass.

Try [a diagonal](https://marbinner.github.io/visual/#/tensors?operation=trace&task=gradient&incoming=ones&cell=1). Which input entries can possibly change the trace? Next, take [a three-factor product](https://marbinner.github.io/visual/#/tensors?operation=bilinear&task=gradient&wrt=1&incoming=ones) and look for the outer product of the two remaining vectors.

## Custom expressions

Select **Customize expression** to start with the current shapes. Use **Apply** to send the new expression to the grids, then **Edit expression** to adjust it again.

The editor supports a bounded subset of [NumPy’s explicit einsum notation](https://numpy.org/doc/stable/reference/generated/numpy.einsum.html). Enter lowercase letters and one explicit arrow. Use an empty right-hand side for a scalar, such as `i,i->`. Repeating a label within one operand takes a diagonal. A label can appear in several operands and remain in the output. Each label has a single shared length. Choose 1 to 4 for each dimension. The editor allows one to three inputs of ranks 1 to 4, up to six distinct labels and outputs of rank 0 to 4. Ellipses and implicit broadcasting are outside this practice subset.

The camera shows a two-axis slice of higher-rank arrays. It prioritizes axes in the sum, labeling any fixed coordinate with its value. The output selectors and term controls expose every contributing slice.

## Implementation

The Rust model computes every output and emits an ordered list of exact input offsets for the selected entry. The grid, worked calculation and highlighting all use these offsets. A validated assignment has at most 4⁶ combinations and three factors of magnitude at most 4. All partial products and sums are integers of magnitude at most 262,144, exactly representable in the shared f32 buffer.

For an input gradient, Rust draws the forward operands in their original order, replaces the chosen operand with G and swaps their layouts. Each forward assignment now scatters its contribution to the original input address. A repeat within one operand can leave cells off the diagonal untouched. The sum over no contributions is zero. This computation never divides by an input value, so binary inputs work even at zero.

[The tests](../../tests/tensors.test.mjs) evaluate the expressions independently by binding free indices first, then the reduced indices. They compare every result and the provenance of every term in the selected cell. A selection change costs a single bounded evaluation. Camera movement reuses the result, and the page renders only on demand.
