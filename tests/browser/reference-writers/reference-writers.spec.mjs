import { expect, test } from '@playwright/test';
import { collectPageDiagnostics, finishPageDiagnostics } from '../diagnostics/font-diagnostics.mjs';

test.afterEach(finishPageDiagnostics);

async function openWriters(page, path = '/reference-writers', diagnosticOptions) {
  collectPageDiagnostics(page, diagnosticOptions);
  await page.goto(path);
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

test('CaseField address lookup routes a postcode 503 through the Core service and renders the no-address option with a null model', async ({ page }) => {
  await openWriters(page, '/reference-writers?postcode-503', {
    expectedConsoleErrors: [
      {
        label: 'postcode 503 console response',
        count: 1,
        matches: (event, url) => event.messageType === 'error'
          && event.text === 'Failed to load resource: the server responded with a status of 503 (Service Unavailable)'
          && url.pathname === '/external/addresses'
          && url.search === '?postcode=AB12CD'
      },
      {
        label: 'Core postcode lookup error log',
        count: 1,
        matches: (event, url) => event.messageType === 'error'
          && event.text.startsWith('{level: error, message: An error occurred retrieving addresses for postcode., timestamp:')
          && (url.pathname === '/@vite/client' || /^\/chunk-[A-Z0-9_-]+\.js$/.test(url.pathname))
      }
    ]
  });
  const address = page.getByRole('region', { name: 'Address writer', exact: true });
  await page.route(url => {
    const requestUrl = new URL(url);
    return requestUrl.pathname === '/external/addresses' && requestUrl.searchParams.get('postcode') === 'AB12CD';
  }, route => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'address service unavailable' })
  }));

  const responsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/external/addresses' && url.searchParams.get('postcode') === 'AB12CD';
  });
  const homePostcode = address.locator('#reference_home_postcodeInput');
  await homePostcode.fill('AB12 CD');
  await address.getByRole('button', { name: 'Find address', exact: true }).first().click();

  const response = await responsePromise;
  expect(response.status()).toBe(503);
  const addressSelect = address.getByRole('combobox', { name: 'Select an address', exact: true });
  await expect(addressSelect).toBeVisible();
  await expect(address.getByRole('alert')).toHaveText('We could not look up the address. Try again or enter the address manually.');
  await expect(addressSelect).toHaveText('No address found');
  await expect(page.getByTestId('reference-writer-home-value')).toHaveText('null');
});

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

test('reference writers keep staff precedence in mixed identity results and clear the selected mandatory staff identity', async ({ page }) => {
  await openWriters(page, '/reference-writers?mixed-staff');
  const writer = page.getByRole('region', { name: 'Staff writer', exact: true });
  const input = writer.getByRole('combobox', { name: 'Assigned staff', exact: true });
  const note = page.getByRole('textbox', { name: 'Unrelated note', exact: true });
  const status = page.getByTestId('reference-writer-identity-status');
  await expect(input).toHaveValue('');
  await expect(input).toHaveClass(/\bng-invalid\b/);
  await note.fill('Keep the staff note');
  await submit(page);
  await expect(status).toHaveText('INVALID');

  await input.fill('Alex');
  const listbox = page.getByRole('listbox');
  await expect(listbox.getByRole('option')).toHaveText([
    'Alex Staff (alex.staff@example.invalid)',
    'Alex Judge (alex.judge@example.invalid)'
  ]);
  await listbox.getByRole('option', { name: 'Alex Staff (alex.staff@example.invalid)', exact: true }).click();
  await expect(input).toHaveValue('Alex Staff');
  await expect(input).toHaveClass(/\bng-valid\b/);
  await submit(page);
  await expect(status).toHaveText('VALID');
  await expect.poll(async () => (await submission(page))?.staff).toEqual({ idamId: 'shared-user' });

  await input.press('ControlOrMeta+A');
  await input.press('Backspace');
  await note.click();
  await expect(input).toHaveValue('');
  await expect(input).toHaveClass(/\bng-invalid\b/);
  await submit(page);
  await expect(status).toHaveText('INVALID');
  await expect.poll(async () => (await submission(page))?.staff).toEqual({ idamId: null });
  const payload = await submission(page);
  expect(payload).toHaveProperty('safe', 'Keep the staff note');
  expect(payload).not.toHaveProperty('staff_staffUserControl');
});

test('reference writers retain a saved judicial identity after focus blur and autocomplete dismissal', async ({ page }) => {
  await openWriters(page, '/reference-writers?saved-judicial');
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

test('reference writers clear both judicial identity fields after deleting a fresh mandatory selection', async ({ page }) => {
  await openWriters(page, '/reference-writers?mandatory-judicial');
  const writer = page.getByRole('region', { name: 'Judicial writer', exact: true });
  const input = writer.getByRole('combobox', { name: 'Assigned judicial user', exact: true });
  const note = page.getByRole('textbox', { name: 'Unrelated note', exact: true });
  const status = page.getByTestId('reference-writer-identity-status');
  await expect(input).toHaveValue('');
  await expect(input).toHaveClass(/\bng-invalid\b/);
  await note.fill('Keep the judicial note');
  await submit(page);
  await expect(status).toHaveText('INVALID');

  await input.fill('Taylor');
  await page.getByRole('listbox').getByRole('option', { name: 'Judge Taylor (judge@example.invalid)', exact: true }).click();
  await expect(input).toHaveValue('Judge Taylor (judge@example.invalid)');
  await expect(input).toHaveClass(/\bng-valid\b/);
  await submit(page);
  await expect(status).toHaveText('VALID');
  await expect.poll(async () => (await submission(page))?.judicial).toEqual({
    idamId: 'judge-one', personalCode: 'JUDGE-ONE'
  });

  await input.press('ControlOrMeta+A');
  await input.press('Backspace');
  await note.click();
  await expect(input).toHaveValue('');
  await expect(input).toHaveClass(/\bng-invalid\b/);
  await submit(page);
  await expect(status).toHaveText('INVALID');

  await expect.poll(async () => (await submission(page))?.judicial).toEqual({
    idamId: null, personalCode: null
  });
  const payload = await submission(page);
  expect(payload).toHaveProperty('safe', 'Keep the judicial note');
  expect(payload).not.toHaveProperty('judicial_judicialUserControl');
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

const caseReferenceError = 'Please use a valid 16 Digit Case Reference';
const validPlainCaseReference = '1234567812345678';

async function expectCaseReferenceSnapshot(writer, reference, valid) {
  await writer.getByRole('button', { name: 'Capture case reference', exact: true }).click();
  await expect.poll(async () => JSON.parse(await writer.getByTestId('reference-writer-case-link').innerText())).toEqual({
    payload: { 'writer-link': { CaseReference: reference } },
    valid
  });
}

test('reference writers open a mandatory CaseLink cleanly and keep each valid reference format', async ({ page }) => {
  await openWriters(page, '/reference-writers?case-link=empty');
  const writer = page.getByRole('region', { name: 'Case reference writer', exact: true });
  const input = writer.getByRole('textbox', { name: 'Related case reference', exact: true });
  const error = writer.getByText(caseReferenceError, { exact: true });

  await expect(input).toHaveValue('');
  await expect(error).toBeHidden();
  await expectCaseReferenceSnapshot(writer, null, true);
  for (const reference of [validPlainCaseReference, '1234-5678-1234-5678', '1234 5678 1234 5678']) {
    await input.fill(reference);
    await expectCaseReferenceSnapshot(writer, reference, true);
    await expect(input).toHaveValue(reference);
    await expect(error).toBeHidden();
  }

  await input.fill('');
  await expect(error).toBeVisible();
  await expectCaseReferenceSnapshot(writer, '', false);
});

test('reference writers reject all four malformed CaseLinks and recover on the same control', async ({ page }) => {
  await openWriters(page, '/reference-writers?case-link=empty');
  const writer = page.getByRole('region', { name: 'Case reference writer', exact: true });
  const input = writer.getByRole('textbox', { name: 'Related case reference', exact: true });
  const error = writer.getByText(caseReferenceError, { exact: true });

  for (const malformed of ['123456781234567', '12345678123456789', '1234/5678/1234/5678', 'abcd567812345678']) {
    await input.fill(malformed);
    await expect(error).toBeVisible();
    await expectCaseReferenceSnapshot(writer, malformed, false);

    await input.fill(validPlainCaseReference);
    await expect(error).toBeHidden();
    await expectCaseReferenceSnapshot(writer, validPlainCaseReference, true);
  }
});

async function expectOrganisationPayload(writer, id, name) {
  await writer.getByRole('button', { name: 'Capture organisation', exact: true }).click();
  await expect.poll(async () => JSON.parse(await writer.getByTestId('reference-writer-organisation').innerText())).toEqual({
    'writer-org': { OrganisationID: id, OrganisationName: name }
  });
}

test('reference writers recover an unmatched organisation search and select, clear and replace both identity fields', async ({ page }) => {
  await openWriters(page, '/reference-writers?organisation=available');
  const writer = page.getByRole('region', { name: 'Organisation writer', exact: true });
  const search = writer.getByRole('textbox', {
    name: 'You can only search for organisations already registered with MyHMCTS. For example, you can search by organisation name or address.',
    exact: true
  });
  const selection = writer.getByRole('link', { name: 'Select', exact: true });
  const noResults = writer.getByText('No results found.', { exact: true });

  await search.pressSequentially('missing organisation');
  await expect(noResults).toBeVisible();
  await expect(selection).toHaveCount(0);
  await expectOrganisationPayload(writer, null, null);

  await search.fill('sw1a1aa');
  await expect(noResults).toBeHidden();
  await expect(writer.getByRole('heading', { name: 'Alpha Legal', exact: true })).toBeVisible();
  await selection.click();
  await expect(search).toBeDisabled();
  await expect(search).toHaveValue('');
  await expectOrganisationPayload(writer, 'ORG-A', 'Alpha Legal');

  await writer.getByRole('link', { name: 'Clear', exact: true }).click();
  await expect(search).toBeEnabled();
  await expect(search).toHaveValue('');
  await expectOrganisationPayload(writer, null, null);

  await search.fill('Beta');
  await expect(writer.getByRole('heading', { name: 'Beta Legal', exact: true })).toBeVisible();
  await selection.click();
  await expectOrganisationPayload(writer, 'ORG-B', 'Beta Legal');
});

test('reference writers show unavailable organisation data without search or selection and retain empty identity fields', async ({ page }) => {
  await openWriters(page, '/reference-writers?organisation=unavailable');
  const writer = page.getByRole('region', { name: 'Organisation writer', exact: true });

  await expect(writer.getByText('Organisation search is currently unavailable.', { exact: true })).toBeVisible();
  await expect(writer.getByRole('textbox')).toHaveCount(0);
  await expect(writer.getByRole('link', { name: 'Select', exact: true })).toHaveCount(0);
  await expectOrganisationPayload(writer, null, null);
});

test('reference writers preserve manual and looked-up address values through the real complex child controls', async ({ page }) => {
  await openWriters(page);
  const address = page.getByRole('region', { name: 'Address writer', exact: true });
  const home = address.locator('ccd-field-write').filter({ hasText: 'Home address' });
  await home.getByRole('link', { name: "I can't enter a UK postcode", exact: true }).click();
  await home.getByRole('textbox', { name: /^Address line 1/ }).fill('22 Manual Street');
  await home.getByRole('textbox', { name: /^Town or city/ }).fill('Abertawe');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({ home: { AddressLine1: '22 Manual Street', PostTown: 'Abertawe' }, safe: 'Keep this note' });
  await home.getByRole('textbox', { name: 'Enter a UK postcode', exact: true }).fill(' sw1a 1aa ');
  await home.getByRole('button', { name: 'Find address', exact: true }).click();
  await home.getByRole('combobox', { name: 'Select an address', exact: true }).selectOption({ label: '10 Test Street, Caerdydd' });
  await expect(home.getByRole('textbox', { name: /^Address line 1/ })).toHaveValue('10 Test Street');
  await expect(page.getByTestId('reference-writer-postcode')).toHaveText('SW1A1AA');
  await submit(page);
  await expect.poll(() => submission(page)).toMatchObject({
    home: { AddressLine1: '10 Test Street', PostTown: 'Caerdydd', PostCode: 'SW1A 1AA', Country: 'United Kingdom' }, safe: 'Keep this note'
  });
});


test('reference writers submit UK and global addresses together through real complex child controls', async ({ page }) => {
  await openWriters(page);
  const address = page.getByRole('region', { name: 'Address writer', exact: true });
  const ukWriter = address.locator('ccd-field-write').filter({ hasText: 'Home address' });
  const globalWriter = address.locator('ccd-field-write').filter({ hasText: 'International address' });

  await ukWriter.getByRole('textbox', { name: 'Enter a UK postcode', exact: true }).fill('SW1A 1AA');
  await ukWriter.getByRole('button', { name: 'Find address', exact: true }).click();
  await ukWriter.getByRole('combobox', { name: 'Select an address', exact: true }).selectOption({ label: '10 Test Street, Caerdydd' });
  await globalWriter.getByRole('link', { name: "I can't enter a UK postcode", exact: true }).click();
  await globalWriter.getByRole('textbox', { name: /^Address line 1/ }).fill('42 Global Road');
  await globalWriter.getByRole('textbox', { name: /^Town or city/ }).fill('Paris');
  await globalWriter.getByRole('textbox', { name: /^Country/ }).fill('France');
  await submit(page);

  await expect.poll(() => submission(page)).toMatchObject({
    home: { AddressLine1: '10 Test Street', PostTown: 'Caerdydd', PostCode: 'SW1A 1AA', Country: 'United Kingdom' },
    international: { AddressLine1: '42 Global Road', PostTown: 'Paris', Country: 'France' },
    safe: 'Keep this note'
  });
});

test('reference writers recover from invalid and empty postcode searches before submitting a valid address', async ({ page }) => {
  await openWriters(page);
  const address = page.getByRole('region', { name: 'Address writer', exact: true });
  const writer = address.locator('ccd-field-write').filter({ hasText: 'Home address' });
  const postcode = writer.getByRole('textbox', { name: 'Enter a UK postcode', exact: true });
  const lookup = writer.getByRole('button', { name: 'Find address', exact: true });

  await lookup.click();
  await expect(writer.getByText('Enter a Postcode', { exact: true })).toBeVisible();
  await postcode.fill('!invalid!');
  await lookup.click();
  await expect(writer.getByText('Enter a valid Postcode', { exact: true })).toBeVisible();

  await postcode.fill('SW1A 2AA');
  await lookup.click();
  await expect(writer.getByRole('combobox', { name: 'Select an address', exact: true })).toContainText('No address found');
  await postcode.fill('SW1A 1AA');
  await lookup.click();
  await writer.getByRole('combobox', { name: 'Select an address', exact: true }).selectOption({ label: '10 Test Street, Caerdydd' });
  await expect(writer.getByText('Enter a valid Postcode', { exact: true })).toBeHidden();
  await submit(page);

  await expect.poll(() => submission(page)).toMatchObject({
    home: { AddressLine1: '10 Test Street', PostTown: 'Caerdydd', PostCode: 'SW1A 1AA', Country: 'United Kingdom' },
    safe: 'Keep this note'
  });
  expect(JSON.parse(await page.getByTestId('reference-writer-requests').innerText())).toEqual(['SW1A2AA', 'SW1A1AA']);
});
