import { expect, test } from '@playwright/test';

test.describe('Mobile Viewport & Arihant Parity E2E (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('guest default rate board + sub-dealer login + separate Gold/Silver + tools', async ({
    page,
  }) => {
    await page.goto('/');

    // Default non-logged-in screen shows live Gold & Silver rates immediately
    await expect(page.getByTestId('public-rate-badge')).toBeVisible();
    await expect(page.getByText('Gold Rates (10g / Coins)').first()).toBeVisible();
    await expect(page.getByText('Silver Rates (1kg / 30kg Peti / Coins)').first()).toBeVisible();
    await expect(page.getByTestId('rate-card-gold-999-rtgs')).toBeVisible();
    await expect(page.getByTestId('rate-card-silver-999-rtgs')).toBeVisible();

    // WhatsApp UX & AI voice bar should be hidden
    await expect(page.getByTestId('nav-whatsapp')).toHaveCount(0);
    await expect(page.getByTestId('voice-bar-client')).toHaveCount(0);

    // Open Login modal & quick-login as Mehra Sons Bullion
    await page.getByTestId('login-open-btn').click();
    await page.getByRole('button', { name: 'Mehra Sons Bullion' }).click();
    await expect(page.getByTestId('khata-top-panel')).toBeVisible();

    // Verify Khata balances are visible
    await expect(page.getByTestId('client-cash-balance')).toBeVisible();
    await expect(page.getByTestId('client-gold-balance')).toBeVisible();
    await expect(page.getByTestId('client-silver-balance')).toBeVisible();

    // Past orders should be collapsed by default
    await expect(page.getByTestId('toggle-past-orders')).toBeVisible();

    // Switch via mobile bottom nav to Tools & KYC
    await page.locator('nav.md\\:hidden').getByRole('button', { name: 'Tools & KYC' }).click();
    await expect(page.getByText('Price Rate Alerts')).toBeVisible();

    // Check TDS/TCS Calculator & Bank & Delivery
    await page.getByRole('button', { name: 'TDS/TCS Calculator' }).click();
    await expect(page.getByText('Net Payable (RTGS Invoice):')).toBeVisible();

    await page.getByRole('button', { name: 'Bank & Delivery' }).click();
    await expect(page.getByText('RTGS Bank Details')).toBeVisible();
  });
});
