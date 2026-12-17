# Understanding tensors and autodiff

[Open the course](https://marbinner.github.io/visual/#/catalog?course=tensors-and-autodiff) or [jump into the network](https://marbinner.github.io/visual/#/tensor-network). A useful first goal is to explain why one trainable number can receive feedback from several examples, and how all of those contributions end up in one cell.

## One question to carry through the course

**If I change this one number, which other numbers can change?**

First trace a value into the result. Then turn the arrows around and count how many times the original value was read. Each use sends a contribution back. The gradient collects them in the original input shape.

With the plot focused, press `e` to try a guided comparison, then `e` again to restore the earlier settings. Press `f` for a reading of each equation. Use `{` and `}` to move between lessons. `?` lists the controls for this scene. **Challenge** records completed lessons on this device. **Share** copies a link to the experiment and settings.

## 1. Follow one index

[Inside a tensor](https://marbinner.github.io/visual/#/tensor-axes) shows three examples, each with three tokens and four features. In a network these could be vectors describing words in context. Here every stored number is its own address, so you can see where it came from. Select one cell, then **Token**, then **Sequence**. Switch to 3D with `v`. Predict which numbers will stay together before you turn the stack.

| Object | Indices | Shape | One entry means |
| --- | --- | --- | --- |
| Token features | `X[b,t,d]` | $B\times T\times D$ | Feature $d$ of token $t$ in example $b$ |
| Shared weights | `W[d,h]` | $D\times H$ | Connection from input feature $d$ to output feature $h$ |
| Scores | `Y[b,t,h]` | $B\times T\times H$ | One output feature for that token |
| Feedback | `G[b,t,h]` | $B\times T\times H$ | Change in the loss per unit change in that score |

Shape tells you how many numbers fit along each axis. It cannot tell you what the axes mean. [Reshape and transpose](https://marbinner.github.io/visual/#/tensor-layout) both turn a $2\times3$ example into $3\times2$. Select the same output address in both and see which input supplies it.

## 2. Decide which pairs survive

Start with [three products](https://marbinner.github.io/visual/#/tensor-products) of $a=(2,-1,3)$ and $b=(1,4,-2)$. Choose a product before reading the consequence.

| You want | Keep | Result |
| --- | --- | --- |
| Every pair | Both indices | The outer product has nine entries $a_i b_j$ |
| Matching pairs | One shared index | The Hadamard product is $(2,-4,-6)$ |
| A scalar score | No free indices | The dot product adds those three values and gives $-8$ |

[The tensor product of two matrices](https://marbinner.github.io/visual/#/tensor-kronecker) keeps four indices. Each individual coefficient is $A_{ij}B_{kl}$. The Kronecker layout groups $(i,k)$ into the row and $(j,l)$ into the column. Look for copies of B scaled by one entry of A.

For [explicit einsum](https://marbinner.github.io/visual/#/tensor-sums), use the same position everywhere a letter recurs. Keep the labels on the right of the arrow in that order. Sum over the distinct omitted labels. For example, `ii->i` selects a diagonal and `ii->` adds it. This rule also explains [matrix multiplication](https://marbinner.github.io/visual/#/tensor-matmul) and [batched contractions](https://marbinner.github.io/visual/#/tensor-contraction). Try each case in [the trainer](https://marbinner.github.io/visual/#/tensors?operation=batch&task=explore). The [NumPy einsum reference](https://numpy.org/doc/stable/reference/generated/numpy.einsum.html) is useful for translating these expressions to code.

## 3. See a derivative as a map

In [backpropagation step by step](https://marbinner.github.io/visual/#/tensor-backprop), choose **Cancel the paths**. A loss of $0.5$ coexists with a zero derivative. Step backward with `,` and forward with `.`. Which path sends $-1$ and which sends $+1$? A small gradient alone tells you little about the size of the loss.

For a map $Y=F(X)$ the derivative answers a question about two entries, one from each tensor. Look at [the four-index Jacobian](https://marbinner.github.io/visual/#/tensor-jacobian). A $2\times3$ input and $2\times2$ output give $2\times2\times2\times3$ possible pairs. Grouping output and input indices gives a $4\times6$ matrix. Each entry measures the local response of a particular output to a particular input.

* [Push a direction](https://marbinner.github.io/visual/#/tensor-jvp) to form $Jv$. This predicts the output change per unit step along $v$. Compare the prediction with the actual displacement as you halve the step.
* [Pull a measurement back](https://marbinner.github.io/visual/#/tensor-vjp) to form $J^\top u$. This tells how each input influences an output measurement weighted by $u$. Try collapsing one axis. A transpose still works when an inverse does not exist.

The connection is $u^\top(Jv)=(J^\top u)^\top v$. Both sides predict the same scalar response. The two passes compute it from different ends. Compare the diagrams with [JAX’s guide to forward and reverse mode](https://docs.jax.dev/en/latest/jacobian-vector-products.html) or [Baydin and colleagues’ autodiff survey](https://www.jmlr.org/papers/v18/17-468.html).

## 4. Derive one layer by hand

Use [a linear layer](https://marbinner.github.io/visual/#/tensor-linear) and focus on a single entry of W. For one batch of row vectors, let $Y=XW$ and let $G$ be the incoming gradient of a scalar loss $L$ with respect to Y. There is one term for each use of the selected number.

$$
Y_{bj}=\sum_i X_{bi}W_{ij}
\qquad
\frac{\partial L}{\partial W_{ij}}=\sum_b X_{bi}G_{bj}
\qquad
\frac{\partial L}{\partial X_{bi}}=\sum_j G_{bj}W_{ij}.
$$

Read the remaining free indices. The middle expression has shape $I\times J$ like W. It is $X^\top G$. The right expression has shape $B\times I$ like X. It is $GW^\top$. In the first table, adding tokens would give $\partial L/\partial W_{dh}=\sum_{b,t}X_{btd}G_{bth}$. The weight is shared over both examples and tokens.

[Practice this exact kind of gradient](https://marbinner.github.io/visual/#/tensors?operation=matmul&task=gradient&wrt=1) with new numbers. Pick a column from each grid and do the sum. Change **G** to **all ones**. Why does every output column of the gradient now look the same?

Use the same reasoning in four more places.

* [A batch of outer products](https://marbinner.github.io/visual/#/tensor-rank) adds one outer product per example. Try two identical input rows with opposite feedback. Both terms are nonzero, yet their sum has rank zero. Matrix rank counts independent directions. Tensor order counts axes.
* [Broadcasting](https://marbinner.github.io/visual/#/tensor-broadcast) reuses a bias across examples. Its gradient sums the incoming values across the broadcast axis.
* [An embedding lookup](https://marbinner.github.io/visual/#/tensor-embedding) can read a row twice or skip it entirely. Inspect what comes back to each row. The integer token IDs choose rows. The floating-point table is what receives gradients.
* [A sliding filter](https://marbinner.github.io/visual/#/tensor-convolution) shares weights across windows. Change the stride. The sum for a filter weight changes because the list of windows changes.

## 5. Watch a classifier learn

[Softmax](https://marbinner.github.io/visual/#/tensor-softmax) turns logits into class probabilities. With target $t$, the negative log probability has score gradient $p-e_t$. Make the scores equal. The target derivative is $-2/3$ and the other two are $1/3$ each. Add 1000 to every logit. Their differences survive, so the probabilities and the loss stay the same.

[Open the two-layer network](https://marbinner.github.io/visual/#/tensor-network). It takes four examples at once. The same 17 parameters serve all four. Press `t` to switch between neurons and tensors. Press `b` to see one case’s gradient and again for the mean. The single-case derivative seeds one individual loss with 1. The mean seeds all four with $1/4$.

Use the menu below the plot to keep the same experiment across views. Independent lesson links open that lesson’s defaults.

1. [Train on XOR](https://marbinner.github.io/visual/#/tensor-training). With seed 42, Tanh, initial scale 1 and learning rate 0.5, the first **4/4** is at step 47. Compare **End** at step 256. Mean cross-entropy falls from about 0.3643 to 0.0124 even though both endpoints classify all four examples correctly. These are training examples. The colored background shows the network’s predictions between them.
2. [Check a gradient](https://marbinner.github.io/visual/#/tensor-check). At the original step 0, $W_{00}$ is about 0.48313 and its gradient is 0.08907. The next value is approximately $0.48313-0.5(0.08907)=0.43860$. Compare the derivative with the slope estimated from two evaluations. Very small steps can lose precision in the subtraction.
3. [Inspect curvature](https://marbinner.github.io/visual/#/tensor-curvature). Select a column and read how every gradient changes as that parameter moves. A column is a Hessian–vector product with a coordinate direction. At a ReLU kink, the lab uses slope zero. The classical second derivative may be undefined there.

## 6. Read a transformer block one operation at a time

[Normalize one token](https://marbinner.github.io/visual/#/tensor-normalization) by subtracting the feature mean and dividing by the square root of the variance plus a small positive number. Collapse the variance. The normalized entries vanish, yet changing one input can still have a large effect. This experiment isolates normalization before the learned gain and bias in [Layer Normalization](https://arxiv.org/abs/1607.06450).

[Open attention](https://marbinner.github.io/visual/#/tensor-attention) at the middle query. The first two keys tie and the third still receives about 10.8% of the weight. Hide future tokens. The two remaining sources now contribute equally. The first output channel is $0.5(2)+0.5(0)=1$.

[Follow the gradient](https://marbinner.github.io/visual/#/tensor-attention-backward). For $L=O_{ic}$, raising a score redistributes weight. Its derivative $A_{ij}(V_{jc}-L)$ depends on the source’s difference from the current average. Match all values. The score derivatives vanish, while the derivatives of the values still sum to one. This is one head starting at Q, K and V. Temperature 1 gives the usual scaling in [Attention Is All You Need](https://arxiv.org/abs/1706.03762).

[Stack layers](https://marbinner.github.io/visual/#/tensor-depth) and track the gradient from right to left. In a linear stack with rotations and gain 0.75, its initial unit length falls to $0.75^{16}\approx0.0100$ after sixteen reverse steps. Try **Cancel the skip**. A residual path adds the identity to the local derivative. Its effect depends on the direction of the other path.

## 7. Separate the object from its coordinates

A tensor in neural network code is typically a multidimensional array. When axes describe vector spaces there can be additional structure. The same underlying multilinear measurement can have different component arrays in different bases. An axis that simply enumerates independent examples plays a different role.

[Compare a vector and a covector](https://marbinner.github.io/visual/#/tensor-basis). Doubling the length of a basis arrow halves the matching coordinate of a fixed vector. It doubles the coefficient of a fixed linear measurement. Their product is unchanged. This is the same transpose rule used in reverse mode.

[Give the measurement two vector inputs](https://marbinner.github.io/visual/#/tensor-form). If $u=Bu'$ and $v=Bv'$, then $u^\top Mv={u'}^\top(B^\top M B)v'$. Try a dot product, signed area, a product of two linear measurements and the second differential of a quadratic function. For each, ask what changes when you exchange the two vectors.

## Implementation notes

[The Rust evaluator](src/tape.rs) stores scalar entries, weighted products and their parent indices. [The graph builder](web/model.ts) maps tensor indices to those entries. After compilation the UI edits seeds in Wasm memory. Each evaluation runs one forward pass and one reverse pass. A dual component tracks directional derivatives through both, so the reverse result also supplies a Hessian–vector product. Dense Jacobian and Hessian diagrams request the additional columns they display.

The small examples use double precision and Canvas. They expose individual terms and derivatives, including zeros, repeated uses and shared weights. These diagrams are intended for study. The training loop uses full-batch gradient descent on four examples and caches the finite trajectory for scrubbing. The separate [practice model](../tensors/README.md) uses exact small integer contractions.

Run `npm run build`, then `node --test --test-concurrency=1 tests/autodiff*.test.mjs tests/tensors.test.mjs`. Tests compare forward and reverse products, verify gradient entries against direct perturbations, check the Hessian on smooth cases and exercise the controls in Chromium and Firefox. See [the authoring guide](../../CONTRIBUTING.md) for the browser prerequisites.
