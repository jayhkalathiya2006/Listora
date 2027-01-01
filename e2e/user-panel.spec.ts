import { expect, test } from '@playwright/test';
import { attachErrorCollectors, signUpTestSeller } from './helpers/test-helpers';

test.describe('User Panel Workflows', () => {
  test('loads Dashboard KPIs, Notifications, Settings, and Branding pages', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await signUpTestSeller(page, 'panel');

    await expect(page.getByText('Total Products')).toBeVisible();
    await expect(page.getByText('Current Plan & Expiry')).toBeVisible();

    await page.goto('/notifications');
    await expect(page.getByRole('heading', { name: /Notification Center/i })).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: /User Settings & Security/i })).toBeVisible();

    await page.goto('/branding');
    await expect(
      page.getByRole('heading', { name: /Company Profile & Dynamic Branding/i }),
    ).toBeVisible();
    errors.assertClean();
  });
});
