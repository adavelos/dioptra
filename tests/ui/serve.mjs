/* ══════════════════════════════════════════════════════════════════════════
   serve.mjs — a dependency-free static server for the browser tests
   ══════════════════════════════════════════════════════════════════════════

   The UI suite runs the real frontend over HTTP: localStorage on `file://`
   is unreliable, so the app has to be served. Playwright's `webServer` starts
   this and stops it after the run; the only tools used are node:http and
   node:fs, so no `serve` or `http-server` dependency enters the project.

   Serves the checked-in app/ directory and nothing else.
   ══════════════════════════════════════════════════════════════════════════ */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../app', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.json': 'application/json'
};
const PORT = Number(process.env.PORT || 4173);

createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = join(ROOT, path === '/' ? 'index.html' : path);
    if (file !== ROOT && !file.startsWith(ROOT + sep)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(PORT, () => console.log(`serving app/ at http://localhost:${PORT}`));
