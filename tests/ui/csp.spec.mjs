/* ══════════════════════════════════════════════════════════════════════════
   csp.spec.mjs — the buttons wired with onclick="..." survive the real CSP
   ══════════════════════════════════════════════════════════════════════════

   app.js is a mix of two wiring styles: most controls are bound with
   addEventListener (app.js, bottom), but a long tail — the month picker,
   every modal's close button, every grid row, every inline edit/delete —
   is plain onclick="..." markup. Inline handlers are exactly what a CSP
   without 'unsafe-inline' in script-src blocks, silently: no error dialog,
   no console log a user would notice, the button just does nothing.

   serve.mjs now sends the production CSP from tauri.conf.json, so these
   specs run under the same policy `npm run build` ships. If someone tightens
   the CSP without converting the inline handlers first, this file is what
   turns that into a red test instead of a bug report.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, expect } from '@playwright/test';
import { seedBaseline, openApp } from './fixtures.mjs';

test('a CSP violation would show up as a console error, if one occurred', async ({ page }) => {
  const violations = [];
  page.on('console', msg => {
    if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });

  await seedBaseline(page, 'erga');
  await openApp(page);
  await page.click('#root tbody tr');       // row click: inline onclick="showProject(...)"
  await page.getByRole('button', { name: 'Close' }).click(); // close: inline onclick="closeModal()"
  await page.click('[data-act="new-project"]');
  await page.click('.mpick-btn');           // month picker: inline onclick="mpToggle(...)"

  expect(violations).toEqual([]);
});

test('the month picker opens and a pick lands in the field', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);

  await page.click('[data-act="new-project"]');
  const picker = page.locator('.mpick').first();
  await picker.locator('.mpick-btn').click();
  await expect(picker.locator('.mpick-pop')).toBeVisible();

  await picker.locator('.mpick-grid button').first().click();
  await expect(picker.locator('.mpick-btn .ph')).toHaveCount(0);
});

test('a modal opened from a grid row closes on its close button', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await openApp(page);

  await page.click('#root tbody tr');
  await expect(page.locator('#modal')).toHaveClass(/open/);

  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('#modal')).not.toHaveClass(/open/);
});
