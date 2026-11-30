import { expect, test } from '@playwright/test';

test('optimized installed package activates and reuses date and session chunks without losing host-owned form values', async ({ page }) => {
  const scripts = [];
  const errors = [];
  const phases = {};
  page.on('request', request => { const path = new URL(request.url()).pathname; if (path.endsWith('.js')) scripts.push(path); });
  page.on('pageerror', error => errors.push(error.message));
  const date = '/' + process.env.CORE_DATE_CHUNK;
  const session = '/' + process.env.CORE_SESSION_CHUNK;
  try {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Selective loading proof' })).toBeVisible();
    await expect(page.getByTestId('validity')).toHaveText('invalid');
    await page.getByRole('checkbox', { name: 'Choice' }).check();
    await expect(page.getByTestId('validity')).toHaveText('valid');
    await page.waitForLoadState('networkidle');
    const startup = phases.startup = [...scripts];
    expect(startup, 'Date chunk must not be requested before activation').not.toContain(date);
    expect(startup, 'Session chunk must not be requested before activation').not.toContain(session);
    await page.getByRole('button', { name: 'Load date', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Date page' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Day', exact: true }).pressSequentially('29');
    await page.getByRole('textbox', { name: 'Month', exact: true }).pressSequentially('02');
    await page.getByRole('textbox', { name: 'Year', exact: true }).pressSequentially('2024');
    await expect(page.getByTestId('date-value')).toHaveText('2024-02-29');
    await page.waitForLoadState('networkidle');
    expect(scripts.filter(file => file === date)).toHaveLength(1);
    expect(scripts).not.toContain(session);
    phases.dateActivated = [...scripts];
    await page.getByRole('button', { name: 'Load session error', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'There is a problem with your session' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(scripts.filter(file => file === session)).toHaveLength(1);
    const sessionActivated = phases.sessionActivated = [...scripts];
    await page.getByRole('button', { name: 'Load date', exact: true }).click();
    await expect(page.getByTestId('date-value')).toHaveText('2024-02-29');
    await expect(page.getByRole('textbox', { name: 'Day', exact: true })).toHaveValue('29');
    await expect(page.getByRole('checkbox', { name: 'Choice' })).toBeChecked();
    await expect(page.getByTestId('validity')).toHaveText('valid');
    await page.getByRole('button', { name: 'Load session error', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'There is a problem with your session' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(scripts).toEqual(sessionActivated);
    expect(errors).toEqual([]);
  } finally {
    await test.info().attach('production-loading-phases', { body: JSON.stringify({ builder: process.env.CORE_PRODUCTION_BUILDER, invocationId: process.env.CORE_LOADING_ID, phases, scripts, errors }, null, 2), contentType: 'application/json' });
  }
});
