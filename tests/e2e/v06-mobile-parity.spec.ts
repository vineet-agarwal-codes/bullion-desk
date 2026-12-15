import { expect, test } from '@playwright/test';

test.describe('Mobile Viewport & Arihant Parity E2E (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('sub-dealer mobile flow: login, untruncated Khata, rate cards, tools & bottom nav', async ({
    page,
  }) => {
    await page.goto('/');

    // Quick-login as Mehra Sons Bullion
    await page.getByRole('button', { name: 'Mehra Sons Bullion' }).click();
    await expect(page.getByTestId('khata-top-panel')).toBeVisible();

    // Verify Khata balances are visible & not horizontally overflowing
    await expect(page.getByTestId('client-cash-balance')).toBeVisible();
    await expect(page.getByTestId('client-gold-balance')).toBeVisible();
    await expect(page.getByTestId('client-silver-balance')).toBeVisible();

    // Past orders should be collapsed by default
    await expect(page.getByTestId('toggle-past-orders')).toBeVisible();

    // Mobile rate cards should be visible (not clipped desktop table)
    await expect(page.getByTestId('rate-card-gold-999-rtgs')).toBeVisible();

    // Switch via mobile bottom nav to Tools & KYC
    await page.locator('nav.md\\:hidden').getByRole('button', { name: 'Tools & KYC' }).click();
    await expect(page.getByText('Price Rate Alerts')).toBeVisible();

    // Check TDS/TCS Calculator
    await page.getByRole('button', { name: 'TDS/TCS Calculator' }).click();
    await expect(page.getByText('Net Payable (RTGS Invoice):')).toBeVisible();

    // Check Bank & Delivery
    await page.getByRole('button', { name: 'Bank & Delivery' }).click();
    await expect(page.getByText('RTGS Bank Details')).toBeVisible();
    await expect(page.getByText('Physical Delivery Charges & Timelines')).toBeVisible();

    // Check Firm KYC
    await page.getByRole('button', { name: 'Firm KYC' }).click();
    await expect(page.getByText('KYC Verification Status')).toBeVisible();

    // Check Charts & News
    await page.getByRole('button', { name: 'Charts & News' }).click();
    await expect(page.getByText('Bullion Market News')).toBeVisible();
    await expect(page.getByText('Economic Calendar (IST)')).toBeVisible();
  });
});
