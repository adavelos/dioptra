/* ══════════════════════════════════════════════════════════════════════════
   fixtures.mjs — what the UI suite shares: seeding, dialogs, money strings
   ══════════════════════════════════════════════════════════════════════════

   Seeding. The browser path reads its workspace from localStorage under
   `dioptra.workspaces.v1`, keyed by mode. `seedBaseline` injects the shared
   baseline (the same checked-in JSON the unit suite asserts on) before the
   page's own scripts run, so the app boots straight into imported books.
   `seedEmpty` starts from nothing for the create-adhoc specs.

   Dialogs. Every error and every destructive action goes through
   alert()/confirm(). Playwright auto-dismisses dialogs silently, so an
   unhandled one would make a failed write look like a success. The harness
   accepts by default and records every message for assertion.

   Money. The app formats with Intl NumberFormat('en-IE', EUR) — money() and
   money2() below are the same calls app.js makes, so expected strings are
   derived here, in one place, and never hard-coded in a spec.
   ══════════════════════════════════════════════════════════════════════════ */

import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const LS_KEY = 'dioptra.workspaces.v1';

/* The baseline files are Node-side, exactly as in the unit suite. */
export const baseline = mode =>
  readFileSync(new URL(`../baseline/${mode}.workspace.json`, import.meta.url), 'utf8');

/* Boot the app with the shared baseline in localStorage. */
export async function seedBaseline(page, mode) {
  const value = JSON.stringify({ [mode]: JSON.parse(baseline(mode)) });
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value),
    { key: LS_KEY, value });
}

/* Both workspaces, for mode-isolation tests that need to switch. */
export async function seedAll(page) {
  const value = JSON.stringify({
    erga: JSON.parse(baseline('erga')),
    ypiresies: JSON.parse(baseline('ypiresies'))
  });
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value),
    { key: LS_KEY, value });
}

/* Boot the app with no workspace at all. */
export async function seedEmpty(page) {
  await page.addInitScript(({ key }) => localStorage.removeItem(key), { key: LS_KEY });
}

/* Load, then wait for init(): the tools row appears only once Persistence has
   resolved, which is also when the first render has run. */
export async function openApp(page) {
  await page.goto('/');
  await expect(page.locator('#tools')).toBeVisible();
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

/* The exact formatting app.js applies — shared so a locale change updates
   every expectation in one place. */
export const eur  = v => new Intl.NumberFormat('en-IE',
  { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(v || 0));
export const eur2 = v => new Intl.NumberFormat('en-IE',
  { style: 'currency', currency: 'EUR' }).format(Number(v || 0));
