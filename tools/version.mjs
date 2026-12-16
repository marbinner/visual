// Keep the shell, modules and Wasm ABI in sync across Pages' browser cache.
// Stamp static references only. Relative URLs still work under /visual/.
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const files = readdirSync(dist, {recursive:true, withFileTypes:true})
  .filter(entry => entry.isFile())
  .map(entry => entry.parentPath + '/' + entry.name)
  .sort();
const hash = createHash('sha256');
for (const file of files) hash.update(readFileSync(file));
const version = hash.digest('hex').slice(0,12);
for (const file of files.filter(path => /\.(js|html)$/.test(path))) {
  const source = readFileSync(file,'utf8');
  const urls = /(['"])(\.\/[\w/-]+\.(?:js|css|svg|json|wasm))\1/g;
  writeFileSync(file, source.replace(urls, `$1$2?v=${version}$1`));
}
