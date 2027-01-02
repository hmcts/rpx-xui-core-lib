import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkContracts, vitestOutcomes } from '../scripts/check-contracts.mjs';
import { assertInstalledSearchOutcomes } from './package/search-results/verify.mjs';
import { assertQualificationOutcomes } from './package/query-qualification/verify.mjs';
import { assertInstalledIntakeOutcomes } from './package/case-intake/verify.mjs';
import { makeLaneReceipt } from '../scripts/evidence-lane-receipts.mjs';
import { sourceSnapshot } from '../scripts/evidence-source-snapshot.mjs';

const contractInventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));

test('installed qualification requires both passing Chromium journeys exactly once', () => {
  const file = 'tests/package/query-qualification/browser.spec.mjs';
  const options = { id: JSON.stringify(['chromium', 'public qualification controls raise the required error and restore the stored selection']), file, passed: true };
  const markdown = { id: JSON.stringify(['chromium', 'public qualification Markdown responds to Welsh and preserves the English-only fallback']), file, passed: true };
  assertQualificationOutcomes(Object.freeze([markdown, options]));
  for (const invalid of [[options], [markdown, markdown], [options, markdown, options], [options, { ...markdown, passed: false }],
    [options, { ...markdown, id: JSON.stringify(['firefox', JSON.parse(markdown.id)[1]]) }],
    [options, { ...markdown, passed: false, retries: 1 }],
    [options, { ...markdown, file: 'tests/package/search-results/browser.spec.mjs' }]]) {
    assert.throws(() => assertQualificationOutcomes(invalid), assert.AssertionError);
  }
});

test('installed intake requires each passing Chromium case exactly once', () => {
  const titles = [
    'installed Create Case intake shows eligible events in order and resets dependent selections',
    'installed Create Case intake chooses the single eligible path and announces it before Start output',
    'installed Definitions reports a failed lookup through the host HTTP and spinner',
    'installed Definitions uses the legacy default status when an error body omits status'
  ];
  const file = 'tests/package/case-intake/browser.spec.mjs';
  const cases = titles.map(title => ({ id: JSON.stringify(['chromium', title]), file, passed: true }));
  assertInstalledIntakeOutcomes(Object.freeze([...cases].reverse()));
  const [first, ...rest] = cases;
  for (const invalid of [
    rest, [...cases, first], [rest[0], ...rest],
    [{ ...first, passed: false }, ...rest],
    [{ id: JSON.stringify(['firefox', titles[0]]), file, passed: true }, ...rest],
    [{ ...first, passed: false, retries: 1 }, ...rest],
    [{ ...first, file: 'tests/package/query-qualification/browser.spec.mjs' }, ...rest]
  ]) {
    assert.throws(() => assertInstalledIntakeOutcomes(invalid), assert.AssertionError);
  }
});

function assertPlaywrightVersionAlignment(packageJson, workflow) {
  const versions = ['@playwright/test', 'playwright', 'playwright-core'].map(name => packageJson.devDependencies[name]);
  assert.ok(versions.every(version => version === versions[0]), 'Playwright packages must use one version');
  const image = workflow.match(/image:\s*mcr\.microsoft\.com\/playwright:v([0-9.]+)-noble@sha256:([a-f0-9]{64})/);
  assert.ok(image, 'CI must pin the Playwright browser image by version and digest');
  assert.equal(image[1], versions[0], 'CI browser image and Playwright packages must use the same version');
}

test('Playwright package versions match the pinned CI browser image', () => {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assertPlaywrightVersionAlignment(packageJson, workflow);
});

test('rejects split dependency and Docker-image bumps from separate Renovate updates', () => {
  const packageJson = { devDependencies: { '@playwright/test': '1.65.1', playwright: '1.65.1', 'playwright-core': '1.65.1' } };
  const oldImage = 'image: mcr.microsoft.com/playwright:v1.65.0-noble@sha256:' + 'a'.repeat(64);
  assert.throws(() => assertPlaywrightVersionAlignment(packageJson, oldImage), /same version/);

  const mixedPackages = { devDependencies: { ...packageJson.devDependencies, playwright: '1.65.0' } };
  const newImage = 'image: mcr.microsoft.com/playwright:v1.65.1-noble@sha256:' + 'b'.repeat(64);
  assert.throws(() => assertPlaywrightVersionAlignment(mixedPackages, newImage), /one version/);
});

test('requires each editor dialog and keyboard interaction in the aggregate inventory', () => {
  assert.equal(contractInventory.editorDrivers?.report, 'test-results/editor/driver.json');
  for (const title of [
    'closes the delete-or-cancel dialog using Enter',
    'closes the delete-or-cancel dialog using Space',
    'closes the document dialog using Enter',
    'closes the document dialog using Space',
    'closes the remove dialog using Enter',
    'closes the remove dialog using Space',
    'closes the save-or-discard dialog using Enter',
    'closes the save-or-discard dialog using Space'
  ]) {
    assert.ok(contractInventory.editorDrivers.required.some(item => item.projectName === 'chromium' && item.title === title));
  }
});

const identity = { sourceSha: 'a'.repeat(40), runId: 'fixture', attempt: '1', invocationId: '12345678-1234-4123-8123-123456789abc', sourceSnapshot: 'b'.repeat(64), dirty: false };
const candidate = Buffer.from('candidate bytes');
const counterpart = Buffer.from('counterpart archive bytes');
const counterpartProfile = JSON.parse(readFileSync(new URL('./fixtures/compatibility/translation-counterpart.json', import.meta.url), 'utf8'));
const counterpartArchive = 'test-results/package-evidence/translation-counterpart/rpx-xui-translation-0.0.0-core-preview.0.tgz';
const counterpartEvidence = 'test-results/package-evidence/translation-counterpart.json';

function counterpartProof() {
  const packedFiles = Object.fromEntries(['LICENCE', 'index.d.ts', 'index.mjs', 'package.json'].map(name =>
    [`package/${name}`, counterpartProfile.files[name]]));
  return { schemaVersion: 1, repository: counterpartProfile.repository, upstreamCommit: counterpartProfile.upstreamCommit,
    profileSha256: createHash('sha256').update(JSON.stringify(counterpartProfile)).digest('hex'),
    sourceFiles: { ...counterpartProfile.files }, packedFiles, sha256: createHash('sha256').update(counterpart).digest('hex') };
}

const unitNames = [
  "case sharing requests unshare from every case when case id is omitted",
  "case sharing undoes a pending share across every case without changing unrelated user decisions",
  'rejects an empty group with the default minimum',
  'rejects unchecked controls',
  'accepts one actual true by default',
  'rejects truthy non-boolean values',
  'rejects fewer than the configured minimum',
  'accepts the exact configured minimum',
  'checkbox threshold becomes invalid when checked true is replaced by a string and recovers',
  'configured checkbox minimum remains invalid after an initial truthy string value',
  'accepts zero when zero is explicitly required',
  'rejects use on a non-group control with a clear error',
  'date validator accepts an ordinary valid calendar date',
  'date validator accepts leap day in a leap year',
  'date validator rejects a day that would roll into the next month',
  'date validator rejects a leap day in a non-leap year',
  'date validator rejects blank date parts',
  'date validator rejects non-numeric date parts',
  'date validator rejects non-decimal numeric notation',
  'date validator rejects a day outside the calendar range',
  'date validator rejects a month outside the calendar range',
  'date validator rejects missing date controls',
  'date validator rejects use on a non-group control with a clear error',
  'radio group validator reports invalid children with its legacy error key',
  'radio group validator accepts a group whose children are valid',
  'radio group validator accepts an empty group as CommonLib does',
  'radio group validator retains the legacy null result for a leaf control',
  "case sharing projects public fields and preserves legacy nested references",
  "case sharing updates current state eagerly and does not require a host echo",
  "case sharing deduplicates repeated pending recipients and requests removal for existing access",
  "case sharing unshares and cancels only the selected case",
  "selected case canCancel allows cancelling a pending share",
  "selected case canCancel allows cancelling a pending unshare",
  "case sharing removes a case only when more than one exists",
  "case sharing DI supports one instance with a synthetic alias",
  "case sharing removal emits a new array and ignores a missing case id",
  "case sharing pending additions and access use email while unshare uses user id",
  "case sharing removes a pending share by user id only for the requested case",
  "case sharing cancels pending unshare by email and emits the updated state",
  "selected case cannot remove a user with a pending unshare when removal is enabled",
  "selected case removal uses the requested case and IDAM identity and respects pending unshares",
  "selected case cancellation requires the matching IDAM user in that case pending changes",
  "storage forwards set, get, remove and clear with exact values",
  "storage propagates read failures without removing data",
  "storage supports one DI instance with a synthetic token alias",
  "task names cache is scoped by service and cache hits do not call HTTP",
  "task name malformed cache throws and storage errors propagate",
  "task HTTP failure does not write cache and work types use exact request",
  "task service DI uses the explicit shared storage instance",
  "task names accept an empty cached array without requesting HTTP",
  "task names propagate cache write errors from HTTP response",
  "task name cancellation tears down the HTTP subscription without writing",
  "task service sends and caches through the Angular HTTP testing backend",
  "checkbox validator supports FormArray selection thresholds",
  "radio validator supports FormArray validity and empty containers",
];
unitNames.push('judicial display name uses name and email when fullName is absent');
unitNames.push(
  'find-person Enforcement role filters categories and preserves source role precedence',
  'ENFORCEMENT domain forwards its role to caseworker lookup',
);
unitNames.push('terms display delegates HTML sanitization with the HTML security context');
unitNames.push('selected case stops listening to shared state when destroyed',
  'SelectedCaseListComponent stops listening to shared state when destroyed',
  'SelectedCaseConfirmComponent stops listening to shared state when destroyed',
  'selected case actions use the same state and forward emitted changes',
  'selected case shows no-user access information and hides the table for an empty shared-user list',
  'selected case shows no-user access information but keeps the table when all users are pending unshare',
  'selected case shows has-access information and the table when a shared user remains',
  'list forwards selection and confirmation displays pending changes only',
  'ShareCaseComponent releases the host state subscription',
  'ShareCaseConfirmComponent releases the host state subscription',
  'continue validation reads current state without keeping subscriptions',
  'continue is blocked when every case has zero remaining assignees',
  'case deselection clears validation and emits the removed case while retaining the others',
  'assigned users include current and pending users once per IDAM identity',
  'initial assigned users include cases with current shares and ignore pending-only cases',
  'adding a user refreshes assigned-user choices from the synchronized cases',
  'removing a user without a selection does not request or emit a state change',
  'user selection stops emitting when the component is destroyed',
  'sharing supplies a label when the consumer does not provide one',
  'user lookup tolerates a user list that has not loaded yet',
  'user lookup refreshes the current query when users arrive');
unitNames.push('user details checks roles safely for absent and present users', 'user details emits the original user for suspend and reinvite actions');
unitNames.push('user list retains the legacy 50-item page and emits the selected user', 'user list updates the current page and emits the requested page');
unitNames.push('CCD pagination preserves its Toolkit input defaults', 'CCD pagination coerces false string inputs to false');
unitNames.push('generic pagination retains the null payload on both public outputs', 'user-list and standalone HMCTS pagination share one component identity and preserve exact outputs', 'both pagination entries allow a caller to distinguish navigation landmarks');
unitNames.push('postcode parser preserves RD06 address line placement and country metadata', 'postcode parser removes absent fields and shifts formatted lines upward', 'postcode formatter preserves the existing first-line priority and capitalization', 'postcode parser ignores null and missing source fields without leaking sentinel text', 'address service preserves the external postcode endpoint and formats returned models', 'address service returns an empty list without a request for an empty postcode', 'address service propagates postcode lookup failures', 'address service drops results without a DPA record and handles a missing result list', 'address models and address option labels keep the CommonLib public field contract', 'address option keeps the supplied default row label without inventing an address value', 'address component rejects a blank postcode and emits the CommonLib lookup outputs', 'address component retains manual and international selection events', 'address UI and lookup entries share the same public service and model constructors');
unitNames.push('invitation form defaults missing errors and emits a submit event', 'invitation permissions retain legacy default flags');
unitNames.push(
  'case list retains its public table configuration and date formatting contract',
  'case sharing preserves the pinned Toolkit availability contract',


  'an empty case list is not reported as fully selected',
  'an undefined cases input is normalized before selection and rendering',
  'case list emits the requested current page',
  'browser service classifies legacy browser user-agent strings',
);
const addedLaneNames = {
  "refDataUnit": [
    "reference data preserves GET endpoints, populated responses and encoded service-code parameters",
    "reference data shares duplicate codes, retains input order and reuses successful cache",
    "reference data location cache resets for a new service instance",
    "reference data caches a failed-code fallback and keeps successful locations when another code returns 4xx",
    "reference data service-code errors cache the empty fallback for the service instance",
    "reference data direct region stream propagates errors and retries on a later subscription",
    "reference data empty service codes emit an empty list without a request",
    "reference data shared request survives one consumer cancellation and populates the cache",
    "both reference data token alias directions share one service across injector boundaries",
    "reference data shares one in-flight HTTP request across concurrent consumers",
    "CommonLib locations stream returns the fetched location records",
    "CommonLib RefData regions stream forwards the supplied region records",
    "CommonLib RefData services stream forwards the supplied service records"
  ],
  "locationUnit": [
    "locations POST retains caller URL, request body and response ordering",
    "locations GET preserves source query interpolation and response",
    "locations HTTP errors reach the subscriber without a fallback",
    "locations request cancellation aborts the Angular test request",
    "location booking enum retains source values",
    "locations GET retains raw query metacharacters from the caller",
    "locations GET errors propagate and POST cancellation aborts the request"
  ],
  "windowUnit": [
    "window provider retains the source ReferenceError when no browser window exists",
    "window provider returns the exact browser global rather than a copy",
    "both alias directions share one supplied window across root and child injectors",
    "a child injector override intentionally shadows the parent window token",
    "WindowService.clearLocalStorage clears local storage without clearing session storage"
  ],
  "cookieUnit": [
    "cookie setter preserves legacy expiry and SameSite formatting",
    "cookie reads preserve exact-name, missing-key and equals-sign behavior",
    "cookie deletion preserves provided path and domain and the legacy prefix match",
    "cookie service injects the provided document and supports explicit token aliasing"
  ],
  "cookieBannerUnit": [
    "cookie banner shows the consent prompt and reports rejection when no consent exists",
    "cookie banner hides the prompt and reports accepted consent from the stored value",
    "accepting consent stores true for one year, reports acceptance and reloads the page",
    "rejecting consent stores false, reports rejection and reloads the page",
    "stored acceptance does not enable Dynatrace unless the host opts in",
    "cookie banner remains safe without a browser window during server rendering"
  ],
  "featureToggleUnit": [
    "unconfigured feature service fails explicitly for all operations",
    "both alias directions use one provided feature service across parent and unshadowed child",
    "child provider shadowing creates a distinct feature service",
    "directive subscribes to the supplied feature and keeps initially disabled content out of the view",
    "directive creates and clears its embedded view as the feature changes",
    "directive keeps one embedded view for repeated enabled emissions",
    "directive renders one view for synchronous enabled state and releases the subscription on host destruction",
    "directive retires every previous subscription during rapid feature changes",
    "directive ignores previous feature emissions after rebinding and releases subscriptions",
    "directive releases the previous feature and clears its view if the next provider throws",
    "directive does not retain previous content when the new observable errors",
    "directive clears enabled content if the active feature stream later errors",
    "directive retains only the reentrant replacement subscription",
    "directive stops a synchronous source when destroyed during rendering",
    "directive ignores assignments after destruction and a reentrant provider switch",
    "directive does not overwrite a replacement created by previous-source teardown",
    "directive does not resubscribe when teardown reenters during destruction",
    "feature-toggle guard waits for every flag and supplies true as each default",
    "feature-toggle guard redirects when any required flag is disabled",
    "an explicit enabled expectation allows an enabled flag and parses the redirect for a disabled flag",
    "literal false inverts the all-enabled rule; other values keep the default rule",
    "feature-toggle guard propagates provider errors",
    "feature-toggle guard preserves missing and empty route metadata behavior"
  ],
  "roleUnit": [
    "Toolkit role API values are exported from the public notifier entry",
    "role state stores assigned roles and exposes them through the observable",
    "role state suppresses its initial null and emits each assigned array without copying",
    "both bridge directions reuse the chosen state in root and unshadowed child injectors",
    "a child role provider intentionally shadows root state and must be accounted for during cutover",
    "role matching preserves source ALL, ANY and default regex behavior",
    "role matching preserves invalid regex and short-circuit behavior",
    "role guard waits for role state before allowing a matching route",
    "role guard preserves the legacy creation, literal matching and denial contracts",
    "role guard preserves ALL and default ANY matching and redirects denied routes",
    "role guard reuses the RoleMatching enum exported by role-state"
  ]
};
unitNames.push("date input reports mandatory and partial values through the legacy validator", "date input write and callback preserve the legacy padded value", "date input retains legacy touched callback and destruction behavior");
unitNames.push('date revalidates on month and year changes and stops after destruction');
unitNames.push('date preserves legacy required and optional empty-value validation');
unitNames.push(
  'GovUkDate revalidates leap days across alternating year and month edits',
  'GovUkDate validates complete entry and keeps partial required dates invalid',
  'GovUkDate revalidates values seeded before initialization after sibling edits',
  'GovUkDate direct day corrections revalidate without sibling edits',
  'GovUkDate optional fields regain validity after clearing day, month and year',
  'GovUkDate month edits emit parent status and value changes without day value events',
  'GovUkDate month onlySelf edits remain local until the parent is updated',
  'GovUkDate year onlySelf edits remain local until the parent is updated'
);
unitNames.push(
  'safeJsonParse preserves valid JSON values including primitives',
  'safeJsonParse returns the supplied fallback for missing and invalid input',
  'safeJsonParse logs a safe error name without the malformed input',
);
unitNames.push('Google Analytics shim queues Arguments objects for initialization, events and navigation');

const nodeNames = [
  'Node authentication and session constants retain the legacy values',
  'Node security policy retains required directives and requires nonces for analytics scripts',
  "getUserSessionTimeout matches configuration order and sorts roles in place",
  "getUserSessionTimeout returns the same mutable fallback for unmatched and empty roles",
  "getUserSessionTimeout throws for an invalid pattern only when there are roles to examine",
  "getUserSessionTimeout throws on missing roles or configuration",
  "hasKey includes inherited keys and rejects absent keys",
  "sortArray returns the same array sorted in place",

  'arrayPatternMatch() matches ["pui-organisation-manager", "pui-user-manager", "pui-finance-manager"] to user-manager expecting true',
  'arrayPatternMatch() matches ["pui-organisation-manager", "pui-user-manager", "pui-finance-manager"] to . expecting true',
  'arrayPatternMatch() matches ["pui-organisation-manager", "pui-user-manager", "pui-finance-manager"] to dwp expecting false',
  'isRoleMatch() matches pui-case-manager to case-',
  'isRoleMatch() matches pui-case-manager to pui',
  'isRoleMatch() matches pui-case-manager to dwp-',
  'isRoleMatch() matches pui to .',
  'empty roles do not match, including an invalid unused pattern',
  'invalid patterns throw SyntaxError for a string or nonempty roles',
];
const i18nNames = [
  "replacePlaceholders preserves an exactly spaced source phrase when the replacement map is empty",
  "RpxTranslatePipe transform shows asynchronous updates and releases the previous input stream",
  "RpxTranslatePipe transform switches replacement arguments and gives replacements precedence over Yes/No",
  "RpxTranslatePipe transform switches from Yes to No and releases the active stream on destruction",
  "RpxTranslationService public API composition translates alphabetic replacement labels as well as static fragments",
  "replacePlaceholders handles literal metacharacter keys, repeated values and empty literals",
  "RpxTranslatePipe transform passes explicit literal replacements to the service",
  "translation real cache recovery keeps literal values out of requests and real IndexedDB across language changes",
  "translation real cache recovery persists a source fallback by default and reuses it in a fresh service after failure",
  "translation real cache recovery persists a test-mode fallback by default and reuses it in a fresh service after failure",
  "translation real cache recovery allows a source fallback after a transient service failure without caching it, then retries when caching is disabled",
  "RpxTranslationService public API composition keeps explicit literal replacements out of translation requests",
  "matchCase should return the second string with the same case as the first string if the first character is uppercase",
  "matchCase should return the second string in lowercase if the first character is lowercase",
  "matchCase should return the second string as is if either string is empty",
  "replacePlaceholders should replace placeholders with the correct values - example 1",
  "replacePlaceholders should replace placeholders with the correct values - example 2",
  "replacePlaceholders should replace placeholders with the correct values - example 3",
  "RpxTranslatePipe create an instance",
  "RpxTranslatePipe transform should return null when called with null or undefined",
  "RpxTranslatePipe transform should return the same string when called with a string",
  "RpxTranslatePipe transform should call getTranslation with the string argument when no replacements or yesOrNo are provided",
  "RpxTranslatePipe transform should call getTranslationWithReplacements with the string and replacements arguments when replacements are provided",
  "RpxTranslatePipe transform should call getYesTranslationReplacement with the string and yesOrNo argument when yesOrNo is \"yes\"",
  "RpxTranslatePipe transform should call getNoTranslationReplacement with the string and yesOrNo argument when yesOrNo is \"no\"",
  "RpxTranslationService should be created",
  "RpxTranslationService should return the default language en as a string",
  "RpxTranslationService should normalise repeated spacing before translating a phrase",
  "RpxTranslationService should normalise multiple spacing runs before translating a phrase",
  "RpxTranslationService should preserve markdown line breaks while normalising horizontal spacing",
  "RpxTranslationService should request the normalised phrase when loading a phrase with multiple spaces",
  "RpxTranslationService returns English without loading a translation",
  "RpxTranslationService shouldTranslate should return false for phrases without alphabetic characters",
  "RpxTranslationService shouldTranslate should return true for phrases with alphabetic characters",
  "RpxTranslationService shouldTranslate should return false for phrases containing [Translation in progress]",
  "RpxTranslationService shouldTranslate should return true for phrases not containing [Translation in progress]",
  "RpxTranslationService shouldTranslate should return false for placeholder-only phrases",
  "RpxTranslationService shouldTranslate should return true for phrases containing placeholders with other text",
  "RpxTranslationService shouldTranslate should return false for null or undefined phrases",
  "RpxTranslationService Null/Undefined handling should handle null phrase in normalisePhraseSpacing",
  "RpxTranslationService Null/Undefined handling should handle undefined phrase in normalisePhraseSpacing",
  "RpxTranslationService Null/Undefined handling should handle empty string in normalisePhraseSpacing",
  "RpxTranslationService Null/Undefined handling should handle null phrase in getTranslation$",
  "RpxTranslationService Null/Undefined handling should handle undefined phrase in getTranslation$",
  "RpxTranslationService Null/Undefined handling should safely get persisted language when cookie not set",
  "RpxTranslationService Null/Undefined handling should safely get persisted language when cookie is set",
  "RpxTranslationService Null/Undefined handling restores the language from the first matching cookie when duplicates are present",
  "RpxTranslationService Null/Undefined handling should handle normalisePhraseSpacing with multiple spaces and null/undefined",
  "RpxTranslationService Null/Undefined handling should handle shouldTranslate with various null/undefined edge cases",
  "RpxTranslationService Null/Undefined handling rejects null Yes/No input with the source TypeError contract",
  "RpxTranslationService Null/Undefined handling should handle getTranslationWithReplacements$ with empty replacements",
  "RpxTranslationService Null/Undefined handling returns the exact source for an empty replacement map without whitespace",
  "canonical translation provider scope forChild inherits the root service and configuration identities",
  "canonical translation provider scope a child injector can override configuration without replacing the root service",
  "canonical translation provider scope renders the real public pipe through the root module",
  "RpxTranslationService language changes retires a pending cache lookup on English selection and can reuse Welsh cache later",
  "RpxTranslationService language changes caches a late Welsh response without overwriting English",
  "RpxTranslationService language changes does not replace English with a stale failed-request fallback",
  "RpxTranslationService language changes returns English for phrases matching inherited Object property names",
  "RpxTranslationService public API composition translates only static fragments and preserves repeated numeric replacements and spacing",
  "RpxTranslationService public API composition selects Yes/No metadata and matches each input’s initial letter case from one request",
  "RpxTranslationService public API composition restores original Yes/No inputs after a successful response without answer metadata",
  "RpxTranslationService request lifecycle batches distinct phrases and deduplicates repeated subscriptions and normalized aliases",
  "RpxTranslationService request lifecycle uses source fallback in production mode and allows a subsequent phrase to translate",
  "RpxTranslationService overlapping batches keeps a queued second batch after an in-flight success",
  "RpxTranslationService overlapping batches keeps a queued second batch after an in-flight failure",
  "RpxTranslationService overlapping batches keeps dispatched batches independent when the second finishes before the first success",
  "RpxTranslationService overlapping batches keeps dispatched batches independent when the second finishes before the first failure",
  "RpxTranslationService phrase dictionary keys keeps hasOwnProperty and subsequent phrases working across a language change and HTTP success",
  "RpxTranslationService phrase dictionary keys keeps hasOwnProperty and subsequent phrases working across a language change and HTTP failure",
  "RpxTranslationService phrase dictionary keys keeps __proto__ and subsequent phrases working across a language change and HTTP success",
  "RpxTranslationService phrase dictionary keys keeps __proto__ and subsequent phrases working across a language change and HTTP failure",
  "translation provider lifecycle does not dispatch a pending batch after its owner is destroyed",
  "translation provider lifecycle cancels an in-flight request when its owner is destroyed",
  "translation provider lifecycle cancels all overlapping requests when their owner is destroyed",
  "translation provider lifecycle ignores a cache lookup that finishes after its owner is destroyed",
  "translation provider lifecycle keeps the root service active when a forChild injector is destroyed",
  "translation provider lifecycle handles a synchronously completed HTTP success",
  "translation provider lifecycle handles a synchronously completed HTTP failure",
  "translation provider lifecycle stops response processing if a subscriber destroys the owner",
  "translation provider lifecycle stops cache-miss processing if a subscriber destroys the owner",
  "translation provider lifecycle stops a language change when its subscriber destroys the owner",
  "translation provider lifecycle stops observing cached translations when its owner is destroyed",
  "translation boundary validation accepts only supported persisted and assigned languages",
  "translation boundary validation falls back for malformed response values without caching them and retains valid siblings",
  "translation boundary validation treats rejected cache reads as misses and preserves output when writes reject",
  "translation boundary validation rejects malformed cached values and tolerates deletion failure",
  "translation boundary validation falls back for malformed payloads and metadata, and accepts an empty translation",
  "translation boundary validation uses valid cached empty strings and metadata without HTTP",
  "translation boundary validation tolerates an expired cache deletion failure",
  "translation boundary validation uses own response keys for normalized phrases with inherited property names",
  "translation boundary validation uses the configured test-mode fallback without caching a malformed response",
  "RpxTranslationService Null/Undefined handling rejects undefined Yes/No input consistently with the source implementation",
  "translation real cache recovery recovers from a rejected invalid deletion with real IndexedDB and a fresh service",
  "translation real cache recovery recovers from a rejected expired deletion with real IndexedDB and a fresh service",
  "translation real cache recovery keeps a malformed response fallback stable then recovers after a language cycle",
  "replacePlaceholders preserves the whole phrase when the replacement map is empty",
  "replacePlaceholders matches translatable placeholder keys literally",
  "replacePlaceholders treats replacement values as literal text without recursive substitution",
  "RpxTranslatePipe transform keeps one stream across equivalent render arguments and observes in-place changes",
  "RpxTranslatePipe transform releases the previous phrase when its rendered value becomes blank",
  "translation boundary validation restores the language preference from the session cookie",
  "translation boundary validation writes a session preference without explicit path or persistence attributes",
  "translation real cache recovery does not write already-expired cache rows for validity {}",
  "translation real cache recovery does not write already-expired cache rows for validity {\"days\":0}",
  "translation real cache recovery does not write already-expired cache rows for validity {\"days\":-1}",
  "translation real cache recovery retries a failed phrase in the same service after a bounded cooldown",
  "RpxTranslationService Null/Undefined handling emits an empty translation for an empty replacement phrase",
  "translation provider lifecycle releases a phrase cache observer only when its final subscriber leaves",
  "translation provider lifecycle does not retain cache observers for values that cannot be translated",
  "translation provider lifecycle does not enqueue a phrase whose subscriber leaves during its cache-miss notification",
  "translation provider lifecycle does not recreate a phrase unsubscribed by a sibling during a language change",
  "canonical translation provider scope forChild retains the root HttpClient identity",
  "canonical translation provider scope applies the host HTTP interceptor to a Welsh request from a child translation module",
  "translation real cache recovery purges persisted translations and cancels active writes before a new session",
  "translation real cache recovery does not restore old cache rows when a subscriber purges during response delivery",
  "translation real cache recovery rejects a failed storage purge instead of claiming that the cache was cleared",
  "translation real cache recovery removes expired rows on database reopen even when their phrases are never requested",
  "translation boundary validation uses the test-mode fallback on HTTP 503 without caching it",
  "RpxTranslationService public API composition omits whitespace-only replacement values from the composed translation",
  "RpxTranslationService public API composition preserves adjacent repeated replacements in their original order",
  "RpxTranslationService request lifecycle shares an already-dispatched request with a late exact-phrase subscriber",
];
i18nNames.push(
  "splitPhraseIntoComponents boundaries has no components for empty or whitespace-only input",
  "splitPhraseIntoComponents boundaries trims replacement values and preserves punctuation and separator components",
  "splitPhraseIntoComponents boundaries preserves an unknown placeholder as source text",
  "splitPhraseIntoComponents boundaries omits empty and whitespace-only replacement values",
  "splitPhraseIntoComponents boundaries keeps adjacent and repeated replacement components in source order",
  "replacePlaceholders replaces repeated known placeholders and preserves unknown placeholders",
  "RpxTranslationService request lifecycle caches the source fallback after an HTTP failure by default"
);
const i18nJourneys = [
  "contact links are keyboard reachable and remain accessible through data changes",
  "case reference formatting preserves links and handles drafts",
  "contact details show optional fields and translate labels",
  "contact details translate text values and preserve phone, email, and contact destinations",
  "spinner displays default, updated and translated text",
  "spinner start and stop controls track the mounted component state",
  "spinner stays visible until the last registered loading operation finishes",
  "a late Welsh response preserves English and is reused after switching back",
  "an explicit cache opt-out keeps a delayed failure uncached and permits a later retry",
  "legacy cache mode reuses a delayed Welsh HTTP failure fallback without another POST",
  "defaults to English and switches to Welsh with one translation request",
  "locale switches reuse persisted translations across English and page reloads",
  "a translation HTTP failure caches the source fallback by default",
  "a malformed Welsh response falls back without caching and retries successfully",
  "local gallery translates through its own synthetic service",
  "local gallery demonstrates a synthetic service failure",
  "local translation endpoint validates requests",
  "switches English and Welsh with the keyboard after replacing the language control",
  "has no Axe violations in English and translated Welsh states",
  "uses the test-mode fallback after HTTP 500 and persists the Welsh preference without caching the fallback",
  "refreshes a Welsh cache entry written by Core when it has expired",
  "restores the Welsh preference from a cookie and fetches when IndexedDB is empty",
  "keeps English after a delayed HTTP 500 and caches the failed Welsh fallback by default"
];
const dueDateJourneys = [
  'due-date displays urgency, date and accessible labels at cutoff boundaries',
  'due-date updates urgency when thresholds change and high urgency wins',
  'due-date translates visible and accessible labels',
];
const accessibilityJourneys = [
  'accessibility statement selects the application context and exposes service links',
  'accessibility statement translates its visible heading',
];
const sessionDialogJourneys = [
  'session dialog remains visible when a long page is scrolled',
  'session dialog keeps tall content reachable',
  'session dialog with a large top offset remains usable in a short viewport',
  'session dialog displays projected content and preserves close output',
  'session dialog translates the sign-out message',
  'session dialog passes serious accessibility checks',
  'session dialog is modal and keeps keyboard focus away from background',
  'session dialog preserves the legacy viewport layout while using native modality',
  'destroying the dialog after its opener is removed does not restore focus to a detached node',
  'nested modal restoration returns focus to its own opener',

];
const primitiveJourneys = [
  "banner renders and removes the configured success message and icon",
  "form label associates the field and retains optional heading variants",
  "heading label and banner use translated messages",
  "primitives pass scoped serious accessibility checks",
  "non-heading label preserves supplied text when language changes",
];
const addedBrowserJourneys = [
  "selecting the first user navigates to and renders that user’s details",
  "selecting the fifty-first user navigates to and renders that user’s details",
  "user details route restores the selected record on direct entry",
  "changing the details route to an unknown user clears the previous record",
  "query qualification requires a choice and renders the selected detail",
  "query qualification renders Welsh content and falls back to English",
  "query qualification back navigation restores the saved selection",
  "sharing can remove one assignee when another remains assigned",
  "sharing cancellation returns to the case list without losing a pending addition",
  "CommonLib cookie, loading and case sharing preserve transitions on one page",
  "cookie service writes a strict cookie with the current default path and expiry",
  "cookie deletion requires the matching real browser path and domain",
  "cookie reads and prefix deletion preserve the legacy boundaries in a browser",
  "radio replacement preserves sibling request values in the parent form",
  "combined notes checkbox and radio edits preserve the full parent form value",
  "window provider injects the real browser global without copying it",
  "session storage isolates tabs, persists across reload, supports remove-after-read, and clears synthetic state",
  "feature directive shows at most one view and removes it when disabled",
  "feature directive retains view state on repeated enable and recreates the view after disable",
  "feature directive switches subscriptions and clears stale content while waiting",
  "feature directive unsubscribes on removal and subscribes again on remount",
  "feature guard allows a web route and redirects it when its flag is disabled",
  "registration routes follow reciprocal feature expectations without a redirect loop",
  "role guard waits for initialized roles and redirects routes without a match",
  "role guard ALL mode requires every configured role",
  "case list without selection renders its configured rows and no selection controls",
  "empty search preserves typed text and shows parent validation without selecting a person",
  "FindPerson empty results recover to a new selection",
  "FindPerson HTTP 500 replaces stale results with the empty contract",
  "FindAPersonService excludes the assigned caseworker from the HTTP results",
  "FindAPersonService exposes a caseworker network failure after a successful search",
  "FindPerson waits for both all-role lookups before showing judicial-first results",
  "SearchJudicials selects the visible result with a pointer action and records the exact model",
  "disabled text input can be re-enabled and edited without losing the supplied-error edit",
  "CaseField address lookup routes a postcode 503 through the Core service and renders the no-address option with a null model",
  "advanced filter grouped skills include every selected service",
  "advanced filter person mode and role changes clear the selected person",
  "advanced filter service changes restore defaults and clear dependent person state"
];
const locationTransportJourneys = [
  'LocationService sends the location search GET and exposes the returned location',
  'LocationService exposes a location search GET 502 and clears stale results',
];
addedBrowserJourneys.push(...locationTransportJourneys);
const browserFixtureFiles = Object.fromEntries([
  ['CommonLib validator edge states render calendar radio and checkbox transitions', 'tests/browser/validation/validation.spec.mjs'],
  ...[
    'empty search preserves typed text and shows parent validation without selecting a person',
    'FindPerson empty results recover to a new selection',
    'FindPerson HTTP 500 replaces stale results with the empty contract',
    'FindAPersonService excludes the assigned caseworker from the HTTP results',
    'FindAPersonService exposes a caseworker network failure after a successful search',
    'FindPerson waits for both all-role lookups before showing judicial-first results',
  ].map(title => [title, 'tests/browser/find-person/person.spec.mjs']),
  ['disabled text input can be re-enabled and edited without losing the supplied-error edit', 'tests/browser/form-controls/form-controls.spec.mjs'],
  ['CaseField address lookup routes a postcode 503 through the Core service and renders the no-address option with a null model', 'tests/browser/reference-writers/reference-writers.spec.mjs'],
  ...locationTransportJourneys.map(title => [title, 'tests/browser/search-location/search-location.spec.mjs']),
  ['refreshes a Welsh cache entry written by Core when it has expired', 'tests/browser/i18n/parity.spec.mjs'],
  ['SearchJudicials selects the visible result with a pointer action and records the exact model', 'tests/browser/hearing-lookups/hearing-lookups.spec.mjs'],
  ['radio replacement preserves sibling request values in the parent form', 'tests/browser/gov-controls/additional-coverage.spec.mjs'],
  ['combined notes checkbox and radio edits preserve the full parent form value', 'tests/browser/gov-controls/additional-coverage.spec.mjs'],
]);
addedBrowserJourneys.push(
  'reference data renders the intercepted region, service and location responses',
  'malformed 4xx reference-data payloads render an explicit error state',
  'reference data location cache is reused and resets after page reload',
  'reference data location cache coalesces concurrent rendered requests',
  'reference data location fallback renders successful results when another service code returns 4xx',
);
addedBrowserJourneys.push(
  'typed dynamic choices bind source options and preserve selected option objects',
  'typed Postcode control binds its entered value to the owning form',
  'typed mandatory dynamic dropdown stays invalid at its placeholder and recovers after selection',
  'typed dynamic multi-select restores formatted option data and edits full values',
  'typed dynamic multi-select preserves explicit selected values over formatted data',
);
addedBrowserJourneys.push(
  'cookie consent banner has a translated accessible name and a working details link',
  'cookie details route loads directly in the cookie banner gallery',
  'accepting analytics consent stores it for a year and enables opted-in Dynatrace after consent',
  'rejecting analytics consent persists false and does not enable Dynatrace',
);
addedBrowserJourneys.push(
  'Toolkit editor tabs select the route fragment and keep tab and panel state aligned',
  'Toolkit editor tabs default to the first panel for absent and invalid fragments',
  'Toolkit editor tabs expose accessible semantics and support keyboard navigation',
  'Toolkit body entry renders its projected content',
  'Toolkit Header entry renders solicitor branding and projected navigation accessibly',
  'Toolkit Header entry preserves case-worker title and clears profile state before sign-out output',
  'Toolkit footer renders solicitor content, projected links and the content information landmark',
  'Toolkit footer renders case-worker contact values and projected links',
  'Toolkit callback error shows warning styling through the alert service and clears',
  'Toolkit alert entry renders its configured state and notification banner emits its link action',
  'Toolkit shell entries have no serious automated accessibility violations',
);
const cacheJourneys = [
  "baseline: legacy to core preserves valid cached translation",
  "baseline: core to legacy preserves valid cached translation",
  "baseline: core replaces an expired cache row written by published legacy",
  "aligned: legacy to core preserves valid cached translation",
  "aligned: core to legacy preserves valid cached translation",
  "aligned: core replaces an expired cache row written by published legacy",
  "direct: baseline core to aligned core preserves valid cached translation",
  "direct: aligned core to baseline core preserves valid cached translation",
  "installed core keeps literal values out of requests and IndexedDB after reload"
];
const journey = 'keyboard checkbox toggles update real FormGroup validity and submitted errors';
const validationJourneys = [
  'CommonLib validator edge states render calendar radio and checkbox transitions',
  'validation keyboard traversal toggles roles and submits with Enter and Space',
  'validation initial exposes accessible roles and passes axe',
  'validation invalid-submit exposes accessible roles and passes axe',
  'validation valid exposes accessible roles and passes axe',
  'validation axe detects the label rule when a checkbox label is removed',
  'validator states retain semantic headings and keyboard-accessible transitions',
];
addedBrowserJourneys.push('nested checkbox validator updates the diagnostic parent form validity and submitted errors');
addedBrowserJourneys.push(
  "Core field writers bind mandatory Toolkit control values and keep optional and read-only states distinct",
  "Core required writer controls show field errors when cleared and recover after correction",
  "Core MoneyGBP writer rejects malformed and empty mandatory amounts then accepts valid pence",
  "Core mandatory Yes or no field remains invalid until a choice is selected",
  "Core mandatory Fixed list field remains invalid until a choice is selected",
  "Core mandatory Fixed radio field remains invalid until a choice is selected",
  "Core mandatory Multi select field remains invalid until a choice is selected",
  "Core text field preserves surrounding spaces on blur and in the bound form value",
  "Core mandatory multi select becomes invalid when its selection is removed and recovers when restored",
  "Core complex writer clears a nested value while retaining its sibling and parent values",
  "Core complex writer propagates a nested required field’s validity to its parent form",
  "Core required rich text validates supplied document body text without counting its title",
  "Core renders the palette fallback for unsupported types and unknown launchers in both modes",
);
const packageIds = [
  'package.physical-secondary-declaration', 'package.strict-node', 'package.strict-bundler',
  'package.installed-runtime', 'package.missing-declaration-fault', 'package.restored-node',
  'package.window-service-selective-entry',
  'package.physical-node', 'package.installed-node-runtime', 'package.installed-node-http', 'package.node-loading-fault', 'package.browser-denied',
  'package.node-redis-protocol-session-smoke',
  'package.node-oidc-callback-refresh-smoke',
  'package.missing-marker-fault', 'package.restored-node-runtime',
  'package.physical-i18n',
  "package.root-runtime-empty",
  "package.validation-graph",
  "package.validation-ao-reinvite",
  "package.sharing-graph",
      "package.loading-state-graph",
      "package.loading-state-behavior",
  "package.due-date-graph",
  "package.accessibility-graph",
  "package.session-dialog-graph",
  "package.primitives-entry-graphs",
  "package.root-export-fault",
  "package.validation-i18n-fault",
  "package.restored-runtime-graph",

];
packageIds.push('package.editor-tabs-selective-entry');
packageIds.push('package.toolkit-shell-types', 'package.toolkit-shell-selective-entry-graphs');

packageIds.push("package.session-storage-behavior", "package.session-storage-graph", "package.task-data-behavior", "package.task-data-graph", "package.case-sharing-state-graph", "package.case-sharing-state-behavior", "package.cookie-behavior", "package.cookie-graph", "package.cookie-banner-behavior", "package.cookie-banner-graph", "package.terms-type", "package.terms-graph", "package.window-behavior", "package.window-graph", "package.locations-behavior", "package.locations-graph", "package.ref-data-behavior", "package.ref-data-graph");

packageIds.push("package.service-messages-graph", "package.service-messages-behavior");
packageIds.push('package.safe-html-graph');
addedBrowserJourneys.push(...[
  'L1 role filtering selects only eligible messages for caseworker-divorce',
  'L1 role filtering selects only eligible messages for caseworker-probate',
  'L1 role filtering selects only eligible messages for caseworker-civil',
  'L1 role filtering selects only eligible messages for none',
  'L1 a single wildcard message is eligible without user roles',
  'L1 date windows exclude future, expired and exact-start messages while including the exact end',
  'L1 dismissal cookies isolate message sets even when they contain the same message',
  'L1 service messages preserve safe bilingual markup and strip unsafe markup',
  'L1 standalone messages retain safe bilingual HTML and sanitize scripts, event handlers and javascript URLs',
  'L1 standalone keyboard dismissal emits the complete supplied key exactly once',
  'L1 invalid-start configuration excludes the banner and shows its exact warning',
  'L1 invalid-end configuration excludes the banner and shows its exact warning',
  'L1 inverted configuration excludes the banner and shows its exact warning'
]);

packageIds.push("package.feature-toggle-graph", "package.feature-toggle-guard-graph", "package.feature-directive-graph", "package.role-state-graph", "package.role-guard-graph", "package.feature-toggle-behavior", "package.feature-toggle-guard-behavior", "package.role-state-behavior", "package.role-guard-behavior");

packageIds.push('package.editor-date-graph');
addedBrowserJourneys.push('date input preserves validation and values across translations', 'date input has accessible keyboard reachable date fields');
addedBrowserJourneys.push(
  'Toolkit date input preserves its initial ISO value and binds an edited ISO date',
  'Toolkit date input rejects partial and cleared input then accepts correction',
  'Toolkit date-time field renders its mandatory value and propagates the edited ISO timestamp',
  'Toolkit date-time field exposes its configured format in the accessible description',
  'Toolkit mandatory date-time rejects an empty value and accepts a valid correction',
  'Toolkit date input displays exact date parts from valid and malformed initial values',
  'Toolkit date input renders string and cleared day, month and year values',
  'Toolkit date input initializes time parts only when mandatory and date-time are both enabled',
  'Toolkit date input renders the supported year bounds in the actual form'
);

packageIds.push('package.session-error-graph', 'package.terms-display-graph');
addedBrowserJourneys.push("session error page renders default content", "session error page renders provided input values", "session error page has an accessible main landmark and heading", "terms display renders sanitized HTML and excludes unsafe attributes", "terms display treats plain text as text and handles unsupported MIME types", "terms display uses the shared translation service for language changes", "translated HTML is rendered through the shared SafeHtml directive");

unitNames.push('search requires three characters and cancels previous in-flight request', 'SearchLocation filters legacy keyCode input and allows modern extended keys only after opt-in', 'Core SearchLocation extended input permits modern numeric and Delete keys while the legacy default filters keyCodes', 'lookup failure emits null and selection retains object identity',  'service-code filtering excludes selected and duplicate locations', 'reset and booking session inputs retain source behavior');
unitNames.push('constructor uses the supplied location and session instances without copying', 'BOOKINGS_AND_BASE forwards the stored IA and CIVIL locations to the lookup');
unitNames.push('input change emits both source events with the entered term', 'lookup uses configured arguments and excludes previously selected locations', 'service lookup handles empty search and filters by configured property', );
addedBrowserJourneys.push(
  'keyboard search presents and selects a location',
  'Gallery booking-and-base search sends stored base locations instead of bookable locations',
  'a caller supplied label gives the location search an accessible name'
);
addedBrowserJourneys.push('location empty results recover to a new keyboard selection', 'location server failure clears stale results', 'location cached lookup deduplicates matching site names and reuses one service request');
addedBrowserJourneys.push('Core SearchLocation blocks legacy-incompatible keydown input unless the host opts in');
addedBrowserJourneys.push('address lookup recovers after an unavailable service and a later successful lookup');
addedBrowserJourneys.push('unlabelled booking-style host exposes the existing accessible-name gap');
addedBrowserJourneys.push('explicit labels preserve caller context and distinct input identifiers', 'changing, clearing and removing a supplied label updates the input name', 'synthetic Welsh responses update explicit names without replacing an external label');
addedBrowserJourneys.push('blank opt-in preserves the external name and explicit text takes precedence');
packageIds.push('package.search-location-graph');
packageIds.push('package.address-graph', 'package.address-lookup-graph', 'package.physical-address-lookup', 'package.address-behavior');
packageIds.push('package.search-judicials-graph', 'package.search-venue-graph');
packageIds.push(
  'package.hmcts-error-summary-graph',
  'package.hmcts-sub-navigation-graph',
  'package.hmcts-main-wrapper-graph',
  'package.hmcts-primary-navigation-graph',
  'package.hmcts-shell-types',
);
addedBrowserJourneys.push(
  'main wrapper projects content, shows validation feedback and exposes event-only back as a button',
  'main wrapper uses a route link when configured and still emits its back event',
  'main wrapper renders its banner input and action buttons as keyboard-operable controls',
  'primary navigation is limited to signed-in users and exposes active and inactive route links',
  'main wrapper and primary navigation have no serious automated accessibility violations',
);
unitNames.push(
  'judicial search skips short terms, forwards service ID, cancels stale searches and excludes selected people',
  'judicial selection keeps the source object and emits the exact source events',
  'judicial control displays the selected model using the source formatted label',
  'judicial input follows parent control changes after initialization',
  'judicial selection appends the IDAM ID to an existing FormArray',
  'judicial request failures use the legacy empty state and later searches recover',
  'an exact judicial full-name result is selected and emitted automatically',
  'an exact judicial match appends its IDAM ID when the selected control is a FormArray',
  'duplicate exact judicial names remain available for explicit selection',
  'new raw judicial input cancels before debounce and destruction prevents its pending search',
  'venue search skips short terms, forwards source parameters, cancels stale searches and excludes selected venues',
  'venue selection keeps the source object and emits the exact source events',
  'venue control displays the selected court name on initialization',
  'venue input follows parent control changes after initialization',
  'venue selection appends the EPIMMS ID to an existing FormArray',
  'venue request failures use the legacy empty state and later searches recover',
  'an exact venue-name result is selected and emitted automatically',
  'an exact venue match appends its EPIMMS ID when the selected control is a FormArray',
  'duplicate exact venue names remain available for explicit selection',
  'new raw venue input cancels before debounce and destruction prevents its pending search',
);
addedBrowserJourneys.push(
  'judicial lookup supports keyboard selection and an accessible name',
  'venue lookup supports keyboard selection and unique labelled instances',
  'an exact judicial name auto-selects while retaining its visible input label',
  'an exact venue name auto-selects while retaining its visible input label',
  'duplicate exact judicial names stay visible without auto-selecting either person',
  'duplicate exact venue names stay visible without auto-selecting either venue',
  'venue filters selected, duplicate and nameless results, then recovers after empty results',
);

packageIds.push('package.loading-angular-build', 'package.loading-eager-fault', 'package.current-user-selective-entry', 'package.runtime-services-selective-entries', 'package.launch-darkly-selective-entry');
packageIds.push('package.production-loading-admission', 'package.production-loading-application', 'package.production-loading-application-eager-fault', 'package.production-loading-tiny-validator-application');


packageIds.push("package.gov-input-graph", "package.gov-input-behavior");
packageIds.push('package.gov-date-graph', 'package.gov-select-graph', 'package.gov-date-behavior');
addedBrowserJourneys.push("GOV.UK input connects its label and hint and updates the reactive form", "GOV.UK input associates an error and restores hint-only state", "non-heading label follows Welsh language", "two errors have one unique described-by target", "both validation messages contribute to the accessible description", "invalid input without messages does not reference a missing error", "invalid input with no hint or messages has no description target");
addedBrowserJourneys.push('the combined form entries render one shared fieldset and label implementation', 'the shared label supports the legacy raw and translated label modes');
addedBrowserJourneys.push('date updates validation as month and year change', 'select changes the reactive form value', 'fieldset exposes its legend, hint and projected content', 'optional date accepts all empty parts but rejects an incomplete date', 'rejects an impossible day and recovers when the month changes');

addedBrowserJourneys.push('date errors describe the correct fieldset without duplicate or missing targets', 'empty date and select messages never reference absent error elements');
addedBrowserJourneys.push('the standalone GOV.UK radio entry binds the configured radio to its reactive control', 'radio group error descriptions follow the rendered error message state');
addedBrowserJourneys.push(
  'form controls keep select and keyboard textarea edits isolated',
  'supplied control errors render and clear',
  'textarea edits survive supplied errors appearing and clearing',
  'valid date updates parent values and validity',
  'impossible date exposes the library validation message',
  'correcting an impossible date restores validity',
  'optional date remains valid after clearing all fields',
  'file upload supports metadata, clear and reselect',
);
addedBrowserJourneys.push('lookup disabled inputs lock the native fields and can be enabled again');
addedBrowserJourneys.push('radio controls with equal configured keys retain independent ownership forms', 'radio controls with equal configured keys retain independent ownership noforms');
unitNames.push('checkbox list maps preselection to actual options and removes unavailable selections', 'checkbox list emits user selection and select-all transitions', 'checkbox list keeps an active user selection when preselection later changes');
addedBrowserJourneys.push('checkbox list instances keep labels and selections independent', 'checkbox list supports keyboard selection and select-all transitions');
packageIds.push('package.checkbox-list-graph');

unitNames.push("judicial search excludes already selected people and forwards search options", "all-domain search joins both people lists in legacy order", "Admin domain returns caseworkers", "CTSC domain returns caseworkers", "Legal Ops domain returns caseworkers", "unknown domain and short term return empty results", "display names and field-change event preserve the component contract", "new input \"bob\" immediately cancels stale lookup", "new input \"\" immediately cancels stale lookup", "new input \"bo\" immediately cancels stale lookup", "destroy cancels a pending lookup", "latest lookup displays the new options and emits the cleared selection after debounce", "a failed lookup clears results and a later input still works", "an empty lookup clears previous results and a later input still works", "selection emits a person and sets display text without starting another search", "selection during pending debounce cancels search and emits only the selected person", "selection during an active lookup closes options and cancels its response", "find-person overlapping caseworker requests retain their own assigned-user filters", "find-person preserves public mapping state and role precedence", "find-person requests specific caseworkers and preserves role mapping and current-user retention", "find-person preserves empty results and forwards request failures", "find-person explicit injection alias shares a service and child override stays distinct", "find-person snapshots an assigned-user array before a judicial response", "find-person forwards options and excludes only exact assigned judicial IDs", "find-person snapshots role, search term, current user and assigned array for each delayed response", "find-person grants the caseworker role exception only for the current request session", "find-person asynchronous mapping dispatches through public overrides", "find-person nested response restores outer context and retains public mutations", "find-person exception unwinds request context before a direct mapping call", "find-person synchronous responses leave public mapping state intact", "find-person repeated cold subscriptions retain their request snapshot", "judicial search forwards its request and response");
unitNames.push(
  "find-person role lookup forwards options to both All branches and preserves result order and duplicates",
  "find-person role lookup sends only the selected branch and empty fallback requests nothing",
  "find-person All role lookup propagates the original branch error without emitting results",
);
unitNames.push(
  "find-person PersonModel preserves role category titles for case-role empty states",
  "find-person PersonModel maps general person roles with the All fallback",
  "find-person PersonModel maps work allocation categories with the null fallback",
  "find-person PersonModel resolves combined category precedence and the Legal Ops default",
  "find-person PersonModel maps work allocation roles and throws the legacy invalid category error",
  "find-person PersonModel maps Allocate Role categories with the null fallback",
  "find-person PersonModel maps task assignment roles with the All fallback"
);
addedBrowserJourneys.push("new input suppresses stale response and keyboard selection keeps latest person", "a default lookup and explicitly identified instances keep input and description ids unique");
packageIds.push("package.find-person-behavior", "package.find-person-graph");

unitNames.push("find-person shared parent group uses one control with duplicate subscriptions");

addedBrowserJourneys.push("one default and two explicitly identified instances expose only their own live descriptions", "visible group error marks the input invalid even when not submitted", "a submitted child-only invalid state marks input invalid without fabricating an error", "one default and two distinct idValue instances have no automated WCAG violations in error state", "changing idValue updates input and live description targets together");

addedBrowserJourneys.push("accessible name remains meaningful across delayed translation and language switches", "failed translation retains original accessible phrase", "missing phrase falls back to original accessible phrase", "late Welsh translation cannot overwrite the selected English name", "completed Welsh response replaces the English accessible name", "whitespace-only translation falls back to a non-blank accessible name");

unitNames.push("uses a parent-owned existing control and preserves its value and validators after destruction", "retains an existing disabled control and does not replace parent state", "creates a control with selectedPerson when absent and keeps it in parent after destroy", "preserves legacy initialization when the existing entry is not a FormControl", "initialization retains the legacy parent group update and validation emissions", "a retained control drives lookup events until component destruction", "recreating a component retains parent-owned state and leaves only the new subscription active");
addedBrowserJourneys.push("retained parent control drives lookup before and after component recreation");

unitNames.push(...["let directive exposes and updates both template context aliases", "let directive retains one context while its value becomes null and is restored", "task-name selection preserves the source control and event contract", "task-name cancels earlier response when input changes", "work-type cancels earlier response when input changes", "disabling work-type clears all selected values", "disabling work-type resets search and clears the disabled state", "task-name reports request failure and can search again", "task-name reuses an existing parent control on recreation", "task-name handles synchronous malformed cache and recovers on next input", "task-name handles synchronous storage exception and recovers on next input", "work-type default lookup reports error and recovers", "work-type cached-service lookup reports error and recovers", "task-name reports malformed task payload and accepts a later valid response"]);
unitNames.push(...["work-type keyboard guard allows letters and blocks numeric input", "work-type keyboard guard allows normal editing and autocomplete navigation keys", "work-type keyboard guard falls back to alphabetic and numeric key codes"]);
addedBrowserJourneys.push(...["task-name lookup rejects an old response after input changes", "work-type lookup rejects an old response after input changes", "task-name shows no-results only after an empty successful response", "task-name reports a service failure and recovers on later input", "work-type parent initializes disabled without an Angular error", "task-name retained parent control emits after recreation", "task-name uses its stable default and explicit ids while work-type retains legacy IDs", "task-name exposes its hint as an accessible description", "task-name descriptions follow rendered group errors and hints", "task-name exposes the existing submitted control invalid state", "task-name renders parent validation after an empty search without selecting a task", "task-name accessible name follows the selected language", "task-name reports a malformed response and accepts a later valid result", "work-type default lookup reports error and recovers", "work-type cached-service lookup reports error and recovers"]);
addedBrowserJourneys.push("FindWorkType parent adds multiple selections, excludes them from results, removes one and submits the survivor", "FindWorkType parent clears unmatched draft on submit while retaining committed selection", "FindWorkType single clears on typing and submits only the keyboard replacement", "FindTaskName parent selects and emits the exact nested task record");
addedBrowserJourneys.push('SearchWorkType waits for the minimum term and prevents numeric input', 'SearchWorkType supports Home, End and Delete while editing', 'GOV.UK form-group wrapper exposes its group and described-by contract');
packageIds.push(...["package.task-lookups-behavior", "package.find-task-name-graph", "package.search-work-type-graph", "package.find-work-type-graph"]);

unitNames.push("task-name retries incompatible cached results without modifying shared cache");

unitNames.push("task-name cancels an active request when its service changes");
unitNames.push(...["radio preserves caller configuration identity and focus/class initialization", "checkbox and radio subscriptions follow a replacement form group", "checkbox columns and selection preserve legacy order without mutating the prior value", "textarea and file upload preserve configured hint and error descriptions", "file upload retains legacy label sizing and reload default", "invitation and standalone form-group entries share their wrapper and fieldset classes", "date, form-group, form-label and input entries share their canonical fieldset and label classes", "the standalone host-removal directive preserves the existing selector", "host-removal moves children out in order and removes an empty host"]);
addedBrowserJourneys.push(...["remaining GOV.UK controls update their reactive form values through real browser input", "textarea instances have unique existing hint and error targets", "configured supplied errors render against their target ids with their configured messages", "migrated controls expose errors and remove missing error descriptions when messages clear", "migrated controls support form reset and have no automated accessibility violations"]);
packageIds.push(...["package.gov-controls-browser", "package.gov-controls-types", "package.gov-controls-behavior", "package.gov-controls-graphs"]);
addedBrowserJourneys.push(...[
  'let directive updates both template variables without recreating its view',
  'let directive renders false and zero values rather than treating them as conditions',
  'tabs render no material tabs when the item list is empty',
  'tabs translate labels and emit the selected index and tab on keyboard navigation',
  'identity bar translates the supplied name and disappears when the identity is cleared',
  'GOV.UK table translates its labels, formats date cells once and keeps row links',
  'GOV.UK table preserves custom classes and renders data cells when row headers are disabled',
]);
addedBrowserJourneys.push(...[
  'fieldsets render plain and page-heading legends with their own projected content',
  'GOV.UK table toggles first-cell row headers while preserving links and formatted dates',
  'event-only back and configured wrapper action count each pointer activation once',
  'HMCTS contract pagination renders the records for the selected page',
  'parent radio and checkbox values remain intact while the whole form is disabled',
  'GOV.UK checkbox options preserve insertion order and remove only the unchecked value',
  'service selection restores matching suggestions after a no-match search',
]);
packageIds.push('package.commonlib-primitives-types', 'package.commonlib-primitives-graphs', 'package.commonlib-primitives-packed-browser');

unitNames.push("task-name retries corrupt cache without writing on a failed uncached request");

addedBrowserJourneys.push('standalone work-type search has an accessible name', 'standalone work-type search preserves an external label', 'standalone work-type fallback follows the selected language', 'parent work-type search uses its configured and translated title');
addedBrowserJourneys.push(...["task-name ignores stale success after the service changes", "task-name ignores stale error after the service changes"]);

unitNames.push(...["task-name preserves null event and selected task object contract", "work-type multi-selection excludes selected keys but single mode preserves results", "work-type parent maps services and adds or removes unique selections", "work-type parent single selection and submit respect subscription lifecycle"]);

unitNames.push(...["task-name uses the cached result for an unaffected service after incompatible data", "task-name setting the same service preserves an active lookup", "uncached task-name request uses the same endpoint and leaves storage untouched"]);

packageIds.push('package.node-only-peer-install', 'package.node-public-type-closure', 'package.angular-22_3_0-cohort-compile', 'package.strict-node-node-types', 'package.strict-node-server-types', 'package.strict-node-auth-types', 'package.strict-node-session-types');
packageIds.push('package.express-5_3_0-peer');
packageIds.push('package.node-public-consumer-auth-session-smoke');
addedBrowserJourneys.push(
  'CSP enforcement runs nonce scripts and styles while blocking unapproved inline code',
  'CSP report-only emits its header and allows the identical unapproved script to execute',
  'CSP reload receives a new nonce matching the served script',
);
packageIds.push('package.node-security-optional-peer', 'package.strict-node-security-types',
  'package.node-security-consumer-contracts', 'package.node-security-nonce-fault', 'package.node-security-header-fault',
  'package.node-security-merge-fault', 'package.node-security-restored', 'package.node-security-browser-denied');
packageIds.push('package.strict-node-logging-types', 'package.node-logging-isolation', 'package.node-logging-loading-fault', 'package.helmet-8_1_0-cohort', 'package.helmet-8_2_0-cohort');
packageIds.push('package.translation-counterpart-artifact', 'package.translation-counterpart-browser', 'package.translation-counterpart-types', 'package.translation-counterpart-identity', 'package.angular-22-translation-counterpart-identity', 'package.translation-counterpart-identity-fault');
unitNames.push("a single public message can display before roles load, but multiple messages require a role match", "future and invalid dates are not displayed and invalid dates produce a warning");
unitNames.push("refresh replaces the previous feature stream");
unitNames.push("a malformed dismissal cookie does not prevent messages from displaying");
unitNames.push("filters messages by role and date, and persists a dismissal", "releases the feature subscription when destroyed");
addedBrowserJourneys.push("a corrupt dismissal cookie does not hide service messages");
addedBrowserJourneys.push("renders sanitized message and dismisses it with the keyboard across reloads", "keyboard dismissal preserves a sibling service message until it is dismissed too", "service messages have no automated accessibility violations");

packageIds.push('package.selected-case-behavior', 'package.share-case-behavior', 'package.selected-case-graph', 'package.share-case-graph', 'package.json-graph');
addedBrowserJourneys.push('selected case removal can be cancelled and reflected in confirmation',
  'selected case accordion references its own content', 'selected case accordion can be operated with the keyboard',
  'selected case controls have no automated accessibility violations', 'sharing requires a change and adds a selected user',
  'sharing can remove a selected existing user from all cases', 'sharing does not change when Remove is clicked without a selection',
  'sharing renders the empty case state and keeps Add disabled after selecting a person', 'sharing shows an empty access list and emits only the deselected case', 'sharing user lookup has its visible label and accessible description',
  'sharing cannot add a person before an autocomplete selection', 'selected cases keep user identifiers unique across multiple cases', 'sharing preserves a caller supplied user lookup label', 'sharing refreshes a typed search when users finish loading',
  'sharing gallery starts without Angular routing errors', 'selected cases gallery starts without Angular routing errors',
  'simultaneous sharing forms retain separate cases', 'simultaneous sharing forms retain their own accessible labels', 'prefixed sharing forms have unique IDs and show their own errors', 'sharing error links work with valid ID prefixes containing punctuation', 'sharing forms distinguish the same case in each accordion');
addedBrowserJourneys.push('user details shows roles and emits a suspend action', 'user details renders every configured permission and warning', 'user details shows edit and help links independently', 'details show only granted permissions and respect action visibility inputs', 'pending user hides permissions and emits a reinvite action', 'pending invitation explains resend restrictions and hides permissions', 'repeated native suspend actions emit only the newly selected user in order', 'recreated suspend action emits the current user once on Space', 'repeated native reinvite actions emit once each without suspending a user', 'user details actions work from the keyboard and pass an axe scan');
addedBrowserJourneys.push('users without a route can be selected with the keyboard', 'users with a route retain a navigable link and emit selection');
addedBrowserJourneys.push('user list pages through users and emits the chosen user', 'user list pages to the fifty-first user with exact bounds', 'pagination can be operated with the keyboard', 'user list and pagination have no automated accessibility violations');
addedBrowserJourneys.push('CCD pagination shows the Toolkit labels and moves pages with the keyboard', 'CCD pagination corrects the current page when the result set shrinks', 'CCD pagination only hides one-page controls when autoHide is enabled', 'CCD pagination has no automated accessibility violations', 'CCD pagination mirrors Toolkit page windows, locale formatting and ellipsis classes', 'CCD pagination tracks growing results and externally changed current pages', 'CCD pagination works before PaginatePipe and keeps multiple instances independent', 'CCD pagination preserves Toolkit boolean defaults, literal attributes and auto-hide state', 'CCD pagination places custom labels and screen-reader names in Toolkit locations');
addedBrowserJourneys.push('generic pagination preserves null events and exposes keyboard-operable page actions', 'HMCTS paginator is independently usable and keeps separate list state', 'pagination entries have no automated accessibility violations');
addedBrowserJourneys.push(
  'CommonLib postcode service exposes the ready state and formats the successful response',
  'address lookup uses the external endpoint and writes the selected public model',
  'address lookup presents the empty state after an unsuccessful request',
  'blank postcode shows an error without issuing a lookup',
  'an empty lookup is not selectable and emits no address selection',
  'manual international entry updates the form and switches country and postcode fields',
  'manual address input errors follow the selected UK or international mode',
  'address entry has no automated accessibility violations'
);
addedBrowserJourneys.push('invitation submits exact details and two selected permissions once', 'invitation removes an unchecked permission before keyboard submission', 'invitation clears parent validation after correction and retains the name hint');
addedBrowserJourneys.push('invitation emits submit and displays parent validation', 'invitation emits entered details and selected permissions', 'invitation form supports keyboard selection and passes axe', 'invalid invitation inputs expose their errors accessibly', 'invitation retains and updates a preselected permission', 'invitation maps case manager to the pui-case-manager role alone', 'invitation maps organisation manager to the pui-organisation-manager role alone', 'permission error is announced by the permissions fieldset', 'permissions with an empty error never reference a missing message');
addedBrowserJourneys.push(
  'case list renders configured columns and selects a case once with the keyboard',
  'case list emits the page selection and displays the requested page',
  'case list preserves legacy checkbox selectors and namespaces IDs across instances',
  'case identifiers stay local when translating accessible selection labels',
  'case list labels select only their row for ambiguous and fallback case IDs',
  'case selection and select-all remain independent between list instances',
  'case list renders the pinned eight-column Toolkit fixture with first-column selection',
  'case list renders Toolkit en-GB dates and null fallbacks',
);
addedBrowserJourneys.push('page wrapper renders its translated shell and projected content', 'page wrapper omits unset shell elements and passes a scoped accessibility scan');
const hmctsMainWrapperBrowserJourneys = [
  'HMCTS main wrapper translates its shell, projects content, and follows its back link',
  'event-only navigation and configured actions use keyboard-operable buttons',
  'HMCTS main wrapper forwards summary errors and warning mode, and omits unset content accessibly',
];
unitNames.push('main wrapper shows a back action for a route or subscribed event and emits the event');
addedBrowserJourneys.push(...hmctsMainWrapperBrowserJourneys);
packageIds.push('package.hmcts-main-wrapper-types');
test('registers HMCTS main wrapper tests across behavior, browser and selective package contracts', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const shellJourneys = [
    'main wrapper projects content, shows validation feedback and exposes event-only back as a button',
    'main wrapper uses a route link when configured and still emits its back event',
    'main wrapper renders its banner input and action buttons as keyboard-operable controls',
    'main wrapper and primary navigation have no serious automated accessibility violations',
  ];
  assert.deepEqual(map.features.find(row => row.feature === 'HMCTS main wrapper')?.contracts, {
    unit: ['main wrapper shows a back action for a route or subscribed event and emits the event'],
    browser: [
      ...hmctsMainWrapperBrowserJourneys.map(title => ({ projectName: 'chromium', title, feature: 'hmcts-main-wrapper' })),
      ...shellJourneys.map(title => ({ projectName: 'chromium', title, feature: 'hmcts-shell' })),
    ],
    package: ['package.hmcts-main-wrapper-types', 'package.hmcts-main-wrapper-graph', 'package.hmcts-shell-types'],
  });
});

const hmctsPrimaryNavigationBrowserJourneys = [
  'primary navigation is hidden from signed-out users and its links follow their routes',
  'primary navigation translates links and renders the optional branded header accessibly',
];
unitNames.push('primary navigation preserves the logged-in visibility input');
addedBrowserJourneys.push(...hmctsPrimaryNavigationBrowserJourneys);
packageIds.push('package.hmcts-primary-navigation-types');
packageIds.push('package.workbasket-filters-graph', 'package.workbasket-filters-v22-entry');
packageIds.push('package.search-results-installed');
packageIds.push('package.case-intake-installed', 'package.query-qualification-installed');
packageIds.push('package.strict-node-strategy-extension-types', 'package.strict-commonlib-gov-ui-types', 'package.toolkit-public-contracts');
packageIds.push('package.host-foundation-packed');
test('registers HMCTS primary navigation across behavior, browser and selective package contracts', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  assert.deepEqual(map.features.find(row => row.feature === 'HMCTS primary navigation')?.contracts, {
    unit: ['primary navigation preserves the logged-in visibility input'],
    browser: [
      ...hmctsPrimaryNavigationBrowserJourneys.map(title => ({ projectName: 'chromium', title, feature: 'hmcts-primary-navigation' })),
      { projectName: 'chromium', title: 'primary navigation is limited to signed-in users and exposes active and inactive route links', feature: 'hmcts-shell' },
    ],
    package: ['package.hmcts-primary-navigation-types', 'package.hmcts-primary-navigation-graph'],
  });
});
packageIds.push('package.user-details-behavior', 'package.user-details-graph');
packageIds.push('package.user-list-behavior', 'package.user-list-graph');
packageIds.push('package.pagination-types', 'package.pagination-behavior', 'package.pagination-graph', 'package.hmcts-pagination-graph');
packageIds.push('package.invitation-behavior', 'package.invitation-graph');
packageIds.push('package.case-list-behavior', 'package.user-agent-behavior', 'package.case-list-graph', 'package.ccd-pagination-graph', 'package.user-agent-graph');
packageIds.push('package.page-wrapper-graph');
addedBrowserJourneys.push(
  'sub-navigation exposes its label, active page, item links and roundel',
  'error summary focuses the summary, links to a present field and reports missing targets as text',
  'clearing errors hides the summary and removes only the error title prefix',
  'warning state does not expose an error summary or change the page title',
  'HMCTS shell controls have no automated accessibility violations',
);
unitNames.push('confirmation button emits the confirm event');
addedBrowserJourneys.push(
  'terms confirmation keeps its translation, review link and confirm event contract',
  'terms confirmation translates content and passes an accessibility scan',
);
packageIds.push('package.terms-confirmation-graph', 'package.editor-source-case-viewer-api-and-loading', 'package.file-view-read-lazy-media-viewer');
packageIds.push('package.case-logging-identity', 'package.session-guard-types', 'package.session-guard-graph');
const shellBrowserJourneys = [
  'primary navigation is login-gated, labelled, translated and route-aware',
  'event-only Back is keyboard-operable and emits the unchanged void event',
  'route Back remains a link and still emits its event',
  'main wrapper preserves content, title, banner, error and action contracts',
  'main wrapper warning state replaces the error summary and passes an Axe scan',
  'a wrapper without a route or event listener does not render a Back control',
];
addedBrowserJourneys.push(...shellBrowserJourneys);
packageIds.push('package.commonlib-shell-selective-entries', 'package.strict-commonlib-shell-types');
packageIds.push('package.commonlib-aggregate-entry', 'package.strict-commonlib-compat-types', 'package.runtime-commonlib-compat-arrays');
const checkboxBrowserJourneys = [
  'single permission checkbox updates the reactive FormGroup like Manage Org expects',
  'preselected role checkbox follows its FormGroup and preserves the configured focus target',
  'checkbox hints remain associated, translate and have no automated accessibility violations',
];
addedBrowserJourneys.push(...checkboxBrowserJourneys);
unitNames.push(
  'single checkbox has an independent entry and preserves its CommonLib form contract',
  'Invitation preserves the checkbox public API by re-exporting the shared class',
);
packageIds.push('package.commonlib-checkbox-graphs', 'package.commonlib-checkbox-identity', 'package.strict-commonlib-checkbox-types');
const filterFeatureContracts = [
  { feature: "Filter state", contracts: {
    unit: [
      "local persistence replaces stale ownership and strips the raw ID from a copy",
      "a fresh service restores matching local ownership across tabs",
      "a matching local setting takes precedence over stale session data",
      "a mismatched local owner is removed and the session setting survives",
      "cached local settings become unavailable when the owner changes",
      "a second user can save their own filter after rejecting the first owner",
      "local restore removes raw-ID records but keeps unowned filters unavailable",
      "an owned local selection survives an unavailable owner and restores once identity arrives",
      "local writes fall back to session without a supplied owner hash",
      "session writes remove colliding local data and survive only during that session",
      "streams replay restored state, publish changes per ID and emit null on clear",
      "malformed JSON still throws and leaves stored data untouched",
      "getUserId retains ID-first and UID-fallback behavior",
      "initial-setting and error notification state retain their public defaults",
      "the browser package graph contains filter state and its low-level runtime dependencies",
      "a filter stream can refresh its owner-scoped snapshot after user details load",
    ],
    package: [
      "package.filter-state-graph",
      "package.filter-field-types",
    ],
  } },
  { feature: "Filter renderers", contracts: {
    unit: [
      "disabling a location search clears all three selections and resets its search term once",
      "disabling a location search changes native control state without emitting a search term",
      "location lookup preserves the fallback, scalar values and ordered checkbox service keys",
      "location selection commits via Add, removes by ID without a search event and resets on submission",
      "single location selection commits immediately, survives submission and clears on typing",
      "removing Select All clears the service form and emits exactly once after the form and tags update",
      "service defaults, replacement of All and removal use the configured option objects",
      "FindService leaves the selected services unchanged when the removed option is absent",
      "service submission clears a draft term, keeps an immediate single selection and unsubscribes on destroy",
      "search service filters by unselected key and case-insensitive label and emits the configured option",
      "default service selection clears and repopulates the FormArray through public transitions",
      "FindService stages an option without changing or emitting the populated form before Add",
    ],
    browser: [
      "SearchService binds native disabled, two-way terms, visibility, selected keys and option objects",
      "FindService exposes the service label, native disabling, Add and the Select All display tag",
      "single service selection commits immediately and keeps its text on submission",
      "Work Allocation lookup uses scalar and positional codes with booking context, then clears every location",
      "FindLocation parent clears unmatched draft on submit while retaining committed selection",
      "Staff Admin lookup uses service option objects and displays venue names, then resets on submission",
      "single location selection keeps its committed text on submission",
      "service selection filters mixed case and adds the keyboard-selected service",
      "service selection excludes selected options and restores a removed option",
      "select all writes concrete unique service keys and a concrete choice replaces all",
      "removing select all empties the form and restores suggestions",
      "single selection replaces the previous value without an Add button",
      "disabled service search cannot be focused and preserves its selection",
      "explicit disabled false permits service selection",
      "service selection adds a pointer-selected service and clears the search",
      "service search preserves a preselected service and appends the pointer-selected option",
      "service submission clears unmatched search text and preserves selection without changes",
      "single service selection restores the option displaced by replacement",
      "single service selection survives disabling and explicit re-enabling",
      "multiple service selections survive disabling and re-enabling without extra changes",
      "FindService renders supplied service options in alphabetical order",
    ],
    package: [
      "package.find-location-graph",
      "package.find-service-graph",
      "package.search-service-graph",
    ],
  } },
  { feature: "Capitalize pipe", contracts: {
    unit: [
      "Capitalize lowers the input and capitalizes only the first character",
    ],
    package: [
      "package.capitalize-graph",
    ],
  } },
  { feature: "Generic Filter", contracts: {
    unit: [
      "all 14 field types restore their form shapes and project their saved records",
      "CommonLib source-shaped grouped skills sort every, single and multiple service result",
      "configured defaults yield to explicit settings and the stored setting takes precedence",
      "a saved field with a missing value falls back to an empty string",
      "Apply emits the upstream public errors and callback order, then persists a valid projection",
      "Reset, Apply and edit observe the active form, detach the old form, then unsubscribe on destroy",
      "Reset restores checkbox, location and service arrays from the configured defaults before reapplying",
      "Reset still empties the work-type form array even when a work-type default is configured",
      "copyFields may return a replacement FormGroup used for Apply and edits",
      "conditional fields toggle disabled state, required validators, location reset and radio activation",
      "location input marks a service missing when none is selected",
      "person input activates the specific-person radio choice",
      "All locations can be applied without a selection and search restores location validation",
      "nested skill checkbox selection maps back to keys and keeps the selected groups",
      "skill groups sort by English alphabetic order regardless of letter case",
      "known person and task values update only declared controls and the task clear sentinel empties task fields",
      "max-selected validation accepts an empty selection and reports only selections above the limit",
      "checkbox utility contracts count truthy selections and project only available option keys",
      "changing a field clears every value in a dependent checkbox FormArray",
      "template condition checks do not emit form changes that clear the submitted state",
    ],
    browser: [
      "CommonLib showCondition hides a find-person field until its controlling radio is selected",
      "Work Allocation composes scalar service, booking location, person, task and work-type fields",
      "Work Allocation checkbox service lookup omits services_all and disabling clears all selected locations",
      "Generic Filter select-all checks and clears every checkbox through the rendered control",
      "CommonLib source-shaped Generic Filter renders three field types and persists their session values",
      "Generic Filter location input requires a service and clears its warning after selection",
      "invalid Apply exposes template errors and Reset rebinds edits to the active form",
      "a local filter survives unavailable identity and restores after the same owner returns",
      "a local filter is not exposed to another known owner",
      "filter stream restores an owner-scoped setting after user details load",
    ],
    package: [
      "package.generic-filter-graph",
      "package.filter-service-identity",
      "package.filter-service-identity-fault",
    ],
  } },
  { feature: "Generic Filter accessibility", contracts: {
    browser: [
      "Staff Admin titles its combobox, filters skills, and persists venue records from option-object services",
      "two composed service fields each have a unique input and a label that focuses only that input",
    ],
  } },
];
for (const { contracts } of filterFeatureContracts) {
  unitNames.push(...(contracts.unit ?? []));
  addedBrowserJourneys.push(...(contracts.browser ?? []));
  packageIds.push(...(contracts.package ?? []));
}

test('registers each new filter feature against the independently required contracts', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  for (const { feature, contracts } of filterFeatureContracts) {
    const expected = contracts.browser
      ? { ...contracts, browser: contracts.browser.map(title => title === 'FindService renders supplied service options in alphabetical order'
        ? { projectName: 'chromium', title, feature: 'filter-renderers', file: 'tests/browser/filter-renderers/filter-renderers.spec.mjs' }
        : { projectName: 'chromium', title }) }
      : contracts;
    assert.deepEqual(map.features.find(row => row.feature === feature)?.contracts, expected, feature);
  }
});

test('Case query write journeys maps every required browser and editor-unit contract', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const titles = [
    'raising a query trims its content and records the current user',
    'a query subject at the 200-character limit is accepted and emitted unchanged',
    'an oversized query subject is truncated before its collection payload is emitted',
    'a pre-existing oversized subject shows the length error and can be corrected',
    'responding preserves the original query and links a closed response to it',
    'external follow-up links to the query and does not offer the close action',
    'a new query shows required-field errors and only emits after correction',
    'an empty response is rejected while the original query remains visible',
  ];
  assert.deepEqual(map.features.find(row => row.feature === 'Case query write journeys')?.contracts, {
    browser: titles.map(title => ({ projectName: 'chromium', title })),
    editorUnit: [
      'Query-management service boundary coverage extracts the selected collection and its existing message data',
      'Query-management service boundary coverage logs the jurisdiction context and fails closed for unsupported multiple collections',
      'Query-management service boundary coverage returns undefined when the first wizard page omits its field list'
    ],
  });
});

test('CommonLib shell required checks are assigned to the shell feature report', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const shell = map.features.find(row => row.feature === 'CommonLib shell');
  assert.deepEqual(shell?.contracts, {
    browser: shellBrowserJourneys.map(title => ({ projectName: 'chromium', title, feature: 'commonlib-shell' })),
    package: ['package.commonlib-shell-selective-entries', 'package.strict-commonlib-shell-types'],
  });
});

test('CommonLib single checkbox required checks are assigned to the selective entry feature report', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const checkbox = map.features.find(row => row.feature === 'CommonLib single checkbox');
  assert.deepEqual(checkbox?.contracts, {
    browser: checkboxBrowserJourneys.map(title => ({ projectName: 'chromium', title, feature: 'commonlib-checkbox' })),
    unit: [
      'single checkbox has an independent entry and preserves its CommonLib form contract',
      'Invitation preserves the checkbox public API by re-exporting the shared class',
    ],
    package: ['package.commonlib-checkbox-graphs', 'package.commonlib-checkbox-identity', 'package.strict-commonlib-checkbox-types'],
  });
});

test('Toolkit editor tab checks are assigned to their feature report', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  assert.deepEqual(map.features.find(row => row.feature === 'Toolkit editor tabs')?.contracts, {
    browser: [
      { projectName: 'chromium', title: 'Toolkit editor tabs select the route fragment and keep tab and panel state aligned', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit editor tabs default to the first panel for absent and invalid fragments', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit editor tabs expose accessible semantics and support keyboard navigation', feature: 'toolkit-shell' },
    ],
    package: ['package.editor-tabs-selective-entry'],
  });
});

test('Toolkit editor shell checks are assigned to their feature report', () => {
  const map = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  assert.deepEqual(map.features.find(row => row.feature === 'Toolkit editor shell modules')?.contracts, {
    browser: [
      { projectName: 'chromium', title: 'Toolkit body entry renders its projected content', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit Header entry renders solicitor branding and projected navigation accessibly', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit Header entry preserves case-worker title and clears profile state before sign-out output', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit footer renders solicitor content, projected links and the content information landmark', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit footer renders case-worker contact values and projected links', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit callback error shows warning styling through the alert service and clears', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit alert entry renders its configured state and notification banner emits its link action', feature: 'toolkit-shell' },
      { projectName: 'chromium', title: 'Toolkit shell entries have no serious automated accessibility violations', feature: 'toolkit-shell' },
    ],
    editorUnit: [
      'Toolkit shell entry identity keeps existing editor module imports identical to the selective Core entries',
      'Toolkit shell consumer renders the configured title through the public header module',
      'Editor Header profile integration keeps the editor cleanup tokens bound to its existing service instances',
      'Editor Header profile integration clears cache then profile state when sign-out is requested',
      'Editor Header profile integration still handles sign-out when the optional profile providers are absent',
      'Editor Header profile integration preserves cleanup failure order by stopping when cache cleanup throws',
      'Editor shell and case-file folder selection Toolkit tabs selects the route panel and falls back for a missing fragment',
      'Editor shell and case-file folder selection Toolkit tabs navigates by keyboard and ignores modified, unsupported and out-of-range events',
    ],
    package: ['package.toolkit-shell-types', 'package.toolkit-shell-selective-entry-graphs'],
  });
});

unitNames.push(...[
  "Google Analytics initializes one external script and queues the original configuration without inline markup",
  "Google Analytics events and navigation use the injected window and do not duplicate listeners on repeated init",
  "Google Analytics reports unavailable telemetry without throwing",
  "Google Tag Manager preserves initial, navigation, event and virtual page-view payloads with one script",
  "Google Tag Manager does not recreate a cleared data layer when sending events or virtual page views",
  "analytics script insertion failures are reported, leave services retryable, and do not duplicate initialization",
  "feature-toggle is a public selective package entry",
  "launch-darkly is a public selective package entry",
  "google-analytics is a public selective package entry",
  "google-tag-manager is a public selective package entry",
  "manage-session is a public selective package entry",
  "timeout-notifications is a public selective package entry",
  "idle runtime packages are optional package peers",
  "Manage Session retains the calculated idle schedule and interrupt contract",
  "Manage Session emits existing modal, signout and keepalive state values",
  "Manage Session preserves countdown boundaries and interleaved event order",
  "Timeout Notifications converts milliseconds and retains its idle, keepalive and event contracts",
  "Timeout Notifications reset watches again without emitting an event",
  "Timeout Notifications defaults keepalive, deduplicates countdowns and closes all sources",
  "Timeout Notifications emits a countdown again after its displayed value changes"
]);
addedBrowserJourneys.push(...[
  "generic pagination disables next after the final result page",
  "HMCTS paginator reflects the final page and its visible result range",
  "HMCTS paginator hides page controls and result count for a single-page list",
  "runtime services load their own external tags once and retain browser event contracts",
  "Workbasket filters renders its selectors and host fields accessibly",
  "Workbasket filters applies the selected state with its query parameters and resets",
  "Workbasket filters disables dependent controls when no case types or states are available",
  "Workbasket date range normalizes both selected days and survives a case-type change",
  "Workbasket date range reports an inverted range and does not persist invalid filters",
  "search results gallery renders synthetic cases and selects only shareable cases",
  "search results gallery sorts locally and changes pages",
  "search results gallery emits delegated sort and page changes",
  "search results gallery translates the Text heading while keeping case values unchanged",
  "search results gallery translates the Number heading while keeping case values unchanged",
  "search results gallery translates the Date heading while keeping case values unchanged",
  "search results gallery translates the DateTime heading while keeping case values unchanged",
  "search results gallery translates the Complex heading while keeping case values unchanged",
  "search results gallery translates the Label heading while keeping case values unchanged",
  "search results gallery translates the FixedList heading while keeping case values unchanged",
  "Create Case gallery loads real definitions and resets ineligible selections",
  "Create Case gallery submits the single eligible selection and shows shared jurisdiction state",
  "Create Case gallery clears a selected event when the case type is cleared",
  "Create Case gallery clears dependent choices when the jurisdiction is cleared",
  "public read and write field wrappers route the supported categories",
  "Case Search gallery applies list choices and clears stored filters on Reset",
  "Case Search gallery applies a collection item and focuses the chosen result heading",
  "Case Search gallery recovers an unavailable saved jurisdiction and forwards its current selection",
  "gallery foundation styles the public input focus and validation states",
  "gallery foundation loads its declared font and image assets locally"
]);

const visualInputJourneys = [
  'preserves en normal label, hint and control layout',
  'preserves en focus label, hint and control layout',
  'preserves en error label, hint and control layout',
  'preserves cy normal label, hint and control layout',
  'preserves cy focus label, hint and control layout',
  'preserves cy error label, hint and control layout'
];
addedBrowserJourneys.push(...visualInputJourneys);

unitNames.push(...[
  "Activity polling public disposal cancels pending work before its batch is sent",
  "Activity polling public disposal cancels the last active poll without emitting completion",
  "Activity polling public disposal preserves another row for the same case",
  "Activity polling public disposal preserves another row for a different case",
  "Activity polling public disposal closes before reentrant transport teardown",
  "Activity polling public disposal releases ownership even when transport teardown throws",
  "Activity polling public disposal keeps complete cleanup single-use before later unsubscribe",
  "Activity polling public disposal keeps error cleanup single-use before later unsubscribe",
  "user select displays a full name and email label",
  "user select filters one matching name and clears an empty query"
]);

addedBrowserJourneys.push(
  'query details presents the query, response and follow-up as readable tables',
  'query details shows the caseworker response name only to HMCTS and judiciary roles',
  'query management preserves internal response details and blocks follow-up for a closed thread',
  'query management keeps follow-up available to professional users and withholds responder identity',
  'query management hides follow-up from judiciary users',
  'query management sorts subjects in both directions and restores the list after hearing details',
  'query management permits another follow-up for a configured service while the previous one awaits a response',
  'query management withholds follow-up while a hearing query awaits its first response',
  'query management withholds follow-up while a previous follow-up awaits a response',
  'raising a query trims its content and records the current user',
  'a query subject at the 200-character limit is accepted and emitted unchanged',
  'an oversized query subject is truncated before its collection payload is emitted',
  'a pre-existing oversized subject shows the length error and can be corrected',
  'responding preserves the original query and links a closed response to it',
  'external follow-up links to the query and does not offer the close action',
  'a new query shows required-field errors and only emits after correction',
  'an empty response is rejected while the original query remains visible',
  'reference writers restore formatted dynamic choices and submit edited codes without losing a sibling',
  'reference writers open a mandatory CaseLink cleanly and keep each valid reference format',
  'reference writers reject all four malformed CaseLinks and recover on the same control',
  'reference writers recover an unmatched organisation search and select, clear and replace both identity fields',
  'reference writers show unavailable organisation data without search or selection and retain empty identity fields',
  'reference writers submit the replacement staff identity after real Material reselection',
  'reference writers keep staff precedence in mixed identity results and clear the selected mandatory staff identity',
  'reference writers recover a judicial lookup error and submit both selected identity fields',
  'reference writers preserve manual and looked-up address values through the real complex child controls',
  'reference writers submit UK and global addresses together through real complex child controls',
  'reference writers recover from invalid and empty postcode searches before submitting a valid address',
  'collection editing cancels then confirms middle removal without losing surviving complex rows or sibling edits',
  'collection editing adds and removes simple rows with unique input identities and exact submitted values',
  'collection permissions without create or delete access disable both actions',
  'collection permissions allow insertion independently and keep saved rows protected',
  'collection permissions allow deletion independently and serialize the empty collection',
  'collection editing adds and removes a draft without changing saved or restricted rows',
  "typed money editing preserves invalid input and exact pence through correction reset and disabled state",
  "typed choices distinguish a valid negative answer from missing mandatory selections and preserve radio ownership",
);

addedBrowserJourneys.push(
  'Case Search gallery discards legacy criteria on reload while retaining saved preferences',
  'Case Search gallery clears legacy criteria before a jurisdiction is selected',
);

addedBrowserJourneys.push('reference writers retain a saved judicial identity after focus blur and autocomplete dismissal');
addedBrowserJourneys.push('reference writers clear both judicial identity fields after deleting a fresh mandatory selection');

unitNames.push(...[
  "judicial preserves typed text on unchanged FormControl validation and clears it on reset",
  "judicial preserves typed text on unchanged FormArray validation and clears it on reset",
  "judicial marks a raw input dirty before debounce so immediate validation preserves its text",
  "judicial parent reset cancels an input still waiting for debounce",
  "judicial resets active lookup ownership and ignores its late response",
  "judicial preserves a cleared raw input during validation before debounce",
  "judicial refreshes a changed parent identity even when its display label is unchanged",
  "judicial unchanged validation preserves the pending debounced query",
  "judicial changed identity cancels pending input even when its display label matches",
  "judicial blank search resets its own selected control and clears options",
  "venue preserves typed text on unchanged FormControl validation and clears it on reset",
  "venue preserves typed text on unchanged FormArray validation and clears it on reset",
  "venue marks a raw input dirty before debounce so immediate validation preserves its text",
  "venue parent reset cancels an input still waiting for debounce",
  "venue resets active lookup ownership and ignores its late response",
  "venue preserves a cleared raw input during validation before debounce",
  "venue refreshes a changed parent identity even when its display label is unchanged",
  "venue unchanged validation preserves the pending debounced query",
  "venue changed identity cancels pending input even when its display label matches",
  "venue undefined search resets its own selected control and clears options",
  "venue empty string search resets its own selected control and clears options"
]);
addedBrowserJourneys.push(...[
  "judge lookup retains unselected text during parent validation and clears on reset",
  "venue lookup retains unselected text during parent validation and clears on reset",
  "judicial lookup clears the selected control with the keyboard and retains selection history",
  "resumed typing clears the selected person while retaining selection history",
  "work-type empty results recover to a new keyboard selection"
]);

unitNames.push(...["address service encodes postcode delimiters as a query parameter value", "address component removes all postcode whitespace before lookup", "address component ignores a stale postcode response after a newer lookup starts", "postcode formatter capitalizes each word token without changing later substrings", "analytics loaders do not append external scripts when the host has no CSP nonce", "case selection uses the configured row ID when case_id is absent", "case selection uses Toolkit case_id identity when a configured row ID differs", "case selection keeps object identity when neither case_id nor row ID exists", "case selection emits the exact row arrays once per change", "select all emits the ordered selected arrays once per toggle", "case list applies the Toolkit legacy Space-key fallback only for supported browser agents", "an invalid role pattern skips only its own message", "null and later valid emissions clear stale banners and validation errors", "work-type disable state honors the field-level flag regardless of input binding order"]);
addedBrowserJourneys.push(...["due-date counts calendar days instead of elapsed 24-hour periods", "legacy error-summary focus id remains stable after a previous picker is removed", "GOV.UK controls preserve CommonLib raw labels when the language changes", "HMCTS paginator reports a zero range for an empty result set", "CCD pagination exposes the current page as non-interactive current-page text", "location search accepts punctuation, digits and Welsh characters and supports editing keys", "task-name legacy focus id remains stable after the component is recreated", "task name reuses the session cache after reload without another request"]);
addedBrowserJourneys.push(...[
  'task-name cache invalidation requests and renders fresh data',
  'TaskService propagates task-name 408 to its caller',
  'work-type search cancels a stale request and keeps the latest result'
]);
addedBrowserJourneys.push(...[
  'standalone radios update the parent form value',
  'radio errors use the fieldset association and clear with the error state',
  'standalone checkbox exposes optional label and hint and returns false with Space',
  'disabled checkbox and radio values persist and controls remain editable after re-enabling'
]);

addedBrowserJourneys.push(
  'HMCTS contract pagination caps the visible page window at maxSize',
  'HMCTS contract pagination exposes first, middle and final ranges',
  'HMCTS contract display flags preserve multi-page navigation independently',
  'HMCTS contract pagination reports the corrected page after its list shrinks',
  'HMCTS pagination keeps its page when displays toggle and corrects it after the list shrinks',
  'advanced filter select-all persists concrete keys and supports deselection',
  'advanced filter maximum selection reports a field error and does not persist invalid values',
  'CommonLib coverage filter requires a service before persisting to session storage',
  'CommonLib coverage filter persists its selected service, urgency and region together',
  'CommonLib coverage filter persists the maximum allowed service selection after reload',
  'CommonLib coverage filter keeps the last valid filter when an empty submission fails validation',
  'CommonLib coverage filter cancel restores the last applied selection',
  'advanced filter required text and email reject invalid input before saving valid values',
  'advanced filter conditional detail becomes required only when enabled',
  'advanced filter conditional detail follows its controlling radio visibility',
  'advanced filter conditional submission persists its controlling value with the detail',
  'advanced filter grouped skills are restricted to the selected service',
  'advanced filter nested skills retain selected identity when a service is added',
  'advanced filter session persistence restores a changed selection after reload',
  'advanced filter replays session settings after reload and clears the displayed stream',
  'advanced filter memory persistence does not survive a reload',
  'advanced filter local persistence is isolated when the owner changes',
  'advanced filter cancel restores defaults and clear removes persisted state'
);

addedBrowserJourneys.push(
  "date input keeps an incomplete mandatory value invalid before accepting a complete date",
  "date input rejects a cleared mandatory value before accepting a complete date",
  "date input rejects an impossible calendar date",
  "date input accepts leap day only in a leap year",
  "sharing cancellation preserves a pending addition on another case",
  "sharing confirmation shows an empty-state message and hides the case list and confirm action",
  "CommonLib user selection selects a matching user by name and renders the selected email",
  "CommonLib user selection clears the selected user when the input is emptied",
  "CommonLib user selection offers no users for an unmatched query",
  "CommonLib user selection selects the filtered user with keyboard actions",
  "CommonLib user selection exposes its hint and expanded suggestions",
  "CommonLib user selection displays the keyboard-selected user and closes the suggestions",
  "generic pagination restores next navigation after leaving the final page",
  "success and warning banners render distinct messages and assistive labels",
  "CommonLib coverage session dialog presents the source timeout content and offset",
);

const expectedContracts = addedBrowserJourneys.length + Object.values(addedLaneNames).reduce((sum, names) => sum + names.length, 0) + unitNames.length + nodeNames.length + i18nNames.length + i18nJourneys.length + dueDateJourneys.length + accessibilityJourneys.length + sessionDialogJourneys.length + primitiveJourneys.length + cacheJourneys.length + validationJourneys.length + packageIds.length + 1 + contractInventory.nodeServerUnit.required.length + contractInventory.editorUnit.required.length + contractInventory.editorDrivers.required.length;


function nativeTap(names) {
  return `TAP version 13\n${names.map((name, index) => `ok ${index + 1} - ${name}`).join('\n')}\n1..${names.length}\n# tests ${names.length}\n# suites 0\n# pass ${names.length}\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n`;
}

function nativeVitest(names = i18nNames) {
  return { schemaVersion: 1, runner: 'vitest', vitestVersion: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).devDependencies.vitest, complete: true, reason: 'passed', modules: [{ file: 'fixture.spec.ts', state: 'pass', errors: [] }], errors: [], consoleErrors: [],
    tests: names.map(fullName => ({ fullName, status: 'pass' })) };
}

function nativeJest() {
  const suites = new Map();
  for (const id of contractInventory.nodeServerUnit.required) {
    const split = id.indexOf(' ');
    const file = id.slice(0, split), fullName = id.slice(split + 1);
    if (!suites.has(file)) suites.set(file, []);
    suites.get(file).push({ ancestorTitles: [], duration: 1, failing: false, failureDetails: [], failureMessages: [], fullName,
      invocations: 1, location: null, numPassingAsserts: 1, retryMessages: [], retryReasons: [], status: 'passed', title: fullName, startAt: 1 });
  }
  const count = contractInventory.nodeServerUnit.required.length;
  return {
    numFailedTestSuites: 0, numFailedTests: 0, numPassedTestSuites: suites.size, numPassedTests: count,
    numPendingTestSuites: 0, numPendingTests: 0, numRuntimeErrorTestSuites: 0, numTodoTests: 0,
    numTotalTestSuites: suites.size, numTotalTests: count, openHandles: [], startTime: 1, success: true, wasInterrupted: false,
    snapshot: { added: 0, didUpdate: false, failure: false, filesAdded: 0, filesRemoved: 0, filesRemovedList: [], filesUnmatched: 0,
      filesUpdated: 0, matched: 0, total: 0, unchecked: 0, uncheckedKeysByFile: [], unmatched: 0, updated: 0 },
    testResults: [...suites].map(([file, assertionResults]) => ({ assertionResults, endTime: 2, message: '',
      name: `/ci/source/${file}`, startTime: 1, status: 'passed', summary: '' })),
  };
}

/** @returns {Record<string, any>} */


function reports() {
  const files = {
    'validation.tap': nativeTap(unitNames),
    'ref-data.tap': nativeTap(addedLaneNames.refDataUnit),
    'locations.tap': nativeTap(addedLaneNames.locationUnit),
    'window.tap': nativeTap(addedLaneNames.windowUnit),
    'cookie.tap': nativeTap(addedLaneNames.cookieUnit),
    'cookie-banner.tap': nativeTap(addedLaneNames.cookieBannerUnit),
    'feature-toggle.tap': nativeTap(addedLaneNames.featureToggleUnit),
    'roles.tap': nativeTap(addedLaneNames.roleUnit),
    'node.tap': nativeTap(nodeNames),
    'node-server.json': nativeJest(),
    'i18n/vitest.json': nativeVitest(),
    'editor/vitest.json': nativeVitest(contractInventory.editorUnit.required),
    'editor/driver.json': { errors: [], suites: [{ specs: contractInventory.editorDrivers.required.map(({ title, projectName }) => ({ title, tests: [{ projectName, expectedStatus: 'passed', status: 'expected', results: [{ status: 'passed' }] }] })) }] },
    'browser.json': {
      errors: [],
      suites: [{
        specs: [journey, ...validationJourneys, ...i18nJourneys, ...dueDateJourneys, ...accessibilityJourneys,
          ...sessionDialogJourneys, ...primitiveJourneys, ...addedBrowserJourneys].map((title) => ({
          title,
          ...(browserFixtureFiles[title] ? { file: browserFixtureFiles[title] } : {}),
          tests: [{ projectName: 'chromium', expectedStatus: 'passed', status: 'expected', results: [{ status: 'passed' }] }],
        })),
      }],
    },
    'cache-upgrade-report.json': { errors: [], suites: [{ specs: cacheJourneys.map((title) => ({ title, tests: [{ projectName: 'chromium', expectedStatus: 'passed', status: 'expected', results: [{ status: 'passed' }] }] })) }] },
    'package.json': { schemaVersion: 1, package: { sha256: createHash('sha256').update(candidate).digest('hex'), ...identity, dirty: false, translationCounterpart: counterpartProof() }, tests: packageIds.map((id) => ({ id, status: 'passed' })) },
  };
  for (const [lane, name, config, testRoot] of [
    ['browser', 'browser.json', 'tests/browser/playwright.config.mjs', 'tests'],
    ['cacheBrowser', 'cache-upgrade-report.json', 'tests/cache-upgrade/playwright.config.mjs', 'tests/cache-upgrade'],
    ['editorDrivers', 'editor/driver.json', 'tests/editor/playwright.config.mjs', 'tests/editor'],
  ]) {
    files[name].config = { configFile: `/ci/source/${config}`, rootDir: `/ci/source/${testRoot}` };
    for (const spec of files[name].suites[0].specs) {
      const required = contractInventory[lane].required.find(item => item.title === spec.title && item.projectName === 'chromium');
      spec.file = required.file.slice(testRoot.length + 1);
    }
  }
  return files;
}

function checkFixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'core-contract-gate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'test-results'));
  for (const [file, report] of Object.entries(files)) {
    mkdirSync(dirname(join(root, 'test-results', file)), { recursive: true });
    writeFileSync(join(root, 'test-results', file), typeof report === 'string' ? report : JSON.stringify(report));
  }
  mkdirSync(join(root, 'test-results/package-evidence'), { recursive: true });
  writeFileSync(join(root, 'test-results/package-evidence/candidate.tgz'), candidate);
  mkdirSync(dirname(join(root, counterpartArchive)), { recursive: true });
  writeFileSync(join(root, counterpartArchive), counterpart);
  const proof = files['package.json']?.package?.translationCounterpart;
  if (proof) writeFileSync(join(root, counterpartEvidence), JSON.stringify(proof));
  mkdirSync(join(root, 'test-results/lane-provenance'));
  writeFileSync(join(root, 'test-results/lane-provenance/run.json'), JSON.stringify(identity));
  writeFileSync(join(root, 'test-results/lane-provenance/completion.json'), JSON.stringify({ schemaVersion: 1, scope: 'test:all', completed: true, ...identity }));
  for (const [lane, config] of Object.entries(contractInventory)) {
    const name = config.report.replace(/^test-results\//, '');
    if (Object.hasOwn(files, name)) {
      const raw = readFileSync(join(root, config.report));
      writeFileSync(join(root, 'test-results/lane-provenance', `${lane}.json`), JSON.stringify(makeLaneReceipt(lane, identity, raw, true)));
    }
  }
  const check = (expected = identity) => checkContracts(root, expected);
  check.root = root;
  return check;
}

test('accepts all independently required successful contracts', (t) => {
  assert.equal(checkFixture(t, reports())(), expectedContracts);
});

for (const file of ['validation.tap', 'browser.json', 'cache-upgrade-report.json', 'package.json', 'node.tap', 'i18n/vitest.json', 'editor/vitest.json', 'editor/driver.json']) {
  test(`rejects missing ${file} even when other reports pass`, (t) => {
    const files = reports();
    delete files[file];
    assert.throws(checkFixture(t, files), /ENOENT|report/i);
  });
  test(`rejects empty ${file}`, (t) => {
    const files = reports();
    files[file] = '';
    assert.throws(checkFixture(t, files));
  });
}

test('rejects a filtered-out editor contract', (t) => {
  const files = reports();
  files['editor/vitest.json'] = nativeVitest(contractInventory.editorUnit.required.slice(1));
  assert.throws(checkFixture(t, files), /missing|required/i);
});

for (const required of contractInventory.editorDrivers.required) {
  test(`rejects a filtered-out editor browser driver: ${required.title}`, (t) => {
    const files = reports();
    files['editor/driver.json'].suites[0].specs = files['editor/driver.json'].suites[0].specs.filter(spec => spec.title !== required.title);
    assert.throws(checkFixture(t, files), /editorDrivers required contract/i);
  });
}

for (const mutation of [
  spec => { spec.tests[0].status = 'skipped'; },
  spec => { spec.tests[0].results[0].status = 'failed'; },
  spec => { spec.tests[0].results.push({ status: 'passed' }); },
  spec => { spec.tests[0].expectedStatus = 'skipped'; },
  spec => { spec.tests[0].projectName = 'firefox'; },
]) {
  test('rejects an unsuccessful or incompatible editor browser result', (t) => {
    const files = reports();
    mutation(files['editor/driver.json'].suites[0].specs[0]);
    assert.throws(checkFixture(t, files), /editorDrivers/i);
  });
}

test('rejects duplicate and unregistered editor browser drivers', (t) => {
  for (const extra of [contractInventory.editorDrivers.required[0].title, 'unregistered driver']) {
    const files = reports();
    const spec = structuredClone(files['editor/driver.json'].suites[0].specs[0]);
    spec.title = extra;
    files['editor/driver.json'].suites[0].specs.push(spec);
    assert.throws(checkFixture(t, files), /editorDrivers/i);
  }
});

test('editor browser evidence rejects changed or missing receipt and changed report', (t) => {
  const check = checkFixture(t, reports());
  assert.equal(check(), expectedContracts);
  const receiptPath = join(check.root, 'test-results/lane-provenance/editorDrivers.json');
  const original = readFileSync(receiptPath, 'utf8');
  rmSync(receiptPath);
  assert.throws(check, /ENOENT|editorDrivers/i);
  writeFileSync(receiptPath, original);
  const reportPath = join(check.root, 'test-results/editor/driver.json');
  writeFileSync(reportPath, readFileSync(reportPath, 'utf8') + '\n');
  assert.throws(check, /Unbound editorDrivers/i);
});

test('editor producer binds both reports and leaves no receipts when one is missing', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'editor-lane-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => spawnSync('/usr/bin/git', args, { cwd: root, encoding: 'utf8' });
  assert.equal(git('init', '-q').status, 0);
  assert.equal(git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture').status, 0);
  const sourceSha = git('rev-parse', 'HEAD').stdout.trim();
  writeFileSync(join(root, '.gitignore'), 'test-results/\n');
  mkdirSync(join(root, '.yarn/releases'), { recursive: true });
  mkdirSync(join(root, 'test-results/editor'), { recursive: true });
  mkdirSync(join(root, 'test-results/lane-provenance'), { recursive: true });
  writeFileSync(join(root, '.yarn/releases/yarn-4.19.0.cjs'), "const fs=require('fs');fs.writeFileSync('test-results/editor/vitest.json','jasmine');if(!process.env.OMIT_DRIVER)fs.writeFileSync('test-results/editor/driver.json','driver');");
  const run = { sourceSha, runId: identity.invocationId, attempt: '1', invocationId: identity.invocationId, sourceSnapshot: sourceSnapshot(root) };
  writeFileSync(join(root, 'test-results/lane-provenance/run.json'), JSON.stringify(run));
  const env = { ...process.env, GITHUB_SHA: '', GITHUB_RUN_ID: '', GITHUB_RUN_ATTEMPT: '', CORE_EVIDENCE_RUN_ID: identity.invocationId };
  const script = fileURLToPath(new URL('../scripts/run-evidence-lane.mjs', import.meta.url));
  const invoke = (extra = {}) => spawnSync(process.execPath, [script, 'editorUnit', 'test:editor'], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8' });
  const receipt = name => join(root, 'test-results/lane-provenance', `${name}.json`);
  assert.equal(invoke().status, 0);
  for (const name of ['editorUnit', 'editorDrivers']) assert.equal(JSON.parse(readFileSync(receipt(name), 'utf8')).completed, true);
  assert.notEqual(invoke({ OMIT_DRIVER: '1' }).status, 0);
  for (const name of ['editorUnit', 'editorDrivers']) assert.throws(() => readFileSync(receipt(name)), /ENOENT/);
});

test('rejects an unregistered editor contract from the aggregate report', (t) => {
  const files = reports();
  files['editor/vitest.json'] = nativeVitest([...contractInventory.editorUnit.required, 'Unreviewed editor contract']);
  assert.throws(checkFixture(t, files), /editorUnit unregistered contract/i);
});

test('editor receipt cannot be reused after its report changes', (t) => {
  const check = checkFixture(t, reports());
  assert.equal(check(), expectedContracts);
  const file = join(check.root, 'test-results/editor/vitest.json');
  writeFileSync(file, readFileSync(file, 'utf8') + '\n');
  assert.throws(check, /Unbound editorUnit/);
});

test('rejects an unsuccessful editor contract', (t) => {
  const files = reports();
  files['editor/vitest.json'].tests[0].status = 'fail';
  assert.throws(checkFixture(t, files), /Vitest|contract/i);
});

for (const name of unitNames) {
  test(`rejects a filtered-out unit contract: ${name}`, (t) => {
    const files = reports();
    files['validation.tap'] = nativeTap(unitNames.filter((value) => value !== name));
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

for (const outcome of ['not ok 1', 'ok 1 # SKIP', 'ok 1 # TODO']) {
  test(`rejects unsuccessful native TAP outcome ${outcome}`, (t) => {
    const files = reports();
    files['validation.tap'] = files['validation.tap'].replace(`ok 1 - ${unitNames[0]}`, outcome.startsWith('not') ? `not ok 1 - ${unitNames[0]}` : `ok 1 - ${unitNames[0]} ${outcome.slice(5)}`);
    assert.throws(checkFixture(t, files), /pass|skip|todo|contract/i);
  });
}

test('rejects truncated TAP without a complete plan', (t) => {
  const files = reports();
  files['validation.tap'] = files['validation.tap'].replace(`1..${unitNames.length}\n`, '');
  assert.throws(checkFixture(t, files), /plan|TAP/i);
});

test('rejects duplicate native outcomes', (t) => {
  const files = reports();
  files['validation.tap'] = nativeTap([...unitNames, unitNames[0]]);
  assert.throws(checkFixture(t, files), /duplicate|once/i);
});

for (const status of ['failed', 'skipped', 'timedOut', 'interrupted']) {
  test(`rejects browser result ${status}`, (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs[0].tests[0].results[0].status = status;
    assert.throws(checkFixture(t, files), /pass|contract/i);
  });
}

for (const replacement of [[], [{ title: 'a different passing journey', tests: [{ projectName: 'chromium', expectedStatus: 'passed', status: 'expected', results: [{ status: 'passed' }] }] }]]) {
  test('rejects an excluded browser journey despite an otherwise green report', (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs = replacement;
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

for (const title of i18nJourneys.slice(-4)) {
  test(`rejects a missing ${title} result`, (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter((spec) => spec.title !== title);
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

for (const title of accessibilityJourneys) {
  test(`rejects a missing accessibility browser contract: ${title}`, (t) => {
    const data = reports();
    data['browser.json'].suites[0].specs = data['browser.json'].suites[0].specs.filter((spec) => spec.title !== title);
    assert.throws(checkFixture(t, data), /missing|required/i);
  });
}

for (const title of sessionDialogJourneys) {
  test(`rejects a missing session dialog browser contract: ${title}`, (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter((spec) => spec.title !== title);
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

for (const title of dueDateJourneys) {
  test(`rejects a missing due-date browser contract: ${title}`, (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter((spec) => spec.title !== title);
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

for (const title of validationJourneys) {
  test(`rejects a missing validation browser contract: ${title}`, (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter((spec) => spec.title !== title);
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
  test(`rejects a skipped validation browser contract: ${title}`, (t) => {
    const files = reports();
    files['browser.json'].suites[0].specs.find((spec) => spec.title === title).tests[0].results[0].status = 'skipped';
    assert.throws(checkFixture(t, files), /pass|contract/i);
  });
}

test('rejects missing contact keyboard and accessibility evidence', (t) => {
  const files = reports();
  files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter((spec) => spec.title !== 'contact links are keyboard reachable and remain accessible through data changes');
  assert.throws(checkFixture(t, files), /contact links are keyboard reachable/);
});

test('rejects expected browser failure and empty attempts', (t) => {
  for (const change of [{ expectedStatus: 'failed' }, { results: [] }]) {
    const files = reports();
    Object.assign(files['browser.json'].suites[0].specs[0].tests[0], change);
    assert.throws(checkFixture(t, files), /pass|contract/i);
  }
});

test('rejects browser global errors', (t) => {
  const files = reports();
  files['browser.json'].errors.push({ message: 'worker crashed' });
  assert.throws(checkFixture(t, files), /error/i);
});

for (const id of packageIds) {
  test(`rejects missing package contract ${id}`, (t) => {
    const files = reports();
    files['package.json'].tests = files['package.json'].tests.filter((entry) => entry.id !== id);
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

test('rejects unsuccessful package checks, empty checks, and invalid artifact hashes', (t) => {
  for (const change of [
    { tests: [{ id: packageIds[0], status: 'failed' }] },
    { tests: [] },
    { package: { sha256: '' } },
    { schemaVersion: 2 },
  ]) {
    const files = reports();
    Object.assign(files['package.json'], change);
    assert.throws(checkFixture(t, files));
  }
});

for (const file of ['browser.json', 'package.json']) {
  test(`rejects malformed ${file}`, (t) => {
    const files = reports();
    files[file] = '{broken';
    assert.throws(checkFixture(t, files));
  });
}

test('accepts a real native node:test TAP stream', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'core-native-tap-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, 'native.test.mjs');
  writeFileSync(file, `import { test } from 'node:test';\nfor (const name of ${JSON.stringify(unitNames)}) test(name, () => {});`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  const files = reports();
  files['validation.tap'] = result.stdout;
  assert.equal(checkFixture(t, files)(), expectedContracts);
});

for (const file of ['browser.json', 'package.json']) {
  test(`rejects duplicate required outcomes in ${file}`, (t) => {
    const files = reports();
    if (file === 'browser.json') files[file].suites[0].specs.push(files[file].suites[0].specs[0]);
    else files[file].tests.push(files[file].tests[0]);
    assert.throws(checkFixture(t, files), /duplicate|once/i);
  });
}

test('rejects contradictory nonzero native TAP failure summaries', (t) => {
  for (const summary of ['fail', 'cancelled', 'skipped', 'todo']) {
    const files = reports();
    files['validation.tap'] += `# ${summary} 1\n`;
    assert.throws(checkFixture(t, files), /pass|TAP|report/i);
  }
});

test('rejects a passing same-title journey from the wrong project', (t) => {
  const files = reports();
  files['browser.json'].suites[0].specs[0].tests[0].projectName = 'firefox';
  assert.throws(checkFixture(t, files), /missing|required/i);
});

test('rejects an absent or empty browser project name', (t) => {
  for (const projectName of [undefined, '']) {
    const files = reports();
    files['browser.json'].suites[0].specs[0].tests[0].projectName = projectName;
    assert.throws(checkFixture(t, files), /contract|missing|required/i);
  }
});

for (const name of nodeNames) {
  test(`rejects a filtered-out Node contract: ${name}`, (t) => {
    const files = reports();
    files['node.tap'] = nativeTap(nodeNames.filter((value) => value !== name));
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}

for (const outcome of ['not ok', 'SKIP', 'TODO']) {
  test(`rejects a ${outcome} native Node outcome`, (t) => {
    const files = reports();
    files['node.tap'] = files['node.tap'].replace(`ok 1 - ${nodeNames[0]}`,
      outcome === 'not ok' ? `not ok 1 - ${nodeNames[0]}` : `ok 1 - ${nodeNames[0]} # ${outcome}`);
    assert.throws(checkFixture(t, files), /pass|TAP|contract/i);
  });
}

test('rejects inconsistent or interrupted native Node reports', (t) => {
  for (const change of [
    (tap) => tap.replace(`1..${nodeNames.length}\n`, ''),
    (tap) => tap.replace(`1..${nodeNames.length}`, `1..${nodeNames.length + 1}`),
    (tap) => tap.replace(`# tests ${nodeNames.length}`, `# tests ${nodeNames.length + 1}`),
    (tap) => tap.replace(`# pass ${nodeNames.length}`, `# pass ${nodeNames.length - 1}`),
    (tap) => tap.replace('# fail 0', '# fail 1'),
    (tap) => tap.replace('# cancelled 0', '# cancelled 1'),
    (tap) => tap.replace('# skipped 0', '# skipped 1'),
    (tap) => tap.replace('# todo 0', '# todo 1'),
    (tap) => tap.replace('# suites 0', '# suites 1'),
    (tap) => tap.replace('# fail 0\n', ''),
    (tap) => `${tap}# pass ${nodeNames.length}\n`,
    (tap) => `${tap}Bail out! interrupted\n`,
    (tap) => tap.replace('ok 2 - ', 'ok 1 - '),
    (tap) => tap.replace('ok 2 - ', '    ok 2 - '),
  ]) {
    const files = reports();
    files['node.tap'] = change(files['node.tap']);
    assert.throws(checkFixture(t, files), /TAP|pass|report|missing|required/i);
  }
});

test('rejects duplicate native Node contracts even with consistent totals', (t) => {
  const files = reports();
  files['node.tap'] = nativeTap([...nodeNames, nodeNames[0]]);
  assert.throws(checkFixture(t, files), /duplicate|once/i);
});

test('accepts the real native Node report without transforming it', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'core-native-node-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, 'native.test.mjs');
  writeFileSync(file, `import { test } from 'node:test';\nfor (const name of ${JSON.stringify(nodeNames)}) test(name, () => {});`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  const files = reports();
  files['node.tap'] = result.stdout;
  assert.equal(checkFixture(t, files)(), expectedContracts);
});

for (const status of ['fail', 'skip', 'unknown']) {
  test(`rejects a ${status} native Vitest outcome`, (t) => {
    const files = reports();
    files['i18n/vitest.json'].tests[0].status = status;
    assert.throws(checkFixture(t, files), /pass|Vitest|report/i);
  });
}

test('rejects incomplete, global-error and empty Vitest receipts', (t) => {
  for (const mutate of [
    report => { report.complete = false; },
    report => { report.errors.push('browser error'); },
    report => { report.tests = []; },
    report => { report.runner = 'jasmine'; },
    report => { report.vitestVersion = '0.0.0'; },
    report => { report.consoleErrors.push({ taskId: 'test-1', content: 'Unexpected browser error' }); },
    report => { report.tests.push({ ...report.tests[0] }); }
  ]) {
    const files = reports(); mutate(files['i18n/vitest.json']);
    assert.throws(checkFixture(t, files), /Vitest|report/i);
  }
});

test('accepts the malformed user-details log from the Toolkit history fallback contract', () => {
  const fullName = 'Case history display migration contract renders the event list and updates the visible details after pointer and keyboard selection';
  const content = `{
  "context": {
    "errorName": "SyntaxError",
  },
  "level": "error",
  "message": "safeJsonParse failed to parse JSON.",
  "timestamp": "2026-12-09T21:00:00.000Z",
}`;
  const report = nativeVitest([fullName]);
  report.tests = report.tests.map(test => ({ ...test, taskId: 'history-fallback' }));
  report.consoleErrors.push({ taskId: 'history-fallback', content });

  assert.deepEqual(vitestOutcomes(JSON.stringify(report)), [{ id: fullName, passed: true }]);
});

test('rejects each omitted i18n contract even when native totals agree', (t) => {
  for (const name of i18nNames) {
    const files = reports(); const report = files['i18n/vitest.json'];
    report.tests = report.tests.filter(entry => entry.fullName !== name);
    assert.throws(checkFixture(t, files), /missing|required|Vitest|report/i);
  }
});

for (const name of cacheJourneys) {
  test(`rejects a filtered-out cache upgrade contract: ${name}`, (t) => {
    const files = reports();
    files['cache-upgrade-report.json'].suites[0].specs = files['cache-upgrade-report.json'].suites[0].specs.filter((spec) => spec.title !== name);
    assert.throws(checkFixture(t, files), /missing|required/i);
  });
}


test('rejects malformed Vitest JSON, duplicate outcomes and wrong runner identity', (t) => {
  for (const mutate of [
    report => { report.runner = 'jasmine'; },
    report => { report.tests.push({ ...report.tests[0] }); },
    report => { report.tests[0].fullName = ''; }
  ]) {
    const files = reports(); mutate(files['i18n/vitest.json']); assert.throws(checkFixture(t, files));
  }
  for (const malformed of ['<!-- test passed -->', '{"schemaVersion":1,', '{}', 'null', '[]']) {
    const files = reports(); files['i18n/vitest.json'] = malformed; assert.throws(checkFixture(t, files));
  }
});

test('rejects missing or altered candidate and missing identity', (t) => {
  for (const mutate of [
    files => delete files['package.json'].package.sourceSha,
    files => files['package.json'].package.sha256 = 'b'.repeat(64),
    files => files['package.json'].package.dirty = 'false',
  ]) {
    const files = reports(); mutate(files);
    assert.throws(checkFixture(t, files));
  }
});

test('rejects a replay with absent or different expected identity', (t) => {
  const check = checkFixture(t, reports());
  assert.throws(() => checkContracts(check.root));
  for (const expected of [null, {...identity, sourceSha: 'b'.repeat(40)}, {...identity, runId: 'other'}, {...identity, attempt: '2'}]) {
    assert.throws(() => check(expected));
  }
});


test('rejects missing and altered candidate bytes', (t) => {
  for (const bytes of [null, 'altered']) {
    const check = checkFixture(t, reports());
    const path = join(check.root, 'test-results/package-evidence/candidate.tgz');
    if (bytes === null) rmSync(path); else writeFileSync(path, bytes);
    assert.throws(check);
  }
});

test('rejects missing or altered counterpart archive after its package receipt is created', t => {
  for (const bytes of [null, 'changed counterpart']) {
    const check = checkFixture(t, reports());
    assert.equal(check(), expectedContracts);
    const file = join(check.root, counterpartArchive);
    if (bytes === null) rmSync(file); else writeFileSync(file, bytes);
    assert.throws(check, /counterpart|ENOENT/i);
  }
});

test('rejects missing or changed counterpart helper evidence after its package receipt is created', t => {
  for (const changed of [null, { ...counterpartProof(), upstreamCommit: '0'.repeat(40) }]) {
    const check = checkFixture(t, reports());
    assert.equal(check(), expectedContracts);
    const file = join(check.root, counterpartEvidence);
    if (changed === null) rmSync(file); else writeFileSync(file, JSON.stringify(changed));
    assert.throws(check, /counterpart|ENOENT/i);
  }
});

const counterpartMutations = {
  'missing proof': pkg => { delete pkg.translationCounterpart; },
  'wrong schema': pkg => { pkg.translationCounterpart.schemaVersion = 2; },
  'wrong repository': pkg => { pkg.translationCounterpart.repository = 'https://example.invalid/other.git'; },
  'wrong upstream reference': pkg => { pkg.translationCounterpart.upstreamCommit = '0'.repeat(40); },
  'wrong profile hash': pkg => { pkg.translationCounterpart.profileSha256 = '0'.repeat(64); },
  'missing source input': pkg => { delete pkg.translationCounterpart.sourceFiles['LICENCE']; },
  'wrong source input hash': pkg => { pkg.translationCounterpart.sourceFiles['index.mjs'] = '0'.repeat(64); },
  'wrong packed input hash': pkg => { pkg.translationCounterpart.packedFiles['package/index.mjs'] = '0'.repeat(64); },
  'extra packed input': pkg => { pkg.translationCounterpart.packedFiles['package/extra.mjs'] = '0'.repeat(64); },
  'malformed archive hash': pkg => { pkg.translationCounterpart.sha256 = 'not-a-hash'; },
};
for (const [name, mutate] of Object.entries(counterpartMutations)) {
  test(`rejects counterpart ${name} even with matching native report receipts`, t => {
    const files = reports();
    mutate(files['package.json'].package);
    assert.throws(checkFixture(t, files), /counterpart/i);
  });
}

function nativeReplayFixtures(root) {
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const write = (path, value) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), value); };
  const lanes = ['unit', 'refDataUnit', 'locationUnit', 'windowUnit', 'cookieUnit', 'cookieBannerUnit', 'featureToggleUnit', 'roleUnit', 'nodeUnit', 'nodeServerUnit', 'i18nUnit', 'editorUnit'];
  for (const lane of lanes) {
    const { report, required } = contractInventory[lane];
    const xmlPath = ['i18nUnit', 'editorUnit'].includes(lane) ? `${report}.xml` : `test-results/native-junit/${lane}.xml`;
    const xml = `<testsuites>${required.map(id => `<testcase classname="fixture" name="${escape(id)}"/>`).join('')}</testsuites>`;
    write(xmlPath, xml);
    write(`test-results/native-junit/${lane}.receipt.json`, JSON.stringify({ schemaVersion: 1, completed: true, lane, ...identity, cases: required.length,
      native: { path: report, sha256: hash(readFileSync(join(root, report))) }, junit: { path: xmlPath, sha256: hash(xml) } }));
  }
  write('test-results/native-junit/build-watch-support.xml', '<testsuites><testcase classname="fixture" name="watch support"/></testsuites>');
}

test('replay CLI requires a complete unique argument set', (t) => {
  const check = checkFixture(t, reports());
  nativeReplayFixtures(check.root);
  const cli = new URL('../scripts/check-contracts.mjs', import.meta.url).pathname;
  const args = ['--report-root', check.root, '--source-sha', identity.sourceSha, '--run-id', identity.runId, '--attempt', identity.attempt];
  assert.equal(spawnSync(process.execPath, [cli, ...args]).status, 0);
  for (const invalid of [args.slice(0, -2), [...args, '--attempt', '1'], [...args, '--unknown', 'x'], [...args.slice(0, -1), '2']]) {
    assert.notEqual(spawnSync(process.execPath, [cli, ...invalid]).status, 0);
  }
  rmSync(join(check.root, 'test-results/lane-provenance/completion.json'));
  const incomplete = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.notEqual(incomplete.status, 0);
  assert.match(incomplete.stderr, /completion/);
  const provisional = spawnSync(process.execPath, [new URL('../scripts/check-lane-contracts.mjs', import.meta.url).pathname, ...args], { encoding: 'utf8' });
  assert.equal(provisional.status, 0, provisional.stderr);
  assert.match(provisional.stdout, /Provisional.*Full test:all completion and acceptance have NOT been verified/);
  assert.equal(existsSync(join(check.root, 'test-results/lane-provenance/completion.json')), false);
});

test('extra passing Vitest cases require registration and failed cases remain rejected', (t) => {
  const files = reports(); const report = files['i18n/vitest.json'];
  report.tests.push({ fullName: 'additional real test', status: 'pass' });
  assert.throws(checkFixture(t, files), /i18nUnit unregistered contract/);
  report.tests.at(-1).status = 'fail';
  assert.throws(checkFixture(t, files), /Vitest|report/i);
});

test('native Vitest metadata cannot inject fake outcome names', (t) => {
  const files = reports();
  files['i18n/vitest.json'].tests[0].description = '<testcase name="fake"/><script>pass</script>';
  assert.equal(checkFixture(t, files)(), expectedContracts);
});

test('identity uses complete CI context and rejects a partial context', () => {
  const module = new URL('../scripts/evidence-identity.mjs', import.meta.url).href;
  const script = `import { currentIdentity } from ${JSON.stringify(module)}; console.log(JSON.stringify(currentIdentity(process.cwd())));`;
  const env = { ...process.env, GITHUB_SHA: identity.sourceSha, GITHUB_RUN_ID: identity.runId, GITHUB_RUN_ATTEMPT: identity.attempt };
  const complete = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8' });
  assert.equal(complete.status, 0, complete.stderr);
  const value = JSON.parse(complete.stdout);
  assert.deepEqual({ sourceSha: value.sourceSha, runId: value.runId, attempt: value.attempt }, { sourceSha: identity.sourceSha, runId: identity.runId, attempt: identity.attempt });
  assert.equal(typeof value.dirty, 'boolean');
  delete env.GITHUB_RUN_ATTEMPT;
  assert.notEqual(spawnSync(process.execPath, ['--input-type=module', '-e', script], { env }).status, 0);
});

test('the contract gate rejects report bytes rebound from another run', (t) => {
  const check = checkFixture(t, reports());
  assert.equal(check(), expectedContracts);
  const report = join(check.root, 'test-results/node.tap');
  const original = readFileSync(report, 'utf8');
  writeFileSync(report, original + '# another run\n');
  assert.throws(check, /Unbound nodeUnit/);
  writeFileSync(report, original);
  assert.equal(check(), expectedContracts);
  const runPath = join(check.root, 'test-results/lane-provenance/run.json');
  writeFileSync(runPath, JSON.stringify({ ...identity, invocationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }));
  assert.throws(check, /Unbound/);
});

for (const [lane, names] of Object.entries(addedLaneNames)) {
  test(`missing ${lane} case fails the required evidence gate`, t => {
    const files = reports();
    const report = contractInventory[lane].report.replace(/^test-results\//, '');
    files[report] = nativeTap(names.slice(1));
    assert.throws(() => checkFixture(t, files)(), /Missing|required|contract/i);
  });
}

for (const title of addedBrowserJourneys) {
  test(`missing browser contract ${title} fails the required evidence gate`, t => {
    const files = reports();
    files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter(spec => spec.title !== title);
    assert.throws(() => checkFixture(t, files)(), /Missing|required|contract/i);
  });
}

test('missing migrated Jest case cannot satisfy the required feature gate', t => {
  const files = reports(), report = files['node-server.json'];
  report.testResults[0].assertionResults.pop();
  report.numPassedTests -= 1;
  report.numTotalTests -= 1;
  assert.throws(checkFixture(t, files), /nodeServerUnit required contract/);
});

test('Jest receipt is required and changed report bytes cannot reuse it', t => {
  const check = checkFixture(t, reports());
  assert.equal(check(), expectedContracts);
  const file = join(check.root, 'test-results/node-server.json');
  writeFileSync(file, readFileSync(file, 'utf8') + '\n');
  assert.throws(check, /Unbound nodeServerUnit/);
  rmSync(join(check.root, 'test-results/lane-provenance/nodeServerUnit.json'));
  assert.throws(check, /nodeServerUnit\.json/);
});

for (const status of ['pending', 'todo', 'failed', 'disabled']) {
  test(`a ${status} migrated Jest assertion cannot leave a verified feature report`, t => {
    const files = reports();
    files['node-server.json'].testResults[0].assertionResults[0].status = status;
    assert.throws(checkFixture(t, files), /Jest/);
  });
}

test('new server cases require inventory and feature review before the gate can pass', t => {
  const files = reports(), report = files['node-server.json'];
  const extra = structuredClone(report.testResults[0].assertionResults[0]);
  extra.ancestorTitles = [];
  extra.title = extra.fullName = 'new unreviewed server case';
  report.testResults[0].assertionResults.push(extra);
  report.numPassedTests += 1;
  report.numTotalTests += 1;
  assert.throws(checkFixture(t, files), /nodeServerUnit unregistered contract/);
});

test('new package cases require inventory and feature review before the gate can pass', t => {
  const files = reports();
  files['package.json'].tests.push({ id: 'package.new-unreviewed-case', status: 'passed' });
  assert.throws(checkFixture(t, files), /package unregistered contract/);
});

test('new unit cases require inventory and feature review before the gate can pass', t => {
  const files = reports();
  files['validation.tap'] = nativeTap([...unitNames, 'new unreviewed unit case']);
  assert.throws(checkFixture(t, files), /unit unregistered contract/);
});

test('new browser cases require inventory and feature review before the gate can pass', t => {
  const files = reports();
  const extra = structuredClone(files['browser.json'].suites[0].specs[0]);
  extra.title = 'new unreviewed browser case';
  files['browser.json'].suites[0].specs.push(extra);
  assert.throws(checkFixture(t, files), /browser unregistered contract/);
});

test('installed search requires every passing Chromium case once in any order', () => {
  const titles = [
    'installed Case list retains keyboard selection, consumer sorting and paging outputs',
    'installed Case search sorts rows locally, follows the case route and handles empty results',
    'installed search client and pagination builder preserve host HTTP and loading contracts',
    'ordinary installed results defer advanced readers and history loads without sibling or host vendor chunks'
  ];
  const file = 'tests/package/search-results/browser.spec.mjs';
  const cases = titles.map(title => ({ id: JSON.stringify(['chromium', title]), file, passed: true }));
  const reversed = Object.freeze([...cases].reverse());
  assertInstalledSearchOutcomes(reversed);
  const [first, ...rest] = cases;
  for (const invalid of [
    rest,
    [...cases, first],
    [rest[0], ...rest],
    [{ ...first, passed: false }, ...rest],
    [{ id: JSON.stringify(['firefox', titles[0]]), file, passed: true }, ...rest],
    [{ ...first, passed: false, retries: 1 }, ...rest],
    [{ ...first, file: 'tests/package/query-qualification/browser.spec.mjs' }, ...rest]
  ]) {
    assert.throws(() => assertInstalledSearchOutcomes(invalid), assert.AssertionError);
  }
});


for (const title of visualInputJourneys) {
  test(`rejects a missing required visual contract: ${title}`, t => {
    const files = reports();
    files['browser.json'].suites[0].specs = files['browser.json'].suites[0].specs.filter(spec => spec.title !== title);
    assert.throws(checkFixture(t, files), /browser required contract must occur exactly once/);
  });
  test(`rejects a failed required visual contract: ${title}`, t => {
    const files = reports();
    files['browser.json'].suites[0].specs.find(spec => spec.title === title).tests[0].results[0].status = 'failed';
    assert.throws(checkFixture(t, files), /browser contract did not pass/);
  });
}


test('passing product lanes cannot accept a suite without final completion evidence', t => {
  const check = checkFixture(t, reports());
  rmSync(join(check.root, 'test-results/lane-provenance/completion.json'));
  assert.throws(check, /completion/i);
});

for (const [field, value] of Object.entries({ completed: false, scope: 'test:unit', invocationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sourceSnapshot: 'c'.repeat(64) })) {
  test(`suite completion rejects mismatched ${field}`, t => {
    const check = checkFixture(t, reports());
    writeFileSync(join(check.root, 'test-results/lane-provenance/completion.json'), JSON.stringify({ schemaVersion: 1, scope: 'test:all', completed: true, ...identity, [field]: value }));
    assert.throws(check, /completion/i);
  });
}


test('the single-entry Yarn replay command forwards the complete artifact identity to both evidence gates', t => {
  const check = checkFixture(t, reports());
  nativeReplayFixtures(check.root);
  const project = mkdtempSync(join(tmpdir(), 'core-replay-yarn-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../scripts/check-contracts.mjs', import.meta.url));
  const quotedCli = `'${cli.replaceAll("'", "'\\''")}'`;
  const manifest = { name: 'core-replay-fixture', private: true, packageManager: 'yarn@4.19.0', scripts: { 'check:contracts': `node ${quotedCli}` } };
  writeFileSync(join(project, 'package.json'), JSON.stringify(manifest));
  const yarn = fileURLToPath(new URL('../.yarn/releases/yarn-4.19.0.cjs', import.meta.url));
  const env = { ...process.env, YARN_NODE_LINKER: 'node-modules', YARN_ENABLE_NETWORK: '0', YARN_ENABLE_TELEMETRY: '0', YARN_ENABLE_IMMUTABLE_INSTALLS: 'false', YARN_ENABLE_SCRIPTS: 'false' };
  const installed = spawnSync(process.execPath, [yarn, 'install', '--mode=skip-build'], { cwd: project, env, encoding: 'utf8' });
  assert.equal(installed.status, 0, installed.stderr + installed.stdout);
  const args = ['check:contracts', '--report-root', check.root, '--source-sha', identity.sourceSha, '--run-id', identity.runId, '--attempt', identity.attempt];
  const result = spawnSync(process.execPath, [yarn, ...args], { cwd: project, env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /Completed suite contracts passed: .*native JUnit verified/);
  rmSync(join(check.root, 'test-results/native-junit/refDataUnit.receipt.json'));
  assert.notEqual(spawnSync(process.execPath, [yarn, ...args], { cwd: project, env, encoding: 'utf8' }).status, 0);
});

for (const [field, value] of Object.entries({ invocationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sourceSnapshot: 'c'.repeat(64), dirty: true })) {
  test(`suite completion honors the caller's expected ${field}`, t => {
    const check = checkFixture(t, reports());
    assert.throws(() => check({ ...identity, [field]: value }), /completion/i);
  });
}

for (const [lane, report] of [['browser', 'browser.json'], ['cacheBrowser', 'cache-upgrade-report.json'], ['editorDrivers', 'editor/driver.json']]) {
  test(`${lane} cannot substitute a passing same-title journey from another source file`, t => {
    const files = reports();
    files[report].suites[0].specs[0].file = 'different/source.spec.mjs';
    assert.throws(checkFixture(t, files), /file|source/i);
  });
}


for (const [lane, report] of [['browser', 'browser.json'], ['cacheBrowser', 'cache-upgrade-report.json'], ['editorDrivers', 'editor/driver.json']]) {
  test(`${lane} rejects evidence without a spec source file`, t => {
    const files = reports();
    delete files[report].suites[0].specs[0].file;
    assert.throws(checkFixture(t, files), /file|source/i);
  });
}
