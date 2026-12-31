const assert = require('node:assert/strict');
const { test } = require('node:test');
const { snapshotInventory, summarize, render } = require('./required-browser-evidence.cjs');
const config = { configFile: '/repo/tests/browser/playwright.config.mjs', rootDir: '/repo/tests' };
const contracts = [
  { projectName: 'chromium', title: 'first', feature: 'validation', file: 'tests/browser/validation/fixture.spec.mjs' },
  { projectName: 'chromium', title: 'second', feature: 'validation', file: 'tests/browser/validation/fixture.spec.mjs' },
  { projectName: 'chromium', title: 'third', feature: 'contact', file: 'tests/browser/validation/fixture.spec.mjs' },
];
const scenario = (title, status, outcome = status === 'passed' ? 'expected' : status === 'skipped' ? 'skipped' : 'unexpected') => ({ title, location: { file: '/repo/tests/browser/validation/fixture.spec.mjs' }, parent: { project: () => ({ name: 'chromium' }) }, expectedStatus: status === 'skipped' ? 'skipped' : 'passed', results: status ? [{ status }] : [], outcome: () => outcome });
const suite = (...tests) => ({ allTests: () => tests });

test('filtered, skipped, failed and duplicate required tests remain distinct', () => {
  const snapshot = snapshotInventory(contracts, config);
  const counts = summarize(snapshot, suite(scenario('first', 'passed'), scenario('second', 'skipped')));
  assert.deepEqual(counts.get('validation'), { passed: 1, failed: 0, skipped: 1, missing: 0, duplicate: 0 });
  assert.equal(counts.get('contact').missing, 1);
  const mixed = summarize(snapshot, suite(scenario('first', 'failed'), scenario('first', 'passed'), scenario('second', 'passed'), scenario('third', 'failed')));
  assert.equal(mixed.get('validation').duplicate, 1);
  assert.equal(mixed.get('contact').failed, 1);
});
test('retries and unrun tests cannot appear passed; inventory snapshot is immutable', () => {
  const snapshot = snapshotInventory(contracts, config);
  const retry = scenario('first', 'passed', 'flaky');
  retry.results = [{ status: 'failed' }, { status: 'passed' }];
  assert.equal(summarize(snapshot, suite(retry, scenario('second', null))).get('validation').failed, 1);
  assert.equal(summarize(snapshot, suite(retry, scenario('second', null))).get('validation').missing, 1);
  contracts[0].feature = 'changed';
  assert.equal(snapshot.inventory[0].feature, 'validation');
  contracts[0].feature = 'validation';
  assert.notEqual(snapshot.runId, snapshotInventory(contracts, config).runId);
});

test('malformed and duplicate inventory and absent suite do not yield success', () => {
  assert.throws(() => snapshotInventory([contracts[0], contracts[0]], config), /Duplicate/);
  assert.throws(() => snapshotInventory([{ ...contracts[0], feature: '' }], config), /Invalid/);
  const snapshot = snapshotInventory(contracts, config);
  assert.throws(() => summarize(snapshot, null), /unavailable/);
  assert.match(render(snapshot, null, true), /Summary unavailable/);
});

const reviewedContracts = `query-details|query details presents the query, response and follow-up as readable tables
query-details|query details shows the caseworker response name only to HMCTS and judiciary roles
query-details|query management preserves internal response details and blocks follow-up for a closed thread
query-details|query management keeps follow-up available to professional users and withholds responder identity
query-details|query management hides follow-up from judiciary users
query-details|query management sorts subjects in both directions and restores the list after hearing details
query-details|query management permits another follow-up for a configured service while the previous one awaits a response
query-details|query management withholds follow-up while a hearing query awaits its first response
query-details|query management withholds follow-up while a previous follow-up awaits a response
hmcts-shell|sub-navigation exposes its label, active page, item links and roundel
hmcts-shell|error summary focuses the summary, links to a present field and reports missing targets as text
hmcts-shell|clearing errors hides the summary and removes only the error title prefix
hmcts-shell|warning state does not expose an error summary or change the page title
hmcts-shell|HMCTS shell controls have no automated accessibility violations
hmcts-shell|main wrapper projects content, shows validation feedback and exposes event-only back as a button
hmcts-shell|main wrapper uses a route link when configured and still emits its back event
hmcts-shell|main wrapper renders its banner input and action buttons as keyboard-operable controls
hmcts-shell|primary navigation is limited to signed-in users and exposes active and inactive route links
hmcts-shell|main wrapper and primary navigation have no serious automated accessibility violations
toolkit-shell|Toolkit editor tabs select the route fragment and keep tab and panel state aligned
toolkit-shell|Toolkit editor tabs default to the first panel for absent and invalid fragments
toolkit-shell|Toolkit editor tabs expose accessible semantics and support keyboard navigation
toolkit-shell|Toolkit body entry renders its projected content
toolkit-shell|Toolkit Header entry renders solicitor branding and projected navigation accessibly
toolkit-shell|Toolkit Header entry preserves case-worker title and clears profile state before sign-out output
toolkit-shell|Toolkit footer renders solicitor content, projected links and the content information landmark
toolkit-shell|Toolkit footer renders case-worker contact values and projected links
toolkit-shell|Toolkit callback error shows warning styling through the alert service and clears
toolkit-shell|Toolkit alert entry renders its configured state and notification banner emits its link action
toolkit-shell|Toolkit shell entries have no serious automated accessibility violations
service-messages|a corrupt dismissal cookie does not hide service messages
service-messages|renders sanitized message and dismisses it with the keyboard across reloads
service-messages|keyboard dismissal preserves a sibling service message until it is dismissed too
service-messages|service messages have no automated accessibility violations
service-messages|L1 role filtering selects only eligible messages for caseworker-divorce
service-messages|L1 role filtering selects only eligible messages for caseworker-probate
service-messages|L1 role filtering selects only eligible messages for caseworker-civil
service-messages|L1 role filtering selects only eligible messages for none
service-messages|L1 a single wildcard message is eligible without user roles
service-messages|L1 date windows exclude future, expired and exact-start messages while including the exact end
service-messages|L1 dismissal cookies isolate message sets even when they contain the same message
service-messages|L1 service messages preserve safe bilingual markup and strip unsafe markup
service-messages|L1 standalone messages retain safe bilingual HTML and sanitize scripts, event handlers and javascript URLs
service-messages|L1 standalone keyboard dismissal emits the complete supplied key exactly once
service-messages|L1 invalid-start configuration excludes the banner and shows its exact warning
service-messages|L1 invalid-end configuration excludes the banner and shows its exact warning
service-messages|L1 inverted configuration excludes the banner and shows its exact warning
validation|keyboard checkbox toggles update real FormGroup validity and submitted errors
validation|CommonLib validator edge states render calendar radio and checkbox transitions
validation|validation keyboard traversal toggles roles and submits with Enter and Space
validation|validation initial exposes accessible roles and passes axe
validation|validation invalid-submit exposes accessible roles and passes axe
validation|validation valid exposes accessible roles and passes axe
validation|validation axe detects the label rule when a checkbox label is removed
validation|validator states retain semantic headings and keyboard-accessible transitions
validation|nested checkbox validator updates the diagnostic parent form validity and submitted errors
i18n|defaults to English and switches to Welsh with one translation request
i18n|locale switches reuse persisted translations across English and page reloads
i18n|a translation HTTP failure caches the source fallback by default
i18n|a malformed Welsh response falls back without caching and retries successfully
i18n|a late Welsh response preserves English and is reused after switching back
i18n|an explicit cache opt-out keeps a delayed failure uncached and permits a later retry
i18n|legacy cache mode reuses a delayed Welsh HTTP failure fallback without another POST
i18n|local gallery translates through its own synthetic service
i18n|local gallery demonstrates a synthetic service failure
i18n|local translation endpoint validates requests
spinner|spinner displays default, updated and translated text
spinner|spinner start and stop controls track the mounted component state
spinner|spinner stays visible until the last registered loading operation finishes
contact|contact details show optional fields and translate labels
contact|contact details translate text values and preserve phone, email, and contact destinations
case-reference|case reference formatting preserves links and handles drafts
contact|contact links are keyboard reachable and remain accessible through data changes
due-date|due-date displays urgency, date and accessible labels at cutoff boundaries
due-date|due-date updates urgency when thresholds change and high urgency wins
due-date|due-date translates visible and accessible labels
accessibility|accessibility statement selects the application context and exposes service links
accessibility|accessibility statement translates its visible heading
session-dialog|session dialog displays projected content and preserves close output
session-dialog|session dialog translates the sign-out message
session-dialog|session dialog passes serious accessibility checks
session-dialog|session dialog is modal and keeps keyboard focus away from background
session-dialog|destroying the dialog after its opener is removed does not restore focus to a detached node
session-dialog|nested modal restoration returns focus to its own opener
ui-primitives|banner renders and removes the configured success message and icon
ui-primitives|form label associates the field and retains optional heading variants
ui-primitives|heading label and banner use translated messages
ui-primitives|primitives pass scoped serious accessibility checks
ui-primitives|non-heading label preserves supplied text when language changes
session-dialog|session dialog remains visible when a long page is scrolled
session-dialog|session dialog keeps tall content reachable
session-dialog|session dialog with a large top offset remains usable in a short viewport
session-dialog|session dialog preserves the legacy viewport layout while using native modality
service-transitions|CommonLib cookie, loading and case sharing preserve transitions on one page
cookie|cookie service writes a strict cookie with the current default path and expiry
cookie|cookie deletion requires the matching real browser path and domain
cookie|cookie reads and prefix deletion preserve the legacy boundaries in a browser
window|window provider injects the real browser global without copying it
session-storage|session storage isolates tabs, persists across reload, supports remove-after-read, and clears synthetic state
feature-toggle-directive|feature directive shows at most one view and removes it when disabled
feature-toggle-directive|feature directive retains view state on repeated enable and recreates the view after disable
feature-toggle-directive|feature directive switches subscriptions and clears stale content while waiting
feature-toggle-directive|feature directive unsubscribes on removal and subscribes again on remount
feature-toggle-guard|feature guard allows a web route and redirects it when its flag is disabled
feature-toggle-guard|registration routes follow reciprocal feature expectations without a redirect loop
role-guard|role guard waits for initialized roles and redirects routes without a match
role-guard|role guard ALL mode requires every configured role
date-input|date input preserves validation and values across translations
date-input|date input has accessible keyboard reachable date fields
date-input|Toolkit date input preserves its initial ISO value and binds an edited ISO date
date-input|Toolkit date input rejects partial and cleared input then accepts correction
date-input|Toolkit date input displays exact date parts from valid and malformed initial values
date-input|Toolkit date input renders string and cleared day, month and year values
date-input|Toolkit date input initializes time parts only when mandatory and date-time are both enabled
date-input|Toolkit date input renders the supported year bounds in the actual form
date-time-input|Toolkit date-time field renders its mandatory value and propagates the edited ISO timestamp
date-time-input|Toolkit date-time field exposes its configured format in the accessible description
date-time-input|Toolkit mandatory date-time rejects an empty value and accepts a valid correction
session-error|session error page renders default content
session-error|session error page renders provided input values
session-error|session error page has an accessible main landmark and heading
search-location|keyboard search presents and selects a location
search-location|Gallery booking-and-base search sends stored base locations instead of bookable locations
search-location|location empty results recover to a new keyboard selection
search-location|location server failure clears stale results
search-location|LocationService sends the location search GET and exposes the returned location
search-location|LocationService exposes a location search GET 502 and clears stale results
search-location|location cached lookup deduplicates matching site names and reuses one service request
search-location|a caller supplied label gives the location search an accessible name
search-location|Core SearchLocation blocks legacy-incompatible keydown input unless the host opts in
search-location-accessibility-gap|unlabelled booking-style host exposes the existing accessible-name gap
search-location|explicit labels preserve caller context and distinct input identifiers
search-location|changing, clearing and removing a supplied label updates the input name
search-location|synthetic Welsh responses update explicit names without replacing an external label
search-location|blank opt-in preserves the external name and explicit text takes precedence
terms-display|terms display renders sanitized HTML and excludes unsafe attributes
terms-display|terms display treats plain text as text and handles unsupported MIME types
terms-display|terms display uses the shared translation service for language changes
terms-display|translated HTML is rendered through the shared SafeHtml directive
terms-confirmation|terms confirmation keeps its translation, review link and confirm event contract
terms-confirmation|terms confirmation translates content and passes an accessibility scan
gov-input|GOV.UK input connects its label and hint and updates the reactive form
gov-input|GOV.UK input associates an error and restores hint-only state
gov-input|non-heading label follows Welsh language
gov-input|two errors have one unique described-by target
gov-input|both validation messages contribute to the accessible description
gov-input|invalid input without messages does not reference a missing error
gov-input|invalid input with no hint or messages has no description target
gov-date-select|date updates validation as month and year change
gov-date-select|select changes the reactive form value
gov-date-select|fieldset exposes its legend, hint and projected content
gov-date-select|optional date accepts all empty parts but rejects an incomplete date
gov-date-select|rejects an impossible day and recovers when the month changes
gov-date-select|date errors describe the correct fieldset without duplicate or missing targets
gov-date-select|empty date and select messages never reference absent error elements
checkbox-list|checkbox list instances keep labels and selections independent
checkbox-list|checkbox list supports keyboard selection and select-all transitions
find-person|new input suppresses stale response and keyboard selection keeps latest person
find-person|resumed typing clears the selected person while retaining selection history
find-person|empty search preserves typed text and shows parent validation without selecting a person
find-person|FindPerson empty results recover to a new selection
find-person|FindPerson HTTP 500 replaces stale results with the empty contract
find-person|FindAPersonService excludes the assigned caseworker from the HTTP results
find-person|FindAPersonService exposes a caseworker network failure after a successful search
find-person|FindPerson waits for both all-role lookups before showing judicial-first results
find-person|a default lookup and explicitly identified instances keep input and description ids unique
find-person|one default and two explicitly identified instances expose only their own live descriptions
find-person|visible group error marks the input invalid even when not submitted
find-person|a submitted child-only invalid state marks input invalid without fabricating an error
find-person|one default and two distinct idValue instances have no automated WCAG violations in error state
find-person|changing idValue updates input and live description targets together
find-person|accessible name remains meaningful across delayed translation and language switches
find-person|failed translation retains original accessible phrase
find-person|missing phrase falls back to original accessible phrase
find-person|late Welsh translation cannot overwrite the selected English name
find-person|completed Welsh response replaces the English accessible name
find-person|whitespace-only translation falls back to a non-blank accessible name
find-person|retained parent control drives lookup before and after component recreation
task-lookups|task-name lookup rejects an old response after input changes
task-lookups|standalone work-type search has an accessible name
task-lookups|standalone work-type search preserves an external label
task-lookups|standalone work-type fallback follows the selected language
task-lookups|parent work-type search uses its configured and translated title
task-lookups|work-type lookup rejects an old response after input changes
task-lookups|task-name shows no-results only after an empty successful response
task-lookups|task-name reports a service failure and recovers on later input
task-lookups|work-type parent initializes disabled without an Angular error
task-lookups|task-name retained parent control emits after recreation
task-lookups|task-name uses its stable default and explicit ids while work-type retains legacy IDs
task-lookups|task-name exposes its hint as an accessible description
task-lookups|task-name descriptions follow rendered group errors and hints
task-lookups|task-name exposes the existing submitted control invalid state
task-lookups|task-name renders parent validation after an empty search without selecting a task
task-lookups|task-name accessible name follows the selected language
task-lookups|task-name reports a malformed response and accepts a later valid result
task-lookups|work-type default lookup reports error and recovers
task-lookups|work-type cached-service lookup reports error and recovers
task-lookups|task-name ignores stale success after the service changes
task-lookups|task-name ignores stale error after the service changes
node-security|CSP enforcement runs nonce scripts and styles while blocking unapproved inline code
node-security|CSP report-only emits its header and allows the identical unapproved script to execute
node-security|CSP reload receives a new nonce matching the served script
selected-cases|selected case removal can be cancelled and reflected in confirmation
selected-cases|selected case accordion references its own content
selected-cases|selected case accordion can be operated with the keyboard
selected-cases|selected case controls have no automated accessibility violations
selected-cases|sharing requires a change and adds a selected user
selected-cases|sharing cancellation returns to the case list without losing a pending addition
selected-cases|sharing can remove a selected existing user from all cases
selected-cases|sharing does not change when Remove is clicked without a selection
selected-cases|sharing renders the empty case state and keeps Add disabled after selecting a person
selected-cases|sharing shows an empty access list and emits only the deselected case
selected-cases|sharing user lookup has its visible label and accessible description
selected-cases|sharing cannot add a person before an autocomplete selection
selected-cases|selected cases keep user identifiers unique across multiple cases
selected-cases|sharing preserves a caller supplied user lookup label
selected-cases|sharing refreshes a typed search when users finish loading
selected-cases|sharing gallery starts without Angular routing errors
selected-cases|selected cases gallery starts without Angular routing errors
selected-cases|simultaneous sharing forms retain separate cases
selected-cases|simultaneous sharing forms retain their own accessible labels
selected-cases|prefixed sharing forms have unique IDs and show their own errors
selected-cases|sharing error links work with valid ID prefixes containing punctuation
selected-cases|sharing forms distinguish the same case in each accordion
user-details|user details shows roles and emits a suspend action
user-details|user details renders every configured permission and warning
user-details|user details shows edit and help links independently
user-details|details show only granted permissions and respect action visibility inputs
user-details|pending user hides permissions and emits a reinvite action
user-details|pending invitation explains resend restrictions and hides permissions
user-details|repeated native suspend actions emit only the newly selected user in order
user-details|recreated suspend action emits the current user once on Space
user-details|repeated native reinvite actions emit once each without suspending a user
user-details|user details actions work from the keyboard and pass an axe scan
user-list|users without a route can be selected with the keyboard
user-list|users with a route retain a navigable link and emit selection
user-list|selecting the first user navigates to and renders that user’s details
user-list|selecting the fifty-first user navigates to and renders that user’s details
user-list|user details route restores the selected record on direct entry
user-list|changing the details route to an unknown user clears the previous record
user-list|user list pages through users and emits the chosen user
user-list|user list pages to the fifty-first user with exact bounds
user-list|pagination can be operated with the keyboard
user-list|user list and pagination have no automated accessibility violations
pagination|CCD pagination shows the Toolkit labels and moves pages with the keyboard
pagination|CCD pagination corrects the current page when the result set shrinks
pagination|CCD pagination only hides one-page controls when autoHide is enabled
pagination|CCD pagination has no automated accessibility violations
pagination|CCD pagination mirrors Toolkit page windows, locale formatting and ellipsis classes
pagination|CCD pagination tracks growing results and externally changed current pages
pagination|CCD pagination works before PaginatePipe and keeps multiple instances independent
pagination|CCD pagination preserves Toolkit boolean defaults, literal attributes and auto-hide state
pagination|CCD pagination places custom labels and screen-reader names in Toolkit locations
pagination|generic pagination preserves null events and exposes keyboard-operable page actions
pagination|HMCTS paginator is independently usable and keeps separate list state
pagination|pagination entries have no automated accessibility violations
address|CommonLib postcode service exposes the ready state and formats the successful response
address|address lookup uses the external endpoint and writes the selected public model
address|address lookup presents the empty state after an unsuccessful request
address|address lookup recovers after an unavailable service and a later successful lookup
address|CaseField address lookup routes a postcode 503 through the Core service and renders the no-address option with a null model
address|blank postcode shows an error without issuing a lookup
address|an empty lookup is not selectable and emits no address selection
address|manual international entry updates the form and switches country and postcode fields
address|address entry has no automated accessibility violations
address|manual address input errors follow the selected UK or international mode
invitation|invitation emits submit and displays parent validation
invitation|invitation emits entered details and selected permissions
invitation|invitation form supports keyboard selection and passes axe
invitation|invalid invitation inputs expose their errors accessibly
invitation|invitation retains and updates a preselected permission
invitation|invitation maps case manager to the pui-case-manager role alone
invitation|invitation maps organisation manager to the pui-organisation-manager role alone
invitation|invitation submits exact details and two selected permissions once
invitation|invitation removes an unchecked permission before keyboard submission
invitation|invitation clears parent validation after correction and retains the name hint
invitation|permission error is announced by the permissions fieldset
invitation|permissions with an empty error never reference a missing message
page-wrapper|page wrapper renders its translated shell and projected content
page-wrapper|page wrapper omits unset shell elements and passes a scoped accessibility scan
hearing-lookups|judicial lookup supports keyboard selection and an accessible name
hearing-lookups|judicial lookup clears the selected control with the keyboard and retains selection history
hearing-lookups|SearchJudicials selects the visible result with a pointer action and records the exact model
hearing-lookups|venue lookup supports keyboard selection and unique labelled instances
hearing-lookups|an exact judicial name auto-selects while retaining its visible input label
hearing-lookups|an exact venue name auto-selects while retaining its visible input label
hearing-lookups|duplicate exact judicial names stay visible without auto-selecting either person
hearing-lookups|duplicate exact venue names stay visible without auto-selecting either venue
hearing-lookups|venue filters selected, duplicate and nameless results, then recovers after empty results
case-list|case list renders configured columns and selects a case once with the keyboard
case-list|case list renders the pinned eight-column Toolkit fixture with first-column selection
case-list|case list renders Toolkit en-GB dates and null fallbacks
case-list|case list without selection renders its configured rows and no selection controls
case-list|case list emits the page selection and displays the requested page
case-list|case list preserves legacy checkbox selectors and namespaces IDs across instances
case-list|case identifiers stay local when translating accessible selection labels
case-list|case list labels select only their row for ambiguous and fallback case IDs
case-list|case selection and select-all remain independent between list instances
filter-renderers|SearchService binds native disabled, two-way terms, visibility, selected keys and option objects
filter-renderers|FindService exposes the service label, native disabling, Add and the Select All display tag
filter-renderers|single service selection commits immediately and keeps its text on submission
filter-renderers|Work Allocation lookup uses scalar and positional codes with booking context, then clears every location
filter-renderers|FindLocation parent clears unmatched draft on submit while retaining committed selection
filter-renderers|Staff Admin lookup uses service option objects and displays venue names, then resets on submission
filter-renderers|single location selection keeps its committed text on submission
generic-filter|Work Allocation composes scalar service, booking location, person, task and work-type fields
generic-filter|Work Allocation checkbox service lookup omits services_all and disabling clears all selected locations
generic-filter|Generic Filter select-all checks and clears every checkbox through the rendered control
generic-filter|Generic Filter location input requires a service and clears its warning after selection
generic-filter|invalid Apply exposes template errors and Reset rebinds edits to the active form
generic-filter|a local filter survives unavailable identity and restores after the same owner returns
generic-filter|a local filter is not exposed to another known owner
advanced-filter|advanced filter select-all persists concrete keys and supports deselection
advanced-filter|advanced filter maximum selection reports a field error and does not persist invalid values
advanced-filter|advanced filter required text and email reject invalid input before saving valid values
advanced-filter|advanced filter conditional detail becomes required only when enabled
advanced-filter|advanced filter conditional detail follows its controlling radio visibility
advanced-filter|advanced filter conditional submission persists its controlling value with the detail
advanced-filter|advanced filter grouped skills are restricted to the selected service
advanced-filter|advanced filter grouped skills include every selected service
advanced-filter|advanced filter person mode and role changes clear the selected person
advanced-filter|CommonLib showCondition hides a find-person field until its controlling radio is selected
advanced-filter|advanced filter service changes restore defaults and clear dependent person state
advanced-filter|advanced filter nested skills retain selected identity when a service is added
advanced-filter|advanced filter session persistence restores a changed selection after reload
advanced-filter|advanced filter replays session settings after reload and clears the displayed stream
advanced-filter|advanced filter memory persistence does not survive a reload
advanced-filter|advanced filter local persistence is isolated when the owner changes
advanced-filter|advanced filter cancel restores defaults and clear removes persisted state
generic-filter-accessibility|Staff Admin titles its combobox, filters skills, and persists venue records from option-object services
generic-filter-accessibility|two composed service fields each have a unique input and a label that focuses only that input
cookie-banner|cookie consent banner has a translated accessible name and a working details link
cookie-banner|cookie details route loads directly in the cookie banner gallery
cookie-banner|accepting analytics consent stores it for a year and enables opted-in Dynatrace after consent
cookie-banner|rejecting analytics consent persists false and does not enable Dynatrace
gov-controls|the combined form entries render one shared fieldset and label implementation
gov-controls|the shared label supports the legacy raw and translated label modes
gov-controls|remaining GOV.UK controls update their reactive form values through real browser input
gov-controls|textarea instances have unique existing hint and error targets
gov-controls|configured supplied errors render against their target ids with their configured messages
gov-controls|migrated controls expose errors and remove missing error descriptions when messages clear
gov-controls|migrated controls support form reset and have no automated accessibility violations
gov-controls|the standalone GOV.UK radio entry binds the configured radio to its reactive control
gov-controls|radio group error descriptions follow the rendered error message state
gov-controls|standalone radios update the parent form value
gov-controls|radio errors use the fieldset association and clear with the error state
gov-controls|standalone checkbox exposes optional label and hint and returns false with Space
gov-controls|disabled checkbox and radio values persist and controls remain editable after re-enabling
pagination|generic pagination disables next after the final result page
pagination|HMCTS paginator reflects the final page and its visible result range
pagination|HMCTS paginator hides page controls and result count for a single-page list
runtime-services|runtime services load their own external tags once and retain browser event contracts
commonlib-shell|primary navigation is login-gated, labelled, translated and route-aware
commonlib-shell|event-only Back is keyboard-operable and emits the unchanged void event
commonlib-shell|route Back remains a link and still emits its event
commonlib-shell|main wrapper preserves content, title, banner, error and action contracts
commonlib-shell|main wrapper warning state replaces the error summary and passes an Axe scan
commonlib-shell|a wrapper without a route or event listener does not render a Back control
commonlib-checkbox|single permission checkbox updates the reactive FormGroup like Manage Org expects
commonlib-checkbox|preselected role checkbox follows its FormGroup and preserves the configured focus target
commonlib-checkbox|checkbox hints remain associated, translate and have no automated accessibility violations
commonlib-primitives|let directive updates both template variables without recreating its view
commonlib-primitives|let directive renders false and zero values rather than treating them as conditions
commonlib-primitives|tabs render no material tabs when the item list is empty
commonlib-primitives|tabs translate labels and emit the selected index and tab on keyboard navigation
commonlib-primitives|identity bar translates the supplied name and disappears when the identity is cleared
commonlib-primitives|GOV.UK table translates its labels, formats date cells once and keeps row links
commonlib-primitives|GOV.UK table preserves custom classes and renders data cells when row headers are disabled
hmcts-main-wrapper|HMCTS main wrapper translates its shell, projects content, and follows its back link
hmcts-main-wrapper|event-only navigation and configured actions use keyboard-operable buttons
hmcts-main-wrapper|HMCTS main wrapper forwards summary errors and warning mode, and omits unset content accessibly
hmcts-primary-navigation|primary navigation is hidden from signed-out users and its links follow their routes
hmcts-primary-navigation|primary navigation translates links and renders the optional branded header accessibly
workbasket-filters|Workbasket filters renders its selectors and host fields accessibly
workbasket-filters|Workbasket filters applies the selected state with its query parameters and resets
workbasket-filters|Workbasket filters disables dependent controls when no case types or states are available
search-results|search results gallery renders synthetic cases and selects only shareable cases
search-results|search results gallery sorts locally and changes pages
search-results|search results gallery emits delegated sort and page changes
search-results|search results gallery translates the Text heading while keeping case values unchanged
search-results|search results gallery translates the Number heading while keeping case values unchanged
search-results|search results gallery translates the Date heading while keeping case values unchanged
search-results|search results gallery translates the DateTime heading while keeping case values unchanged
search-results|search results gallery translates the Complex heading while keeping case values unchanged
search-results|search results gallery translates the Label heading while keeping case values unchanged
search-results|search results gallery translates the FixedList heading while keeping case values unchanged
create-case-filters|Create Case gallery loads real definitions and resets ineligible selections
create-case-filters|Create Case gallery submits the single eligible selection and shows shared jurisdiction state
create-case-filters|Create Case gallery clears a selected event when the case type is cleared
create-case-filters|Create Case gallery clears dependent choices when the jurisdiction is cleared
public-field-routing|public read and write field wrappers route the supported categories
search-filters|Case Search gallery applies list choices and clears stored filters on Reset
search-filters|Case Search gallery applies a collection item and focuses the chosen result heading
search-filters|Case Search gallery recovers an unavailable saved jurisdiction and forwards its current selection
style-contract|gallery foundation styles the public input focus and validation states
style-contract|gallery foundation loads its declared font and image assets locally
input-visual|preserves en normal label, hint and control layout
input-visual|preserves en focus label, hint and control layout
input-visual|preserves en error label, hint and control layout
input-visual|preserves cy normal label, hint and control layout
input-visual|preserves cy focus label, hint and control layout
input-visual|preserves cy error label, hint and control layout
gov-controls|radio controls with equal configured keys retain independent ownership forms
gov-controls|radio controls with equal configured keys retain independent ownership noforms
reference-writers|reference writers restore formatted dynamic choices and submit edited codes without losing a sibling
reference-writers|reference writers open a mandatory CaseLink cleanly and keep each valid reference format
reference-writers|reference writers reject all four malformed CaseLinks and recover on the same control
reference-writers|reference writers recover an unmatched organisation search and select, clear and replace both identity fields
reference-writers|reference writers show unavailable organisation data without search or selection and retain empty identity fields
reference-writers|reference writers submit the replacement staff identity after real Material reselection
reference-writers|reference writers keep staff precedence in mixed identity results and clear the selected mandatory staff identity
reference-writers|reference writers recover a judicial lookup error and submit both selected identity fields
reference-writers|reference writers preserve manual and looked-up address values through the real complex child controls
reference-writers|reference writers submit UK and global addresses together through real complex child controls
reference-writers|reference writers recover from invalid and empty postcode searches before submitting a valid address
collection-editor|collection editing cancels then confirms middle removal without losing surviving complex rows or sibling edits
collection-editor|collection editing adds and removes simple rows with unique input identities and exact submitted values
collection-editor|collection permissions without create or delete access disable both actions
collection-editor|collection permissions allow insertion independently and keep saved rows protected
collection-editor|collection permissions allow deletion independently and serialize the empty collection
collection-editor|collection editing adds and removes a draft without changing saved or restricted rows
typed-fields|typed money editing preserves invalid input and exact pence through correction reset and disabled state
typed-fields|typed choices distinguish a valid negative answer from missing mandatory selections and preserve radio ownership
typed-fields|typed dynamic choices bind source options and preserve selected option objects
typed-fields|typed Postcode control binds its entered value to the owning form
typed-fields|typed mandatory dynamic dropdown stays invalid at its placeholder and recovers after selection
typed-fields|typed dynamic multi-select restores formatted option data and edits full values
typed-fields|typed dynamic multi-select preserves explicit selected values over formatted data
form-controls|form controls keep select and keyboard textarea edits isolated
form-controls|supplied control errors render and clear
form-controls|textarea edits survive supplied errors appearing and clearing
form-controls|valid date updates parent values and validity
form-controls|impossible date exposes the library validation message
form-controls|correcting an impossible date restores validity
form-controls|optional date remains valid after clearing all fields
form-controls|file upload supports metadata, clear and reselect
query-qualification|query qualification requires a choice and renders the selected detail
query-qualification|query qualification renders Welsh content and falls back to English
query-qualification|query qualification back navigation restores the saved selection
query-writer|raising a query trims its content and records the current user
query-writer|a query subject at the 200-character limit is accepted and emitted unchanged
query-writer|an oversized query subject is truncated before its collection payload is emitted
query-writer|a pre-existing oversized subject shows the length error and can be corrected
query-writer|responding preserves the original query and links a closed response to it
query-writer|external follow-up links to the query and does not offer the close action
query-writer|a new query shows required-field errors and only emits after correction
query-writer|an empty response is rejected while the original query remains visible
search-filters|Case Search gallery discards legacy criteria on reload while retaining saved preferences
search-filters|Case Search gallery clears legacy criteria before a jurisdiction is selected
reference-writers|reference writers retain a saved judicial identity after focus blur and autocomplete dismissal
reference-writers|reference writers clear both judicial identity fields after deleting a fresh mandatory selection
hearing-lookups|judge lookup retains unselected text during parent validation and clears on reset
hearing-lookups|venue lookup retains unselected text during parent validation and clears on reset
hearing-lookups|lookup disabled inputs lock the native fields and can be enabled again
due-date|due-date counts calendar days instead of elapsed 24-hour periods
find-person|legacy error-summary focus id remains stable after a previous picker is removed
generic-filter|filter stream restores an owner-scoped setting after user details load
gov-controls|GOV.UK controls preserve CommonLib raw labels when the language changes
pagination|HMCTS paginator reports a zero range for an empty result set
pagination|CCD pagination exposes the current page as non-interactive current-page text
search-location|location search accepts punctuation, digits and Welsh characters and supports editing keys
task-lookups|task-name legacy focus id remains stable after the component is recreated
task-lookups|task name reuses the session cache after reload without another request
i18n|switches English and Welsh with the keyboard after replacing the language control
i18n|has no Axe violations in English and translated Welsh states
i18n|uses the test-mode fallback after HTTP 500 and persists the Welsh preference without caching the fallback
i18n|refreshes a Welsh cache entry written by Core when it has expired
i18n|restores the Welsh preference from a cookie and fetches when IndexedDB is empty
i18n|keeps English after a delayed HTTP 500 and caches the failed Welsh fallback by default
selected-cases|sharing can remove one assignee when another remains assigned
selected-cases|sharing confirmation shows an empty-state message and hides the case list and confirm action
pagination|HMCTS contract pagination caps the visible page window at maxSize
pagination|HMCTS contract pagination exposes first, middle and final ranges
pagination|HMCTS contract display flags preserve multi-page navigation independently
pagination|HMCTS contract pagination reports the corrected page after its list shrinks
pagination|HMCTS pagination keeps its page when displays toggle and corrects it after the list shrinks
task-lookups|SearchWorkType waits for the minimum term and prevents numeric input
task-lookups|work-type empty results recover to a new keyboard selection
task-lookups|SearchWorkType supports Home, End and Delete while editing
task-lookups|FindWorkType parent adds multiple selections, excludes them from results, removes one and submits the survivor
task-lookups|FindWorkType parent clears unmatched draft on submit while retaining committed selection
task-lookups|FindWorkType single clears on typing and submits only the keyboard replacement
task-lookups|FindTaskName parent selects and emits the exact nested task record
ui-primitives|GOV.UK form-group wrapper exposes its group and described-by contract
date-input|date input keeps an incomplete mandatory value invalid before accepting a complete date
date-input|date input rejects a cleared mandatory value before accepting a complete date
date-input|date input rejects an impossible calendar date
date-input|date input accepts leap day only in a leap year
selected-cases|sharing cancellation preserves a pending addition on another case
filter-renderers|service selection filters mixed case and adds the keyboard-selected service
filter-renderers|service selection excludes selected options and restores a removed option
filter-renderers|select all writes concrete unique service keys and a concrete choice replaces all
filter-renderers|removing select all empties the form and restores suggestions
filter-renderers|single selection replaces the previous value without an Add button
filter-renderers|disabled service search cannot be focused and preserves its selection
filter-renderers|explicit disabled false permits service selection
filter-renderers|service selection adds a pointer-selected service and clears the search
filter-renderers|service search preserves a preselected service and appends the pointer-selected option
filter-renderers|service submission clears unmatched search text and preserves selection without changes
filter-renderers|single service selection restores the option displaced by replacement
filter-renderers|single service selection survives disabling and explicit re-enabling
filter-renderers|multiple service selections survive disabling and re-enabling without extra changes
filter-renderers|FindService renders supplied service options in alphabetical order`.split('\n').map(row => {
  const [feature, title] = row.split('|');
  return ['chromium', title, feature];
});

reviewedContracts.push(...[
  ['chromium', 'CommonLib source-shaped Generic Filter renders three field types and persists their session values', 'generic-filter'],
  ['chromium', 'CommonLib coverage filter requires a service before persisting to session storage', 'advanced-filter'],
  ['chromium', 'CommonLib coverage filter persists its selected service, urgency and region together', 'advanced-filter'],
  ['chromium', 'CommonLib coverage filter persists the maximum allowed service selection after reload', 'advanced-filter'],
  ['chromium', 'CommonLib coverage filter keeps the last valid filter when an empty submission fails validation', 'advanced-filter'],
  ['chromium', 'CommonLib coverage filter cancel restores the last applied selection', 'advanced-filter']
]);

reviewedContracts.push(...[
  ['chromium', 'CommonLib user selection selects a matching user by name and renders the selected email', 'user-select'],
  ['chromium', 'CommonLib user selection clears the selected user when the input is emptied', 'user-select'],
  ['chromium', 'CommonLib user selection offers no users for an unmatched query', 'user-select'],
  ['chromium', 'CommonLib user selection selects the filtered user with keyboard actions', 'user-select'],
  ['chromium', 'CommonLib user selection exposes its hint and expanded suggestions', 'user-select'],
  ['chromium', 'CommonLib user selection displays the keyboard-selected user and closes the suggestions', 'user-select'],
  ['chromium', 'generic pagination restores next navigation after leaving the final page', 'pagination'],
  ['chromium', 'success and warning banners render distinct messages and assistive labels', 'ui-primitives'],
  ['chromium', 'CommonLib coverage session dialog presents the source timeout content and offset', 'session-dialog']
]);

reviewedContracts.push(...[
  ['chromium', 'reference data renders the intercepted region, service and location responses', 'commonlib-reference-data'],
  ['chromium', 'malformed 4xx reference-data payloads render an explicit error state', 'commonlib-reference-data'],
  ['chromium', 'reference data location cache is reused and resets after page reload', 'commonlib-reference-data'],
  ['chromium', 'reference data location cache coalesces concurrent rendered requests', 'commonlib-reference-data'],
  ['chromium', 'reference data location fallback renders successful results when another service code returns 4xx', 'commonlib-reference-data'],
  ['chromium', 'task-name cache invalidation requests and renders fresh data', 'commonlib-task-contracts'],
  ['chromium', 'TaskService propagates task-name 408 to its caller', 'commonlib-task-contracts'],
  ['chromium', 'work-type search cancels a stale request and keeps the latest result', 'commonlib-task-contracts']
]);

reviewedContracts.push(...[
  ['chromium', 'fieldsets render plain and page-heading legends with their own projected content', 'gov-date'],
  ['chromium', 'GOV.UK table toggles first-cell row headers while preserving links and formatted dates', 'commonlib-primitives'],
  ['chromium', 'event-only back and configured wrapper action count each pointer activation once', 'hmcts-main-wrapper'],
  ['chromium', 'HMCTS contract pagination renders the records for the selected page', 'pagination'],
  ['chromium', 'parent radio and checkbox values remain intact while the whole form is disabled', 'gov-controls'],
  ['chromium', 'disabled text input can be re-enabled and edited without losing the supplied-error edit', 'form-controls'],
  ['chromium', 'radio replacement preserves sibling request values in the parent form', 'gov-controls'],
  ['chromium', 'combined notes checkbox and radio edits preserve the full parent form value', 'gov-controls'],
  ['chromium', 'GOV.UK checkbox options preserve insertion order and remove only the unchecked value', 'gov-controls'],
  ['chromium', 'service selection restores matching suggestions after a no-match search', 'filter-renderers'],
  ['chromium', 'Core field writers bind mandatory Toolkit control values and keep optional and read-only states distinct', 'toolkit-field-controls'],
  ['chromium', 'Core required writer controls show field errors when cleared and recover after correction', 'toolkit-field-controls'],
  ['chromium', 'Core MoneyGBP writer rejects malformed and empty mandatory amounts then accepts valid pence', 'toolkit-field-controls'],
  ['chromium', 'Core mandatory Yes or no field remains invalid until a choice is selected', 'toolkit-field-controls'],
  ['chromium', 'Core mandatory Fixed list field remains invalid until a choice is selected', 'toolkit-field-controls'],
  ['chromium', 'Core mandatory Fixed radio field remains invalid until a choice is selected', 'toolkit-field-controls'],
  ['chromium', 'Core mandatory Multi select field remains invalid until a choice is selected', 'toolkit-field-controls'],
  ['chromium', 'Core text field preserves surrounding spaces on blur and in the bound form value', 'toolkit-field-controls'],
  ['chromium', 'Core mandatory multi select becomes invalid when its selection is removed and recovers when restored', 'toolkit-field-controls'],
  ['chromium', 'Core complex writer clears a nested value while retaining its sibling and parent values', 'toolkit-field-controls'],
  ['chromium', 'Core complex writer propagates a nested required field’s validity to its parent form', 'toolkit-field-controls'],
  ['chromium', 'Core required rich text validates supplied document body text without counting its title', 'toolkit-field-controls'],
  ['chromium', 'Core renders the palette fallback for unsupported types and unknown launchers in both modes', 'toolkit-field-controls'],
  ['chromium', 'Workbasket date range normalizes both selected days and survives a case-type change', 'workbasket-filters'],
  ['chromium', 'Workbasket date range reports an inverted range and does not persist invalid filters', 'workbasket-filters'],
]);

test('all required browser contracts are independently mapped', () => {
  const inventory = require('../contracts.json').browser.required;
  const triples = inventory.map(({projectName, title, feature}) => [projectName, title, feature]);
  const sortTriples = values => values.slice().sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
  assert.deepEqual(sortTriples(triples), sortTriples(reviewedContracts));
  assert.notDeepEqual(triples.slice(1), reviewedContracts);
  assert.equal([...summarize(snapshotInventory(inventory, config), suite()).values()].reduce((sum, counts) => sum + counts.missing, 0), reviewedContracts.length);
});


test('default browser configuration starts the real reporter with its complete reviewed inventory', async t => {
  const previous = process.env.PLAYWRIGHT_REPORTERS;
  delete process.env.PLAYWRIGHT_REPORTERS;
  t.after(() => {
    if (previous === undefined) delete process.env.PLAYWRIGHT_REPORTERS;
    else process.env.PLAYWRIGHT_REPORTERS = previous;
  });
  const config = (await import('../browser/playwright.config.mjs')).default;
  assert.ok(Array.isArray(config.reporter));
  const descriptor = config.reporter.find(item => Array.isArray(item) && typeof item[0] === 'string' && item[0].endsWith('odhin-adaptive.reporter.cjs'));
  assert.ok(descriptor, 'The configured Odhín reporter must remain present');
  const [modulePath, options] = descriptor;
  const Reporter = require(modulePath);
  let innerBegins = 0;
  const reporter = new Reporter({ ...options, createInnerReporter: () => ({ onBegin() { innerBegins++; } }) });
  await reporter.onBegin({ ...config, configFile: require('node:path').resolve(__dirname, '../browser/playwright.config.mjs'), rootDir: require('node:path').resolve(__dirname, '..') }, suite());
  assert.equal(innerBegins, 1);
  const inventory = reporter.requiredBrowserSnapshot.inventory;
  assert.deepEqual(inventory, require('../contracts.json').browser.required);
  const visuals = inventory.filter(item => item.title.startsWith('preserves en ') || item.title.startsWith('preserves cy '));
  assert.equal(visuals.length, 6);
  assert.ok(visuals.every(item => item.feature === 'input-visual'));
});


test('required browser summary does not credit an identically titled test from another source file', () => {
  const snapshot = snapshotInventory([contracts[0]], config);
  const substitute = scenario('first', 'passed');
  substitute.location.file = '/repo/tests/browser/another.spec.mjs';
  const result = summarize(snapshot, suite(substitute)).get('validation');
  assert.equal(result.passed, 0);
  assert.equal(result.missing, 1);
});

test('missing reporter or inventory source cannot create passing required evidence', () => {
  const snapshot = snapshotInventory([contracts[0]], config);
  const unlocated = scenario('first', 'passed'); delete unlocated.location;
  assert.throws(() => summarize(snapshot, suite(unlocated)), /file|location/i);
  const unbound = { ...contracts[0] }; delete unbound.file;
  assert.throws(() => snapshotInventory([unbound], config), /file|source/i);
});
