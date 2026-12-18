# Adding an experiment

Start with the [local setup](README.md#local-preview). Each experiment has a permanent scene ID. Use a preset for different parameters, a view for a different plot of an existing model, or a family for a new model. All three commands protect existing directories.

## A new preset in one file

From the repository root, run

```sh
npm run new-scene -- gaussian independent "Independent Gaussians"
```

This copies the source manifest to `scenes/independent/scene.json`. It refuses to overwrite a directory. Edit the description to ask a question, name a control and give the learner something to look for. A standalone scene shows this text above the plot. Practice views supply their own prompt by the answer.

```json
{
  "id": "independent",
  "version": 1,
  "title": "Independent Gaussians",
  "family": "probability",
  "mathFrom": "gaussian",
  "description": "Start with two independent normal coordinates. How does the cloud change when you introduce correlation?",
  "tags": ["Gaussian", "independence", "correlation"],
  "defaults": { "rho": 0, "sx": 1, "sy": 1, "count": 10000, "seed": 42 }
}
```

Run `npm run build` and `npm run preview`. Open [the new preset](http://127.0.0.1:8080/visual/#/independent), change a parameter, then try Share and Reset. The new card also appears in [the catalog](http://127.0.0.1:8080/visual/#/catalog). Commit the scene file.

- Keep the folder name and ID identical. Use up to 64 lowercase letters, numbers or hyphens, starting with a letter. The ID `catalog` belongs to the browser. Public IDs should stay stable when titles change.
- Copy the field names and types from the selected view’s `config.ts`. Omitted values use the view defaults. `view` accepts a supported view, `seed` is an unsigned 32-bit integer and `step` is an integer on the timeline. Only seeded families and timelines expose those last two fields.
- Use `version: 1` for the current URL format. Valid link parameters override preset defaults. Unknown fields, invalid values and unsupported link versions fall back to the preset. Reset restores the preset.
- The default illustration is `families/<family>/web/preview.svg`. Set `"preview": "bridge"` to reuse a family’s `bridge.svg`. Use a 2:1 aspect ratio and share small assets between related scenes.
- The home scene comes first. Optional integer `order` sorts featured scenes before the alphabetical list. The search index uses names, IDs, tags and lesson questions.

[Brownian bridge](scenes/brownian-bridge/scene.json) is a working example of a preset with its own preview, process, target and starting step.

## A new view of an existing model

```sh
npm run new-view -- endpoints "Walk endpoints" --from random-walk
```

The source is a scene ID. Omitting `--from` uses the home scene. The command writes a scene with `"presentation": "endpoints"` and creates `families/walks/web/views/endpoints/`. Its `index.ts` initially delegates to the original view and leaves room for an overlay. You can also replace the drawing code and import only the model and the controls you need. Update the new `benchmark.ts` if the inputs change.

See [Two-time walks](families/walks/web/views/two-times/) for an independent presentation that reads the same Rust trajectories as [Random walks](families/walks/web/index.ts).

A presentation has its own entry point. Within it, `view` in the shared URL selects the 2D or 3D camera. A direct link loads the selected entry point and its dependencies. Switching between presentations of the same family revision keeps the Wasm instance and releases the previous graphics context and controls.

## A new simulation family

```sh
npm run new-family -- example "Example"
```

The [starter](tools/family-template/) draws a helix with a slider, playback and three renderers. The command creates the package and its first scene and runs `cargo check --offline` to update `Cargo.lock`. Commit the lockfile along with the new directories. Replace the sample curve, its numerical test, its preview and the scene’s starter formulas with your own model and explanations.

See [walks](families/walks/) for playback, [probability](families/probability/) for a point cloud and [Gaussian processes](families/gaussian-process/) for editable measurements and linked plots. The workspace discovers `families/*` and `crates/*` automatically. A family named `example` needs these files.

| File | Purpose |
| --- | --- |
| `families/example/Cargo.toml` | Rust package named `example` with `[lib]` and `crate-type = ["cdylib", "rlib"]` |
| `families/example/src/lib.rs` | Model, exported Wasm functions and numerical tests |
| `families/example/web/config.ts` | Export a plain `config` object that can be imported in Node and the browser |
| `families/example/web/model.ts` | Describe the model interface and read typed Wasm arrays |
| `families/example/web/index.ts` | Export `config`, `contract`, `create` and optionally `renderers` |
| `families/example/web/benchmark.ts` | Declare representative workloads and controls to replay |
| `families/example/web/preview.svg` | Shared thumbnail |
| `scenes/example/scene.json` | First preset with `"family": "example"` |

### Rust and WebAssembly

Each family builds to its own `model.wasm`. The [typed contract](runtime/api.ts) lists the version and numeric arguments of each export. `ModelOf<typeof contract>` gives the view a typed model. The [binding code](runtime/model.ts) checks the exported memory, `abi_version()`, names and argument counts both during packaging and in the browser. Bump the version on incompatible ABI changes. Use stable identifiers when translating a menu to a Rust enum. Reordering options must preserve their meanings.

Return bulk data as offsets into exported memory. Use `floats(model, address, length)` or `doubles(model, address, length)` for a bounds-checked 32-bit or 64-bit view. Reacquire typed arrays after any call that can grow memory or move an allocation. Keep hot loops in Rust or shaders. Cache data by the actual simulation inputs and treat a fresh array as the signal to upload again.

### Configuration

The first key in `views` is the initial camera. A field with `options` becomes a select, a Boolean becomes a switch, and a numeric range becomes a slider. The runtime derives link parsing, reset values and UI labels from this object. Omit `timeline` for static plots.

```ts
import type { Config, StateOf } from '../../../runtime/api.ts';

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
} as const satisfies Config;
export type State = StateOf<typeof config>;
```

Use `storage` for additional model state that belongs in reset and share links and has custom controls. A stored field can be a numeric range, a choice with `options` and a default `value`, or a string with a default `value` and an `accept(text)` validator. Choices in `parameters`, `display` and `storage` can select the equations that appear alongside the plot. Bound its size and range, and make encoding deterministic. The Gaussian process [observation codec](families/gaussian-process/web/observations.ts) uses sorted grid indices and integer hundredths. The packager rejects malformed scene defaults. Invalid URL values fall back to the preset.

### Lifecycle

The runtime calls `create(context)` once when opening a presentation. The [context type](runtime/api.ts) lists the model, controls, containers, abort signal and navigation helpers. Use `Family<State, Model, Driver>['create']` as its type. Keep caches and mutable state inside the returned instance. Populate the readout and legend once, then update their contents in place. Attach any custom listeners using the supplied abort signal. The instance provides these methods.

| Method | Use |
| --- | --- |
| `drawBase(frame)` | Optional. Update the full-resolution base via `frame.renderer.driver`. The runtime presents it before calling `draw`. |
| `draw({state, camera, renderer, ctx, w, h, dpr, motion, time})` | Required. Paint one frame. Dimensions use CSS pixels, `dpr` is the current drawing scale and `time` is an animation timestamp in milliseconds. |
| `describe(state)` | Refresh statistics or cached samples when settings change. Optionally return `summary` for assistive technology, `note` for a caption, `hint` for the toolbar and `disabled` for controls that currently have no effect. |
| `change(state, name)` | Apply a dependent setting before the UI refreshes. For example, choosing a new count can enable sample points. |
| `hit({x,y,type})` | Inspect a pointer in CSS pixels. Return `{cursor, tap, drag}` to select an item or capture its drag. Unhandled gestures pan or orbit. |
| `cameraSize()` | Give the camera the dimensions of a subregion so that drags track the pointer. |
| `shortcuts` | Add entries with a label, description, key bindings and an optional repeat flag. Repeatable actions receive the numeric prefix. |
| `fit(state)` | Return the zoom factor for the fit action. |
| `refine(state)` | Return true to request a final detailed frame when motion stops, even if the pixel ratio stayed constant. Use this for a coarser mesh while dragging. |
| `motionLimit(state, width)` | Return an additional pixel ratio ceiling for slower Canvas devices. |
| `dispose()` | Release family resources such as workers and observers. |

A view may provide a `style.css` beside its `index.ts`. Otherwise it inherits the family’s `web/style.css` when present. The browser loads the chosen stylesheet alongside JS and Wasm before displaying the view and removes it on disposal.

Call `pause()` before opening an editor. A custom playback control can call `setSpeed(factor)` with a positive multiplier. For a group of related views, `openWithSettings(id)` saves the current step in browser history and opens the new scene with compatible settings. The [annealing toolbar](families/annealing/web/ui.ts) demonstrates these controls.

For heavier calculations, add a family entry point at `web/worker.ts` and call `worker()` when needed. The first message contains the compiled Wasm module. Instantiate it in the worker so its memory is independent. The host terminates the worker on disposal. Handle unavailable workers and startup errors, ignore superseded results and call `refresh()` when current results arrive. The [temperature map](families/annealing/web/graph/temperature.ts) and [repeated searches](families/annealing/web/search/batch.ts) share a [queue](families/annealing/web/background.ts) with a time-sliced fallback.

For a native form below the visualization, populate `activity` in `create`. The runtime mounts it only if populated and removes it on disposal. The `practice` layout moves the primary selectors into the header and starts with the settings panel closed so the answer can sit directly under the data. Use `showSettings(true)` when the learner opens a detailed editor and `showSettings(false)` to return to the problem. `refresh()` schedules the next description and frame for local changes like feedback. Keep typed answers out of shareable state and use `focusPlot()` when leaving a form by keyboard. A view can return `mathSelection` from `describe` to select a more general equation during a question. The [tensor trainer](families/tensors/web/index.ts) illustrates this pattern.

The runtime owns the frame loop, controls, camera, resizing and disposal. It reuses the instance across direct preset changes of the same presentation and family revision. Cache samples by their actual inputs. Moving the camera should never resample. For a timeline, draw the requested `state.step` even when the user jumps backward or skips steps.

### Linked plots

Use one experiment, the shared clock and a single state snapshot for all plots. `layout: 'split'` reserves room on phones. Use the [panel helpers](rendering/panels.ts) for layout, clipping and point selection. Reuse each point’s projected position when hit testing. Call `set(name, value)` from drags and shortcuts to update native controls, shared links and rendering in sync. Setting `step` pauses playback. A range can use `limitBy: 'count'` to clamp the selected path to a numeric dropdown.

Create [`linkedPaths()`](rendering/series.ts) once to draw a stationary ensemble on the first panel. Call it from `drawBase(frame)` and reuse the returned layout in `draw` and `hit`. It redraws the paths when the driver, data, axes, size or pixel ratio changes. The [high-DPI test](tests/two-times.test.mjs) checks that starting and ending a drag draw zero new background paths.

The runtime keeps the base at full resolution while adapting the overlay. With WebGPU and WebGL2 the overlay is transparent. With Canvas the runtime copies the retained base into one opaque surface each frame. In both cases draw annotations on `ctx` without clearing the background. [`fieldPlot()`](rendering/field.ts) can display a row-major scalar field as a map or a surface in the second panel. Increment its revision when the values change.

### Rendering

Canvas works by default. Paint an opaque background and the plot with `ctx`. For acceleration, export a `renderers` object with optional factories named `webgpu`, `webgl2` and `canvas`. Import optional drivers lazily as in [the Gaussian entry point](families/probability/web/index.ts).

- Each factory receives `canvas`, `ctx` and `model`. WebGPU receives `device`, `context` and `format`. WebGL2 receives `gl` and a shader-linking helper `program(vertex, fragment)`.
- Return the drawing methods your family needs. The runtime exposes them on `renderer.driver`. The `renderer` also carries `name`, `gpu`, `canvas` and `ctx`. On GPU backends, `ctx` is a transparent overlay for labels and guides. On Canvas it is the visible plot.
- Keep GPU buffers across frames and replace them only when data changes. A device loss can change the renderer without replacing the experiment. Upload to the new driver before using it.
- The build bundles each family separately. Keep shared math under `crates/`, common browser behavior in `runtime/` and scene-specific imports inside the family. New presets require no edits to the router or global import list.

The [shared rendering modules](rendering/) provide orthographic projection, a grid and accelerated paths. A path has a fixed stride of `steps + 1` vertices. Pack each as `[x, y, z, time]` with time running from 0 to 1. Create `drawTrails()` once, pass the same array until the data change, and supply `clip` in CSS pixels for a subregion. The renderer tracks uploads separately for each driver.

Browser imports are checked during bundling. A family can import its own modules, the shared rendering library, `runtime/api.ts`, `runtime/lab.ts` and `runtime/model.ts`. The runtime can import rendering code. Rendering modules depend only on each other. Extract reusable Rust code into `crates/`. Keep module initialization safe to run in Node, since the build loads each entry point before publishing.

## Benchmarks

Each presentation exports a `benchmark` satisfying `Benchmark<State>`. Choose small and large workloads and list the sliders people will actually drag. The packager validates these fields and values against the controls. The runner adds pan, orbit and scrub cases where applicable. The benchmark is excluded from the site.

```ts
export const benchmark = {
  workload: { field: 'count', values: [8, 64] },
  sliders: [{ field: 'sigma', min: 0.2, max: 2 }],
} satisfies Benchmark<State>;
```

For keyboard changes, add `motions: [{ name: 'target', keys: ['ArrowUp', 'ArrowDown'] }]`. Choose two commands that keep making visible edits. Each key repeats for 12 frames by default. For controls with short ranges, set `hold` to a positive integer such as `2` on that motion to reverse direction before reaching a limit. Compare a cheap interaction and a costly one separately, as in the [Gaussian process replay](families/gaussian-process/web/benchmark.ts).

Run `npm run benchmark -- --scene example --headed --full` after rebuilding. Compare the same browser, device, seed and workload. The [benchmark options](README.md#measure-interaction-speed) include a JSON export for raw frame intervals. Keep timing thresholds out of shared CI runners.

## Checks before publishing

Use `npm run format` to format browser code, tools and tests. `npm run check` runs strict TypeScript, lint and format checks. Follow the [local build and test commands](README.md#local-preview). Include an analytic or deterministic model test and exercise the actual scene through the packaged website. Check 2D and 3D behavior where supported, touch and keyboard controls, share, reset and renderer fallback. The [browser helpers](tests/browser.mjs) and [walk tests](tests/walks.test.mjs) show how to do that. For performance-sensitive changes, compare identical replays using the same device and browser.

## Adding a lesson

A scene can have an optional [lesson.json](scenes/normal/lesson.json) alongside its manifest. Choose a course slug, a unique positive number within that course and a chapter heading. Write a formula, a short explanation, an experiment that uses the controls, at least two derivation steps, a prediction with distinct choices, the zero-based answer index and its explanation. Use `hint` to suggest one measurement, comparison or calculation the learner could try before answering. The same hint is available after an incorrect prediction. Save the complete answer for `why`. The build validates the lesson and generates the ordered outline and neighboring links. The lesson downloads its neighbors’ IDs and only the review titles it needs. Progress stays on the device, keyed by stable scene ID.

To show a picture and question for every lesson, add a short introductory sentence in the `gallery` field of one lesson, as in [Life](scenes/ca-life/lesson.json). The course index loads the same SVG previews as the catalog. Include this field only once per course.

The optional `review` list holds scene IDs in the same course. Pick one or two concepts that a learner opening this lesson directly might want to revisit. The build resolves the titles and rejects self-links, duplicates and missing targets. Learners can return from a review with Back, keeping their parameter values and mode.

Start each lesson with an `explore` object. Write a question in `goal` and tell the reader which control to change and what to watch in `action`. The catalog search also indexes the question, so use words a learner would know before studying the lesson. Give the example button a short `label` such as “Try σ = 2”. In `set`, include the smallest set of named values needed to reproduce the effect. Explain what changed and why in `notice`. The build checks each example against its actual controls and requires a change from the defaults. Pressing `e` applies these values together or restores the learner’s previous settings. Keep the observation valid when the learner changes other sliders or resamples.

For a chart with a few curves and small point sets, [lab](runtime/lab.ts) creates typed controls, an updating statistics panel and a Canvas view. Its setup runs once per presentation. Compute simulation data on parameter changes and draw from it on camera changes. The [chart helpers](rendering/chart.ts) provide ticks, clipping, curves, markers, histograms and inverse pointer transforms. Finish each chart with `end()`. For larger geometry use the rendering drivers described above.

For either implementation, return a live equation as `formula` and a measured result as `evidence` from the description. Keep the authored text valid across the control range, including degenerate cases. Use `?mode=theory`, `?mode=simulate`, `?mode=derive` or `?mode=challenge` after the scene ID to share a mode directly.

### Visible math

Generated presets and views reuse their source equations with `mathFrom`. This names a scene with a `math.json` file. The build typesets the formulas against the new controls and embeds them in the new manifest. Readers load only the selected scene. A local `math.json` takes precedence when the math changes. Remove `mathFrom` if the new scene has its own equations.

When several views share part of the math, define a named list in the family’s [math-groups.json](families/annealing/math-groups.json). Insert `{"include": "solver"}` as an entry in the scene’s formula array, as in [N-queens](scenes/annealing-queens/math.json). Each group contains formula rows. The build expands the list in place and checks the selectors against each view’s own controls. Presets using `mathFrom` get the expanded formulas without another request.

Put the mathematical relationships in [math.json](scenes/normal/math.json) alongside the scene. Use `[label, tex, explanation]` for a formula that always applies. For a conditional formula use `[label, tex, [field, ...values], explanation]` as in [the walk](scenes/random-walk/math.json). Keep the explanation to a few sentences. Translate an unfamiliar symbol, then tie it to a control, a marked quantity or a calculation the learner can check. Clicking a formula or pressing `f` with the plot focused opens the explanations for the current selections. All current scenes have visible formulas, including scenes outside the course.

The build uses KaTeX to produce HTML and accessible MathML. The local preview and Pages serve the same WOFF2 assets. No TeX compiler runs in the browser. On each update, the viewer changes only the live result and visibility of conditional expressions. Use the enlarged view to check readability and test a 320 px window for overflow before publishing.
