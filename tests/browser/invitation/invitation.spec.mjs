import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function submittedData(page) {
  const output = page.getByTestId('submitted');
  await expect(output).not.toBeEmpty();
  return JSON.parse(await output.innerText());
}

test('invitation emits submit and displays parent validation', async ({ page }) => {
  await page.goto('/invitation');
  const submit = page.getByRole('button', { name: 'Send invitation' });
  await expect(page.getByLabel('First name')).toBeVisible();
  await expect(submit).toBeEnabled();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await submit.click();
  await expect(page.getByText('Enter a first name')).toBeVisible();
  await expect(page.getByText('Enter a valid email address')).toBeVisible();
});

test('invitation emits entered details and selected permissions', async ({ page }) => {
  await page.goto('/invitation');
  await page.getByLabel('First name').fill('Synthetic');
  await page.getByLabel('Last name').fill('User');
  await page.getByLabel('Email address').fill('user@example.invalid');
  await page.getByLabel('Manage Users').check();
  await page.getByRole('button', {name:'Send invitation'}).click();
  const data = await submittedData(page);
  expect(data.email).toBe('user@example.invalid');
  expect(data.roles['pui-user-manager']).toBe(true);
  expect(data.roles['pui-case-manager']).toBe(false);
});

test('invitation form supports keyboard selection and passes axe', async ({ page }) => {
  await page.goto('/invitation');
  const checkbox = page.getByLabel('Manage Users');
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  const result = await new AxeBuilder({ page }).include('xuilib-invite-user-form').analyze();
  expect(result.violations).toEqual([]);
});

test('invalid invitation inputs expose their errors accessibly', async ({ page }) => {
  await page.goto('/invitation');
  await page.getByRole('button', {name:'Send invitation'}).click();
  const firstName = page.getByLabel('First name');
  await expect(firstName).toHaveAccessibleDescription(/Enter a first name/);
  await expect(firstName).toHaveAttribute('aria-invalid', 'true');
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations).toEqual([]);
});


test('invitation retains and updates a preselected permission', async ({ page }) => {
  await page.goto('/invitation?preselected=1');
  const checkbox = page.getByLabel('Manage Users');
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await page.getByRole('button', {name:'Send invitation'}).click();
  const data = await submittedData(page);
  expect(data.roles['pui-user-manager']).toBe(false);
});

test('invitation maps case manager to the pui-case-manager role alone', async ({ page }) => {
  await page.goto('/invitation');
  await page.getByLabel('First name').fill('Synthetic');
  await page.getByLabel('Last name').fill('User');
  await page.getByLabel('Email address').fill('user@example.invalid');
  await page.getByLabel('Manage Cases').check();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const data = await submittedData(page);
  await expect(page.getByTestId('invitation-submissions')).toHaveText('1');
  await expect(page.getByTestId('invitation-valid')).toHaveText('true');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(data.roles).toEqual({
    'pui-case-manager': true,
    'pui-user-manager': false,
    'pui-organisation-manager': false
  });
});

test('invitation maps organisation manager to the pui-organisation-manager role alone', async ({ page }) => {
  await page.goto('/invitation');
  await page.getByLabel('First name').fill('Synthetic');
  await page.getByLabel('Last name').fill('User');
  await page.getByLabel('Email address').fill('user@example.invalid');
  await page.getByLabel('Manage Organisation').check();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const data = await submittedData(page);
  expect(data.roles).toEqual({
    'pui-case-manager': false,
    'pui-user-manager': false,
    'pui-organisation-manager': true
  });
});


const inviteDetails = {
  firstName: 'Alex', lastName: 'Taylor', email: 'alex.taylor@example.invalid'
};

for (const { title, removeUserPermission } of [
  { title: 'invitation submits exact details and two selected permissions once', removeUserPermission: false },
  { title: 'invitation removes an unchecked permission before keyboard submission', removeUserPermission: true }
]) {
  test(title, async ({ page }) => {
    await page.goto('/invitation');
    await page.getByLabel('First name').fill(inviteDetails.firstName);
    await page.getByLabel('Last name').fill(inviteDetails.lastName);
    await page.getByLabel('Email address').fill(inviteDetails.email);
    await page.getByLabel('Manage Cases').check();
    const manageUsers = page.getByLabel('Manage Users');
    await manageUsers.check();

    const submit = page.getByRole('button', { name: 'Send invitation' });
    if (removeUserPermission) {
      await manageUsers.uncheck();
      await submit.press('Enter');
    } else {
      await submit.click();
    }

    await expect(page.getByTestId('invitation-submissions')).toHaveText('1');
    await expect(page.getByTestId('invitation-valid')).toHaveText('true');
    await expect.poll(async () => JSON.parse(await page.getByTestId('submitted').innerText())).toEqual({
      ...inviteDetails,
      roles: { 'pui-case-manager': true, 'pui-user-manager': !removeUserPermission, 'pui-organisation-manager': false }
    });
  });
}

test('invitation clears parent validation after correction and retains the name hint', async ({ page }) => {
  await page.goto('/invitation?optionalPermissions');
  const firstName = page.getByLabel('First name');
  const lastName = page.getByLabel('Last name');
  const email = page.getByLabel('Email address');
  const submit = page.getByRole('button', { name: 'Send invitation' });

  await submit.click();
  await expect(page.getByTestId('invitation-valid')).toHaveText('false');
  await expect(firstName).toHaveAccessibleDescription(/Include all middle names.*Enter a first name/);
  await expect(lastName).toHaveAccessibleDescription(/Enter a last name/);
  await expect(email).toHaveAccessibleDescription(/Enter a valid email address/);

  await firstName.fill(inviteDetails.firstName);
  await lastName.fill(inviteDetails.lastName);
  await email.fill(inviteDetails.email);
  await submit.click();

  await expect(page.getByTestId('invitation-valid')).toHaveText('true');
  await expect(page.locator('.govuk-error-message')).toHaveCount(0);
  await expect(firstName).toHaveAccessibleDescription('Include all middle names.');
  await expect(lastName).not.toHaveAttribute('aria-describedby', /.+/);
  await expect(email).not.toHaveAttribute('aria-describedby', /.+/);
  await expect(page.getByTestId('invitation-submissions')).toHaveText('2');
  await expect.poll(async () => JSON.parse(await page.getByTestId('submitted').innerText())).toEqual({
    ...inviteDetails,
    roles: { 'pui-case-manager': false, 'pui-user-manager': false, 'pui-organisation-manager': false }
  });
});

test('permission error is announced by the permissions fieldset', async ({ page }) => {
  await page.goto('/invitation');
  await page.getByRole('button', {name:'Send invitation'}).click();
  const group = page.getByRole('group', {name:'Permissions'});
  await expect(group).toHaveAccessibleDescription(/Choose at least one permission/);
});


test('permissions with an empty error never reference a missing message', async ({ page }) => {
  await page.goto('/invitation?emptyRoleError=1');
  await page.getByRole('button', {name:'Send invitation'}).click();
  const group = page.getByRole('group', {name:'Permissions'});
  const ids = (await group.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  for (const id of ids) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
  await expect(group).toHaveAccessibleDescription('Choose what the user will be able to do. You can change this later.');
});
