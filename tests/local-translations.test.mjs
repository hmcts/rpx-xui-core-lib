import assert from 'node:assert/strict';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import proxy from '../apps/test-host/local-translations.mjs';

test('local translations preserve a UTF-8 phrase split between request chunks', async (t) => {
  const request = new IncomingMessage(new Socket());
  t.after(() => request.destroy());
  request.url = '/translations/cy';
  request.method = 'POST';
  const response = new ServerResponse(request);
  let responseBody = '';
  response.end = function (body) { responseBody = body; return this; };
  const body = Buffer.from(JSON.stringify({ phrases: ['café'] }));
  const split = body.indexOf(Buffer.from('é')) + 1;

  const pending = proxy['/translations'].bypass(request, response);
  request.push(body.subarray(0, split));
  // Let the handler consume the first chunk before the remaining UTF-8 byte arrives.
  await setImmediate();
  request.push(body.subarray(split));
  request.push(null);
  await pending;

  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(responseBody), { translations: { café: 'café' } });
});

test('local translations preserve mapped phrases and unknown values', async (t) => {
  const request = new IncomingMessage(new Socket());
  t.after(() => request.destroy());
  request.url = '/translations/cy';
  request.method = 'POST';
  const response = new ServerResponse(request);
  let responseBody = '';
  response.end = function (body) { responseBody = body; return this; };
  const pending = proxy['/translations'].bypass(request, response);
  request.push(JSON.stringify({ phrases: ['Saved', 'Case name', 'TODAY', 'unknown'] }));
  request.push(null);
  await pending;
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(responseBody), { translations: { Saved: 'Wedi cadw', 'Case name': 'Enw achos', TODAY: 'HEDDIW', unknown: 'unknown' } });
});

test('local intake definitions include eligible and ineligible events for the real form', async (t) => {
  const request = new IncomingMessage(new Socket());
  t.after(() => request.destroy());
  request.method = 'GET';
  request.url = '/create-case-filters-fixture/caseworkers/:uid/jurisdictions?access=create';
  const response = new ServerResponse(request);
  let body;
  response.end = function (value) { body = value; return this; };
  await proxy['/create-case-filters-fixture'].bypass(request, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.getHeader('Content-Type'), 'application/json');
  const definitions = JSON.parse(body);
  assert.deepEqual(definitions.map(({ id }) => id), ['Family', 'Tribunal']);
  const events = definitions[0].caseTypes.find(({ id }) => id === 'Applications').events;
  assert.equal(events.find(({ id }) => id === 'DeniedApplication').acls[0].create, false);
  assert.ok(events.some(({ pre_states }) => pre_states.length > 0));
  assert.ok(events.some(({ acls }) => acls.some(({ role, create }) => role === 'fixture-caseworker-create' && create)));
});

test('local intake definitions reject writes and requests outside the create fixture', async (t) => {
  for (const [method, url] of [
    ['POST', '/create-case-filters-fixture/caseworkers/:uid/jurisdictions?access=create'],
    ['GET', '/create-case-filters-fixture/caseworkers/:uid/jurisdictions?access=read'],
    ['GET', '/create-case-filters-fixture/unknown?access=create']
  ]) {
    const request = new IncomingMessage(new Socket());
    t.after(() => request.destroy());
    request.method = method;
    request.url = url;
    const response = new ServerResponse(request);
    let body;
    response.end = function (value) { body = value; return this; };
    await proxy['/create-case-filters-fixture'].bypass(request, response);
    assert.equal(response.statusCode, 404);
    assert.deepEqual(JSON.parse(body), { error: 'Unknown local intake request' });
  }
});

test('local search fixture serves read definitions and both case-type writer descriptors', async (t) => {
  for (const url of [
    '/search-filters-fixture/ccd/caseworkers/:uid/jurisdictions?access=read',
    '/search-filters-fixture/data/internal/case-types/CivilSearch/search-inputs',
    '/search-filters-fixture/data/internal/case-types/TribunalSearch/search-inputs'
  ]) {
    const request = new IncomingMessage(new Socket());
    t.after(() => request.destroy());
    request.method = 'GET';
    request.url = url;
    const response = new ServerResponse(request);
    let body;
    response.end = function (value) { body = value; return this; };
    await proxy['/search-filters-fixture'].bypass(request, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.getHeader('Content-Type'), 'application/json');
    const data = JSON.parse(body);
    if (url.includes('/jurisdictions')) {
      assert.deepEqual(data.map(({ id }) => id), ['Family', 'Tribunal']);
    } else {
      assert.deepEqual(data.searchInputs.map(({ field }) => field.field_type.type), ['FixedList', 'MultiSelectList', 'Collection']);
      assert.deepEqual(data.searchInputs[2].field.value, [{ id: 'alias-1', value: 'Original alias' }]);
    }
  }
});

test('local search fixture rejects writes and unmatched metadata or access requests', async (t) => {
  for (const [method, url] of [
    ['POST', '/search-filters-fixture/data/internal/case-types/CivilSearch/search-inputs'],
    ['GET', '/search-filters-fixture/data/internal/case-types/Unknown/search-inputs'],
    ['GET', '/search-filters-fixture/data/internal/case-types/CivilSearch/search-inputs?access=read'],
    ['GET', '/search-filters-fixture/ccd/caseworkers/:uid/jurisdictions?access=create'],
    ['GET', '/search-filters-fixture/unknown']
  ]) {
    const request = new IncomingMessage(new Socket());
    t.after(() => request.destroy());
    request.method = method;
    request.url = url;
    const response = new ServerResponse(request);
    let body;
    response.end = function (value) { body = value; return this; };
    await proxy['/search-filters-fixture'].bypass(request, response);
    assert.equal(response.statusCode, 404);
    assert.deepEqual(JSON.parse(body), { error: 'Unknown local search request' });
  }
});
