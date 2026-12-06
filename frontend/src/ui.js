/* ══════════════════════════════════════════════════════════════════════════
   ui.js — view state, navigation and presentation helpers
   ══════════════════════════════════════════════════════════════════════════

   The UI layer holds no domain data: every record and every derived figure
   comes from Store. What lives here is what the user sees and does — which
   screen is open, what is typed into a search box, which dialog is up, how
   a number is formatted for display.

   Store is plain JS and not reactive. `ui.tick` moves every time Store loads
   a new snapshot, and `ui.lang` every time the language changes; `derive()`
   reads both, so anything built with it recomputes when either moves.
   ══════════════════════════════════════════════════════════════════════════ */

import { computed, reactive } from 'vue';
import { I18N } from './domain/i18n.js';
import { Store } from './domain/store.js';

export { I18N, Store };

export const ui = reactive({
  tick: 0,
  lang: I18N.lang,
  mode: Store.mode,
  me: { user: '', role: 'reader', canWrite: false, isAdmin: false, signedIn: false, build: '', dev: false },
  ready: false,

  route: 'projects',
  openProjectId: null,
  openPartnerId: null,
  openClientLedgerId: null,
  openPartnerLedgerId: null,
  filterClientId: null,
  allClientLedgers: false,
  allPartnerLedgers: false,
  q: { projects: '', clients: '', partners: '', commitments: '', partnerCmts: '', cled: '', pled: '' },

  modal: null          // { kind, props } — see Modal.vue
});

/* A value derived from Store, recomputed when the books or the language change. */
export const derive = fn => computed(() => { ui.tick; ui.lang; ui.mode; return fn(); });

/* ── translation shorthand ───────────────────────────────────────────── */
export const T = (key, vars) => { ui.lang; return I18N.t(key, vars); };
export const terms = () => { ui.lang; ui.mode; return Store.terms(); };

/* ── presentation formatters ─────────────────────────────────────────── */
export const money  = v => new Intl.NumberFormat('en-IE',
  { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(v || 0));
export const money2 = v => new Intl.NumberFormat('en-IE',
  { style: 'currency', currency: 'EUR' }).format(Number(v || 0));
export const pct = v => (Number(v) || 0).toFixed(1) + '%';
/* Matches store.js's own name comparison, for finding a record the database
   just minted an id for. */
export const norm = s => String(s ?? '').trim().toLowerCase();
export const dmy = s => {
  const p = String(s || '').split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : (s || '—');
};
export const match = (q, parts) =>
  !q || parts.filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase());
export const sumOf = (xs, k) => xs.reduce((a, x) => a + x[k], 0);

/* Mutations report failure by rejecting; this puts the message in front of
   the user without every call site repeating the same try/catch.

   The `await` is not decoration. Without it a rejected write resolves to a
   truthy promise, the caller carries on as though it succeeded, and the user
   is told nothing. Every call site must `await attempt(...)`. */
export async function attempt(fn) {
  try { await fn(); return true; }
  catch (err) { alert(err.message); return false; }
}

/* ── navigation ──────────────────────────────────────────────────────── */
export function go(route) {
  ui.route = route;
  window.scrollTo(0, 0);
}
export const open = (kind, props = {}) => { ui.modal = { kind, props }; };
export const closeModal = () => { ui.modal = null; };

export function clearSelection() {
  ui.openProjectId = ui.openPartnerId = null;
  ui.openClientLedgerId = ui.openPartnerLedgerId = null;
  ui.filterClientId = null;
  ui.allClientLedgers = ui.allPartnerLedgers = false;
  Object.keys(ui.q).forEach(k => { ui.q[k] = ''; });
}

export const showProject = id => { if (Store.project(id)) open('project', { id }); };
export const showClient  = id => { if (Store.client(id)) open('client', { id }); };
export const showPartner = id => { if (Store.partner(id)) open('partner', { id }); };

export function openProject(id) { ui.openProjectId = id; closeModal(); go('commitments'); }
export function openPartner(id) { ui.openPartnerId = id; closeModal(); go('partner-commitments'); }
export function showClientProjects(id) {
  closeModal(); ui.filterClientId = id; ui.q.projects = ''; go('projects');
}
export function openPartnerLedger(id) {
  closeModal(); ui.allPartnerLedgers = false; ui.openPartnerLedgerId = id; go('partner-ledgers');
}
