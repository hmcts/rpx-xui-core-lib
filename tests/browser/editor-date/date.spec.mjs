import { expect, test } from '@playwright/test';

test('date input preserves validation and values across translations', async ({ page }) => {
  await page.route('**/translations/cy', async route => {
    const { phrases } = route.request().postDataJSON();
    const dictionary = { Day: 'Dydd', Month: 'Mis', Year: 'Blwyddyn' };
    await route.fulfill({ status: 200, json: { translations: Object.fromEntries(phrases.map(phrase => [phrase, dictionary[phrase] ?? phrase])) } });
  });
  await page.goto('/editor-date');
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByTestId('valid')).toHaveText('false');
  const day = page.getByRole('textbox', { name: 'Day' });
  const month = page.getByRole('textbox', { name: 'Month' });
  const year = page.getByRole('textbox', { name: 'Year' });
  await day.pressSequentially('29'); await month.pressSequentially('02');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByRole('textbox', { name: 'Dydd' })).toHaveValue('29');
  await expect(page.getByRole('textbox', { name: 'Mis' })).toHaveValue('02');
  await expect(page.getByRole('textbox', { name: 'Blwyddyn' })).toHaveValue('');
  await expect(page.getByTestId('valid')).toHaveText('false');
  await page.getByRole('button', { name: 'English' }).click();
  await year.pressSequentially('2024');
  await expect(page.getByTestId('valid')).toHaveText('true');
  await expect(page.getByTestId('value')).toHaveText('2024-02-29');
});

test('date input has accessible keyboard reachable date fields', async ({ page }) => {
  await page.goto('/editor-date');
  const day = page.getByRole('textbox', { name: 'Day' });
  const month = page.getByRole('textbox', { name: 'Month' });
  const year = page.getByRole('textbox', { name: 'Year' });
  await day.focus();
  await expect(day).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(month).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(year).toBeFocused();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const results = await new AxeBuilder({ page }).include('core-editor-date-host').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
});

test('date input keeps an incomplete mandatory value invalid before accepting a complete date', async ({ page }) => {
  await page.goto('/editor-date');
  await page.getByRole('textbox', { name: 'Day' }).fill('03');
  await page.getByRole('textbox', { name: 'Month' }).fill('02');
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByTestId('valid')).toHaveText('false');

  await page.getByRole('textbox', { name: 'Year' }).fill('2024');
  await page.getByRole('textbox', { name: 'Year' }).press('Tab');
  await expect(page.getByTestId('valid')).toHaveText('true');
  await expect(page.getByTestId('value')).toHaveText('2024-02-03');
});

test('date input rejects a cleared mandatory value before accepting a complete date', async ({ page }) => {
  await page.goto('/editor-date');
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByTestId('valid')).toHaveText('false');

  await page.getByRole('textbox', { name: 'Day' }).fill('03');
  await page.getByRole('textbox', { name: 'Month' }).fill('02');
  await page.getByRole('textbox', { name: 'Year' }).fill('2026');
  await page.getByRole('textbox', { name: 'Year' }).press('Tab');
  await expect(page.getByTestId('valid')).toHaveText('true');
  await expect(page.getByTestId('value')).toHaveText('2026-02-03');
});

test('date input rejects an impossible calendar date', async ({ page }) => {
  await page.goto('/editor-date');
  await page.getByRole('textbox', { name: 'Day' }).fill('31');
  await page.getByRole('textbox', { name: 'Month' }).fill('02');
  await page.getByRole('textbox', { name: 'Year' }).fill('2024');
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByTestId('valid')).toHaveText('false');
});

test('date input accepts leap day only in a leap year', async ({ page }) => {
  await page.goto('/editor-date');
  const day = page.getByRole('textbox', { name: 'Day' });
  const month = page.getByRole('textbox', { name: 'Month' });
  const year = page.getByRole('textbox', { name: 'Year' });
  await day.fill('29'); await month.fill('02'); await year.fill('2024');
  await year.press('Tab');
  await expect(page.getByTestId('valid')).toHaveText('true');
  await year.fill('2023');
  await year.press('Tab');
  await expect(page.getByTestId('valid')).toHaveText('false');
});

test('Toolkit date input preserves its initial ISO value and binds an edited ISO date', async ({ page }) => {
  await page.goto('/editor-date?source=toolkit');
  await expect(page.getByRole('textbox', { name: 'Day' })).toHaveValue('09');
  await expect(page.getByRole('textbox', { name: 'Month' })).toHaveValue('04');
  await expect(page.getByRole('textbox', { name: 'Year' })).toHaveValue('2021');
  await expect(page.getByTestId('valid')).toHaveText('true');

  await page.getByRole('textbox', { name: 'Day' }).fill('3');
  await page.getByRole('textbox', { name: 'Month' }).fill('2');
  await page.getByRole('textbox', { name: 'Year' }).fill('2026');
  await page.getByRole('textbox', { name: 'Year' }).press('Tab');
  await expect(page.getByTestId('value')).toHaveText('2026-02-03');
  await expect(page.getByTestId('valid')).toHaveText('true');
  await expect(page.getByTestId('errors')).toHaveText('null');
});

test('Toolkit date input rejects partial and cleared input then accepts correction', async ({ page }) => {
  await page.goto('/editor-date?source=toolkit');
  await page.getByRole('textbox', { name: 'Day' }).fill('');
  await page.getByRole('textbox', { name: 'Day' }).press('Tab');
  await expect(page.getByTestId('value')).toHaveText('2021-04-');
  await expect(page.getByTestId('valid')).toHaveText('false');
  await expect(page.getByTestId('errors')).toHaveText('{"pattern":"Date is not valid"}');

  await page.getByRole('textbox', { name: 'Month' }).fill('');
  await page.getByRole('textbox', { name: 'Year' }).fill('');
  await page.getByRole('textbox', { name: 'Year' }).press('Tab');
  await expect(page.getByTestId('value')).toHaveText('');
  await expect(page.getByTestId('valid')).toHaveText('false');
  await expect(page.getByTestId('errors')).toHaveText('{"required":"This field is required"}');

  await page.getByRole('textbox', { name: 'Day' }).fill('3');
  await page.getByRole('textbox', { name: 'Month' }).fill('2');
  await page.getByRole('textbox', { name: 'Year' }).fill('2026');
  await page.getByRole('textbox', { name: 'Year' }).press('Tab');
  await expect(page.getByTestId('value')).toHaveText('2026-02-03');
  await expect(page.getByTestId('valid')).toHaveText('true');
  await expect(page.getByTestId('errors')).toHaveText('null');
});

test('Toolkit date input displays exact date parts from valid and malformed initial values', async ({ page }) => {
  await page.goto('/editor-date?value=2021-04-09T08%3A02%3A27.542');
  await expect(page.getByRole('textbox', { name: 'Day' })).toHaveValue('09');
  await expect(page.getByRole('textbox', { name: 'Month' })).toHaveValue('04');
  await expect(page.getByRole('textbox', { name: 'Year' })).toHaveValue('2021');

  await page.goto('/editor-date?value=someRandomValue');
  await expect(page.getByRole('textbox', { name: 'Day' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Month' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Year' })).toHaveValue('someRandomValue');
});

test('Toolkit date input renders string and cleared day, month and year values', async ({ page }) => {
  await page.goto('/editor-date?source=toolkit');
  const day = page.getByRole('textbox', { name: 'Day' });
  const month = page.getByRole('textbox', { name: 'Month' });
  const year = page.getByRole('textbox', { name: 'Year' });

  await expect(day).toHaveValue('09');
  await expect(month).toHaveValue('04');
  await expect(year).toHaveValue('2021');
  await day.fill('');
  await expect(day).toHaveValue('');
  await month.fill('');
  await expect(month).toHaveValue('');
  await year.fill('');
  await expect(year).toHaveValue('');
});

test('Toolkit date input initializes time parts only when mandatory and date-time are both enabled', async ({ page }) => {
  await page.goto('/editor-date?dateTime=true&mandatory=true&value=null');
  await expect(page.getByRole('textbox', { name: 'Day' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Month' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Year' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Hour' })).toHaveValue('00');
  await expect(page.getByRole('textbox', { name: 'Minute' })).toHaveValue('00');
  await expect(page.getByRole('textbox', { name: 'Second' })).toHaveValue('00');

  await page.goto('/editor-date?dateTime=true&mandatory=false&value=null');
  await expect(page.getByRole('textbox', { name: 'Day' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Month' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Year' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Hour' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Minute' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Second' })).toHaveValue('');
});

test('Toolkit date input renders the supported year bounds in the actual form', async ({ page }) => {
  await page.goto('/editor-date?source=toolkit');
  const day = page.getByRole('textbox', { name: 'Day' });
  const month = page.getByRole('textbox', { name: 'Month' });
  const year = page.getByRole('textbox', { name: 'Year' });
  const validate = page.getByRole('button', { name: 'Validate' });

  await day.fill('01'); await month.fill('01'); await year.fill('1900'); await year.press('Tab');
  await validate.click();
  await expect(page.getByTestId('valid')).toHaveText('true');
  await year.fill('1899'); await year.press('Tab'); await validate.click();
  await expect(page.getByTestId('valid')).toHaveText('false');
  await year.fill('2099'); await year.press('Tab'); await validate.click();
  await expect(page.getByTestId('valid')).toHaveText('true');
  await year.fill('2100'); await year.press('Tab'); await validate.click();
  await expect(page.getByTestId('valid')).toHaveText('false');
});
