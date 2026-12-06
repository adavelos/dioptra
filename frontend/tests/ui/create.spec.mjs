/* ══════════════════════════════════════════════════════════════════════════
   create.spec.mjs — create data adhoc ⇒ assert on the results
   ══════════════════════════════════════════════════════════════════════════

   Track B of the strategy. These start from an empty workspace and drive the
   real forms, so they exercise the path no other test can: form → FormData →
   async write-through → localStorage → re-render. The money-path spec seeds
   the shared baseline first and asserts the receivable the new entry produces.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, expect } from '@playwright/test';
import { seedBaseline, seedEmpty, openApp, dialogs, eur, eur2 } from './fixtures.mjs';
import { erga } from '../baseline/expected.mjs';

test('a new client lands in the register', async ({ page }) => {
  await seedEmpty(page);
  await openApp(page);

  await page.click('[data-route="clients"]');
  await page.click('[data-act="new-client"]');
  await page.fill('#f [name="name"]', 'Aegean Hotels S.A.');
  await page.fill('#f [name="afm"]', '800 123 456');
  await page.click('#f .btn-primary');

  await expect(page.locator('[data-tally="clients"]')).toHaveText('1');
  await expect(page.getByText('Aegean Hotels S.A.')).toBeVisible();
});

test('a project is created with a new client in the same form', async ({ page }) => {
  await seedEmpty(page);
  await openApp(page);

  await page.click('[data-act="new-project"]');
  await page.fill('#f [name="title"]', 'Apartment Block Renovation');
  await page.fill('#f [name="nc_name"]', 'Papadopoulos Bros');
  await page.fill('#f [name="agreedInvoice"]', '85000');
  await page.fill('#f [name="agreedCash"]', '12000');
  await page.click('#f .btn-primary');

  const row = page.locator('#root tbody tr').filter({ hasText: 'PRJ-001' });
  await expect(row).toBeVisible();
  await expect(row.locator('td.r').nth(0)).toHaveText(eur(97000));
  await expect(row.locator('td.r').nth(1)).toHaveText(eur(0));
  await expect(row.locator('.mbar-meta .v-pos')).toHaveText(eur(97000));
  await expect(page.locator('[data-tally="clients"]')).toHaveText('1');
});

test('assigning a partner creates a commitment with its own ledger', async ({ page }) => {
  await seedEmpty(page);
  await openApp(page);

  await page.click('[data-route="clients"]');
  await page.click('[data-act="new-client"]');
  await page.fill('#f [name="name"]', 'Aegean Hotels S.A.');
  await page.click('#f .btn-primary');
  await expect(page.locator('[data-tally="clients"]')).toHaveText('1');

  await page.click('[data-route="partners"]');
  await page.click('[data-act="new-partner"]');
  await page.fill('#f [name="name"]', 'Betonex Concrete Supplies');
  await page.click('#f .btn-primary');
  await expect(page.locator('[data-tally="partners"]')).toHaveText('1');

  await page.click('[data-route="projects"]');
  await page.click('[data-act="new-project"]');
  await page.fill('#f [name="title"]', 'Apartment Block Renovation');
  await page.selectOption('#f [name="employerId"]', { label: 'Aegean Hotels S.A.' });
  await page.fill('#f [name="agreedInvoice"]', '85000');
  await page.click('#f .btn-primary');
  await expect(page.locator('#root tbody tr').filter({ hasText: 'PRJ-001' })).toBeVisible();

  await page.locator('#root tbody tr').filter({ hasText: 'PRJ-001' }).getByText('Commitments →').click();
  await page.click('[data-act="new-commitment"]');
  await page.selectOption('#f [name="partnerId"]', { index: 0 });
  await page.fill('#f [name="agreedAmount"]', '26000');
  await page.click('#f .btn-primary');

  await expect(page.getByText('CMT-001')).toBeVisible();
  await expect(page.locator('[data-tally="pled"]')).toHaveText('1');

  await page.getByText('Ledger →').click();
  await expect(page.getByText('PL-001')).toBeVisible();
});

test('recording an entry moves the receivable it feeds', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);

  await page.click('[data-route="client-ledgers"]');
  await page.getByText('New entry').click();
  await page.fill('#f [name="date"]', '2026-08-20');
  await page.fill('#f [name="reason"]', 'Additional works claim');
  await page.fill('#f [name="invoiceDebit"]', '5000');
  await page.click('#f .btn-primary');

  const after = erga.firstClientLedger.receivable + 5000;
  await expect(page.getByText(eur2(after), { exact: true })).toBeVisible();
});

test('a duplicate client name is refused with the exact sentence', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);
  const dlg = dialogs(page);

  await page.click('[data-route="clients"]');
  await page.click('[data-act="new-client"]');
  await page.fill('#f [name="name"]', 'Papadopoulos Bros General Partnership');
  await page.click('#f .btn-primary');

  await expect.poll(() => dlg.last()).toBe('A client with this name already exists.');
  await expect(page.locator('[data-tally="clients"]')).toHaveText(String(erga.counts.clients));
});
