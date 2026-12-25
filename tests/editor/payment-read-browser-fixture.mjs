const paymentCaseReference = '1111222233334444';
const paymentGroupsPath = `/cases/${paymentCaseReference}/paymentgroups`;
const paymentOrdersPath = `/case-payment-orders?case_ids=${paymentCaseReference}`;

export const emptyPaymentGroups = { payment_groups: [] };
export const unpaidServiceRequest = {
  payment_groups: [{
    payment_group_reference: 'SR-001',
    service_request_status: 'Not paid',
    date_created: '2025-01-02T10:00:00.000Z',
    payments: [],
    remissions: [],
    fees: [{ code: 'FEE0001', calculated_amount: 125.5, amount_due: 125.5, over_payment: 0, date_created: '2025-01-02T10:00:00.000Z' }]
  }]
};

export const populatedPaymentGroups = {
  payment_groups: [{
    payment_group_reference: 'PG-001',
    fees: [],
    remissions: [],
    payments: [{
      reference: 'PAY-001', amount: 125.5, status: 'Success', method: 'card', channel: 'online',
      date_created: '2025-01-02T10:00:00.000Z', payment_allocation: []
    }]
  }]
};

export function openWaysToPay(page, baseURL, paymentGroups) {
  return openPaymentRead(page, baseURL, paymentGroups, 'ways-to-pay');
}

export function openLauncherComposition(page, baseURL) {
  return openPaymentRead(page, baseURL, emptyPaymentGroups, 'launcher-composition');
}

export function openPaymentHistory(page, baseURL, paymentGroups) {
  return openPaymentRead(page, baseURL, paymentGroups, 'payment-history');
}

export function openViewerPayment(page, baseURL) {
  return openPaymentRead(page, baseURL, emptyPaymentGroups, 'viewer-payment');
}

async function openPaymentRead(page, baseURL, paymentGroups, mode) {
  const origin = new URL(baseURL).origin;
  const unexpectedRequests = [];
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  const responses = new Map([
    [paymentGroupsPath, paymentGroups],
    [paymentOrdersPath, { content: [] }],
    [`/cases/${paymentCaseReference}`, { payments: [] }],
    [`/?ccdCaseNumber=${paymentCaseReference}`, { refund_list: [] }]
  ]);
  const resourceTypes = new Set(['document', 'script', 'stylesheet', 'image', 'font']);

  await page.addInitScript(({ hostOrigin, launcherComposition }) => {
    if (window.location.origin === hostOrigin) {
      sessionStorage.setItem('userDetails', JSON.stringify({
        roles: launcherComposition ? ['caseworker-test'] : 'caseworker',
        sub: 'caseworker@example.invalid'
      }));
    }
  }, { hostOrigin: origin, launcherComposition: mode === 'launcher-composition' });
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin && request.method() === 'GET') {
      const response = responses.get(url.pathname + url.search);
      if (response) {
        await route.fulfill({ json: response });
        return;
      }
      if (resourceTypes.has(request.resourceType())) {
        await route.continue();
        return;
      }
    }
    unexpectedRequests.push(`${request.method()} ${url.origin}${url.pathname}`);
    await route.abort();
  });

  await page.goto('/');
  await page.waitForFunction(() => typeof globalThis.mountPaymentReadHost === 'function');
  const [response, orders] = await Promise.all([
    page.waitForResponse(candidate => candidate.url() === `${origin}${paymentGroupsPath}` && candidate.ok()),
    page.waitForResponse(candidate => candidate.url() === `${origin}${paymentOrdersPath}` && candidate.ok()),
    page.evaluate(({ caseReference, mode }) => globalThis.mountPaymentReadHost(caseReference, mode), {
      caseReference: paymentCaseReference,
      mode
    })
  ]);
  await orders.finished();
  if (mode === 'ways-to-pay' || mode === 'launcher-composition') {
    await page.waitForFunction(expected => globalThis.paymentReadResponseApplied(expected), paymentGroups.payment_groups.length);
  }
  // The shared Editor TestBed is zoneless. Refresh this third-party child after its mocked HTTP state settles.
  // This covers rendered markup; a consumer bootstrap must prove automatic application change detection.
  await page.evaluate(() => globalThis.refreshPaymentReadHost());

  const host = page.getByTestId(`${mode}-contract`);
  return {
    host,
    payment: host.locator('ccpay-payment-lib'),
    response,
    unexpectedRequests,
    browserErrors
  };
}
