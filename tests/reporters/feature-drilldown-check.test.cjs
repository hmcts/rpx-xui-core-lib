const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertFeatureDrilldowns, verifyFeatureDrilldowns } = require('./feature-drilldown-check.cjs');

const rows = () => [['#a', '#b'], ['#c'], ['#d', '#e', '#f']].map((targets, index) => ({
  id: `feature-tests-${index}`, controls: `feature-tests-${index}`, expanded: 'false', hidden: true,
  enabled: true, summary: targets.length, expected: [...targets], targets, steps: targets.length
}));

test('every group accounts for its reported tests and step links exactly once', () => {
  assert.doesNotThrow(() => assertFeatureDrilldowns(rows(), 3, 6));
});

/** @type {Array<[string, (data: ReturnType<typeof rows>) => unknown]>} */
const invalidGroups = [
  ['missing group', data => data.pop()],
  ['empty group', data => { data[1].targets = []; data[1].steps = 0; }],
  ['missing step link in an intermediate group', data => { data[1].steps = 0; }],
  ['misallocated tests with a correct total', data => { data[1].targets.push(data[0].targets[0]); data[0].targets.splice(0, 1); }],
  ['same-count swap across groups', data => { data[0].targets[0] = '#c'; data[1].targets[0] = '#a'; }],
  ['duplicate result hiding a missing result', data => { data[0].targets[0] = '#b'; }],
  ['disabled intermediate toggle', data => { data[1].enabled = false; }],
  ['unexpectedly open intermediate group', data => { data[1].hidden = false; }],
  ['duplicate group identity', data => { data[1].id = data[0].id; }],
  ['wrong toggle target in an intermediate group', data => { data[1].controls = data[0].id; }]
];
for (const [name, change] of invalidGroups) {
  test(`rejects ${name}`, () => {
    const data = rows();
    change(data);
    assert.throws(() => assertFeatureDrilldowns(data, 3, 6));
  });
}

test('rejects an incomplete aggregate and an empty group inventory', () => {
  assert.throws(() => assertFeatureDrilldowns(rows(), 3, 7), /every rendered/);
  assert.throws(() => assertFeatureDrilldowns([], 0, 0), /feature group/);
});

test('reads all groups once and exercises representative controls with real-action APIs', async () => {
  const actions = [];
  const expanded = new Set();
  let reads = 0;
  const toggle = index => ({
    press: async key => {
      actions.push([index, key]);
      if (expanded.has(index)) expanded.delete(index);
      else expanded.add(index);
    },
    getAttribute: async name => {
      assert.equal(name, 'aria-expanded');
      return String(expanded.has(index));
    },
    click: async () => { actions.push([index, 'click']); expanded.add(index); }
  });
  const page = { locator: selector => {
    if (selector === '#odhin-feature-summary .feature-toggle') return {
      evaluateAll: async read => {
        assert.equal(typeof read, 'function');
        reads += 1;
        return { groups: rows(), detailRows: 3 };
      },
      nth: toggle,
      first: () => toggle(0)
    };
    const match = selector.match(/^#feature-tests-(\d)$/);
    assert.ok(match, `unexpected row selector ${selector}`);
    return { isVisible: async () => expanded.has(Number(match[1])) };
  } };
  await verifyFeatureDrilldowns(page, 6);
  assert.deepEqual(actions, [[2, 'Enter'], [2, 'Space'], [1, 'Enter'], [1, 'Space'], [0, 'Enter'], [0, 'Space'], [0, 'click']]);
  assert.deepEqual([...expanded], [0]);
  assert.equal(reads, 1);
});
