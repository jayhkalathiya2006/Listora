import { expect, Page } from '@playwright/test';

export function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    assertClean: () => {
      expect(serverErrors, `Server 5xx errors: ${serverErrors.join('; ')}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    },
  };
}

export async function signUpTestSeller(page: Page, prefix = 'e2e') {
  const email = `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1000)}@example.com`;
  const password = 'E2eSeller@123!';
  await page.goto('/signup');
  await page.getByPlaceholder('Aarav Patel').fill('E2E Test Seller');
  await page.getByPlaceholder('you@store.com').fill(email);
  await page.getByPlaceholder('Min 8 chars, upper, lower & number').fill(password);
  await page.getByRole('button', { name: /Create Free Account/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
  return { email, password };
}
