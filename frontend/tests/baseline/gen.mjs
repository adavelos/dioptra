/* ══════════════════════════════════════════════════════════════════════════
   gen.mjs — regenerate the shared baseline from the current model
   ══════════════════════════════════════════════════════════════════════════

   The baseline is the app's own populated workspace (Store.sample), serialized
   through the current model and checked in as static JSON. Both test suites
   read those files: the unit suite asserts the store roll-ups they imply, the
   UI suite renders them through the real views. One artifact, two consumers.

   Why it stays honest as the app evolves:

     · the JSON is generated, never hand-typed — a changed snapshot shape
       regenerates mechanically;
     · `baseline.test.mjs` fails if the checked-in files drift from a fresh
       generation, and again if the pinned figures in `expected.mjs` stop
       matching — so updating the baseline is an explicit, reviewed step.

   Run:   node tests/baseline/gen.mjs
   ══════════════════════════════════════════════════════════════════════════ */

import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { freshStore } from './loader.mjs';

export const generate = mode => freshStore().sample(mode);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const mode of ['erga', 'ypiresies']) {
    await writeFile(
      new URL(`./${mode}.workspace.json`, import.meta.url),
      JSON.stringify(generate(mode), null, 2) + '\n'
    );
  }
  console.log('baseline regenerated');
}
