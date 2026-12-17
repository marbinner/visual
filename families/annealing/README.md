# Simulated annealing

[Open the course](https://marbinner.github.io/visual/#/catalog?course=simulated-annealing) or jump into an experiment below. Each lesson starts with a question. Make a prediction, press **e** with the plot focused, then press **e** again to restore your settings. Click a formula or press **f** for an explanation.

## Three experiments to start with

1. [Take one move](https://marbinner.github.io/visual/#/annealing). At C the proposal is E, a climb from 4 to 6. At temperature 2 the chance of accepting this particular proposal is about 36.8%. E is one of three neighbors, so the chance of **moving** from C to E is about 12.3%. Press **Step**. Use the menu below the graph to see what happened in [the matrix](https://marbinner.github.io/visual/#/annealing-matrix).
2. [Choose a target and deadline](https://marbinner.github.io/visual/#/annealing-temperature). With the original graph, start A and target G, the best fixed temperature on the grid is 3.2 at step 40 and 1.2 at step 512. Change **Inside now** to **Ever visited**. A path that enters G and leaves it counts only for the second event. Click nodes to define a different target.
3. [Compare 64 searches](https://marbinner.github.io/visual/#/annealing-success). On the 12-city example with seeds 42–105, 29 greedy tours and 22 annealing tours reach the optimum by step 512. By step 4096 every annealing run has visited an optimal tour and 62 are still optimal. Greedy has 29. Change the instance or budget before generalizing from these numbers.

## How a graph becomes a search

Each vertex is a complete candidate solution. Its energy $E_i$ is the cost to minimize. An edge is an allowed edit. In [the cut cube](https://marbinner.github.io/visual/#/annealing-cut-space), the right picture shows four vertices of the problem. A node in the left picture describes a whole assignment of those vertices to sides. Fixing the first vertex leaves three free bits and eight states. Flip a vertex to move along a cube edge.

The graph labs keep eight nodes visible so you can inspect every transition. **Edit graph** changes any of the 28 undirected links and sets integer energies from 0 through 15. Disconnected components and isolated states are allowed. Press **v** to see height as energy. A selected region $S$ is any subset of the nodes, including a disconnected set. Edges within the set form its induced subgraph.

### What does a step mean?

At step $t$ the position is $X_t$. Propose $j$ from $q(i,\cdot)$ and accept with probability $a_t(i,j)$. The matrix shown at step $t$ describes the move **out of** that step. For distinct $i,j$,

$$
P_t(i,j)=q(i,j)a_t(i,j),\qquad
P_t(i,i)=q(i,i)+\sum_{j\ne i}q(i,j)(1-a_t(i,j)).
$$

The diagonal includes self proposals and rejected moves. With **Equal edge**, each edge has probability $1/d_{\max}$ and the spare probability proposes staying put. **Neighbors + MH** proposes uniformly among actual neighbors and corrects for the degree difference. An isolated node stays put.

[Compare the acceptance rules](https://marbinner.github.io/visual/#/annealing-acceptance) by dragging the energy change $\Delta=E_j-E_i$ across zero. For a positive temperature, the corrected ratio on an edge is

$$
r=\exp(-\Delta/T_t)\frac{q(j,i)}{q(i,j)}.
$$

| Rule | Chance of accepting a proposal |
| --- | --- |
| Metropolis | $\min(1,r)$ |
| Barker | $r/(1+r)$ |
| Lazy Metropolis | $\min(1,r)/2$ |
| Threshold | 1 if $\Delta\le T_t$, otherwise 0 |
| Greedy | 1 if $\Delta\le 0$, otherwise 0 |

At zero temperature use the limit from above. For a tie the energy factor is one. Only the first three rules use the proposal ratio. **Neighbors only** intentionally omits the ratio. On a connected graph with edges, this changes the stationary weights of the three thermal rules from $e^{-E_i/T}$ to $d_i e^{-E_i/T}$ at fixed positive temperature. Try [the flat star](https://marbinner.github.io/visual/#/annealing-equilibrium), where all eight energies are equal. The hub gets half the mass without correction.

### Where will a walk be?

Start a probability row vector $\mu_0$ at the chosen node. Propagate it with $\mu_{t+1}=\mu_tP_t$. The graph labs compute these finite-time probabilities with double-precision arithmetic. The gold dot is one reproducible realization. Resampling changes the realization and preserves the probabilities.

| Question | What to inspect |
| --- | --- |
| How likely is the region **now**? | [Region mass](https://marbinner.github.io/visual/#/annealing-region) sums $\mu_t(i)$ over $i\in S$. |
| Was it **ever visited**? | Propagate the remaining mass that has avoided $S$. Count its first entries, including any mass that started inside. |
| Why is occupancy changing? | [Boundary flow](https://marbinner.github.io/visual/#/annealing-flow) shows $\mu_t(i)P_t(i,j)$ on crossing edges. Inflow minus outflow is the change in occupancy for one step. |
| What if the temperature stayed fixed? | [Equilibrium](https://marbinner.github.io/visual/#/annealing-equilibrium) compares the actual law with the frozen reference and measures total variation. For greedy and threshold the Gibbs curve is only a reference. |
| Why is a low-energy region hard to reach? | [Barriers](https://marbinner.github.io/visual/#/annealing-barriers) finds a route with the lowest possible peak energy. A barrier alone cannot tell you a hitting probability. Try the shortcut. |
| Which nodes are promising **from here**? | [Forecast the finish](https://marbinner.github.io/visual/#/annealing-forecast) starts with $V_{512}(i)=\mathbf1\{i\in S\}$ and works backward via $V_t=P_tV_{t+1}$. Each ring is a separate forecast. The weighted average $\mu_t V_t$ is the same at every step. |
| What can I infer from a few paths? | [Many walks](https://marbinner.github.io/visual/#/annealing-ensemble) compares 1–512 seeded walks with the exact probability $p_t$. The band is one pointwise standard error $\sqrt{p_t(1-p_t)/n}$. |

In the four **Following probability** lessons, **Time window** zooms the chart around the selected step. The bottom timeline still spans all 512 moves.

Even a stationary distribution need not describe a particular run after many moves. Try [the flat ring](https://marbinner.github.io/visual/#/annealing-region?network=flat&start=0&region=85&step=12&span=32&rule=metropolis). Every move changes parity, so the probability of being in A, C, E or G alternates between zero and one. Switch to Lazy Metropolis. For more on reversibility, periodicity and total variation see [Levin and Peres, Markov Chains and Mixing Times](https://pages.uoregon.edu/dlevin/MARKOV/mcmt2e.pdf).

The [equilibrium experiment](https://marbinner.github.io/visual/#/annealing-equilibrium) separates two distances. The plot compares the current distribution with the reference. **One-step drift** measures $d_{\mathrm{TV}}(\pi P_t,\pi)$, the change from applying this step’s transition matrix to the reference itself. With **Flat star** and **Neighbors only**, switch from Barker to Greedy. The reference becomes uniform. All seven leaves send their mass to the hub, which goes from 1/8 to 7/8 in one move. That gives 75% drift.

### Can one region act like a single state?

[When a region has memory](https://marbinner.github.io/visual/#/annealing-memory) tracks only whether a walk is inside the selected region. Call this label $Y_t$. At step 40, starting from A at fixed temperature 2, consider the walks inside E–H.

| What you know | Share of all walks | Chance of leaving next |
| --- | ---: | ---: |
| Just entered from A–D | 1.26% | 33.33% |
| Already inside at step 39 | 31.76% | 0.63% |
| Inside now, earlier side hidden | 33.02% | 1.87% |

Every arrival must be at E, the only exit. Most of the other walks are farther from that exit. Knowing $Y_{39}$ changes the prediction for $Y_{41}$ even after fixing $Y_{40}=1$. The sequence of labels therefore fails the Markov property. The original node walk remains Markov.

For a node $j$ in $S$, add its exit probabilities $e_j=\sum_{k\notin S} P_t(j,k)$. Each row of the table averages these values with its own distribution over $j$. For the pooled row this gives $F_{\rm out}/\mu_t(S)$. The calculation normalizes the node probabilities before averaging, which keeps the prediction stable even for tiny groups. A dash marks a group with zero computed probability. Extremely small masses can round to zero in double precision.

Try **a flat ring** with A, B, E and F selected. Every node has one neighbor on each side. No matter how you arrived, either side gives a 50% chance of switching. More generally, at a fixed temperature the [lumpability criterion of Kemeny and Snell, Theorem 6.3.2](https://math.pku.edu.cn/teachers/yaoy/Fall2011/Kemeny-Snell_Chapter6.3-4.pdf#page=2) checks that the chance of crossing is constant within each side. The two constants can differ. During cooling, satisfying this condition at each step gives a two-state chain with time-dependent transition probabilities.

### When should you cool?

[Compare six schedules](https://marbinner.github.io/visual/#/annealing-schedules). Write $u=t/h$ where $h$ gives the first halving time for each cooling curve. The table gives the multiplier of $T_0$.

| Fixed | Geometric | Linear | Logarithmic | Inverse | Reheat |
| --- | --- | --- | --- | --- | --- |
| $1$ | $2^{-u}$ | $\max(0,1-u/2)$ | $1/(1+\log_2(1+u))$ | $1/(1+u)$ | $2^{-(u\bmod 5)}$ |

[Reverse the first 128 temperatures](https://marbinner.github.io/visual/#/annealing-order). At step 128 the two experiments share the same future transition rules. Their earlier products of matrices can still put them in different valleys. **Max gap** selects all the nodes where the forward law exceeds the reversed law. Their combined difference realizes the total variation distance. After the two schedules rejoin this maximum cannot grow, even when the difference for a particular region grows.

The [temperature map](https://marbinner.github.io/visual/#/annealing-temperature) compares 241 initial temperatures on a grid with spacing 0.05. A highlighted setting is one optimum **on that grid** for the current deadline and score. Long-run convergence of annealing depends on assumptions about the graph and the cooling rate. [Hajek’s result](https://web.mit.edu/6.435/www/Hajek88.pdf) relates logarithmic cooling to the depth of the traps under the paper’s hypotheses. It gives no finite-budget guarantee here.

## From eight states to combinatorial search

In the larger problems the program generates neighboring states on demand. Each solver runs 4096 proposals. For a given instance and seed, the chosen search and greedy begin with the same solution and try the same random edits. Once their solutions differ, the same edit may change the cost quite differently. Greedy accepts every improvement and tie.

| Problem | Energy | Moves | Reference |
| --- | --- | --- | --- |
| [Traveling salesman](https://marbinner.github.io/visual/#/annealing-tsp) | Closed tour length with distances rounded to integers | Reverse a segment or swap two stops | Exact through 12 cities via Held–Karp. Larger tours show a lower bound from a spanning tree and two connecting edges. |
| [N-queens](https://marbinner.github.io/visual/#/annealing-queens) | Attacking diagonal pairs | Swap any two rows or only adjacent rows | Zero for the supported board sizes |
| [Max-Cut](https://marbinner.github.io/visual/#/annealing-maxcut) | Total uncut weight | Flip one vertex or allow pairs too | Enumerate cuts with one vertex pinned |
| [Number partitioning](https://marbinner.github.io/visual/#/annealing-partition) | Absolute difference of the two totals | Move one item or allow pairs too | Exact subset sum |
| [Graph coloring](https://marbinner.github.io/visual/#/annealing-coloring) | Edges with matching endpoint colors | Shift one color or allow pairs too | Zero by construction |

Try a single example with **Climb**, **Best** and **End**. Then use **64 runs**. Moving the cost limit selects a subgraph of all solutions with energy at most that limit. **Ever hit** counts searches whose best cost so far meets the limit. **Inside now** uses the current solution. For greedy those events coincide. The diagram follows the first seed. The chart counts that seed and the next 63, wrapping at 32 bits. These are empirical frequencies on one instance.

The original connection between statistical mechanics and combinatorial search is developed in [Kirkpatrick, Gelatt and Vecchi, Optimization by Simulated Annealing](https://pubmed.ncbi.nlm.nih.gov/17813860/).

## Controls

Focus the plot first. Press `?` for the available actions in the current lesson.

| Keys | Effect |
| --- | --- |
| `Space`, `,`, `.` | Play or pause, move backward or forward by one step |
| `g`, `G`, `r`, `R` | Start, end, replay, resample |
| `v`, `h j k l`, `0` | Switch graph view, pan or orbit, fit |
| `[`, `]`, `a` on a graph | Change start node, open the graph editor when available |
| `←`, `→` in Acceptance | Probe a smaller or larger cost difference |
| `a`, `u`, `b`, `c`, `w` in a solver | Preview, inspect an accepted climb, jump to the run’s best solution, compare greedy, toggle 64 runs |
| `e`, `f`, `m`, `{`, `}` | Guided change, equations, next learning mode, previous or next lesson |

## Implementation and checks

- [Rules and schedules](src/kernel.rs) are shared by [the graph model](src/graph.rs) and [the solvers](src/search/mod.rs). Playback and scrubbing read saved trajectories. The [sparse graph calculation](src/graph/curve.rs) avoids building unused matrix histories for comparisons.
- [The worker](web/worker.ts) uses a separate Wasm instance for the heatmap and repeated searches. The [queue](web/background.ts) keeps the newest request during a drag. If a worker cannot start, the same calculation yields between short batches. Selecting another deadline or cost threshold reuses the results.
- [Graph tests](../../tests/annealing.test.mjs) independently propagate probabilities, check region flows, compare forward and backward calculations and exercise editing, sampling and worker fallback. [Search tests](../../tests/annealing-search.test.mjs) check costs, records, shared proposals, the four-vertex cube and repeated trials.

From the [repository root](../../README.md#local-preview), run

```sh
cargo test --locked -p annealing
npm run build
node --test --test-concurrency=1 tests/annealing.test.mjs tests/annealing-search.test.mjs
```
