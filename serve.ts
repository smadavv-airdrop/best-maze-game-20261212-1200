// A development server for game/ (Node 22, standard library only): `node serve.ts` puts the game on
// http://localhost:8080 so it can be played without a build step or any package. It exists because
// browsers refuse to load ES modules over file://, not to serve the internet: it binds loopback,
// answers for files under game/ only, and sends the MIME types a canvas game needs.
//
//   node serve.ts             # http://localhost:8080
//   node serve.ts --port 9000
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The only directory served: game/, beside this file. */
const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));

/** Port from `--port N`, else 8080. */
function chosenPort(): number {
  const at = process.argv.indexOf('--port');
  const asked = at === -1 ? 8080 : Number(process.argv[at + 1]);
  return Number.isInteger(asked) && asked > 0 && asked < 65536 ? asked : 8080;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(root, normalize(pathname)));
  // Anything that resolves outside game/ is refused, so a crafted ../ cannot read the rest of the repo.
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  let size: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(chosenPort(), '127.0.0.1', () => {
  console.log(`game/ is on http://localhost:${chosenPort()}`);
});
