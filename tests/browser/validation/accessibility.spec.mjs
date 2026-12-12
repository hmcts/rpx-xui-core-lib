import { tabKey } from '../keyboard.mjs';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const permissionNames = ['Manage cases', 'Manage users', 'Manage organisations', 'Manage finances'];
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Validation diagnostic pilot' })).toBeVisible();
});

test('validator states retain semantic headings and keyboard-accessible transitions', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Date validator', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Radio-group validator', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Checkbox validator', exact: true })).toBeVisible();

  const dateStatus = page.getByTestId('date-validator-status');
  await expect(dateStatus).toHaveText('invalid');
  const setValidDate = page.getByRole('button', { name: 'Set valid date', exact: true });
  await setValidDate.focus();
  await expect(setValidDate).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dateStatus).toHaveText('valid');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, `Axe violations: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
});

test('validation keyboard traversal toggles roles and submits with Enter and Space', async ({ page, browserName }) => {
  const roles = permissionNames.map(name => page.getByRole('checkbox', { name, exact: true }));
  const submit = page.getByRole('button', { name: 'Submit', exact: true });
  const formValidity = page.getByTestId('invite-form-validity');
  const alert = page.getByRole('alert');

  await page.keyboard.press(tabKey(browserName));
  await expect(roles[0]).toBeFocused();
  await page.keyboard.press('Space');
  await expect(roles[0]).toBeChecked();
  await expect(formValidity).toHaveText('Valid');
  await page.keyboard.press('Space');
  await expect(roles[0]).not.toBeChecked();
  await expect(formValidity).toHaveText('Invalid');
  await expect(alert).toHaveCount(0);
  for (const role of roles.slice(1)) {
    await page.keyboard.press(tabKey(browserName));
    await expect(role).toBeFocused();
  }
  await page.keyboard.press(tabKey(browserName));
  await expect(submit).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(alert).toHaveText('You must select at least one action');

  await page.keyboard.press(tabKey(browserName, true));
  await expect(roles[3]).toBeFocused();
  await page.keyboard.press('Space');
  await expect(roles[3]).toBeChecked();
  await expect(formValidity).toHaveText('Valid');
  await expect(alert).toHaveCount(0);
  await page.keyboard.press(tabKey(browserName, true));
  await expect(roles[2]).toBeFocused();
  await page.keyboard.press('Space');
  await expect(roles[2]).toBeChecked();
  await expect(formValidity).toHaveText('Valid');
  await page.keyboard.press(tabKey(browserName));
  await expect(roles[3]).toBeFocused();
  await page.keyboard.press('Space');
  await expect(roles[3]).not.toBeChecked();
  await expect(formValidity).toHaveText('Valid');
  await page.keyboard.press(tabKey(browserName, true));
  await expect(roles[2]).toBeFocused();
  await page.keyboard.press('Space');
  await expect(roles[2]).not.toBeChecked();
  await expect(formValidity).toHaveText('Invalid');
  await expect(alert).toHaveText('You must select at least one action');

  await page.reload();
  await expect(formValidity).toHaveText('Invalid');
  await expect(alert).toHaveCount(0);
  await page.keyboard.press(tabKey(browserName));
  await expect(roles[0]).toBeFocused();
  for (const role of roles.slice(1)) {
    await page.keyboard.press(tabKey(browserName));
    await expect(role).toBeFocused();
  }
  await page.keyboard.press(tabKey(browserName));
  await expect(submit).toBeFocused();
  await page.keyboard.press('Space');
  await expect(alert).toHaveText('You must select at least one action');
});

for (const state of ['initial', 'invalid-submit', 'valid']) {
  test(`validation ${state} exposes accessible roles and passes axe`, async ({ page }) => {
    const group = page.getByRole('group', { name: 'User permissions', exact: true });
    const roles = permissionNames.map(name => group.getByRole('checkbox', { name, exact: true }));
    const submit = page.getByRole('button', { name: 'Submit', exact: true });
    await expect(group).toBeVisible();
    for (const role of roles) await expect(role).not.toBeChecked();
    await expect(submit).toBeVisible();

    if (state !== 'initial') await submit.click();
    if (state === 'valid') {
      await expect(page.getByRole('alert')).toHaveText('You must select at least one action');
      await roles[2].click();
      await expect(roles[2]).toBeChecked();
    }
    await expect(page.getByTestId('invite-form-validity')).toHaveText(state === 'valid' ? 'Valid' : 'Invalid');
    if (state === 'invalid-submit') {
      await expect(page.getByRole('alert')).toMatchAriaSnapshot('- alert: You must select at least one action');
      for (const role of roles) await expect(role).toHaveAttribute('aria-invalid', 'true');
      await expect(group).toHaveAccessibleDescription('You must select at least one action');
    } else {
      await expect(page.getByRole('alert')).toHaveCount(0);
      for (const role of roles) await expect(role).not.toHaveAttribute('aria-invalid');
      await expect(group).toHaveAccessibleDescription('');
    }

    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(violations, `Axe violations (${state}): ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });
}

test('validation axe detects the label rule when a checkbox label is removed', async ({ page }, testInfo) => {
  await page.getByRole('checkbox', { name: 'Manage cases', exact: true }).evaluate((checkbox) => {
    checkbox.parentElement.replaceWith(checkbox);
  });
  await expect(page.getByRole('checkbox', { name: '', exact: true })).toHaveCount(1);
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
  await testInfo.attach('axe-label-fault', { body: JSON.stringify(violations, null, 2), contentType: 'application/json' });
  expect(violations.map(({ id }) => id), JSON.stringify(violations, null, 2)).toContain('label');
  const labelViolation = violations.find(({ id }) => id === 'label');
  expect(labelViolation.nodes.map(({ target }) => target)).toContainEqual(['input[formcontrolname="pui-case-manager"]']);
});
