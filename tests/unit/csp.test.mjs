/* ══════════════════════════════════════════════════════════════════════════
   csp.test.mjs — a CSP and app.js's inline handlers cannot coexist
   ══════════════════════════════════════════════════════════════════════════

   app.js wires most of its buttons with plain onclick="..." attributes — the
   month picker, every modal close button, every grid row, every inline
   edit/delete. Whether those run at all is decided by tauri.conf.json, and
   the interaction is not the obvious one:

     Setting *any* csp makes Tauri inject sha256 hashes into script-src at
     build time (tauri::manager::replace_csp_nonce). Per the CSP spec, once a
     hash or nonce is present, 'unsafe-inline' is ignored. So adding
     'unsafe-inline' does not rescue the inline handlers — nothing does. The
     only working configurations are csp: null, or no inline handlers.

   This bit twice. `npm run dev` relaxes the CSP, so the app worked there while
   every one of those buttons was dead in `npm run build`. A configured CSP
   also needs connect-src to permit http://ipc.localhost, or Tauri's IPC
   degrades to postMessage for every command.

   No browser here — see tests/ui/csp.spec.mjs for the clicking. This asserts
   the config invariant in milliseconds, so a re-added CSP fails at `npm test`
   rather than on a Windows build days later.
   ══════════════════════════════════════════════════════════════════════════ */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const usesInlineHandlers = () => /\bon(click|submit|input|change)="/.test(read('../../app/app.js'));

test('app.js still relies on inline event handlers', () => {
  // The premise for the assertion below. If this ever goes false because the
  // UI moved to addEventListener throughout, this file and the csp: null it
  // guards can both be revisited.
  assert.ok(usesInlineHandlers(), 'expected app.js to still contain inline on*="..." handlers');
});

test('no CSP is configured, because inline handlers cannot survive one', () => {
  const conf = JSON.parse(read('../../src-tauri/tauri.conf.json'));
  const csp = conf.app?.security?.csp ?? null;

  assert.equal(
    csp, null,
    `tauri.conf.json sets a CSP (${JSON.stringify(csp)}), but app.js still uses inline ` +
    `on*="..." handlers. Tauri injects sha256 hashes into script-src, which makes the ` +
    `browser ignore 'unsafe-inline' — so those handlers will be silently dead in ` +
    `\`npm run build\` while \`npm run dev\` keeps working. Convert them to ` +
    `addEventListener before re-adding a CSP, and give it a connect-src that allows ` +
    `http://ipc.localhost or Tauri's IPC falls back to postMessage.`
  );
});
