/* ══════════════════════════════════════════════════════════════════════════
   view.spec.mjs — imported data ⇒ assert the views that render it
   ══════════════════════════════════════════════════════════════════════════

   Track A of the strategy. The workspace is a given — the shared baseline,
   seeded into localStorage exactly as an import would store it — and these
   specs verify that the rendered UI shows it correctly. Every expected figure
   is imported from expected.mjs and formatted through the eur()/eur2()
   helpers, so there is one source of truth for the numbers and none hard-coded
   here.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, expect } from '@playwright/test';
import { seedBaseline, seedAll, seedEmpty, openApp, dialogs, baseline, eur, eur2 } from './fixtures.mjs';
import { erga, ypiresies } from '../baseline/expected.mjs';

test('boots to an empty Projects view and reveals the DEV tools', async ({ page }) => {
  await seedEmpty(page);
  await openApp(page);
  await expect(page.locator('#pageTitle')).toHaveText('Projects');
  await expect(page.locator('#tools')).toBeVisible();
  await expect(page.locator('#sampleBtn')).toBeVisible();
});

test('the seeded workspace renders register rows and tallies', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);

  const tally = [['projects', erga.counts.projects], ['clients', erga.counts.clients],
                 ['partners', erga.counts.partners], ['cled', erga.counts.clientLedgers],
                 ['pled', erga.counts.partnerLedgers]];
  for (const [el, n] of tally)
    await expect(page.locator(`[data-tally="${el}"]`)).toHaveText(String(n));

  const row = page.locator('#root tbody tr').filter({ hasText: 'PRJ-001' });
  await expect(row.getByText('Apartment Block Renovation')).toBeVisible();
  await expect(row.getByText(eur(erga.projects['PRJ-001'].revenue))).toBeVisible();
  await expect(row.getByText(eur(erga.projects['PRJ-001'].committed))).toBeVisible();
  await expect(row.getByText(eur(erga.projects['PRJ-001'].margin))).toBeVisible();
  await expect(row.getByText('Healthy')).toBeVisible();
});

test('search filters the register down to what matches', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);

  await page.fill('.srch input', 'Apartment');
  await expect(page.locator('#root tbody tr')).toHaveCount(1);
  await expect(page.locator('#root tbody tr').getByText('Apartment Block Renovation')).toBeVisible();
});

test('dashboard rolls up the portfolio from the baseline', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);
  await page.click('[data-route="dashboard"]');

  await expect(page.getByText(eur(erga.portfolio.revenue))).toBeVisible();
  await expect(page.getByText(eur(erga.portfolio.committed))).toBeVisible();
  await expect(page.getByText(eur(erga.portfolio.margin))).toBeVisible();
  await expect(page.getByText(eur(erga.portfolio.workingCapital))).toBeVisible();
  await expect(page.getByText('Nothing flagged.')).toBeVisible();
  await expect(page.locator('#root tbody tr')).toHaveCount(erga.counts.projects);
});

test('the client ledger shows its entries and the receivable total', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);
  await page.click('[data-route="client-ledgers"]');

  const pick = page.locator('.pick').first();
  await expect(pick.getByText(erga.firstClientLedger.title)).toBeVisible();
  await expect(pick.getByText(eur(erga.firstClientLedger.receivable))).toBeVisible();
  await expect(page.getByText('Foundation works progress claim')).toBeVisible();
  await expect(page.getByText(eur2(erga.firstClientLedger.receivable), { exact: true })).toBeVisible();
});

test('the partner ledger shows the billed position of its commitment', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);
  await page.click('[data-route="partner-ledgers"]');

  const first = erga.firstPartnerLedger;
  await expect(page.locator('.pick').first().getByText(first.partner)).toBeVisible();
  await expect(page.locator('.pick').first().getByText(eur(-first.net))).toBeVisible();
  await expect(page.getByText(first.commitment)).toBeVisible();
  await expect(page.getByText(eur2(first.net), { exact: true })).toBeVisible();
});

test('switching mode shows the other workspace, fully isolated', async ({ page }) => {
  await seedAll(page);
  await openApp(page);

  await page.click('#modeSeg [data-mode="ypiresies"]');
  await expect(page.locator('#pageTitle')).toHaveText('Services');
  await expect(page.locator('[data-tally="projects"]')).toHaveText(String(ypiresies.counts.projects));
  await expect(page.getByText('Building Permit Documentation')).toBeVisible();

  await page.click('#modeSeg [data-mode="erga"]');
  await expect(page.locator('[data-tally="projects"]')).toHaveText(String(erga.counts.projects));
  await expect(page.getByText('Apartment Block Renovation')).toBeVisible();
});

test('an exported workspace re-imports through the file control', async ({ page }) => {
  await seedEmpty(page);
  await openApp(page);
  const dlg = dialogs(page);

  await page.setInputFiles('#importFile', {
    name: 'erga.workspace.json',
    mimeType: 'application/json',
    buffer: Buffer.from(baseline('erga'))
  });

  await expect(page.locator('[data-tally="projects"]')).toHaveText(String(erga.counts.projects));
  await expect(page.getByText('Apartment Block Renovation')).toBeVisible();
  expect(dlg.last()).toBe('Replace this workspace with the contents of that file? Anything already here is lost.');
});
