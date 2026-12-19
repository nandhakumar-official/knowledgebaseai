import path from 'node:path';
import { expect, test } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const dotenv = require('dotenv') as typeof import('dotenv');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mongoose = require('mongoose') as typeof import('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const SAMPLE_PDF = path.resolve(__dirname, '..', 'node_modules/pdf-parse/test/data/04-valid.pdf');

test.describe('KnowledgeBase AI end-to-end journey', () => {
  const uniqueEmail = `e2e-${Date.now()}@example.com`;
  const password = 'Password123!';

  test.afterAll(async () => {
    if (!process.env.MONGODB_URI) return;
    await mongoose.connect(process.env.MONGODB_URI);
    const user = await mongoose.connection.collection('users').findOne({ email: uniqueEmail });
    if (user) {
      await mongoose.connection.collection('chunks').deleteMany({ userId: user._id });
      await mongoose.connection.collection('notes').deleteMany({ userId: user._id });
      await mongoose.connection.collection('documents').deleteMany({ userId: user._id });
      await mongoose.connection.collection('users').deleteOne({ _id: user._id });
    }
    await mongoose.disconnect();
  });

  test('sign up, add note, upload PDF, ask a question, and see a citation', async ({ page }) => {
    await page.goto('/login');

    // 1. Sign up
    await page.getByRole('button', { name: /^sign up$/i }).click();
    await page.getByLabel(/full name/i).fill('Playwright User');
    await page.getByLabel(/email address/i).fill(uniqueEmail);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page.getByRole('heading', { name: /welcome back, playwright user/i })).toBeVisible();

    // 2. Add note
    await page.getByRole('link', { name: /^notes$/i }).click();
    await page.getByRole('button', { name: /new note/i }).click();
    await page.getByLabel(/^title$/i).fill('E2E Release Runbook');
    await page.getByLabel(/tags/i).fill('devops, backup');
    await page
      .getByLabel(/^content$/i)
      .fill('Production backups run every Sunday at 03:00 UTC with a 45-day retention policy.');
    await page.getByRole('button', { name: /create note/i }).click();

    await expect(page.getByRole('heading', { name: 'E2E Release Runbook' })).toBeVisible();

    // 3. Upload PDF
    await page.getByRole('link', { name: /^documents$/i }).click();
    await page.getByLabel(/document file/i).setInputFiles(SAMPLE_PDF);
    await page.getByLabel(/document title/i).fill('E2E Reference PDF');
    await page.getByRole('button', { name: /^upload$/i }).click();

    await expect(page.getByRole('heading', { name: 'E2E Reference PDF' })).toBeVisible();
    await expect(page.getByText('Page 1', { exact: true })).toBeVisible();

    // 4. Ask grounded question and verify citation
    await page.getByRole('link', { name: /^ask$/i }).click();
    await page
      .getByPlaceholder(/ask a question/i)
      .fill('When do production backups run and what is the retention policy?');
    await page.getByRole('button', { name: /^ask$/i }).click();

    await expect(page.getByText('Grounded Answer')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/45-day|45 days|Sunday/i).first()).toBeVisible();
    await expect(page.getByText(/E2E Release Runbook · Note/)).toBeVisible();

    // 5. Ask out-of-scope question and verify scoped fallback message
    await page
      .getByPlaceholder(/ask a question/i)
      .fill('What is the exact population of Jupiter in 2099?');
    await page.getByRole('button', { name: /^ask$/i }).click();

    await expect(page.getByText('Outside Knowledge Base')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/notes|pdf|knowledge base/i).last()).toBeVisible();
  });
});
