import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Injector, InjectionToken } from '@angular/core';
import { defer, of, Subject, throwError } from 'rxjs';
import {
  FindAPersonService,
  getPersonRole,
  getPersonRoleForAllocateRole,
  getPersonRoleForTaskAssignment,
  getPersonRoleForWorkAllocation,
  getRoleCategory,
  getRoleCategoryForWorkAllocation,
  getRoleCategoryTitle,
  PersonRole,
  RoleCategory,
} from '@hmcts/rpx-xui-core-lib/ui/find-person';

const asHttp = fake => /** @type {import('@angular/common/http').HttpClient} */ (/** @type {unknown} */ (fake));
const storage = getItem => ({ getItem, setItem() {}, removeItem() {}, clear() {} });

function fixture(userDetails = null) {
  const calls = [];
  const http = { post(url, body) { const response = new Subject(); calls.push({ url, body, response }); return response.asObservable(); } };
  return { service: new FindAPersonService(asHttp(http), storage(() => userDetails)), calls };
}
const options = assignedUser => ({ searchTerm: '', userRole: PersonRole.ALL, services: ['SYNTHETIC'], assignedUser });
const people = [
  { idamId: 'a', firstName: 'Alex', lastName: 'A', email: 'a@example.test', roleCategories: [] },
  { idamId: 'b', firstName: 'Blair', lastName: 'B', email: 'b@example.test', roleCategories: [] },
];

test('find-person PersonModel preserves role category titles for case-role empty states', () => {
  const categories = [
    RoleCategory.LEGAL_OPERATIONS,
    RoleCategory.CTSC,
    RoleCategory.JUDICIAL,
    RoleCategory.ADMIN,
    RoleCategory.ENFORCEMENT,
    RoleCategory.PROFESSIONAL,
    RoleCategory.CITIZEN,
    RoleCategory.ALL,
  ];

  assert.deepEqual(categories.map(getRoleCategoryTitle), [
    'legal Ops', 'CTSC', 'judicial', 'admin', 'enforcement', 'legal Ops', 'legal Ops', 'legal Ops',
  ]);
  assert.equal(getRoleCategoryTitle(/** @type {RoleCategory} */ ('UNKNOWN_CATEGORY')), 'legal Ops');
});

test('find-person PersonModel maps general person roles with the All fallback', () => {
  assert.equal(getRoleCategory(PersonRole.ALL), RoleCategory.ALL);
  assert.equal(getRoleCategory(PersonRole.LEGAL_OPERATIONS), RoleCategory.LEGAL_OPERATIONS);
  assert.equal(getRoleCategory(PersonRole.ADMIN), RoleCategory.ADMIN);
  assert.equal(getRoleCategory(PersonRole.CTSC), RoleCategory.CTSC);
  assert.equal(getRoleCategory(PersonRole.JUDICIAL), RoleCategory.ALL);
  assert.equal(getRoleCategory(PersonRole.ENFORCEMENT), RoleCategory.ENFORCEMENT);
  assert.equal(getRoleCategory(/** @type {PersonRole} */ ('Missing Role')), RoleCategory.ALL);
});

test('find-person PersonModel maps work allocation categories with the null fallback', () => {
  assert.equal(getRoleCategoryForWorkAllocation(PersonRole.JUDICIAL), RoleCategory.JUDICIAL);
  assert.equal(getRoleCategoryForWorkAllocation(PersonRole.LEGAL_OPERATIONS), RoleCategory.LEGAL_OPERATIONS);
  assert.equal(getRoleCategoryForWorkAllocation(PersonRole.ADMIN), RoleCategory.ADMIN);
  assert.equal(getRoleCategoryForWorkAllocation(PersonRole.CTSC), RoleCategory.CTSC);
  assert.equal(getRoleCategoryForWorkAllocation(PersonRole.ENFORCEMENT), RoleCategory.ENFORCEMENT);
  assert.equal(getRoleCategoryForWorkAllocation(PersonRole.ALL), null);
  assert.equal(getRoleCategoryForWorkAllocation(/** @type {PersonRole} */ ('Missing Role')), null);
});

test('find-person PersonModel resolves combined category precedence and the Legal Ops default', () => {
  assert.equal(getPersonRole(['UNKNOWN']), PersonRole.LEGAL_OPERATIONS);
  assert.equal(getPersonRole([RoleCategory.JUDICIAL]), PersonRole.LEGAL_OPERATIONS);
  assert.equal(getPersonRole([RoleCategory.PROFESSIONAL]), PersonRole.LEGAL_OPERATIONS);
  assert.equal(getPersonRole([RoleCategory.CITIZEN]), PersonRole.LEGAL_OPERATIONS);
  assert.equal(getPersonRole([]), PersonRole.LEGAL_OPERATIONS);

  const categories = [RoleCategory.ENFORCEMENT];
  assert.equal(getPersonRole(categories), PersonRole.ENFORCEMENT);
  categories.push(RoleCategory.LEGAL_OPERATIONS);
  assert.equal(getPersonRole(categories), PersonRole.LEGAL_OPERATIONS);
  categories.push(RoleCategory.CTSC);
  assert.equal(getPersonRole(categories), PersonRole.CTSC);
  categories.push(RoleCategory.ADMIN);
  assert.equal(getPersonRole(categories), PersonRole.ADMIN);
  assert.equal(getPersonRole([...categories].reverse()), PersonRole.ADMIN);
});

test('find-person PersonModel maps work allocation roles and throws the legacy invalid category error', () => {
  assert.equal(getPersonRoleForWorkAllocation(RoleCategory.LEGAL_OPERATIONS), 'Legal Ops');
  assert.equal(getPersonRoleForWorkAllocation(RoleCategory.ADMIN), 'Admin');
  assert.equal(getPersonRoleForWorkAllocation(RoleCategory.JUDICIAL), 'Judicial');
  assert.equal(getPersonRoleForWorkAllocation(RoleCategory.CTSC), 'CTSC');
  assert.equal(getPersonRoleForWorkAllocation(RoleCategory.ENFORCEMENT), 'Enforcement');
  assert.throws(() => getPersonRoleForWorkAllocation(/** @type {RoleCategory} */ ('some')), {
    name: 'Error',
    message: 'Invalid roleCategory some',
  });
});

test('find-person PersonModel maps Allocate Role categories with the null fallback', () => {
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.LEGAL_OPERATIONS), PersonRole.LEGAL_OPERATIONS);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.ADMIN), PersonRole.ADMIN);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.CTSC), PersonRole.CTSC);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.ENFORCEMENT), PersonRole.ENFORCEMENT);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.JUDICIAL), null);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.PROFESSIONAL), null);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.CITIZEN), null);
  assert.equal(getPersonRoleForAllocateRole(RoleCategory.ALL), null);
  assert.equal(getPersonRoleForAllocateRole(/** @type {RoleCategory} */ ('UNKNOWN')), null);
});

test('find-person PersonModel maps task assignment roles with the All fallback', () => {
  assert.equal(getPersonRoleForTaskAssignment(RoleCategory.JUDICIAL), PersonRole.JUDICIAL);
  assert.equal(getPersonRoleForTaskAssignment(RoleCategory.LEGAL_OPERATIONS), PersonRole.LEGAL_OPERATIONS);
  assert.equal(getPersonRoleForTaskAssignment(RoleCategory.ADMIN), PersonRole.ADMIN);
  assert.equal(getPersonRoleForTaskAssignment(RoleCategory.ENFORCEMENT), PersonRole.ENFORCEMENT);
  assert.equal(getPersonRoleForTaskAssignment(RoleCategory.CTSC), PersonRole.ALL);
  assert.equal(getPersonRoleForTaskAssignment(RoleCategory.ALL), PersonRole.ALL);
  assert.equal(getPersonRoleForTaskAssignment(/** @type {RoleCategory} */ ('UNKNOWN')), PersonRole.ALL);
  assert.equal(getPersonRoleForTaskAssignment(/** @type {RoleCategory} */ (/** @type {unknown} */ (null))), PersonRole.ALL);
});

test('find-person overlapping caseworker requests retain their own assigned-user filters', () => {
  const { service, calls } = fixture(); const received = [];
  service.findCaseworkers(options('a')).subscribe(value => received.push(value.map(person => person.id)));
  service.findCaseworkers(options('b')).subscribe(value => received.push(value.map(person => person.id)));
  assert.deepEqual(calls.map(call => call.url), ['/workallocation/caseworker/getUsersByServiceName', '/workallocation/caseworker/getUsersByServiceName']);
  assert.deepEqual(calls[0].body, { services: ['SYNTHETIC'], term: '' });
  calls[0].response.next(people); calls[1].response.next(people);
  assert.deepEqual(received, [['b'], ['a']]);
});

test('find-person preserves public mapping state and role precedence', () => {
  const { service } = fixture(); service.userId = 'b'; service.assignedUser = 'a';
  const workers = [{...people[0], roleCategories: [RoleCategory.ADMIN, RoleCategory.CTSC]}, people[1]];
  assert.deepEqual(service.mapCaseworkers(workers, RoleCategory.CTSC).map(person => [person.id, person.domain]), [['a', PersonRole.ADMIN], ['b', PersonRole.LEGAL_OPERATIONS]]);
  assert.deepEqual(service.searchInCaseworkers(workers, options('ignored')).map(person => person.id), ['b']);

  service.userId = '';
  assert.deepEqual(service.searchInCaseworkers(workers, {
    ...options([]), userRole: PersonRole.JUDICIAL,
  }).map(person => person.id), ['b']);
});

test('find-person Enforcement role filters categories and preserves source role precedence', () => {
  const { service } = fixture();
  assert.equal(PersonRole.ENFORCEMENT, 'Enforcement');
  assert.equal(RoleCategory.ENFORCEMENT, 'ENFORCEMENT');
  const workers = [
    { idamId: 'enforcement', firstName: 'Enforcement', lastName: 'Worker', email: 'enforcement@example.test', roleCategories: [RoleCategory.ENFORCEMENT] },
    { idamId: 'legal', firstName: 'Legal', lastName: 'Worker', email: 'legal@example.test', roleCategories: [RoleCategory.LEGAL_OPERATIONS] },
    { idamId: 'mixed', firstName: 'Mixed', lastName: 'Worker', email: 'mixed@example.test', roleCategories: [RoleCategory.ENFORCEMENT, RoleCategory.LEGAL_OPERATIONS] }
  ];

  const result = service.searchInCaseworkers(workers, {
    searchTerm: 'worker',
    userRole: PersonRole.ENFORCEMENT,
    services: ['SYNTHETIC']
  });

  assert.deepEqual(result.map(person => [person.id, person.domain]), [
    ['enforcement', PersonRole.ENFORCEMENT],
    ['mixed', PersonRole.LEGAL_OPERATIONS]
  ]);
});

test('find-person requests specific caseworkers and preserves role mapping and current-user retention', () => {
  const { service, calls } = fixture(JSON.stringify({ uid: '126' }));
  const workers = [
    { idamId: '123', firstName: 'Test', lastName: 'One', email: 'one@example.test', roleCategories: [RoleCategory.LEGAL_OPERATIONS] },
    { idamId: '124', firstName: 'Test', lastName: 'Two', email: 'two@example.test', roleCategories: [RoleCategory.LEGAL_OPERATIONS, RoleCategory.ADMIN] },
    { idamId: '125', firstName: 'Test', lastName: 'Three', email: 'three@example.test', roleCategories: [RoleCategory.CTSC] },
    { idamId: '126', firstName: 'Test', lastName: 'Four', email: 'four@example.test', roleCategories: [RoleCategory.ADMIN] }
  ];
  const expected = [
    { id: '123', name: 'Test One', email: 'one@example.test', domain: PersonRole.LEGAL_OPERATIONS },
    { id: '124', name: 'Test Two', email: 'two@example.test', domain: PersonRole.ADMIN },
    { id: '125', name: 'Test Three', email: 'three@example.test', domain: PersonRole.CTSC },
    { id: '126', name: 'Test Four', email: 'four@example.test', domain: PersonRole.ADMIN }
  ];
  const mappingWorkers = workers.map((worker, index) => ({
    ...worker,
    roleCategories: [index === 3 ? RoleCategory.ADMIN : RoleCategory.LEGAL_OPERATIONS]
  }));
  const mapped = expected.map((person, index) => ({
    ...person,
    domain: index === 3 ? PersonRole.ADMIN : PersonRole.LEGAL_OPERATIONS
  }));
  assert.deepEqual(service.mapCaseworkers(mappingWorkers, RoleCategory.ALL), mapped);
  assert.deepEqual(service.mapCaseworkers(mappingWorkers, RoleCategory.LEGAL_OPERATIONS), mapped.slice(0, 3));
  assert.deepEqual(service.mapCaseworkers(mappingWorkers, RoleCategory.ADMIN), mapped.slice(3));

  const request = { searchTerm: 'term', services: ['IA'], userRole: PersonRole.LEGAL_OPERATIONS };
  service.findCaseworkers(request).subscribe();
  assert.equal(calls[0].url, '/workallocation/caseworker/getUsersByServiceName');
  assert.deepEqual(calls[0].body, { services: ['IA'], term: 'term' });

  assert.deepEqual(service.searchInCaseworkers(workers, { ...request, searchTerm: 'four', userRole: PersonRole.ADMIN }), [expected[3]]);
  assert.deepEqual(service.searchInCaseworkers(workers, { ...request, searchTerm: 'test' }), [expected[0], expected[1], expected[3]]);
  assert.deepEqual(service.searchInCaseworkers(workers, { ...request, searchTerm: 'test', userRole: PersonRole.CTSC }), [expected[2], expected[3]]);
  assert.deepEqual(service.searchInCaseworkers(workers, { ...request, searchTerm: 'test', userRole: PersonRole.ADMIN }), [expected[1], expected[3]]);
});

test('find-person preserves empty results and forwards request failures', () => {
  const { service, calls } = fixture(); let result; service.findCaseworkers(options([])).subscribe(value => result = value);
  calls[0].response.next(null); assert.deepEqual(result, []);
  const error = new Error('synthetic lookup failure');
  const failed = new FindAPersonService(asHttp({ post: () => throwError(() => error) }), storage(() => null));
  let observed; failed.findCaseworkers(options([])).subscribe({ error: value => observed = value }); assert.equal(observed, error);
});

test('find-person explicit injection alias shares a service and child override stays distinct', () => {
  const token = new InjectionToken('synthetic-legacy-find-person'); const { service } = fixture();
  const parent = Injector.create({ providers: [{ provide: FindAPersonService, useValue: service }, { provide: token, useExisting: FindAPersonService }] });
  const child = Injector.create({ parent, providers: [] }); const replacement = fixture().service;
  const override = Injector.create({ parent, providers: [{ provide: token, useValue: replacement }] });
  assert.equal(child.get(token), service); assert.equal(override.get(token), replacement); assert.equal(override.get(FindAPersonService), service);
  override.destroy(); child.destroy(); parent.destroy();
});

test('find-person snapshots an assigned-user array before a judicial response', () => {
  const { service, calls } = fixture(); const assigned = ['a']; let received;
  service.find(options(assigned)).subscribe(value => received = value.map(person => person.id));
  assigned[0] = 'b'; calls[0].response.next([{id:'a'}, {id:'b'}]);
  assert.deepEqual(received, ['b']);
});

test('find-person forwards options and excludes only exact assigned judicial IDs', () => {
  const judges = [{ id: '12' }, { id: '124' }, { id: '125' }];
  const prefixOverlaps = [{ id: '123' }, { id: '124' }, { id: '125' }, { id: '126' }];
  const cases = [
    { assignedUser: '124', expected: ['12', '125'] },
    { assignedUser: ['124', '125'], expected: ['12'] },
    { assignedUser: '12', expected: ['124', '125'] },
    { assignedUser: ['12'], expected: ['124', '125'] },
    { assignedUser: '130', expected: ['12', '124', '125'] },
    { assignedUser: ['12', '130'], response: prefixOverlaps, expected: ['123', '124', '125', '126'] },
    { assignedUser: ['12', '124'], response: prefixOverlaps, expected: ['123', '125', '126'] },
    { assignedUser: '130, 131', response: prefixOverlaps, expected: ['123', '124', '125', '126'] },
  ];

  for (const { assignedUser, expected, response = judges } of cases) {
    const { service, calls } = fixture();
    const searchOptions = { ...options(assignedUser), searchTerm: 'synthetic', userRole: PersonRole.JUDICIAL, userIncluded: false };
    let result;

    service.find(searchOptions).subscribe(value => result = value.map(person => person.id));

    assert.equal(calls[0].url, '/workallocation/findPerson');
    assert.deepEqual(calls[0].body, { searchOptions });
    calls[0].response.next(response);
    assert.deepEqual(result, expected);
  }

  let session = JSON.stringify({ id: 'a' });
  const judicial = new FindAPersonService(asHttp({ post: () => of(judges) }), storage(() => session));
  const lookup = () => {
    let ids;
    judicial.findByPersonRole('ale', PersonRole.JUDICIAL, [], 'SYNTHETIC', false, '124')
      .subscribe(matches => ids = matches.map(person => person.id));
    assert.deepEqual(ids, ['12', '125']);
  };
  lookup();
  assert.equal(judicial.userId, 'a');
  session = '{';
  lookup();
  assert.equal(judicial.userId, '');
  session = JSON.stringify({ uid: 'b' });
  lookup();
  assert.equal(judicial.userId, 'b');

  const { service, calls } = fixture();
  const allDomainOptions = {
    searchTerm: 'Alex',
    userRole: PersonRole.ALL,
    services: ['IA'],
    userIncluded: false,
    assignedUser: 'demo-assigned'
  };
  service.find(allDomainOptions).subscribe();
  service.findCaseworkers(allDomainOptions).subscribe();
  assert.deepEqual(calls.map(({ url, body }) => ({ url, body })), [
    { url: '/workallocation/findPerson', body: { searchOptions: allDomainOptions } },
    { url: '/workallocation/caseworker/getUsersByServiceName', body: { services: ['IA'], term: 'Alex' } }
  ]);
});

test('find-person snapshots role, search term, current user and assigned array for each delayed response', () => {
  let currentUser = JSON.stringify({ uid: 'a' }); const calls = [];
  const service = new FindAPersonService(asHttp({ post(url, body) { const response = new Subject(); calls.push({url,body,response}); return response; } }), storage(() => currentUser));
  const request = { searchTerm: 'alex', userRole: PersonRole.ADMIN, services: ['SYNTHETIC'], assignedUser: ['b'] };
  let first; let second;
  service.findCaseworkers(request).subscribe(value => first = value.map(person => person.id));
  currentUser = JSON.stringify({ id: 'b', uid: 'ignored' });
  service.findCaseworkers(options('a')).subscribe(value => second = value.map(person => person.id));
  request.searchTerm = 'blair'; request.userRole = PersonRole.CTSC; request.assignedUser[0] = 'a';
  calls[1].response.next(people); calls[0].response.next(people);
  assert.deepEqual(first, ['a']); assert.deepEqual(second, ['b']);
  assert.equal(service.userId, 'b');
});

test('find-person grants the caseworker role exception only for the current request session', () => {
  let session = JSON.stringify({ id: 'a' });
  const workers = [
    people[0],
    { ...people[1], firstName: 'Alex' },
    { ...people[0], idamId: 'admin', roleCategories: [RoleCategory.ADMIN] },
    { ...people[0], idamId: '' },
  ];
  const service = new FindAPersonService(asHttp({ post: () => of(workers) }), storage(() => session));
  const results = [];
  const search = () => service.findByPersonRole('ale', PersonRole.ADMIN, [], 'SYNTHETIC')
    .subscribe(matches => results.push(matches.map(person => person.id)));

  search();
  session = null;
  search();
  assert.deepEqual(results, [['a', 'admin'], ['admin']]);
  assert.equal(service.userId, '');

  session = JSON.stringify({ uid: 'a' });
  search();
  session = JSON.stringify({ id: 'b', uid: 'a' });
  search();
  assert.deepEqual(results.slice(2), [['a', 'admin'], ['b', 'admin']]);
  assert.equal(service.userId, 'b');

  for (session of ['{', 'null', '{"id":"  "}', '{"id":42}', '{"uid":false}']) {
    search();
    assert.deepEqual(results.at(-1), ['admin']);
    assert.equal(service.userId, '');
  }
  session = JSON.stringify({ id: 'b' });
  search();
  assert.deepEqual(results.at(-1), ['b', 'admin']);
  assert.equal(service.userId, 'b');
});

test('find-person asynchronous mapping dispatches through public overrides', () => {
  const calls = [];
  class CustomService extends FindAPersonService {
    mapped = 0;
    searched = 0;
    mapCaseworkers(workers, role) { this.mapped++; return super.mapCaseworkers(workers, role); }
    searchInCaseworkers(workers, request) { this.searched++; return super.searchInCaseworkers(workers, request); }
  }
  const service = new CustomService(asHttp({ post() { const response = new Subject(); calls.push(response); return response; } }), storage(() => null));
  service.findCaseworkers(options([])).subscribe(); calls[0].next(people);
  assert.equal(service.searched, 1); assert.equal(service.mapped, 1);
});

test('find-person nested response restores outer context and retains public mutations', () => {
  const calls = []; const seen = []; let nested = false;
  class CustomService extends FindAPersonService {
    searchInCaseworkers(workers, request) {
      seen.push(this.assignedUser);
      if (!nested) { nested = true; calls[1].next(people); this.userId = 'mutated'; }
      return super.searchInCaseworkers(workers, request);
    }
  }
  const service = new CustomService(asHttp({ post() { const result = new Subject(); calls.push(result); return result; } }), storage(() => null));
  const results = []; service.findCaseworkers(options('a')).subscribe(value => results.push(['first', value.map(person => person.id)]));
  service.findCaseworkers(options('b')).subscribe(value => results.push(['second', value.map(person => person.id)]));
  calls[0].next(people);
  assert.deepEqual(results, [['second', ['a']], ['first', ['b']]]);
  assert.deepEqual(seen, ['b', 'b']); assert.equal(service.userId, 'mutated'); assert.equal(service.assignedUser, 'b');
  assert.deepEqual(service.searchInCaseworkers(people, options([])).map(person => person.id), ['a']);
});

test('find-person exception unwinds request context before a direct mapping call', () => {
  const calls = []; const error = new Error('synthetic mapping failure');
  class ThrowingService extends FindAPersonService {
    searchInCaseworkers(workers, request) { if (request.searchTerm === 'throw') throw error; return super.searchInCaseworkers(workers, request); }
  }
  const service = new ThrowingService(asHttp({ post() { const result = new Subject(); calls.push(result); return result; } }), storage(() => null));
  let observed; service.findCaseworkers({ ...options('a'), searchTerm: 'throw' }).subscribe({ error: value => observed = value });
  service.assignedUser = 'b'; calls[0].next(people);
  assert.equal(observed, error);
  assert.deepEqual(service.searchInCaseworkers(people, options([])).map(person => person.id), ['a']);
});

test('find-person synchronous responses leave public mapping state intact', () => {
  const service = new FindAPersonService(asHttp({ post: () => of(people) }), storage(() => null));
  let result;
  service.findCaseworkers(options('a')).subscribe(value => result = value.map(person => person.id));
  assert.deepEqual(result, ['b']);
  assert.equal(service.assignedUser, 'a');
  service.assignedUser = 'b';
  assert.deepEqual(service.searchInCaseworkers(people, options([])).map(person => person.id), ['a']);
});

test('find-person repeated cold subscriptions retain their request snapshot', () => {
  let subscriptions = 0;
  const service = new FindAPersonService(asHttp({ post: () => defer(() => { subscriptions++; return of(people); }) }), storage(() => null));
  const lookup = service.findCaseworkers(options('a'));
  service.findCaseworkers(options('b'));
  const results = [];
  lookup.subscribe(value => results.push(value.map(person => person.id)));
  lookup.subscribe(value => results.push(value.map(person => person.id)));
  assert.equal(subscriptions, 2);
  assert.deepEqual(results, [['b'], ['b']]);
  assert.equal(service.assignedUser, 'b');
});

test('find-person role lookup forwards options to both All branches and preserves result order and duplicates', t => {
  const { service, calls } = fixture();
  const judicialSearch = t.mock.method(service, 'find');
  const caseworkerSearch = t.mock.method(service, 'findCaseworkers');
  const assignedUser = ['assigned'];
  const searchOptions = { searchTerm: 'Alex', userRole: PersonRole.ALL, services: ['IA'], userIncluded: true, assignedUser };
  const judicial = { id: 'shared', name: 'Alex Judicial', email: 'judicial@example.test', domain: PersonRole.JUDICIAL };
  const worker = { idamId: 'shared', firstName: 'Alex', lastName: 'Caseworker', email: 'worker@example.test', roleCategories: [] };
  const received = [];

  service.findByPersonRole('Alex', PersonRole.ALL, [judicial], 'IA', true, assignedUser).subscribe(value => received.push(value));

  assert.deepEqual(judicialSearch.mock.calls.map(call => call.arguments), [[searchOptions]]);
  assert.deepEqual(caseworkerSearch.mock.calls.map(call => call.arguments), [[searchOptions]]);
  assert.deepEqual(calls.map(({ url, body }) => ({ url, body })), [
    { url: '/workallocation/findPerson', body: { searchOptions } },
    { url: '/workallocation/caseworker/getUsersByServiceName', body: { services: ['IA'], term: 'Alex' } }
  ]);

  calls[1].response.next([worker, { ...worker, idamId: 'assigned' }]);
  assert.deepEqual(received, []);
  calls[0].response.next([judicial, { ...judicial, id: 'assigned' }]);
  assert.deepEqual(received, [[judicial, {
    id: 'shared', name: 'Alex Caseworker', email: 'worker@example.test', domain: PersonRole.LEGAL_OPERATIONS
  }]]);
});

test('find-person role lookup sends only the selected branch and empty fallback requests nothing', t => {
  const { service, calls } = fixture();
  const judicialSearch = t.mock.method(service, 'find');
  const caseworkerSearch = t.mock.method(service, 'findCaseworkers');
  const assignedUser = ['assigned'];
  const target = { id: 'selected-extra', name: 'Alex Judicial', email: 'judicial@example.test', domain: PersonRole.JUDICIAL };
  const received = [];
  service.findByPersonRole('Alex', PersonRole.JUDICIAL, [{ ...target, id: 'selected' }], 'IA', true, assignedUser)
    .subscribe(value => received.push(value));

  assert.deepEqual(judicialSearch.mock.calls.map(call => call.arguments), [[{
    searchTerm: 'Alex', userRole: PersonRole.JUDICIAL, services: ['IA'], userIncluded: true, assignedUser
  }]]);
  assert.equal(caseworkerSearch.mock.callCount(), 0);
  assert.equal(calls.length, 1);
  calls[0].response.next([target, { ...target, id: 'selected' }, { ...target, id: 'assigned' }]);
  assert.deepEqual(received, [[target]]);

  const workerCases = [
    { role: PersonRole.CTSC, category: RoleCategory.CTSC },
    { role: PersonRole.LEGAL_OPERATIONS, category: RoleCategory.LEGAL_OPERATIONS },
    { role: PersonRole.ADMIN, category: RoleCategory.ADMIN },
    { role: PersonRole.ENFORCEMENT, category: RoleCategory.ENFORCEMENT }
  ];
  for (const { role, category } of workerCases) {
    const worker = { idamId: 'available', firstName: 'Alex', lastName: 'Worker', email: 'alex@example.test', roleCategories: [category] };
    let result;
    service.findByPersonRole('Alex', role, [], 'IA', true, assignedUser).subscribe(value => result = value);
    const request = calls.at(-1);
    assert.equal(request.url, '/workallocation/caseworker/getUsersByServiceName');
    assert.deepEqual(request.body, { services: ['IA'], term: 'Alex' });
    request.response.next([worker, { ...worker, idamId: 'assigned' }]);
    assert.deepEqual(result, [{ id: 'available', name: 'Alex Worker', email: 'alex@example.test', domain: role }]);
  }
  assert.deepEqual(caseworkerSearch.mock.calls.map(call => call.arguments), workerCases.map(({ role }) => [{
    searchTerm: 'Alex', userRole: role, services: ['IA'], userIncluded: true, assignedUser
  }]));
  assert.equal(judicialSearch.mock.callCount(), 1);
  assert.equal(calls.length, 5);

  const unknownRole = /** @type {PersonRole} */ (/** @type {unknown} */ (undefined));
  service.findByPersonRole('Alex', unknownRole, [], 'IA').subscribe(value => received.push(value));
  assert.deepEqual(received, [[target], []]);
  assert.equal(calls.length, 5);
});

test('find-person All role lookup propagates the original branch error without emitting results', () => {
  const { service, calls } = fixture();
  const received = [];
  const errors = [];
  const failure = new Error('Synthetic caseworker search failure');
  service.findByPersonRole('Alex', PersonRole.ALL, [], 'IA')
    .subscribe({ next: value => received.push(value), error: error => errors.push(error) });

  calls[0].response.next([{ id: 'judicial' }]);
  calls[1].response.error(failure);
  assert.deepEqual(received, []);
  assert.equal(errors.length, 1);
  assert.equal(errors[0], failure);
});

test('judicial search forwards its request and response', () => {
  const { service, calls } = fixture();
  let result;
  service.searchJudicial('alex', 'SYNTHETIC').subscribe(value => result = value);
  assert.equal(calls[0].url, 'api/prd/judicial/getJudicialUsersSearch');
  assert.deepEqual(calls[0].body, { searchString: 'alex', serviceCode: 'SYNTHETIC' });
  const response = [{ idamId: 'synthetic-judge', fullName: 'Synthetic Judge', emailId: 'judge@example.test', isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', knownAs: '', personalCode: 'SJ1', surname: 'Judge', title: 'Judge' }];
  calls[0].response.next(response);
  assert.equal(result, response);
});
