import { expect, test } from '@playwright/test';
import { collectPageDiagnostics, finishPageDiagnostics } from '../diagnostics/font-diagnostics.mjs';
import { tabKey } from '../keyboard.mjs';

test.afterEach(finishPageDiagnostics);

test.beforeEach(async ({ browser, browserName }, testInfo) => {
  const actual = browser.browserType().name();
  expect(actual).toBe(browserName);
  await testInfo.attach('browser-runtime', { body: JSON.stringify({ engine: actual, version: browser.version(), platform: process.platform }), contentType: 'application/json' });
});

async function openCollection(page) {
  collectPageDiagnostics(page);
  await page.goto('/collection-editor');
  // Navigation load precedes the lazy gallery bootstrap on a cold worker.
  await expect(page.getByRole('heading', { name: 'Collection editing', exact: true })).toBeVisible({ timeout: 30_000 });
}

function rows(section) {
  return section.locator('.collection-indicator > .form-group > .form-group');
}

async function expectSubmission(page, expected) {
  await page.getByRole('button', { name: 'Show submission', exact: true }).click();
  await expect.poll(async () => {
    const text = await page.getByTestId('collection-submission').innerText();
    return text ? JSON.parse(text) : null;
  }).toEqual(expected);
}

const choices = [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }];
const choice = index => ({ value: choices[index], list_items: choices });
const originalNotes = [{ id: 'note-a', value: 'First note' }, { id: 'note-b', value: 'Second note' }, { id: 'note-c', value: 'Trydydd nodyn' }];

async function confirmRemoval(page, row, action) {
  await row.getByRole('button', { name: /^Remove / }).press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Are you sure you want to remove the item?', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: action, exact: true }).press('Enter');
  await expect(dialog).toHaveCount(0);
}

test('collection editing cancels then confirms middle removal without losing surviving complex rows or sibling edits', async ({ page, browserName }, testInfo) => {
  await openCollection(page);
  const people = page.getByRole('region', { name: 'People collection', exact: true });
  await expect(rows(people)).toHaveCount(3);
  const lastInput = rows(people).nth(2).getByRole('textbox', { name: 'Name (Optional)', exact: true });
  const survivor = await lastInput.elementHandle();
  expect(survivor).not.toBeNull();
  await lastInput.fill('Ceri wedi newid');
  await rows(people).first().getByRole('combobox', { name: 'Choice (Optional)', exact: true }).selectOption({ label: 'Beta' });
  await page.getByRole('textbox', { name: 'Unrelated note', exact: true }).fill('Keep my sibling edit');
  const before = { safe: 'Keep my sibling edit', people: [
    { id: 'person-a', value: { name: 'Alex', choice: choice(1) } },
    { id: 'person-b', value: { name: 'Sam', choice: choice(1) } },
    { id: 'person-c', value: { name: 'Ceri wedi newid', choice: choice(0) } }
  ], notes: originalNotes };
  await expectSubmission(page, before);
  await confirmRemoval(page, rows(people).nth(1), 'Cancel');
  await expect(rows(people).nth(1).getByRole('button', { name: 'Remove Person 2', exact: true })).toBeFocused();
  await expectSubmission(page, before);
  await confirmRemoval(page, rows(people).nth(1), 'Remove');
  await expect(rows(people)).toHaveCount(2);
  const surviving = rows(people).nth(1).getByRole('textbox', { name: 'Name (Optional)', exact: true });
  expect(await surviving.evaluate((element, previous) => element === previous, survivor)).toBe(true);
  await expect(surviving).toHaveValue('Ceri wedi newid');
  await expect(surviving).toHaveAttribute('id', 'section_2_people_1_name');
  await testInfo.attach('focus-after-confirmed-removal', { body: JSON.stringify(await page.evaluate(() => ({
    tagName: document.activeElement?.tagName, id: document.activeElement?.id
  }))), contentType: 'application/json' });
  await rows(people).nth(1).getByText('Name (Optional)', { exact: true }).click();
  await expect(surviving).toBeFocused();
  await page.keyboard.press(tabKey(browserName));
  await expect(rows(people).nth(1).getByRole('combobox', { name: 'Choice (Optional)', exact: true })).toBeFocused();
  await surviving.fill('Ceri survives');
  await expectSubmission(page, { ...before, people: [before.people[0],
    { id: 'person-c', value: { name: 'Ceri survives', choice: choice(0) } }] });
});

test('collection editing adds and removes simple rows with unique input identities and exact submitted values', async ({ page }) => {
  await openCollection(page);
  const notes = page.getByRole('region', { name: 'Notes collection', exact: true });
  await expect(rows(notes)).toHaveCount(3);
  const inputs = () => rows(notes).getByRole('textbox');
  const retained = await inputs().nth(2).elementHandle();
  await inputs().nth(2).fill('Cadw’r nodyn');
  await notes.getByRole('button', { name: 'Add new', exact: true }).first().click();
  await expect(rows(notes)).toHaveCount(4);
  await expect(inputs().last()).toBeFocused();
  await inputs().last().fill('New note');
  const checkIds = async () => {
    const controls = await rows(notes).evaluateAll(items => items.map(item => ({
      id: item.querySelector('ccd-write-text-field input')?.id,
      labelFor: item.querySelector('ccd-write-text-field label')?.getAttribute('for'),
      headerFor: item.querySelector('.collection-title label')?.getAttribute('for')
    })));
    expect(controls.every(control => Boolean(control.id) && control.labelFor === control.id && control.headerFor === control.id)).toBe(true);
    for (let index = 0; index < controls.length; index++) {
      await expect(inputs().nth(index)).toHaveAttribute('id', `section_2_notes_${index}_value`);
      await expect(inputs().nth(index)).toHaveAccessibleName(index ? `Note ${index + 1}` : 'Note');
    }
    expect(new Set(controls.map(control => control.id)).size).toBe(controls.length);
  };
  await checkIds();
  await confirmRemoval(page, rows(notes).nth(1), 'Remove');
  await expect(rows(notes)).toHaveCount(3);
  expect(await inputs().nth(1).evaluate((element, previous) => element === previous, retained)).toBe(true);
  await checkIds();
  const ids = await page.locator('[id]').evaluateAll(elements => elements.map(element => element.id));
  expect(new Set(ids).size).toBe(ids.length);
  await expectSubmission(page, {
    notes: [{ id: 'note-a', value: 'First note' }, { id: 'note-c', value: 'Cadw’r nodyn' }, { id: null, value: 'New note' }],
    safe: 'Keep this note', people: [
    { id: 'person-a', value: { name: 'Alex', choice: choice(0) } },
    { id: 'person-b', value: { name: 'Sam', choice: choice(1) } },
    { id: 'person-c', value: { name: 'Ceri', choice: choice(0) } }
  ] });
});
