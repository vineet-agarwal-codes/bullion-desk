import { expect, test } from '@playwright/test';

test.describe('Mobile Viewport & Arihant Parity E2E (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('guest default rate board: separate Gold & Silver screens, bottom-only Rate Board & Login, tools', async ({
    page,
  }) => {
    await page.goto('/');

    // Default screen opens on GOLD with its live MCX Gold banner
    await expect(page.getByTestId('select-metal-gold')).toBeVisible();
    await expect(page.getByTestId('select-metal-silver')).toBeVisible();
    await expect(page.getByTestId('active-metal-mcx-banner')).toContainText('LIVE MCX GOLD');
    await expect(page.getByTestId('rate-card-gold-999-rtgs')).toBeVisible();
    await expect(page.getByTestId('rate-card-silver-999-rtgs')).toHaveCount(0);

    // Switch to SILVER screen -> shows ONLY Silver MCX banner + Silver rates
    await page.getByTestId('select-metal-silver').click();
    await expect(page.getByTestId('active-metal-mcx-banner')).toContainText('LIVE MCX SILVER');
    await expect(page.getByTestId('rate-card-silver-999-rtgs')).toBeVisible();
    await expect(page.getByTestId('rate-card-gold-999-rtgs')).toHaveCount(0);

    // Rate Board and Login are ONLY in the bottom nav (not in header)
    await expect(page.locator('header').getByRole('button', { name: 'Login' })).toHaveCount(0);
    await expect(page.locator('header').getByRole('button', { name: 'Rate Board' })).toHaveCount(0);

    // Open Login modal from bottom nav & quick-login as Mehra Sons Bullion
    await page.getByTestId('login-open-btn').click();
    await page.getByRole('button', { name: 'Mehra Sons Bullion' }).click();
    await expect(page.getByTestId('khata-top-panel')).toBeVisible();

    // Switch via bottom nav to Tools & KYC
    await page.getByTestId('bottom-nav-tools').click();
    await expect(page.getByText('Price Rate Alerts')).toBeVisible();
  });
});
