import { expect, test } from '@playwright/test';
import { attachErrorCollectors } from './helpers/test-helpers';

test.describe('Super Admin Workflows & RBAC', () => {
  test('redirects unauthenticated access to /admin/login and allows Super Admin navigation', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/admin\/login/, { timeout: 15000 });

    await page.getByPlaceholder('admin@platform.local').fill('admin@platform.local');
    await page.getByPlaceholder('••••••••').fill('ChangeMe@Admin123!');
    await page.getByRole('button', { name: /Sign In as Super Admin/i }).click();

    await expect(page).toHaveURL(/\/admin\/dashboard/, { timeout: 15000 });
    await expect(page.getByText('Registered Users')).toBeVisible();

    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: /User Management \(Read-Only\)/i })).toBeVisible();

    await page.goto('/admin/plans');
    await expect(page.getByRole('heading', { name: /Pricing Plan Management/i })).toBeVisible();

    await page.goto('/admin/refunds');
    await expect(page.getByRole('heading', { name: /Refund Requests/i })).toBeVisible();

    await page.goto('/admin/tickets');
    await expect(page.getByRole('heading', { name: /Support Management/i })).toBeVisible();
    errors.assertClean();
  });
});
