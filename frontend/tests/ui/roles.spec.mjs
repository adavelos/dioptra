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
  await expect(page.locator('#importBtn')).toHaveCount(0);
  await expect(page.getByText('Signed in as logistis · Read only')).toBeVisible();

  await page.click('[data-route="client-ledgers"]');
  await expect(page.getByText('Foundation works progress claim')).toBeVisible();
  await expect(page.getByText('New entry')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
});

test('an editor keeps the books but has no admin tools', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await signIn(page, 'eleni', 'dioptra-editors');
  await openApp(page);

  await expect(page.locator('.readonly')).toHaveCount(0);
  await expect(page.locator('[data-act="new-project"]')).toBeVisible();
  await expect(page.locator('#resetBtn')).toHaveCount(0);
  await expect(page.locator('#backupBtn')).toHaveCount(0);
});

test('an admin has the backup and reset tools', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await signIn(page, 'takis', 'dioptra-admins');
  await openApp(page);

  await expect(page.locator('#backupBtn')).toBeVisible();
  await expect(page.locator('#resetBtn')).toBeVisible();
  await expect(page.locator('#buildStamp')).toHaveText('Build 2.0.0-uitest');
});
