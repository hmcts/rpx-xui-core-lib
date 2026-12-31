import { expect, test } from '@playwright/test';

test('CommonLib cookie, loading and case sharing preserve transitions on one page', async ({ page, context }) => {
  await page.goto('/service-transitions');

  const cookieState = page.getByTestId('service-cookie-state');
  await page.getByRole('button', { name: 'Set cookie', exact: true }).click();
  await expect(cookieState).toHaveText('present');
  expect((await context.cookies()).find(cookie => cookie.name === 'commonlib-follow-up')?.value).toBe('present');
  await page.getByRole('button', { name: 'Delete cookie', exact: true }).click();
  await expect(cookieState).toHaveText('deleted');
  expect((await context.cookies()).some(cookie => cookie.name === 'commonlib-follow-up')).toBe(false);

  const register = page.getByRole('button', { name: 'Register loading', exact: true });
  const unregister = page.getByRole('button', { name: 'Unregister loading', exact: true });
  const count = page.getByTestId('service-loading-count');
  const state = page.getByTestId('service-loading-state');
  await register.click();
  await register.click();
  await expect(count).toHaveText('2');
  await expect(state).toHaveText('true');
  await unregister.click();
  await expect(count).toHaveText('1');
  await expect(state).toHaveText('true');
  await unregister.click();
  await expect(count).toHaveText('0');
  await expect(state).toHaveText('false');

  const share = page.getByRole('button', { name: 'Request share', exact: true });
  const caseState = page.getByTestId('service-case-state');
  const addedEmail = 'share-user@example.test';
  await page.getByRole('button', { name: 'Set cases', exact: true }).click();
  await share.click();
  await expect(caseState).toContainText(addedEmail);
  await share.click();
  await expect.poll(async () => JSON.parse(await caseState.innerText())[0].pendingShares.map(user => user.email)).toEqual([addedEmail]);
  await page.getByRole('button', { name: 'Request unshare', exact: true }).click();
  await expect.poll(async () => JSON.parse(await caseState.innerText())[0].pendingUnshares.map(user => user.email)).toEqual(['follow-up@example.test']);
  await expect(cookieState).toHaveText('deleted');
  await expect(state).toHaveText('false');
});
