import { expect, test } from '@playwright/test';

const caseworkerPath = '/workallocation/caseworker/getUsersByServiceName';
const caseworkerEndpoint = `**${caseworkerPath}`;
const caseworkerSearch = { services: ['CIVIL'], term: 'Alex' };
const caseworkers = [
  {
    idamId: 'demo-legal',
    firstName: 'Alex',
    lastName: 'Legal',
    email: 'legal@example.test',
    roleCategories: ['LEGAL_OPERATIONS']
  },
  {
    idamId: 'demo-assigned',
    firstName: 'Alex',
    lastName: 'Assigned',
    email: 'assigned@example.test',
    roleCategories: ['LEGAL_OPERATIONS']
  }
];

test('new input suppresses stale response and keyboard selection keeps latest person', async ({ page }) => {
  await page.goto('/find-person');
  const first = page.locator('#inputSelectPersonfirst');
  await expect(first).toBeEnabled();
  await expect(first).toHaveAccessibleName('select a person');
  await first.fill('alice');
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(1);
  await first.fill('bob');
  await page.evaluate(() => window.personHarness.answer(0, [{ id:'old', name:'Alice', domain:'Admin' }]));
  await expect(page.getByRole('option', { name:'Alice' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(2);
  await page.evaluate(() => window.personHarness.answer(1, [{ id:'new', name:'Bob', domain:'Admin' }]));
  await expect(page.getByRole('option', { name:'Bob' })).toBeVisible();
  await first.press('ArrowDown');
  await first.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Bob');
  await expect(first).toHaveValue('Bob');
  await page.evaluate(() => window.personHarness.answer(1, [{ id:'late', name:'Late', domain:'Admin' }]));
  // Wait past the component's 300ms debounce to check the selection remains stable.
  await page.waitForTimeout(400);
  await expect(page.getByTestId('selected')).toHaveText('Bob');
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(2);
  await expect(page.getByRole('option', { name:'Late' })).toHaveCount(0);
});

test('resumed typing clears the selected person while retaining selection history', async ({ page }) => {
  await page.goto('/find-person?judicial&exclude-selected');
  const input = page.locator('#inputSelectPersonfirst');
  const alex = { id: 'demo-judge', name: 'Alex Taylor', fullName: 'Judge Alex Taylor', email: 'alex@example.test', domain: 'Judicial' };

  await input.fill('Alex');
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(1);
  await page.evaluate(person => window.personHarness.answer(0, [person]), alex);
  await expect(page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' })).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-person').innerText())).toEqual(alex);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([alex]);

  await input.fill('Al');
  await expect.poll(() => input.inputValue()).toBe('Al');
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-person').innerText())).toBeNull();
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([alex]);
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(1);

  await input.fill('Alex');
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(2);
  await page.evaluate(people => window.personHarness.answer(1, people), [
    { ...alex, fullName: 'Judge Alex Taylor KC' },
    { ...alex, id: 'demo-judge-2', name: 'Alex Morgan', fullName: 'Judge Alex Morgan', email: 'morgan@example.test' }
  ]);
  await expect(page.getByRole('option')).toHaveText(['Judge Alex Morgan (morgan@example.test)']);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([alex]);
});

test('empty search preserves typed text and shows parent validation without selecting a person', async ({ page }) => {
  await page.goto('/find-person?judicial');
  const input = page.locator('#inputSelectPersonfirst');
  await input.fill('Nobody');
  await expect.poll(() => page.evaluate(() => window.personHarness.count())).toBe(1);
  await page.evaluate(() => window.personHarness.answer(0, []));
  await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible();
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([]);
  await expect(page.getByTestId('selected-person')).toHaveText('null');
  await expect(page.getByText('Choose a demo person', { exact: true })).toHaveCount(0);
  await input.press('Escape');
  await expect(page.getByRole('option', { name: 'No results found' })).toBeHidden();
  await expect(input).toHaveValue('Nobody');
  await expect(page.getByTestId('selected-person')).toHaveText('null');
  await page.getByRole('button', { name: 'Submit person form' }).click();
  await expect(input).toHaveValue('Nobody');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Choose a demo person')).toBeVisible();
  await expect(page.getByTestId('selected-person')).toHaveText('null');
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([]);
});

test('a default lookup and explicitly identified instances keep input and description ids unique', async ({ page }) => {
  await page.goto('/find-person');
  await expect(page.locator('#inputSelectPersonfirst')).toHaveAccessibleName('select a person');
  await expect(page.locator('#inputSelectPersonsecond')).toHaveAccessibleName('select a person');
  const ids = await page.locator('xuilib-find-person [id]').evaluateAll((elements) => elements.map(({ id }) => id));
  expect(new Set(ids).size).toBe(ids.length);
  await page.getByRole('button', { name: 'Show errors' }).click();
  const lookups = page.locator('xuilib-find-person');
  for (let index = 0; index < await lookups.count(); index++) {
    const lookup = lookups.nth(index);
    const input = lookup.locator('input');
    await expect(lookup.locator('.govuk-error-message')).toBeVisible();
    const describedBy = (await input.getAttribute('aria-describedby')).split(' ');
    for (const id of describedBy) {
      await expect(lookup.locator(`[id="${id}"]`)).toHaveCount(1);
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    await expect(lookup.locator('fieldset')).toHaveAttribute('aria-describedby', describedBy.join(' '));
  }
});

test('legacy error-summary focus id remains stable after a previous picker is removed', async ({ page }) => {
  await page.goto('/find-person?legacy-remount');
  await expect(page.locator('#inputSelectPerson')).toHaveCount(1);

  await page.getByRole('button', { name: 'Remove previous picker' }).click();
  await expect(page.locator('#inputSelectPerson')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mount target picker' }).click();
  const input = page.locator('#inputSelectPerson');
  await expect(input).toHaveCount(1);
  await page.getByRole('button', { name: 'Focus person field' }).click();
  await expect(input).toBeFocused();
});

test('FindPerson empty results recover to a new selection', async ({ page }) => {
  const alex = { id: 'demo-judge', name: 'Alex Taylor', fullName: 'Judge Alex Taylor', email: 'alex@example.test', domain: 'Judicial' };
  const morgan = { id: 'demo-recovery', name: 'Sam Morgan', fullName: 'Judge Sam Morgan', email: 'sam.morgan@example.test', domain: 'Judicial' };
  await page.route('**/workallocation/findPerson', route => {
    const searchTerm = route.request().postDataJSON().searchOptions.searchTerm;
    const people = searchTerm === 'Taylor' ? [alex] : searchTerm === 'Morgan' ? [morgan] : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(people) });
  });
  await page.goto('/find-person?judicial&http&assignment');
  const input = page.locator('#inputSelectPersonfirst');
  const assignmentValue = page.getByTestId('assignment-form-value');
  const assignmentResult = page.getByTestId('assignment-result');
  const continueButton = page.getByRole('button', { name: 'Continue', exact: true });
  const expectedRequest = searchTerm => ({
    searchOptions: { searchTerm, userRole: 'Judicial', services: ['IA'], userIncluded: false, assignedUser: 'demo-assigned' }
  });
  const submitSearch = async searchTerm => {
    const request = page.waitForRequest(candidate =>
      new URL(candidate.url()).pathname === '/workallocation/findPerson' &&
      candidate.method() === 'POST' && candidate.postDataJSON().searchOptions.searchTerm === searchTerm);
    const response = page.waitForResponse(candidate =>
      new URL(candidate.url()).pathname === '/workallocation/findPerson' &&
      candidate.request().postDataJSON().searchOptions.searchTerm === searchTerm);
    await input.fill(searchTerm);
    const submitted = await request;
    expect(submitted.postDataJSON()).toEqual(expectedRequest(searchTerm));
    const received = await response;
    expect(received.status()).toBe(200);
    return received;
  };

  await expect(page.getByRole('heading', { name: 'Find person' })).toBeVisible();
  await expect(assignmentResult).toHaveText('null');
  await submitSearch('Taylor');
  await expect(page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' })).toBeVisible();
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([]);
  await input.press('Escape');
  await expect(assignmentValue).toHaveText(JSON.stringify('Taylor'));
  await continueButton.click();
  await expect(assignmentResult).toHaveText(JSON.stringify('blocked'));

  const emptyResponse = await submitSearch('Nobody');
  await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible();
  await expect(page.getByRole('option')).toHaveText(['No results found']);
  await expect(page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' })).toHaveCount(0);
  expect(await emptyResponse.json()).toEqual([]);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([]);

  await submitSearch('Morgan');
  const recovered = page.getByRole('option', { name: 'Judge Sam Morgan (sam.morgan@example.test)' });
  await expect(recovered).toBeVisible();
  await expect(page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' })).toHaveCount(0);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([]);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('Judge Sam Morgan (sam.morgan@example.test)');
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-person').innerText())).toEqual(morgan);
  await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([morgan]);
  await continueButton.click();
  await expect.poll(async () => JSON.parse(await assignmentResult.innerText())).toEqual(morgan);
  await expect.poll(async () => JSON.parse(await assignmentValue.innerText())).toEqual(morgan);
});

test('FindPerson HTTP 500 replaces stale results with the empty contract', async ({ page }) => {
  await page.route('**/workallocation/findPerson', async route => {
    const searchTerm = route.request().postDataJSON().searchOptions.searchTerm;
    if (searchTerm === 'Taylor') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'demo-judge', name: 'Alex Taylor', fullName: 'Judge Alex Taylor', email: 'alex@example.test', domain: 'Judicial' }])
      });
      return;
    }
    await route.fulfill({ status: 500, body: 'controlled failure' });
  });
  await page.goto('/find-person?judicial&http');
  const input = page.locator('#inputSelectPersonfirst');
  const successfulResponse = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/workallocation/findPerson' &&
    response.request().postDataJSON().searchOptions.searchTerm === 'Taylor');
  await input.fill('Taylor');
  expect((await successfulResponse).status()).toBe(200);
  await expect(page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' })).toBeVisible();

  const failedResponse = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/workallocation/findPerson' &&
    response.request().postDataJSON().searchOptions.searchTerm === 'Nobody');
  await input.fill('Nobody');
  expect((await failedResponse).status()).toBe(500);
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Judge Alex Taylor (alex@example.test)' })).toHaveCount(0);
});

test('FindAPersonService excludes the assigned caseworker from the HTTP results', async ({ page }) => {
  await page.route(caseworkerEndpoint, route => route.fulfill({ json: caseworkers }));
  await page.goto('/find-person?caseworker-service');

  const responsePromise = page.waitForResponse(caseworkerEndpoint);
  await page.getByRole('button', { name: 'Find people', exact: true }).click();
  const response = await responsePromise;

  expect(response.request().method()).toBe('POST');
  expect(response.request().postDataJSON()).toEqual(caseworkerSearch);
  expect(response.status()).toBe(200);
  await expect(page.getByTestId('caseworker-state')).toHaveText('ready');
  await expect(page.getByTestId('caseworker-results')).toContainText('Alex Legal');
  await expect(page.getByTestId('caseworker-results')).not.toContainText('Alex Assigned');
});

test('FindAPersonService exposes a caseworker network failure after a successful search', async ({ page }) => {
  await page.route(caseworkerEndpoint, route => route.fulfill({ json: caseworkers }), { times: 1 });
  await page.goto('/find-person?caseworker-service');
  const findPeople = page.getByRole('button', { name: 'Find people', exact: true });
  await findPeople.click();
  await expect(page.getByTestId('caseworker-state')).toHaveText('ready');
  await expect(page.getByTestId('caseworker-results')).toContainText('Alex Legal');

  await page.route(caseworkerEndpoint, route => route.abort('failed'));
  const requestFailed = page.waitForEvent('requestfailed', request => new URL(request.url()).pathname === caseworkerPath);
  await findPeople.click();
  const failed = await requestFailed;

  expect(failed.method()).toBe('POST');
  expect(failed.postDataJSON()).toEqual(caseworkerSearch);
  expect(failed.failure()?.errorText).toContain('ERR_FAILED');
  await expect(page.getByTestId('caseworker-state')).toHaveText('error');
  await expect(page.getByTestId('caseworker-results')).toHaveText('[]');
});

test('FindPerson waits for both all-role lookups before showing judicial-first results', async ({ page }) => {
  const judge = { id: 'demo-judge', name: 'Alex Judge', fullName: 'Judge Alex Court', email: 'judge@example.test', domain: 'Judicial' };
  const assignedJudge = { ...judge, id: 'demo-assigned', fullName: 'Judge Alex Assigned' };
  const worker = { id: 'demo-legal', name: 'Alex Legal', email: 'legal@example.test', domain: 'Legal Ops' };
  const judgeLabel = 'Judge Alex Court (judge@example.test)';
  const workerLabel = 'Alex Legal (legal@example.test)';

  const judicialPath = '/workallocation/findPerson';
  // Fail on a missing request before the outer test timeout so the held route can be released.
  const requestTimeout = 10_000;
  let releaseJudicial = () => {};
  const judicialCanRespond = new Promise(resolve => { releaseJudicial = () => resolve(undefined); });

  try {
    await page.route(`**${judicialPath}`, async route => {
      await judicialCanRespond;
      await route.fulfill({ json: [judge, assignedJudge] });
    });
    await page.route(caseworkerEndpoint, route => route.fulfill({ json: caseworkers }));
    await page.goto('/find-person?all-roles&http');
    const input = page.locator('#inputSelectPersonfirst');
    const caseworkersCompleted = page.getByTestId('caseworker-lookup-completed');
    await expect(caseworkersCompleted).toHaveText('false');
    const [judicialRequest, caseworkerRequest] = await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === judicialPath && request.method() === 'POST', { timeout: requestTimeout }),
      page.waitForRequest(request => new URL(request.url()).pathname === caseworkerPath && request.method() === 'POST', { timeout: requestTimeout }),
      input.fill('Alex'),
    ]);
    await expect(caseworkersCompleted).toHaveText('true');

    expect(judicialRequest.postDataJSON()).toEqual({
      searchOptions: { searchTerm: 'Alex', userRole: 'All', services: ['IA'], userIncluded: false, assignedUser: 'demo-assigned' },
    });
    expect(caseworkerRequest.postDataJSON()).toEqual({ services: ['IA'], term: 'Alex' });
    const options = page.getByRole('option');
    await expect(options).toHaveCount(0);
    await expect(page.getByTestId('selected-history')).toHaveText('[]');

    const response = page.waitForResponse(candidate => candidate.request() === judicialRequest, { timeout: requestTimeout });
    releaseJudicial();
    expect((await response).status()).toBe(200);
    await expect(options).toHaveText([judgeLabel, workerLabel]);
    await page.getByRole('option', { name: workerLabel, exact: true }).click();
    await expect(input).toHaveValue(workerLabel);
    await expect.poll(async () => JSON.parse(await page.getByTestId('selected-person').innerText())).toEqual(worker);
    await expect.poll(async () => JSON.parse(await page.getByTestId('selected-history').innerText())).toEqual([worker]);
  } finally {
    releaseJudicial();
    await page.unrouteAll({ behavior: 'wait' });
  }
});
