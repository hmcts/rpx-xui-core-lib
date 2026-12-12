import { test, expect } from '@playwright/test';

test('user details shows roles and emits a suspend action', async ({ page }) => {
  await page.goto('/user-details');
  await expect(page.getByText('Synthetic User')).toBeVisible();
  await expect(page.getByText('Case access administrator')).toBeVisible();
  await page.getByRole('button', { name: 'Suspend account' }).click();
  await expect(page.getByTestId('event')).toHaveText('suspend:user@example.invalid');
});

test('user details renders every configured permission and warning', async ({ page }) => {
  await page.goto('/user-details');
  for (const permission of [
    'Manage organisations',
    'Manage users',
    'Manage cases',
    'Case access administrator',
    'Manage fee accounts',
    'Hearings access'
  ]) await expect(page.getByText(permission, { exact: true })).toBeVisible();
  await expect(page.getByText('Synthetic warning', { exact: true })).toBeVisible();
});

test('user details shows edit and help links independently', async ({ page }) => {
  await page.goto('/user-details');
  await expect(page.getByRole('link', { name: 'Change roles' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Get help' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Enable edit link' }).click();
  await expect(page.getByRole('link', { name: 'Change roles' })).toHaveAttribute('href', '/user-details/edit');
  await expect(page.getByRole('link', { name: 'Get help' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Enable help link' }).click();
  await expect(page.getByRole('link', { name: 'Get help' })).toHaveAttribute('href', '/user-details/help');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('xuilib-user-details').analyze();
  expect(result.violations).toEqual([]);
  await page.getByRole('button', { name: 'Disable edit link' }).click();
  await expect(page.getByRole('link', { name: 'Change roles' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Get help' })).toBeVisible();
  await page.getByRole('button', { name: 'Disable help link' }).click();
  await expect(page.getByRole('link', { name: 'Get help' })).toHaveCount(0);
});

test('details show only granted permissions and respect action visibility inputs', async ({ page }) => {
  await page.goto('/user-details?record=source-parity');

  const details = page.locator('xuilib-user-details');
  await expect(details.locator('dd').filter({ hasText: 'Manage users' }).locator('div'))
    .toHaveText(['Manage users', 'Manage cases', 'Case access administrator']);
  await expect(details).not.toContainText('Manage organisations');
  await expect(details).not.toContainText('Manage fee accounts');

  await page.getByRole('button', { name: 'Enable edit link' }).click();
  await expect(details.getByRole('link', { name: 'Change roles', exact: true })).toBeVisible();
  await expect(details.getByRole('button', { name: 'Suspend account' })).toBeVisible();

  await page.getByRole('button', { name: 'Toggle account actions', exact: true }).click();
  await expect(details.getByRole('link', { name: 'Change roles', exact: true })).toHaveCount(0);
  await expect(details.getByRole('button', { name: 'Suspend account' })).toHaveCount(0);
  await expect(page.getByTestId('suspend-events')).toHaveText('[]');
});

test('pending user hides permissions and emits a reinvite action', async ({ page }) => {
  await page.goto('/user-details');
  await page.getByRole('button', { name: 'Pending user' }).click();
  await expect(page.getByText('Case access administrator')).toHaveCount(0);
  await page.getByRole('button', { name: 'Resend invitation' }).click();
  await expect(page.getByTestId('event')).toHaveText('reinvite:user@example.invalid');
});

test('pending invitation explains resend restrictions and hides permissions', async ({ page }) => {
  await page.goto('/user-details?record=invited');

  const details = page.locator('xuilib-user-details');
  await expect(details).toContainText('This user has already been invited but has not activated their account.');
  await expect(details).toContainText("You can't invite the same user more than once an hour.");
  await expect(details.getByText('Permissions', { exact: true })).toHaveCount(0);
  await expect(details.getByRole('button', { name: 'Resend invitation' })).toBeVisible();
});

test('repeated native suspend actions emit only the newly selected user in order', async ({ page }) => {
  await page.goto('/user-details?record=selected');
  const expectedUser = {
    fullName: 'Demo User 51',
    email: 'user51@example.test',
    status: 'Active',
    routerLink: '/coverage/users/user-51',
    routerLinkTitle: 'View Demo User 51',
    manageOrganisations: 'No',
    manageUsers: 'Yes',
    manageCases: 'Yes',
    roles: ['pui-caa'],
    resendInvite: false
  };
  const suspendEvents = page.getByTestId('suspend-events');
  const reinviteEvents = page.getByTestId('reinvite-events');
  const suspend = page.getByRole('button', { name: 'Suspend account' });

  await expect(suspendEvents).toHaveText('[]');
  await expect(reinviteEvents).toHaveText('[]');
  for (const activation of ['Enter', 'Space', 'click']) {
    if (activation === 'click') await suspend.click();
    else await suspend.press(activation);
    await expect.poll(async () => JSON.parse(await suspendEvents.innerText()))
      .toEqual(Array.from({ length: ['Enter', 'Space', 'click'].indexOf(activation) + 1 }, () => expectedUser));
    await expect(reinviteEvents).toHaveText('[]');
  }
});

test('recreated suspend action emits the current user once on Space', async ({ page }) => {
  await page.goto('/user-details?record=first');
  const suspendEvents = page.getByTestId('suspend-events');
  const reinviteEvents = page.getByTestId('reinvite-events');

  await expect(suspendEvents).toHaveText('[]');
  await page.getByRole('button', { name: 'Hide suspend action' }).click();
  await expect(page.getByRole('button', { name: 'Suspend account' })).toHaveCount(0);
  await expect(suspendEvents).toHaveText('[]');

  await page.getByRole('button', { name: 'Show suspend action' }).click();
  const suspend = page.getByRole('button', { name: 'Suspend account' });
  await expect(suspend).toBeVisible();
  await suspend.press('Space');
  await expect.poll(async () => JSON.parse(await suspendEvents.innerText())).toEqual([{
    fullName: 'Demo User 1',
    email: 'user1@example.test',
    status: 'Active',
    routerLink: '/coverage/users/user-1',
    routerLinkTitle: 'View Demo User 1',
    manageOrganisations: 'No',
    manageUsers: 'Yes',
    manageCases: 'Yes',
    roles: ['pui-caa'],
    resendInvite: false
  }]);
  await expect(reinviteEvents).toHaveText('[]');
});

test('repeated native reinvite actions emit once each without suspending a user', async ({ page }) => {
  await page.goto('/user-details?record=invited');
  const expectedUser = {
    fullName: 'Invited Demo User',
    email: 'invited@example.test',
    status: 'Pending',
    resendInvite: true
  };
  const reinviteEvents = page.getByTestId('reinvite-events');
  const suspendEvents = page.getByTestId('suspend-events');
  const reinvite = page.getByRole('button', { name: 'Resend invitation' });

  await expect(reinviteEvents).toHaveText('[]');
  await expect(suspendEvents).toHaveText('[]');
  for (const activation of ['Enter', 'Space', 'click']) {
    if (activation === 'click') await reinvite.click();
    else await reinvite.press(activation);
    await expect.poll(async () => JSON.parse(await reinviteEvents.innerText()))
      .toEqual(Array.from({ length: ['Enter', 'Space', 'click'].indexOf(activation) + 1 }, () => expectedUser));
    await expect(suspendEvents).toHaveText('[]');
  }
});

test('user details actions work from the keyboard and pass an axe scan', async ({ page }) => {
  await page.goto('/user-details');
  const button = page.getByRole('button', { name: 'Suspend account' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('event')).toHaveText('suspend:user@example.invalid');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('xuilib-user-details').analyze();
  expect(result.violations).toEqual([]);
});
