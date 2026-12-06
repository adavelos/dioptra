/* ══════════════════════════════════════════════════════════════════════════
   roles.spec.mjs — what each role sees and may do
   ══════════════════════════════════════════════════════════════════════════

   The role comes from the login groups the gateway forwards. The backend is
   what refuses (backend/tests/test_api.py); these specs check that the
   screens match it, so nobody is offered a button that can only fail.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, expect } from '@playwright/test';
import { seedBaseline, signIn, openApp } from './fixtures.mjs';

test('a reader sees the books, a read-only notice, and no way to change them', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await signIn(page, 'logistis', 'dioptra-readers');
  await openApp(page);

  await expect(page.locator('.readonly')).toBeVisible();
  await expect(page.getByText('Apartment Block Renovation')).toBeVisible();
  await expect(page.locator('[data-act="new-project"]')).toHaveCount(0);
  await expect(page.getByText('Signed in as logistis · Read only')).toBeVisible();

  await page.click('[data-route="client-ledgers"]');
  await expect(page.getByText('Foundation works progress claim')).toBeVisible();
  await expect(page.getByText('New entry')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
});

test('an editor can change the books', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await signIn(page, 'eleni', 'dioptra-editors');
  await openApp(page);

  await expect(page.locator('.readonly')).toHaveCount(0);
  await expect(page.locator('[data-act="new-project"]')).toBeVisible();
  await expect(page.getByText('Signed in as eleni · Editor')).toBeVisible();
});

test('an admin sees the build stamp', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await signIn(page, 'takis', 'dioptra-admins');
  await openApp(page);

  await expect(page.locator('#buildStamp')).toHaveText('Build 2.0.0-uitest');
});

test('signed in through the login, there is a Sign out that ends the session and comes back', async ({ page }) => {
  await signIn(page, 'eleni', 'dioptra-editors');
  await openApp(page);
  const href = await page.locator('#signOut').getAttribute('href');
  const back = new URL('./', page.url()).href;
  expect(href).toBe(`../authelia/logout?rd=${encodeURIComponent(back)}`);
});

test('without the login in front (local), there is nothing to sign out of', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#signOut')).toHaveCount(0);
});
