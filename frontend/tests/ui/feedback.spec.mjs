/* ══════════════════════════════════════════════════════════════════════════
   feedback.spec.mjs — the Feedback box reaches the database
   ══════════════════════════════════════════════════════════════════════════ */

import { test, expect } from '@playwright/test';
import { seedBaseline, signIn, openApp, dialogs } from './fixtures.mjs';

/* A 1×1 PNG, as a pasted screenshot would arrive. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('a reader sends feedback with a screenshot from the screen they are on', async ({ page }) => {
  await seedBaseline(page, 'erga');
  await signIn(page, 'logistis', 'dioptra-readers');
  await openApp(page);
  const dlg = dialogs(page);

  await page.click('[data-route="dashboard"]');
  await page.click('#feedbackBtn');
  await page.fill('#feedbackForm textarea', 'The margin column is hard to read on a phone.');
  await page.setInputFiles('#feedbackFiles', { name: 'shot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.shot img')).toHaveCount(1);
  await page.click('#feedbackForm .btn-primary');

  await expect.poll(() => dlg.last()).toMatch(/^Thank you\. Your feedback was sent \(number \d+\)\.$/);
  await expect(page.locator('#feedbackForm')).toHaveCount(0);
});

test('feedback without a message is not sent', async ({ page }) => {
  await openApp(page);
  await page.click('#feedbackBtn');
  await page.click('#feedbackForm .btn-primary');
  /* the browser's own required-field check stops it; the dialog stays open */
  await expect(page.locator('#feedbackForm')).toBeVisible();
});
