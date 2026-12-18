import type { Choice, Config, Field, Range, Scene, State, Stored, Toggle, Value } from './api.ts';
// The build and the browser use exactly the same rules for scene state.
export const pageSize = 24;
export const slug = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id);
const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const reserved = new Set(
  'v view mode step seed angle tilt zoom dx dy plot ink settings panel help camera play reset renderer sample share viewport'.split(
    ' ',
  ),
);

type Spec = Choice | Range | Toggle | Stored;
export function fields(config: Config) {
  const all: Record<string, Spec> = { ...config.parameters, ...config.display, ...config.storage };
  all.view = { options: Object.keys(config.views), value: Object.keys(config.views)[0] };
  if (config.seeded) all.seed = { min: 0, max: 0xffffffff, step: 1, value: 42 };
  if (config.timeline) {
    all.step = { min: 0, max: config.timeline.last, step: 1, value: config.timeline.start };
  }
  return all;
}

export function valid(field: Spec, value: unknown): value is Value {
  if ('accept' in field) return typeof value === 'string' && field.accept(value);
  if (field.options) return field.options.some((option) => option === value);
  if (!('min' in field)) return typeof value === 'boolean';
  if (!inRange(value, field.min, field.max)) return false;
  if (Number.isInteger(field.min) && Number.isInteger(field.step) && !Number.isInteger(value))
    return false;
  const n = (value - field.min) / field.step;
  return Math.abs(n - Math.round(n)) < 1e-6;
}

export function checkConfig(config: Config, domIds: string[] = []) {
  if (config.seeded !== undefined && typeof config.seeded !== 'boolean')
    throw new Error('Expected a boolean seeded flag');
  if (
    !object(config.views) ||
    !Object.keys(config.views).length ||
    !Object.entries(config.views).every(([k, v]) => ['2d', '3d'].includes(k) && text(v))
  ) {
    throw new Error('Expected a 2d or 3d view with a name');
  }
  const names = new Set([...reserved, ...domIds]);
  for (const group of [config.parameters, config.display, config.storage]) {
    if (group !== undefined && !object(group)) throw new Error('Invalid control group');
    for (const [id, field] of Object.entries<Field | Range | Stored | Choice>(group ?? {})) {
      if (
        !slug(id) ||
        names.has(id) ||
        names.has('out-' + id) ||
        !object(field) ||
        (group !== config.storage && !('label' in field && text(field.label)))
      )
        throw new Error('Invalid or repeated control ' + id);
      names.add(id);
      names.add('out-' + id);
      if ('accept' in field) {
        if (group !== config.storage || typeof field.accept !== 'function' || !text(field.value))
          throw new Error('Invalid stored value for ' + id);
      } else if (field.options) {
        if (
          !Array.isArray(field.options) ||
          !field.options.every((v) => text(v) || Number.isFinite(v)) ||
          new Set(field.options.map(String)).size !== field.options.length ||
          (field.labels && (field.labels.length !== field.options.length || !field.labels.every(text)))
        ) {
          throw new Error('Invalid options for ' + id);
        }
      } else if (
        typeof field.value !== 'boolean' &&
        (!Number.isFinite(field.step) ||
          field.step <= 0 ||
          !Number.isFinite(field.max) ||
          !Number.isFinite(field.min) ||
          field.max <= field.min ||
          !valid(field, field.max))
      ) {
        throw new Error('Invalid range for ' + id);
      }
      if (!valid(field, field.value)) throw new Error('Invalid default for ' + id);
    }
  }
  const specs = fields(config);
  for (const [id, spec] of Object.entries(specs)) {
    if (!('limitBy' in spec)) continue;
    const limit = spec.limitBy ? specs[spec.limitBy] : undefined;
    if (
      !limit?.options ||
      !limit.options.every((v) => typeof v === 'number' && v > spec.min && valid(spec, v)) ||
      Number(limit.value) < spec.value
    )
      throw new Error('Invalid upper bound for ' + id);
  }
  const t = config.timeline;
  if (
    t &&
    (!Number.isSafeInteger(t.last) ||
      t.last < 1 ||
      !Number.isFinite(t.rate) ||
      t.rate <= 0 ||
      !Number.isInteger(t.start) ||
      !inRange(t.start, 0, t.last))
  ) {
    throw new Error('Invalid timeline');
  }
}

export function boundFields(specs: Record<string, Spec>, state: Record<string, Value>) {
  for (const [name, spec] of Object.entries(specs)) {
    if ('limitBy' in spec && spec.limitBy)
      state[name] = Math.min(Number(state[name]), Number(state[spec.limitBy]));
  }
}

export function checkScene(scene: Scene, id: string, config: Config) {
  if (
    !object(scene) ||
    !slug(id) ||
    id === 'catalog' ||
    scene.id !== id ||
    !slug(scene.family) ||
    scene.version !== 1 ||
    !text(scene.title) ||
    !text(scene.description) ||
    !object(scene.defaults) ||
    (scene.order !== undefined && !Number.isSafeInteger(scene.order)) ||
    !Array.isArray(scene.tags) ||
    !scene.tags.every(text) ||
    (scene.presentation !== undefined && !slug(scene.presentation)) ||
    (scene.mathFrom !== undefined && (!slug(scene.mathFrom) || scene.mathFrom === id)) ||
    (scene.preview !== undefined && !slug(scene.preview))
  ) {
    throw new Error('Invalid scene description for ' + id);
  }
  const specs = fields(config);
  for (const [name, value] of Object.entries(scene.defaults)) {
    const field = specs[name];
    if (
      !Object.hasOwn(specs, name) ||
      !valid(field, value) ||
      ('limitBy' in field &&
        field.limitBy &&
        Number(value) > Number(scene.defaults[field.limitBy] ?? specs[field.limitBy].value))
    ) {
      throw new Error(id + ': invalid default for ' + name);
    }
  }
}

export function stateFrom(config: Config, scene: Scene, params = new URLSearchParams()): State {
  const result: Record<string, Value> = {};
  const specs = fields(config);
  for (const [name, field] of Object.entries(specs)) {
    result[name] = scene.defaults[name] ?? field.value;
    const raw = params.get(name);
    if (raw === null || raw === '' || (params.has('v') && params.get('v') !== String(scene.version)))
      continue;
    const value =
      'accept' in field
        ? raw
        : field.options
          ? field.options.find((option) => String(option) === raw)
          : typeof field.value === 'boolean'
            ? raw === 'true'
              ? true
              : raw === 'false'
                ? false
                : undefined
            : Number(raw);
    if (valid(field, value)) result[name] = value;
  }
  boundFields(specs, result);
  return result as State;
}
