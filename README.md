# Visual

An interactive browser lab for exploring probability in 2D and 3D. Planned for GitHub Pages, with Rust, WebAssembly and WebGPU.

**Status** · Design and feasibility tests. The interactive site is still to come.

## One path, two times

Imagine a thousand random paths. Pick two times on the horizontal axis. Each path gives you a pair of values, one at each time. Plot those pairs as points. How does the shape of the cloud change as the times move closer together?

The first three experiments explore that question from different angles.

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
