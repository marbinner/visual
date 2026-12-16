import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const base = "https://visual.test/visual/";
const pageSize = 24;

function buildModel() {
  const dir = mkdtempSync(join(tmpdir(), "visual-model-"));
  try {
    const output = join(dir, "model.wasm");
    execFileSync("rustc", [
      "--edition=2024", "--target=wasm32-unknown-unknown", "--crate-type=cdylib",
      "-Copt-level=s", "-Cstrip=symbols", "-o", output,
      fileURLToPath(new URL("./model.rs", import.meta.url)),
    ]);
    return readFileSync(output);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Only the test harness sees this map. Chromium must request each resource.
function buildSite(count, model) {
  const files = new Map();
  const add = (path, contentType, body) =>
    files.set(base + path, { contentType, body: Buffer.from(body) });
  const json = (path, data) => add(path, "application/json", JSON.stringify(data));

  add("", "text/html", `<!doctype html><link rel="icon" href="data:,">
    <script type="module">
      import { open } from "./loader.mjs";
      window.result = open(location.hash).catch(error => ({ error: error.message }));
    </script>`);
  const loader = readFileSync(new URL("./loader.mjs", import.meta.url));
  add("loader.mjs", "text/javascript", loader);
  // Two independent URLs with the same small stand-in for their model.
  for (const family of ["probability", "walks"]) {
    add(`families/${family}/model.wasm`, "application/wasm", model);
  }

  const entries = Array.from({ length: count }, (_, index) => {
    const id = index === 0 ? "gaussian" : `scene-${index + 1}`;
    const family = index % 2 === 0 ? "probability" : "walks";
    json(`scenes/${id}/scene.json`, { id, version: 1, family, s: 0.25, t: 1 });
    return { id, title: `Experiment ${index + 1}` };
  });
  for (let i = 0; i < count; i += pageSize) {
    json(`catalog/${1 + i / pageSize}.json`, entries.slice(i, i + pageSize));
  }
  return files;
}

async function visit(browser, files, hash) {
  const page = await browser.newPage({ serviceWorkers: "block" });
  const requests = [];
  try {
    await page.route("**/*", async route => {
      const url = route.request().url();
      const file = files.get(url);
      requests.push([url, file?.body.length ?? 0]);
      if (!file) return route.fulfill({ status: 404 });
      return route.fulfill(file);
    });
    await page.goto(base + hash);
    const result = await page.evaluate(() => window.result);
    return { result, requests };
  } finally {
    await page.close();
  }
}

test("direct links and the gallery have bounded downloads", async t => {
  const model = buildModel();
  const browser = await chromium.launch({ chromiumSandbox: !process.env.GITHUB_ACTIONS });
  t.after(() => browser.close());

  let baseline;
  for (const count of [1, 1_000, 10_000]) {
    const site = buildSite(count, model);
    const direct = await visit(browser, site, "#/gaussian?v=1");
    assert.deepEqual(direct.result, { id: "gaussian", correlation: 0.5 });
    assert.deepEqual(direct.requests.map(([url]) => url), [
      base, base + "loader.mjs", base + "scenes/gaussian/scene.json",
      base + "families/probability/model.wasm",
    ]);
    const gallery = await visit(browser, site, "");
    assert.equal(gallery.result.entries.length, Math.min(count, pageSize));
    assert.deepEqual(gallery.requests.map(([url]) => url), [
      base, base + "loader.mjs", base + "catalog/1.json",
    ]);

    if (count === 1) baseline = direct.requests;
    assert.deepEqual(direct.requests, baseline);
    const bytes = direct.requests.reduce((sum, [, length]) => sum + length, 0);
    t.diagnostic([
      `catalog size ${count}`, `${direct.requests.length} direct requests`,
      `${bytes} payload bytes`, `${gallery.result.entries.length} gallery entries`,
    ].join(", "));

    if (count === 10_000) {
      const last = await visit(browser, site, "#/scene-10000");
      assert.deepEqual(last.result, { id: "scene-10000", correlation: 0.5 });
      assert.equal(last.requests.length, direct.requests.length);
      assert.equal(last.requests.at(-1)[0], base + "families/walks/model.wasm");
      const missing = await visit(browser, site, "#/unknown");
      assert.equal(missing.result.error, "HTTP 404");
      assert.equal(missing.requests.length, 3);
      const invalid = await visit(browser, site, "#/../bad");
      assert.equal(invalid.result.error, "Invalid ID");
      assert.equal(invalid.requests.length, 2);
    }
  }
});
