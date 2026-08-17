/* ══════════════════════════════════════════════════════════════════════════
   loader.mjs — loading store.js into Node without changing it
   ══════════════════════════════════════════════════════════════════════════

   store.js is an IIFE assigning a global `const Store`, written for a <script>
   tag: no exports, nothing Node can import. It is also entirely free of DOM —
   no document, no window — so the only thing missing is a way in. It does
   read i18n.js's `I18N` global (terms, month names, error strings), which is
   equally DOM-free bar a guarded, optional localStorage call, so both load
   the same way.

   `new Function` is that way. The two sources are evaluated in one scope and
   the appended `return` hands back the object store.js's IIFE built. Neither
   file is ever read as a module or edited to suit the tests, which is the
   point: these tests exercise the files that ship.

   Each call re-evaluates, so every caller gets its own WORKSPACES. Store holds
   module-level state, and sharing one instance would leak a client created in
   one test into the counts of the next.

   Shared by the unit suite and by the baseline generator, so the baseline is
   produced by exactly the same code that asserts against it.
   ══════════════════════════════════════════════════════════════════════════ */

import { readFileSync } from 'node:fs';

const I18N_SRC = readFileSync(new URL('../../app/i18n.js', import.meta.url), 'utf8');
const SRC = readFileSync(new URL('../../app/store.js', import.meta.url), 'utf8');

export const freshStore = () => new Function(`${I18N_SRC}\n${SRC}\nreturn Store;`)();
