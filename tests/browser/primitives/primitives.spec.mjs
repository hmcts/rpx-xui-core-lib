import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => { await page.goto('/primitives'); });

test('banner renders and removes the configured success message and icon', async ({ page }) => {
  const banner = page.locator('xuilib-hmcts-banner');
  const successBanner = banner.locator('.hmcts-banner--success');
  await expect(successBanner).toBeVisible();
  await expect(banner.locator('.hmcts-banner-title--success')).toHaveText('Update');
  await expect(successBanner).toHaveCSS('border-top-width', '5px');
  await expect(successBanner).toHaveCSS('border-top-color', 'rgb(0, 112, 60)');
  await expect(successBanner).toHaveCSS('color', 'rgb(0, 112, 60)');
  await expect(banner.locator('.hmcts-banner__message')).toHaveCSS('font-size', '19px');
  await expect(banner.locator('.hmcts-banner__icon--success')).toBeVisible();
  await expect(banner.locator('.hmcts-banner__icon--success')).toHaveCount(1);
  await expect(banner.locator('.hmcts-banner__assistive')).toHaveText('success');
  await expect(banner).toContainText('Saved');
  await page.getByRole('button', { name: 'Toggle banner title' }).click();
  await expect(banner.locator('.hmcts-banner-title')).toHaveCount(0);
  await expect(successBanner).toBeVisible();
  await page.getByRole('button', { name: 'Toggle banner', exact: true }).click();
  await expect(banner.locator('.hmcts-banner')).toHaveCount(0);
});

test('success and warning banners render distinct messages and assistive labels', async ({ page }) => {
  await page.goto('/primitives?commonlibCoverage=true');
  const success = page.getByTestId('feedback-success').locator('.hmcts-banner--success');
  const warning = page.getByTestId('feedback-warning').locator('.hmcts-banner--warning');

  await expect(success).toContainText('The action was saved');
  await expect(warning).toContainText('Action needs attention');
  await expect(page.getByTestId('feedback-success').locator('.hmcts-banner-title--success')).toHaveText('Completed');
  await expect(success.locator('.hmcts-banner__assistive')).toHaveText('success');
  await expect(warning.locator('.hmcts-banner__assistive')).toHaveText('warning');
  await expect(success.locator('.hmcts-banner__icon--success')).toHaveCount(1);
  await expect(success).not.toContainText('Action needs attention');
  await expect(warning).not.toContainText('The action was saved');
});

test('form label associates the field and retains optional heading variants', async ({ page }) => {
  const field = page.getByRole('textbox', { name: /Case name/ });
  await expect(field).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Case name');
  await expect(page.locator('label[for="caseName"]')).toContainText('(optional)');
  await page.getByRole('button', { name: 'Toggle label heading' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
  await expect(field).toBeVisible();
});

test('GOV.UK form-group wrapper exposes its group and described-by contract', async ({ page }) => {
  const wrapper = page.getByTestId('form-group-demo');
  const group = wrapper.locator('.govuk-form-group');
  const fieldset = wrapper.getByRole('group', { name: 'Wrapped options' });

  await expect(group).toHaveAttribute('formgroupname', 'wrapped-options-form-group');
  await expect(fieldset).toHaveAccessibleName('Wrapped options');
  await expect(fieldset).toHaveAccessibleDescription(/The wrapper owns this hint.*Choose at least one option/);
  await expect(fieldset).toHaveAttribute('aria-describedby', 'wrapped-options-hint wrapped-options-error');
  await expect(page.locator('#wrapped-options-hint')).toHaveCount(1);
  await expect(page.locator('#wrapped-options-error')).toHaveCount(1);
  await expect(wrapper.getByText('The wrapper owns this hint.', { exact: true })).toBeVisible();
  const checkbox = wrapper.getByRole('checkbox', { name: 'Wrapped option' });
  await expect(checkbox).toBeVisible();
  await expect(wrapper.locator('#wrapped-options-error')).toContainText('Choose at least one option');
  const previousControl = page.locator('xuilib-gov-uk-input').getByRole('textbox', { name: 'Synthetic name', exact: true });
  await previousControl.focus();
  await expect(previousControl).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(checkbox).toBeFocused();
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('heading label and banner use translated messages', async ({ page }) => {
  const response = page.waitForResponse('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Enw achos');
  await expect(page.locator('xuilib-hmcts-banner')).toContainText('Wedi cadw');
});

test('primitives pass scoped serious accessibility checks', async ({ page }) => {
  await expect(page.locator('xuilib-hmcts-banner .hmcts-banner--success')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Case name/ })).toBeVisible();
  const result = await new AxeBuilder({ page }).include('core-primitives-host').analyze();
  expect(result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
});

test('non-heading label preserves supplied text when language changes', async ({ page }) => {
  await page.getByRole('button', { name: 'Toggle label heading' }).click();
  const response = page.waitForResponse('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole('textbox', { name: /Case name/ })).toBeVisible();
  await expect(page.locator('xuilib-hmcts-banner')).toContainText('Wedi cadw');
});
