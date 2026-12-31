import { expect, test } from '@playwright/test';

const firstTaskNames = [{ taskId: 101, taskName: 'Review bundle' }];
const secondTaskNames = [{ taskId: 202, taskName: 'Create order' }];
const workTypes = [{ key: 'review', label: 'Review case' }];

test('task-name cache invalidation requests and renders fresh data', async ({ page }) => {
  let requestCount = 0;
  await page.route('**/workallocation/taskNames', route => {
    requestCount += 1;
    return route.fulfill({ status: 200, json: requestCount === 1 ? firstTaskNames : secondTaskNames });
  });

  await page.goto('/common-task-contracts');
  const firstResponsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/workallocation/taskNames');
  await page.getByRole('button', { name: 'Load task names' }).click();
  const firstResponse = await firstResponsePromise;
  expect(firstResponse.status()).toBe(200);
  expect(await firstResponse.json()).toEqual(firstTaskNames);
  await expect(page.getByTestId('task-names-state')).toHaveText('ready');
  await expect(page.getByTestId('task-names')).toHaveText('Review bundle');
  expect(requestCount).toBe(1);

  await page.getByRole('button', { name: 'Clear task-name cache' }).click();
  const secondResponsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/workallocation/taskNames');
  await page.getByRole('button', { name: 'Load task names' }).click();
  const secondResponse = await secondResponsePromise;
  expect(secondResponse.status()).toBe(200);
  expect(await secondResponse.json()).toEqual(secondTaskNames);
  await expect(page.getByTestId('task-names')).toHaveText('Create order');
  expect(requestCount).toBe(2);
});

test('TaskService propagates task-name 408 to its caller', async ({ page }) => {
  const timeoutPayload = { message: 'Task-name lookup timed out' };
  await page.route('**/workallocation/taskNames', route => route.fulfill({ status: 408, json: timeoutPayload }));

  await page.goto('/common-task-contracts');
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/workallocation/taskNames');
  await page.getByRole('button', { name: 'Load task names' }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(408);
  expect(await response.json()).toEqual(timeoutPayload);
  await expect(page.getByTestId('task-names-state')).toHaveText('error');
  await expect(page.getByTestId('task-names-error-status')).toHaveText('408');
  await expect(page.getByTestId('task-names')).toBeEmpty();
});

test('work-type search cancels a stale request and keeps the latest result', async ({ page }) => {
  /** @type {{ current?: import('@playwright/test').Route }} */
  const oldRouteState = {};
  let oldResponseAttempted = false;
  await page.route('**/workallocation/task/search-types-of-work', async route => {
    const term = route.request().postDataJSON().searchTerm;
    if (term === 'old') {
      oldRouteState.current = route;
      return;
    }
    await route.fulfill({ status: 200, json: term === 'new' || term === 'Review' ? workTypes : [] });
  });

  await page.goto('/common-task-contracts');
  const input = page.locator('#inputWorkTypeSearch');
  const oldRequestPromise = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/workallocation/task/search-types-of-work' && request.postDataJSON()?.searchTerm === 'old');
  const oldRequestFailedPromise = page.waitForEvent('requestfailed', request =>
    new URL(request.url()).pathname === '/workallocation/task/search-types-of-work' && request.postDataJSON()?.searchTerm === 'old');
  await input.fill('old');
  await oldRequestPromise;

  const searchResponseFor = (term) => page.waitForResponse(response =>
    new URL(response.url()).pathname === '/workallocation/task/search-types-of-work' && response.request().postDataJSON()?.searchTerm === term);
  const latestResponsePromise = searchResponseFor('new');
  await input.fill('new');
  const latestResponse = await latestResponsePromise;
  expect(latestResponse.status()).toBe(200);
  expect(await latestResponse.json()).toEqual(workTypes);
  const failedRequest = await oldRequestFailedPromise;
  expect(failedRequest.failure()?.errorText).toMatch(/abort|cancel/i);
  await expect(page.getByRole('option')).toHaveText(['Review case']);
  await expect(page.getByRole('option', { name: 'Old result', exact: true })).toHaveCount(0);

  const staleResponseRoute = oldRouteState.current;
  if (!staleResponseRoute) throw new Error('The old search route was not captured');
  try {
    oldResponseAttempted = true;
    await staleResponseRoute.fulfill({ status: 200, json: [{ key: 'old', label: 'Old result' }] });
  } catch {
    // The browser aborts the previous route when switchMap cancels its request.
  }
  expect(oldResponseAttempted).toBe(true);
  await expect(page.getByRole('option')).toHaveText(['Review case']);
  await expect(page.getByRole('option', { name: 'Old result', exact: true })).toHaveCount(0);

  const reviewOption = page.getByRole('option', { name: 'Review case', exact: true });
  await input.clear();
  await expect(reviewOption).toHaveCount(0);
  const reviewResponsePromise = searchResponseFor('Review');
  await input.fill('Review');
  const reviewResponse = await reviewResponsePromise;
  expect(reviewResponse.status()).toBe(200);
  expect(await reviewResponse.json()).toEqual(workTypes);
  await expect(reviewOption).toBeVisible();
  await reviewOption.click();
  await expect(page.getByTestId('direct-work-type-selection')).toHaveText(JSON.stringify(workTypes[0], null, 2));

  const emptyResponsePromise = searchResponseFor('@@@');
  await input.fill('@@@');
  const emptyResponse = await emptyResponsePromise;
  expect(emptyResponse.status()).toBe(200);
  expect(await emptyResponse.json()).toEqual([]);
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();
});
