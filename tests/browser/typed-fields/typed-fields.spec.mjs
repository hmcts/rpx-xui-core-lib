import { expect, test } from '@playwright/test';
import { collectPageDiagnostics, finishPageDiagnostics } from '../diagnostics/font-diagnostics.mjs';

test.afterEach(finishPageDiagnostics);

test('typed Postcode control binds its entered value to the owning form', async ({ page }) => {
  await page.goto('/typed-fields?mode=postcode');
  const postcode = page.getByRole('textbox', { name: 'Postcode', exact: true });
  await postcode.fill('SW1A 1AA');
  await page.getByRole('button', { name: 'Show submission', exact: true }).click();
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-submission').innerText())?.['advanced-postcode']).toBe('SW1A 1AA');
});

async function openFields(page, query = '') {
  collectPageDiagnostics(page);
  await page.goto(`/typed-fields${query}`);
  // The lazy gallery bootstrap continues after document load.
  await expect(page.getByRole('heading', { name: 'Typed case editing', exact: true })).toBeVisible({ timeout: 30_000 });
}

async function submission(page, expected) {
  await page.getByRole('button', { name: 'Show submission', exact: true }).click();
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-submission').innerText())).toEqual(expected);
}

const initial = { safe: 'Keep this note', amount: '1230', quantity: '2', decision: 'No', route: 'a', neighbour: 'a', options: [] };

test('typed money editing preserves invalid input and exact pence through correction reset and disabled state', async ({ page }) => {
  await openFields(page);
  const amount = page.getByRole('textbox', { name: 'Amount', exact: true });
  const quantity = page.getByRole('textbox', { name: 'Quantity', exact: true });
  await expect(amount).toHaveValue('12.30');
  await expect(quantity).toHaveAttribute('type', 'text');
  await expect(quantity).toHaveAttribute('inputmode', 'decimal');
  await page.getByRole('textbox', { name: 'Unrelated note', exact: true }).fill('Cadw fy nodyn');
  await amount.fill('invalid');
  await amount.press('Tab');
  await expect(page.locator('ccd-write-money-gbp-field .error-message')).toHaveText('The data entered is not valid for Amount');
  await submission(page, { ...initial, safe: 'Cadw fy nodyn', amount: 'invalid' });
  await amount.fill('');
  await amount.pressSequentially('-0.01');
  await quantity.fill('not-a-number');
  await quantity.press('Tab');
  await expect(page.locator('ccd-write-number-field .error-message')).toHaveText('The data entered is not valid for Quantity');
  await submission(page, { ...initial, safe: 'Cadw fy nodyn', amount: '-001', quantity: 'not-a-number' });
  await quantity.fill('3.5');
  await quantity.press('Tab');
  await submission(page, { ...initial, safe: 'Cadw fy nodyn', amount: '-001', quantity: '3.5' });
  await page.getByRole('button', { name: 'Disable amount', exact: true }).click();
  await expect(amount).toBeDisabled();
  await submission(page, { ...initial, safe: 'Cadw fy nodyn', amount: '-001', quantity: '3.5' });
  await page.getByRole('button', { name: 'Enable amount', exact: true }).click();
  await expect(amount).toBeEnabled();
  await page.getByRole('button', { name: 'Reset amount', exact: true }).click();
  await expect(amount).toHaveValue('');
  await submission(page, { ...initial, safe: 'Cadw fy nodyn', amount: null, quantity: '3.5' });
  await amount.pressSequentially('45.67');
  await amount.press('Tab');
  await submission(page, { ...initial, safe: 'Cadw fy nodyn', amount: '4567', quantity: '3.5' });
});

test('typed choices distinguish a valid negative answer from missing mandatory selections and preserve radio ownership', async ({ page }) => {
  await openFields(page);
  const decision = page.getByRole('group', { name: 'Decision', exact: true });
  const route = page.getByRole('group', { name: 'Route', exact: true });
  const neighbour = page.getByRole('group', { name: 'Neighbour route', exact: true });
  const options = page.getByRole('group', { name: 'Required options', exact: true });
  await expect(decision.getByRole('radio', { name: 'No', exact: true })).toBeChecked();
  await expect(page.getByTestId('typed-validity')).toHaveText('INVALID');
  await page.getByRole('button', { name: 'Check values', exact: true }).click();
  await expect(page.locator('ccd-write-multi-select-list-field .error-message')).toHaveText('Required options is required');
  await options.getByRole('checkbox', { name: 'Beta', exact: true }).check();
  await expect(page.getByTestId('typed-validity')).toHaveText('VALID');
  await expect(page.locator('ccd-write-multi-select-list-field .error-message')).toHaveCount(0);
  await route.getByRole('radio', { name: 'Beta', exact: true }).press('Space');
  await expect(route.getByRole('radio', { name: 'Beta', exact: true })).toBeChecked();
  await expect(neighbour.getByRole('radio', { name: 'Alpha', exact: true })).toBeChecked();
  await decision.getByRole('radio', { name: 'Yes', exact: true }).check();
  await submission(page, { ...initial, decision: 'Yes', route: 'b', options: ['b'] });
  await decision.getByRole('radio', { name: 'No', exact: true }).check();
  await options.getByRole('checkbox', { name: 'Alpha', exact: true }).check();
  await submission(page, { ...initial, route: 'b', options: ['b', 'a'] });
  await options.getByRole('checkbox', { name: 'Beta', exact: true }).uncheck();
  await options.getByRole('checkbox', { name: 'Alpha', exact: true }).uncheck();
  await expect(page.getByTestId('typed-validity')).toHaveText('INVALID');
  await submission(page, { ...initial, route: 'b' });
  await options.getByRole('checkbox', { name: 'Alpha', exact: true }).check();
  await expect(page.getByTestId('typed-validity')).toHaveText('VALID');
  await submission(page, { ...initial, route: 'b', options: ['a'] });
});

test('typed dynamic choices bind source options and preserve selected option objects', async ({ page }) => {
  await openFields(page, '?mode=dynamic');
  const list = page.getByRole('combobox', { name: 'Dynamic list', exact: true });
  const radios = page.getByRole('group', { name: 'Dynamic radio', exact: true });
  const radio = radios.getByRole('radio', { name: 'Two', exact: true });
  const multi = page.getByRole('group', { name: 'Dynamic multi', exact: true });

  await expect(radios).toBeVisible();
  await list.selectOption({ label: 'Two' });
  await radio.check();
  await multi.getByRole('checkbox', { name: 'One', exact: true }).check();
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())).toMatchObject({
    'Dynamic list': 'two',
    'Dynamic radio': 'two',
    'Dynamic multi': [{ code: 'one', label: 'One' }]
  });

  await multi.getByRole('checkbox', { name: 'Two', exact: true }).check();
  await multi.getByRole('checkbox', { name: 'One', exact: true }).uncheck();
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())['Dynamic multi']).toEqual([{ code: 'two', label: 'Two' }]);
  await multi.getByRole('checkbox', { name: 'Two', exact: true }).uncheck();
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())['Dynamic multi']).toEqual([]);
  await radios.getByRole('radio', { name: 'One', exact: true }).check();
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())).toMatchObject({ 'Dynamic radio': 'one' });
});

test('typed mandatory dynamic dropdown stays invalid at its placeholder and recovers after selection', async ({ page }) => {
  await openFields(page, '?mode=dynamic');
  const list = page.getByRole('combobox', { name: 'Dynamic list', exact: true });
  await expect(list).toHaveClass(/ng-invalid/);

  await list.selectOption({ label: 'One' });
  await expect(list).toHaveClass(/ng-valid/);
  await list.selectOption({ label: '--Select a value--' });
  await expect(list).toHaveClass(/ng-invalid/);
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())).toMatchObject({ 'Dynamic list': null });

  await list.selectOption({ label: 'Two' });
  await expect(list).toHaveClass(/ng-valid/);
  await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())).toMatchObject({ 'Dynamic list': 'two' });
});

for (const [source, title, initialCode, initialLabel] of [
  ['formatted', 'typed dynamic multi-select restores formatted option data and edits full values', 'one', 'One'],
  ['explicit', 'typed dynamic multi-select preserves explicit selected values over formatted data', 'two', 'Two']
]) {
  test(title, async ({ page }) => {
    await openFields(page, `?mode=dynamic&dynamic-multi=${source}`);
    const multi = page.getByRole('group', { name: 'Dynamic multi', exact: true });
    const one = multi.getByRole('checkbox', { name: 'One', exact: true });
    const two = multi.getByRole('checkbox', { name: 'Two', exact: true });

    await expect(multi.getByRole('checkbox', { name: initialLabel, exact: true })).toBeChecked();
    await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())['Dynamic multi']).toEqual([{ code: initialCode, label: initialLabel }]);
    await one.setChecked(false);
    await two.setChecked(false);
    await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())['Dynamic multi']).toEqual([]);
    await one.check();
    await expect.poll(async () => JSON.parse(await page.getByTestId('typed-values').innerText())['Dynamic multi']).toEqual([{ code: 'one', label: 'One' }]);
    await expect(two).not.toBeChecked();
  });
}
