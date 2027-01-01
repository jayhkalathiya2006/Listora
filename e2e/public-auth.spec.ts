import { expect, test } from '@playwright/test';
import { attachErrorCollectors, signUpTestSeller } from './helpers/test-helpers';

test.describe('Public & Authentication Pages', () => {
  test('renders Landing Page cleanly and navigates to Sign Up / Sign In / Forgot Password', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Create Product Info Once/i })).toBeVisible();
    await expect(page.getByText('Amazon Seller Central')).toBeVisible();

    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: /Forgot Password/i })).toBeVisible();

    await signUpTestSeller(page, 'auth');
    await expect(page.getByRole('heading', { name: /Seller Dashboard/i })).toBeVisible();
    errors.assertClean();
  });
});
