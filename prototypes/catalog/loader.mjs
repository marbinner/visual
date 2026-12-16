// Direct links can resolve a scene without consulting the gallery.
function slug(value) {
  if (typeof value !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(value)) {
    throw new Error("Invalid ID");
  }
  return value;
}

async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function open(hash) {
  if (!hash) {
    const entries = await json("./catalog/1.json");
    return { entries };
  }

  if (!hash.startsWith("#/")) throw new Error("Invalid route");
  const id = slug(hash.slice(2).split("?")[0]);
  const scene = await json(`./scenes/${id}/scene.json`);
  if (scene.id !== id || scene.version !== 1) throw new Error("Invalid scene");
  const family = slug(scene.family);
  const { instance } = await WebAssembly.instantiateStreaming(
    fetch(`./families/${family}/model.wasm`),
  );
  return { id, correlation: instance.exports.correlation(scene.s, scene.t) };
}
