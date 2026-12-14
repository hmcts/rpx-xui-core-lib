import { expect } from '@playwright/test';

const COLLECTION_PERMISSIONS_GALLERY_READY_TIMEOUT_MS = 10_000;

export async function openCollectionPermissions(page, mode = '') {
  await page.goto(`/collection-permissions${mode ? `?collection-permissions=${mode}` : ''}`);
  await expect(page.getByRole('heading', { name: 'Collection permission test gallery', exact: true }))
    .toBeVisible({ timeout: COLLECTION_PERMISSIONS_GALLERY_READY_TIMEOUT_MS });
}

export async function showCollectionValues(page) {
  await page.getByRole('button', { name: 'Show current values', exact: true }).click();
}

export async function collectionValues(page) {
  return JSON.parse(await page.getByTestId('collection-values').innerText());
}
