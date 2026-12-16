import { expect, test } from '@playwright/test';

test('task name reuses the session cache after reload without another request', async ({ page, baseURL }) => {
  const endpoint = new URL('/workallocation/taskNames', baseURL);
  const taskNames = [
    { task_type: { task_type_id: 'review-hearing-bundle', task_type_name: 'Review Hearing bundle' } },
    { task_type: { task_type_id: 'create-order', task_type_name: 'Create order' } },
  ];
  const changedTaskNames = [
    { task_type: { task_type_id: 'create-later-task', task_type_name: 'Create later task' } },
  ];
  const requests = [];
  await page.route(url => url.origin === endpoint.origin && url.pathname === endpoint.pathname, route => {
    const request = route.request();
    requests.push({ url: request.url(), method: request.method(), body: request.postDataJSON() });
    return route.fulfill({ json: requests.length === 1 ? taskNames : changedTaskNames });
  });

  await page.goto('/task-lookups?http');
  const search = page.getByRole('combobox', { name: 'select a task name', exact: true });
  const options = page.getByRole('option');
  await search.fill('review');
  await expect(options).toHaveText(['Review Hearing bundle']);
  const expectedRequests = [{ url: endpoint.href, method: 'POST', body: { service: 'IA' } }];
  expect(requests).toEqual(expectedRequests);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('IA-taskNames') ?? 'null'))).toEqual(taskNames);

  await page.reload();
  await search.fill('create');
  await expect(options).toHaveText(['Create order']);
  expect(requests).toEqual(expectedRequests);
});
