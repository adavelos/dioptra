/* ══════════════════════════════════════════════════════════════════════════
   api.js — the seam between the UI and the server
   ══════════════════════════════════════════════════════════════════════════

   store.js keeps its in-memory arrays and every calculation it already does.
   This file changes only *where the arrays come from* and *what happens after
   a mutation*: each mutating Store method is replaced by an async version that
   calls the API, receives the full workspace back, and hands it to Store.load().
   The reading half of the Store API stays synchronous, which is why render
   code needs no awaiting.

   Mutations therefore return a Promise. Every call site awaits it:

       await Store.createClient(data);

   A mutation resolves to the workspace, not to the record: the database mints
   ids, so code that needs the new row reads it out of Store afterwards.

   URLs are relative (`api/...`): the gateway serves the app under /dioptra/,
   and a root-absolute URL would reach another application.
   ══════════════════════════════════════════════════════════════════════════ */

import { I18N, Store, ui } from './ui.js';

const ws = path => `api/workspaces/${Store.mode}${path}`;

async function call(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        'Accept-Language': I18N.lang,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      redirect: 'manual'
    });
  } catch {
    throw new Error(I18N.t('errNetwork'));
  }
  /* The login session ended: the gateway answers with a redirect to the login
     page, which a fetch cannot follow usefully. Reload, and the gateway takes
     the whole page there instead. */
  if (res.type === 'opaqueredirect' || res.status === 401) {
    alert(I18N.t('errSession'));
    location.reload();
    throw new Error(I18N.t('errSession'));
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.detail) || `${res.status} ${res.statusText}`);
  return data;
}

function load(snapshot) {
  Store.load(snapshot);
  ui.mode = Store.mode;
  ui.tick++;
  return snapshot;
}

/* ── mutation map ───────────────────────────────────────────────────────
   Store method → HTTP method, path and body. Bodies are the form values as
   typed; the server turns blank amounts into zero and refuses anything that
   is not a number, so no arithmetic happens here.                        */
const MUTATIONS = {
  createClient:     d       => ['POST',   ws('/clients'), d],
  updateClient:     (id, d) => ['PUT',    ws(`/clients/${id}`), d],
  deleteClient:     id      => ['DELETE', ws(`/clients/${id}`)],

  createPartner:    d       => ['POST',   ws('/partners'), d],
  updatePartner:    (id, d) => ['PUT',    ws(`/partners/${id}`), d],
  deletePartner:    id      => ['DELETE', ws(`/partners/${id}`)],

  createProject:    d       => ['POST',   ws('/projects'), d],
  updateProject:    (id, d) => ['PUT',    ws(`/projects/${id}`), d],
  deleteProject:    id      => ['DELETE', ws(`/projects/${id}`)],

  createCommitment: d       => ['POST',   ws('/commitments'), d],
  updateCommitment: (id, d) => ['PUT',    ws(`/commitments/${id}`), d],
  deleteCommitment: id      => ['DELETE', ws(`/commitments/${id}`)],

  ensureClientLedger: projectId => ['POST', ws(`/projects/${projectId}/client-ledger`)],

  /* The `kind` argument the prototype needed is kept in the signature so call
     sites stay unchanged: a ledger or entry id identifies its own kind. */
  addEntry:    (kind, ledgerId, d)     => ['POST',   ws(`/ledgers/${ledgerId}/entries`), d],
  updateEntry: (kind, ledgerId, id, d) => ['PUT',    ws(`/entries/${id}`), d],
  removeEntry: (kind, ledgerId, id)    => ['DELETE', ws(`/entries/${id}`)],

  reset: () => ['POST', ws('/reset')]
};

for (const [method, toCall] of Object.entries(MUTATIONS)) {
  Store[method] = async (...args) => load(await call(...toCall(...args)));
}

export const Api = {
  /* Call once, before the first render: who is asking, then their books. */
  async init() {
    Object.assign(ui.me, await call('GET', 'api/me'));
    await this.reload();
    ui.ready = true;
  },

  /* Pull the active workspace into Store. Call after any mode switch. */
  async reload() {
    load(await call('GET', ws('')));
  },

  /* Replace the active workspace with an exported file's contents. Admin only. */
  async import(payload) {
    load(await call('PUT', ws(''), { ...payload, mode: Store.mode }));
  },

  /* The whole database, as one file. Admin only. */
  backup() {
    const a = document.createElement('a');
    a.href = 'api/backup';
    a.click();
  },

  /* Anyone may send feedback; the server records who and with which build. */
  async feedback(body) {
    return call('POST', 'api/feedback', body);
  }
};
