import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import katex from 'katex';

// The TeX compiler is a build dependency only. Keep local font files behind
// the stylesheet so a direct link downloads just the faces its formulas use.
export function addMathAssets(shell) {
  const dir = dirname(fileURLToPath(import.meta.resolve('katex')));
  const css = readFileSync(join(dir, 'katex.min.css'), 'utf8').replace(
    /,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\)/g,
    '',
  );
  shell.set('math/katex.css', Buffer.from(css));
  shell.set('math/license.txt', readFileSync(join(dir, '..', 'LICENSE')));
  for (const file of readdirSync(join(dir, 'fonts'))) {
    if (file.endsWith('.woff2')) shell.set('math/fonts/' + file, readFileSync(join(dir, 'fonts', file)));
  }
}

export function typeset(id, expressions, config, fragments = new Map()) {
  if (expressions === undefined) return;
  if (!Array.isArray(expressions) || expressions.length === 0)
    throw new Error(id + ': expected math expressions');
  return expressions.map((pair) => {
    if (
      !Array.isArray(pair) ||
      ![2, 3, 4].includes(pair.length) ||
      pair.slice(0, 2).some((v) => typeof v !== 'string' || !v.trim())
    )
      throw new Error(id + ': invalid math expression');
    const [label, tex, third, fourth] = pair;
    const condition = Array.isArray(third) ? third : undefined;
    const reading = condition ? fourth : third;
    if (
      (!condition && pair.length === 4) ||
      (reading !== undefined && (typeof reading !== 'string' || !reading.trim()))
    )
      throw new Error(id + ': invalid formula explanation');
    if (condition) {
      const [field, ...values] = condition;
      const options =
        config?.parameters?.[field]?.options ??
        config?.display?.[field]?.options ??
        config?.storage?.[field]?.options;
      if (!options || !values.length || !values.every((v) => options.includes(v)))
        throw new Error(id + ': invalid equation selector');
    }
    try {
      // Reuse markup across presets. Each view still validates its own controls and notes.
      const html =
        fragments.get(tex) ??
        katex.renderToString(tex, {
          trust: false,
          strict: 'error',
          throwOnError: true,
          output: 'htmlAndMathml',
          maxExpand: 500,
        });
      fragments.set(tex, html);
      if (reading) return [label, html, condition ?? null, reading];
      return condition ? [label, html, condition] : [label, html];
    } catch (error) {
      throw new Error(id + ' / ' + label + ' has invalid TeX: ' + error.message);
    }
  });
}
