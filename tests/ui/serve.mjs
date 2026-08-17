/* ══════════════════════════════════════════════════════════════════════════
   serve.mjs — a dependency-free static server for the browser tests
   ══════════════════════════════════════════════════════════════════════════

   The UI suite runs the real frontend over HTTP: localStorage on `file://`
   is unreliable, so the app has to be served. Playwright's `webServer` starts
   this and stops it after the run; the only tools used are node:http and
   node:fs, so no `serve` or `http-server` dependency enters the project.

   Serves the checked-in app/ directory and nothing else.

   Sends the same Content-Security-Policy the shipped Tauri window enforces,
   read straight from tauri.conf.json rather than copied by hand, so the suite
   is a *build* smoke test and not merely a browser test.

   Crucially it also reproduces what Tauri *does to* that policy. Tauri injects
   sha256 hashes into script-src/style-src at build time, and per the CSP spec
   a hash (or nonce) makes 'unsafe-inline' be ignored entirely — which silently
   disables every inline onclick="..." in app.js. Serving the raw configured
   policy misses this: it is what let this suite pass green against a CSP that
   broke the real release build. The emulation below is the whole point.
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

const conf = JSON.parse(
  await readFile(new URL('../../src-tauri/tauri.conf.json', import.meta.url), 'utf8')
);

/* Tauri appends a hash to script-src and style-src for its own bootstrap
   scripts (tauri::manager::replace_csp_nonce). Any real sha256 has the same
   effect on 'unsafe-inline', so a placeholder is faithful enough. A null csp
   — Tauri's default, and what this app ships — means no header at all. */
const SHIPPED_CSP = (() => {
  const csp = conf.app?.security?.csp;
  if (!csp) return null;
  const hash = "'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='";
  return csp
    .split(';')
    .map(part => /^\s*(script|style)-src\b/.test(part) ? `${part.trimEnd()} ${hash}` : part)
    .join(';');
})();

createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = join(ROOT, path === '/' ? 'index.html' : path);
    if (file !== ROOT && !file.startsWith(ROOT + sep)) throw new Error('outside root');
    const body = await readFile(file);
    const headers = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' };
    if (SHIPPED_CSP) headers['Content-Security-Policy'] = SHIPPED_CSP;
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(PORT, () => console.log(`serving app/ at http://localhost:${PORT}`));
