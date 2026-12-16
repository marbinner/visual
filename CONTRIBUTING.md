# Adding an experiment

Choose a scene when you can express the experiment with existing controls. Add a family when you need a different model or a genuinely different view.

## A new preset in one file

From the repository root, run

```sh
npm run new-scene -- gaussian independent "Independent Gaussians"
```

This copies the source manifest to `scenes/independent/scene.json`. It refuses to overwrite a directory. Edit that file to ask a different question.

```json
{
  "id": "independent",
  "version": 1,
  "title": "Independent Gaussians",
  "family": "probability",
  "description": "Start with two independent normal coordinates. How does the cloud change when you introduce correlation?",
  "tags": ["Gaussian", "independence", "correlation"],
  "defaults": { "rho": 0, "sx": 1, "sy": 1, "count": 10000, "seed": 42 }
}
```

Run `npm run build` and `npm run preview`. Open [the new preset](http://127.0.0.1:8080/visual/#/independent), change a parameter, then try Share and Reset. The new card also appears in [the catalog](http://127.0.0.1:8080/visual/#/catalog). Commit the scene file.

- Keep the folder name and ID identical. Use up to 64 lowercase letters, numbers or hyphens, starting with a letter. The ID `catalog` belongs to the browser. Public IDs should stay stable when titles change.
- Copy the family’s parameter names and types from its `web/config.js`. Omitted values use the family defaults. `view` accepts a supported view, `seed` is an unsigned 32-bit integer and `step` is an integer on the timeline. Only seeded families and timelines expose those last two fields.
- Use `version: 1` for the current URL format. Valid link parameters override preset defaults. Unknown fields, invalid values and unsupported link versions fall back to the preset. Reset restores the preset.
- The default illustration is `families/<family>/web/preview.svg`. Set `"preview": "bridge"` to reuse a family’s `bridge.svg`. Use a 2:1 aspect ratio and share small assets between related scenes.
- The home scene comes first. Optional integer `order` sorts featured scenes before the alphabetical list. The search index uses names, IDs and tags.

[Brownian bridge](scenes/brownian-bridge/scene.json) is a working example of a preset with its own preview, process, target and starting step.

## A new simulation family

Use [walks](families/walks/) for a time-dependent model and [probability](families/probability/) for a static one. The workspace discovers `families/*` and `crates/*` automatically. A family named `example` needs these files.

| File | Purpose |
| --- | --- |
| `families/example/Cargo.toml` | Rust package named `example` with `[lib]` and `crate-type = ["cdylib", "rlib"]` |
| `families/example/src/lib.rs` | Model, exported Wasm functions and numerical tests |
| `families/example/web/config.js` | Export a plain `config` object that can be imported in Node and the browser |
| `families/example/web/index.js` | Re-export `config`, export `create` and optionally `renderers` |
| `families/example/web/preview.svg` | Shared thumbnail |
| `scenes/example/scene.json` | First preset with `"family": "example"` |

Run `cargo check --workspace` to update the lockfile for a new Rust package. Keep `Cargo.lock` in the commit. Each family builds independently to `model.wasm`. The loader uses WebAssembly exports directly with no host import object. Return bulk data as offsets into exported memory. Recreate typed views after any call that can grow memory or move an allocation.

### Configuration

The first key in `views` is the initial camera. A field with `options` becomes a select, a Boolean becomes a switch, and a numeric range becomes a slider. The runtime derives link parsing, reset values and UI labels from this object. Omit `timeline` for static plots.

```js
export const config = {
  views: {'2d':'Planar paths', '3d':'Spatial paths'},
  parameters: {
    sigma: {label:'Volatility', symbol:'σ', min:0.1, max:2.5, step:0.01, value:1},
  },
  display: {
    tips: {label:'Endpoints', value:true},
    count: {label:'Paths', options:[1,8,24,64], value:24},
  },
  seeded: true,
  timeline: {last:256, rate:32, start:0},
};
```

### Lifecycle

The runtime calls `create({model, readout, legend, signal, drawGrid, rename})` once when opening the family. Keep caches and mutable state inside the returned instance. Populate the readout and legend once, then update their contents in place. Attach any custom listeners using the supplied abort signal. The instance provides these methods.

| Method | Use |
| --- | --- |
| `draw({state, camera, renderer, ctx, w, h, dpr, motion, time})` | Required. Paint one frame. Dimensions use CSS pixels, `dpr` is the current drawing scale and `time` is an animation timestamp in milliseconds. |
| `describe(state)` | Refresh statistics or cached samples when settings change. Optionally return `{summary, note}` for assistive technology and the plot caption. |
| `change(state, name)` | Apply a dependent setting before the UI refreshes. For example, choosing a new count can enable sample points. |
| `fit(state)` | Return the zoom factor for the fit action. |
| `motionLimit(state, width)` | Return an additional pixel ratio ceiling for slower Canvas devices. |
| `dispose()` | Release family resources such as workers and observers. |

The runtime owns the frame loop, controls, camera, resizing and disposal. It reuses the instance across direct preset changes within the same family revision. Cache samples by their actual inputs. Moving the camera should never resample. For a timeline, draw the requested `state.step` even when the user jumps backward or skips steps.

### Rendering

Canvas works by default. Paint an opaque background and the plot with `ctx`. For acceleration, export a `renderers` object with optional factories named `webgpu`, `webgl2` and `canvas`. Import optional drivers lazily as in [the Gaussian entry point](families/probability/web/index.js).

- Each factory receives `canvas`, `ctx` and `model`. WebGPU receives `device`, `context` and `format`. WebGL2 receives `gl` and a shader-linking helper `program(vertex, fragment)`.
- Return the drawing methods your family needs. The runtime exposes them on `renderer` alongside `name`, `gpu`, `canvas` and `ctx`. On GPU backends, `ctx` is a transparent overlay for labels and guides. On Canvas, it is the plot itself.
- Keep GPU buffers across frames and replace them only when data changes. A device loss can change the renderer without replacing the experiment. Upload to the new driver before using it.
- The build bundles each family separately. Keep shared math under `crates/`, common browser behavior in `runtime/` and scene-specific imports inside the family. New presets require no edits to the router or global import list.

## Checks before publishing

Follow the [local build and test commands](README.md#local-preview). Include an analytic or deterministic model test and exercise the actual scene through the packaged website. Check 2D and 3D behavior where supported, touch and keyboard controls, share, reset and renderer fallback. The [browser helpers](tests/browser.mjs) and [walk tests](tests/walks.test.mjs) show how to do that. For performance-sensitive changes, compare identical replays using the same device and browser.
