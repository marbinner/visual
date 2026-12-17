# Visual · a browser lab for probability

[The live catalog](https://marbinner.github.io/visual/#/catalog) includes courses on Gaussians and simulated annealing, along with tensor practice. Its Rust/Wasm families share controls, cameras, deterministic sampling, graphics selection and lifecycle. The [authoring guide](CONTRIBUTING.md) covers the current interfaces. This plan describes the mathematical connections and the next experiments.

**Start with a question.** If you see a random path a quarter of the way through, how much do you know about where it ends?

Open [Two-time walks](https://marbinner.github.io/visual/#/two-times?v=1&s=64&step=256). Each path contributes one point to the neighboring scatterplot. Select a point and its path lights up in both views. Slide the markers together and the cloud narrows toward a line. Press `v` to lift the density contours into 3D. Choose Brownian bridge to see how a fixed endpoint changes the whole family of paths.

The first collection brings together linked plots, 3D navigation, GPU rendering and reproducible sampling. Target modern laptops and desktops, with lighter modes for phones and older devices.

## Three questions about Gaussian distributions

### 1. Shape a Gaussian

Drag the mean, rotate the principal axes and resize them to change the spread. Show samples, equal-density contours and marginal distributions in 2D. In 3D the same density becomes a height field over the same two variables. Label height as density. The [three-variable Gaussian](https://marbinner.github.io/visual/#/ellipsoid) uses a spatial point cloud with a movable slice and an ellipsoid.

- Start with a fixed set of independent standard-normal pairs `z`. Compute `x = μ + Lz` with `LLᵀ = Σ`. Reuse the pairs as parameters change so a visitor can follow individual samples. Give resampling its own command.
- Parameterize covariance by positive scales and rotation. Show the implied covariance matrix and correlation. Distinguish a density level from the probability enclosed by a contour. See [Penn State's multivariate normal notes](https://online.stat.psu.edu/stat505/Lesson04).
- The first version should let a visitor drag the cloud into a new shape, switch views, orbit, inspect a sample, then copy a link that opens the same experiment.

### 2. Connect two times on a random walk

Generate paths on a fixed grid over [0, 1]. Offer independent Gaussian increments with variance Δt and a separate symmetric walk with steps ±√Δt. The Gaussian walk matches standard Brownian motion at grid points. The symmetric walk has discrete values at finite resolution. Show the difference in their histograms.

- For Gaussian paths with `0 < s < t ≤ 1`, the time order fixes the covariance. Plot `(B(s), B(t))` and reuse the Gaussian view with covariance `[[s, s], [s, t]]`. At `s = ¼` and `t = 1` the correlation is ½. Show measured and theoretical values side by side.
- Snap markers to grid points. When markers coincide, draw the diagonal line and explain the singular distribution. Handle time zero similarly. Never draw an ordinary 2D density for a singular covariance.
- Pin `B(1) = b` in Gaussian mode. Display the [Brownian bridge](https://homepage.divms.uiowa.edu/~nshyamal/public/ActComputing21/BM-BB.html) using `B(u) + u(b − B(1))`. Compare its mean `ub` and variance `u(1 − u)` with the ensemble. The endpoint now has zero variance.
- Extend the same walk controls to independent spatial coordinates for real 2D and 3D trajectories with a time scrubber. Keep spatial dimension separate from the camera view.

### 3. Explore Gaussian processes

Open the [Brownian prior](https://marbinner.github.io/visual/#/gaussian-process?v=1&kernel=brownian&obs=none&s=64&t=192). The markers select the entry `k(s,t) = min(s,t)` in the covariance map. [Pin the endpoint](https://marbinner.github.io/visual/#/gaussian-process?v=1&kernel=brownian&noise=0&obs=256%3A0&s=64&t=192) and compare the covariance with the bridge. Switch to [smooth functions](https://marbinner.github.io/visual/#/gaussian-process) and adjust the length scale. Add and move observations to see the posterior mean, pointwise uncertainty and conditional draws. The [model notes](families/gaussian-process/README.md) explain the exact grid calculation and tests.

- Use [Cholesky solves](https://gaussianprocess.org/gpml/chapters/RW2.pdf#page=13) in Rust with `f64` for the small reference problem. Avoid forming a matrix inverse. Cache factors across camera changes, target-value edits and resampling. Invalidate affected factors when inputs, kernel parameters, grid or noise change.
- Keep observation noise, numerical stabilization and latent uncertainty distinct. Handle deterministic coordinates, duplicate observations and failed factorizations explicitly. Verify that a noiseless endpoint reproduces the bridge above.
- A future linked view could use the selected pair of means and the corresponding 2 × 2 covariance block to show the distribution of two function values alongside the matrix.
- Later add a two-input GP with a 2D heatmap and 3D surface. Benchmark the cost of larger grids before choosing an approximation. Label any approximate mode and compare it against the exact small case.

## One interaction language

The canvas gets most of the screen. Keep a compact parameter panel beside it, a status line with the focused view, mode, seed and playback time, and a short explanation of the mathematics. On phones, use a collapsible panel and a switcher for linked plots. Show performance statistics on demand.

Use [Vim's directional motions and counts](https://vimhelp.org/motion.txt.html) as the starting point. Motions support counts and the linked view adds `[` and `]` to select a path. The following table includes proposed commands for future work. See the [current shortcuts](README.md#controls) for the supported subset.

| Keys | Normal mode | Pointer or touch equivalent |
| --- | --- | --- |
| `h` `j` `k` `l` | Move left, down, up, right. Pan in 2D and orbit around the target in 3D. | Drag the background |
| `H` `J` `K` `L` | Pan in the screen plane, including in 3D | Shift-drag or two-finger drag |
| `+` / `-`, `0` | Zoom in or out, fit the view | Wheel or pinch, Fit button |
| `v` | Switch 2D/3D, retaining selection, time, seed and each camera | View switch |
| `Space`, `.`, `gg`, `G` | Play/pause, advance one tick, go to start, go to end | Transport buttons and scrubber |
| `i`, `Esc` | Inspect or edit the selected handle, return to normal mode | Select a handle, Done button |
| `r`, `R` | Replay the same seed, draw a new seed | Replay and Resample buttons |
| `:`, `?` | Open command line, show available actions and shortcuts | Commands and Help buttons |

In inspect mode, `h j k l` move the selected handle, and `[` / `]` cycle handles. Show the current mode and any pending count. Support `10l`, `5.` and commands like `:seed 42`, `:view 3d` and `:share`. Clear unfinished commands on Escape or focus loss.

Define each action once with a name, applicable modes, bindings, repeat behavior and help text. Dispatch keys, menu actions, touch and replay through those same actions. Only motions should auto-repeat. Keep [single-key shortcuts scoped to focus](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts), allow remapping or disabling, preserve Tab and browser shortcuts, and leave typing in form fields alone. Provide visible focus, reduced motion, high-contrast plots and a text summary of selected values.

## Architecture

### Scale to thousands of experiments

Keep four things separate. A **scene** is a shareable experiment. A **family** provides the computation and rendering for related scenes. A small **runtime** handles the active scene's lifecycle and shared actions. The **catalog** is static data that lets visitors find scenes.

| To add… | Change… | Example |
| --- | --- | --- |
| A different question using existing controls | A scene manifest with a unique ID, family, version, title, tags, defaults, explanation and preview | Same Gaussian, different correlation presets |
| A new way to display existing data | A reusable view within a family | Marginal histogram, density surface or covariance ellipse |
| A different algorithm or simulation | A separately compiled Rust family using the shared runtime, optionally with its own shaders | A spectral solver for random fields |

The first two paths should cover many experiments. Reserve a separate build for code with genuinely different dependencies. A new scene should never require editing an application-wide list of imports, switch statement or keymap.

1. **Resolve by ID.** A direct link to `#/gaussian` requests `scenes/gaussian/scene.json` under the site base. The manifest names a family and optionally a presentation. Load the selected view and that family’s Wasm only when needed. Keep public IDs stable across renames, version parameter schemas and retain migrations for shared links.
2. **Browse in bounded pages.** Generate static pages of 24 metadata records at build time. Load thumbnails near the viewport and download a search index only when searching. Shard large indexes by topic or prefix. A direct scene link skips gallery and search data altogether.
3. **Keep one active family.** Reuse its device and pipelines across related scenes. On exit cancel pending work, remove input handlers, stop callbacks, release GPU resources and discard large arrays. Give separate families independent Wasm builds. Track duplicated runtime bytes and test reclamation when switching families.
4. **Make extension routine.** Provide a scene template, schema validation and generated catalog. Validate IDs, data bounds, links, supported views, control conflicts and bundle sizes in CI. Test changed families on pull requests, rebuild dependents of shared code, and validate the full catalog before publishing.
5. **Test growth.** Compare catalogs containing 1, 1,000 and 10,000 entries. Opening a fixed scene must fetch the same files and bytes in each. A gallery page must stay bounded at 24 records with no simulation code. Budget for the [1 GB Pages site limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). At 10,000 scenes, even a 100 kB preview per scene would consume the entire budget. Share assets, cap previews and measure the complete release before publishing.

Use a Cargo workspace with shared Rust libraries and family entry points. Keep source modules small. One entry point can serve many scene manifests. Use a narrow browser interface for initialization, batched actions, resize, frame and disposal. Keep per-element work within Rust or shaders.

### Rendering and simulation

| Layer | Owns | Update rule |
| --- | --- | --- |
| HTML, CSS and strict TypeScript bundled to JavaScript | Gallery, controls, camera, keyboard and pointer input, URL, accessibility and clock | Load only the active family. Coalesce input and update text when values change. |
| Rust compiled to Wasm | Seeded generators, reference math, simulation data and the Gaussian software renderer | Read bulk arrays through typed views. Keep the math testable outside the browser. |
| [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) and WebGL2 | Device, canvas, buffers, textures and pipelines | Reuse allocations, cache pipelines and upload samples only when they change. |
| WGSL and GLSL shaders | Transform instances, evaluate densities, draw surfaces and paths | Keep large state on the GPU. Add compute passes where the measured benefit justifies them. |

**Choose the cheapest operation for each interaction.** A million pairs of 32-bit floats take 8 MB. Re-uploading them every frame at 60 Hz would cost 480 MB/s in payload alone. Upload the base samples once and transform them with a small matrix in the vertex shader. A dedicated compute pass becomes useful when results persist across steps or feed several views, as with walk ensembles and histograms.

- **2D and 3D.** Use orthographic plots and an orbit camera with a depth buffer. Share world-to-screen transforms between plotting, labels and hit testing. Use instanced points, batched line segments and a reusable surface mesh. Clip to each viewport. Keep the same sample identifiers across panels.
- **State.** Each experiment supplies versioned parameters, presets, model updates, view definitions, reset and cleanup. Store the seed, model settings and view in a link such as `/visual/#/gaussian?v=1&seed=42&angle=30&view=3d`. Validate inputs. A share link recreates a setup. Replaying edits also requires the action stream and tick numbers.
- **Time.** Use animation callbacks only while playing or interacting. Advance walks on a fixed simulation grid independent of refresh. Limit catch-up, record dropped time and pause hidden tabs. A camera drag must never change samples or refactor a covariance matrix.
- **Concurrency.** Start on the main thread. Compare a [dedicated worker and OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/DedicatedWorkerGlobalScope/requestAnimationFrame) with the same workload if input stalls. For slow GP solves, test a compute worker returning only the latest result. Preserve ordered actions, coalesce drag events and discard stale solves. Shared-memory Wasm threads require [cross-origin isolation](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated), so keep them optional.

### Hardware support

1. **Full.** Request a WebGPU [adapter](https://developer.mozilla.org/en-US/docs/Web/API/GPU/requestAdapter) and device. Check limits, shader compilation and successful drawing. On [device loss](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost), recreate resources from the saved setup and report any restart.
2. **Light.** Keep WebGPU where available. Reduce pixel density, surface tessellation and the number of visible trails first. Label any change to ensemble size, discretization or approximation. Never silently alter the underlying model.
3. **Compatibility.** All three families use WebGL2 for accelerated plotting when WebGPU is unavailable. They keep the same seeded Rust model and switch to Canvas 2D if the GPU paths fail. The 2D and 3D views work on every path. Future scenes that require GPU compute need explicit alternatives because [WebGL2 lacks compute shaders](https://docs.rs/wgpu/latest/wgpu/struct.DownlevelFlags.html#associatedconstant.COMPUTE_SHADERS).

## Performance and correctness

The primary metric is the **largest workload that stays responsive at fixed quality**. These are proposed test cases and targets. Establish real baselines before advertising performance.

| Experiment | First workload to test | Check |
| --- | --- | --- |
| Gaussian | Drag covariance with 10k, 100k and 1M samples. Orbit a 256 × 256 density surface. | Compare CPU transformation plus upload with a vertex shader on identical data. Verify the covariance and selected sample coordinates. |
| Walks | 4,096 paths × 512 increments. Draw 128 representative trails and aggregate all paths. | Compare CPU and compute shader updates. Check endpoint moments, covariance at both markers and the pinned endpoint. |
| GP | 32 observations and 257 prediction sites. Drag one target, then change length scale. | Time the two edits separately. Check a cached solve against a fresh solve and test uncertainty at observed locations. |

- **Reference setup.** Start on an integrated-GPU laptop at 1920 × 1080, 60 Hz. Test a discrete GPU at 120 Hz and a phone at its light preset separately. Record hardware, browser, OS, power mode, effective pixel size, adapter, build, seed and parameters.
- **Frame pacing.** At 60 Hz aim for a 95th-percentile frame interval under 18 ms, fewer than 1% over 25 ms, and no lost simulation time. Measure input event to submission of the first affected frame, targeting p95 below 33 ms for camera and Gaussian edits. Report GP solve time separately. Submission excludes display delay.
- **Protocol.** Use release builds and a recorded interaction. Warm up for 5 seconds and run three 30-second trials with quality locked. Export raw intervals, p95/p99, CPU time, upload bytes, draw calls and optional [GPU timings](https://webgpufundamentals.org/webgpu/lessons/webgpu-timing.html). Confirm presentation in a trace. Compare one change at a time.
- **Efficiency.** Measure cold load to first interaction and transfer sizes. The gallery should load zero Wasm bytes. Confirm static scenes stop rendering and resource counts stabilize across 20 switches. Bound trajectory history and GPU buffers by a per-device memory budget.
- **Accuracy.** Test the Rust reference against analytic cases. Compare GPU output on fixed inputs with explicit tolerances. Use sampling error estimates for ensemble statistics. Record the generator version with the seed and avoid promises of bitwise equality across hardware.

## Progress and next experiments

| Area | Available now | Next measurement or extension |
| --- | --- | --- |
| Browser foundation | On-demand views, typed Wasm bindings, input, GPU fallback, CI, Pages and authoring commands | Track transferred bytes and memory while switching between larger families. |
| [Simulated annealing](families/annealing/README.md) | Editable state graphs, exact forward and backward probabilities, schedules, acceptance rules and five combinatorial solvers | Measure response to parameter changes with the largest ensembles and repeated searches on an integrated-GPU laptop. |
| Tensor practice | Interactive contractions, trace, axis order, einsum editing, generated questions, local scores and worked arithmetic | Check practice with larger collections of exercises. |
| Gaussian course | 60 linked lessons in 11 chapters, key equations, live calculations, derivations, simulations and locally scored predictions | Verify course navigation and rendering as new subjects are added. |
| Gaussian explorer | Linked 2D and 3D views, share links and frame meter | Profile a physical integrated-GPU laptop. Add direct manipulation of the covariance ellipse. |
| Random walks | Time scrubber, spatial paths, linked marker and path selection, endpoint conditioning | Benchmark larger ensembles. Compare GPU compute with the current seeded Wasm model before adding complexity. |
| Gaussian processes | Kernel explorer, editable observations, uncertainty bands, covariance map and surface, bridge verification | Compare the selected pair with the theoretical Gaussian. Benchmark larger grids in the kernel eigenfunction explorer. |
| New experiments | A preset, view and family generator plus per-view benchmarks | Use an existing model for random-walk convergence. Consider a separate family for Gaussian fields. |

Use `web/` for the shell, `runtime/` for shared browser behavior, `rendering/` for reusable plotting code, `scenes/<id>/` for manifests, `families/<name>/` for models and views, `crates/` for reusable Rust libraries and `tests/` for browser scenarios. The release build compiles the workspace for `wasm32-unknown-unknown` and bundles the browser code into a disposable `dist/`. The [scale test](tests/catalog.test.mjs) exercises the production packager and router with up to 10,000 synthetic scenes.

Use relative asset URLs and hash routes for the [Pages project path](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). CI should run formatting, Clippy, native tests, Wasm compilation and browser tests against the built artifact. Check refresh on a shared link, keyboard focus, the [Wasm MIME type](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static) and both missing-adapter and software-GPU behavior. Reserve speed comparisons for real hardware.

[GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) publishes the tested artifact from `main` at `https://marbinner.github.io/visual/`. Verify a direct scene link on the live site. Keep publishing independent of developer SSH keys.
