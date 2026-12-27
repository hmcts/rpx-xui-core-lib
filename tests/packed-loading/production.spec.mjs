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
    await expect(page.getByTestId('formatted-date')).toHaveText('29 Feb 2024');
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

test('optimized installed package contains a missing session chunk without losing the active form and restores availability in a fresh context', async ({ page, browser }) => {
  const requests = [];
  const failedRequests = [];
  const errors = [];
  const consoleErrors = [];
  const freshErrors = [];
  const freshConsoleErrors = [];
  const restoredRequests = [];
  const diagnostics = { requests, failedRequests, errors, consoleErrors, freshErrors, freshConsoleErrors, restoredRequests };
  page.on('request', request => requests.push(request.url()));
  page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push({ text: message.text(), url: message.location().url });
  });
  try {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Selective loading proof' })).toBeVisible();
    const sessionUrl = new URL('/' + process.env.CORE_SESSION_CHUNK, page.url()).href;
    await page.getByRole('checkbox', { name: 'Choice' }).check();
    await page.getByRole('button', { name: 'Load date', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Date page' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Day', exact: true }).pressSequentially('29');
    await page.getByRole('textbox', { name: 'Month', exact: true }).pressSequentially('02');
    await page.getByRole('textbox', { name: 'Year', exact: true }).pressSequentially('2024');
    await expect(page.getByTestId('date-value')).toHaveText('2024-02-29');
    expect(requests).not.toContain(sessionUrl);
    await page.route(sessionUrl, route => route.abort('failed'));
    const failed = page.waitForEvent('requestfailed', request => request.url() === sessionUrl);
    await page.getByRole('button', { name: 'Load session error', exact: true }).click();
    await failed;
    await expect(page.getByRole('alert')).toHaveText('The session page could not be loaded. Your current form is unchanged.');
    await expect(page.getByRole('heading', { name: 'There is a problem with your session' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Date page' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Day', exact: true })).toHaveValue('29');
    await expect(page.getByRole('checkbox', { name: 'Choice' })).toBeChecked();
    await expect(page.getByTestId('validity')).toHaveText('valid');
    await page.getByRole('textbox', { name: 'Day', exact: true }).clear();
    await page.getByRole('textbox', { name: 'Day', exact: true }).pressSequentially('28');
    await expect(page.getByTestId('date-value')).toHaveText('2024-02-28');
    await page.getByRole('checkbox', { name: 'Choice' }).uncheck();
    await expect(page.getByTestId('validity')).toHaveText('invalid');
    await page.getByRole('checkbox', { name: 'Choice' }).check();
    await expect(page.getByTestId('validity')).toHaveText('valid');
    expect(requests.filter(url => url === sessionUrl)).toHaveLength(1);
    expect(failedRequests).toEqual([{ url: sessionUrl, error: 'net::ERR_FAILED' }]);
    expect(errors).toEqual([]);
    expect(consoleErrors.filter(error => error.url !== sessionUrl || error.text !== 'Failed to load resource: net::ERR_FAILED')).toEqual([]);

    await page.unroute(sessionUrl);
    const fresh = await browser.newContext({ baseURL: new URL(page.url()).origin });
    try {
      const next = await fresh.newPage();
      next.on('pageerror', error => freshErrors.push(error.message));
      next.on('console', message => { if (message.type() === 'error') freshConsoleErrors.push(message.text()); });
      next.on('requestfinished', request => { if (request.url() === sessionUrl) restoredRequests.push(request.url()); });
      await next.goto('/');
      await expect(next.getByRole('heading', { name: 'Selective loading proof' })).toBeVisible();
      await next.getByRole('button', { name: 'Load session error', exact: true }).click();
      await expect(next.getByRole('heading', { name: 'There is a problem with your session' })).toBeVisible();
      await expect(next.getByRole('alert')).toHaveCount(0);
      expect(restoredRequests).toEqual([sessionUrl]);
      expect(freshErrors).toEqual([]);
      expect(freshConsoleErrors).toEqual([]);
    } finally {
      await fresh.close();
    }
  } finally {
    await test.info().attach('missing-session-chunk-containment', { body: JSON.stringify(diagnostics, null, 2), contentType: 'application/json' });
  }
});
