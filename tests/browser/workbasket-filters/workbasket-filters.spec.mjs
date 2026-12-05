import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

function pageErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

async function fixture(page) {
  return page.evaluate(() => window.workbasketFiltersFixture());
}

test('Workbasket filters renders its selectors and host fields accessibly', async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto('/workbasket-filters');

  await expect(page.getByRole('heading', { name: 'Workbasket filters diagnostic' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Jurisdiction' }).locator('option:checked')).toHaveText('Probate');
  await expect(page.getByRole('combobox', { name: 'Case type' })).toBeEnabled();
  await expect(page.getByRole('combobox', { name: 'State' })).toBeEnabled();
  await expect(page.getByLabel('Case reference')).toBeVisible();
  await expect(page.locator('#dynamic-inputs')).toHaveAttribute('data-count', '1');
  const jurisdiction = page.getByRole('combobox', { name: 'Jurisdiction' });
  for (const [width, expectedFontSize] of [[640, 14.67], [641, 16]]) {
    await page.setViewportSize({ width, height: 720 });
    const fontSize = await jurisdiction.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeCloseTo(expectedFontSize, 1);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(await new AxeBuilder({ page }).analyze()).toMatchObject({ violations: [] });
  expect(errors).toEqual([]);
});

test('Workbasket filters applies the selected state with its query parameters and resets', async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto('/workbasket-filters');

  await page.getByRole('combobox', { name: 'State' }).selectOption({ label: 'Closed' });
  await page.getByRole('button', { name: 'Apply filter' }).click();
  await expect.poll(() => fixture(page)).toMatchObject({
    applied: {
      selected: { jurisdiction: { id: 'PROBATE' }, caseType: { id: 'Grant' }, caseState: { id: 'Closed' }, page: 1 },
      queryParams: { jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Closed' }
    },
    resets: 0
  });

  await page.getByRole('button', { name: 'Reset filter' }).click();
  await expect(page.getByTestId('reset-count')).toHaveText('1', { timeout: 2_000 });
  await expect.poll(() => fixture(page)).toMatchObject({ resets: 1 });
  expect(errors).toEqual([]);
});

test('Workbasket filters disables dependent controls when no case types or states are available', async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto('/workbasket-filters');

  const jurisdiction = page.getByRole('combobox', { name: 'Jurisdiction' });
  const caseType = page.getByRole('combobox', { name: 'Case type' });
  const state = page.getByRole('combobox', { name: 'State' });
  const apply = page.getByRole('button', { name: 'Apply filter' });

  await jurisdiction.selectOption({ label: 'No case types' });
  await expect(caseType).toBeDisabled();
  await expect(state).toBeDisabled();
  await expect(apply).toBeDisabled();

  await jurisdiction.selectOption({ label: 'No states' });
  await expect(caseType).toBeEnabled();
  await expect(caseType.locator('option:checked')).toHaveText('No states available');
  await expect(state).toBeDisabled();
  await expect(state.locator('option:checked')).toHaveText('Any');
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect.poll(() => fixture(page)).toMatchObject({
    applied: {
      selected: { jurisdiction: { id: 'NO_STATES' }, caseType: { id: 'NO_STATES_TYPE' }, caseState: null },
      queryParams: { jurisdiction: 'NO_STATES', 'case-type': 'NO_STATES_TYPE' }
    }
  });
  expect(errors).toEqual([]);
});
