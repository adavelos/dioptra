/* ══════════════════════════════════════════════════════════════════════════
   playwright.config.mjs — the browser suite over the local-mode frontend
   ══════════════════════════════════════════════════════════════════════════

   Drives the real app/index.html with localStorage standing in for SQLite —
   the browser prototype. It exercises store.js, persistence.js's local
   backend and every render path in app.js, including the async write-through
   that the Node unit suite cannot reach. It proves nothing about Rust, which
   is tested only via `npm run dev`.

   Specs are `*.spec.mjs`, deliberately not `*.test.mjs`, so `node --test`
   (npm test) never picks them up; this runner and the unit runner own
   disjoint file sets.
   ══════════════════════════════════════════════════════════════════════════ */

import { defineConfig } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.mjs',
  fullyParallel: true,
  timeout: 30_000,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`
  },
  webServer: {
    command: 'node serve.mjs',
    port: PORT,
    reuseExistingServer: !process.env.CI
  }
});
