/* ══════════════════════════════════════════════════════════════════════════
   loader.mjs — loading store.js into Node without changing it
   ══════════════════════════════════════════════════════════════════════════

   store.js is an IIFE assigning a global `const Store`, written for a <script>
   tag: no exports, nothing Node can import. It is also entirely free of DOM —
   no document, no window, no localStorage — so the only thing missing is a
   way in.

   `new Function` is that way. The source is evaluated in its own scope and the
   appended `return` hands back the object the IIFE built. store.js is never
   read as a module and never edited to suit the tests, which is the point:
   these tests exercise the file that ships.

   Each call re-evaluates, so every caller gets its own WORKSPACES. Store holds
   module-level state, and sharing one instance would leak a client created in
   one test into the counts of the next.

   Shared by the unit suite and by the baseline generator, so the baseline is
   produced by exactly the same code that asserts against it.
   ══════════════════════════════════════════════════════════════════════════ */

import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../../app/store.js', import.meta.url), 'utf8');

export const freshStore = () => new Function(`${SRC}\nreturn Store;`)();
