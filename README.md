# Visual

[Open Visual](https://marbinner.github.io/visual/) to experiment with a bivariate Gaussian. Change the correlation and spread, compare probability contours, and press `v` with the plot focused to switch between 2D and 3D. Share a link to reproduce the same samples, parameters and camera view.

Rust compiles to a small WebAssembly module that generates the samples. A WebGPU vertex shader transforms the point cloud, with Rust and Canvas 2D as a fallback. Canvas layers draw the axes, probability contours and density surface.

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
npx playwright install --only-shell chromium
npm test
```

## GitHub Pages

Select **Settings → Pages → Build and deployment → Source → GitHub Actions** once. The [Pages workflow](.github/workflows/pages.yml) tests pull requests. On pushes to `main`, it publishes the tested `dist/` directory using GitHub’s built-in Pages permissions. The final step checks that the public page loads and the Wasm file has the right content type. You can also run it manually from [Actions](https://github.com/marbinner/visual/actions/workflows/pages.yml). Keep generated files and private keys out of Git.
