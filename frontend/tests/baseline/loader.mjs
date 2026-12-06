/* ══════════════════════════════════════════════════════════════════════════
   loader.mjs — loading store.js into Node without changing it
   ══════════════════════════════════════════════════════════════════════════

   store.js and i18n.js are ES modules the Vue app imports. Importing them here
   would share one Store between every test, because a module is evaluated
   once per process, and Store holds module-level state. Both are entirely
   free of DOM (bar i18n.js's guarded, optional localStorage call), so they are
   evaluated instead: their one `import` line and `export` keywords are
   stripped, the two sources run in one scope through `new Function`, and the
   appended `return` hands back the object store.js's IIFE built. Neither file
   is edited to suit the tests, which is the point: these tests exercise the
   files that ship.

   Each call re-evaluates, so every caller gets its own WORKSPACES. Store holds
   module-level state, and sharing one instance would leak a client created in
   one test into the counts of the next.

   Shared by the unit suite and by the baseline generator, so the baseline is
   produced by exactly the same code that asserts against it.
   ══════════════════════════════════════════════════════════════════════════ */

import { readFileSync } from 'node:fs';

const script = file => readFileSync(new URL(`../../src/domain/${file}`, import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export (const|function) /gm, '$1 ');

const I18N_SRC = script('i18n.js');
const SRC = script('store.js');

export const freshStore = () => new Function(`${I18N_SRC}\n${SRC}\nreturn Store;`)();
