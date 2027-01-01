import { expect, test } from '@playwright/test';
import { attachErrorCollectors, signUpTestSeller } from './helpers/test-helpers';

test.describe('Marketplace Connection Status', () => {
  test('displays accurate Amazon Sandbox, Flipkart Setup Pending, and Meesho Integration Pending states', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await signUpTestSeller(page, 'mp');

    await page.goto('/seller-accounts');
    await expect(
      page.getByRole('heading', { name: /Seller Accounts \(One-Click OAuth\)/i }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Amazon Seller Central' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'Flipkart Seller Hub' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meesho Supplier Panel' })).toBeVisible();

    const connectAmazonBtn = page.getByRole('button', { name: 'Connect (Sandbox OAuth)' });
    const pendingAmazonBtn = page.getByRole('button', { name: 'Sandbox Credentials Pending' });
    const amazonReady = (await connectAmazonBtn.count()) > 0;
    if (amazonReady) {
      await expect(page.getByText('Sandbox OAuth Ready').first()).toBeVisible();
      await expect(connectAmazonBtn.first()).toBeEnabled();
    } else {
      await expect(page.getByText('Sandbox Credentials Pending').first()).toBeVisible();
      await expect(pendingAmazonBtn).toBeDisabled();
    }

    const flipkartPending = page.getByRole('button', { name: 'OAuth Setup Pending' });
    await expect(flipkartPending).toBeDisabled();

    const meeshoBtn = page.getByRole('button', { name: 'Integration Pending' });
    await expect(meeshoBtn).toBeDisabled();
    errors.assertClean();
  });
});
