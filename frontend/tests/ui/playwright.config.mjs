/* ══════════════════════════════════════════════════════════════════════════
   playwright.config.mjs — the browser suite over the built app and the backend
   ══════════════════════════════════════════════════════════════════════════

   Drives the built frontend (frontend/dist, `npm run build` first) served by
   the real backend on a throwaway database in tests/ui/.data/. It exercises
   store.js, the API client, every screen and the server behind them. It runs
   without the gateway: with no identity headers the caller is the local
   admin, and a spec that needs another role sends the headers itself
   (fixtures.mjs `signIn`).

   The specs share that one database, so they run one at a time.

   Specs are `*.spec.mjs`, deliberately not `*.test.mjs`, so `node --test`
   never picks them up; this runner and the unit runner own disjoint files.
   ══════════════════════════════════════════════════════════════════════════ */

import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.DIOPTRA_UI_TEST_PORT || 4173);
const here = p => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.mjs',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`
  },
  webServer: {
    command: `rm -rf "${here('.data')}" && cd "${here('../../../backend')}" && ` +
      `DIOPTRA_ENV=dev DIOPTRA_BUILD=2.0.0-uitest DIOPTRA_DB_PATH="${here('.data/ui.sqlite3')}" ` +
      `DIOPTRA_STATIC_DIR="${here('../../dist')}" ` +
      `uv run uvicorn dioptra.app:create_app --factory --host 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/health`,
    reuseExistingServer: false
  }
});
