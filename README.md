# Visual

[Open Visual](https://marbinner.github.io/visual/) to experiment with a bivariate Gaussian. Change the correlation and spread, compare probability contours, and press `v` with the plot focused to switch between 2D and 3D. Share a link to reproduce the same samples, parameters and camera view.

Press `p` with the plot focused to hide the controls and use the whole window. Drag to pan in 2D or orbit in 3D. Use `h j k l` for the same motions, `+` and `-` to zoom, `0` to fit, `Shift + r` to resample and `?` for shortcuts.

## Rendering

The status button below the controls shows the active renderer. Click it, then drag continuously to see the recent plot update rate. The reading depends on pointer input and browser frame scheduling. The explorer stops drawing when idle.

- **WebGPU and WebGL2** keep the samples and density mesh on the GPU. Changing the covariance or camera updates a 64-byte block of parameters. The renderer tries WebGPU first, then WebGL2. It skips known software drivers when the browser identifies them.
- **Canvas** uses a Rust/WebAssembly renderer. Rust draws the density, surface and samples into a reusable bitmap. Canvas receives the bitmap once per frame and adds the grid, labels and contours.
- **Motion quality** adapts to the display size and Canvas rendering time. If frames repeatedly take over 13 ms to draw, Canvas reduces the bitmap size while dragging. The plot keeps every sample and sharpens after input stops. Changing views or moving the camera never changes the seed.

To compare paths on the same device, open [Canvas](https://marbinner.github.io/visual/?renderer=canvas), [WebGL2](https://marbinner.github.io/visual/?renderer=webgl2) or [WebGPU](https://marbinner.github.io/visual/?renderer=webgpu). These links allow software GPU implementations for testing and fall back when unavailable. Check the status button to see which path actually ran. Shared experiments leave renderer selection up to the recipient's device.

## One path, two times

Imagine a thousand random paths. Pick two times on the horizontal axis. Each path gives you a pair of values, one at each time. Plot those pairs as points. How does the shape of the cloud change as the times move closer together?

The Gaussian explorer is first. Random walks and Gaussian processes are planned extensions.

| Experiment | Try this |
| --- | --- |
| Gaussian explorer | Rotate and stretch a sample cloud. Press `v` to see its density as a 3D surface. |
| Random walks | Drag the two time markers and select a point to find the path it came from. |
| Gaussian processes | Pin a path's endpoint. Move the observation and watch the uncertainty change. |

## Design

- **Interaction** · Use the same Vim-style motions, keyboard help, touch controls and camera behavior across scenes.
- **Performance** · Keep large simulations on the GPU. Measure input latency, frame pacing and numerical accuracy on real devices.
- **Growth** · Give each experiment a stable link and a small description file. Load the code for an experiment only when a visitor opens it.

Read the [project plan](PLAN.md) for the [keybindings](PLAN.md#one-interaction-language), [architecture](PLAN.md#architecture), [benchmark protocol](PLAN.md#performance-and-correctness) and [build order](PLAN.md#delivery-sequence).

## First feasibility test

The [catalog experiment](prototypes/catalog/) compiles a small Rust model to WebAssembly and opens it in Chromium. It checks that a direct link downloads the same four resources with identical payload sizes across synthetic catalogs of 1, 1,000 and 10,000 scenes. The gallery fetches at most 24 entries and no simulation code.

## Local preview

Use rustup and Node.js 22. The Rust toolchain, Wasm target and browser test dependencies are pinned in this repository.

```sh
npm ci
npm run build
npm run preview
```

Open [the local project path](http://127.0.0.1:8080/visual/). Run the checks in a separate terminal.

```sh
cargo test --locked --workspace
npx playwright install --only-shell chromium firefox
npm test
```

### Measure interaction speed

Run `npm run benchmark` after building. The replay uses Firefox at 1440 × 900 and tests the correlation slider, 2D panning and 3D orbiting with 10,000 and 100,000 samples. Each case warms up for 20 frames and measures the next 120. It reports the actual renderer, motion bitmap dimensions, updates per second, and the 95th percentile of both frame intervals and drawing callback times. GPU submission is asynchronous. These timings measure browser callbacks and exclude the final display scanout.

Use a visible window on your laptop to exercise the available graphics driver. Keep the window in the foreground during the run.

```sh
npm run benchmark -- --headed
npm run benchmark -- --browser chromium --dpr 2
VISUAL_URL=https://marbinner.github.io/visual/ node tools/benchmark.mjs --frames 300 --json > /tmp/visual-frames.json
```

## GitHub Pages

Select **Settings → Pages → Build and deployment → Source → GitHub Actions** once. The [Pages workflow](.github/workflows/pages.yml) tests pull requests. On pushes to `main`, it publishes the tested `dist/` directory using GitHub’s built-in Pages permissions. The final step checks that the public page loads and the Wasm file has the right content type. You can also run it manually from [Actions](https://github.com/marbinner/visual/actions/workflows/pages.yml). Keep generated files and private keys out of Git.
