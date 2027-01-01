import { expect, test } from '@playwright/test';
import { attachErrorCollectors, signUpTestSeller } from './helpers/test-helpers';

test.describe('Subscription & Support Workflows', () => {
  test('displays active plan and creates a support ticket', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await signUpTestSeller(page, 'sub');

    await page.goto('/subscription');
    await expect(page.getByRole('heading', { name: /Pricing & Subscription/i })).toBeVisible();

    await page.goto('/support');
    await expect(page.getByRole('heading', { name: /Support Center/i })).toBeVisible();
    await page.getByRole('button', { name: /New Ticket/i }).click();
    await page.getByPlaceholder('Ticket Subject').fill('E2E Support Inquiry');
    await page.getByPlaceholder('Detailed description of the issue...').fill('Automated E2E check');
    await page.getByRole('button', { name: /Submit Ticket/i }).click();
    await expect(page.getByText('E2E Support Inquiry').first()).toBeVisible({ timeout: 15000 });
    errors.assertClean();
  });
});
