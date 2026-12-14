import { expect, test } from '@playwright/test';
import { collectionValues, openCollectionPermissions, showCollectionValues } from './collection-permissions-gallery.mjs';

test('collection permissions without create or delete access disable both actions', async ({ page }) => {
  await openCollectionPermissions(page);
  await showCollectionValues(page);
  const restricted = page.getByTestId('restricted-collection');

  await expect(restricted.getByRole('button', { name: 'Add new', exact: true }).first()).toBeDisabled();
  await expect(restricted.getByRole('button', { name: 'Remove Restricted names', exact: true })).toBeDisabled();
  await expect.poll(async () => JSON.parse(await page.getByTestId('restricted-value').innerText())).toEqual([
    { id: 'name-1', value: 'Alice' }
  ]);
});

test('collection permissions allow insertion independently and keep saved rows protected', async ({ page }) => {
  const consoleErrors = [];
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await openCollectionPermissions(page, 'create');
  const restricted = page.getByTestId('restricted-collection');
  const removeButtons = restricted.getByRole('button', { name: /^Remove Restricted names/ });

  await expect(restricted.getByRole('button', { name: 'Add new', exact: true }).first()).toBeEnabled();
  await expect(removeButtons).toHaveCount(1);
  await expect(removeButtons.first()).toBeDisabled();
  await restricted.getByRole('button', { name: 'Add new', exact: true }).first().click();

  await expect(removeButtons).toHaveCount(2);
  await expect(removeButtons.first()).toBeDisabled();
  await expect(removeButtons.nth(1)).toBeEnabled();
  await showCollectionValues(page);
  await expect.poll(() => collectionValues(page)).toEqual({
    safe: 'Keep this note',
    names: [{ id: 'name-1', value: 'Alice' }],
    restrictedNames: [{ id: 'name-1', value: 'Alice' }, { id: null, value: null }]
  });
  expect(consoleErrors.filter(message => message.includes('NG0100'))).toEqual([]);
});

test('collection permissions allow deletion independently and serialize the empty collection', async ({ page }) => {
  await openCollectionPermissions(page, 'delete');
  const restricted = page.getByTestId('restricted-collection');

  await expect(restricted.getByRole('button', { name: 'Add new', exact: true }).first()).toBeDisabled();
  await restricted.getByRole('button', { name: 'Remove Restricted names', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Are you sure you want to remove the item?', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await showCollectionValues(page);
  await expect(page.getByTestId('restricted-value')).toHaveText('[]');
  await expect.poll(() => collectionValues(page)).toEqual({
    safe: 'Keep this note',
    names: [{ id: 'name-1', value: 'Alice' }],
    restrictedNames: []
  });
});

test('collection editing adds and removes a draft without changing saved or restricted rows', async ({ page }) => {
  await openCollectionPermissions(page);
  const editable = page.getByTestId('editable-collection');
  const restricted = page.getByTestId('restricted-collection');

  await editable.getByRole('button', { name: 'Add new', exact: true }).first().click();
  await expect(editable.getByRole('button', { name: /^Remove Names/ })).toHaveCount(2);
  await expect(restricted.getByRole('button', { name: 'Remove Restricted names', exact: true })).toHaveCount(1);
  await showCollectionValues(page);
  await expect.poll(() => collectionValues(page)).toEqual({
    safe: 'Keep this note',
    names: [{ id: 'name-1', value: 'Alice' }, { id: null, value: null }],
    restrictedNames: [{ id: 'name-1', value: 'Alice' }]
  });

  await editable.getByRole('textbox').nth(1).fill('Bob');
  await showCollectionValues(page);
  await expect.poll(() => collectionValues(page)).toMatchObject({
    names: [{ id: 'name-1', value: 'Alice' }, { id: null, value: 'Bob' }],
    restrictedNames: [{ id: 'name-1', value: 'Alice' }]
  });
  await editable.getByRole('button', { name: 'Remove Names 2', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();

  await showCollectionValues(page);
  await expect.poll(() => collectionValues(page)).toEqual({
    safe: 'Keep this note',
    names: [{ id: 'name-1', value: 'Alice' }],
    restrictedNames: [{ id: 'name-1', value: 'Alice' }]
  });
});
