# Visual

[Browse the experiments](https://marbinner.github.io/visual/#/catalog) or open one directly. Every experiment runs in the browser. Share copies the parameters, seed, current step and active camera into a link.

## [Musical worlds](https://marbinner.github.io/visual/#/catalog?course=musical-worlds)

[Let Debussy pull particles into orbit](https://marbinner.github.io/visual/#/world-orbits?score=1778&step=160), [send Bach through a sphere](https://marbinner.github.io/visual/#/world-sphere?score=61&step=50) or [weave Joplin around a Möbius strip](https://marbinner.github.io/visual/#/world-ribbon?score=23&step=112). Press Space to play. Switch worlds below the plot to hear the same passage in a new geometry.

Choose from [21 public-domain MIDI editions](families/worlds/SCORES.md) or use **Open MIDI** for a file on your device. Your file stays in this tab. The [guide](families/worlds/README.md) explains the note mappings and how to compare each system with and without the music driving it.

## [Invented rules](https://marbinner.github.io/visual/#/catalog?course=invented-rules)

[Change one instruction in a growing pattern](https://marbinner.github.io/visual/#/ca-script), [flip one bit while a flower runs backward](https://marbinner.github.io/visual/#/ca-rewind) or [follow a loop of clocks](https://marbinner.github.io/visual/#/ca-choir?loops=true). Each experiment lets you edit the board, step through the update and inspect its equations.

The [field guide](families/automata/README.md#invented-rules) includes six experiments and a puzzle about why a branch survives when its trails last 18 ticks but dies out at 17 or 19.

## [Cellular automata and simulations](https://marbinner.github.io/visual/#/catalog?course=cellular-automata)

[Stamp a glider](https://marbinner.github.io/visual/#/ca-life), [edit a one-dimensional rule](https://marbinner.github.io/visual/#/ca-elementary), [grow spirals from noise](https://marbinner.github.io/visual/#/ca-cyclic?step=0), [split a chemical spot](https://marbinner.github.io/visual/#/ca-reaction?initial=1&feed=260&kill=610&step=0&zoom=2) or [steer a flock](https://marbinner.github.io/visual/#/ca-flock). Press Space to play, `i` to inspect a neighborhood and `u` to undo a stroke. Share includes your drawing and when each stroke was made.

[The experiment guide](families/automata/README.md) also covers Brian’s Brain, Langton’s ant, forest fires, sandpile avalanches and a wave tank with a double slit.

## [Floating-point arithmetic](https://marbinner.github.io/visual/#/catalog?course=floating-point)

[Flip a bit](https://marbinner.github.io/visual/#/floating-point), [store the same decimal in nine formats](https://marbinner.github.io/visual/#/float-formats) or [count every float in a selected interval](https://marbinner.github.io/visual/#/float-density). Press `[` and `]` to change formats, `e` to try an example, and `f` for a reading of the equations.

The [17-lesson guide](families/floating/README.md) follows a number through [rounding](https://marbinner.github.io/visual/#/float-rounding), [arithmetic](https://marbinner.github.io/visual/#/float-arithmetic), [error propagation](https://marbinner.github.io/visual/#/float-propagation) and training. Try [FP4 block scaling](https://marbinner.github.io/visual/#/float-blocks), [mixing precisions in a dot product](https://marbinner.github.io/visual/#/float-dot) and [a weight that stops changing](https://marbinner.github.io/visual/#/float-updates).

## [Simulated annealing](https://marbinner.github.io/visual/#/catalog?course=simulated-annealing)

[Start at a single node](https://marbinner.github.io/visual/#/annealing). Watch the gold proposal, compare the uniform draw with its acceptance probability and press **Step**. The arrows show the chance of actually moving. **Edit graph** changes energies and edges. Press `v` to lift the nodes to their energy heights.

Use the menu below the graph to carry your settings to [the transition matrix](https://marbinner.github.io/visual/#/annealing-matrix) or [region probabilities](https://marbinner.github.io/visual/#/annealing-region). Select any subset of nodes. Compare being there now with having visited at least once. Both probabilities come from the full eight-state Markov chain. Resampling changes the single walk.

| Question | Experiment |
| --- | --- |
| How do the acceptance function and cooling rate change the search? | [Probe five rules](https://marbinner.github.io/visual/#/annealing-acceptance) and [race six schedules](https://marbinner.github.io/visual/#/annealing-schedules). |
| Which temperature makes the target most likely by my deadline? | [Drag across the heatmap](https://marbinner.github.io/visual/#/annealing-temperature) and switch **Inside now** to **Ever visited**. |
| Does knowing which side a walk was on help predict its next move? | [Compare two groups inside the same region](https://marbinner.github.io/visual/#/annealing-memory), then try a flat ring. |
| Can two chains at the same temperature remember different histories? | [Reverse the first 128 moves](https://marbinner.github.io/visual/#/annealing-order), then select **Max gap**. |
| Can an uphill move improve the chance of a good finish? | [Follow a forecast](https://marbinner.github.io/visual/#/annealing-forecast) from C to E. |
| What does a node represent in a real problem? | [Flip a vertex](https://marbinner.github.io/visual/#/annealing-cut-space) and locate the resulting cut in the state graph. |
| How much can a single run tell me? | [Compare 64 pairs of searches](https://marbinner.github.io/visual/#/annealing-success) under different time and cost limits. |

Try [traveling salesman](https://marbinner.github.io/visual/#/annealing-tsp), [N-queens](https://marbinner.github.io/visual/#/annealing-queens), [Max-Cut](https://marbinner.github.io/visual/#/annealing-maxcut), [number partitioning](https://marbinner.github.io/visual/#/annealing-partition) and [graph coloring](https://marbinner.github.io/visual/#/annealing-coloring). Press `a` to preview a proposal, `u` to find an accepted climb, `b` to see the best result and `w` to compare 64 runs. The [annealing guide](families/annealing/README.md) explains the model, experiments and checks.

## [Tensors and autodiff](https://marbinner.github.io/visual/#/catalog?course=tensors-and-autodiff)

[Start with one token](https://marbinner.github.io/visual/#/tensor-axes) and select its four features. Then [compare three products](https://marbinner.github.io/visual/#/tensor-products), [follow a contraction](https://marbinner.github.io/visual/#/tensor-contraction) and [run backpropagation one step at a time](https://marbinner.github.io/visual/#/tensor-backprop). Press `e` to try an example and again to restore your settings. Press `f` to read the equations. Each lesson includes a prediction, a derivation and a challenge.

| Question | Try this |
| --- | --- |
| Why does a derivative need four indices? | [Inspect the Jacobian](https://marbinner.github.io/visual/#/tensor-jacobian). Pair one input coordinate with one output coordinate. |
| Why does a transpose appear in backpropagation? | [Pull a measurement back](https://marbinner.github.io/visual/#/tensor-vjp), then [derive the weight gradient](https://marbinner.github.io/visual/#/tensor-linear). |
| Where do these numbers appear in a real computation? | [Switch between neurons and tensors](https://marbinner.github.io/visual/#/tensor-network) with `t`. Press `b` to compare a single example’s gradient with the batch mean. |
| How does a network learn? | [Train on XOR](https://marbinner.github.io/visual/#/tensor-training), then use the menu below the plot to [check a gradient](https://marbinner.github.io/visual/#/tensor-check) or [inspect curvature](https://marbinner.github.io/visual/#/tensor-curvature) at that step. |
| What changes when one token influences another? | [Read an attention head](https://marbinner.github.io/visual/#/tensor-attention). Turn on the causal mask, then press `b` to follow a derivative backward. |
| What does a tensor represent? | [Change basis](https://marbinner.github.io/visual/#/tensor-basis) and [compare two descriptions of one bilinear form](https://marbinner.github.io/visual/#/tensor-form). |

The [study guide](families/autodiff/README.md) connects the 27 experiments and includes worked examples.

## [Tensor practice](https://marbinner.github.io/visual/#/tensors)

Solve a contraction one entry at a time or [fill a whole output](https://marbinner.github.io/visual/#/tensors?task=fill). Step through its terms with `,` and `.`, try the next output with `]`, or press `i` to type an answer. Choose from 19 operations, including double contractions, attention scores and batched products. Practice output shapes, summed indices, term counts and explicit einsum notation. [Explore a double contraction](https://marbinner.github.io/visual/#/tensors?operation=double&task=explore) or [start mixed practice](https://marbinner.github.io/visual/#/tensors?task=mixed&shuffle=true). The [trainer guide](families/tensors/README.md) covers custom expressions and scoring.

[Practice a weight gradient](https://marbinner.github.io/visual/#/tensors?operation=matmul&task=gradient&wrt=1). Pick an incoming gradient, work out one entry and check the highlighted products. Press `b` to cycle through the input gradients and the forward calculation. **Learn** opens a matching lesson.

## [Gaussian course](https://marbinner.github.io/visual/#/catalog?course=gaussian)

Start with [the bell curve](https://marbinner.github.io/visual/#/normal). Drag the gold peak or the violet shoulder. See how the same operation changes the histogram and the quadratic log density. Try [a one-in-a-billion tail](https://marbinner.github.io/visual/#/tails?cutoff=6&mode=simulate) or [find the boundary of a central 95% interval](https://marbinner.github.io/visual/#/quantile?prob=97.5&mode=derive).

Key equations stay above the plot. Click one or press `f` with the plot focused. Each explanation connects the symbols to an observation or calculation you can try. The dialog pauses playback, shows the current values and lets you copy the TeX. Press Escape to return. The build pre-renders the math with KaTeX and serves its fonts locally.

**Explore** opens with a question and a suggested change. Predict what will happen, use the example button or press `e`, then compare the graph with the explanation. Choose **Restore** to return to your previous values. **Theory** explains the main idea and links to earlier concepts. Use Back after a review to restore the original experiment. **Simulate** gives a reproducible experiment. **Derive** breaks down the calculation. **Challenge** asks for a prediction and explains the answer. Select **Hint** for a way into the problem. A correct answer unlocks a direct link to the next lesson. The course index remembers solved challenges in this browser when local storage is available. Share links preserve the current mode and omit progress.

Browse by **Topics** or **Questions** in the course index. Use **Jump to chapter** to go straight to a group of lessons. The 60 lessons are grouped into 11 chapters. Each link opens an experiment with a particular question to investigate.

| Lessons | Chapter | Try it |
| --- | --- | --- |
| 01–05 | The bell curve | [Which cutoff leaves 2.5% in one tail?](https://marbinner.github.io/visual/#/quantile?prob=97.5) |
| 06–10 | Where Gaussians come from | [When does averaging fail?](https://marbinner.github.io/visual/#/clt-limits) |
| 11–15 | Gaussian algebra | [How does multiplying densities differ from multiplying random variables?](https://marbinner.github.io/visual/#/products) |
| 16–20 | Several dimensions | [What happens when the covariance loses rank?](https://marbinner.github.io/visual/#/singular) |
| 21–25 | Geometry and transformations | [How can a change of coordinates remove correlation?](https://marbinner.github.io/visual/#/whitening) |
| 26–30 | Dependence and conditioning | [How much uncertainty remains after observing one coordinate?](https://marbinner.github.io/visual/#/conditioning?rho=0.8&sy=1) |
| 31–35 | High dimensions | [Where do most samples fall?](https://marbinner.github.io/visual/#/shell) |
| 36–40 | Learning from data | [How often does a confidence interval cover the mean?](https://marbinner.github.io/visual/#/coverage) |
| 41–45 | Walks and Gaussian processes | [What functions make up a kernel?](https://marbinner.github.io/visual/#/kernels) |
| 46–50 | Identities and information | [How does a score field denoise samples?](https://marbinner.github.io/visual/#/score) |
| 51–60 | Gaussians in deep learning | [How well do a few Hermite polynomials approximate an activation?](https://marbinner.github.io/visual/#/hermite) |

## More experiments

| Experiment | Try this |
| --- | --- |
| [A Gaussian in 3D](https://marbinner.github.io/visual/#/ellipsoid) | Rotate the cloud, move the gold slice and press `v` to view the same samples in projection. |
| [Bivariate Gaussian](https://marbinner.github.io/visual/#/gaussian) | Move the correlation through zero. Switch to 3D to see how the probability contours sit on the density surface. |
| [Random walks](https://marbinner.github.io/visual/#/random-walk) | Press Play and follow the gold path. Compare Gaussian increments with equal-probability positive and negative increments. |
| [Two-time walks](https://marbinner.github.io/visual/#/two-times) | Drag the two markers together. Pick a dot to find its walk, or click a walk to find its dot. |
| [Gaussian processes](https://marbinner.github.io/visual/#/gaussian-process) | Drag a gold observation up and down, then sideways. Which motion changes the uncertainty? |
| [Brownian bridge](https://marbinner.github.io/visual/#/brownian-bridge) | Change the target and advance to the final step. Every path meets the target, even after resampling. |

The walks use 256 time intervals on [0, 1]. The 2D view shows the first two coordinates of each path. The 3D view adds the third. The dashed circle shows the theoretical root mean square distance from the origin in the selected dimension. The readout compares it with the observed value across the paths.

In [Two-time walks](https://marbinner.github.io/visual/#/two-times?v=1&s=64&step=256), each path contributes its first coordinate at two times. The theoretical covariance is `min(s,t)` for a walk and `min(s,t) − st` for a bridge pinned at zero. The sample correlation fluctuates around the theoretical value. Set `s = ¼` and `t = 1` for a Gaussian walk with correlation ½.

The contours enclose 50% and 90% probability for nonsingular Gaussian pairs. 3D height shows density relative to its peak. Coincident times give a line, and a fixed coordinate makes correlation undefined (—). For symmetric walks, height shows the observed frequency of each pair relative to the most common pair.

In [Gaussian processes](https://marbinner.github.io/visual/#/gaussian-process), click the function plot to add a measurement, drag a gold dot to move it, or clear the observations to see the prior. The band is a pointwise 95% interval for the underlying function. Drag the `s` and `t` labels or select a cell in the covariance map. Press `v` to see the same matrix as a surface. Changing a measurement’s value shifts the mean. Moving it in time also changes the covariance.

Try the [noise-free Brownian endpoint](https://marbinner.github.io/visual/#/gaussian-process?v=1&kernel=brownian&noise=0&obs=256%3A0&s=64&t=192). One observation at time 1 pins every draw to zero. The [model notes](families/gaussian-process/README.md) explain how this matches the bridge experiment.

## Controls

Click the plot or focus it with Tab. Drag to pan or orbit. Scroll or pinch to zoom. The keyboard button and `?` show the shortcuts available in the current experiment.

| Keys | Action |
| --- | --- |
| `h j k l` | Pan in 2D or orbit in 3D |
| `+` `-` `0` | Zoom in, zoom out, fit |
| `v` `p` | Switch view, toggle the parameter panel |
| `f` | Explain the visible formulas |
| `e` | Try the guided experiment or restore the previous settings |
| `m` `{` `}` | Cycle lesson modes, previous lesson, next lesson |
| `Shift + r` | Resample with a new seed |
| `Space` `,` `.` | Play or pause, step back, step forward |
| `g` `G` `r` | First step, final step, replay the same sample |
| `[` `]` | Select the previous or next path in Two-time walks or observation in Gaussian processes |
| `a` `x`, arrow keys | Add or remove an observation, or move the selected one |
| `s` `t`, `S` `T` | Advance a Gaussian process marker or move it back |
| `/` | Open the catalog. The experiment title does this too. |

Type a count before a motion. For example, `10l` moves ten increments to the right, `5.` advances five steps and `3]` skips ahead three paths. Escape or leaving the plot cancels a pending count.

In the catalog, search by name, ID, tag or a few words from the opening question, such as [wider bell](https://marbinner.github.io/visual/#/catalog?q=wider+bell). Enter opens the first match. Use ↓ to focus the results, `j` and `k` to move through them, and Escape to clear the search or return to the plot.

## Adding experiments

Choose the smallest change that fits the question. A **scene** is a JSON preset, a **view** draws a model, and a **family** provides a Rust model with one or more views. The Brownian bridge uses the same code as Random walks.

| Goal | Command |
| --- | --- |
| Try different defaults | `npm run new-scene -- gaussian independent "Independent Gaussians"` |
| Plot an existing model in a new way | `npm run new-view -- endpoints "Walk endpoints" --from random-walk` |
| Implement a simulation | `npm run new-family -- oscillator "Oscillator"` |

Every command creates a scene in `scenes/<id>/scene.json`. Write a description that tells the learner what to try, then edit its tags and defaults. Presets reuse the source equations. New families include editable formulas and explanations. The build discovers new views, Rust packages and presets automatically. See the [authoring guide](CONTRIBUTING.md) for examples and the [typed browser API](runtime/api.ts) for the interfaces.

- A direct link fetches one manifest and only the selected family. The catalog loads static pages of 24 entries, with a compact search index fetched on demand.
- The [scale test](tests/catalog.test.mjs) uses the production packager, actual Rust/Wasm models and Chromium. It checks identical direct-link requests and bytes with 1, 1,000 and 10,000 scenes.
- The [shared runtime](runtime/) owns browser navigation, controls, input, timing, graphics selection and cleanup. Presets of one view can reuse its graphics resources. Switching views directly within a family keeps its Wasm instance.

The [project plan](PLAN.md) covers design goals, performance targets and future experiments.

## Rendering

The status button below the controls shows the active renderer. Click it and drag continuously to see the recent update rate. Paused plots stop drawing once input settles.

- **WebGPU and WebGL2** keep Gaussian samples, walk vertices and function draws on the GPU. Camera changes and scrubbing reuse these buffers. Rust generates the samples and solves the Gaussian process in WebAssembly.
- **Canvas** handles browsers without an accelerated adapter. The Gaussian renderer uses a reusable Rust bitmap. Walks and function plots use native Canvas strokes. Linked plots cache full-resolution paths and composite them into one opaque surface. Dense scatter plots draw into a reusable layer with subpixel coverage. The Gaussian, walk, ellipsoid and process views support both 2D and 3D. Other lessons use the view best suited to the experiment.
- **Motion quality** adapts to screen size and draw time. The plot keeps all samples and sharpens after the interaction ends. Playback derives the simulation step from elapsed time and pauses on hidden tabs.

For comparison, request [Canvas](https://marbinner.github.io/visual/?renderer=canvas), [WebGL2](https://marbinner.github.io/visual/?renderer=webgl2) or [WebGPU](https://marbinner.github.io/visual/?renderer=webgpu). The diagnostic links allow software GPU implementations and fall back when unavailable. Share leaves renderer selection up to the recipient’s device.

## Local preview

Use rustup and Node.js 22.18 or newer with native TypeScript stripping. The Rust toolchain, Wasm target, build tools and browser test dependencies are pinned.

```sh
npm ci --ignore-scripts
npm run build
npm run preview
```

Open [the local project path](http://127.0.0.1:8080/visual/). Rebuild after changing source files. To run the checks, use a separate terminal.

```sh
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo test --locked --workspace
npm run check
npx playwright install --only-shell chromium firefox
npm test
```

### Measure interaction speed

Run `npm run benchmark` after building. The default replay uses Firefox at 1440 × 900. It exercises sliders, panning and orbiting with 10,000 and 100,000 samples. The walk replays test 24 and 256 paths, including scrubbing. Gaussian process replays change the length scale and one target value separately with 8 and 32 draws. Each case warms up for 20 frames and measures the next 120. The report includes the renderer, plot and overlay dimensions, first input to submission, updates per second and 95th-percentile times for frame intervals, callbacks and input to submission. GPU submission is asynchronous. These timings exclude final display scanout.

Each view supplies a separate `benchmark.ts`. Use `--scene <id>` to replay it with a preset. `--full` locks the drawing scale at the resting resolution. Without that flag the site adapts to slow frames. Use `--renderer canvas`, `--renderer webgl2` or `--renderer webgpu` to request a backend and check which one the report used. For laptop measurements keep the browser window visible and in the foreground.

```sh
npm run benchmark -- --headed
npm run benchmark -- --scene random-walk --headed --full --warmup 60
npm run benchmark -- --scene brownian-bridge --browser chromium --dpr 2
npm run benchmark -- --scene two-times --renderer canvas --dpr 2
npm run benchmark -- --scene gaussian-process --renderer canvas --headed
VISUAL_URL=https://marbinner.github.io/visual/ node tools/benchmark.mjs --frames 300 --json > /tmp/visual-frames.json
```

## GitHub Pages

The [Pages workflow](.github/workflows/pages.yml) tests pull requests. On pushes to `main`, it publishes the tested `dist/` directory using GitHub’s built-in Pages permissions. The final step checks the public page and WebAssembly content type. New forks can select **Settings → Pages → Build and deployment → Source → GitHub Actions**. Keep generated files and private keys out of Git.
