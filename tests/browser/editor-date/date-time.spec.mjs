import { expect, test } from '@playwright/test';

test('Toolkit date-time field renders its mandatory value and propagates the edited ISO timestamp', async ({ page }) => {
  await page.goto('/editor-date-time');
  const dateTime = page.locator('#test-date-time input');
  await expect(page.getByRole('heading', { name: 'Editor date-time input' })).toBeVisible();
  await expect(dateTime).toHaveValue('09-04-2021 10:30');
  await expect(page.getByTestId('date-time-status')).toHaveText('VALID');
  await expect(page.getByTestId('date-time-value')).toHaveText('2021-04-09T10:30:00.000');

  await dateTime.fill('12-06-2024 14:45');
  await dateTime.blur();
  await expect(page.getByTestId('date-time-value')).toHaveText('2024-06-12T14:45:00.000');
  await expect(page.getByTestId('date-time-status')).toHaveText('VALID');
});

test('Toolkit date-time field exposes its configured format in the accessible description', async ({ page }) => {
  await page.goto('/editor-date-time');
  const dateTime = page.locator('#test-date-time input');
  await expect(dateTime).toHaveAccessibleName('Example date and time');
  await expect(dateTime).toHaveAttribute('aria-describedby', /(?:^|\s)test-date-time-format(?:\s|$)/);
  await expect(page.locator('#test-date-time-format')).toHaveText('Please enter a date and time in the format DD-MM-YYYY HH:mm');
  await expect(dateTime).toHaveAccessibleDescription(/DD-MM-YYYY HH:mm/);
  await expect(dateTime).not.toHaveAttribute('aria-label', /DD-MM-YYYY HH:mm/i);
});

test('Toolkit mandatory date-time rejects an empty value and accepts a valid correction', async ({ page }) => {
  await page.goto('/editor-date-time');
  const dateTime = page.locator('#test-date-time input');
  await dateTime.fill('');
  await dateTime.blur();
  await expect(page.getByTestId('date-time-value')).toHaveText('');
  await expect(page.getByTestId('date-time-status')).toHaveText('INVALID');

  await dateTime.fill('29-02-2024 09:15');
  await dateTime.blur();
  await expect(page.getByTestId('date-time-value')).toHaveText('2024-02-29T09:15:00.000');
  await expect(page.getByTestId('date-time-status')).toHaveText('VALID');
});
