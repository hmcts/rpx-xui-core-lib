import { test, expect } from '@playwright/test';

for (const owner of ['forms', 'noforms']) {
  test(`radio controls with equal configured keys retain independent ownership ${owner}`, async ({ page }, testInfo) => {
    await page.goto(`/gov-controls?radio-owner=${owner}`);
    const firstYes = page.getByRole('radio', { name: 'First yes', exact: true });
    const firstNo = page.getByRole('radio', { name: 'First no', exact: true });
    const secondYes = page.getByRole('radio', { name: 'Second yes', exact: true });
    const secondNo = page.getByRole('radio', { name: 'Second no', exact: true });
    const name = await firstYes.getAttribute('name');
    expect(name).toBeTruthy();
    await expect(firstNo).toHaveAttribute('name', name);
    await expect(secondYes).not.toHaveAttribute('name', name);
    await expect(secondNo).toHaveAttribute('name', await secondYes.getAttribute('name'));
    await firstYes.check();
    await expect(page.getByTestId('owner-a-value')).toHaveText('yes');
    await expect(page.getByTestId('owner-b-value')).toHaveText('');
    await expect(secondYes).not.toBeChecked();
    await expect(secondNo).not.toBeChecked();
    await secondNo.check();
    await expect(page.getByTestId('owner-b-value')).toHaveText('no');
    await expect(firstYes).toBeChecked();
    await secondNo.press('ArrowLeft');
    await expect(secondYes).toBeChecked();
    await expect(secondNo).not.toBeChecked();
    await expect(page.getByTestId('owner-b-value')).toHaveText('yes');
    await expect(page.getByTestId('owner-a-value')).toHaveText('yes');
    await expect(firstYes).toBeChecked();
    await firstYes.press('ArrowRight');
    await expect(firstNo).toBeChecked();
    await expect(secondYes).toBeChecked();
    await expect(page.getByTestId('owner-a-value')).toHaveText('no');
    await expect(page.getByTestId('owner-b-value')).toHaveText('yes');
    const focusedNo = await firstNo.elementHandle();
    await expect(firstNo).toBeFocused();
    // A caller can replace a control without a user action that moves focus.
    await page.getByRole('button', { name: 'Replace first control' }).evaluate(button => { if (!(button instanceof HTMLButtonElement)) throw new Error('Expected the caller replacement button'); button.click(); });
    expect(await focusedNo.evaluate(node => node.isConnected && document.activeElement === node)).toBe(true);
    await expect(firstYes).toBeChecked();
    await expect(firstNo).not.toBeChecked();
    await expect(page.getByTestId('owner-a-value')).toHaveText('yes');
    const replacementName = await firstYes.getAttribute('name');
    expect(replacementName).not.toBe(name);
    await expect(firstNo).toHaveAttribute('name', replacementName);
    await expect(secondYes).toBeChecked();
    await page.getByRole('button', { name: 'Toggle first options' }).click();
    await expect(firstYes).toHaveCount(0);
    await page.getByRole('button', { name: 'Toggle first options' }).click();
    await expect(firstYes).toHaveAttribute('name', replacementName);
    await expect(firstYes).toBeChecked();
    await expect(page.getByTestId('owner-a-value')).toHaveText('yes');
    await expect(secondYes).toBeChecked();
    await testInfo.attach('radio-ownership', {
      body: JSON.stringify({
        owner,
        controls: await page.locator('input[type=radio]').evaluateAll(nodes => nodes.filter(node => node instanceof HTMLInputElement).map(node => ({ id: node.id, name: node.name, form: node.form?.id ?? null, checked: node.checked }))),
        models: { first: await page.getByTestId('owner-a-value').innerText(), second: await page.getByTestId('owner-b-value').innerText() }
      }),
      contentType: 'application/json'
    });
  });
}
