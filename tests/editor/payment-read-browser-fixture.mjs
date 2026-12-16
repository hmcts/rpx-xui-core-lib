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
    fees: [{ code: 'FEE0001', calculated_amount: 125.5, amount_due: 125.5, over_payment: 0 }]
  }]
};

export async function openWaysToPay(page, baseURL, paymentGroups) {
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

  await page.addInitScript((hostOrigin) => {
    if (window.location.origin === hostOrigin) {
      sessionStorage.setItem('userDetails', JSON.stringify({
        roles: 'caseworker', sub: 'caseworker@example.invalid'
      }));
    }
  }, origin);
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
  const [response, orders] = await Promise.all([
    page.waitForResponse(candidate => candidate.url() === `${origin}${paymentGroupsPath}` && candidate.ok()),
    page.waitForResponse(candidate => candidate.url() === `${origin}${paymentOrdersPath}` && candidate.ok()),
    page.evaluate(caseReference => globalThis.mountPaymentReadHost(caseReference), paymentCaseReference)
  ]);
  await orders.finished();

  return {
    payment: page.getByTestId('ways-to-pay-contract').locator('ccpay-payment-lib'),
    response,
    unexpectedRequests,
    browserErrors
  };
}
