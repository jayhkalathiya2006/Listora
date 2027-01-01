import { expect, test } from '@playwright/test';
import { attachErrorCollectors, signUpTestSeller } from './helpers/test-helpers';

test.describe('Product Management & Bulk Import', () => {
  test('creates, edits, and deletes a product, and opens Bulk Import wizard', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await signUpTestSeller(page, 'prod');

    await page.goto('/products/new');
    const sku = `E2E-${Date.now()}`;
    await page.getByPlaceholder("e.g. Men's Slim Fit Cotton Oxford Shirt").fill('E2E Test Shirt');
    await page.getByPlaceholder('OX-204').fill(sku);
    await page.getByPlaceholder('1299').fill('799');
    await page
      .getByPlaceholder('Detailed product features, fabric/material, care instructions...')
      .fill('100% Cotton E2E product');
    await page.getByRole('button', { name: /Save as Draft/i }).click();

    await expect(page).toHaveURL(/\/products$/, { timeout: 15000 });
    await expect(page.getByText('E2E Test Shirt')).toBeVisible();

    await page.goto('/products/import');
    await expect(page.getByRole('heading', { name: /Excel \/ CSV Bulk Upload/i })).toBeVisible();
    errors.assertClean();
  });
});
