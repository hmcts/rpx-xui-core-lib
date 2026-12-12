const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertFeatureDrilldowns, verifyFeatureDrilldowns } = require('./feature-drilldown-check.cjs');
const rows = () => [
  { id: 'feature-tests-0', visible: true, tests: 2, steps: 2 },
  { id: 'feature-tests-1', visible: true, tests: 1, steps: 1 }
];
test('every visible group accounts for its tests and step links exactly once', () => {
  assert.doesNotThrow(() => assertFeatureDrilldowns(rows(), 2, 3));
});
/** @type {Array<[string, (data: ReturnType<typeof rows>) => unknown]>} */
const invalidGroups = [
  ['missing group', data => data.pop()],
  ['empty group', data => { data[0].tests = 0; data[0].steps = 0; }],
  ['missing step link', data => { data[0].steps = 1; }],
  ['hidden expanded group', data => { data[0].visible = false; }],
  ['duplicate group identity', data => { data[1].id = data[0].id; }]
];
for (const [name, change] of invalidGroups) test(`rejects ${name}`, () => { const data=rows(); change(data); assert.throws(() => assertFeatureDrilldowns(data,2,3)); });
test('rejects an incomplete aggregate and an empty group inventory', () => {
  assert.throws(() => assertFeatureDrilldowns(rows(),2,4), /every rendered/);
  assert.throws(() => assertFeatureDrilldowns([],0,0), /feature group/);
});
test('clicks each real toggle in order, inspects and collapses its row, then leaves the first row open', async () => {
  const clicks=[];const expanded=new Set();let counts=0;let reads=0;let inFlight=0;let maximumInFlight=0;
  const page={locator:selector=>{
    if(selector==='#odhin-feature-summary .feature-toggle')return{count:async()=>{counts++;return 2;},nth:index=>({click:async options=>{assert.equal(options,undefined);inFlight++;maximumInFlight=Math.max(maximumInFlight,inFlight);await Promise.resolve();if(expanded.has(index))expanded.delete(index);else expanded.add(index);clicks.push(index);inFlight--;}})};
    const match=selector.match(/^#feature-tests-(\d)$/);assert.ok(match,`unexpected row selector ${selector}`);const index=Number(match[1]);return{evaluate:async callback=>{assert.equal(typeof callback,'function');reads++;return {...rows()[index],visible:expanded.has(index)};}};
  }};
  await verifyFeatureDrilldowns(page,3);
  assert.deepEqual(clicks,[0,0,1,1,0]);assert.deepEqual([...expanded],[0]);assert.equal(counts,1);assert.equal(reads,2);assert.equal(maximumInFlight,1);assert.equal(inFlight,0);
});
