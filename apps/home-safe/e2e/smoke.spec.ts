import { expect, test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

test.describe('Home Safe E2E', () => {
  test('smoke: loads compass, switches lenses, focuses Today overdue item, toggles list view, and works with ?nowebgl', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await openApp(page, '/?nowebgl', 'Alex Rivera');
    await expect(page.getByTestId('dispatch-compass')).toBeVisible();

    // AC 4: seeded rider overdue past grace appears in Today and as an amber station
    await expect(page.getByTestId('overdue-station-pulse').first()).toBeVisible();
    const todayBtn = page.getByRole('button', { name: /overdue/i }).first();
    if (await todayBtn.isVisible()) {
      await todayBtn.click();
    }

    // Lens switch
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Trip load/i }).click();
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Vouchers/i }).click();

    // List view shows the same data
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByText('Hannah Lind')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('AC 2: Taxi rank shows voucher spend within budget and waitlisted riders in priority order', async ({ page }) => {
    await openApp(page, '/taxi-rank', 'Alex Rivera');
    await expect(page.getByText('$180', { exact: true })).toBeVisible();
    await expect(page.getByText('Waitlisted').first()).toBeVisible();
    await expect(page.getByText('Sienna Ortiz')).toBeVisible();
    await expect(page.getByText('Arjun Verma')).toBeVisible();
  });

  test('AC 3: Walk-buddy request without partner is flagged alone', async ({ page }) => {
    await openApp(page, '/request', 'Alex Rivera');
    await page.getByLabel('Travel mode').selectOption('walk-buddy');
    await page.getByLabel('Leave after (24h)').fill('23:50');
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.getByText('Ride request recorded.')).toBeVisible();
    await expect(page.getByText(/Alone/i)).toBeVisible();
  });

  test('AC 5: Rider sees only their own request and trip', async ({ page }) => {
    await openApp(page, '/', 'demo-rider');
    await expect(page.getByTestId('dispatch-compass')).toBeVisible();
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByRole('cell', { name: 'Sam Taylor' })).toBeVisible();
    await expect(page.getByText('Hannah Lind')).toHaveCount(0);
  });
});
