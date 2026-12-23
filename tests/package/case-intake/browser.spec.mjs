import { expect, test } from '@playwright/test';

const role = 'fixture-caseworker-create';
const jurisdictionPath = '/fixture/ccd/caseworkers/:uid/jurisdictions';
const caseTypesPath = `${jurisdictionPath}/Family/case-types`;

/** @param {string} id @param {{ order?: number, preStates?: string[], grantedRole?: string, create?: boolean }} [options] */
function event(id, { order, preStates = [], grantedRole = role, create = true } = {}) {
  return {
    id, name: id, order, pre_states: preStates, post_state: 'Created', case_fields: [], description: '',
    acls: [{ role: grantedRole, create, read: false, update: false, delete: false }]
  };
}

function caseType(id, events) {
  return { id, name: id, events, states: [], description: '' };
}

function jurisdiction(id, caseTypes) {
  return { id, name: id, caseTypes, description: '' };
}

const options = control => control.locator('option');
const output = control => expect.poll(async () => JSON.parse((await control.textContent()) ?? 'null'));

/** @param {{status?: number, message: string, path: string}} [errorBody] */
async function openIntake(page, baseURL, jurisdictions, errorBody = {
  status: 503, message: 'Definition provider unavailable', path: '/definitions'
}) {
  const requests = [];
  await page.context().route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.fallback()
    : route.abort());
  await page.route(`${baseURL}/fixture/translations/en`, route => route.fulfill({ json: { translations: {} } }));
  await page.route(`${baseURL}/fixture/ccd/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push({
      path: url.pathname, query: url.search, method: request.method(), interceptor: request.headers()['x-intake-host']
    });
    if (request.method() === 'GET' && url.search === '?access=create') {
      if (url.pathname === jurisdictionPath) return route.fulfill({ json: jurisdictions });
      if (url.pathname === caseTypesPath) return route.fulfill({
        status: 503,
        json: errorBody
      });
    }
    return route.abort();
  });
  await page.addInitScript(userRole => sessionStorage.setItem('userDetails', JSON.stringify({ roles: [userRole] })), role);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Create Case intake fixture' })).toBeVisible();
  return requests;
}

const requestFor = path => ({ path, query: '?access=create', method: 'GET', interceptor: 'installed' });

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('installed Create Case intake shows eligible events in order and resets dependent selections', async ({ page, baseURL }) => {
  const deny = event('No create permission', { create: false });
  const otherRole = event('Different role', { grantedRole: `${role}-other` });
  const requiresState = event('Existing cases only', { preStates: ['Open'] });
  const family = jurisdiction('Family', [
    caseType('Applications', [event('Unordered'), deny, event('Later', { order: 8 }), otherRole, requiresState, event('First', { order: 0 })]),
    caseType('Unavailable', [deny])
  ]);
  const requests = await openIntake(page, baseURL, [family, jurisdiction('Other jurisdiction', [])]);
  const service = page.getByRole('combobox', { name: 'Jurisdiction', exact: true });
  const type = page.getByRole('combobox', { name: 'Case type', exact: true });
  const eventName = page.getByRole('combobox', { name: 'Event', exact: true });
  const start = page.getByRole('button', { name: 'Start', exact: true });

  await expect(type).toBeDisabled();
  await expect(eventName).toBeDisabled();
  await expect(start).toBeDisabled();
  await service.selectOption('Family');
  await type.selectOption('Applications');
  await expect(options(eventName)).toHaveText(['--Select a value--', 'First', 'Later', 'Unordered']);
  await eventName.selectOption('Later');
  await expect(start).toBeEnabled();

  await type.selectOption('Unavailable');
  await expect(options(eventName)).toHaveText(['--Select a value--']);
  await expect(eventName).toHaveValue('');
  await expect(start).toBeDisabled();
  await service.selectOption({ value: '' });
  await expect(type).toBeDisabled();
  await expect(eventName).toBeDisabled();
  await output(page.getByTestId('actions')).toEqual([]);
  expect(requests).toEqual([requestFor(jurisdictionPath)]);
});

test('installed Create Case intake chooses the single eligible path and announces it before Start output', async ({ page, baseURL }) => {
  const requests = await openIntake(page, baseURL, [jurisdiction('Family', [caseType('Application', [
    event('Create'), event('Denied', { create: false })
  ])])]);
  await expect(page.getByRole('combobox', { name: 'Jurisdiction', exact: true })).toHaveValue('Family');
  await expect(page.getByRole('combobox', { name: 'Case type', exact: true })).toHaveValue('Application');
  await expect(page.getByRole('combobox', { name: 'Event', exact: true })).toHaveValue('Create');
  const start = page.getByRole('button', { name: 'Start', exact: true });
  const disable = page.getByLabel('Disable Start', { exact: true });
  await disable.check();
  await expect(start).toBeDisabled();
  await start.evaluate(button => {
    if (!(button instanceof HTMLButtonElement)) throw new Error('Expected the native Start button');
    button.click();
  });
  await output(page.getByTestId('actions')).toEqual([]);

  await disable.uncheck();
  await expect(start).toBeEnabled();
  await start.press('Enter');
  await output(page.getByTestId('actions')).toEqual([
    { action: 'announced', jurisdictionId: 'Family', caseTypeId: 'Application' },
    {
      action: 'started', selection: { jurisdictionId: 'Family', caseTypeId: 'Application', eventId: 'Create' },
      sharedJurisdiction: true, sharedCaseType: true
    }
  ]);
  expect(requests).toEqual([requestFor(jurisdictionPath)]);
});

test('installed Definitions reports a failed lookup through the host HTTP and spinner', async ({ page, baseURL }) => {
  const requests = await openIntake(page, baseURL, [], {
    status: 503, message: 'Definition provider unavailable', path: '/definitions'
  });
  await page.getByRole('button', { name: 'Look up case types', exact: true }).click();
  await output(page.getByTestId('definition-response')).toEqual({
    status: 503, message: 'Definition provider unavailable', path: '/definitions'
  });
  await output(page.getByTestId('loading-states')).toEqual([false, true, false]);
  expect(requests).toEqual([requestFor(jurisdictionPath), requestFor(caseTypesPath)]);
});

test('installed Definitions uses the legacy default status when an error body omits status', async ({ page, baseURL }) => {
  const requests = await openIntake(page, baseURL, [], {
    message: 'Definition provider unavailable', path: '/definitions'
  });
  await page.getByRole('button', { name: 'Look up case types', exact: true }).click();
  await output(page.getByTestId('definition-response')).toEqual({
    status: 500, message: 'Definition provider unavailable', path: '/definitions'
  });
  await output(page.getByTestId('loading-states')).toEqual([false, true, false]);
  expect(requests).toEqual([requestFor(jurisdictionPath), requestFor(caseTypesPath)]);
});
