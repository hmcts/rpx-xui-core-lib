import { readJsonOutput } from '../read-json-output.mjs';
import { collectPageDiagnostics, finishPageDiagnostics } from '../diagnostics/font-diagnostics.mjs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.afterEach(finishPageDiagnostics);

test('FindWorkType parent adds multiple selections, excludes them from results, removes one and submits the survivor', async ({ page }) => {
  await page.goto('/task-lookups?parent');
  const input = page.locator('#inputWorkTypeSearch');
  await input.fill('Task');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
  await page.evaluate(() => window.lookupHarness.answerWorkChoices(0));
  await expect(page.getByRole('option')).toHaveText(['Review case', 'Create task']);

  await page.getByRole('option', { name: 'Review case', exact: true }).click();
  await page.getByRole('link', { name: 'Add work type' }).click();
  await expect.poll(() => readJsonOutput(page.getByTestId('work-form'))).toEqual({ workTypes: [{ key: 'review', label: 'Review case' }] });

  await input.fill('Task');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(2);
  await page.evaluate(() => window.lookupHarness.answerWorkChoices(1));
  await expect(page.getByRole('option')).toHaveText(['Create task']);
  await page.getByRole('option', { name: 'Create task', exact: true }).click();
  await page.getByRole('link', { name: 'Add work type' }).click();
  await expect.poll(() => readJsonOutput(page.getByTestId('work-form'))).toEqual({ workTypes: [
    { key: 'review', label: 'Review case' }, { key: 'create', label: 'Create task' }
  ] });

  await page.getByRole('link', { name: 'Review case' }).click();
  await page.getByRole('button', { name: 'Submit work form' }).click();
  await expect.poll(() => readJsonOutput(page.getByTestId('work-form'))).toEqual({ workTypes: [{ key: 'create', label: 'Create task' }] });
});

test('FindWorkType parent clears unmatched draft on submit while retaining committed selection', async ({ page }) => {
  await page.goto('/task-lookups?parent');
  const input = page.locator('#inputWorkTypeSearch');
  await input.fill('Task');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
  await page.evaluate(() => window.lookupHarness.answerWorkChoices(0));
  await page.getByRole('option', { name: 'Review case', exact: true }).click();
  await page.getByRole('link', { name: 'Add work type' }).click();
  await expect.poll(() => readJsonOutput(page.getByTestId('work-form'))).toEqual({ workTypes: [{ key: 'review', label: 'Review case' }] });

  await input.fill('Nobody');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(2);
  await page.evaluate(() => window.lookupHarness.emptyWork(1));
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();
  await input.press('Escape');
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeHidden();
  await expect(input).toHaveValue('Nobody');
  await page.getByRole('button', { name: 'Submit work form' }).click();
  await expect(input).toHaveValue('');
  await expect.poll(() => readJsonOutput(page.getByTestId('work-form'))).toEqual({ workTypes: [{ key: 'review', label: 'Review case' }] });
});

test('FindWorkType single clears on typing and submits only the keyboard replacement', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/task-lookups?parent&single-work-type');
  const picker = page.locator('xuilib-find-work-type');
  const input = picker.getByRole('combobox', { name: 'Search for a work type by name', exact: true });
  const workForm = page.getByTestId('work-form');
  const review = { key: 'review', label: 'Review case' };
  const create = { key: 'create', label: 'Create task' };

  async function answerSearch(term, workType) {
    await expect.poll(() => page.evaluate(
      query => window.lookupHarness.workTypeTerms().filter(requested => requested === query).length,
      term
    )).toBe(1);
    await page.evaluate(({ query, option }) => {
      const index = window.lookupHarness.workTypeTerms().indexOf(query);
      window.lookupHarness.answerWork(index, option.label, option.key);
    }, { query: term, option: workType });
  }

  await expect(picker.getByRole('link', { name: 'Add work type', exact: true })).toHaveCount(0);
  await input.fill('Review');
  await answerSearch('Review', review);
  await page.getByRole('option', { name: review.label, exact: true }).click();
  await expect(input).toHaveValue(review.label);
  await expect.poll(() => readJsonOutput(workForm)).toEqual({ workTypes: [review] });

  await input.selectText();
  await input.press('c');
  await expect(input).toHaveValue('c');
  await expect.poll(() => readJsonOutput(workForm), {
    message: 'Typing a new work type must clear the committed single selection before replacement',
  }).toEqual({ workTypes: [] });

  await input.fill('Create');
  await answerSearch('Create', create);
  await expect(page.getByRole('option')).toHaveText([create.label]);
  const replacement = page.getByRole('option', { name: create.label, exact: true });
  await expect(replacement).toBeVisible();
  const activeId = await replacement.getAttribute('id');
  expect(activeId).toBeTruthy();
  await expect(input).toHaveAttribute('aria-activedescendant', activeId);
  await input.press('Enter');
  await expect.poll(() => readJsonOutput(workForm)).toEqual({ workTypes: [create] });

  await page.getByRole('button', { name: 'Submit work form', exact: true }).click();
  await expect(input).toHaveValue(create.label);
  await expect.poll(() => readJsonOutput(workForm)).toEqual({ workTypes: [create] });
});

test('FindTaskName parent selects and emits the exact nested task record', async ({ page }) => {
  await page.goto('/task-lookups');
  const input = page.locator('#inputSelectTaskName');
  await input.fill('unknown');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await expect.poll(() => page.evaluate(() => window.lookupHarness.taskServices())).toEqual(['IA']);
  await page.evaluate(() => window.lookupHarness.answerTaskRecord(0));
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();

  await input.fill('hearing');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(2);
  await expect.poll(() => page.evaluate(() => window.lookupHarness.taskServices())).toEqual(['IA', 'IA']);
  await page.evaluate(() => window.lookupHarness.answerTaskRecord(1));
  await expect(page.getByRole('option')).toHaveText(['Review Hearing bundle']);
  await expect(page.getByRole('option', { name: 'Review Hearing bundle', exact: true })).toBeVisible();
  await page.getByRole('option', { name: 'Review Hearing bundle', exact: true }).click();
  const expected = { task_type: { task_type_id: 'review-hearing-bundle', task_type_name: 'Review Hearing bundle' } };
  await expect(page.getByTestId('task-selected-record')).toHaveText(JSON.stringify(expected));
  await expect(input).toHaveValue('Review Hearing bundle');
});

test('task-name renders parent validation after an empty search without selecting a task', async ({ page }) => {
  await page.goto('/task-lookups?taskA11y');
  const input = page.locator('#inputSelectTaskName');
  await input.fill('unknown');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await page.evaluate(() => window.lookupHarness.emptyTask(0));
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();
  await expect(page.getByTestId('task-selected-record')).toHaveText('"null"');
  await expect(input).not.toHaveAccessibleDescription(/Select a valid task name/);

  await page.getByRole('button', { name: 'Show task error' }).click();
  await expect(input).toHaveAccessibleDescription(/Select a valid task name/);
  await expect(page.getByTestId('task-selected-record')).toHaveText('"null"');
});

test('task-name lookup rejects an old response after input changes', async ({ page }) => {
  await page.goto('/task-lookups');
  const input = page.locator('#inputSelectTaskName');
  await input.fill('old'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await input.fill('new'); await page.evaluate(() => window.lookupHarness.answerTask(0, 'old'));
  await expect(page.getByRole('option', { name: 'old' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(2);
  await page.evaluate(() => window.lookupHarness.answerTask(1, 'new'));
  await expect(page.getByRole('option', { name: 'new' })).toBeVisible();
});

test('work-type lookup rejects an old response after input changes', async ({ page }) => {
  await page.goto('/task-lookups');
  const input = page.locator('#inputWorkTypeSearch');
  await expect(input).toBeEnabled();
  await input.fill('old'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
  await input.fill('new'); await page.evaluate(() => window.lookupHarness.answerWork(0, 'old'));
  await expect(page.getByRole('option', { name: 'old' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(2);
  await page.evaluate(() => window.lookupHarness.answerWork(1, 'new'));
  await expect(page.getByRole('option', { name: 'new' })).toBeVisible();
});

test('SearchWorkType waits for the minimum term and prevents numeric input', async ({ page }) => {
  await page.goto('/task-lookups');
  const input = page.locator('#inputWorkTypeSearch');

  await input.fill('Re');
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => window.lookupHarness.counts()[1])).toBe(0);

  await input.fill('Review');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
  await page.evaluate(() => window.lookupHarness.answerWork(0, 'Review case'));
  await expect(page.getByRole('option', { name: 'Review case', exact: true })).toBeVisible();

  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('Review case');
  await input.press('1');
  await expect(input).toHaveValue('Review case');
});

test('work-type empty results recover to a new keyboard selection', async ({ page }) => {
  await page.goto('/task-lookups');
  const input = page.locator('#inputWorkTypeSearch');

  await input.fill('Review');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
  await page.evaluate(() => window.lookupHarness.answerWork(0, 'Review case'));
  await expect(page.getByRole('option', { name: 'Review case', exact: true })).toBeVisible();

  await input.fill('Nobody');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(2);
  await page.evaluate(() => window.lookupHarness.emptyWork(1));
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Review case', exact: true })).toHaveCount(0);

  await input.fill('Create');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(3);
  await page.evaluate(() => window.lookupHarness.answerWork(2, 'Create task'));
  const option = page.getByRole('option', { name: 'Create task', exact: true });
  await expect(option).toBeVisible();
  expect(await page.locator('body').ariaSnapshot()).toContain('option "Create task"');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('Create task');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, `Axe violations: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-work-type').innerText())).toEqual({ key: 'Create task', label: 'Create task' });
  await expect.poll(() => page.evaluate(() => window.lookupHarness.workTypeTerms())).toEqual(['Review', 'Nobody', 'Create']);
});

test('SearchWorkType supports Home, End and Delete while editing', async ({ page }) => {
  await page.goto('/task-lookups');
  const input = page.locator('#inputWorkTypeSearch');
  await input.fill('Review');

  await input.press('Home');
  await input.press('X');
  await expect(input).toHaveValue('XReview');

  await input.press('End');
  await input.press('Space');
  await input.pressSequentially('case');
  await expect(input).toHaveValue('XReview case');

  await input.press('Home');
  await input.press('Delete');
  await expect(input).toHaveValue('Review case');
});

test('task-name shows no-results only after an empty successful response', async ({ page }) => {
  await page.goto('/task-lookups'); const input = page.locator('#inputSelectTaskName');
  await input.fill('missing'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await page.evaluate(() => window.lookupHarness.emptyTask(0));
  await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible();
  await input.fill('new'); await expect(page.getByRole('option', { name: 'No results found' })).toHaveCount(0);
});

test('task-name reports a service failure and recovers on later input', async ({ page }) => {
  await page.goto('/task-lookups'); const input = page.locator('#inputSelectTaskName');
  await input.fill('first'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await page.evaluate(() => window.lookupHarness.failTask(0));
  await expect(page.getByRole('alert')).toContainText('Unable to search for task names. Try again.');
  await expect(page.getByRole('option', { name: 'No results found' })).toHaveCount(0);
  await input.fill('second'); await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(2);
  await page.evaluate(() => window.lookupHarness.answerTask(1, 'second'));
  await expect(page.getByRole('option', { name: 'second' })).toBeVisible();
});

test('work-type parent initializes disabled without an Angular error', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/task-lookups?parent&disabled');
  const input = page.locator('#inputWorkTypeSearch');
  await expect(input).toBeEnabled();
  await input.fill('work');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
});

test('task-name retained parent control emits after recreation', async ({ page }) => {
  await page.goto('/task-lookups?retained'); const input = page.locator('#inputSelectTaskNameretained');
  await expect(input).toHaveValue('Retained'); await input.fill('abc');
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await expect(page.getByTestId('task-selected')).toHaveText('null');
  await page.getByRole('button', { name: 'Toggle task component' }).click(); await expect(input).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle task component' }).click(); await expect(input).toHaveValue('abc');
  await input.fill('def'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(2);
});

test('task-name legacy focus id remains stable after the component is recreated', async ({ page }) => {
  await page.goto('/task-lookups?remount');
  const input = page.locator('#inputSelectTaskName');
  await expect(input).toHaveCount(1);
  await page.getByRole('button', { name: 'Toggle task component' }).click();
  await expect(input).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle task component' }).click();
  await expect(input).toHaveCount(1);
  await input.focus();
  await expect(input).toBeFocused();
});

test('task-name uses its stable default and explicit ids while work-type retains legacy IDs', async ({ page }) => {
  await page.goto('/task-lookups?duplicates');
  await expect(page.locator('[id="inputSelectTaskName"]')).toHaveCount(1);
  await expect(page.locator('[id="inputSelectTaskNamesecond"]')).toHaveCount(1);
  await expect(page.locator('[id="inputWorkTypeSearch"]')).toHaveCount(2);
  await expect(page.locator('#inputSelectTaskName')).toHaveAttribute('aria-describedby', 'sub-title-hint');
  await expect(page.locator('#inputSelectTaskNamesecond')).toHaveAttribute('aria-describedby', 'sub-title-hintsecond');
  await expect(page.locator('[id="sub-title-hint"]')).toHaveCount(1);
  await expect(page.locator('[id="sub-title-hintsecond"]')).toHaveCount(1);
  await expect(page.locator('[id="inputSelectTaskNamesecond"]')).toHaveAccessibleName('select a task name');
  await page.getByRole('button', { name: 'Show duplicate task errors' }).click();
  await expect(page.locator('[id="validation-error"]')).toHaveCount(1);
  await expect(page.locator('[id="validation-errorsecond"]')).toHaveCount(1);
  await expect(page.locator('#inputSelectTaskName')).toHaveAttribute('aria-describedby', 'sub-title-hint validation-error');
  await expect(page.locator('#inputSelectTaskNamesecond')).toHaveAttribute('aria-describedby', 'sub-title-hintsecond validation-errorsecond');
});

test('task-name reports a malformed response and accepts a later valid result', async ({ page }) => {
  await page.goto('/task-lookups'); const input = page.locator('#inputSelectTaskName');
  await input.fill('first'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
  await page.evaluate(() => window.lookupHarness.malformedTask(0));
  await expect(page.getByRole('alert')).toContainText('Unable to search for task names. Try again.');
  await expect(page.getByRole('option', { name: 'No results found' })).toHaveCount(0);
  await input.fill('second'); await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(2);
  await page.evaluate(() => window.lookupHarness.answerTask(1, 'second'));
  await expect(page.getByRole('option', { name: 'second' })).toBeVisible();
});

for (const cached of [false, true]) {
  test(`work-type ${cached ? 'cached-service' : 'default'} lookup reports error and recovers`, async ({ page }) => {
    await page.goto(cached ? '/task-lookups?cached' : '/task-lookups');
    const input = page.locator('#inputWorkTypeSearch');
    await input.fill('first'); await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(1);
    await page.evaluate(() => window.lookupHarness.failWork(0));
    await expect(page.getByRole('alert')).toContainText('Unable to search for work types. Try again.');
    await expect(page.getByRole('option', { name: 'No results found' })).toHaveCount(0);
    await input.fill('second'); await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[1])).toBe(2);
    await page.evaluate(() => window.lookupHarness.answerWork(1, 'Second'));
    await expect(page.getByRole('option', { name: 'Second' })).toBeVisible();
  });
}

for (const outcome of ['success', 'error']) {
  test(`task-name ignores stale ${outcome} after the service changes`, async ({ page }) => {
    await page.goto('/task-lookups');
    const input = page.locator('#inputSelectTaskName');
    await input.fill('old');
    await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(1);
    await page.getByRole('button', { name: 'Change task service' }).click();
    await expect(page.getByTestId('task-service')).toHaveText('B');
    if (outcome === 'success') await page.evaluate(() => window.lookupHarness.answerTask(0, 'old'));
    else await page.evaluate(() => window.lookupHarness.failTask(0));
    expect(await page.evaluate(() => window.lookupHarness.taskOptions())).toEqual([]);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await input.fill('new');
    await expect.poll(() => page.evaluate(() => window.lookupHarness.counts()[0])).toBe(2);
    await page.evaluate(() => window.lookupHarness.answerTask(1, 'new'));
    await expect(page.getByRole('option', { name: 'new' })).toBeVisible();
  });
}
