import { expect } from '@playwright/test';

export async function openCollectionPermissions(page, mode = '') {
  await page.goto(`/collection-permissions${mode ? `?collection-permissions=${mode}` : ''}`);
  await expect(page.getByRole('heading', { name: 'Collection permission test gallery', exact: true })).toBeVisible();
}

export async function collectionValues(page) {
  return JSON.parse(await page.getByTestId('collection-values').innerText());
}
