# Cellular automata and simulations

[Choose a simulation in the gallery](https://marbinner.github.io/visual/#/catalog?course=cellular-automata). Each opens at an interesting point in its history. Press **Space** to play, or **r** to run from the beginning.

## What should I watch?

| Experiment | A prediction to test |
| --- | --- |
| [Conway’s Life](https://marbinner.github.io/visual/#/ca-life?initial=1&step=0) | Advance four ticks with `4.`. The five live cells return to the same shape, shifted one square down and right. Try it again with the Birth and Survival rows changed. |
| [Elementary rules](https://marbinner.github.io/visual/#/ca-elementary) | Change the 100 output in Rule 90. Only one bit in the rule number changes. How many rows can you see the difference in? |
| [Brian’s Brain](https://marbinner.github.io/visual/#/ca-brain?initial=2&step=0&zoom=4) | Use Spark to draw two horizontally adjacent bright cells. Each of the four sites immediately above and below the pair sees two sparks. Step once and see which cells fire and which must rest. |
| [Cyclic waves](https://marbinner.github.io/visual/#/ca-cyclic?step=0) | Press Space. Watch how the random mosaic develops organized waves. Choose four neighbors, then require five votes. Can any site advance? |
| [Langton’s ant](https://marbinner.github.io/visual/#/ca-ant?step=10800) | Read the ant’s position and direction. Press **+104** three times. What stays the same and what moves? The highway eventually meets the edge of this finite board. |
| [Forest fire](https://marbinner.github.io/visual/#/ca-forest?initial=1&step=0&growth=0&lightning=0&density=74) | Play a single front through a forest. Try **Sparse**, then **Dense**. The random draws are identical, so a tree in the sparse forest is also present in the dense forest at time zero. |
| [Sandpile](https://marbinner.github.io/visual/#/ca-sandpile?initial=2&pile=100&rain=0&step=0) | Most sites hold three grains. Step until the expanding avalanche hits an edge. Which is the first step where the number of grains decreases? |
| [Reaction–diffusion](https://marbinner.github.io/visual/#/ca-reaction?initial=1&feed=260&kill=610&step=0&zoom=2) | Play the single elongated patch. Inspect it at ticks 220 and 480. Compare **Mitosis** with **Worms**. Which shape grows by splitting? |
| [Wave interference](https://marbinner.github.io/visual/#/ca-waves?initial=2&period=14&step=236) | Pick Wall and draw across one of the two openings. How long does the far side take to respond? Disturbances already past the wall keep moving. |
| [Flocking](https://marbinner.github.io/visual/#/ca-flock) | Choose **Drift**, then **School**. Compare order near the tracked agent with order across the entire flock. Two internally aligned groups can have opposite headings. |

## Edit a run

Focus the board by tabbing to it or choosing a tool and tapping a site. The bottom strip shows the color key and current tick.

* **Tool** changes what a click or drag does. A paint stroke pauses time and changes the displayed tick. Press Space to resume. Choose **Pan** or use `h j k l` to move the camera. Wheel or pinch to zoom and press `0` to fit.
* **Probe** inspects without writing. Press `i` to start at the center, then use arrow keys to move one cell. The small inset magnifies the local neighborhood on grid simulations. Press `b` for the starting brush, or `[` and `]` to change tools.
* Use `,` and `.` to step, `g` and `G` to visit the endpoints, and the **Speed** menu to change playback. A single tick means one synchronized update or, for the ant, one move per ant. A speed change leaves the underlying evolution intact.
* `u` removes a whole stroke. **Clear edits** keeps the starting pattern and rule. To draw Life from scratch choose **Blank**, clear edits and press `g`. Drawing after rewinding replaces strokes from later ticks.
* Parameters describe the entire run. Changing a rule rebuilds the same history under the new rule, including strokes at their original times. **Share** copies the setup, seed where applicable, current step, camera and strokes. Brush and probe selection stay local. Stroke data are capped at 3,600 characters so the history fits in a short URL. The toolbar indicates when to undo or clear edits.
* Press `e` for a guided comparison and `f` to unpack the equations. Use `{` and `}` to move between lessons. Each challenge includes a hint and an explanation.

## How the models differ

[Life](https://mathworld.wolfram.com/Life.html), Brian’s Brain, cyclic waves and forest fire use synchronous site updates. Life uses all eight neighbors. Fire uses four. A neighborhood in the [elementary automaton](https://mathworld.wolfram.com/ElementaryCellularAutomaton.html) consists of the site and the immediately adjacent left and right sites. The gold row is the most recent. The picture scrolls after 120 rows.

[Langton’s ant](https://mathworld.wolfram.com/LangtonsAnt.html) modifies tiles one at a time. The grid simulations wrap except for the sandpile, which loses grains at open edges, and the wave tank, which fixes the boundaries at zero. Sand is batched so a site of height 13 sends three grains to each neighbor in one tick. The fire experiment is a toy spread model with independent local planting and ignition trials.

The [Gray–Scott model](https://www.karlsims.com/rd.html) uses a nine-point diffusion stencil and an explicit unit step. The B concentration drives the color map. Feed and removal are in ten-thousandths in links. In the wave tank, a four-neighbor finite difference updates signed height. The speed control stays below the two-dimensional stability limit of this discretization. [Flocking](https://www.red3d.com/cwr/boids/) uses continuous positions and unit headings on a wrapping domain. Separation acts below a distance of √8 and alignment and cohesion within ten grid units. The force tools redirect headings within 13 grid units.

## Implementation

[The Rust model](src/lib.rs) stores periodic snapshots of the lattice, random generator, agents, previous wave heights and counters. Rewind restores the nearest earlier snapshot and replays intervening updates. Small step reversals reuse recent states. A time-stamped [edit log](web/model.ts) keeps drawing reproducible. Each long seek runs in batches, showing intermediate progress and accepting new input between frames. The [renderer](web/draw.ts) scales a cached bitmap of the field and adds overlays. It does no simulation work when the camera moves.

Run `cargo test -p automata`, `npm run build` and `node --test tests/automata.test.mjs`. Measure interactions with `npm run benchmark -- --scene ca-life --browser firefox`.
