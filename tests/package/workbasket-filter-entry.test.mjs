import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const entry = new URL('../../projects/core-lib/case/workbasket-filters/public-api.ts', import.meta.url);
const editorComponent = new URL('../../projects/core-lib/case/editor-source/lib/shared/components/workbasket-filters/workbasket-filters.component.ts', import.meta.url);
const editorModule = new URL('../../projects/core-lib/case/editor-source/lib/shared/components/workbasket-filters/workbasket-filters.module.ts', import.meta.url);

test('workbasket filters have a dedicated entry without editor or palette imports', async () => {
  const source = await readFile(entry, 'utf8');

  assert.match(source, /WorkbasketFiltersModule/);
  assert.doesNotMatch(source, /editor-source|PaletteModule|@hmcts\/media-viewer|ccpay-web-component|ngx-editor/);
});

test('Toolkit workbasket adapter preserves its selector and aliases the existing services', async () => {
  const component = await readFile(editorComponent, 'utf8');
  const module = await readFile(editorModule, 'utf8');

  assert.match(component, /selector:\s*'ccd-workbasket-filters'/);
  for (const [port, service] of [
    ['WORKBASKET_INPUT_SOURCE', 'WorkbasketInputFilterService'],
    ['WORKBASKET_JURISDICTION', 'JurisdictionService'],
    ['WORKBASKET_ALERTS', 'AlertService'],
    ['WORKBASKET_FILTER_STORAGE', 'WindowService']
  ]) {
    assert.match(module, new RegExp(`provide: ${port}, useExisting: ${service}`));
  }
});
