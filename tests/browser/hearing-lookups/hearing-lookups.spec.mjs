import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('judicial lookup supports keyboard selection and an accessible name', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const input = page.getByRole('combobox', { name: 'Find a judge' });
  await expect(input).toHaveAttribute('id', 'hearing-judge');
  await expect(page.getByRole('combobox', { name: 'Secondary judge' })).toHaveAttribute('id', 'secondary-hearing-judge');
  await input.fill('alex');
  await expect(page.getByRole('option', { name: 'Alex Judge (alex.judge@example.test)' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('selected-judge')).toHaveText('Alex Judge');
  await expect(input).toHaveValue('Alex Judge (alex.judge@example.test)');
  const report = await new AxeBuilder({ page }).include('main').withRules(['label']).analyze();
  expect(report.violations).toEqual([]);
});

test('judicial lookup clears the selected control with the keyboard and retains selection history', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const input = page.getByRole('combobox', { name: 'Find a judge' });
  const selected = {
    idamId: 'judge-1', fullName: 'Alex Judge', emailId: 'alex.judge@example.test',
    isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', knownAs: '', personalCode: 'J1', surname: 'Judge', title: 'Judge'
  };
  await input.fill('Alex');
  await expect(page.getByRole('option', { name: 'Alex Judge (alex.judge@example.test)' })).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');

  await expect.poll(async () => JSON.parse(await page.getByTestId('judge-control').innerText())).toEqual(selected);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-judge-history').innerText())).toEqual([selected]);
  await expect(input).toHaveValue('Alex Judge (alex.judge@example.test)');

  await input.press('ControlOrMeta+A');
  await input.press('Backspace');
  await expect(input).toHaveValue('');
  await expect.poll(async () => JSON.parse(await page.getByTestId('judge-control').innerText())).toBeNull();
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-judge-history').innerText())).toEqual([selected]);
  await expect(page.getByRole('option')).toHaveCount(0);
});

test('venue lookup supports keyboard selection and unique labelled instances', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const input = page.getByRole('combobox', { name: 'Find a venue' });
  await expect(input).toHaveAttribute('id', 'hearing-venue');
  await expect(page.getByRole('combobox', { name: 'Secondary venue' })).toHaveAttribute('id', 'secondary-hearing-venue');
  await input.fill('SW1');
  await expect(page.getByRole('option', { name: 'SW1A Postcode Court' })).toBeVisible();
  await input.press('Backspace');
  await expect(page.getByRole('option', { name: 'SW1A Postcode Court' })).toHaveCount(0);
  await input.fill('synthetic');
  await expect(page.getByRole('option', { name: 'Synthetic Hearing Centre' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('selected-venue')).toHaveText('Synthetic Hearing Centre');
  await expect(input).toHaveValue('Synthetic Hearing Centre');
  await expect(page.getByRole('option', { name: 'No results found' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add venue' }).click();
  await expect(input).toHaveValue('');
  const report = await new AxeBuilder({ page }).include('main').withRules(['label']).analyze();
  expect(report.violations).toEqual([]);
});

test('an exact judicial name auto-selects while retaining its visible input label', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const judge = page.getByRole('combobox', { name: 'Find a judge' });
  await judge.fill('Alex Judge');
  await expect(page.getByTestId('selected-judge')).toHaveText('Alex Judge');
  await expect(judge).toHaveValue('Alex Judge (alex.judge@example.test)');
});

test('an exact venue name auto-selects while retaining its visible input label', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const venue = page.getByRole('combobox', { name: 'Find a venue' });
  await venue.fill('Synthetic Hearing Centre');
  await expect(page.getByTestId('selected-venue')).toHaveText('Synthetic Hearing Centre');
  await expect(venue).toHaveValue('Synthetic Hearing Centre');
});

test('duplicate exact judicial names stay visible without auto-selecting either person', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const judge = page.getByRole('combobox', { name: 'Find a judge' });
  await judge.fill('Shared Judge');
  await expect(page.getByRole('option', { name: 'Shared Judge (first@example.test)' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Shared Judge (second@example.test)' })).toBeVisible();
  await expect(page.getByTestId('selected-judge')).toBeEmpty();
});

test('duplicate exact venue names stay visible without auto-selecting either venue', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const venue = page.getByRole('combobox', { name: 'Find a venue' });
  await venue.fill('Shared Venue');
  await expect(page.getByRole('option', { name: 'Shared Venue', exact: true })).toHaveCount(2);
  await expect(page.getByTestId('selected-venue')).toBeEmpty();
});

test('venue filters selected, duplicate and nameless results, then recovers after empty results', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const venue = page.getByRole('combobox', { name: 'Find a venue', exact: true });
  await page.getByRole('button', { name: 'Select existing venue' }).click();
  await venue.fill('filtered');
  await expect(page.getByRole('option', { name: 'Shared Venue', exact: true })).toHaveCount(2);
  await expect(page.getByRole('option', { name: 'Synthetic Hearing Centre', exact: true })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Nameless Venue', exact: true })).toHaveCount(0);

  await venue.fill('Nobody');
  await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible();
  await venue.fill('recover');
  await expect(page.getByRole('option', { name: 'Recovered Venue' })).toBeVisible();
  await venue.press('ArrowDown');
  await venue.press('Enter');
  await expect(page.getByTestId('selected-venue')).toHaveText('Recovered Venue');
  await expect(venue).toHaveValue('Recovered Venue');
});

for (const kind of ['judge', 'venue']) test(`${kind} lookup retains unselected text during parent validation and clears on reset`, async ({ page }) => {
  await page.goto('/hearing-lookups');
  const input = page.getByRole('combobox', { name: `Find a ${kind}` });
  const typed = kind === 'judge' ? 'Partial judge' : 'Partial venue';
  await input.fill(typed);
  // An option or empty-result state proves the real debounce/search has completed.
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.getByRole('button', { name: `Validate ${kind}`, exact: true }).click();
  await expect(page.getByTestId(`${kind}-validation`)).toHaveText(`Select a ${kind}`);
  await expect(input).toHaveValue(typed);
  await page.getByRole('button', { name: kind === 'judge' ? 'Reset judge' : 'Add venue', exact: true }).click();
  await expect(input).toHaveValue('');
});

test('lookup disabled inputs lock the native fields and can be enabled again', async ({ page }) => {
  await page.goto('/hearing-lookups');
  const judge = page.getByRole('combobox', { name: 'Find a judge' });
  const venue = page.getByRole('combobox', { name: 'Find a venue', exact: true });
  await expect(judge).toBeEnabled();
  await expect(venue).toBeEnabled();
  await page.getByRole('button', { name: 'Toggle lookup availability' }).click();
  await expect(judge).toBeDisabled();
  await expect(venue).toBeDisabled();
  await page.getByRole('button', { name: 'Toggle lookup availability' }).click();
  await expect(judge).toBeEnabled();
  await expect(venue).toBeEnabled();
  await judge.fill('alex');
  await expect(page.getByRole('option', { name: 'Alex Judge (alex.judge@example.test)' })).toBeVisible();
  await judge.press('Escape');
  await venue.fill('synthetic');
  await expect(page.getByRole('option', { name: 'Synthetic Hearing Centre' })).toBeVisible();
});

test('SearchJudicials selects the visible result with a pointer action and records the exact model', async ({ page }) => {
  const selected = {
    idamId: 'demo-judge',
    fullName: 'Judge Alex Taylor',
    emailId: 'alex@example.test',
    isJudge: 'Y',
    isMagistrate: 'N',
    isPanelMember: 'N',
    knownAs: 'Alex',
    personalCode: 'demo-code',
    surname: 'Taylor',
    title: 'Judge'
  };
  await page.route('**/api/prd/judicial/getJudicialUsersSearch', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([selected]) }));
  await page.goto('/hearing-lookups?http');
  const input = page.getByRole('combobox', { name: 'Find a judge' });
  const response = page.waitForResponse('**/api/prd/judicial/getJudicialUsersSearch');
  await input.fill('Alex');
  expect((await response).status()).toBe(200);
  const option = page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' });
  await expect(option).toBeVisible();
  await expect(option).toBeEnabled();
  await option.click();

  await expect.poll(async () => JSON.parse(await page.getByTestId('judge-control').innerText())).toEqual(selected);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-judge-history').innerText())).toEqual([selected]);
});
