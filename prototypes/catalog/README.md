# Catalog loading experiment

Can someone open one visualization without downloading information about thousands of others?

The test compiles a tiny [Rust model](model.rs) to WebAssembly. It builds synthetic static files in memory for catalogs of 1, 1,000 and 10,000 scenes. Playwright supplies those files to a fresh Chromium context at the project path `/visual/` for each visit. The [loader](loader.mjs) runs in the browser.

## Run locally

Use Node.js 22, npm and a Rust toolchain with the 2024 edition. From the repository root run

```sh
rustup target add wasm32-unknown-unknown
npm ci
npx playwright install chromium
node --test prototypes/catalog/catalog.test.mjs
```

## What a pass means

- Opening `#/gaussian?v=1` requests the same four resources with identical response body sizes at each scale. They are the HTML document, loader, scene description and selected family's Wasm module.
- The browser executes the module and gets a correlation of 0.5 for Brownian motion at times 0.25 and 1.
- The gallery loads up to 24 entries and zero Wasm modules. The last scene in the largest catalog resolves directly to a separate family URL. Unknown and malformed IDs stop before model loading.

The test prints uncompressed fixture body sizes. Both family URLs use identical tiny model code. The test measures how catalog size affects initial requests. Rendering, real model sizes, thumbnails, network latency, memory after repeated navigation and GitHub Pages hosting need separate checks.
