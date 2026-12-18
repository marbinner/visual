// Match the project subdirectory and MIME types on Pages for browser tests.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.mid': 'audio/midi',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};

export function preview(port = 0, root = fileURLToPath(new URL('../dist/', import.meta.url))) {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/' || path === '/visual') {
      res.writeHead(302, { location: '/visual/' }).end();
      return;
    }
    const name = path === '/visual/' ? 'index.html' : path.slice('/visual/'.length);
    const type = types[extname(name)];
    if (path.startsWith('/visual/') && type && /^[a-z0-9_/-]+\.[a-z0-9]+$/i.test(name)) {
      try {
        const body = await readFile(join(root, name));
        res
          .writeHead(200, {
            'content-type': type,
            'content-length': body.length,
            'cache-control': 'no-store',
          })
          .end(body);
        return;
      } catch (error) {
        if (error.code !== 'ENOENT') console.error(error);
      }
    }
    res.writeHead(404).end('Missing file');
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/visual/` });
    });
  });
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const { url } = await preview(Number(process.env.PORT || 8080));
  console.log(url);
}
