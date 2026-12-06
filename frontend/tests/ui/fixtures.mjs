/* ══════════════════════════════════════════════════════════════════════════
   fixtures.mjs — what the UI suite shares: seeding, dialogs, money strings
   ══════════════════════════════════════════════════════════════════════════

   Seeding. The suite runs the built app against the real backend (see
   playwright.config.mjs), on a database of its own. `seedBaseline` imports the
   shared baseline (the same checked-in JSON the unit suite and the backend
   suite assert on) through the API, exactly as the import button would, so
   the app boots straight into those books. `seedEmpty` clears both
   workspaces. The tests share one database, so they run one at a time.

   Dialogs. Every error and every destructive action goes through
   alert()/confirm(). Playwright auto-dismisses dialogs silently, so an
   unhandled one would make a failed write look like a success. The harness
   accepts by default and records every message for assertion.

   Money. The app formats with Intl NumberFormat('en-IE', EUR) — eur() and
   eur2() below are the same calls ui.js makes, so expected strings are
   derived here, in one place, and never hard-coded in a spec.
   ══════════════════════════════════════════════════════════════════════════ */

import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

/* The baseline files are Node-side, exactly as in the unit suite. */
export const baseline = mode =>
  readFileSync(new URL(`../baseline/${mode}.workspace.json`, import.meta.url), 'utf8');

const put = (page, mode, body) => page.request.put(`api/workspaces/${mode}`, { data: body })
  .then(r => expect(r.ok(), `seeding ${mode}`).toBeTruthy());
const clear = mode => page => page.request.post(`api/workspaces/${mode}/reset`)
  .then(r => expect(r.ok(), `clearing ${mode}`).toBeTruthy());

/* The shared baseline in one workspace, the other one empty. */
export async function seedBaseline(page, mode) {
  await seedEmpty(page);
  await put(page, mode, JSON.parse(baseline(mode)));
}

/* Both workspaces, for mode-isolation tests that need to switch. */
export async function seedAll(page) {
  await put(page, 'erga', JSON.parse(baseline('erga')));
  await put(page, 'ypiresies', JSON.parse(baseline('ypiresies')));
}

/* No books at all. */
export async function seedEmpty(page) {
  await clear('erga')(page);
  await clear('ypiresies')(page);
}

/* Sign in as someone, the way the gateway says so after the Authelia login. */
export async function signIn(page, user, groups) {
  await page.setExtraHTTPHeaders({ 'Remote-User': user, 'Remote-Groups': groups });
}

/* Load, then wait for init(): the signed-in line appears only once the account
   and the books have arrived, which is also when the first render has run. */
export async function openApp(page) {
  await page.goto('./');
  await expect(page.locator('#buildStamp')).toBeVisible();
}

/* Accept every dialog, remember every message, hand them back for assertion. */
export function dialogs(page) {
  const seen = [];
  page.on('dialog', d => {
    seen.push(d.message());
    d.accept();
  });
  return { last: () => seen[seen.length - 1], all: () => [...seen] };
}

/* The exact formatting ui.js applies — shared so a locale change updates
   every expectation in one place. */
export const eur  = v => new Intl.NumberFormat('en-IE',
  { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(v || 0));
export const eur2 = v => new Intl.NumberFormat('en-IE',
  { style: 'currency', currency: 'EUR' }).format(Number(v || 0));
