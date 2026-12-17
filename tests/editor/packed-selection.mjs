import assert from 'node:assert/strict';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { junitCases, verifyVitestJUnitPair } from '../../scripts/native-junit.mjs';

const core = '@hmcts/rpx-xui-core-lib';
const compareAlphabetically = (left, right) => left.localeCompare(right);

// Whole specs that run their product code through installed public entrypoints.
// The mandatory source Editor lane owns the remaining required inventory.
export const packedEditorSpecs = [
  {
    file: 'collection-composition.spec.ts',
    entries: ['case/editor-date', 'case/editor-source', 'case/notifier', 'case/read-fields', 'i18n'],
    cases: [
      'normalizes a null initial collection value to an empty collection',
      'hydrates real nested text and dynamic children into the owning form and exact serialized rows',
      'removes only the confirmed middle row while keeping surviving controls, DOM and payload values',
      'names the real remove dialog from its question and uses viewport bounded layout',
      'keeps actual child edits and control identity when the real remove dialog is cancelled',
      'adds a real child row, focuses its text input and serializes edits without changing persisted siblings',
      'respects existing persisted-row delete affordances while keeping a new row removable',
      'releases only its profile subscription on removal and remounts with the current profile',
      'keeps simple collection inputs uniquely labelled and bound to surviving payload rows after removal',
      'associates non-Text simple collection headings with their rendered Email inputs',
      'associates the collection heading with the Money input rendered inside its CVA',
      'keeps compound collection choices named by the row legend and their own option labels',
      'names collection RichTextArea textboxes from the row legend and refreshes the name and id after removal',
      'keeps segmented Date collection IDs unique across saved and newly added rows',
      'preserves a caller prefix containing a row index when the first row is removed',
      'keeps dynamic radio collection options uniquely labelled and independently bound to their row',
      'initializes a real nested Address writer inside a persisted collection row without losing its sibling'
    ].map(title => `Collection real child form contracts ${title}`)
  },
  {
    file: 'collection-public-bootstrap-probe.spec.ts',
    entries: ['case/editor-source', 'case/notifier', 'case/read-fields', 'i18n'],
    cases: ['updates actual public zoneless application DOM and serialized rows after real dialog removal without TestBed or manual ticks']
  },
  {
    file: 'read-rich-text-field-rendered-parity.spec.ts',
    entries: ['case/notifier', 'case/read-fields'],
    cases: [
      'renders supplied rich text HTML through the public read field',
      'renders indentation, nested lists and matching read typography',
      'preserves lettered, Roman and continued list numbering',
      'keeps empty paragraphs as rendered blank lines',
      'drops unsupported ordered-list styles while retaining the list content',
      'sanitizes unsafe markup and attributes while preserving safe text and emphasis',
      'registers the supplied readonly value in the form group'
    ].map(title => `Toolkit ReadRichTextArea rendered parity ${title}`)
  }
];

export function packedEditorSelection(required, packageExports) {
  const files = packedEditorSpecs.map(({ file }) => file);
  const cases = packedEditorSpecs.flatMap(spec => spec.cases);
  assert.equal(new Set(files).size, files.length, 'Duplicate packed Editor files');
  assert.equal(new Set(cases).size, cases.length, 'Duplicate packed Editor contracts');
  const sourceContracts = new Set(required);
  for (const id of cases) assert.ok(sourceContracts.has(id), `Missing required source Editor contract: ${id}`);
  const entries = new Set(packedEditorSpecs.flatMap(spec => spec.entries));
  for (const entry of entries) {
    assert.ok(typeof packageExports?.[`./${entry}`]?.default === 'string', `Missing installed public entry: ${core}/${entry}`);
  }
  return { files, cases, entries: [...entries].sort(compareAlphabetically).map(entry => `${core}/${entry}`) };
}

export function verifyPackedEditorSelection(nativeText, xml, workspaceRoot) {
  const pair = verifyVitestJUnitPair(nativeText, xml);
  const report = JSON.parse(nativeText);
  const specsByBundle = new Map(packedEditorSpecs.map(spec => [`spec-${spec.file.replace(/\.ts$/, '.js')}`, spec]));
  const expectedBundles = [...specsByBundle.keys()].sort(compareAlphabetically);
  const modules = report.modules.map(({ file }) => {
    assert.ok(isAbsolute(file), `Expected an absolute packed Editor module path: ${file}`);
    const path = relative(workspaceRoot, file);
    assert.equal(dirname(dirname(path)), join('dist', 'test-out'), `Unexpected packed Editor module path: ${file}`);
    return path;
  });
  assert.equal(new Set(modules.map(dirname)).size, 1, 'Packed Editor modules must belong to one Angular output directory');
  assert.deepEqual(modules.map(path => basename(path)).sort(compareAlphabetically), expectedBundles, 'Packed Editor modules differ from selected specs');

  const idsByJUnitName = new Map(report.tests.map(test => [[...test.ancestorTitles, test.title].join(' > '), test.fullName]));
  const casesByModule = new Map(modules.map(path => [path, []]));
  for (const item of junitCases(xml)) {
    const path = relative(workspaceRoot, resolve(workspaceRoot, item.classname));
    const caseIds = casesByModule.get(path);
    assert.ok(caseIds, `Unexpected packed Editor JUnit module: ${item.classname}`);
    caseIds.push(idsByJUnitName.get(item.name));
  }
  for (const [path, actual] of casesByModule) {
    const spec = specsByBundle.get(basename(path));
    assert.deepEqual(actual.sort(compareAlphabetically), [...spec.cases].sort(compareAlphabetically), `Packed Editor contracts differ for ${spec.file}`);
  }
  return pair;
}
