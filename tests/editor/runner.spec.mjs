import { test, expect } from '@playwright/test';
import {
  emptyPaymentGroups, openLauncherComposition, openPaymentHistory, openViewerPayment, openWaysToPay,
  populatedPaymentGroups, unpaidServiceRequest
} from './payment-read-browser-fixture.mjs';

test('loads the editor browser host without errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect(page).toHaveTitle('Editor browser host');
  expect(errors).toEqual([]);
});

test.describe('Public WaysToPay response rendering', () => {
  test.use({ serviceWorkers: 'block', timezoneId: 'Europe/London' });

  test('renders permitted WaysToPay with empty refunds and unsupported launcher through CCD field readers', async ({ page, baseURL }) => {
    const { host, response, unexpectedRequests, browserErrors } = await openLauncherComposition(page, baseURL);
    expect(await response.json()).toEqual(emptyPaymentGroups);
    const payment = host.locator('ccd-ways-to-pay-field ccpay-payment-lib');
    await expect(payment).toHaveCount(1);
    await expect(payment.getByRole('heading', {
      name: 'If you are expecting to pay and are not able to see a service request,'
    })).toBeVisible();
    await expect(payment.getByText('No refunds recorded')).toBeVisible();
    await expect(host.getByText('Field type not supported', { exact: true })).toHaveCount(1);
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });

  test('shows WaysToPay empty-state guidance without actions after an empty payment groups response', async ({ page, baseURL }) => {
    const { payment, response, unexpectedRequests, browserErrors } = await openWaysToPay(page, baseURL, emptyPaymentGroups);
    expect(await response.json()).toEqual(emptyPaymentGroups);
    await expect(payment).toHaveCount(1);
    await expect(payment.getByRole('heading', {
      name: 'If you are expecting to pay and are not able to see a service request,'
    })).toBeVisible();
    await expect(payment.getByText('please refresh and try in some time.', { exact: true })).toBeVisible();
    await expect(payment.getByRole('link', { name: 'Review', exact: true })).toHaveCount(0);
    await expect(payment.getByRole('link', { name: 'Pay now', exact: true })).toHaveCount(0);
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });

  test('renders the unpaid WaysToPay service request amount and Review action from payment groups', async ({ page, baseURL }) => {
    const { payment, response, unexpectedRequests, browserErrors } = await openWaysToPay(page, baseURL, unpaidServiceRequest);
    expect(await response.json()).toEqual(unpaidServiceRequest);
    await expect(payment).toHaveCount(1);
    const row = payment.getByRole('row', { name: /SR-001/ });
    await expect(row).toContainText('Not paid');
    await expect(row).toContainText('£125.50');
    await expect(row.getByRole('link', { name: 'Review', exact: true })).toBeVisible();
    await expect(payment.getByRole('heading', {
      name: 'If you are expecting to pay and are not able to see a service request,'
    })).toHaveCount(0);
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });

  test('shows cancelled service request details with no amount left to pay in WaysToPay', async ({ page, baseURL }) => {
    const requestReference = 'SR-CANCELLED-001';
    const cancellationReason = 'The fee no longer applies';
    const cancelledServiceRequest = {
      payment_groups: [{
        ...unpaidServiceRequest.payment_groups[0],
        payment_group_reference: requestReference,
        service_request_status: 'Cancelled',
        cancellation_reason: cancellationReason,
        date_cancelled: '2025-01-15T12:00:00.000Z'
      }]
    };
    const { payment, unexpectedRequests, browserErrors } = await openWaysToPay(page, baseURL, cancelledServiceRequest);
    const requestRow = payment.getByRole('row').filter({
      has: page.getByRole('cell', { name: requestReference, exact: true })
    });
    await expect(requestRow).toContainText('£125.50');
    await expect(requestRow.getByRole('link', { name: 'Pay now', exact: true })).toHaveCount(0);
    await requestRow.getByRole('link', { name: 'Review', exact: true }).click();
    // The shared zoneless TestBed needs one refresh for CCPay's internal Review state.
    await page.evaluate(() => globalThis.refreshPaymentReadHost());

    await expect(payment.getByRole('heading', { name: 'Service request', exact: true })).toBeVisible();
    await expect(payment.getByRole('row', { name: /^Cancellation Reason / }))
      .toContainText(cancellationReason);
    await expect(payment.getByRole('row', { name: /^Cancellation Date / }))
      .toContainText('15 January 2025');
    await expect(payment.getByRole('row', { name: 'Status Cancelled', exact: true })).toBeVisible();
    await expect(payment.getByText('Total fees left to pay: £0.00', { exact: true })).toBeVisible();
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });
});

test.describe('Public Payment History response rendering', () => {
  test.use({ serviceWorkers: 'block', timezoneId: 'Europe/London' });

  test('renders the populated Payment History reference, amount, status and date', async ({ page, baseURL }) => {
    const { payment, response, unexpectedRequests, browserErrors } = await openPaymentHistory(page, baseURL, populatedPaymentGroups);
    expect(await response.json()).toEqual(populatedPaymentGroups);
    await expect(payment).toHaveCount(1);

    const row = payment.getByRole('row', { name: /\bPAY-001\b/ });
    await expect(row).toContainText('£125.50');
    await expect(row).toContainText('Success');
    await expect(row).toContainText('02 Jan 2025');
    await expect(payment.getByText('No payments recorded', { exact: true })).toHaveCount(0);
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });

  test('shows the empty Payment History and recent-payment warning', async ({ page, baseURL }) => {
    const { host, payment, response, unexpectedRequests, browserErrors } = await openPaymentHistory(page, baseURL, emptyPaymentGroups);
    expect(await response.json()).toEqual(emptyPaymentGroups);
    await expect(payment).toHaveCount(1);
    await expect(payment.getByText('No payments recorded', { exact: true })).toBeVisible();
    await expect(payment.getByRole('row', { name: /\bPAY-001\b/ })).toHaveCount(0);
    await expect(host.getByText('Recent payments may take a few minutes to reflect here.')).toBeVisible();
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });
});

test.describe('Public viewer payment composition', () => {
  test.use({ serviceWorkers: 'block', timezoneId: 'Europe/London' });

  test('renders Order Summary fee and total alongside empty Payment History through the CCD field readers', async ({ page, baseURL }) => {
    const { host, payment, response, unexpectedRequests, browserErrors } = await openViewerPayment(page, baseURL);
    expect(await response.json()).toEqual(emptyPaymentGroups);
    await expect(host.locator('ccd-field-read')).toHaveCount(2);

    const paymentHistory = host.locator('ccd-field-read ccd-case-payment-history-viewer-field');
    await expect(paymentHistory.getByText('Recent payments may take a few minutes to reflect here.')).toBeVisible();
    await expect(payment).toHaveCount(1);
    await expect(paymentHistory.getByText('Payments', { exact: true })).toBeVisible();
    await expect(paymentHistory.getByText('No payments recorded', { exact: true })).toBeVisible();

    const summary = host.locator('ccd-field-read ccd-read-order-summary-field');
    await expect(summary.getByText('Order Summary', { exact: true })).toBeVisible();
    const table = summary.locator('table[aria-describedby="order summary table"]');
    await expect(table).toBeVisible();
    const feeRow = table.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Application fee', exact: true }) });
    await expect(feeRow.getByRole('cell', { name: 'FEE1', exact: true })).toBeVisible();
    await expect(feeRow.getByRole('cell', { name: '£100.00', exact: true })).toBeVisible();

    const totalRow = table.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Total', exact: true }) });
    await expect(totalRow.getByRole('cell', { name: '£100.00', exact: true })).toBeVisible();
    await expect(table.getByRole('cell', { name: '£100.00', exact: true })).toHaveCount(2);
    expect(unexpectedRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });
});

test('clears a stale staff identity after unmatched replacement text loses focus', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createStaffUserIdentityHost());
  const input = page.getByLabel('Assigned staff');

  await input.fill('selected');
  await page.getByRole('option', { name: 'Selected person' }).click();
  await expect(input).toHaveValue('Selected person');
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState().value))
    .toEqual({ AssignedStaff: { idamId: 'selected-id' }, Sibling: 'preserve sibling' });

  await input.fill('unmatched replacement');
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState().selected)).toBe(false);
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState().valid)).toBe(false);
  await input.blur();
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState().valid)).toBe(true);
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState().value))
    .toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
});

test('staff identity rejects unmatched text and recovers after a failed search in one rendered journey', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createStaffUserIdentityHost());
  const input = page.getByLabel('Assigned staff');

  await input.fill('Nobody');
  await expect(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();
  await input.blur();
  await expect(input).toHaveValue('');
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState().value))
    .toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });

  await input.fill('failure');
  const failure = page.getByRole('option', { name: 'Invalid search term', exact: true });
  await expect(failure).toBeVisible();
  await expect(failure).toHaveAttribute('aria-disabled', 'true');

  await input.fill('Alex');
  await page.getByRole('option', { name: 'Alex Judge (alex.judge@example.test)', exact: true }).click();
  await expect(input).toHaveValue('Alex Judge');
  await expect.poll(() => page.evaluate(() => globalThis.readStaffUserIdentityState()))
    .toMatchObject({ selected: true, valid: true, value: { AssignedStaff: { idamId: 'judge-user' }, Sibling: 'preserve sibling' } });
});

test('renders migrated staff and judicial user fields through the editor registry', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createReadUserFieldsHost());
  await expect(page.locator('ccd-read-staff-user-field')).toContainText('Alex Morgan');
  await expect(page.locator('ccd-read-judicial-user-field')).toContainText('Judge Taylor (taylor@example.test)');
  expect(errors).toEqual([]);
});

test('renders primitive read fields through the Core registry and the TextArea component directly', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createReadPrimitivesHost());

  for (const [id, expected] of [
    ['text-value', 'Hello world'], ['text-undefined', ''], ['text-null', ''],
    ['textarea-direct-value', 'First line\nSecond line'],
    ['textarea-value', 'First line\nSecond line'], ['textarea-undefined', ''], ['textarea-null', ''],
    ['number-value', '42'], ['number-undefined', ''], ['number-null', ''],
    ['yes-no-value', 'Yes'], ['money-value', '£42.20'], ['money-negative', '-£42.20'],
    ['money-pence', '£0.20'], ['money-negative-pence', '-£0.20'],
    ['money-large', '£4,200,000.20'], ['money-large-negative', '-£4,200,000.20'],
    ['money-undefined', ''], ['money-null', ''], ['money-unsupported', ''],
    ['money-amount-value', '£42.20'], ['money-amount-negative-value', '-£42.20'], ['money-amount-pence', '£0.20'],
    ['money-amount-negative', '-£0.20'], ['money-amount-large', '£4,200,000.20'],
    ['money-amount-large-negative', '-£4,200,000.20'], ['money-amount-undefined', ''],
    ['money-amount-null', ''], ['money-amount-unsupported', '']
  ]) {
    await expect(page.getByTestId(id)).toHaveText(expected);
  }

  await expect(page.getByTestId('textarea-value').locator('span')).toHaveCSS('white-space', 'pre-wrap');
  await expect(page.getByTestId('textarea-direct-value').locator('span')).toHaveCSS('white-space', 'pre-wrap');
  const readOnlyValues = await page.evaluate(() => globalThis.readReadPrimitivesFormValue());
  expect(readOnlyValues).toMatchObject({
    'text-value': 'Hello world',
    'textarea-value': 'First line\nSecond line',
    'textarea-direct': 'First line\nSecond line',
    'number-value': 42,
    'yes-no-value': true,
    'money-value': 4220
  });
  expect(await page.evaluate(() => globalThis.readReadPrimitivesYesNoFormatCalls())).toEqual([true]);
});

test('case creation waits for its event trigger before rendering and forwards create and validation callbacks', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseCreateHost('pending'));

  await expect(page.getByTestId('case-edit-child')).toHaveCount(0);
  expect(await page.evaluate(() => globalThis.readCaseCreateState().getEventTriggerCalls))
    .toEqual([['ComplexTestType', 'TEST_TRIGGER']]);

  await page.evaluate(() => globalThis.resolveCaseCreateTrigger());
  expect(await page.evaluate(() => globalThis.readCaseCreateState().announcedTriggers))
    .toEqual([{ id: 'TEST_TRIGGER', case_id: null, can_save_draft: true }]);
  await expect(page.getByTestId('case-edit-child')).toBeVisible();
  await expect(page.getByTestId('case-edit-trigger-id')).toHaveText('TEST_TRIGGER');

  await page.getByRole('button', { name: 'Create case' }).click();
  await page.getByRole('button', { name: 'Validate case' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  const state = await page.evaluate(() => globalThis.readCaseCreateState());
  expect(state.createCalls).toEqual([{
    caseType: 'ComplexTestType', data: {
      data: { PersonLastName: 'Khaleesi' },
      event: { id: null, summary: 'Some summary', description: 'Some description' },
      event_token: 'test-token', ignore_warning: false
    }, hasDraftId: true, draftId: null
  }]);
  expect(state.validateCalls).toEqual([{
    caseType: 'ComplexTestType', pageId: 'pageId', data: {
      data: { PersonLastName: 'Khaleesi' },
      event: { id: null, summary: 'Some summary', description: 'Some description' },
      event_token: 'test-token', ignore_warning: false
    }
  }]);
  expect(state.draftCalls).toEqual([{
    caseType: 'ComplexTestType', draftId: null, draftIdWasUndefined: true, data: {
      data: { PersonLastName: 'Khaleesi' },
      event: { id: null, summary: 'Some summary', description: 'Some description' },
      event_token: 'test-token', ignore_warning: false
    }
  }]);
});

test('case creation updates an existing draft and forwards cancelled and submitted events', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseCreateHost('existing'));

  expect(await page.evaluate(() => globalThis.readCaseCreateState().announcedTriggers))
    .toEqual([{ id: 'TEST_TRIGGER', case_id: 'DRAFT12345', can_save_draft: true }]);
  await expect(page.getByTestId('case-edit-child')).toBeVisible();
  await expect(page.getByTestId('case-edit-trigger-id')).toHaveText('TEST_TRIGGER');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Cancel case' }).click();
  await page.getByRole('button', { name: 'Submit case' }).click();

  const state = await page.evaluate(() => globalThis.readCaseCreateState());
  expect(state.draftCalls).toEqual([{
    caseType: 'ComplexTestType', draftId: 'DRAFT12345', draftIdWasUndefined: false, data: {
      data: { PersonLastName: 'Khaleesi' },
      event: { id: null, summary: 'Some summary', description: 'Some description' },
      event_token: 'test-token', ignore_warning: false
    }
  }]);
  expect(state.cancelled).toEqual([{ id: 'cancelled' }]);
  expect(state.submitted).toEqual([{ id: 'submitted' }]);
});

test('case creation reports trigger failure without rendering or announcing the edit child', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseCreateHost('failure'));

  await expect(page.getByTestId('case-edit-child')).toHaveCount(0);
  const state = await page.evaluate(() => globalThis.readCaseCreateState());
  expect(state.getEventTriggerCalls).toEqual([['ComplexTestType', 'TEST_TRIGGER']]);
  expect(state.alerts).toEqual([{ phrase: 'ERROR!' }]);
  expect(state.announcedTriggers).toEqual([]);
  expect(errors).toEqual([]);
});

test('empty event task results render the accessible no-task page with the correct tasks link', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createNoTasksEventStartHost());

  await expect(page.getByRole('alert')).toContainText('No task available');
  await expect(page.getByRole('link', { name: 'Return to tasks tab' }))
    .toHaveAttribute('href', '/cases/case-details/J/T/101/tasks');
  expect(errors).toEqual([]);
});

test('ambiguous event tasks render the accessible multiple-tasks page and return link', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createMultipleTasksEventStartHost());

  await expect(page.getByRole('alert')).toContainText('Multiple tasks exist');
  await expect(page.getByRole('heading', { name: 'Multiple tasks exist', level: 2 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to tasks tab' }))
    .toHaveAttribute('href', '/cases/case-details/J/T/101/tasks');
  expect(errors).toEqual([]);
});

test('cancelled event completion renders its guidance and clears the task context on Continue', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCancelledEventCompletionHost());

  await expect(page.locator('.govuk-heading-m')).toHaveText('Task cancelled/marked as done');
  await expect(page.getByText('This task has been cancelled or marked as done.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cancel', exact: true }))
    .toHaveAttribute('href', '/cases/case-details/DIVORCE/FinancialRemedy/case-1/tasks');
  const eventUrl = page.url();
  await page.locator('.govuk-error-summary a').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.govuk-heading-m')).toBeFocused();
  await expect(page).toHaveURL(eventUrl);
  expect(await page.evaluate(() => globalThis.readCancelledEventCompletionState().removedItems)).toEqual([]);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByTestId('continue-result')).toHaveText('true');
  expect(await page.evaluate(() => globalThis.readCancelledEventCompletionState().removedItems)).toEqual(['clientContext']);
  expect(errors).toEqual([]);
});

test('error-summary navigation keeps the editor route and unsaved form values', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createErrorSummaryHost());
  const title = page.getByLabel('Case title');
  await title.fill('Unsaved case detail');
  // BrowserTestingModule uses MockLocationStrategy; sync the native URL for base-href resolution.
  await page.evaluate(() => history.replaceState({}, '', '/cases/123/edit'));
  const documentTimeOrigin = await page.evaluate(() => performance.timeOrigin);
  const errorLink = page.getByRole('link', { name: 'Enter a case title' });

  await errorLink.click();

  await expect(page).toHaveURL(/\/cases\/123\/edit$/);
  await expect(errorLink).toHaveAttribute('href', '/cases/123/edit#case-title');
  await expect(title).toHaveValue('Unsaved case detail');
  await expect.poll(() => page.evaluate(() => globalThis.readErrorSummaryRouterUrl())).toBe('/cases/123/edit#case-title');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentTimeOrigin);
});

test('unlinks only the selected case after requiring a selection to continue', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createUnlinkJourneyHost());

  const continueButton = page.getByRole('button', { name: 'Continue unlinking' });
  await continueButton.click();
  await expect(page.locator('#unlink-cases-error')).toContainText('Select a case to unlink before continuing');

  await expect.poll(() => page.evaluate(() => globalThis.readUnlinkJourneyState().event))
    .toMatchObject({ navigateToNextPage: false });

  const target = page.getByLabel('Second case 5555-6666-7777-8888');
  await target.check();
  await continueButton.click();

  await expect(page.locator('#unlink-cases-error')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => globalThis.readUnlinkJourneyState().selected)).toEqual(['5555666677778888']);
  await expect.poll(() => page.evaluate(() => globalThis.readUnlinkJourneyState().cases
    .filter(link => link.unlink).map(link => link.caseReference))).toEqual(['5555666677778888']);
  await expect.poll(() => page.evaluate(() => globalThis.readUnlinkJourneyState().event))
    .toMatchObject({ navigateToNextPage: true, errorMessages: [] });

  await target.uncheck();
  await continueButton.click();
  await expect(page.locator('#unlink-cases-error')).toContainText('Select a case to unlink before continuing');
  await expect.poll(() => page.evaluate(() => globalThis.readUnlinkJourneyState().selected)).toEqual([]);
  await expect.poll(() => page.evaluate(() => globalThis.readUnlinkJourneyState().event))
    .toMatchObject({ navigateToNextPage: false });
});

test('proposes and removes a linked case with exact case and reason data', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCaseWriterHost());
  await page.getByRole('textbox', { name: 'Enter case reference' }).fill('2222-3333-4444-5555');
  await page.getByRole('checkbox', { name: 'Case consolidated' }).check();
  await page.getByRole('button', { name: 'Propose case link' }).click();

  const row = page.getByRole('row', { name: /Related evidence case/ });
  await expect(row).toContainText('Case consolidated');
  const state = await page.evaluate(() => globalThis.readLinkedCaseWriterState());
  expect(state.lookups).toEqual(['2222333344445555']);
  expect(state.payload).toEqual([{
    id: '2222333344445555',
    value: {
      CaseReference: '2222333344445555',
      CaseType: 'TestCase',
      CreatedDateTime: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}$/),
      ReasonForLink: [{ value: { Reason: 'CLRC015', OtherDescription: '' } }]
    }
  }]);
  await row.getByRole('button', { name: 'Remove' }).click();
  await expect(row).toHaveCount(0);
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState().payload)).toEqual([]);
});

test('requires a valid reference, a reason and Other comments before proposing a case link', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCaseWriterHost());
  const reference = page.getByRole('textbox', { name: 'Enter case reference' });
  const propose = page.getByRole('button', { name: 'Propose case link' });

  await reference.fill('123');
  await propose.click();
  await expect(page.locator('.govuk-error-message')).toHaveCount(2);
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState())).toMatchObject({ payload: [], lookups: [] });
  await reference.fill('2222333344445555');
  await page.getByRole('checkbox', { name: 'Other', exact: true }).check();
  await propose.click();
  await expect(page.locator('#other-description-char-limit-error .govuk-error-message')).toBeVisible();
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState())).toMatchObject({ payload: [], lookups: [] });

  await page.getByRole('textbox', { name: 'Comments' }).fill('Shared evidence');
  await propose.click();
  await expect(page.getByRole('row', { name: /Related evidence case/ })).toContainText('Other - Shared evidence');
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState().payload)).toMatchObject([
    { value: { CaseReference: '2222333344445555', ReasonForLink: [{ value: { Reason: 'CLRC099', OtherDescription: 'Shared evidence' } }] } }
  ]);
});

test('reports an unavailable case link and recovers after a successful lookup', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCaseWriterHost());
  const reference = page.getByRole('textbox', { name: 'Enter case reference' });
  const propose = page.getByRole('button', { name: 'Propose case link' });

  await reference.fill('9999888877776666');
  await page.getByRole('checkbox', { name: 'Case consolidated' }).check();
  await propose.click();
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState())).toMatchObject({
    event: { navigateToNextPage: false, errorMessages: [{ fieldId: 'caseNumber' }] },
    lookups: ['9999888877776666'],
    payload: []
  });
  await reference.fill('2222333344445555');
  await propose.click();
  await expect(page.getByRole('row', { name: /Related evidence case/ })).toBeVisible();
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState())).toMatchObject({
    event: { errorMessages: [] },
    lookups: ['9999888877776666', '2222333344445555']
  });
});

test('rejects self links and duplicate links without changing the proposed case payload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCaseWriterHost());
  const reference = page.getByRole('textbox', { name: 'Enter case reference' });
  const propose = page.getByRole('button', { name: 'Propose case link' });
  const reason = page.getByRole('checkbox', { name: 'Case consolidated' });
  const row = page.getByRole('row', { name: /Related evidence case/ });
  await reference.fill('1111-2222-3333-4444');
  await reason.check();
  await propose.click();
  expect(await page.evaluate(() => globalThis.readLinkedCaseWriterState())).toMatchObject({
    event: { navigateToNextPage: false, errorMessages: [{ fieldId: 'caseNumber' }] }, payload: [], lookups: []
  });

  await reference.fill('2222333344445555');
  await propose.click();
  await expect(row).toBeVisible();
  const payload = await page.evaluate(() => globalThis.readLinkedCaseWriterState().payload);
  await reference.fill('2222-3333-4444-5555');
  await reason.check();
  await propose.click();
  await expect(page.locator('.govuk-error-message')).toBeVisible();
  await expect(row).toHaveCount(1);
  const state = await page.evaluate(() => globalThis.readLinkedCaseWriterState());
  expect(state.payload).toEqual(payload);
  expect(state.lookups).toEqual(['2222333344445555']);
});

test('opens the datetime calendar with the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDatetimeToggleHost());
  const button = page.getByRole('button', { name: 'Choose date', exact: true });
  await button.focus();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('mat-calendar')).toBeVisible();
  await page.evaluate(() => globalThis.refreshDatetimeToggleHost());
  await expect(page.locator('mat-calendar .mat-calendar-body-cell').first()).toBeVisible();
  await page.locator('mat-calendar .mat-calendar-body-active').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('mat-calendar')).toHaveCount(0);
  await expect(button).toBeFocused();
});

test('selects a date from the datetime calendar', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDatetimeToggleHost());
  const input = page.getByRole('textbox', { name: 'Date', exact: true });
  await expect(input).toHaveValue('');
  await page.getByRole('button', { name: 'Choose date', exact: true }).click();
  await page.evaluate(() => globalThis.refreshDatetimeToggleHost());
  const day = page.locator('mat-calendar .mat-calendar-body-active');
  await expect(day).toBeVisible();
  await day.click();
  await page.evaluate(() => globalThis.refreshDatetimeToggleHost());
  await expect(input).toHaveValue('');
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(input).not.toHaveValue('');
});

test('edits rich text and serialises a numbered list', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.keyboard.type('First item');
  await expect(editor).toContainText('First item');
  await page.getByRole('button', { name: 'Numbered List', exact: true }).click();
  await expect(editor.locator('ol')).toContainText('First item');
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('<ol');
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('First item');
  expect(errors).toEqual([]);
});

test('indents and outdents a numbered-list item with the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.getByRole('button', { name: 'Numbered List', exact: true }).click();
  await page.keyboard.type('Parent item');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Nested item');
  await page.keyboard.press('Tab');

  await expect(editor.locator('ol > li > ol > li')).toContainText('Nested item');
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('<ol type="a">');

  await page.keyboard.press('Shift+Tab');
  await expect(editor.locator('ol > li').nth(1)).toContainText('Nested item');
  await expect(editor.locator('ol > li > ol')).toHaveCount(0);
});

test('sanitises pasted rich text before storing it in the form', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.evaluate(() => {
    const target = document.querySelector('[contenteditable="true"]');
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', '<p onclick="window.__pasteExecuted=true">Safe text</p><script>window.__pasteExecuted=true</script><img src="x" onerror="window.__pasteExecuted=true"><a href="javascript:window.__pasteExecuted=true">unsafe link</a>');
    target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
  });

  await expect(editor).toContainText('Safe text');
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('Safe text');
  const storedValue = await page.evaluate(() => globalThis.readRichTextValue());
  expect(storedValue).not.toMatch(/<script|<img|onclick|javascript:/i);
  expect(await page.evaluate(() => globalThis.__pasteExecuted || false)).toBe(false);
  expect(errors).toEqual([]);
});

test('mid-event callback HTML does not execute or persist active markup', async ({ page }) => {
  const blockedExternalRequests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
      return route.continue();
    }
    blockedExternalRequests.push(url.href);
    return route.abort();
  });
  await page.addInitScript(() => { Reflect.set(window, '__xssMarker', 0); });
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost(true, '<p>Initial safe text</p><img src="https://xui-rich-text.invalid/initial" onerror="window.__xssMarker=3">'));

  const editor = page.getByRole('textbox', { name: 'Notes' });
  await expect(editor).toContainText('Initial safe text');
  await expect(editor.locator('a, img, svg')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('Initial safe text');
  expect(await page.evaluate(() => globalThis.readRichTextValue())).not.toMatch(/<img|onerror|javascript:/i);
  expect(await page.evaluate(() => Reflect.get(globalThis, '__xssMarker'))).toBe(0);
  await page.evaluate(() => globalThis.setRichTextValue(
    '<p>Safe callback text</p><a href="javascript:window.__xssMarker=1">Safe link label</a><img src="https://xui-rich-text.invalid/pixel" onerror="window.__xssMarker=2">'
  ));

  await expect(editor).toContainText('Safe callback text');
  await expect(editor).toContainText('Safe link label');
  await expect(editor.locator('a, img, svg')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('Safe callback text');
  expect(await page.evaluate(() => Reflect.get(globalThis, '__xssMarker'))).toBe(0);
  expect(blockedExternalRequests).toEqual([]);

  await editor.click();
  await page.keyboard.type(' remains editable');
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('remains editable');
});

test('does not stack the rich-text sanitizer when a parent control is reused', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost(true, '', true));
  const firstSetValueId = await page.evaluate(() => globalThis.readRichTextSetValueId());

  await page.evaluate(() => globalThis.createRichTextHost(true, '', true));

  expect(await page.evaluate(() => globalThis.readRichTextSetValueId())).toBe(firstSetValueId);
});

test('rich-text formatting toolbar keeps one tab stop and wraps keyboard focus', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const toolbar = page.getByRole('toolbar', { name: 'Notes formatting options' });
  const controls = toolbar.locator('button, select');

  await controls.first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(controls.last()).toBeFocused();
  await expect(toolbar.locator('[tabindex="0"]')).toHaveCount(1);

  await page.keyboard.press('ArrowRight');
  await expect(controls.first()).toBeFocused();
  await expect(toolbar.locator('[tabindex="0"]')).toHaveCount(1);
});

test('pasted Word list content becomes an editable semantic ordered list', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.evaluate(() => {
    const target = document.querySelector('[contenteditable="true"]');
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', [
      '<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.</span> First item</p>',
      '<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.</span> Second item</p>'
    ].join(''));
    target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
  });

  await expect(editor.locator('ol > li')).toHaveText(['First item', 'Second item']);
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('<ol>');
});

for (const source of ['initial value', 'callback']) {
  test(`preserves supported inline formatting from the rich-text ${source}`, async ({ page }) => {
    const paragraphHtml = '<p style="text-align:center;margin-left:80px;text-transform:uppercase">' +
      '<span style="font-weight:bold;font-style:italic;text-decoration:underline">Respondent</span></p>';
    const listHtml = '<ol style="list-style-type:lower-alpha"><li><p>First option</p></li></ol>';
    const ruleHtml = '<p style="border-bottom:1px solid">Direction</p>';

    await page.goto('/');
    await page.evaluate(
      ({ paragraphHtml, source }) => globalThis.createRichTextHost(source === 'callback', source === 'initial value' ? paragraphHtml : ''),
      { paragraphHtml, source }
    );
    if (source === 'callback') {
      await page.evaluate(html => globalThis.setRichTextValue(html), paragraphHtml + listHtml + ruleHtml);
    }
    const editor = page.getByRole('textbox', { name: 'Notes' });
    const paragraph = editor.locator('p').filter({ hasText: 'RESPONDENT' });

    await expect(paragraph).toHaveCSS('text-align', 'center');
    await expect(paragraph).toHaveAttribute('data-indent', '2');
    for (const mark of ['b', 'i', 'u']) {
      await expect(paragraph.locator(mark)).toHaveText('RESPONDENT');
    }
    const saved = await page.evaluate(() => globalThis.readRichTextValue());
    expect(saved).toContain('align="center"');
    expect(saved).toContain('data-indent="2"');
    if (source === 'callback') {
      await expect(editor.locator('ol')).toHaveAttribute('type', 'a');
      await expect(editor.locator('hr')).toHaveCount(1);
      expect(saved).toContain('<ol type="a">');
      expect(saved).toContain('<hr>');
    }
    expect(saved).not.toMatch(/\sstyle=/i);
  });
}

test('preserves legal citations when entered as ordinary text', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.keyboard.type('[12](b) [2023][EWCA]');

  await expect(editor).toHaveText('[12](b) [2023][EWCA]');
  await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain('[12](b) [2023][EWCA]');
});

for (const [format, mime] of [['plain text', 'text/plain'], ['HTML', 'text/html']]) {
  test(`preserves legal citations pasted as ${format}`, async ({ page }) => {
    const citations = 'paragraph [12](b) and Smith v Jones [2023][EWCA] Civ 1';
    const clipboardText = `${citations} [View source](https://example.invalid/decision)`;
    const pasted = mime === 'text/html' ? `<p>${clipboardText}</p>` : clipboardText;
    await page.goto('/');
    await page.evaluate(() => globalThis.createRichTextHost());
    const editor = page.getByRole('textbox', { name: 'Notes' });
    await editor.click();
    await editor.evaluate((target, { mime, pasted }) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData(mime, pasted);
      target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
    }, { mime, pasted });

    await expect(editor).toHaveText(`${citations} View source`);
    await expect(editor.locator('a')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => globalThis.readRichTextValue())).toContain(`${citations} View source`);
  });
}

test('does not apply Word date-range spacing to text typed into the editor', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.keyboard.type('1990-2020');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.keyboard.type('Citation');

  await expect(editor).toHaveText('1990-2020Citation');
  const storedValue = await page.evaluate(() => globalThis.readRichTextValue());
  expect(storedValue).toContain('1990-2020');
  expect(storedValue).not.toContain('&nbsp;');
  await expect.poll(() => page.evaluate(() => {
    const editorElement = document.querySelector('.ProseMirror');
    const selection = window.getSelection();
    if (!editorElement || !selection?.anchorNode || !editorElement.contains(selection.anchorNode)) return '';
    const range = document.createRange();
    range.selectNodeContents(editorElement);
    range.setEnd(selection.anchorNode, selection.anchorOffset);
    return range.toString();
  })).toBe('1990-2020Citation');
});

test('keeps the caret before formatted text when a typed date range becomes complete', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.keyboard.type('1990-20');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.keyboard.type('Citation');
  await editor.evaluate(element => {
    const text = element.querySelector('p').firstChild;
    const range = document.createRange();
    range.setStart(text, text.textContent.length);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.keyboard.type('20X');

  await expect(editor).toHaveText('1990-2020XCitation');
});

test('keeps Word date-range spacing when the formatted content is pasted', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createRichTextHost());
  const editor = page.getByRole('textbox', { name: 'Notes' });
  await editor.click();
  await page.evaluate(() => {
    const target = document.querySelector('[contenteditable="true"]');
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', '<p>1990-2020<strong>Citation</strong></p>');
    target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
  });

  await expect(editor).toHaveText(`1990-2020${'\u00a0'.repeat(12)}Citation`);
  const storedValue = await page.evaluate(() => globalThis.readRichTextValue());
  expect(storedValue.match(/&nbsp;/g)).toHaveLength(12);
  expect(storedValue).toContain('<b>Citation</b>');
});

for (const [index, dialog] of ['delete-or-cancel', 'document', 'remove', 'save-or-discard'].entries()) {
  for (const key of ['Enter', 'Space']) {
    test(`closes the ${dialog} dialog using ${key}`, async ({ page }) => {
      await page.goto('/');
      await page.setViewportSize({ width: 375, height: 667 });
      await page.evaluate(index => globalThis.createDialogCloseHost(index), index);
      const questions = [
        'Are you sure you want to delete this draft?', 'Are you sure you want to replace the existing file?',
        'Are you sure you want to remove the item?', 'Would you like to save changes to this page?'
      ];
      const panel = page.getByRole('dialog', { name: questions[index], exact: true });
      await expect(panel).toBeVisible();
      const bounds = await panel.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(375);
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      const close = page.getByRole('button', { name: 'Close', exact: true });
      expect(await close.evaluate(element => element.tabIndex)).toBe(0);
      await close.focus();
      await expect(close).toBeFocused();
      await page.keyboard.press(key);
      await expect.poll(() => page.evaluate(() => document.body.dataset.dialogResult)).toBe('Cancel');
    });
  }
}

const dialogActionCases = [
  { index: 0, dialog: 'delete-or-cancel', button: 'Delete draft', result: 'Delete' },
  { index: 0, dialog: 'delete-or-cancel', button: 'Cancel', result: 'Cancel' },
  { index: 2, dialog: 'remove', button: 'Remove', result: 'Remove' },
  { index: 2, dialog: 'remove', button: 'Cancel', result: 'Cancel' },
  { index: 3, dialog: 'save-or-discard', button: 'Save', result: 'Save' },
  { index: 3, dialog: 'save-or-discard', button: 'Discard', result: 'Discard' }
];

for (const { index, dialog, button, result } of dialogActionCases) {
  test(`${dialog} dialog returns ${result} after the ${button} action`, async ({ page }) => {
    const questions = [
      'Are you sure you want to delete this draft?', 'Are you sure you want to replace the existing file?',
      'Are you sure you want to remove the item?', 'Would you like to save changes to this page?'
    ];
    await page.goto('/');
    await page.evaluate(index => globalThis.createDialogCloseHost(index), index);

    const panel = page.getByRole('dialog', { name: questions[index], exact: true });
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: button, exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.body.dataset.dialogResult)).toBe(result);
    await expect(panel).not.toBeVisible();
  });
}

test('keeps a new case flag selectable when no persisted detail exists', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagHost());

  const option = page.getByRole('radio', { name: 'Fictional party - New safety concern' });
  await expect(option).toBeVisible();
  await option.check();
  await expect(option).toBeChecked();
  expect(await page.evaluate(() => globalThis.readCaseFlagSelection())).toEqual({ id: 'new-flag', originalStatus: null });

  await page.getByRole('button', { name: 'Continue' }).click();
  expect(await page.evaluate(() => globalThis.readCaseFlagState())).toEqual({ selectedFlagId: 'new-flag', originalStatus: null, errorMessages: [] });
  expect(errors).toEqual([]);
});

test('preserves the persisted status when selecting an existing case flag', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagHost('Active'));

  const option = page.getByRole('radio', { name: 'Fictional party - New safety concern' });
  await expect(option).toBeVisible();
  await option.check();
  expect(await page.evaluate(() => globalThis.readCaseFlagSelection())).toEqual({ id: 'new-flag', originalStatus: 'Active' });

  await page.getByRole('button', { name: 'Continue' }).click();
  expect(await page.evaluate(() => globalThis.readCaseFlagState())).toEqual({ selectedFlagId: 'new-flag', originalStatus: 'Active', errorMessages: [] });
  expect(errors).toEqual([]);
});

test('shows a selection error when proceeding without choosing a case flag', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagHost());

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#manage-case-flag-not-selected-error-message')).toContainText('Please make a selection');
  expect(await page.evaluate(() => globalThis.readCaseFlagSelection())).toBeNull();
  expect(await page.evaluate(() => globalThis.readCaseFlagState().errorMessages)).toEqual(['Please make a selection']);
});

test('renders the full case viewer for resolved standard-access case data', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerHost('STANDARD', 'FULL'));
  await expect(page.locator('ccd-case-full-access-view')).toBeVisible();
  await expect(page.locator('ccd-case-basic-access-view')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('renders the migrated full-access case tab and field', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerFullAccessHost());

  const tab = page.getByRole('tab', { name: 'Overview' });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page.locator('ccd-read-text-field')).toContainText('Fictional summary');
  await expect(page.getByText('Fictional summary')).toBeVisible();
  expect(errors).toEqual([]);
});

test('case flag banner link selects the rendered Case flags tab after switching away', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagsBannerHost());

  const bannerLink = page.getByRole('link', { name: 'View case flags' });
  const flagsTab = page.getByRole('tab', { name: 'Case flags' });
  await expect(bannerLink).toBeVisible();
  await expect(flagsTab).toHaveAttribute('aria-selected', 'false');
  await bannerLink.click();
  await expect(flagsTab).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('tab', { name: 'Financial details and payments' }).click();
  await expect(flagsTab).toHaveAttribute('aria-selected', 'false');
  await bannerLink.click();
  await expect(flagsTab).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('Toolkit case flag read workflow renders grouped internal party flags and case-level flags', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagsReadHost('internal'));

  const workflow = page.getByTestId('case-flags-workflow');
  await expect(workflow.getByRole('heading', { name: 'Case flags' })).toBeVisible();
  await expect(workflow.getByRole('table').nth(0)).toHaveAccessibleName('Respondent One');
  await expect(workflow.getByRole('table').nth(0)).toContainText('POTENTIALLY VIOLENT PERSON');
  await expect(workflow.getByRole('table', { name: 'Applicant One' })).toContainText('Active non-PVP flag');
  await expect(workflow.getByRole('table', { name: 'Applicant One' })).toContainText('Inactive PVP flag');
  const partyTable = workflow.getByRole('table', { name: 'Witness One' });
  await expect(partyTable).toHaveCount(1);
  await expect(partyTable).toContainText('POTENTIALLY VIOLENT PERSON');
  await expect(partyTable).toContainText('Reasonable adjustment');
  await expect(workflow.getByRole('table', { name: 'Case level flags' })).toContainText('Judge review required');
  expect(errors).toEqual([]);
});

test('Toolkit launcher displays flags, opens query details and selects case history on one page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createLauncherHistoryHost());

  const launcher = page.getByTestId('launcher-mini-app-controls');
  await expect(launcher.getByRole('heading', { name: 'Case flags' })).toBeVisible();
  await expect(launcher.getByText('Reasonable adjustment')).toBeVisible();
  await launcher.getByRole('button', { name: 'Evidence request', exact: true }).click();
  const queryDetails = launcher.locator('table[aria-describedby="Details of the query"]');
  await expect(queryDetails).toBeVisible();
  await expect(queryDetails.getByText('Please provide evidence')).toBeVisible();

  const historyDetails = launcher.locator('.EventLog-DetailsPanel');
  await expect(historyDetails).toContainText('Owner changed');
  const createdRow = launcher.getByRole('row', { name: /you are on event Case created row/ });
  await createdRow.getByRole('cell', { name: /press enter key for event Case created details/ }).click();
  await expect(historyDetails).toContainText('Case created');
  await expect(historyDetails).not.toContainText('Owner changed');
  await expect(queryDetails).toBeVisible();
  await expect(launcher.getByText('Reasonable adjustment')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Toolkit case flag read workflow renders external support without case-level flags or change controls', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagsReadHost('external'));

  const workflow = page.getByTestId('case-flags-workflow');
  await expect(workflow.getByRole('heading', { name: 'Support requested' })).toBeVisible();
  await expect(workflow.getByRole('table')).toHaveCount(1);
  await expect(workflow.getByRole('table')).toContainText('Reasonable adjustment');
  await expect(workflow.getByRole('table')).toContainText('Needs step-free access');
  await expect(workflow.getByText('Case-level flag')).toHaveCount(0);
  await expect(workflow.getByText('Judge review required')).toHaveCount(0);
  await expect(workflow.getByRole('button', { name: /change/i })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Toolkit case flag read workflow isolates flags for each launcher on distinct case tabs', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagsReadHost('internal', 'primary'));

  const workflow = page.getByTestId('case-flags-workflow');
  await expect(workflow.getByRole('heading', { name: 'Case flags', exact: true })).toBeVisible();
  await expect(workflow.getByRole('table', { name: 'Applicant One', exact: true })
    .getByText('Active non-PVP flag', { exact: true })).toBeVisible();
  await expect(workflow.getByRole('table', { name: 'Case level flags', exact: true })).toBeVisible();
  await expect(workflow.getByRole('table', { name: 'Support Applicant', exact: true })).toHaveCount(0);

  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseFlagsReadHost('internal', 'secondary'));

  await expect(workflow.getByRole('heading', { name: 'Case flags', exact: true })).toBeVisible();
  const supportFlags = workflow.getByRole('table', { name: 'Support Applicant', exact: true });
  await expect(supportFlags).toBeVisible();
  await expect(workflow.getByRole('table')).toHaveCount(1);
  await expect(supportFlags.locator('tbody > tr')).toHaveCount(1);
  await expect(supportFlags.getByRole('cell', { name: 'Communication support', exact: true })).toBeVisible();
  await expect(supportFlags.getByRole('cell', { name: 'Telephone interpreter requested', exact: true })).toBeVisible();
  await expect(workflow.getByRole('table', { name: 'Applicant One', exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Toolkit case edit form validation accepts corrected required values and preserves optional values', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseEditFormValidationHost());
  await expect(page.getByRole('heading', { name: 'Case edit form validation and state' })).toBeVisible();
  await page.getByRole('group', { name: 'Show conditional field' }).getByLabel('No').check();

  await page.getByRole('textbox', { name: 'Optional field' }).fill('Keep this value');
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await expect(page.getByTestId('editor-page')).toHaveText('1');

  await page.getByRole('textbox', { name: 'Required field', exact: true }).fill('Complete this field');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByTestId('editor-page')).toHaveText('2');
  await expect(page.getByTestId('editor-optional-value')).toHaveText('Keep this value');
  expect(await page.evaluate(() => globalThis.readEditorFormValue())).toHaveProperty('editor-required', 'Complete this field');
});

test('Toolkit case edit form validation hides conditional fields and omits their values while hidden', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseEditFormValidationHost());
  const toggle = page.getByRole('group', { name: 'Show conditional field' });
  const conditional = page.getByRole('textbox', { name: 'Conditional required field' });

  await expect(conditional).toBeHidden();
  await toggle.getByLabel('Yes').check();
  await expect.poll(() => page.evaluate(() => globalThis.readConditionalFieldHidden())).toBe(false);
  await page.evaluate(() => globalThis.detectCaseEditFormChanges());
  await expect(conditional).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();

  await conditional.fill('retained while visible');
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Required field', exact: true }).fill('Complete this field');
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();

  await toggle.getByLabel('No').check();
  await expect.poll(() => page.evaluate(() => globalThis.readConditionalFieldHidden())).toBe(true);
  await page.evaluate(() => globalThis.detectCaseEditFormChanges());
  await expect(conditional).toBeHidden();
  expect(await page.evaluate(() => globalThis.readEditorFormValue())).not.toHaveProperty('editor-conditional');

  await toggle.getByLabel('Yes').check();
  await expect.poll(() => page.evaluate(() => globalThis.readConditionalFieldHidden())).toBe(false);
  await page.evaluate(() => globalThis.detectCaseEditFormChanges());
  await expect(conditional).toBeVisible();
  await expect(conditional).toHaveValue('retained while visible');
  expect(await page.evaluate(() => globalThis.readEditorFormValue())).toHaveProperty('editor-conditional', 'retained while visible');
});

test('Toolkit case edit form validation blocks submission and shows the required error for an empty field', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseEditFormValidationHost());
  await expect(page.getByRole('heading', { name: 'Case edit form validation and state' })).toBeVisible();

  const required = page.getByRole('textbox', { name: 'Required field' });
  await required.fill('temporary value');
  await required.fill('');
  await required.blur();

  await expect(page.locator('ccd-case-edit-form').getByText('Required field is required', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await expect(page.getByTestId('editor-page')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('a collection PVP flag prefixes the rendered banner while keeping the full active-flag count', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.evaluate(() => globalThis.createPvpCollectionBannerHost());

  await expect(page.locator('.govuk-notification-banner')).toContainText(
    'POTENTIALLY VIOLENT PERSON. There are 2 active flags on this case.'
  );
  expect(errors).toEqual([]);
});

test('keeps a fragment-selected case tab visible and its inkbar aligned in zoneless mode', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerFullAccessHost());
  expect(await page.evaluate(() => globalThis.caseViewerUsesNoopNgZone())).toBe(true);

  const selectedLabel = 'Financial details and payments';
  await page.evaluate(label => globalThis.alignCaseViewerTabFromFragment(label), selectedLabel);
  const selectedTab = page.getByRole('tab', { name: selectedLabel });
  await expect(selectedTab).toHaveAttribute('aria-selected', 'true');
  await expect(selectedTab).toBeInViewport();
  await expect.poll(() => page.evaluate(() => globalThis.readCaseViewerTabScrollDistance())).toBeGreaterThan(0);

  await expect.poll(async () => {
    const [tabBox, inkbarBox] = await Promise.all([
      selectedTab.boundingBox(),
      selectedTab.locator('.mdc-tab-indicator__content--underline').boundingBox()
    ]);
    return Boolean(tabBox && inkbarBox && inkbarBox.width > 0 &&
      inkbarBox.x >= tabBox.x - 0.5 &&
      inkbarBox.x + inkbarBox.width <= tabBox.x + tabBox.width + 0.5);
  }).toBe(true);
  expect(errors).toEqual([]);
});

test('opens the Media Viewer synchronously before case details arrive, then sends the resolved document', async ({ page }) => {
  await page.context().route(/\/media-viewer\?/, route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html><body><script>
      window.addEventListener('message', event => {
        if (event.data?.type !== 'MEDIA_VIEWER_HANDOFF') return;
        document.body.dataset.payload = event.data.payload;
        document.body.dataset.received = 'true';
        event.source?.postMessage({ type: 'MEDIA_VIEWER_HANDOFF_RECEIVED', token: event.data.token }, event.origin);
      });
    </script></body></html>`
  }));
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentViewerHost('pdf'));

  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open evidence.pdf' }).click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/\/media-viewer\?mvToken=/);
  expect(await page.evaluate(() => globalThis.readDocumentViewerRequestCount())).toBe(1);
  expect(await popup.locator('body').getAttribute('data-received')).toBeNull();

  await page.evaluate(() => globalThis.resolveDocumentViewerCaseView());
  await expect(popup.locator('body')).toHaveAttribute('data-received', 'true');
  expect(JSON.parse(await popup.locator('body').getAttribute('data-payload'))).toEqual({
    case_id: 'case-123', case_jurisdiction: 'PUBLIC',
    document_binary_url: '/documentsv2/document-123/binary', document_filename: 'evidence.pdf',
    content_type: 'pdf', annotation_api_url: '/em-anno'
  });
  await expect.poll(() => page.evaluate(() => globalThis.readDocumentViewerRequestCount())).toBe(1);
});

test('closes the reserved Media Viewer and reports case lookup failures', async ({ page }) => {
  await page.context().route(/\/media-viewer\?/, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentViewerHost('pdf'));

  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open evidence.pdf' }).click();
  const popup = await popupPromise;
  const dialogPromise = page.waitForEvent('dialog');
  const failureEmission = page.evaluate(() => globalThis.failDocumentViewerCaseView());
  const dialog = await dialogPromise;
  expect(dialog.message()).toContain('Unable to load case details');
  await dialog.accept();
  await failureEmission;
  await expect.poll(() => popup.isClosed()).toBe(true);
  expect(await page.evaluate(() => globalThis.readDocumentViewerRequestCount())).toBe(1);
});

test('opens allowlisted HTML documents directly without a case lookup', async ({ page }) => {
  await page.context().route(/\/documentsv2\//, route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><html><body>Document opened</body></html>'
  }));
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentViewerHost('html'));

  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open notice.html' }).click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/\/documentsv2\/document-123\/binary$/);
  await expect(popup.getByText('Document opened')).toBeVisible();
  expect(await page.evaluate(() => globalThis.readDocumentViewerRequestCount())).toBe(0);
});

test('does not open a document link with an unsafe external URL', async ({ page }) => {
  let popupCount = 0;
  page.on('popup', () => { popupCount += 1; });
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentViewerHost('unsafe'));

  const dialogPromise = page.waitForEvent('dialog');
  const click = page.getByRole('button', { name: 'Open notice.html' }).click();
  const dialog = await dialogPromise;
  expect(dialog.message()).toContain('invalid');
  await dialog.accept();
  await click;
  expect(popupCount).toBe(0);
  expect(await page.evaluate(() => globalThis.readDocumentViewerRequestCount())).toBe(0);
});

test('full-access viewer updates its event button label when callback errors are reported', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerFullAccessHost());

  await expect(page.getByRole('button', { name: 'Go', exact: true })).toBeVisible();
  await page.evaluate(() => globalThis.notifyCaseViewerCallbackErrors());
  await expect(page.getByText('Synthetic event warning', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ignore Warning and Go', exact: true })).toBeVisible();
  expect(errors).toEqual([]);

  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerFullAccessHost('delayed-trigger-failure'));
  await expect(page.getByRole('button', { name: 'Go', exact: true })).toBeVisible();
  const summary = page.getByRole('group', { name: 'The callback data failed validation', exact: true });
  await expect(summary).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, '__coreRejectViewerTrigger')())).toBe(true);
  await expect(summary).toBeVisible();
  await expect(summary.getByText('Unable to start Edit case', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('renders the restricted case viewer for challenged access', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerHost('CHALLENGED', 'BASIC'));
  const restrictedView = page.locator('ccd-case-basic-access-view');
  await expect(restrictedView).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Case details' })).toBeVisible();
  await expect(page.getByText(/This case requires challenged access/)).toBeVisible();
  const requestAccess = page.getByRole('button', { name: 'Request access' });
  await expect(requestAccess).toBeVisible();
  await expect(requestAccess).toBeEnabled();
  expect(await page.evaluate(() => globalThis.readCaseViewerRequestUrl())).toBe('challenged-access-request');
  await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '#');
  await expect(page.locator('ccd-case-full-access-view')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('renders case details from the notifier when resolved route data is absent', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseViewerNotifierHost());
  await expect(page.locator('ccd-case-full-access-view')).toHaveCount(0);
  await expect(page.locator('ccd-case-basic-access-view')).toHaveCount(0);

  await page.evaluate(() => globalThis.emitCaseViewerDetails('STANDARD', 'FULL'));
  await expect(page.locator('ccd-case-full-access-view')).toBeVisible();
  await expect(page.locator('ccd-case-basic-access-view')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Toolkit specific-access rejection page shows its case context and return destinations', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseAccessOutcomeHost('rejected'));

  await expect(page.getByRole('heading', { name: 'Request for access denied', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What happens next', level: 2 })).toBeVisible();
  await expect(page.getByText('The requester has been denied access to this case.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to My tasks' })).toHaveAttribute('href', 'tasks/list');
  await expect(page.getByRole('link', { name: 'Return to the Tasks tab for this case' }))
    .toHaveAttribute('href', 'cases/case-details/IA/civil/CASE-123');
  expect(errors).toEqual([]);
});

test('Toolkit specific-access success page shows the requested case and My access destination', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.createCaseAccessOutcomeHost('success'));

  await expect(page.getByRole('heading', { name: /Request sent/ })).toBeVisible();
  await expect(page.locator('.govuk-panel__body')).toContainText('1234123412341234');
  await expect(page.getByRole('link', { name: 'My access' })).toHaveAttribute('href', 'work/my-work/my-access');
  expect(errors).toEqual([]);
});

test('rejects an unsupported document in the browser without uploading it', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentUploadHost());

  const fileInput = page.locator('input[type="file"]');
  await expect(page.getByRole('button', { name: 'Supporting document' })).toBeVisible();
  await fileInput.setInputFiles({
    name: 'notice.exe',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('not a PDF')
  });

  await expect(page.getByRole('alert')).toHaveText('Document format is not supported');
  const state = await page.evaluate(() => globalThis.readDocumentUploadState());
  expect(state.uploadCount).toBe(0);
  expect(state.uploadInProgress).toBe(false);
  expect(state.formErrors).toEqual({ invalidFileFormat: true });
  expect(state.documentValue).toMatchObject({ document_url: null, document_binary_url: null, document_filename: null });
});

test('uploads an accepted document and writes its links into the case field', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentUploadHost());

  const fileInput = page.locator('input[type="file"]');
  await expect(page.getByRole('button', { name: 'Supporting document' })).toBeVisible();
  await fileInput.setInputFiles({
    name: 'notice.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 local test document')
  });

  const state = await page.evaluate(() => globalThis.readDocumentUploadState());
  expect(state.uploadCount).toBe(1);
  expect(state.uploadInProgress).toBe(false);
  expect(state.documentValue).toEqual({
    document_url: '/documents/1',
    document_binary_url: '/documents/1/binary',
    document_filename: 'notice.pdf'
  });
  expect(state.caseFieldValue).toMatchObject({
    document_url: '/documents/1',
    document_binary_url: '/documents/1/binary',
    document_filename: 'notice.pdf'
  });
  expect(state.uploadPayload).toMatchObject({
    fileName: 'notice.pdf',
    classification: 'PUBLIC',
    caseTypeId: 'civil',
    jurisdictionId: 'family'
  });
  await expect(page.getByRole('alert')).toBeHidden();
});

test('renders saved and replacement document names and retains the saved file after upload failure', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentUploadHost(false, 'replacement'));
  const fileInput = page.locator('input[type=file]');
  await expect(page.getByRole('button', { name: 'initial.pdf', exact: true })).toBeVisible();

  const replacement = {
    document_url: '/documents/1',
    document_binary_url: '/documents/1/binary',
    document_filename: 'replacement.pdf'
  };
  await fileInput.setInputFiles({ name: 'replacement.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test PDF') });
  await expect(page.getByRole('button', { name: 'initial.pdf', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'replacement.pdf', exact: true })).toBeVisible();
  expect(await page.evaluate(() => globalThis.readDocumentUploadState().documentValue)).toEqual(replacement);

  await fileInput.setInputFiles({ name: 'failed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test PDF') });
  await expect(page.getByRole('alert')).toHaveText('Document upload facility is not available at the moment');
  await expect(page.getByRole('button', { name: 'replacement.pdf', exact: true })).toBeVisible();
  expect(await page.evaluate(() => globalThis.readDocumentUploadState().documentValue)).toEqual(replacement);

  await fileInput.setInputFiles({ name: 'retried.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test PDF') });
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(page.getByRole('button', { name: 'retried.pdf', exact: true })).toBeVisible();
  expect(await page.evaluate(() => globalThis.readDocumentUploadState().documentValue))
    .toEqual({ ...replacement, document_filename: 'retried.pdf' });
});

test('renders a secure upload error and binds the document hash when a later upload succeeds', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentUploadHost(false, 'secure'));
  const fileInput = page.locator('input[type=file]');

  await fileInput.setInputFiles({ name: 'failed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test PDF') });
  await expect(page.getByRole('alert')).toHaveText('Secure upload rejected');

  await fileInput.setInputFiles({ name: 'secure.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test PDF') });
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(page.getByRole('button', { name: 'secure.pdf', exact: true })).toBeVisible();
  const state = await page.evaluate(() => globalThis.readDocumentUploadState());
  expect(state.documentValue).toEqual({
    document_url: '/documents/1',
    document_binary_url: '/documents/1/binary',
    document_filename: 'secure.pdf',
    document_hash: 'secure-hash'
  });
  expect(state.caseFieldValue).toEqual(state.documentValue);
  expect(state.uploadInProgress).toBe(false);
});

test('keeps the replacement document when uploads complete out of order', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentUploadHost(true));

  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({ name: 'first.pdf', mimeType: 'application/pdf', buffer: Buffer.from('first') });
  await fileInput.setInputFiles({ name: 'replacement.pdf', mimeType: 'application/pdf', buffer: Buffer.from('replacement') });

  expect(await page.evaluate(() => globalThis.readDocumentUploadState().activeUploadObservers)).toEqual([false, true]);
  await page.evaluate(() => globalThis.resolveDocumentUpload(1, '/documents/replacement', 'replacement.pdf'));
  await page.evaluate(() => globalThis.resolveDocumentUpload(0, '/documents/first', 'first.pdf'));

  const state = await page.evaluate(() => globalThis.readDocumentUploadState());
  expect(state.documentValue).toEqual({
    document_url: '/documents/replacement',
    document_binary_url: '/documents/replacement/binary',
    document_filename: 'replacement.pdf'
  });
  expect(state.caseFieldValue.document_url).toBe('/documents/replacement');
  expect(state.uploadInProgress).toBe(false);
});

test('does not apply a late upload after the selected replacement is rejected', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createDocumentUploadHost(true));

  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({ name: 'first.pdf', mimeType: 'application/pdf', buffer: Buffer.from('first') });
  await fileInput.setInputFiles({ name: 'rejected.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('rejected') });
  await page.evaluate(() => globalThis.resolveDocumentUpload(0, '/documents/first', 'first.pdf'));

  const state = await page.evaluate(() => globalThis.readDocumentUploadState());
  expect(state.activeUploadObservers).toEqual([false]);
  expect(state.uploadInProgress).toBe(false);
  expect(state.formErrors).toEqual({ invalidFileFormat: true });
  expect(state.documentValue).toMatchObject({ document_url: null, document_binary_url: null, document_filename: null });
  await expect(page.getByRole('alert')).toHaveText('Document format is not supported');
});

test('linked-case browser reports an outgoing lookup failure without failing the incoming table', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesHost('to'));

  const state = await page.evaluate(() => globalThis.readLinkedCasesState());
  expect(state.toFailure).toBe(true);
  expect(state.fromFailure).toBe(false);
  expect(state.retryLinks).toEqual(['Reload the Linked cases tab']);
  expect(state.fromRows).toContain('None');
});

test('linked-case browser reports an incoming lookup failure without failing the outgoing table', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesHost('from'));

  const state = await page.evaluate(() => globalThis.readLinkedCasesState());
  expect(state.toFailure).toBe(false);
  expect(state.fromFailure).toBe(true);
  expect(state.retryLinks).toEqual(['Reload the Linked cases tab']);
  expect(state.toRows).toContain('Linked case');

  const reader = page.getByTestId('linked-cases-reader');
  const incoming = reader.locator('ccd-linked-cases-from-table');
  await expect(reader.getByText('Some case information is not available at the moment', { exact: true })).toBeVisible();
  await expect(reader.getByRole('link', { name: 'Reload the Linked cases tab', exact: true })).toBeVisible();
  await expect(incoming).toBeAttached();
  await expect(incoming.locator('table[aria-label="table to display cases linked from"] > tbody')).toHaveCount(0);
  await expect(incoming.getByText('None', { exact: true })).toHaveCount(0);
  await expect(incoming.getByRole('button', { name: /^(Show|Hide)$/ })).toHaveCount(0);
});

test('linked-case browser retries both failed lookups without changing the route', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesHost('both'));

  const state = await page.evaluate(() => globalThis.readLinkedCasesState());
  expect(state.combinedFailures).toBe(2);
  expect(state.requests).toEqual({ to: 1, from: 1, refreshes: 0 });
  expect(state.retryLinks).toEqual(['Reload the Linked cases tab', 'Reload the Linked cases tab']);
  const route = page.url();

  await page.getByRole('link', { name: 'Reload the Linked cases tab' }).first().click();
  await expect.poll(async () => page.evaluate(() => globalThis.readLinkedCasesState().requests))
    .toEqual({ to: 2, from: 2, refreshes: 1 });
  const afterRetry = await page.evaluate(() => globalThis.readLinkedCasesState());
  expect(afterRetry.combinedFailures).toBe(2);
  expect(afterRetry.navigation).toEqual([]);
  expect(page.url()).toBe(route);
});

test('linked-case reader renders outgoing cases and reveals incoming cases on request', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesHost('success'));

  await expect(page.getByText('This case is linked to')).toBeVisible();
  await expect(page.locator('table[aria-label="table to display cases linked TO"]'))
    .toContainText('Linked case');
  const incomingCases = page.locator('table[aria-label="table to display cases linked from"]');
  const incomingCase = incomingCases.getByRole('link', { name: /^Incoming linked case/ });
  const destination = 'cases/case-details/family/civil/CASE-789';
  await expect(incomingCases).toHaveCount(0);

  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(incomingCases).toContainText('Incoming linked case');
  await expect(incomingCase).toBeVisible();
  await expect(incomingCase).toHaveAttribute('href', destination);
  await expect(incomingCase).toHaveAttribute('target', '_blank');
  await expect(incomingCase).toHaveAttribute('rel', 'noopener');

  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(incomingCases).toHaveCount(0);

  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(incomingCase).toBeVisible();
  await expect(incomingCase).toHaveAttribute('href', destination);
  await expect(incomingCase).toHaveAttribute('target', '_blank');
  await expect(incomingCase).toHaveAttribute('rel', 'noopener');
});

test('linked-case reader renders multiple outgoing and incoming rows from separate lookups', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesHost('success-many'));

  await expect.poll(async () => page.evaluate(() => globalThis.readLinkedCasesState().requests))
    .toEqual({ to: 2, from: 1, refreshes: 0 });
  const outgoing = page.locator('table[aria-label="table to display cases linked TO"]');
  await expect(outgoing).toContainText('First linked case');
  await expect(outgoing).toContainText('Second linked case');
  await page.getByRole('button', { name: 'Show' }).click();
  const incoming = page.locator('table[aria-label="table to display cases linked from"]');
  await expect(incoming).toContainText('First incoming linked case');
  await expect(incoming).toContainText('Second incoming linked case');
});

test('linked-case reader renders empty rows for both tables', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesHost('empty'));

  const reader = page.getByTestId('linked-cases-reader');
  const outgoing = reader.locator('table[aria-label="table to display cases linked TO"]');
  const incoming = reader.locator('table[aria-label="table to display cases linked from"]');
  await expect(outgoing.locator('tbody > tr')).toHaveCount(1);
  await expect(incoming.locator('tbody > tr')).toHaveCount(1);
  await expect(outgoing.getByRole('cell', { name: 'None', exact: true })).toBeVisible();
  await expect(incoming.getByRole('cell', { name: 'None', exact: true })).toBeVisible();
  await expect(reader.getByRole('button', { name: /^(Show|Hide)$/ })).toHaveCount(0);
  await expect(reader.getByText('Some case information is not available at the moment', { exact: true })).toHaveCount(0);
});

test('linked-case introduction renders lead-case and manage-links guidance', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesBackHost('before-you-start-link-guidance'));

  const linkGuidance = page.locator('#link-cases-journey');
  await expect(linkGuidance).toContainText('you must start from the lead case');
  await expect(linkGuidance).toContainText('start the linking journey from any of those cases');

  await page.evaluate(() => globalThis.createLinkedCasesBackHost('before-you-start-manage-guidance'));
  await expect(page.locator('#manage-link-cases-journey'))
    .toHaveText('If there are linked hearings for the case you need to un-link then you must unlink the hearing first.');
});

test('linked-case before-you-start error returns to the case links tab', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesBackHost('before-you-start'));

  await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back to the Linked cases tab' }).click();
  expect(await page.evaluate(() => globalThis.readLinkedCasesBackNavigation())).toEqual([
    [['cases', 'case-details', 'family', 'civil', 'CASE-123'], { fragment: 'Linked cases' }]
  ]);
});

test('linked-case empty state returns to the case links tab', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.createLinkedCasesBackHost('no-linked-cases'));

  await expect(page.getByText('Linked cases are unavailable')).toBeVisible();
  await page.getByRole('button', { name: 'Go back to the Linked cases tab' }).click();
  expect(await page.evaluate(() => globalThis.readLinkedCasesBackNavigation())).toEqual([
    [['cases', 'case-details', 'family', 'civil', 'CASE-123'], { fragment: 'Linked cases' }]
  ]);
});


test('writes a new case flag through the real wizard while preserving persisted details', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterHost());
  const host = page.locator('#flag-writer-journey');
  const evidence = async () => JSON.parse(await host.locator('#flag-writer-evidence').textContent());
  await host.getByRole('radio', { name: 'Fictional party' }).check();
  await host.getByRole('button', { name: 'Continue flag journey' }).click();
  await host.getByRole('radio', { name: 'New concern', exact: true }).check();
  await host.getByRole('button', { name: 'Continue flag journey' }).click();
  const selected = await evidence();
  expect(selected.details).toEqual([{ id: 'existing', value: { name: 'Existing concern', status: 'Active' } }]);
  expect(selected.formattedDetails).toEqual(selected.details);
  await host.locator('textarea').fill('Synthetic safety concern');
  await host.getByRole('button', { name: 'Continue flag journey' }).click();
  const reviewed = await evidence();
  expect(reviewed.reviewRequested).toBe(true);
  expect(reviewed.valid).toBe(true);
  expect(reviewed.details).toHaveLength(2);
  expect(reviewed.details[0]).toEqual(selected.details[0]);
  expect(reviewed.details[1].value).toMatchObject({ name: 'New concern', flagCode: 'NEW', status: 'Active' });
  await host.getByRole('button', { name: 'Submit flag', exact: true }).click();
  const first = (await evidence()).submission;
  expect(first.payloads).toHaveLength(1);
  expect(first.payloads[0].data.partyFlags.details).toEqual(reviewed.details);
  await host.getByRole('button', { name: 'Return callback failure' }).click();
  expect((await evidence()).submission.snapshotRetained).toBe(true);
  expect((await evidence()).submission.snapshotDetails).toEqual(selected.details);
  await host.getByRole('button', { name: 'Submit flag', exact: true }).click();
  const retry = (await evidence()).submission;
  expect(retry.payloads).toHaveLength(2);
  expect(retry.payloads[1]).toEqual(retry.payloads[0]);
  await host.getByRole('button', { name: 'Return callback success' }).click();
  expect((await evidence()).submission.snapshotRetained).toBe(false);
  expect((await evidence()).submission).not.toHaveProperty('snapshotDetails');
  expect((await evidence()).submission.caseCacheRemovals).toBe(1);
  expect(errors).toEqual([]);
});

test('selects Step-free access and moves the flag writer to comments', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('create'));
  const host = page.getByTestId('flag-writer-steps');
  const next = host.getByRole('button', { name: 'Continue flag journey' });
  await host.getByRole('radio', { name: 'Fictional party' }).check();
  await next.click();

  await host.getByRole('radio', { name: 'Step-free access', exact: true }).check();
  await next.click();

  await expect(host.getByRole('heading', { name: 'Add comments for this flag' })).toBeVisible();
  expect(JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent())).toMatchObject({
    selectedType: { flagCode: 'RA0001', name: 'Step-free access' }, errorMessages: []
  });
});

test('requires a flag type and clears the rendered warning after a valid selection', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('create'));
  const host = page.getByTestId('flag-writer-steps');
  const next = host.getByRole('button', { name: 'Continue flag journey' });
  await host.getByRole('radio', { name: 'Fictional party' }).check();
  await next.click();

  await next.click();
  const warning = host.locator('#flag-type-not-selected-error-message');
  const summary = host.getByRole('alert');
  await expect(warning).toContainText('Please select a flag type');
  await expect(summary.getByRole('link', { name: 'Please select a flag type' }))
    .toHaveAttribute('href', '#conditional-radios-list');

  await host.getByRole('radio', { name: 'Step-free access', exact: true }).check();
  await next.click();
  await expect(warning).toHaveCount(0);
  await expect(summary).toHaveCount(0);
  await expect(host.getByRole('heading', { name: 'Add comments for this flag' })).toBeVisible();
  expect(JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent()).errorMessages).toEqual([]);
});

test('renders unavailable flag reference data with no flag type choices', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('refdata-unavailable'));
  const host = page.getByTestId('flag-writer-steps');
  await host.getByRole('radio', { name: 'Fictional party' }).check();
  await host.getByRole('button', { name: 'Continue flag journey' }).click();

  await expect(host.getByRole('alert').getByRole('link', { name: 'Flag reference data unavailable' }))
    .toHaveAttribute('href', '#conditional-radios-list');
  await expect(host.getByRole('radio')).toHaveCount(0);
  await expect(host.getByRole('heading', { name: 'Add comments for this flag' })).toHaveCount(0);
  expect(JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent())).toMatchObject({
    errorMessages: [{ description: 'Flag reference data unavailable', fieldId: 'conditional-radios-list' }],
    reviewRequested: false
  });
});

test('requires a reason to reject a requested flag and clears the reason error after correction', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('update'));
  const host = page.getByTestId('flag-writer-steps');
  const next = host.getByRole('button', { name: 'Continue flag journey' });
  await host.getByRole('radio', { name: /Step-free access/ }).check();
  await next.click();

  await host.getByRole('radio', { name: 'Not approved', exact: true }).check();
  await next.click();
  const message = 'Comments and/or the name of the person approving the decision should be entered';
  const warning = host.locator('#update-flag-status-reason-not-entered-error-message');
  const summary = host.getByRole('alert');
  await expect(warning).toContainText(message);
  await expect(summary.getByRole('link', { name: message })).toHaveAttribute('href', '#flagStatusReasonChange');
  expect(JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent())).toMatchObject({
    reviewRequested: false, valid: false, details: [{ id: 'flag-1', value: { status: 'Requested' } }]
  });

  await host.locator('#flagStatusReasonChange').fill('Request withdrawn');
  await next.click();
  await expect(warning).toHaveCount(0);
  await expect(summary).toHaveCount(0);
  expect(JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent())).toMatchObject({
    errorMessages: [], reviewRequested: true, valid: true,
    details: [{ id: 'flag-1', value: { status: 'Not approved', flagUpdateComment: 'Request withdrawn' } }]
  });
});

test('writes the activation reason to the case flag while retaining the original comment', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('update'));
  const host = page.getByTestId('flag-writer-steps');
  const next = host.getByRole('button', { name: 'Continue flag journey' });
  await host.getByRole('radio', { name: /Step-free access/ }).check();
  await next.click();

  await expect(host.getByRole('textbox', { name: 'Update flag "Step-free access" comments', exact: true })).toHaveValue('Needs step-free access');
  await host.getByRole('radio', { name: 'Active', exact: true }).check();
  await host.locator('#flagStatusReasonChange').fill('Access arranged');
  await next.click();

  expect(JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent())).toMatchObject({
    errorMessages: [], reviewRequested: true, valid: true,
    details: [{
      id: 'flag-1',
      value: { status: 'Active', flagUpdateComment: 'Access arranged', flagComment: 'Needs step-free access' }
    }],
    originalDetails: [{ id: 'flag-1', value: { status: 'Requested', flagComment: 'Needs step-free access' } }]
  });
});

test('restricts external flag choices and records the required reason for making support inactive', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('create-external'));
  const host = page.getByTestId('flag-writer-steps');
  const next = host.getByRole('button', { name: 'Continue flag journey' });
  await host.getByRole('radio', { name: 'Applicant', exact: true }).check();
  await next.click();

  const selector = host.locator('ccd-select-flag-type');
  await expect(selector.getByRole('radio', { name: 'Step-free access', exact: true })).toBeVisible();
  await expect(selector.getByRole('radio', { name: 'Other', exact: true })).toHaveCount(0);

  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterStepsHost('update-external'));
  await host.getByRole('radio', { name: /Step-free access/ }).check();
  await next.click();

  const editor = host.locator('ccd-update-flag');
  await expect(editor.getByRole('heading', { name: 'Tell us why the support is no longer needed' })).toBeVisible();
  await expect(editor.getByRole('radio')).toHaveCount(0);
  const reason = editor.locator('#flagStatusReasonChange');
  await expect(reason).toHaveValue('');
  await next.click();

  const warning = editor.locator('#update-flag-status-reason-not-entered-error-message');
  const summary = host.getByRole('alert');
  const message = 'You must explain why the support is no longer needed';
  await expect(warning).toContainText(message);
  await expect(summary.getByRole('link', { name: message })).toHaveAttribute('href', '#flagStatusReasonChange');
  const evidence = async () => JSON.parse(await host.getByTestId('flag-writer-steps-evidence').textContent());
  expect(await evidence()).toMatchObject({
    reviewRequested: false, valid: false,
    details: [{ id: 'flag-1', value: { status: 'Requested', flagUpdateComment: '', flagComment: 'Needs step-free access' } }]
  });

  await reason.fill('Support no longer needed');
  await next.click();
  await expect(warning).toHaveCount(0);
  await expect(summary).toHaveCount(0);
  expect(await evidence()).toMatchObject({
    errorMessages: [], reviewRequested: true, valid: true,
    details: [{
      id: 'flag-1',
      value: { status: 'Inactive', flagUpdateComment: 'Support no longer needed', flagComment: 'Needs step-free access' }
    }],
    originalDetails: [{ id: 'flag-1', value: { status: 'Requested', flagUpdateComment: '', flagComment: 'Needs step-free access' } }]
  });
});

async function openWelshInterpreter(page) {
  await page.goto('/');
  await page.evaluate(() => globalThis.mountFlagWriterHost('cy'));
  const host = page.locator('#flag-writer-journey');
  const next = host.getByRole('button', { name: 'Continue flag journey' });
  await host.getByRole('radio', { name: 'Fictional party' }).check();
  await next.click();
  await host.getByRole('radio', { name: 'Dehonglydd iaith' }).check();
  await next.click();
  return { host, next, language: host.getByRole('combobox'), summary: host.locator('.govuk-error-summary') };
}

async function submitInterpreterFlag(host, next) {
  await next.click();
  await host.locator('textarea').fill('Synthetic interpreter request');
  await next.click();
  await host.getByRole('button', { name: 'Submit flag', exact: true }).click();
  const report = JSON.parse(await host.locator('#flag-writer-evidence').textContent());
  expect(report).toMatchObject({ reviewRequested: true, valid: true });
  expect(report.submission.payloads).toHaveLength(1);
  expect(report.submission.payloads[0].data.partyFlags.details).toEqual(report.details);
  return report.details.at(-1).value;
}

test('blocks typed interpreter search and submits the selected English fallback in Welsh', async ({ page }) => {
  const { host, next, language, summary } = await openWelshInterpreter(page);
  await language.fill('Arabic');
  await expect(page.getByRole('option', { name: 'Arabic' })).toBeVisible();
  await language.press('Escape');
  await next.click();
  await expect(language).toBeVisible();
  await expect(language).toHaveAccessibleName('Dehonglydd iaith');
  const location = page.url();
  const errorLink = summary.getByRole('link', { name: 'Select a language from the list, or enter it manually' });
  await expect(errorLink).toBeVisible();
  await errorLink.press('Enter');
  await expect(language).toBeFocused();
  await expect(page).toHaveURL(location);
  await language.fill('Ara');
  await page.getByRole('option', { name: 'Arabic' }).click();
  expect(await submitInterpreterFlag(host, next)).toMatchObject({
    subTypeKey: 'AR', subTypeValue: 'Arabic', subTypeValue_cy: null
  });
});

test('displays and submits a bilingual interpreter option in Welsh', async ({ page }) => {
  const { host, next, language, summary } = await openWelshInterpreter(page);
  await language.fill('Ara');
  await page.getByRole('option', { name: 'Arabic' }).click();
  await language.fill('Cym');
  await expect(page.getByRole('option', { name: 'Cymraeg' })).toBeVisible();
  await language.press('Escape');
  await next.click();
  await expect(summary).toContainText('Select a language from the list, or enter it manually');
  await language.fill('');
  await next.click();
  await expect(summary).toContainText('Enter the language that will need to be interpreted');

  await language.fill('Cym');
  await page.getByRole('option', { name: 'Cymraeg' }).click();
  await expect(language).toHaveValue('Cymraeg');
  const switchLanguage = host.getByRole('button', { name: 'Switch language' });
  await switchLanguage.click();
  await expect(language).toHaveValue('Welsh');
  await switchLanguage.click();
  await expect(language).toHaveValue('Cymraeg');
  expect(await submitInterpreterFlag(host, next)).toMatchObject({
    subTypeKey: 'CY', subTypeValue: 'Welsh', subTypeValue_cy: 'Cymraeg'
  });
});

test('links the interpreter summary to manual entry and submits the manual text', async ({ page }) => {
  const { host, next, summary } = await openWelshInterpreter(page);
  await host.getByRole('checkbox', { name: 'Enter the language manually' }).check();
  const manual = host.getByRole('textbox', { name: 'Enter the language', exact: true });
  await next.click();
  const errorLink = summary.getByRole('link', { name: 'Enter the language that will need to be interpreted' });
  await expect(errorLink).toBeVisible();
  await errorLink.press('Enter');
  await expect(manual).toBeFocused();
  await manual.fill('Portuguese');
  expect(await submitInterpreterFlag(host, next)).toMatchObject({
    subTypeKey: null, subTypeValue: null, subTypeValue_cy: 'Portuguese'
  });
});

test.describe('Wizard page browser contract', () => {
  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status !== testInfo.expectedStatus) {
      const state = await page.evaluate(() => typeof globalThis.readWizardSubmissionState === 'function'
        ? globalThis.readWizardSubmissionState() : { unavailable: 'Wizard host did not initialise' })
        .catch(error => ({ unavailable: error.message }));
      await testInfo.attach('synthetic-wizard-state', { body: JSON.stringify(state, null, 2), contentType: 'application/json' });
    }
  });

  async function open(page, endButtonLabel = 'Send synthetic event', options = {}) {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('/');
    await page.evaluate(({ label, hostOptions }) => globalThis.createWizardSubmissionHost(label, hostOptions), {
      label: endButtonLabel, hostOptions: options
    });
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/details(?:\?|$)/);
    await expect(page.getByRole('heading', { name: 'Details', exact: true })).toBeVisible();
    return errors;
  }
  async function continueTo(page, heading, route) {
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toContain(`/synthetic-wizard/${route}`);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }
  async function finish(page, errors) {
    await page.getByRole('textbox', { name: /^Final note/ }).fill('Final value retained');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/submit(?:\?|$)/);
    await page.getByRole('button', { name: 'Send synthetic event', exact: true }).click();
    await expect.poll(async () => (await page.evaluate(() => globalThis.readWizardSubmissionState())).submissionCallbacks.length).toBe(1);
    const state = await page.evaluate(() => globalThis.readWizardSubmissionState());
    expect(state.unexpectedRequests).toEqual([]);
    expect(errors).toEqual([]);
    expect(state.submissionCallbacks).toEqual([{
      data: { note: 'Edited sibling retained', showExtra: 'No', finalNote: 'Final value retained' },
      event: { id: 'update', summary: '', description: '' }, event_token: 'synthetic-wizard-token', ignore_warning: false
    }]);
    return state;
  }

  test('skips a hidden conditional page and emits exact sibling fields to the consumer submission callback', async ({ page }) => {
    const errors = await open(page);
    await page.getByRole('textbox', { name: /^Unrelated note/ }).fill('Edited sibling retained');
    await page.getByRole('radio', { name: 'No', exact: true }).check();
    await continueTo(page, 'Review details', 'review');
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/review(?:\?|$)/);
    await expect(page.getByRole('textbox', { name: /^Extra detail/ })).toHaveCount(0);
    const state = await finish(page, errors);
    expect(state.validationCallbacks.map(value => value.pageId)).toEqual(['details', 'review']);
    expect(state.validPageIds).toEqual(['details', 'review']);
    expect(state.validationCallbacks[0].payload.data).toEqual({ note: 'Edited sibling retained', showExtra: 'No' });
  });

  test('retains unsent edits across Previous and omits the hidden field from the consumer submission callback', async ({ page }) => {
    const errors = await open(page);
    await page.getByRole('textbox', { name: /^Unrelated note/ }).fill('Edited sibling retained');
    await page.getByRole('radio', { name: 'Yes', exact: true }).check();
    await continueTo(page, 'Extra details', 'extra');
    await page.getByRole('textbox', { name: /^Extra detail/ }).fill('Unsent extra text');
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/details(?:\?|$)/);
    await expect(page.getByRole('textbox', { name: /^Unrelated note/ })).toHaveValue('Edited sibling retained');
    await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked();
    await continueTo(page, 'Extra details', 'extra');
    await expect(page.getByRole('textbox', { name: /^Extra detail/ })).toHaveValue('Unsent extra text');
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Details', exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'No', exact: true }).check();
    await continueTo(page, 'Review details', 'review');
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/review(?:\?|$)/);
    await expect(page.getByRole('textbox', { name: /^Extra detail/ })).toHaveCount(0);
    const state = await finish(page, errors);
    expect(state.validationCallbacks.map(value => value.pageId)).toEqual(['details', 'details', 'details', 'review']);
    expect(state.validationCallbacks.every(value => value.pageId !== 'extra')).toBe(true);
    expect(state.validPageIds).toEqual(['details', 'review']);
  });

  test('case edit review shows each page answer once in configured order and opens its editor page', async ({ page }) => {
    const errors = await open(page, 'Send synthetic event', { reviewPageProjection: true });
    await page.getByRole('textbox', { name: /^Unrelated note/ }).fill('Edited detail');
    await page.getByRole('radio', { name: 'No', exact: true }).check();
    await continueTo(page, 'Review details', 'review');
    await page.getByRole('textbox', { name: /^Final note/ }).fill('Edited final note');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/submit(?:\?|$)/);

    const review = page.getByRole('table', { name: 'check your answers table', exact: true });
    const rows = review.locator('tbody tr');
    await expect(rows.locator('th')).toHaveText(['Show extra details', 'Unrelated note', 'Final note']);
    await expect(rows.filter({ hasText: 'Unrelated note' }).locator('td.case-field-content')).toHaveText('Edited detail');
    await expect(rows.filter({ hasText: 'Final note' }).locator('td.case-field-content')).toHaveText('Edited final note');

    await review.getByRole('link', { name: 'Change Final note', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Review details', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Final note/ })).toHaveValue('Edited final note');
    const state = await page.evaluate(() => globalThis.readWizardSubmissionState());
    expect(state.unexpectedRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('case edit review disables its actions while submission is in progress', async ({ page }) => {
    const errors = await open(page);
    await page.getByRole('radio', { name: 'No', exact: true }).check();
    await continueTo(page, 'Review details', 'review');
    await page.getByRole('textbox', { name: /^Final note/ }).fill('Final value retained');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/submit(?:\?|$)/);
    await expect(page.locator('#fieldset-event')).toHaveCount(0);

    const previous = page.getByRole('button', { name: 'Previous', exact: true });
    const submit = page.getByRole('button', { name: 'Send synthetic event', exact: true });
    const cancel = page.getByRole('link', { name: 'Cancel', exact: true });
    await expect(previous).toBeVisible();
    await expect(previous).toBeEnabled();
    await expect(submit).toBeEnabled();
    await expect(cancel).not.toHaveClass(/disabled/);

    await page.evaluate(() => globalThis.holdWizardSubmission());
    await submit.click();
    await expect(previous).toBeDisabled();
    await expect(submit).toBeDisabled();
    await expect(cancel).toHaveClass(/disabled/);

    await page.evaluate(() => globalThis.completeWizardSubmission());
    await expect.poll(async () => (await page.evaluate(() => globalThis.readWizardSubmissionState())).submissionCallbacks.length).toBe(1);
    expect(errors).toEqual([]);
  });

  test('case edit submit renders enabled event notes and submits their values', async ({ page }) => {
    const errors = await open(page, 'Send synthetic event', { showEventNotes: true, profileRoles: ['caseworker-divorce'] });
    await continueTo(page, 'Review details', 'review');
    await page.getByRole('textbox', { name: /^Final note/ }).fill('Final value retained');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/submit(?:\?|$)/);

    const eventNotes = page.locator('#fieldset-event');
    await expect(eventNotes).toBeVisible();
    const summaryLabel = page.locator('label[for="field-trigger-summary"]');
    await expect(summaryLabel).toContainText('Event summary (optional)');
    await expect(summaryLabel).toContainText('A few words describing the purpose of the event.');
    await expect(page.locator('label[for="field-trigger-description"]')).toHaveText('Event description (optional)');

    const summary = page.getByRole('textbox', { name: /Event summary/ });
    const description = page.getByRole('textbox', { name: 'Event description (optional)' });
    await expect(summary).toHaveAttribute('maxlength', '1024');
    await expect(description).toHaveAttribute('maxlength', '65536');
    await summary.fill('Renewal hearing');
    await description.fill('Review the updated evidence before the hearing.');
    await page.getByRole('button', { name: 'Send synthetic event', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().submissionCallbacks.length)).toBe(1);

    const state = await page.evaluate(() => globalThis.readWizardSubmissionState());
    expect(state.submissionCallbacks[0].event).toEqual({
      id: 'update', summary: 'Renewal hearing', description: 'Review the updated evidence before the hearing.'
    });
    expect(state.unexpectedRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  const eventNoteJourneys = [
    {
      title: 'case edit submit renders event notes only for enabled non-solicitor non-flag journeys',
      options: { showEventNotes: true, profileRoles: ['caseworker-divorce'] },
      visible: true
    },
    { title: 'case edit submit hides event notes when disabled by false', options: { showEventNotes: false }, visible: false },
    { title: 'case edit submit hides event notes when disabled by null', options: { showEventNotes: null }, visible: false },
    { title: 'case edit submit hides event notes when show_event_notes is undefined', options: { showEventNotes: undefined }, visible: false },
    { title: 'case edit submit hides event notes for a solicitor', options: { showEventNotes: true, profileRoles: ['divorce-solicitor'] }, visible: false },
    {
      title: 'case edit submit hides event notes for a case-flag submission',
      options: { showEventNotes: true, profileRoles: ['caseworker-divorce'], caseFlagSubmission: true },
      visible: false
    }
  ];

  for (const { title, options, visible } of eventNoteJourneys) {
    test(title, async ({ page }) => {
      const errors = await open(page, 'Send synthetic event', options);
      await continueTo(page, 'Review details', 'review');
      await page.getByRole('textbox', { name: /^Final note/ }).fill('Final value retained');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
        .toMatch(/\/synthetic-wizard\/submit(?:\?|$)/);

      const eventNotes = page.locator('#fieldset-event');
      if (visible) await expect(eventNotes).toBeVisible();
      else await expect(eventNotes).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test('renders the default Submit label when the event has no custom button label', async ({ page }) => {
    const errors = await open(page, null);
    await page.getByRole('radio', { name: 'No', exact: true }).check();
    await continueTo(page, 'Review details', 'review');
    await page.getByRole('textbox', { name: /^Final note/ }).fill('Final value retained');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.readWizardSubmissionState().routerUrl))
      .toMatch(/\/synthetic-wizard\/submit(?:\?|$)/);

    await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
