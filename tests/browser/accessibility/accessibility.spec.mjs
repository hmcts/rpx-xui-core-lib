import { expect, test } from '@playwright/test';

test('accessibility statement selects the application context and exposes service links', async ({ page }) => {
  for (const [query, expected] of [
    ['', 'Accessibility statement for MyHMCTS Manage Organisation'],
    ['?manage-case', 'Accessibility statement for MyHMCTS Manage Cases'],
    ['?xui-webapp', 'Accessibility statement for MyHMCTS Manage Cases'],
    ['?xui-mo-webapp', 'Accessibility statement for MyHMCTS Manage Organisation'],
    ['?manage-case&xui-mo-webapp', 'Accessibility statement for MyHMCTS Manage Cases'],
  ]) {
    await page.goto(`/accessibility${query}`);
    await expect(page.getByRole('heading', { level: 1, name: expected, exact: true })).toBeVisible();

    if (query === '') {
      await expect(page.getByRole('link', { name: 'Immigration and Asylum', exact: true }))
        .toHaveAttribute('href', 'accessibility#immigration');
      await expect(page.getByRole('link', { name: 'HMCTSforms@justice.gov.uk', exact: true }))
        .toHaveAttribute('href', 'mailto:HMCTSforms@justice.gov.uk');
      await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
      await expect(page.getByText('If you are member of HMCTS staff or the Judiciary speak to your line manager or equivalent in the first instance.', { exact: true }))
        .toHaveCount(1);
    }

    if (query === '?manage-case') {
      await expect(page.getByText('If you are member of HMCTS staff or the Judiciary speak to your line manager or equivalent in the first instance.', { exact: true }))
        .toHaveCount(2);
      await expect(page.getByRole('link', { name: /Equality Advisory and Support Service \(EASS\)/ }))
        .toHaveAttribute('target', '_blank');
    }
  }
  await expect(page.getByRole('link', { name: 'Immigration and Asylum', exact: true })).toHaveAttribute('href', 'accessibility#immigration');
  await expect(page.locator('#immigration')).toBeVisible();
  const abilityNet = page.getByRole('link', { name: 'AbilityNet' });
  await expect(abilityNet).toHaveAttribute('href', 'https://mcmw.abilitynet.org.uk/');
  await expect(abilityNet).toHaveAttribute('target', '_blank');
  await expect(abilityNet).toHaveAttribute('rel', /noopener/);
});

test('accessibility statement translates its visible heading', async ({ page }) => {
  await page.goto('/accessibility?manage-case');
  const response = page.waitForResponse('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Datganiad hygyrchedd MyHMCTS');
});
