import { expect, test } from '@playwright/test';
import { collectPageDiagnostics, finishPageDiagnostics } from '../diagnostics/font-diagnostics.mjs';

test.afterEach(finishPageDiagnostics);

async function openWriters(page) {
  collectPageDiagnostics(page);
  await page.goto('/reference-writers');
  await expect(page.getByRole('heading', { name: 'Reference-backed case writers', exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('textbox', { name: 'Unrelated note', exact: true })).toHaveValue('Keep this note');
}

async function submit(page) {
  await page.getByRole('button', { name: 'Show submission', exact: true }).click();
}

async function submission(page) {
  const text = await page.getByTestId('reference-writer-submission').innerText();
  return text ? JSON.parse(text) : null;
}

test('reference writers restore formatted dynamic choices and submit edited codes without losing a sibling', async ({ page }) => {
  await openWriters(page);
  const dynamic = page.getByRole('region', { name: 'Dynamic choices', exact: true });
  const dropdown = dynamic.getByRole('combobox', { name: /^Restored dropdown/ });
  await expect(dropdown.locator('option:checked')).toHaveText('Beta');
  await expect(dynamic.getByRole('radio', { name: 'Beta', exact: true })).toBeChecked();
  await expect(dynamic.getByRole('checkbox', { name: 'Beta', exact: true })).toBeChecked();
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({
    choice: { value: { code: 'b', label: 'Beta' } }, direction: { value: { code: 'b', label: 'Beta' } },
    choices: { value: [{ code: 'b', label: 'Beta' }] }, safe: 'Keep this note'
  });
  await page.getByRole('textbox', { name: 'Unrelated note', exact: true }).fill('Retain this edited note');
  await dropdown.selectOption({ label: 'Cymru' });
  await dynamic.getByRole('radio', { name: 'Alpha', exact: true }).check();
  await dynamic.getByRole('checkbox', { name: 'Alpha', exact: true }).check();
  await dynamic.getByRole('checkbox', { name: 'Beta', exact: true }).uncheck();
  await dynamic.getByRole('checkbox', { name: 'Cymru', exact: true }).check();
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({
    choice: { value: { code: 'c', label: 'Cymru' } }, direction: { value: { code: 'a', label: 'Alpha' } },
    choices: { value: [{ code: 'a', label: 'Alpha' }, { code: 'c', label: 'Cymru' }] }, safe: 'Retain this edited note'
  });
});

test('reference writers submit the replacement staff identity after real Material reselection', async ({ page }) => {
  await openWriters(page);
  const input = page.getByRole('region', { name: 'Staff writer', exact: true }).getByRole('combobox', { name: 'Assigned staff', exact: true });
  await input.fill('Example');
  await page.getByRole('option', { name: 'Alex Example (alex@example.invalid)', exact: true }).click();
  await expect(input).toHaveValue('Alex Example');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({ staff: { idamId: 'staff-one' }, safe: 'Keep this note' });
  await input.fill('Example');
  await page.getByRole('option', { name: 'Sam Example (sam@example.invalid)', exact: true }).click();
  await expect(input).toHaveValue('Sam Example');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({ staff: { idamId: 'staff-two' }, safe: 'Keep this note' });
  expect(await submission(page)).not.toHaveProperty('staff_staffUserControl');
});

test('reference writers retain a saved judicial identity after focus blur and autocomplete dismissal', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/reference-writers?saved-judicial');
  const input = page.getByRole('region', { name: 'Judicial writer', exact: true }).getByRole('combobox', { name: /^Assigned judicial user/ });
  await expect(input).toHaveValue('Judge Taylor (judge@example.invalid)');
  await page.getByRole('textbox', { name: 'Unrelated note', exact: true }).fill('Keep the edited note');
  await input.focus();
  await input.press('Escape');
  await page.getByRole('textbox', { name: 'Unrelated note', exact: true }).focus();
  await expect(input).toHaveValue('Judge Taylor (judge@example.invalid)');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({
    judicial: { idamId: 'judge-one', personalCode: 'JUDGE-ONE' }, safe: 'Keep the edited note'
  });
  expect(await submission(page)).not.toHaveProperty('judicial_judicialUserControl');
});

test('reference writers recover a judicial lookup error and submit both selected identity fields', async ({ page }) => {
  await openWriters(page);
  const input = page.getByRole('region', { name: 'Judicial writer', exact: true }).getByRole('combobox', { name: /^Assigned judicial user/ });
  await input.fill('unavailable');
  await expect(page.getByRole('option', { name: 'Invalid search term', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Invalid search term', exact: true })).toHaveAttribute('aria-disabled', 'true');
  await input.fill('Taylor');
  await page.getByRole('option', { name: 'Judge Taylor (judge@example.invalid)', exact: true }).click();
  await expect(input).toHaveValue('Judge Taylor (judge@example.invalid)');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({ judicial: { idamId: 'judge-one', personalCode: 'JUDGE-ONE' }, safe: 'Keep this note' });
  expect(await submission(page)).not.toHaveProperty('judicial_judicialUserControl');
});

test('reference writers preserve manual and looked-up address values through the real complex child controls', async ({ page }) => {
  await openWriters(page);
  const address = page.getByRole('region', { name: 'Address writer', exact: true });
  await address.getByRole('link', { name: "I can't enter a UK postcode", exact: true }).click();
  await address.getByRole('textbox', { name: /^Address line 1/ }).fill('22 Manual Street');
  await address.getByRole('textbox', { name: /^Town or city/ }).fill('Abertawe');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({ home: { AddressLine1: '22 Manual Street', PostTown: 'Abertawe' }, safe: 'Keep this note' });
  await address.getByRole('textbox', { name: 'Enter a UK postcode', exact: true }).fill(' sw1a 1aa ');
  await address.getByRole('button', { name: 'Find address', exact: true }).click();
  await address.getByRole('combobox', { name: 'Select an address', exact: true }).selectOption({ label: '10 Test Street, Caerdydd' });
  await expect(address.getByRole('textbox', { name: /^Address line 1/ })).toHaveValue('10 Test Street');
  await expect(page.getByTestId('reference-writer-postcode')).toHaveText('SW1A1AA');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({
    home: { AddressLine1: '10 Test Street', PostTown: 'Caerdydd', PostCode: 'SW1A 1AA', Country: 'United Kingdom' }, safe: 'Keep this note'
  });
});
