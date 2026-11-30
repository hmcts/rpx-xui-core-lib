## Keeping the migration current

The source libraries evolve alongside Core. Check the latest `master` in CommonLib, CCD Case UI Toolkit, Translation and Node at the start of each work session, at least a few times during an active workday, and again before opening or updating a Core PR. Record each repository and commit SHA in the migration handover. Compare changes with the migrated implementation, contracts, dependencies and consumer-facing behavior; bring relevant changes into Core with focused tests and update the migration evidence. A missing checkout or failed fetch is an explicit gap, not a clean upstream check.

# RPX XUI Core Library

Shared EXUI library consolidating capabilities from CommonLib, CCD Toolkit, Translation and Node Lib behind explicit package entry points: browser features stay selective, with server code in Node-only entries.

**Status:** private Angular 20 and Node package containing the CommonLib, CCD Toolkit, Translation and Node implementations with supported selective entry points. The local gallery and package checks exercise built output, but they do not establish full source-library parity, application cutover, supported release compatibility or production bundle savings. Publication remains disabled with `private: true` in both workspace and staged package.

## Scope

| Source repository | Intended responsibility |
| --- | --- |
| [rpx-xui-common-lib](https://github.com/hmcts/rpx-xui-common-lib) | Shared UI and browser support |
| [ccd-case-ui-toolkit](https://github.com/hmcts/ccd-case-ui-toolkit) | Case lists, forms and rendering |
| [rpx-xui-translation](https://github.com/hmcts/rpx-xui-translation) | Translation |
| [rpx-xui-node-lib](https://github.com/hmcts/rpx-xui-node-lib) | Server support |

Media Viewer and payment integrations remain external. The repository configuration follows common-lib; its aggregate runtime module is not the target architecture.

The `/ui/accessibility` entry provides the original CommonLib accessibility statement and selector. The diagnostic gallery at `/accessibility` exercises its application context and Welsh heading with local synthetic translations. The source statement is preserved; this gallery does not establish accessibility conformance or consumer adoption.

## Develop locally

Use Node **24.22.2** from `.nvmrc` and the checked-in Yarn release. With asdf:

```sh
core_node_path=$(asdf where nodejs "$(cat .nvmrc)")
export PATH="$core_node_path/bin:$PATH"
node --version
node scripts/core-yarn.mjs --version
node scripts/core-yarn.mjs install --immutable
node scripts/core-yarn.mjs playwright install chromium
```

With nvm, run `nvm use` instead. Confirm Node prints `v24.22.2`. `core-yarn.mjs` follows `yarnPath` from `.yarnrc.yml`; immutable install does not change the lockfile.

Angular's compiler cache uses LMDB. The workspace resolves `lmdb` and all seven platform binaries to 3.5.11 as one exact upstream release cohort: on macOS arm64 with Node 24.22.2, the 3.4.2 binary aborts during cache teardown before editor tests run. Keep the seven `@lmdb/*` resolutions aligned with `lmdb` when changing this workaround. It is development-tooling only and is not imported by the published Core entries.

### Run the library locally

Start the package watcher and gallery:

```sh
node scripts/core-yarn.mjs start
```

Wait for `Validation diagnostic build ready` and `http://127.0.0.1:4307`. The watcher builds Core before serving the gallery, then rebuilds after source, template or style edits. Use the gallery's synthetic examples to exercise the built package. Stop the process with Ctrl+C before a normal build, package checks or the full gate: they share the same build output, and the browser suites also need port 4307. Use separate checkouts for concurrent development.

The root workspace patches the JavaScript watcher in ng-packagr 20.3.2. Overlapping compilations could leave bundles and declarations behind the latest edit. The patch collects changed paths and rebuilds them together after the active compilation finishes. Node keeps its default heap settings. Remove the patch once an upstream version passes the mixed-edit regression without it. The two vendor declaration patches described below address separate type-checking issues.

The watch regression uses two small Angular entry points and the complete Node program. The full `test:all` gate builds and tests the complete Core package. To exercise the full project in watch mode, run the gallery command above, edit a component template, and check that the change appears in the browser.

### Verify changes locally

Run the full gate before sharing a change:

```sh
node scripts/core-yarn.mjs test:all
```

This builds and lints Core, runs the component and Node contracts, checks the packed package, runs the browser suites and compares reports with the required test inventory. It reuses the verified package archive for the controls and packed-editor checks. The CI `build` job uses the same gate; a separate manual build is unnecessary. The full run deletes previous `test-results/` and uses shared local ports; preserve reports you need and do not run another browser suite in the same checkout at the same time.

Review `test-results/odhin/browser/index.html`, `test-results/odhin/cache-upgrade/index.html`, `test-results/editor/features.html`, `test-results/editor-packed/features.html` and `test-results/lane-provenance/run.json`. Feature rows count required test outcomes; they are not code-coverage percentages or proof of consumer adoption. A local pass is repository evidence, not CI, release or application acceptance. Local Playwright uses its host default worker count; the default CI setting reserves one CPU and caps shared and editor browser suites at six workers. `PLAYWRIGHT_WORKERS` overrides that default for a measured run. For an explicit eight-worker browser run:

```sh
PLAYWRIGHT_WORKERS=8 node scripts/core-yarn.mjs playwright test -c tests/browser/playwright.config.mjs
```

For a focused editor investigation, run `node scripts/core-yarn.mjs test:editor`; the full gate also runs `test:editor:loading` and `test:editor:packed`. The loading check inspects built entry-point graphs; the packed check requires a successful `test:package` from the current source and reinstalls that exact tarball with the recorded consumer lock. Tests importing the public editor entry exercise that installed runtime. Internal specs with direct source imports still exercise copied source with the installed public dependencies. The check verifies that the installed Core editor and `ngx-editor` resolve the same consumer-provided ProseMirror packages.

For focused package validation, stop the watcher and build after your last edit:

```sh
node scripts/core-yarn.mjs build
node scripts/core-yarn.mjs test:package
node scripts/core-yarn.mjs test:editor:packed
```

The package check rejects a missing, stale or watch build instead of labelling old output as current source. Rebuild normally when that check fails; do not update its recorded identity by hand.

For agent-assisted setup, testing and failure diagnosis, ask your repository-aware agent to read [the core local test skill](.agents/skills/core-local-test/SKILL.md). For example: “Use `core-local-test` to run the full local gate for this checkout, inspect the feature report and explain any failures.” It uses these repository commands and keeps local evidence separate from remote and consumer acceptance.

### Native unit tests and JUnit

Run `node scripts/core-yarn.mjs build`, then `node scripts/core-yarn.mjs test:unit`. The unit command runs the existing Node and Angular native environments sequentially under the same local run lock. It does not start the Playwright driver, package, selective-loading or cache journeys. `test:all` remains the full acceptance command; `test:coverage` remains the separate three-suite source-coverage command.

Open `test-results/native-junit/manifest.json` for the twelve product-native lanes and their actual JSON/TAP and XML paths/hashes. The appended build/watch tests have a separate support XML entry; their cases are not added to the product TAP inventory. Node uses its built-in JUnit reporter; Angular uses Vitest’s official reporter alongside the actual native JSON; the retained Node Jest lane converts its actual native assertion results and failure diagnostics. Missing, empty, duplicate, failed/skipped or mismatched cases and stale/changed source evidence block success. Run identifiers and hashes correlate files; they do not authenticate arbitrary externally substituted evidence.

The packed editor also writes a sibling JUnit file beside its own native JSON in `test-results/editor-packed`, separate from the source run. Its harness includes public installed imports, copied source fixtures and linked workspace integration/tooling dependencies. The count does not prove that every exercised owner came from the archive or establish clean consumer-peer admission. Failed native output is retained for investigation. Browser-driver trace policy is unchanged and those outcomes remain separate.

### Compare visual baselines

After a normal build, run `node scripts/core-yarn.mjs test:visual`. Six Chromium comparisons cover English and Welsh input labels, hints, focus and validation errors. The full gate also runs these six cases. Review [the visual workflow](tests/visual/README.md) for baseline approval, three-repeat stability checks and the optional tested Linux CI-image recipe. Native Mac-arm64 development does not require Docker. The visual gate supports Mac-arm64 and Linux-x64; other profiles fail explicitly until reviewed baselines are added. CI compares reviewed platform-specific baselines and refuses to create new ones; failures retain a trace and expected/actual/diff screenshots without videos. These are focused gallery checks, not visual coverage of every Core component or consumer theme.

### Cross-browser checks

PR acceptance keeps the Chromium gate. The separate [manual three-browser workflow](tests/scheduled-browser/README.md) runs the full foundation gate plus Chromium, Firefox and WebKit functional journeys, with four Welsh translation journeys repeated five times per engine. Run it locally after a normal build with `node tests/scheduled-browser/run.mjs chromium` (or `firefox`/`webkit`), one engine at a time. Reports include actual engine details, JUnit, HTML and failure traces; videos stay disabled. The six reviewed Chromium visual comparisons remain a separate platform-specific gate.

Nightly activation is still open. The pinned stable Playwright Firefox build crashes during two accessibility scans, matching [upstream issue #43967](https://github.com/microsoft/playwright/issues/43967). The scans remain enabled and fail strictly. The manual workflow retains those failures; it supplies no waiver or three-browser acceptance claim. The planned nightly requires a supported stable browser fix, a passing minimal reproduction and all three complete matrices. No browser preferences, accessibility rules or dependencies are weakened to obtain a pass.

On native macOS WebKit, keyboard journeys use Option+Tab to traverse all controls. Dialog journeys activate the focused trigger with Enter so restoring focus proves a keyboard user's actual path. Other platforms keep ordinary Tab; no machine settings are changed.

### GOV.UK radio ownership

`ui/gov-radio` keeps `config.name` as the literal reactive-form key, including dotted keys. Option values, configured IDs and label targets stay the same. Angular and native radio names now identify the actual `FormControl`: one control shares one stable group, while independent controls stay separate even when their configured keys match and no native form surrounds them. Replacing the control changes the group without replacing its focused element.

**Intentional compatibility correction:** CommonLib's missing DOM name broke Firefox arrow-key selection, while Angular could check another form's radio without updating its model. Core fixes both. Native `FormData` now includes the selected radio under a generated name; previously it omitted that radio. Consumers must use reactive form values for submission and configured IDs/labels for automation, rather than depend on the generated DOM name. This is not a consumer cutover.

### Firefox font diagnostics

The six generic-filter/task-lookup error checks retain raw console messages and every application page error, including when an earlier assertion fails. A narrow classifier separates Firefox's paired `hdmx` / `Table discarded` diagnostics for the two locked GDS Transport WOFF2 files. It requires native script locations, exact paired signatures and same-origin URLs, HTTP 200 responses with the expected SHA-256 digests and sizes, and nonempty declared 400/700 font faces that all loaded. Raw CSS weights remain in the evidence; `normal` and `bold` map to 400 and 700 for this check.

Mozilla's sanitizer drops this optional table and returns success ([parser](https://github.com/mozilla/gecko-dev/blob/master/gfx/ots/src/hdmx.cc), [table handling](https://github.com/mozilla/gecko-dev/blob/master/gfx/ots/src/ots.cc)). Unknown, unmatched or application-origin messages, page errors, changed bytes, missing font declarations and loading/body-read failures still fail. Actual response bytes are checked because a corrupt WOFF2 can silently fall back to WOFF despite HTTP 200 and a loaded family. Raw diagnostics stay attached to the report. This is a test diagnostic policy tied to the locked assets, not a global console ignore or an exception for Firefox crashes.

### Gallery styles and assets

The gallery owns its GOV.UK and Material foundation styles in `apps/test-host/foundation.scss` and serves the installed GOV.UK fonts and images locally. These development assets are not injected by Core. Each consuming application continues to supply its own design-system stylesheet, theme and asset paths; Core keeps component styles in its Angular entries. This clarifies the design's foundation-style boundary: there is no mandatory Core global stylesheet or automatic extra CSS request. Browser checks verify the installed input's ordinary, focus and error styles plus local font/image loading; they do not establish visual compatibility with every application's existing theme.

The gallery serves the public `@hmcts/rpx-xui-core-lib/forms/validation` entry through a local development link, without source aliases. It excludes that package from prebundling so edits reach the browser. Avoid placing this checkout below an unrelated Yarn Plug'n'Play workspace, whose ancestor manifest can override esbuild resolution.

Open the [translation gallery](http://127.0.0.1:4307/translation) to try Welsh text and a local service-failure scenario. The gallery returns fictional local responses and does not contact a translation service. The route is not part of the production library.

Local checks require macOS or Linux with `/usr/bin/git` and Python 3. Lint covers ESLint, library TypeScript, strict validation-source and gallery/template checking, and JavaScript scripts/config/tests.

### Inspect source coverage

The full `test:all` gate also collects source coverage from the same native editor, Translation and Node server executions. For a shorter source-only run after a normal build:

```sh
node scripts/core-yarn.mjs build
node scripts/core-yarn.mjs test:coverage
```

This clears previous `test-results/` and runs the three native suites sequentially under the existing run lock. Open `test-results/odhin/browser/source-coverage/index.html`; the full Odhín report also has a separate **Source coverage** tab. Standard HTML, LCOV, owned JSON, source inventories and same-run receipts are retained. Raw provider data is compressed outside the published report.

Percentages cover only mapped Core TypeScript. The summary lists candidate files that were not mapped, zero-hit counters and provider mapping warnings. Unmapped files are not silently treated as covered, and an empty denominator is unknown. This is not an all-library coverage percentage: other unit layers and installed-package/browser journeys keep their separate outcome evidence. A focused coverage run does not satisfy the full gate.

The pinned Angular 20.3.43/Vitest 4.1.12 development patch enables generated-bundle collection and source-map attribution. The nonempty owned-source gate rejects the builder's former empty-success result. Coverage-disabled and installed-package runs retain their ordinary target configuration; revalidate this tooling patch when upgrading either runner.

## Replaying contract evidence

Replay a preserved evidence directory with its recorded source and CI run identity:

```sh
node scripts/core-yarn.mjs check:contracts --report-root /path/to/extracted-evidence --source-sha <tested-commit> --run-id <workflow-run-id> --attempt <run-attempt>
```

Missing, partial or mismatched identity, lane receipts, report bytes or candidate bytes fail the gate. Preserve `test-results/` intact, including the candidate, native reports and lane receipts; `test:all` deletes prior reports. Historical receipts without lane provenance require their matching historical gate; there is no fallback to unbound receipts. The source snapshot covers tracked and nonignored working-tree files at the recorded checks, not ignored files or installed dependencies, and cannot detect a transient edit restored between checks. The self-asserted digests and identifiers correlate evidence but do not authenticate its producer or run; verify workflow and artifact provenance separately.

## Package layout and initial build cohort

Official ng-packagr emits a structural metadata-only primary entry point plus focused secondary entries such as `forms/validation`, `i18n`, `browser/user-agent`, `ui/contact-details`, `ui/loading-spinner`, `ui/loading-state`, `ui/due-date`, `ui/accessibility`, `ui/session-dialog`, `ui/banner`, `ui/form-label`, `ui/hmcts-error-summary`, `ui/hmcts-sub-navigation`, `ui/ccd-pagination`, `ui/case-list`, `util/json`, `case/models`, `case/reference`, `case/sharing`, `case/logging`, `case/session-guard`, `case/editor-tabs`, `case/editor-body`, `case/editor-alert`, `case/editor-notification-banner`, `case/editor-footer` and `case/editor-header`. The root primary exists because Angular Package Format requires it; its source exports no runtime capability and imports no secondary implementation. It must never become an aggregate root module. Native packaging emits physical `forms/validation/index.d.ts` declarations for legacy consumers and an independent validation FESM. No primary-to-secondary export rewriting or old `/validation` alias is used.

The APF build contract is Angular/compiler-cli **20.3.35**, ng-packagr **20.3.2**, TypeScript **5.9.3**, and Node **24.22.2**, with the gallery using Angular CLI/build **20.3.43** and framework **20.3.35**. The packed validation entry is also built with Angular **20.3.31** and RxJS **7.8.2**, matching the current application cohort used by the package check. These exercised versions do not promise broad version support; further supported cohorts need their own installed fixtures. The gallery keeps strict TypeScript/template checks. The ng-packagr project retains `strict: false` and `skipLibCheck: false`; separate lint checks cover validation and Translation public entrypoints under full strictness using `projects/core-lib/forms/tsconfig.strict.json` and `projects/core-lib/i18n/tsconfig.strict.json`. Node source, consumer fixtures and gallery templates are also strict. Translation’s required host configuration and Dexie-populated entity/table fields use definite-assignment declarations, so compilation adds no runtime defaults.

The validator is derived from [rpx-xui-common-lib published revision f23288743831ef13a55b4348f757db74c1a189c8](https://github.com/hmcts/rpx-xui-common-lib/blob/f23288743831ef13a55b4348f757db74c1a189c8/projects/exui-common-lib/src/lib/gov-ui/validators/checkboxes-be-checked.validator.ts). The original source SHA-256 is `095a8cb877b637406efcb175b2d73775a199104c26e2142b307d18f7d94673c3`; core now narrows the generic Angular control at runtime and rejects a non-FormGroup with a clear error so its callback satisfies strict function variance. Its original MIT licence and 2019 Crown Copyright notice are retained at `forms/validation/LICENCE` in the distribution, alongside the core licence. The preserved behavior counts boolean `true` only, defaults to minimum one and returns `requireOneCheckboxToBeChecked`. Existing AO/common/MO source packages and production authority are unchanged.

The local gallery and packed-package checks also exercise the nested four-role invitation form in [Approve Org at revision `cc8a3ea8e06c49caee89e63214c1ea07cd6070e1`](https://github.com/hmcts/rpx-xui-approve-org/blob/cc8a3ea8e06c49caee89e63214c1ea07cd6070e1/src/org-manager/containers/reinvite-user/reinvite-user.component.ts). This is a synthetic Core contract check; Approve Org still uses CommonLib, so it does not prove consumer adoption or application acceptance.

The same entry now exports CommonLib's `dateValidator` and `radioGroupValidator` from that revision. `radioGroupValidator` retains its `{ isRadioGroupInvalid: true }` error when any child is invalid and returns `null` for an empty group. `dateValidator` retains the `{ dateIsInvalid: true }` key and requires `day`, `month` and `year` controls. **Intentional compatibility correction:** CommonLib subtracts one from both day and year before constructing a JavaScript `Date`, which can let an impossible date such as 31 February pass. Core validates the entered calendar date directly, including leap years, and rejects blank or invalid parts. The copied Manage Org validator has the same defect and is not changed in this library PR; consumer cutover needs an explicit regression check. Core's `ui/gov-date` component validator remains separate because it has a different error key and supports optional empty dates.


The focused UI entries preserve the common library contact-details, loading-spinner, due-date, session-dialog, banner and form-label selectors, models and translation labels. The session-dialog adds a translated accessible name and uses native modal focus isolation, restores the previous connected focus target on teardown, and retains explicit stay-signed-in or sign-out actions when Escape is pressed. The spinner exposes changing text through a status region and respects reduced motion. The gallery routes `/contact`, `/spinner`, `/due-date`, `/session-dialog` and `/primitives` exercise component states and translations. Their original 2019 Crown Copyright licences are included in both the built and installed package.

`ui/case-list` exposes the Toolkit 7.4.27 `CaseListModule`, `CaseListComponent`, `TableConfig`, `TableColumnConfig` and `DateTimeFormatUtils` as a selective entry. Its dependency on `ui/ccd-pagination` preserves the numbered `ccd-pagination` page events; `ui/pagination` and `ui/hmcts-pagination` have different contracts and are not substituted. `browser/user-agent` contains the same `BrowserService` class used by the list and editor search-result/text-area paths. The editor imports those shared entries, so it does not keep duplicate component, paginator or service classes. Packed graph checks prove a case-list-only import does not load `case/editor-source` or the Node/server, Media Viewer or payment entries.

The `ui/ccd-pagination` tests exercise the actual Toolkit component independently of the generic and HMCTS paginators: public input defaults and string boolean coercion, keyboard page changes, default and custom labels, one-page auto-hide, page-bounds correction after results shrink, accessibility checks and installed-package behavior. Its `navigationLabel` input defaults to the Toolkit-compatible `Pagination`; set a distinct value when a page renders multiple CCD paginators so their navigation landmarks remain distinguishable. These Core checks do not prove a consumer has switched from Toolkit or establish a production bundle reduction.

The migration preserves Toolkit table, selection and pagination inputs and outputs. It intentionally corrects inherited edges with focused tests: browser predicates are called rather than treated as truthy method references; an empty list is not marked fully selected; an absent `cases` input is normalized to an empty array; selection checkboxes receive explicit accessible names and no longer use colliding empty-label ID references. The accessible name translates only the fixed `Select case` phrase and appends the case identifier locally; this avoids adding the ID through that accessibility label. Legacy text and link cell values continue through `rpxTranslate`, so a consumer that displays an identifier in a text or link column may still include it in translation requests. Changing that existing cell behavior requires a separate consumer compatibility decision. Select-all still applies to the full `cases` input, including entries on other pages. These local synthetic journeys do not establish consumer adoption or assistive-technology acceptance. The original Toolkit source commit is `007d1175b81933bba9685fe26078035e4d55bc23`; the gallery route is `/case-list`.

`case/models` owns the shared Draft and CaseDetails classes; `case/reference` imports that same Draft class and preserves the toolkit case-reference pipe's formatting, draft detection and link handling. The `/case-reference` gallery and installed-package checks cover these contracts. Both case entries retain the original toolkit 2017 HMCTS licence. These slices do not establish application adoption or the complete case renderer.

`case/session-guard` is the small browser route guard for malformed session data. It uses the canonical `SessionStorageService` and shared logger entries. Editor internals reuse those same class identities through internal compatibility re-exports, while `case/notifier` retains its public logger re-export; the guard itself is public only from `case/session-guard`. Consumers own the `/session-error` route and can override it with `SessionErrorRoute`; the error page is loaded by the application's route, so the guard does not eagerly import it. Unit tests verify absent and valid data allow navigation, malformed and JSON `null` redirect, the configured logger and route are honored, and class identity remains shared. Packed browser tests verify absent and valid routes, the malformed-data redirect, lazy error-page loading and that no stored-value snippet reaches browser diagnostics.

`util/json` exposes the Toolkit `safeJsonParse` function through a small entry, and `case/notifier` keeps its existing re-export for compatibility. Both paths use one implementation. Core intentionally logs only the parse error name, whereas Toolkit logs the full exception object; JavaScript syntax errors can include malformed input in their message. The fallback behavior and valid JSON values are preserved, and a sentinel test proves the malformed value is not logged. Web App still imports the Toolkit function; switching those callers is a separate consumer adoption change.

## Node entry point

`@hmcts/rpx-xui-core-lib/node` exports `arrayPatternMatch`, `isStringPatternMatch`, `getUserSessionTimeout`, `hasKey` and `sortArray`, preserved from Node-lib 2.30.35 at `133bfdf4c82f0fb1885932845dba24174edd45d0`. They retain the existing regular-expression, ordering, mutation and object-identity contracts. `AUTH`, `OAUTH2`, `OIDC`, `SESSION` and `SECURITY_POLICY` preserve the legacy constant values. Auth, session and `XuiNode` runtime APIs are available from the explicit Node-only subpaths `@hmcts/rpx-xui-core-lib/node/server`, `/node/server/auth` and `/node/server/session`. Use these imports only in Node server code; the selected server entries load their Node dependencies and are rejected by browser resolution without importing Angular. `SECURITY_POLICY` is compatibility data; applications still own CSP application, origin restrictions and supported Helmet integration.

Core raises its Node-owned Axios floor to `^1.21.1` and Joi to `^18.3.2`, matching the security updates in [Node-lib PR #370](https://github.com/hmcts/rpx-xui-node-lib/pull/370). Core also raises its optional Express peer from `^5.2.1` to `^5.3.0`, matching Node-lib 2.30.36 and the pinned Webapp, Manage Org and Approve Org profiles. Applications using Core's Node server entries must supply Express 5.3.0 or a later 5.x release. The packed server and CSP tests run on Express 5.3.0.

Core's root Yarn configuration sets `body-parser` `^2.4.0` for Express 5.3.0 in the Core workspace. Applications must use their own lockfile and installed graph to verify that Express resolves `body-parser` `^2.4.0` and that both Express and body-parser resolve `qs` `^6.16.2`. Core checks those paths in its locked workspace and packed HTTP fixtures. Applications still own dependency advisory checks for their deployed graph. See the [body-parser advisory](https://github.com/advisories/GHSA-27r3-jxmh-p828) and the [qs maintainer advisory](https://github.com/ljharb/qs/security/advisories/GHSA-w4cr-vjpx-p82q).

### Node migration behaviour changes

These are intentional, observable differences from `rpx-xui-node-lib` master at source revision `722b6284da957dbf4eebde0b49d36574d9664e3e`; Webapp consumer behavior was checked at `3fe8c36f234d1bfa23952d2a5d7fcd35e89700e5`. Core does not claim identical auth/session diagnostics or failure payloads. Node Lib PR [#368](https://github.com/hmcts/rpx-xui-node-lib/pull/368) remains open at `de24e6aaf6c0ac3990581e4f07e95b41961cd088`; its readiness work is still a candidate, not the merged baseline. These differences require consumer review before adoption:

| Area | Core behaviour | Difference and consumer impact |
| --- | --- | --- |
| Authentication/session logging | Logs lifecycle events, HTTP methods/statuses and safe error names. It omits credentials, tokens, state values, callback/provider URLs and query strings, user identifiers/profiles, OIDC metadata, raw errors and Redis client objects. | Log searches and alerts that parse these values or old message text must be updated. Where applicable, original errors still flow through Express `next(error)`; downstream handlers may apply their own logging. Deeper diagnosis may need existing host request/provider diagnostics; this change does not add correlation IDs. |
| Authentication failure payload | `AUTHENTICATE_FAILURE` receives a generic timeout or service-error message instead of the raw provider error and URL. | This is consumer-visible: the current Webapp handler logs and sends `res.locals.message` to App Insights (source `3fe8c36f234d1bfa23952d2a5d7fcd35e89700e5`). Expect different telemetry grouping and less provider detail; consumers must not depend on the old raw payload. |
| OIDC startup discovery failure | Discovery has a 15-second request timeout and retries once after 250 ms. If both attempts fail, strategy readiness stays failed; `XuiNode` forwards the error through Express and does not enter the protected router. Core retry diagnostics record only the error type. | The retry can recover a short provider outage during startup. After the bounded retry is exhausted, this process does not recover authentication automatically; operators must restart it after IdAM discovery is available. The final error still reaches host Express error handling, whose logging policy remains consumer-owned. |
| Logout when IdAM is unavailable | Access/refresh token revocation is best effort, bounded to five seconds per token, and local Passport/session cleanup still runs. | Logout no longer leaves a live local session or returns the old revocation-failure redirect just because IdAM is unavailable. Consumers must treat remote revocation as best effort; local session destruction is the logout guarantee. |
| CSRF token source | Unsafe requests must submit the token in a request body or supported CSRF/XSRF header. The readable `XSRF-TOKEN` cookie is issued for clients to copy into a header, but the server does not accept that cookie itself or a query parameter as proof. | Query-string and cookie-only CSRF submissions now fail. Angular's configured `X-XSRF-TOKEN` header remains supported; consumers that use query tokens must move them to a body field or header. |
| OIDC refresh and recovery | Login/logout routes and Core’s registered GET `/oauth2/callback` bypass keep-alive refresh of the previous session. The callback still validates the new login’s state and nonce. A successful refresh response may omit rotated refresh or ID tokens without deleting the existing values, while a response without an access token fails closed and leaves the current session token set intact. | Login and logout remain available when IdAM introspection/refresh fails. Providers that omit refresh/ID token fields retain the existing session values; malformed refresh responses are sent to Express error handling rather than leaving Passport authenticated with missing tokens. |
| Password-grant form body | `URLSearchParams` encodes every field. | Route-credential grants use a 15-second HTTP timeout and retain the existing request-failure handling. The wire representation changes for reserved characters in username, scope, client ID and client secret; decoded values are preserved and those fields are now safely encoded. |
| Authentication startup | `XuiNode` waits for middleware exposing `waitUntilReady()` before dispatching requests to the configured router. | Node Lib master does not gate dispatch on setup. Open PR #368 adds a setup gate, but its strategy initializer still runs in an unawaited async task. Core also awaits strategy readiness and forwards setup failures through Express `next(error)`, avoiding requests through partially initialized middleware. Custom async middleware may expose the same readiness hook. |
| Redis event dispatch | Dispatch checks for listeners on the event being emitted. | `REDIS_CLIENT_ERROR` listeners now receive errors even when no `REDIS_CLIENT_READY` listener is registered; the event name and emitted error object are unchanged. |
| Logger namespace cache | Cache keys use the complete emitted namespace. | Legacy loggers sharing a final segment could reuse the first prefix and its `DEBUG` filter. Core keeps those prefixes distinct while retaining identical-name reuse, delimiter behavior and late console instrumentation. Check namespace-based diagnostics during cutover; message arguments are unchanged. |
| Dependency installation footprint | Node server dependencies are declared by the Core package; Angular peers remain optional. Runtime imports stay behind explicit Node-only entry points. | Package managers still install and audit the Node dependency graph for browser-only consumers. Selective graph checks prove the chosen browser entry does not load Node server code; they do not reduce install or lockfile size. Avoiding that install cost would require a second published package or consumer-supplied optional peers, changing the one-package/self-contained-Node tradeoff. |

Treat these as migration contract changes or explicit package tradeoffs, not silent cleanup. Validate log/telemetry consumers and startup/error handling during each application's cutover. The Node tests cover redaction, generic failure messages, form encoding, readiness and Redis event routing; package checks prove Node-only resolution and browser-entry isolation, not reduced dependency installation.

`yarn build` compiles the Node tree as CommonJS alongside the Angular output. The tarball includes its own `node/package.json` marker and declarations. `yarn test:node` runs the Node utility contracts, migrated server Jest suite and build-watch regression; the aggregate gate also requires their native TAP report. Packed-package checks exercise `/node`, `/node/server`, `/node/server/auth` and `/node/server/session` in isolated consumers, verify strict declarations and runtime dependency resolution, and reject browser imports. Browser/gallery watch does not watch Node source; run `yarn build` after Node edits.

The full gate records the migrated Node server suite in native Jest JSON at `test-results/node-server.json`, bound to the source snapshot and run through its own `nodeServerUnit` receipt. All registered cases are required by stable spec-path/full-name identity and grouped into authentication strategy, login-handler failure completion, OIDC, token refresh, OAuth2, service authentication, application middleware, file sessions, Redis sessions, content security policy, local HTTP session behavior and logger namespace isolation in the feature matrix. Missing cases, skipped/todo/expected-failure outcomes, retries, zero-expectation cases, interruption, runtime errors, inconsistent totals and changed report bytes cannot satisfy this gate. Every executed outcome in every supervised lane must be registered in `tests/contracts.json` and `tests/feature-evidence-map.json`. The full gate rejects missing, duplicate and unregistered outcomes; adding a passing test without its feature mapping cannot silently expand the suite outside the reviewed inventory. These are required test outcomes, not a claim of complete behavioral coverage; source coverage is reported separately from these outcome counts. Focused `yarn test:node` and `yarn test:node:server` commands produce local results but do not replace the supervised full-run receipts.

### Node content security policy

`@hmcts/rpx-xui-core-lib/node/server/security` provides `csp`, `getContentSecurityPolicy`, `SECURITY_POLICY` and `CspOptions` from Node Lib source `722b6284da957dbf4eebde0b49d36574d9664e3e`. Importing this entry requires the optional `helmet@^8.1.0` peer at runtime. Peer metadata applies to the whole package: a consumer already providing Helmet must satisfy this range even when it imports another entry. Runtime isolation does not isolate package-manager peer constraints. The maintained package gate tests Helmet 8.1.0, 8.2.0 and 8.3.0 with strict declarations, the three frozen app configuration shapes, local HTTP, browser enforcement and dependency audits. The development/main installed fixture and inspected app locks select 8.3.0. The range replaces the legacy library's incompatible Helmet 7 peer declaration; future releases and real app adoption still require validation. Other Node and browser entries do not import Helmet. For logger-only consumers, import `getLogger` and `XuiLogger` from `/node/server/logging`: installed runtime and bundle guards keep authentication, sessions, security and their dependencies out of that entry. The broader `/node/server` convenience entry exposes the same logger implementation.

The middleware keeps the source policy values, per-request nonce, environment/default/explicit-empty-array behavior, array concatenation order and duplicates. `CSP_REPORT_ONLY` still takes effect per request and generated `useDefaults`/`reportOnly` values retain their precedence over the supplied default policy. The injected `getContentSecurityPolicy` helper receives the existing policy object by reference. The broad non-nullish `defaultCsp` option remains accepted; Helmet validates recognized runtime fields.

Three differences are intentional and covered by tests: the CSP-specific merge preserves valid custom iterable directive values instead of the old generic merger corrupting them; it snapshots own root options and directive values once per request when combining generated arrays, so inherited policy values cannot shadow nonce-bearing directives; and an own `__proto__` directive reaches Helmet's invalid-name rejection instead of being silently discarded. It does not reject the valid directive-name tokens `constructor` or `prototype`. There is no runtime deepmerge/fork dependency. These changes do not tighten the allow lists, normalize source strings, remove duplicates or change the existing style-attribute policy. The full gate covers native HTTP headers, real browser enforcement/report-only behavior, packed app option shapes and controlled nonce/header/merge faults. The frozen app fixtures redirect imports and configuration to synthetic local values; they do not establish whole-application cutover or deployment acceptance.

The local HTTP session checks exercise the real Express/express-session middleware with an in-memory store: signed-cookie reuse, fresh and tampered-cookie isolation, uninitialized-session behavior, expiry/HttpOnly/secure flags, and a store error reaching the application handler before the protected route. Controlled wrong-cookie, wrong-store and save-uninitialized faults fail those checks and restoration passes. This proves the middleware contract with that store; it does not establish Redis protocol, deployed TLS or proxy configuration acceptance.

## Translation preparation

`@hmcts/rpx-xui-core-lib/i18n` owns the published Translation 1.2.18 implementation (`c64cbe88f3f84a2d32ca9006f75c48a71a6dfc3b`), including its service/config classes, pipe, module and IndexedDB cache, with the later language-switch fix from source master `ca94b533c796a6f75c56c27dbf13a50b6feed0ed` and core fixes for overlapping request batches, arbitrary phrase dictionary keys, provider-owned work teardown, validated response/locale boundaries and cache-failure recovery. The MIT licence is preserved. Core runtime dependencies are Dexie 4.4.7 and Luxon 2.5.2. Dexie is aligned with the resolved published legacy cohort; the historical 4.4.4 alias is used only for cache migration tests. Luxon retains the published dependency contract rather than adopting the source workspace's Luxon 3 build dependency.

`yarn test:i18n` runs all 91 inventoried translation contracts in Angular 20's experimental Vitest Chromium runner with zoneless timing, then checks the separate browser host with Playwright. The native Vitest receipt at `test-results/i18n/vitest.json` records the installed runner version, every test outcome, unhandled errors and console diagnostics. The lane requires the exact 91-name inventory and removes any old receipt before running. Known test-scoped cache-failure diagnostics are accepted; unexpected or unattributed browser console errors fail the evidence gate. Playwright JUnit at `test-results/i18n/driver-junit.xml` reports the one host driver, not the 91 translation contracts. `yarn test:browser` also exercises the lazily loaded [translation gallery](http://127.0.0.1:4307/translation): locale persistence, real HTTP, IndexedDB cache reuse after reload, HTTP-error fallback, and a delayed response after switching language. The gallery uses built `/i18n` output; validation startup does not import it eagerly.

New `tests/i18n/**/*.spec.ts` files are discovered by the Vitest target. The independent contract inventory requires every existing outcome exactly once; update it when adding or intentionally changing a contract. Angular's unit-test builder is experimental, so its browser-runner behavior remains an adoption risk until the complete CI lane is green.
For values that must remain literal, pass a separate literal map as the third argument to `getTranslationWithReplacements$`, for example `service.getTranslationWithReplacements$('Hello %NAME%', {}, { NAME: name })`. In templates use `phrase | rpxTranslate: null: undefined: { NAME: name }`. Literal values are inserted without translation or translation-cache storage and retain their exact whitespace. Existing string replacements retain their translation behaviour. A key cannot appear in both maps. Callers must still avoid passing personal data as the phrase itself or as a translatable replacement; changing this API does not automatically migrate existing consumers.

`yarn test:cache-upgrade` first rejects a controlled baseline source mismatch, then checks sequential cache reuse between published legacy translation, a historical Dexie 4.4.4 core baseline and the installed Dexie 4.4.7 candidate. It covers both directions, expired-row refresh and literal-value privacy after reload. The historical baseline must have the same core source as the candidate; receipts verify source and bundled versions. Run `yarn build` and `yarn test:package` first: the lane verifies and uses the tarball produced by that package check. It uses separate browser documents at the same origin and path; no-refetch observation is bounded to 75 ms after cached rendering. Reports and the package/source-map receipt are under `test-results/cache-upgrade-*`. This does not establish simultaneous provider identity, deployed application behaviour or release compatibility.

Translation input is a data boundary: send only approved static UI text to the configured service. Existing string replacements are themselves translated; do not assume they stay local. User and case values passed directly as phrases can also reach HTTP and persistent IndexedDB. Consumer owners must classify these values, choose an approved endpoint and decide cache lifetime before adoption. Browser storage is an optional cache, not confidential storage. HTTP errors and validated malformed responses return source-text fallbacks without persisting them in IndexedDB. Legacy Translation persisted HTTP-error fallbacks; Core avoids retaining outage text as a successful translation. This does not guarantee a new request for the same phrase within the current in-memory batch. Storage failures preserve usable output and log only fixed failure categories.

When adding or renaming an i18n contract, update `tests/contracts.json`, `tests/feature-evidence-map.json` and the explicit `i18nNames` successful-report fixture in `tests/contract-gate.test.mjs`. Run `yarn test:contracts` to check those references, then execute the relevant translation tests.

### Legacy test dispositions

[The disposition record](tests/legacy-test-dispositions.json) links 44 curated public behaviour groups to frozen legacy scenarios, their runners and existing required Core test IDs. It records reuse or redesign rationale, known gaps and pending source-owner and consumer acceptance. It is a partial cross-reference, not a complete parity claim or a new test runner. The [Node contract crosswalk](docs/validation/node-contract-dispositions.md) records the complete engineering mapping for its frozen source scope; owner, deviation and backend acceptance remain pending.

When moving a contract, add its legacy intent and Core references to this record. Keep unresolved intent explicit; do not retire a requirement without its owner’s acceptance. The existing `test:contracts` checks reject unknown case references and duplicate group IDs. Execute the relevant tests separately; a valid record is not a passing test run.

### Odhín browser reports

The browser and installed-package/cache lanes use common-lib’s patched Odhín 1.1.8 reporter and responsive presentation. Their reports are `test-results/odhin/browser/index.html` and `test-results/odhin/cache-upgrade/index.html`. These describe browser tests; native JSON, JUnit, unit-test and package evidence under `test-results/`, plus the Actions result, establish the full validation result. Reporter provenance is recorded in [tests/reporters/PROVENANCE.md](tests/reporters/PROVENANCE.md).

The browser report opens on Dashboard. Tests starts at 100 rows per page, with 10, 25 and 50 also available. Browser contracts shows required browser outcomes. Feature evidence shows the aggregate matrix once the evidence gate has run. Cache-upgrade reports have Dashboard and Tests.

The existing native HTML, JSON and JUnit reports remain enabled by default. `PLAYWRIGHT_DEFAULT_REPORTER` changes the terminal reporter (`list` locally, `dot` in CI); `PLAYWRIGHT_REPORTERS=list,odhin` selects an explicit set for a standalone run. Use `PW_ODHIN_OUTPUT` to change the common output directory (each lane gets its own subdirectory), and `PW_ODHIN_RELEASE` to override the release label, which otherwise follows `package.json`. CI keeps complete passing and failing detail. Local runs default to lightweight passing-test detail; use `PW_ODHIN_LIGHTWEIGHT=false` for full detail or `true` for lightweight output. This does not change the responsive layout. Automatic serving and embedded assets/attachments are explicitly unsupported in the pruned reporter; use the HTTP preview command below.

After a normal build, `yarn test:browser` and `yarn test:cache-upgrade` generate the reports. Preview them with `python3 -m http.server 8091 --directory test-results/odhin`, then open [the browser report](http://127.0.0.1:8091/browser/index.html) or [the installed-package report](http://127.0.0.1:8091/cache-upgrade/index.html). `yarn test:reporters` exercises the actual patched reporter with passing and deliberately failing fixtures, verifies desktop/mobile rendering, and checks publication navigation and input validation; the deliberately failing fixture must be detected for this check to pass.

The test-results table starts at **100 rows per page**, with 10, 25, 50 and 100 available. Page-length state is not persisted, so every generated report opens with the full 100-row view.

Local report UI check failures retain a Playwright trace in `test-results/reporter-failure-traces/`. Each trace covers the local report check that exercised the generated report. The reporter self-tests deliberately trigger failures, so their diagnostic traces remain available even when the suite passes.

CI uploads native evidence and generated Odhín artifacts even when a test fails. The separate publishing workflow accepts only completed push/manual CI runs from this repository’s default branch. PRs, including forks, receive downloadable artifacts and cannot publish. Pages provides report-index, branch-history and exact-run links back to Actions evidence; an identical publisher retry can finish a failed deployment without overwriting an archived run.

Before enabling publication, repository owners must configure GitHub Pages to use **GitHub Actions**, allow the `github-pages` environment to deploy the default branch, and permit the workflow token to write the `odhin-reports` archive branch. Keep any required environment approval in place. These settings and remote publication are not changed by the local implementation. Report archives can contain screenshots, traces and failure logs; retain only approved synthetic data in these browser lanes and apply the repository’s access and retention policy to published evidence.

The package gate now packs the real private preview project in the owning Translation repository at the commit and input hashes in `tests/fixtures/compatibility/translation-counterpart.json`, then installs that tarball unchanged alongside the Core candidate. Every runtime export must retain canonical identity; strict legacy-resolution types, root/child scopes, browser requests, real IndexedDB reload continuity and scoped teardown are exercised through the installed old-name package. A duplicate-service fault must fail the identity check and pass after restoration. This is counterpart preparation, not a released legacy facade or acceptance of existing Media Viewer/payment dependencies. Prefer coordinated direct external cutover where owners can supply compatible releases; retain a pure reexport facade for supported old-name callers. Real external graphs, cancellation/teardown and concurrency behavior, supported consumer adoption, releases and cache/provider continuity across those upgrades remain acceptance gates. No application should initialize an old implementation alongside core translation.

The `ui/loading-state` service tracks overlapping operations with opaque, per-instance tokens. Tokens include a sequence so operations started at the same clock reading remain distinct; return a token to the same service instance that created it. The service retains the original browser `window.performance` requirement.

## Full package compatibility preparation

`tests/fixtures/compatibility/prospective-package.json` is the concrete eventual dependency/peer/type proposal for all four libraries. Its ownership ledger also includes emitted imports missing from published metadata. It does not widen the current distribution or add unimplemented public entries. Exact source versions, host heads, checked-in manager hashes and locked host toolchains are frozen alongside the proposal.

Run `yarn test:compatibility:contracts` for the deterministic acceptance checks. Run `yarn build` immediately before `yarn test:compatibility`; the matrix packs the existing `dist/core-lib` output and records its SHA-256, so an older build would not represent the checked-out source. It then runs clean and immutable installations under core Yarn4.19.0, MC4.17.1, MO4.9.2, AO4.10.3 and the standalone MC API's declared4.7.0. Actual host framework/tooling versions are retained; MC's existing checked-in minimum-age setting is reproduced. `test-results/compatibility/` retains the candidate, native logs, peer explanations, locks and a report. The temporary fixture paths are printed and retained for inspection. This is an installation-surface rehearsal, not a full application build or completed source migration. The clean and immutable acceptance checks reject native peer warnings (YN0002, YN0060 and YN0086) in either the no-Core baseline or the candidate, even when Yarn exits zero. The baseline diff remains diagnostic: an existing warning is not a compatibility waiver.

When changing a historical profile or its source contract, run `node tests/fixtures/compatibility/verify-source-contract.mjs WORKSPACE CORE_CHECKOUT YARN_4_7_BINARY` with local repositories containing the pinned Git objects and the official standalone Yarn binary. The verifier checks its pinned hash and independently derives profile values from the original manifests, locks, configuration and builder data. It does not accept matching edits to the two profile copies as source evidence. The separate `core-current-contract.json` describes the current build cohort and is checked against live source inputs before the matrix packs a candidate; update it deliberately alongside a coherent core upgrade.

Webapp root/API profiles are frozen to current source `3fe8c36f234d1bfa23952d2a5d7fcd35e89700e5`, including AppInsights 3.17.1, global-agent 4.1.8 and the production API webpack toolchain. Manage Org is pinned to `a2f8580f0815818e041650a4cce397c86789f9ca`; Approve Org remains pinned to `cc8a3ea8e06c49caee89e63214c1ea07cd6070e1`. Each profile uses its exact source manifest, Yarn lock, manager and host resolutions; native peer diagnostics still block acceptance. The standalone API declares AppInsights/Express and uses explicit root-lock selections under its own Yarn 4.7.0; there is no separate API lock or manager configuration. This does not prove real server startup, telemetry or host adoption. Earlier matrix receipts remain historical.

The full graph is currently **blocked**, so this command deliberately exits nonzero. Real Viewer 4.2.49 still depends on `mutable-div` 2.x; the published `mutable-div@2.0.0` peers only with Angular 16, excluding the Angular 20 cohort. Current host locks still combine NgRx Router Store 21 with Store/Effects 20 and Zone 0.16.x with Angular's declared 0.15.x range. Published translation 1.2.19 still needs the installed-identity probe to pass alongside Core's facade; a compatible immutable facade/external release set or coordinated direct source cutover is required. Passing the real private preview counterpart is still insufficient for registry release-set or application acceptance. No peer errors are ignored, required peers made optional, resolutions forced, or security/header support inferred from a successful install.

The published Node declaration baseline separately fails a clean strict consumer without its dev-only public type providers. Explicit provider ownership fixes that observed closure. The current Node entries have local runtime and packed-package evidence; actual consumer startup, shared Passport/session identity through any legacy facade, and accepted Helmet support policy remain gates. Open decisions in `decisions.json` prevent a successful-install-only result from becoming a compatibility claim. These gates precede broad migration and adoption.

## Architecture contract

One installed package must not become one eagerly loaded application bundle. The planned package uses real capability entry points, with no root aggregate module. Small startup/UI/validation consumers must not retain the case renderer or Node implementation. Applications own route-level dynamic loading; entry points alone do not make imports lazy. Installing one package still installs its declared dependency set.

Candidate boundaries include session support, case configuration, validation, focused UI capabilities, case lists, the coupled case renderer, translation and Node services. Names and granularity remain subject to real dependency graphs and packed-output evidence. Do not add placeholder public APIs to reserve them.

Before bulk migration:

1. Confirm supported consumers, framework versions and the complete dependency contract.
2. Prove browser/server isolation and declaration resolution using the actual packed artifact, including the Node CommonJS marker.
3. Prove canonical translation ownership and the legacy facade with compatible external Media Viewer/payment releases and a representative case path.
4. Measure small-consumer, startup-versus-renderer and list-only loading with the consumers' real builders.

Broader supported Angular cohorts and the complete future manifest remain design/compatibility gates. This foundation proves only its concrete initial APF dependency graph; publishing credentials and release automation remain absent. Package release must eventually publish the exact tested tarball without rebuilding it.

## Dependency and release assurance

The separate CI `dependency-audit` job uses the checked-in Yarn release to audit the full locked runtime and development graph. CI explicitly enables Yarn hardened mode for both jobs. The audit job installs with dependency build scripts disabled, retains `dependency-audit.jsonl`, and fails on reported findings or scanner errors. Reproduce it with `yarn npm audit --all --recursive --json`. Triage named advisories separately from deprecation notices; an empty GitHub alert list does not replace this check. Unresolved results remain visible until fixed or explicitly assessed by the security owner; do not add blanket ignores or force incompatible transitive majors.

The Jest development dependency graph pins `glob@14.0.6` and `minimatch@11.0.8` for their affected parents. Only `jest-config` resolves `deepmerge` to the MIT-licensed [`@shivammathur/deepmerge@4.3.2`](https://github.com/shivammathur/deepmerge/commit/9e04a97afa90b9d50883dd723f7d0fb0d2c16dca) fork: the original package has no patched release for GHSA-gcqx-w48m-w2h4. Its published code adds prototype-key guards; the tooling tests check normal configuration merging and the affected boundary. The exact version and lock checksum pin this additional maintainer dependency. It is development tooling only and is absent from the published library runtime. Revisit the scoped alias when the original project publishes an accepted fix; do not remove the regression checks or suppress the advisory.

ESLint 10.14.0 and typescript-eslint 8.72.2 support the pinned Node 24 and TypeScript 5.9 cohort. Seven version-specific parent resolutions select real upstream minimatch 11.0.8 and glob 14.0.6 releases for ESLint, its config-array matcher, the TypeScript parser project service, npm package preparation, its content-addressable cache, ignore-file traversal and TUF delegation matching. The parents still request older vulnerable majors; these replacements are limited to their verified matching/traversal APIs, with no consumer peer override. `yarn test:tooling-security` checks actual parent resolution, file discovery and rule detection, typed-project matching, package preparation, bounded pattern expansion and cancellation. See the [glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249), [glob changes](https://github.com/isaacs/node-glob/blob/v14.0.6/changelog.md) and [minimatch changes](https://github.com/isaacs/minimatch/blob/v11.0.8/changelog.md). Preserve registry age gates and hardened installation; retire each resolution when its parent natively supports the fixed dependency. These contract checks do not replace the full locked-graph audit. The exact `minimatch@11.0.8` and `glob@14.0.6` descriptors are preapproved for security fixes; Yarn's default age gate remains active for every other package version.

Repository administrators must verify real clean, failing and fork workflow behaviour before making additional contexts required. Secret scanning, push protection, alert routing and bypass review are repository/organisation settings and need their own read-back evidence; this workflow does not enable them. Preserve existing approvals and required checks.

For every candidate, retain source/run identity, native results, the tested tarball and digest, the dependency report and independent review. The EXUI code owners review engineering changes; name a security champion for weekly alert/update triage and monthly access, exception, toolchain and compatibility reviews. Assign remediation dates under the applicable policy instead of inventing a repository SLA. An escaped defect needs a cause-led regression that fails under the original fault.

Library package publication remains disabled. Before adoption, consumer and release owners must accept real app builds/journeys, supported dependency cohorts, input/privacy and accessibility behaviour, an SBOM/licence review, retained evidence and a rollback rehearsal. A future authorised release must publish the tested bytes and verify the downloaded digest; successful synthetic fixtures alone do not establish those conditions.

### Rehearse a candidate release set offline

Use Node 24.22.2, the installed workspace dependencies and `/usr/bin/tar`. Prepare an expected release set from the independently retained package records, with one `name`, exact `version` and lowercase SHA-256 `sha256` per member. Include each Core, Translation facade, Media Viewer and payment artifact required by the candidate plan. This example shows the record shape for one member of a local preview set.

```json
{
  "schemaVersion": 1,
  "packages": [
    {
      "name": "@hmcts/rpx-xui-core-lib",
      "version": "0.0.0",
      "sha256": "<SHA-256 from the retained package evidence>"
    }
  ]
}
```

Pass the expected record and the actual prepacked tarballs being checked. The package lane retains the Core tarball at `test-results/package-evidence/candidate.tgz` and its digest in `test-results/package.json` under `package.sha256`.

```sh
node scripts/check-release-set.mjs expected.json core.tgz translation.tgz viewer.tgz payment.tgz
```

The verifier reads the supplied files and writes a JSON confirmation to stdout only when every archive matches its expected digest, name and version. To rehearse partial publication, omit a member, then supply a member from the previous set. Both attempts must fail. Recheck the separately retained previous set, then supply the missing candidate member and verify the complete candidate again.

This checks local package identities and completeness. The release owner still needs to agree the publishable version set, authorize trusted publication, verify the registry-resolved tuple and consumer locks, and rehearse recovery. See the [migration playbook](https://hmcts.atlassian.net/wiki/spaces/EXUI/pages/377619157).

## Design and contribution

- [EXUI-5327](https://hmcts.atlassian.net/browse/EXUI-5327)
- [Architecture proposal](https://hmcts.atlassian.net/wiki/spaces/EXUI/pages/377880620/RPX+XUI+Core+Library+One+shared+core+selective+loading+EXUI-5327)
- [Contributing](.github/CONTRIBUTING.md)
- [Security policy](SECURITY.md)

EXUI owns this repository. Changes go through a pull request to `master`, the required `build` check and human review. Licensed under the [MIT licence](LICENCE).

`case/sharing` supplies the case-sharing models and error messages used by webapp and manage organisations. These are copied from CommonLib commit `f8566da8a53bff16177deeef824a0642a631285c`, retain the original 2019 Crown Copyright licence, and remain a selective entry point; application adoption is not implied.

The local `case/selected-case` candidate provides the selected-case, list and confirmation components from CommonLib commit `81c1d2da7436bb901cc27f64935991a8123f8ba8`, using Core's sharing state and models. The confirmation component requires the Angular Router peer. The components now unsubscribe from shared state when destroyed; the legacy components left those subscriptions active. User row IDs now include the case ID to avoid collisions across cases; existing selectors for the old IDs need review. The accordion's `aria-controls` now points to its content ID; GOV.UK Frontend initialization controls its expanded state; local keyboard and scoped Axe checks pass, while real screen-reader and consumer review remain required. The list's `synchronizeStore` output now declares the array it emits; the legacy declaration said one `SharedCase`. This source-level type correction needs consumer review. Local unit and browser contracts cover teardown, removal, cancellation and confirmation; coexistence with the legacy state service, real translated content and consumer adoption still require validation.

The `case/share-case` entry includes the sharing and confirmation containers, user selector and error summary from the same CommonLib revision. Their state and input subscriptions now stop on destruction; continue validation reads one state emission rather than retaining a subscription after every click. The Add button now starts disabled until a user is selected; the legacy component initially allowed an attempt with no user. A missing user-picker label now falls back to the translatable 'Find a person' text; the Webapp caller currently supplies no label. Searching while the asynchronous user list is null now returns no matches instead of throwing, then refreshes the current query when the list arrives. The user selector uses Angular Material's current autocomplete API. Its visible label and hint now identify and describe the actual input, rather than using the hint as the input's name; `add-user-input` remains on the custom element for existing selectors, and the actual input uses `add-user-control`. The selected-cases heading is now an `h2` instead of `h3`. These are migration changes requiring consumer review. Synthetic browser checks exercise user lookup and addition, removal, no-change and last-user validation, and a scoped Axe scan. Multiple forms on the same page currently reuse IDs: a local two-form browser probe showed the second input receiving the first form’s accessible label. Each sharing or confirmation component now provides its own sharing-state service, so separate forms do not overwrite each other. This differs from Common Lib’s root-shared state; consumers that inject the root service and expect it to mirror a component must migrate to the component input and output contract. When rendering more than one sharing form, give each additional form a unique `idPrefix` (for example `second-`); the empty default retains existing single-form IDs. Reusing an empty or duplicate prefix still creates duplicate IDs. The error summary now uses a keyboard-accessible fragment link and focuses the relevant cases region; the local browser test covers Enter activation. Real application navigation, screen-reader review and consumer compatibility remain unverified.

The local packed-consumer checks exercise both sharing entry points and their focused unit contracts. Their browser bundles exclude the Media Viewer and payment component in that fixture; this does not measure an application's production bundle or establish mixed-library compatibility. The synthetic host also navigates to the Core confirmation component with pending changes; real application routes and acceptance remain outstanding.

### CommonLib secondary entries

Use selective imports under `@hmcts/rpx-xui-core-lib/` for `browser/window`, `browser/session-storage`, `reference/locations`, `reference/ref-data`, `terms/models`, `terms/confirmation`, `ui/cookie`, `ui/cookie-banner`, `ui/feature-toggle`, `ui/launch-darkly`, `ui/feature-toggle-directive`, `ui/feature-toggle-guard`, `ui/role-state`, `ui/role-guard`, `ui/task-data`, `ui/pagination`, `ui/hmcts-pagination`, `ui/hmcts-error-summary`, `ui/hmcts-sub-navigation`, `ui/address`, `ui/google-analytics`, `ui/google-tag-manager`, `ui/manage-session`, `ui/timeout-notifications`, `ui/let`, `ui/tabs`, `ui/gov-uk-table`, `ui/hmcts-identity-bar`, `address/normalization`, and `case/sharing-state`. Terms models are types; importing them as types contributes no runtime library code. Task data uses session storage, and the feature directive uses the feature service. Feature and role route guards have dedicated entries that depend on Angular Router; `ui/role-guard` re-exports `RoleMatching` from `ui/role-state` so both entries use the same enum. These guards provide client-side route gating only; they do not replace server-side authorization. `ui/feature-toggle` remains a lightweight contract entry; it does not import LaunchDarkly.

`ui/let`, `ui/tabs`, `ui/gov-uk-table` and `ui/hmcts-identity-bar` are independent CommonLib entries, so applications load only the module they import. They retain the CommonLib selectors and inputs. The table keeps translated captions and headings, row-header selection, links and `dd/MM/yyyy` date formatting; the identity bar renders `content.name` and stays hidden when the name is empty or the content/name has not arrived. This null-safe behavior is a deliberate correction to the source setter, which dereferenced `content.name` and threw for a null or incomplete asynchronous identity. The identity bar keeps the upstream styles but imports Core's GOV.UK base Sass module so all of its GOV.UK mixins resolve in the package build; this is a build-compatibility adjustment, not an intended visual change. Package checks verify public declarations and separate import graphs. Chromium checks cover template updates and falsy values, keyboard tab changes, translated identity and table labels, date and link rendering, row-header options, custom table classes and Axe. Current Web App, Approve Org and Manage Org template scans found no direct use of these four CommonLib selectors. Manage Organisations has a separately owned `app-govuk-table`; this migration slice does not change that app implementation or establish consumer adoption. Let and tabs are based on CommonLib commit `4b63706d8c0e056720db07da0a650825d287fae0`; table and identity bar are based on `880125eec3a561ba5e4938a4fed8a6077688fb0e`. Each entry carries its upstream MIT licence.

### CommonLib analytics and session runtime services

Four CommonLib services now have separate Core entry points: `ui/google-analytics`, `ui/google-tag-manager`, `ui/manage-session` and `ui/timeout-notifications`. Import only the service an application uses; they are not barrel-exported from Core's primary entry. `@ng-idle/core` and `@ng-idle/keepalive` are optional peers at 16.0.0, and only the two session entries import them. The package graph check verifies each built entry keeps unrelated editor, Media Viewer, payment and Node code out of that entry's bundle.

The analytics services keep their public class and method names, public key properties, route page-view payloads, user-event payloads and the GTM virtual-page payload. Initialization is explicit and remains under the consuming application's existing configuration and consent decisions. Core does not start either vendor service automatically. The GA implementation intentionally replaces CommonLib's inline executable script, which interpolated the analytics key into HTML, with a JavaScript data-layer queue and a URL-encoded external script URL. The shim queues each call as an `Arguments` object to preserve the CommonLib queue contract; local tests check initialization, events and route updates without contacting Google's live script. Failed script insertion retains CommonLib's console error signal, does not insert inline markup, and can be retried without duplicating initial configuration or route subscriptions. This is a security and lifecycle improvement; consumer owners still need to verify consent gating, environment-specific keys and analytics acceptance in each app.

The session services retain their idle schedule calculations, interrupt sources, countdown formatting and event names. Their unit tests verify the current contract and cleanup; a Chromium diagnostic journey exercises event wiring. That browser host substitutes controlled Idle and Keepalive probes, so it does not validate real timers, backend keep-alive calls or an application's sign-out flow. Those checks remain required in each consumer before adoption. Run the focused local slice with `yarn build && yarn test:runtime-services && yarn lint`; run `yarn test:all` for the repository evidence gate. The focused browser test intercepts and aborts vendor script requests, so test runs do not rely on sending analytics to Google.

### CommonLib HMCTS error summary and sub-navigation

`ui/hmcts-error-summary` and `ui/hmcts-sub-navigation` are independent secondary entries based on CommonLib revision [`880125eec3a561ba5e4938a4fed8a6077688fb0e`](https://github.com/hmcts/rpx-xui-common-lib/tree/880125eec3a561ba5e4938a4fed8a6077688fb0e/projects/exui-common-lib/src/lib/gov-ui/components). They retain the `xuilib-hmcts-error-summary` and `xuilib-hmcts-sub-navigation` selectors, public component names, message and navigation item shapes, translated text, router links and page-title behavior. Both entries load only their own control plus Core translation; Angular Router is a declared peer dependency. Neither is exported through Core's primary entry. Web App source currently uses both controls; this migration does not switch application imports or providers.

The migration records three small behavior corrections. Error targets use `getElementById`, which supports valid HTML IDs containing CSS punctuation and avoids parsing caller IDs as CSS selectors. Error-summary focus waits until Angular has inserted the updated summary and its pending timer is cancelled on destruction; the old synchronous `ngOnChanges` focus ran before the conditional summary existed. The fragment anchor uses an empty router command array so Angular emits a real `href`; the source's empty string produced a bare anchor in the local browser reproduction. Warning banners now use `role="alert"` so dynamically displayed warning text is announced. These changes preserve the normal flow and address the malformed-ID, missing-focus, non-link and announcement gaps demonstrated by the browser tests.

The five required Chromium contracts cover active/inactive navigation, the generated fragment link, focusing ordinary and punctuation-bearing field IDs, missing targets, title updates and clearing, warning announcement, and a scoped Axe scan. Package graph checks verify each entry is separately importable and does not pull the case editor, Media Viewer, payment component or Node code. This is Core-only evidence; Web App, Approve Organisation and Manage Organisations still need real consumer cutover review, route/provider checks and assistive-technology acceptance.

### LaunchDarkly feature toggles

`@hmcts/rpx-xui-core-lib/ui/launch-darkly` exports `LaunchDarklyService` separately from the lightweight `ui/feature-toggle` contract. Applications that do not use LaunchDarkly therefore do not load its SDK. `launchdarkly-js-client-sdk` is an optional peer (`^3.8.1`); install it only in consumers that provide this implementation. The service preserves the CommonLib user context and flag methods, uses the context passed to SDK initialization without a duplicate initial `identify()`, reuses one client when the client ID stays the same, and closes the previous client when the ID changes. On identity changes it resets observed flags to their defaults until the new identity is ready; failed identification stays on defaults rather than exposing another user's flags. `getValueOnce()` now completes after the first ready value, consistent with its one-value purpose.

These are deliberate improvements over CommonLib's repeated client initialization and unbounded flag listeners. Unit coverage exercises defaults, live updates, identity races/failures, client replacement and service destruction; the package graph verifies the SDK is isolated to its own entry and remains optional for Node-only consumers. Consumers must preserve their actual LaunchDarkly provider wiring at cutover. In particular, Web App has a custom `McLaunchDarklyService` subclass and singleton guard that must be carried over or intentionally retired after checking its injector behavior. The tests mock the SDK: they do not verify project keys, browser network policy, production flag configuration or application journeys. Those remain consumer acceptance checks.

`ui/cookie-banner` provides the CommonLib `xuilib-cookie-banner` selector used by Web App and Manage Organisations. It is copied from CommonLib commit `f8566da8a53bff16177deeef824a0642a631285c` and retains its Crown Copyright licence. It depends on `ui/cookie` and `i18n`; consumers import this entry only where the banner is needed. It preserves the consent values, 365-day expiry, output names and Dynatrace opt-in behavior. The accessible region name now uses translated text, and the component reads the browser window from Angular's `DOCUMENT` token so server rendering without a window can safely skip reload. Tests that previously overrode CommonLib's `windowToken` must provide a `DOCUMENT` whose `defaultView` contains the browser window (or is `null` for the server case). The public output payload types and `window` property type remain broad for compatibility. Local unit, Chromium, package-graph and packed-consumer checks cover this entry; those checks do not establish that either application has cut over.

Run `yarn build`, `yarn lint`, and `yarn test:all` locally for the supervised complete evidence gate. For a focused investigation, use `yarn test:locations`, `yarn test:ref-data`, `yarn test:window`, `yarn test:cookie`, `yarn test:cookie-banner`, `yarn test:feature-toggle`, or `yarn test:roles` after building. The feature-toggle lane covers the service, directive and route guard; focused runs do not replace the full evidence gate.

These entries introduce new Angular injection tokens even where the service behaviour mirrors CommonLib. The Core feature-toggle service is still a contract stub; during migration, keep the existing CommonLib implementation as the single instance and alias the Core `FeatureToggleService` token to it with `useExisting`. Consumers must explicitly coordinate provider scopes; synthetic alias tests do not establish application-wide singleton identity. Avoid declaring both versions of the feature-toggle directive in the same Angular scope because they use the same selector. Validate each consumer's routing, providers and actual user journeys before replacing its existing imports.

The route guard preserves the current CommonLib contract: all `needsFeaturesEnabled` flags use a `true` fallback and must be enabled by default; only literal `expectFeatureEnabled: false` inverts that aggregate; a mismatch returns `featureDisabledRedirect`. Route data must provide a `needsFeaturesEnabled` array. As in CommonLib, a missing array throws and an empty array completes without a decision, which Angular Router treats as a navigation error. Consumer applications should keep their existing feature service as the single instance through an explicit `useExisting` provider alias while both libraries are in use.

### Pagination controls

The generic CommonLib `xuilib-pagination` control is available from `@hmcts/rpx-xui-core-lib/ui/pagination`. It preserves the `moreItems` and `firstRecord` inputs, `previousPage` and `nextPage` outputs, and the legacy `null` event payload. Its active actions remain links and its inactive actions remain non-interactive text, preserving the existing consumer selectors and behavior. Both controls now name the navigation landmark with a translated `aria-label` instead of a separate visually hidden label element. Its translated navigation name defaults to `Pagination navigation`; set `navigationLabel` when several pagination landmarks appear on the same page. The additive `paginationId` input defaults to the legacy `pagination-label`; consumers rendering more than one instance should supply distinct values.

`@hmcts/rpx-xui-core-lib/ui/hmcts-pagination` exposes the HMCTS numbered paginator used by `ui/user-list` and organisation lists. Its translated `navigationLabel` also defaults to `Pagination navigation` and can distinguish multiple paginators. Active page actions remain anchors because current CommonLib consumer tests select those anchors; Core prevents the `#` target from changing the route or page position. This avoids importing Angular Router into the selective pagination entry while preserving the consumer selector. The old fixed HMCTS `id="pagination-label"` is removed because it repeats when a page renders multiple paginators; inspected consumer apps do not select that ID. The user-list module continues to export that same component through its existing entry, so importing `ui/user-list` and importing `ui/hmcts-pagination` do not create duplicate component identities. Each entry has its own package graph; the generic control does not pull the numbered paginator, and either pagination entry excludes the case editor and Node implementation. Local Chromium tests cover keyboard operation, independent list state, the unchanged null event payload and automated accessibility checks. Real application styling, translated content and screen-reader acceptance remain consumer gates.

### Address lookup

The CommonLib address picker is available from `@hmcts/rpx-xui-core-lib/ui/address`. It preserves the `xuilib-write-address-field` and `xuilib-write-address-inputs` selectors, the camelCase `AddressModel`, address option labels, message constants, and the lookup outputs used by callers. The address selector receives focus when lookup results render, matching CommonLib's `focusElement` behavior. As in CommonLib, the consuming application provides `AddressService`; its lookup continues to call `/external/addresses?postcode=...`, returns an empty list for an empty postcode, maps the DPA result and labels selected addresses as `United Kingdom`.

The picker corrects one source styling defect: the inherited negative bottom margin pulled the manual-entry link over the Find address button in the local browser journey. Core uses normal spacing so both controls remain separately visible and operable. Consumer styling should still be checked during adoption.

`@hmcts/rpx-xui-core-lib/address/normalization` contains the shared pure postcode line parser and formatter. The address UI maps those fields into the CommonLib model; the editor maps them into the Toolkit PascalCase model and keeps its Welsh country-name rule. The small normalization entry has no Angular dependency. The address graph contains only the address UI, Angular forms/http peers and normalization entry; it does not load the full case editor, router, Node server, Media Viewer or payment component. Local unit contracts cover RD06 and ordinary DPA layout, line shifting/title casing, missing fields, service URL and response mapping, empty input, error propagation and model shape. The browser gallery checks the synthetic lookup/selection and request-failure empty state with Axe. Applications still own the real endpoint/proxy, caller validation and provider wiring; consumer styling, translations, application adoption and screen-reader acceptance remain to be verified.

### Hearing lookups

The CommonLib judicial and venue autocomplete controls are available as separate secondary entries: `@hmcts/rpx-xui-core-lib/ui/search-judicials` and `@hmcts/rpx-xui-core-lib/ui/search-venue`. Import only the module needed by the feature. Both retain the `xuilib-search-judicials` / `xuilib-search-venue` selectors and source form/event contracts, including the three-character minimum, selected-item exclusion, object selection, FormArray ID insertion and no-payload keydown notification (`undefined` at runtime).

The controls reuse Core's `FindAPersonService.searchJudicial` and `LocationService.searchLocations` APIs. Their requests use the existing Core endpoint and request formats. Each latest search replaces the preceding request; clearing the query, choosing an option or destroying the component cancels pending work. A unique exact judge full-name or venue-name match is selected and emitted automatically, as in CommonLib. When duplicate records have the same exact display name, Core leaves them for explicit selection rather than automatically selecting an ambiguous record; this is an intentional safety improvement. Failed requests now present the same empty-result state as a valid search with no matches, and a later query can retry. This replaces CommonLib's unmanaged `mergeMap` subscriptions, which could allow stale results and leave subscriptions active after component destruction.

Both controls retain CommonLib's public `autoCompleteInputBox` `@ViewChild` property. Their visible text follows subsequent changes to the parent control as well as the initial value, so host actions such as adding a venue and resetting the form clear the input. The display callbacks accept both result objects and the strings the controls use for their selected labels, so Angular Material keeps the text visible after initialization and selection.

Inputs can receive an optional `accessibleLabel` for a translated accessible name. Otherwise, associate a real external `<label>` with the input ID. Judicial input IDs preserve the `inputSelectPerson${idValue}` default and accept an additive `inputId` override; venue IDs preserve the `searchVenueLocation` default and accept an `inputId` override to support multiple instances. The external Webapp labels, unique IDs, provider switch and hearing flows still require application-level cutover review. Local browser coverage exercises the synthetic gallery only; it does not establish production API or screen-reader acceptance.

The components are based on CommonLib source revision `f8566da8a53bff16177deeef824a0642a631285c`. The source checkout used for inspection was dirty, but the two source files were not modified in that checkout. Source component hashes are recorded in the workspace traceability bundle. The original MIT licence and 2019 Crown Copyright notice are included with each packed secondary entry.

The selective `@hmcts/rpx-xui-core-lib/case/editor-date` entry exports the migrated Toolkit `DateInputComponent` and a new `DateInputModule`. Import the module once in a form scope using the existing `cut-date-input` selector and provide Core translation. Avoid importing the legacy Toolkit declaration in the same Angular scope: both declare the same selector. This entry alone does not migrate the case editor or establish identity with a separately loaded editor; consumer integration and complete editor testing remain required.

The `@hmcts/rpx-xui-core-lib/case/editor-tabs` entry exports Toolkit's `TabComponent`, `TabsComponent` and `TabsModule`. The Core editor imports this entry too, so it shares one class identity; tabs-only consumers do not import the full editor/viewer entry. Packed-package checks verify that this entry excludes Media Viewer, payment and `case/editor-source` dependencies. Tabs expose a translated tablist name, unique panel relationships and visible focus. Arrow keys, Home and End move between tabs while keeping the route fragment in sync; set `ariaLabel` to a translation key when the surrounding section gives a better name than the default `Sections`. For a tab with `id="details"`, the `<cut-tab>` host and URL fragment remain `details`, while its `tabpanel` is now `details-panel` (the previous markup duplicated the ID). Select the panel through the tab's `aria-controls` or its `tabpanel` role rather than assuming the fragment ID identifies the panel element.

Toolkit's editor body, alert and notification banner are available as individual entries: `case/editor-body`, `case/editor-alert` and `case/editor-notification-banner`. The editor re-exports those same classes through its existing barrels, preserving Angular class identity. Body and Notification Banner load no other Core entry; Alert loads only `i18n`. Footer and Header now also have dedicated entries: `case/editor-footer` and `case/editor-header`. Installed-package type and dependency-graph checks enforce these boundaries; the detailed accessibility, provider and adoption notes follow below.

**Intentional accessibility correction:** the Notification Banner keeps its existing red, purple and green backgrounds, but Core now sets its text and links to white. The isolated browser check found the previous defaults below WCAG AA on the red information/error background (4.32:1 for text and 1.93:1 for links). White provides at least 4.85:1 against the current backgrounds. This changes foreground styling without changing the component API or background colours; verify consumer-wide overrides during application adoption.

### Broader local diagnostics after a failed gate

If `yarn test:all` stops early, `yarn test:diagnostic` runs independent checks where their prerequisites succeeded and records passed, failed and blocked steps in `test-results/diagnostic-status.json`. Existing `test-results` and `playwright-report` are moved to a printed, unique `.angular/diagnostic-backup-*` directory before the new run. The feature matrix in a diagnostic report is explicitly unavailable; the diagnostic does not establish release readiness or replace the strict gate.

`test:all` and `test:diagnostic` share an exclusive local lock. Focused commands and `test:all:sequence` do not: do not run them concurrently in the same checkout. If a process is abruptly killed, inspect `.angular/evidence-run.lock/owner.json` and its processes before removing a stale lock. A backup failure reports where preserved and remaining files are located; retain both when recovering.

The supervised browser lanes verify a process-owned invocation identity before test traffic. This is a setup-time check; source snapshot checks still govern each lane, and it does not continuously authenticate the server or make a local result release-ready.

The selective `@hmcts/rpx-xui-core-lib/case/session-error` entry exports the standalone Toolkit session-error page. It requires no Router or translation provider. Use one declaration of its `ccd-session-error-page` selector in a given Angular scope during cutover; importing both the legacy and Core components into the same scope may conflict. This entry does not migrate the full case viewer or establish Webapp adoption.

The package gate requires `/usr/bin/tar` on the supported macOS and Ubuntu 24.04 hosts and also builds a synthetic Angular consumer from the installed Core tarball. It checks that the validator is in the initial static graph while date and session-error pages load on demand, exercises those pages in Chromium, and rejects an intentionally eager date import. The consumer installation uses its pinned fixture dependencies; Angular build tooling is linked from the repository's existing local toolchain. This demonstrates the test host's selective loading, not a measured performance improvement or a real application cutover. A browser prefetch after the test's observation window is not ruled out.

The additional optimized `production-application` fixture uses a physically installed Angular application builder, strict public declarations (`skipLibCheck: false`) and native peer admission. Its composed startup profile configures validation **and Core Translation** before loading the date/session views; Dexie and Luxon therefore belong to this startup graph. It is not a validator-only minimum, a whole-library size budget or a full Palette proof. The browser journey covers activation/reuse and preservation of a host-owned date control; the existing pure validation-entry isolation gate remains separate. Actual generated token mappings are cross-checked against positive builder output inputs; they are not an exact retained-byte or application performance measurement. A compiling eager-date mutation must fail exclusion, then the restored output must pass the browser journey again.

A second journey aborts the exact emitted session chunk after editing the date and checkbox. The synthetic host reports the failed load while retaining the active, editable form; the check also requires exactly one failed request and rejects unrelated browser errors. A fresh browser context verifies restored availability. This is host-owned failure containment, not a Core retry guarantee: it does not prove same-module retry, persistence across reloads, full chunk recovery or application adoption. Both production journeys must pass once in the initial and restored package checks; failure traces are retained and videos remain off.

The broader linked-toolchain fixture above keeps its existing lookup, Translation, filter and guard checks. **Webpack/two-builder and full Palette qualification remain open**: the published webpack builder has an unresolved compiler-peer forwarding contract, and full Palette also has the documented external Viewer/Translation/type dependencies. No ignored peer warnings or declaration patches count as clean admission.

The production fixture applies an audited development-tooling security repair: `@npmcli/package-json/glob` and `cacache/glob` resolve to `14.0.6` outside their original `^13` ranges; `glob/minimatch`, `ignore-walk/minimatch` and `@tufjs/models/minimatch` resolve to `11.0.8`. These remove GHSA-3g3m-2fjr-6pw4 and GHSA-g3hv-75wg-m249; the fixture records its exact resolved graph and reruns the recursive audit. This is an explicit dependency-selection change, not an unmodified upstream graph or a peer-metadata patch; root/package-release dependency versions stay separate.


### Location search (migration prototype)

`@hmcts/rpx-xui-core-lib/ui/search-location` provides the migrated search component and module. This entry requires Angular Material and CDK 20.2.14; these are optional package-wide peers so Node-only consumers do not install the Angular UI stack. Consumers of this UI entry must provide the compatible Angular, Material and CDK packages. Core and legacy component and service classes have different runtime identities, so importing both does not automatically share providers or satisfy existing `ViewChild` queries. Coordinate imports, providers and selectors as one consumer change.

The consumer must give the input an appropriate accessible name. For a single instance, a contextual `<label for="inputLocationSearch">` can provide it; the component's existing fixed input ID is not suitable for multiple instances without further work. The test gallery's labelled host is synthetic. A separate unlabelled booking-style host intentionally demonstrates the existing Axe label violation; it is not evidence that the application is accessible. Real application naming, translation, keyboard behavior and peer compatibility remain to be verified.

The search component accepts `inputId` (default `inputLocationSearch`) and optional `accessibleLabel`. Supply a unique `inputId` for each instance and either pass a contextual `accessibleLabel`, translated through the Core translation service, or associate an external `<label>` with that ID. When `accessibleLabel` is supplied it takes precedence over an external label; omit it to preserve an external label. Empty or null values add no name. The existing Webapp booking caller still needs the separately proposed label change. A passing static or library test does not establish accessibility of that caller, production Welsh translations or consumer adoption.

### Terms display

`@hmcts/rpx-xui-core-lib/terms/display` provides the CommonLib terms display and its HTML and plain-text projection components, retaining their selectors and the `TCDocument` input. The HTML path translates before sanitizing; plain-text content is rendered as text. The component expects a non-null document: consumers should render it only after the document is available, as the existing Webapp wrapper does. The copied source and licence come from CommonLib commit `af4e0acd2334c99d09fe653aff5450ae4f76a6ae`.

The display uses the Core translation service. The currently published legacy and Core translation services are distinct injection tokens; switching providers requires an application-specific lifecycle and configuration review. Do not put the legacy CommonLib terms component and the Core display in the same Angular compilation scope: their matching selectors cause Angular's multiple-component error. A synthetic mixed-package control demonstrates this boundary, not application adoption.

The entry directly imports `@angular/platform-browser`. Angular framework, Material/CDK and RxJS peers are optional at the package level so consumers of the Node entry do not need to install the browser stack. A consumer importing a UI entry must provide those peers; the packed-package gate verifies a Node-only installation without them and builds the validation entry with Angular 20.3.31, Material/CDK 20.2.14 and RxJS 7.8.2. This is evidence for that tested cohort only, not broad version support or a real application cutover. The compatibility matrix also compares candidate peer diagnostics against each host's no-Core baseline so pre-existing warnings are not attributed to Core.

### Terms confirmation

`@hmcts/rpx-xui-core-lib/terms/confirmation` exports `TermsConfirmationModule` and the CommonLib `xuilib-tc-confirm` component (`buttonText` input and `confirm` output). The TypeScript source revision is CommonLib commit `4b63706d8c0e056720db07da0a650825d287fae0`; the template revision is `42a6c438d0218795f018c8670d485371470fa1f1`. The separate entry imports Core i18n and Angular Router; its packed graph check confirms that it does not pull in the terms-display entry or other Core feature entries. The translated link remains `/terms-and-conditions` and opens a new tab with `rel="noopener noreferrer"`. The confirm button keeps its source HTML default (`submit`); consumers embedding it in a form should account for that behavior. Chromium coverage checks the rendering, link attributes, confirm event, Welsh translation and scoped Axe results. These are isolated library checks, not proof of Web App adoption or production translation behavior.

### GOV.UK input

`@hmcts/rpx-xui-core-lib/ui/gov-input` provides the CommonLib input, label and inline error components, their configuration types and the described-by helper. Source and licence are based on CommonLib commit `af4e0acd2334c99d09fe653aff5450ae4f76a6ae`. The input uses the Core translation service and Angular reactive forms; import its module in the consuming scope.

This entry fixes three inherited behaviors: non-heading labels now translate, multiple error messages share one described-by container instead of duplicate IDs, and an invalid input with no messages does not reference a missing error element. The extra error container changes DOM nesting. `GovUkLabelComponent.config` also accepts the broader `GovUiConfigModel` so the original input and label can compile together under strict Angular checks; existing legacy config values are accepted, but the widened Core type cannot generally be assigned back to the narrower legacy type.

Legacy and Core components retain the same selectors and must not be declared in the same Angular compilation scope. Core and the currently published legacy translation services are separate injection tokens; real application provider configuration, CSS, translation content and cutover need consumer-specific verification. The local gallery and package checks use synthetic data and do not establish production accessibility or application adoption.

### Generic Filter and saved filter state

Import the state service and models from `@hmcts/rpx-xui-core-lib/ui/filter-state`. Import `GenericFilterModule` from `@hmcts/rpx-xui-core-lib/ui/generic-filter` for the existing `xuilib-generic-filter` selector. The browser state entry stays independent of the widget and renderers. The widget statically imports the renderers it uses. Standalone consumers can import `ui/find-location`, `ui/find-service`, `ui/search-service` or the `ui/capitalize` pipe independently.

The component, service, models, pipe and MIT licences are based on CommonLib revision `880125eec3a561ba5e4938a4fed8a6077688fb0e`. The synthetic Work Allocation and Staff Admin configurations use the relevant shapes from Web App revision `02c16611cb863100701af639ddb446b88e0097f1`. The installed consumer test mounts the real widget, applies a filter, and observes the change on the service injected directly from the state entry. The split-provider comparison writes the browser setting while leaving the direct service stream unchanged.

Core uses the consumer-provided `userDetails.filterOwnerHash` to check ownership. A matching owned local setting takes precedence over a stale session setting. Core removes a setting only when a different owner hash is known, or when a legacy record contains the raw `idamId`; it does not return an unowned record. While current identity is unavailable, Core leaves an owned local setting untouched and does not expose it. A subsequent read after the same owner becomes available can restore it. A local write without an owner hash goes to session storage. Core strips the legacy raw `idamId` when saving.

A legacy filter without an owner hash and without a raw ID cannot be attributed safely, so Core keeps it in storage but does not restore it. A migration or cleanup policy for those records still needs consumer agreement.

The Web App user-details handler produces `filterOwnerHash` when a user ID is available. Each consumer must supply a matching owner hash and verify filter persistence and legacy-record migration before accepting the Core entry. If the hash is absent, Core uses session storage for new settings and does not substitute the raw user `id` or `uid`. [Web App user-details source](https://github.com/hmcts/rpx-xui-webapp/blob/3fe8c36f234d1bfa23952d2a5d7fcd35e89700e5/api/user/index.ts#L45)

The intentional compatibility improvements are:

- Disabling FindLocation clears every selected location. The former forward-index removal could leave a location selected. The native disabled state follows `disableInputField` even when the separate reset trigger is unchanged.
- Removing the FindService Select All tag emits one service change event after clearing the selections. Staff Admin then refreshes the service warning and the skill choices.
- Reset listens to the form it builds, so editing the active form clears the Apply state and a detached form cannot change it. Reset restores configured checkbox, location and service selections in the live form, so an immediate Apply persists the restored values. The upstream work-type reset still empties its array.
- Staff Admin names the service combobox from its visible heading. Composed service fields have IDs scoped to their filter and field, so each heading label focuses its own input. Standalone SearchService and FindService retain their default input, label and Add IDs.
- Skill group labels are now ordered with English locale-aware comparison, making mixed-case ordering predictable across runtimes. A saved filter field with no `value` now safely falls back to an empty string instead of throwing during initialization.

The measured Generic Filter fixture is approximately 1.25 MB minified and 329 KB gzip, including Angular and the browser dependencies. The widget's direct FESM is about 70.5 KB. The package check records precise bundle and direct-entry sizes for the state, pipe, standalone renderers and widget in `test-results/package-evidence/filter-graphs.json`.

Select Node `24.22.2` using the asdf or nvm setup in [Develop locally](#develop-locally) and confirm that `node --version` prints `v24.22.2`. Run the checked-in Yarn release from the repository root.

```sh
node --version
node scripts/core-yarn.mjs --version
node scripts/core-yarn.mjs build
node --test tests/filter-state/filter-state.test.mjs tests/filter-renderers/renderers.test.mjs tests/generic-filter/generic-filter.test.mjs
node scripts/core-yarn.mjs lint
node scripts/core-yarn.mjs test:browser filter-renderers generic-filter
node scripts/core-yarn.mjs test:package
node scripts/core-yarn.mjs test:all
```

Run the browser and package gates serially in each checkout. The gallery paths are `/filter-renderers` and `/generic-filter` under `http://127.0.0.1:4307`. The full gate includes the three unit suites in `test-results/validation.tap` and reports the filter features and accessibility rows in `test-results/odhin/browser/index.html`.

The local checks provide Core-only evidence. Before application cutover, each app owner needs to validate the real configuration and endpoints, owner-hash delivery, storage isolation, a single shared FilterService token across all widgets and direct consumers, and rendered accessibility. The packed candidate and synthetic galleries leave the current application integrations in CommonLib.


The `ui/find-person` entry contains the CommonLib component and service with request-local filtering for built-in mapping methods and immediate stale-search cancellation. Selecting a person cancels pending and active lookups. Default instances receive distinct input, hint and error IDs; caller-supplied idValue values must be unique. Consumer-owned focus links need an explicit stable idValue because generated defaults can change after component recreation. The accessible name falls back to English when a translation is unavailable or blank; while pending, the name includes the English translation-in-progress marker; the real Welsh phrase and screen-reader behaviour remain unverified. Multiple instances sharing one parent FormGroup still share a control and can issue duplicate lookups; replacing the parent group after initialization is unverified. The service also retains the prior user ID if details are absent, and overrides that read mutable public fields are not request-isolated. Remaining limitations are recorded in the local report. Hint and error DOM IDs are scoped to the component's effective ID; consumers must validate external references during cutover. The component retains the legacy selector and the service is a new public entry; real consumer identity, provider configuration and accessibility must be verified before adoption.

The `ui/find-task-name`, `ui/search-work-type` and `ui/find-work-type` entries expose separate migrated lookups. The standalone work-type search renders a translated visible label by default; callers that already render an external label can set `showLabel` to `false`, while `find-work-type` continues to use its configured label. The picker expects the nested task-type response used by the Webapp Pact, while the existing public `TaskService` model also permits flat records. When a picker encounters an incompatible response or malformed cached JSON, later searches for that service use an uncached, no-write request for the lifetime of that picker. This leaves shared cache entries and other consumers untouched, but can increase requests and a recreated picker can encounter the same incompatible cache again. Multiple default lookup IDs can still collide. The synthetic host and local package graphs do not establish real-consumer adoption, backend schema completeness or assistive-technology acceptance.

### Local Translation counterpart proof

`yarn test:all` includes the pinned owning-repository counterpart. On the first run it downloads that public Git revision into an ignored, commit-specific `.angular/translation-counterpart/` cache; package installation still needs the registry. There is no fallback to a fabricated forwarding package. The counterpart is a private `0.0.0-core-preview.0` project, not a replacement published as Translation1.2.18. Its runtime/declaration files only forward to Core. The legacy implementation and release build remain unchanged until accepted cutover.

To test an available local counterpart without pushing its branch, use:

```sh
CORE_TRANSLATION_COUNTERPART_SOURCE=/absolute/path/to/rpx-xui-translation yarn test:all
```

The supplied checkout must be clean and match the profiled local Git commit and source-file hashes. For an intentional counterpart change, commit locally and review the corresponding profile update; neither commit needs a remote development branch for the local gate. Wrong revisions, dirty source, changed inputs, extra or altered packed files and false provenance fail the check. Git is resolved through `/usr/bin/git`; counterpart packaging uses the pinned Node installation's npm CLI. Project-local PATH shadows cannot select either tool. The helper independently checks the tarball rather than trusting its packer report. The native package report embeds that provenance; aggregate replay checks it against the frozen source profile and retained proof file, and hashes the retained counterpart archive as well as the Core candidate. Missing or changed companion bytes cannot satisfy replay.

The separate Translation command `node scripts/pack-core-facade.mjs <new-output-directory>` needs Node24.22.2 and npm, but no Angular dependency install. Its script-only packaging tests are `node --test scripts/core-facade.test.mjs`. Existing source-relative legacy tests remain comparison evidence, not proof of the forwarder. Publication is disabled for the preview; approved release versions, compatible Viewer/Payment packages, the real case path and application-owner acceptance remain unresolved.

The in-progress service-messages entry releases its feature subscription on destruction, and a refresh replaces the earlier stream so stale updates cannot override newer results. It retains valid dismissal cookies. A malformed or non-array dismissal cookie is treated as empty rather than stopping message rendering; non-string entries are ignored. Its hide action uses a button rather than the legacy Router anchor. Consumers should review selectors and styling.

Service messages inject Core's `FeatureToggleService`. During a mixed-library migration, Web App and Manage Organisations currently register the Common Lib token, so register a Core alias in the same injector as the existing provider:

```ts
import { FeatureToggleService as LegacyFeatureToggleService } from '@hmcts/rpx-xui-common-lib';
import { FeatureToggleService as CoreFeatureToggleService } from '@hmcts/rpx-xui-core-lib/ui/feature-toggle';

// Alongside the existing LegacyFeatureToggleService provider:
{ provide: CoreFeatureToggleService, useExisting: LegacyFeatureToggleService }
```

Without this alias, Core resolves a separate default service whose methods throw. Provider shadowing and same-scope duplicate component selectors also need application-specific review. A local synthetic injector demonstrated the alias with installed Manage Organisations dependencies; a real application journey and released dependency graph have not yet been validated.

The `ui/user-details` entry preserves the user and action contracts and corrects the legacy description-list structure so assistive technology can associate terms and values. Its synthetic browser evidence now exercises every permission source (organisation, user, case, both named roles and enabled access types), warning text, optional edit/help links, pending-user permissions, suspend/reinvite actions, keyboard activation and a scoped Axe scan. These checks cover the Core candidate; consumer layout, real translations and screen-reader review remain outstanding.

The in-progress `ui/user-list` migration keeps the 50-item paging and output contracts. User names without a route use buttons so they can be reached and activated by keyboard; users with a route retain links. Consumers targeting user-name anchors for action-only users must update their selectors. Pagination actions use buttons instead of the legacy anchor elements so they can receive keyboard focus and activate with Enter; consumers with selectors targeting pagination anchors must update them. Real consumer styling, translated content and screen-reader review remain outstanding.

The `ui/invitation` migration corrects the permission error ID so the fieldset's accessible description includes the message. Browser evidence verifies validation, accessible errors, keyboard selection and the exact emitted role values when each of the three selectable permissions is enabled on its own. It does not exhaust every role combination. Consumer review and real assistive-technology testing remain outstanding.

The `@hmcts/rpx-xui-core-lib/ui/page-wrapper` entry preserves CommonLib's `exui-page-wrapper` selector, `backLink`, `title` and `fnTitle` inputs, translated GOV.UK back link and headings, and projected page content. It imports Core translation and Angular Router through its own module; unrelated Core entries stay outside the package graph. The source component is based on CommonLib revision `4b63706d8c0e056720db07da0a650825d287fae0`. Web App uses this wrapper across its case and search pages. The local gallery checks translation changes, content projection, optional shell content, route navigation and an Axe scan. This proves the isolated Core candidate, not the Web App cutover or production Welsh content.

The CommonLib main page wrapper and primary navigation are available as separate entries at `@hmcts/rpx-xui-core-lib/ui/hmcts-main-wrapper` and `@hmcts/rpx-xui-core-lib/ui/hmcts-primary-navigation`. The wrapper retains the `xuilib-hmcts-main-wrapper` selector, `backLink`, `title`, `summaryErrors` (including `isFromValid`), `banner`, `actionButtons`, and `showWarningMessage` inputs, the no-payload `backEvent`, and projected content. Its entry reuses the existing Core banner, error-summary and translation entries. The navigation retains the `xuilib-hmcts-primary-navigation` selector, `userLoggedIn`, `label`, `items` and `isBrandedHeader` inputs, translated item text and router links. Each entry can be imported independently.

There are three deliberate accessibility improvements over the legacy CommonLib rendering: an event-only Back action and action callbacks render as native buttons; route Back remains a link; and a blank navigation label falls back to the `Primary navigation` landmark key. The last change addresses Approve Org's current empty `[label]` binding. The fallback goes through the translation pipe, but this repository does not own the production Welsh catalogue; Welsh coverage is represented only by the local test fixture and needs confirmation in the translation data before adoption. Approve Org also currently renders an app-owned navigation component alongside the CommonLib navigation; this Core package change does not remove that duplication or cut the application over. Consumer adoption must coordinate the shell, selectors, imports, providers and release as a separate change. The active navigation item now uses `aria-current="page"` instead of CommonLib’s `true` value; this makes the current page explicit to assistive technology. Approve Org filters its app-owned navigation items by feature flag, so that filtering must remain in the application-owned shell during cutover.

### Rich-text editor migration coverage

The Core rich-text editor has Chromium journeys for text entry and ordered-list serialization, keyboard indentation and outdentation of nested list items, and sanitising pasted HTML before it reaches the form value. Initial and callback HTML keeps supported inline emphasis, alignment, indentation and ordered-list styles as safe markup before Angular delivers it to the editor. Browser coverage verifies unsafe callback markup cannot execute or persist, safe text remains editable, and the stored form value is sanitized. Typing and HTML or plain-text paste preserve legal citation brackets. On paste, explicit Markdown URL links become plain text labels and Word-specific date-range spacing still applies. The checks assert rendered editor state and the stored form payload. Word/Docmosis variants, complete source-library parity, application integration and assistive-technology review remain open.

### Case editor error-summary navigation

Core error-summary links use a route-relative Angular fragment. In consumer apps with `<base href="/">`, a raw `href="#fieldId"` can resolve to the application root instead of the current case route. The local Chromium journey starts from a nested route and checks that the error target, route and unsaved form value survive. Consumer-app routing and provider integration still need acceptance.

### Document required-file feedback and submission integrity

Core corrects an inherited document-field feedback issue: leaving an empty mandatory secure upload with Tab now shows `File required`, as the non-secure upload does. The legacy check incorrectly depended on an invalid hash control, although that control has no required validator. The three existing required document-reference validators still determine validity; the client hash control keeps its existing validation, and upload payloads and secure/non-secure response shapes are unchanged. Consumers that assert the absence of this error must update that expectation.

The native editor suite exercises actual document form registration, route/cache precedence, secure error recovery and upload teardown, together with hidden-field purging, wizard visibility overrides and rich-text validity/content retention. Run `node scripts/core-yarn.mjs build`, then `node scripts/core-yarn.mjs test:editor` for the source checks; After `test:package`, `test:editor:packed` runs the editor harness with the built archive installed. Public Core imports resolve to that archive, while internal mapper and component fixtures can still use copied source; a passing native case count is not independent installed-implementation proof for every owner. The package checks verify installed public APIs, runtime contracts and loading boundaries separately. `test:all` remains the complete local gate. These controlled local checks do not establish live document-service or application adoption acceptance.

### Case browser data and accessibility corrections

Core intentionally corrects these legacy failure paths:

- A missing preference cookie returns an empty string instead of throwing. Task context defaults an absent or empty language to `en`; an explicit `cy` remains Welsh. Cookie values keep embedded equals signs.
- A failed organisation lookup returns `[]` for that attempt and allows a later subscription to retry. Concurrent callers share the request. Successful results, including a genuine empty list, retain the configured cache lifetime; expiry also works with a synchronously cached HTTP response.
- Client-Context responses preserve semicolons after encoded Unicode characters. The base64/numeric-entity wire format stays the same; this correction does not redefine ambiguous literal entity strings.
- Newly generated query messages omit the unsupported `isHmctsStaff` field, matching current Toolkit. Existing historical markers and their display remain intact. Core previously added the field to new staff queries only; response and followup messages already omitted it.
- Specific-access help uses the native disclosure state. Linked-case checkboxes have matching labels, and Remove is a keyboard-operable button that cannot submit the enclosing form.
- Flag labels preserve literal text such as `&copy;` and `<em>text</em>` instead of interpreting it as markup. The trusted label styling and Angular sanitizer remain. Each flag selector has its own native radio group and matching input/label IDs, so keyboard navigation uses one Tab stop without affecting another group. Generated radio IDs now include a per-instance prefix; consumer tests should use the associated label or accessible role rather than `#flag-selection-0`.

The local editor checks exercise the real components and service chains with controlled task, organisation and event responses. Application integration, live CCD acceptance and screen-reader review remain separate gates.

### Case event submission and return navigation

When a work-allocation task lookup fails before submission, the editor keeps the form values, displays the existing alert and enables Submit for a manual retry. Once CCD accepts the event, a subsequent task-completion failure confirms the saved event and displays the existing manual-completion warning. An optional event opened from an obsolete task link continues without a task. Automatic selection uses the signed-in user’s assigned task regardless of its position in the response.

Cancelling an event restores the previous query parameters and fragment, including when upgrading a legacy case-details path. Dismissing draft deletion enables the event button again. Query navigation and draft deletion release their own loading indicators when they finish. Normal event navigation continues to hand its indicator to the destination. A caller that passes `'caller'` to `deleteDraft` or `HttpService.delete` must release its own loading token. Callers that omit the argument retain the existing shared navigation cleanup on HTTP errors.

### Case viewer route resolution

The resolver reuses a cached case only when its ID matches the route. A matching child route keeps the current view without emitting another case notification. Returning to the matching root route announces it again. For a different ID, the resolver loads the requested case or draft and writes its ID, jurisdiction and case type to `caseInfo` after a successful load. Lookups that redirect on a 403 or 404 resolve to `null` and leave `caseInfo` untouched. A 401 still rejects the lookup.

### Toolkit search results

Run `yarn start` and open `http://localhost:4307/search-results` to select synthetic cases, sort columns locally and change pages. The delegated mode shows the sort and page events a host receives when it owns those operations.

Import `SearchResultModule` and `SearchResultComponent` from `@hmcts/rpx-xui-core-lib/case/search-results` for the `ccd-search-result` table used by Manage Case's list and search views. This entry exports the original `SearchService`, `RequestOptionsBuilder`, `SearchView`, result/column/item models and paging types. Existing host declarations can keep their `@ViewChild` sort reset, `sortHandler`, `changePage` and `selection` bindings. Use the host's Core `AbstractAppConfig`, `HttpService` and `LoadingService` from `case/notifier` when providing the search client and options builder. The classic GET, elastic POST and independent pagination request use the same request options.

Ordinary cells use the canonical Core read components, including nested complex and collection fields. Configure Core translation and `HttpClient` in the application injector. For Markdown label fields, configure `provideMarkdown(...)` or `MarkdownModule.forRoot(...)` there as well. Toolkit’s mixed palette installed a default Markdown provider indirectly. The Core results entry uses the host’s configured Markdown service and HTTP interceptors. History, queries, linked cases and flags each load their own reader on demand. File view and payment keep separate entries. Supply the same configured services, route data and external feature modules required for those fields in their original Toolkit host. For example, Manage Case supplies `CaseFileViewService` in its cases module and configures payment, Media Viewer and NgRx in its existing app/module scopes. Hosts can reuse the canonical Core service classes from `case/read-fields`, `case/activity` and the corresponding advanced entries when migrating their providers. A lazy import defers the browser request. The Angular application build can still require the payment and Media Viewer peers to resolve the deferred modules.

Case selection now has translated checkbox names. Each result table owns its checkbox and caption IDs and has a separate pagination registration, and one Enter press on the sort link emits one consumer sort event. Use the checkbox's accessible name or the table-scoped `data-test="search-result-summary__text"` selector in user-interface tests. Pagination uses its existing translated `page` label. The Toolkit caption could count a draft twice and show a final row beyond the end of a local result set. The caption now reports the rows displayed on each local page, including each draft once. Server-paged results retain their separate draft count and use the number of rows returned for the current page. Nested read-only fields pass their optional form context directly to the label substitutor. This avoids Angular matching an unrelated edit-form directive on a results row. The writer still uses its original forms module. ComponentLauncher keeps Toolkit’s first-custom-argument rule, including its existing exception for a present display parameter that does not match `#ARGUMENT(...)`. Library and installed fixture evidence apply to synthetic hosts. Manage Case adoption remains a separate application change.

Toolkit master snapshot `64356ad3baa57f6dbb5b40bd946eda80317e2f8a` (v7.4.28) translates every search-result column heading regardless of field type. Core now follows that behavior by passing each heading through `rpxTranslate`; the local Chromium gallery checks translated Text, Date and RichTextArea headings while retaining the original case value. The source revision is the locally cached `origin/master` snapshot; a fresh remote fetch was unavailable during this review. Consumer Welsh translation content still requires application verification.

Run `yarn test:browser search-results/search-results.spec.mjs` for the gallery journeys. The focused native checks run with `XUI_VITEST_RECEIPT=test-results/focused/search-results.json node scripts/core-yarn.mjs ng run editor-tests:vitest --watch=false --include="**/search-result*.spec.ts" --include="**/search-read*.spec.ts" --include="**/search-advanced-read.spec.ts"`. The package gate (`yarn build` followed by `yarn test:package`) installs the archive, compiles both Manage Case template shapes and checks cold requests, a history-only route, explicit vendor wiring, and the missing-payment-peer build outcome. Application cutover, live transport and the four-library compatibility gate require separate consumer evidence.

### Case creation intake

Run `yarn start` and open `http://localhost:4307/create-case-filters`. Family shows role and event eligibility, ordering and dependent-field resets; Tribunal shows the single-option defaults and the selected jurisdiction passed to Start. The gallery uses synthetic definitions from its local HTTP fixture and never creates a case.

Import `CreateCaseFiltersModule` and its selection contract from `@hmcts/rpx-xui-core-lib/case/create-case-filters`. The form retains the original `ccd-create-case-filters` selector and emits the jurisdiction, case-type and event IDs. `@hmcts/rpx-xui-core-lib/case/definitions` also exports the canonical `DefinitionsService` and `DefinitionsModule` for direct consumers. The module provides the service in its importing scope; it does not require one application-wide instance.

The migration also closes an inherited malformed-session edge case: missing, unparsable or non-array role data now fails closed, so no create event is eligible and Start stays disabled. Non-string entries in a role array are ignored; valid string roles retain the existing create-ACL check.

Configure the host's HTTP, translation, configuration and shared jurisdiction providers as shown in `apps/test-host/create-case-filters.ts`. Toolkit installed an HTTP client indirectly through its translation module; the Core intake uses the host's configured client. In a mixed Manage Case application, bind Core's `JurisdictionService` to the existing Toolkit instance so the retained wizard reads the jurisdiction and current case type announced by intake. Merely importing the two classes does not share their state. Application cutover, supported peers and registry release still need their own evidence.

Run `yarn test:browser create-case-filters/create-case-filters.spec.mjs` for the gallery or `XUI_VITEST_RECEIPT=test-results/focused/intake.json node scripts/core-yarn.mjs ng run editor-tests:vitest --watch=false --include="**/case-filter-intake.spec.ts"` for the component and service contracts. `yarn build` followed by `yarn test:package` checks the installed public entries, production Angular output and browser journeys from one candidate archive.

### Case Search filters

Run `yarn start` and open `http://localhost:4307/search-filters`. Choose Family, change DFJ Area, Local authority or the sample Alias, then Apply. The real filter writes the four saved-filter keys and displays its emitted selection; Reset clears both. Definitions and field metadata come from the loopback JSON fixture, without a CCD service or case writes.

Import `SearchFiltersModule` and `SearchFiltersWrapperComponent` from `@hmcts/rpx-xui-core-lib/case/editor-source`. The original wrapper, Apply/Reset payloads, compressed storage and conditional writer form are retained. This is the writer-bound entry: valid search metadata can select Collection and other editor writers, so the module imports the existing editor provider scope internally. It exports only the search wrapper to the host template. This does not make the writer palette selectively loaded; the separate `case/search-results` entry still supports selective readers.

Core result headings are unique per table. Bind `[resultsHeadingId]="results.headingId"` on the wrapper to the intended `<ccd-search-result #results>` instance. Omitting it retains the legacy heading lookup. The focus contract covers an already-rendered results table; it does not announce a later asynchronous response. Corrupt compressed jurisdiction data now logs the actual parse error and clears that saved jurisdiction instead of referencing an undefined error variable.

Keep the host's HTTP, translation and shared state providers, as shown in `apps/test-host/search-filters.ts`. When mixing Core with Toolkit, explicitly bind matching stateful service tokens to the host's existing instances; identical class names do not share state. Metadata-selected Organisation writers also need the host's Core `OrganisationService` and `OrganisationConverter` bindings. The local tests prove Text, conditional Complex, FixedList, MultiSelectList and text Collection paths, not every possible CCD metadata shape or a real Manage Case search cutover.

Run `yarn test:browser search-filters/search-filters.spec.mjs` for the gallery and `XUI_VITEST_RECEIPT=test-results/focused/search-filters.json node scripts/core-yarn.mjs ng run editor-tests:vitest --watch=false --include="**/search-filters.spec.ts"` for the focused native contracts. The full `yarn test:all` also exercises these public imports against the physically installed archive through the packed editor suite.

The strict gallery uses exact-version, declaration-only Yarn patches for Media Viewer 4.2.49's `MomentDatePipe` overloads and datetime-picker 20.1.0's nullable date-filter callback. Their JavaScript is unchanged; `skipLibCheck` stays disabled. These root resolutions do not propagate to consuming applications. Remove each patch when its owning package publishes compatible declarations and the strict gallery, installed-package and consumer checks pass; unpatched strict consumers remain part of the open compatibility gate.

### Case-field label placeholders

Core keeps the original label if placeholder substitution exceeds 64,000,000 logical work units, 1,000,000 root own-field visits or 4,000,000 UTF-16 code units of intermediate text. A finite expansion can exceed a limit. In that case the whole original template is displayed, including unresolved placeholders. Each substitution call starts with a fresh budget. These counters describe the scanner's work on ordinary form data. They provide no universal timing or memory bound. Recovery during a language change on the same rendered field still needs a separate integration check.

### Case editor activity polling

Activity requests remain batched by case ID, while each rendered activity row now owns its own completion subject. Removing one row stops only the batch with no remaining rows; it cannot cancel another page's polling, and duplicate rows for one case remain independent. Completing, erroring or unsubscribing a row’s returned subject releases only that row’s ownership; another row keeps its shared batch alive. After a terminal polling error, newly subscribed rows can start a fresh batch. Existing errored rows require the consumer to resubscribe or remount; they do not recover automatically. Consumer-side activity rendering and polling load still need integration verification.
### Rich-text editor dependency compatibility

Core retains `ngx-editor` **19.0.0-beta.1** for its Angular 20 cohort. Version **19.1.1** declares `@angular/common`, `@angular/core`, `@angular/forms` and `@angular/platform-browser` peers at `>=22.0.0`, which does not match Core or the frozen Web App, Manage Organisations and Approve Org profiles at Angular 20.3.31. Approve Org's existing `19.1.1` selection with Angular 20 is recorded as an unresolved peer mismatch; it is not evidence that Core supports that combination. Revisit the editor upgrade after the host Angular cohort and package peer metadata agree, then rerun the packed compatibility matrix and rich-text browser journeys.

Core declares its direct ProseMirror imports (`prosemirror-commands`, `prosemirror-history`, `prosemirror-model`, `prosemirror-schema-list` and `prosemirror-state`) as optional peers. Hosts using the editor entry provide these packages directly and resolve one graph with `ngx-editor`, avoiding duplicate model classes that can break editor transactions. The accepted peer ranges are `^1.7.1`, `^1.5.0`, `^1.25.0`, `^1.5.1` and `^1.4.3`, respectively, and match the Web App and Manage Organisations lock selections inspected for this decision. Core's root development lock remains pinned for reproducible local builds; those exact versions are not published runtime dependencies. The installed editor check records the consumer peer versions and verifies matching ESM paths for all five packages. Actual consumer builds and journeys remain required before adoption.

### Reference-backed editor writers

Open the [reference-writers gallery](http://127.0.0.1:4307/reference-writers) after starting the local watcher. It combines dynamic dropdown/radio/multiselect, staff, judicial and address writers with editable sibling data and a visible serialized submission. Reference data, users and addresses are fictional local fixtures; the gallery does not contact live backends or qualify the complete Palette dependency/peer graph.

These are intentional corrections to inherited Toolkit behaviour:

- **Dynamic choices:** scalar dropdown/radio fields restore choices and selection supplied solely through `formatted_value` when the raw value is null and there are no raw options. Populated raw data still wins. An explicitly wrapped raw `list_items: []` keeps its existing behaviour: its raw code survives in the form and submission, but no choices are shown. This change does not redefine that wrapper's fallback policy.
- **Staff selection:** the writer ignores Material notifications whose `source.selected` is explicitly `false`, so deselecting the previous option cannot overwrite the newly selected user's submitted ID. Legacy direct selection events without `selected` remain accepted.
- **Address lifecycle:** binding public inputs before child-view initialization is safe, and one `ngAfterViewInit` visibility refresh reads the initialized child controls. Existing query, empty/saved/default/collection and strict complete-address form rules remain in place. Only postcodes already accepted by the existing validation have whitespace removed consistently before lookup; the accepted postcode format is unchanged. Removing a writer releases its own mandatory-error subscription and pending lookups without stopping another writer or the shared service. Programmatic overlapping-request precedence and the original two-argument constructor remain unchanged.

The Judicial writer runtime is unchanged. Its nine focused cases characterize real autocomplete selection/reselection, both submitted identity fields, validation, saved-code hydration, lookup error recovery, context precedence and lifecycle ownership. Search error handling already guards the empty-result check; no speculative correction is needed there.

With Node 24.22.2 selected, run the four focused native specs from the repository root:

```sh
XUI_VITEST_RECEIPT=test-results/focused/reference-writers.json \
  node node_modules/@angular/cli/bin/ng.js run editor-tests:vitest --watch=false \
  --include=tests/editor/dynamic-writer-controls.spec.ts \
  --include=tests/editor/staff-user-writer.spec.ts \
  --include=tests/editor/judicial-user-writer.spec.ts \
  --include=tests/editor/address-writer-controls.spec.ts
```

The native reporter writes the actual JSON receipt and sibling `.json.xml` JUnit report at that focused path. These tests use the public writer components, original templates and real forms/serializer, with controlled reference-data dependencies; this focused command does not run the aggregate inventory gate.

For the four gallery journeys, stop any existing watcher and run:

```sh
node scripts/core-yarn.mjs playwright test -c tests/browser/playwright.config.mjs \
  tests/browser/reference-writers/reference-writers.spec.mjs
```

This command starts the library watcher, builds Core and serves the gallery on port 4307, then stops its processes on exit. A separate preceding build is unnecessary. Run a normal build before subsequent packed checks, or use `test:all`, which builds normally itself. Focused native or synthetic-gallery results do not establish installed-package equivalence, live reference-data behaviour, application adoption or complete migration parity.

### Collection editing and task transport

The [collection-editor gallery](http://127.0.0.1:4307/collection-editor) uses the real collection, complex, Text and dynamic-list writers, removal dialog and serializer. Edit persisted rows, cancel or confirm a removal, add a Text row, and inspect the submitted row IDs, values and unrelated note. Profile/reference data are fictional local fixtures.

These are intentional corrections to the inherited collection DOM and lifecycle contracts:

- Confirmed removal notifies the existing component change detector so zoneless hosts render the updated rows. Cancellation, persisted row IDs, surviving controls and submitted values retain their existing contracts.
- Collection row-wrapper IDs now end in `_collection`; the add-and-scroll target follows the same convention. Simple child controls now include their row index, preventing shared input IDs and radio group names. Existing complex-child IDs keep their indexed format.
- Reindexing preserves the whole caller-owned prefix, including digits that happen to match a row index. Dynamic-radio option IDs use the parent row ID plus that option's code, and remain stable when selection changes. Visible Text-row headings label their actual input.

Consumers with custom DOM selectors, anchors or focus links must update references to the changed wrapper, simple-child or radio-option IDs when adopting Core. These corrections do not rewrite case record IDs or valid form values. Other compound-field naming and assistive-technology behavior still need their own qualification.

Work-allocation production behavior is unchanged. Native tests exercise the actual public service and HTTP/error services against Angular's controlled HTTP backend: disabled responses, case context, URLs and bodies, completion timing, rejected requests, authentication forwarding and manual-completion warnings. Controlled auth/session/alert ports do not establish real identity-provider, backend authorization or application rollout evidence.

With Node 24.22.2 selected, run the focused native contracts:

```sh
XUI_VITEST_RECEIPT=test-results/focused/collection-task-contracts.json \
  node node_modules/@angular/cli/bin/ng.js run editor-tests:vitest --watch=false \
  --include=tests/editor/collection-composition.spec.ts \
  --include=tests/editor/collection-public-bootstrap-probe.spec.ts \
  --include=tests/editor/work-allocation-service.spec.ts
```

For the gallery journeys, stop any existing watcher and run:

```sh
node scripts/core-yarn.mjs playwright test -c tests/browser/playwright.config.mjs \
  tests/browser/collection-editor/collection-editor.spec.mjs
```

The gallery command starts and stops its own local watcher/server. The native command emits JSON and sibling JUnit evidence; neither focused command substitutes for `test:all`, installed-package checks or consumer acceptance.

### Typed case editing

The [typed-fields gallery](http://127.0.0.1:4307/typed-fields) uses the real MoneyGBP, Number, Yes/No, fixed-radio and multiselect writers. Edit the unrelated note, check validation, reset or disable the amount, and inspect the canonical submission. The diagnostic payload deliberately includes invalid and disabled values; it does not send a case or replace a consumer's submit gate.

Core intentionally corrects three inherited MoneyGBP accessor behaviours: single-digit and small negative string-pence values display the correct amount (`'1'` → `0.01`, `'-1'` → `-0.01`); resetting a populated control to null, undefined or an empty string clears its visible input; and blur notifies Angular's touched callback so existing required feedback can appear. Stored model strings and error keys stay unchanged. Existing typed-input conversion is retained, including `-0.01` → `'-001'` and the legacy partial-sign conversion `'-'` → `'-00'`; these tests do not establish stricter monetary-input policy.

Number retains its text input and decimal input mode, accepted numeric strings and string payload. Its sign character class now escapes the hyphen so the native HTML pattern compiles under Unicode-sets (`v`) rules; the old expression produced Firefox console errors and left native pattern validation inactive. Angular validation and the intended numeric language are unchanged. Yes/No retains boolean/string normalization; a valid `false` becomes `No`, whereas a missing required answer stays invalid. Fixed radios retain an unmatched nonempty saved code in the payload without selecting a visible option. Multiselects preserve selection order and existing unlisted codes; clearing a required selection is invalid. These are separate contracts, not one normalization rule.

With Node 24.22.2 selected, run the focused native contracts:

```sh
XUI_VITEST_RECEIPT=test-results/focused/typed-writers.json \
  node node_modules/@angular/cli/bin/ng.js run editor-tests:vitest --watch=false \
  --include=tests/editor/money-number-writers.spec.ts \
  --include=tests/editor/fixed-choice-writers.spec.ts
```

Stop an existing watcher before running the two gallery journeys:

```sh
node scripts/core-yarn.mjs playwright test -c tests/browser/playwright.config.mjs \
  tests/browser/typed-fields/typed-fields.spec.mjs
```

The gallery command builds, starts and stops its own watcher/server. Run a normal build after it before package checks; `test:all` already builds normally itself. Focused native JSON/JUnit and browser traces on failure are local evidence, not complete semantic coverage or consumer adoption.

### Case editor migration status

### Workbasket Filters selective entry (in progress)

`@hmcts/rpx-xui-core-lib/case/workbasket-filters` provides the jurisdiction, case-type and state selection, query/default precedence, apply/reset events and storage ports. Import this entry directly; it does not require the case-editor entry. Hosts provide the filter data, storage, alert-preservation and jurisdiction-announcement ports, and project their own field renderer through `ng-template`. The Toolkit compatibility component keeps its `ccd-workbasket-filters` selector and supplies the existing conditional-show directive and field writer.

Provide `WORKBASKET_INPUT_SOURCE`, `WORKBASKET_FILTER_STORAGE`, `WORKBASKET_ALERTS` and `WORKBASKET_JURISDICTION` in the host injector. The projected template receives `workbasketInputs`, `formGroup`, `selected` and an `apply(init)` callback. The Core module has no default providers, so applications keep control of their HTTP and browser-storage services.

The migration ignores late field responses after a newer selection, clears dynamic fields when the case type is removed and falls back to route values if saved query JSON is corrupt. Malformed saved field JSON keeps the field defaults, and values for fields removed from the current schema are ignored. Select controls retain Toolkit's responsive typography. Run `yarn test:editor`, `yarn test:editor:loading`, `yarn test:package` and `yarn test:browser --grep 'Workbasket filters'` to check the Core contracts, installed package graph and local Chromium journeys; these checks do not establish consumer adoption or release acceptance.

The base Toolkit case-editor migration merged in PR [#73](https://github.com/hmcts/rpx-xui-core-lib/pull/73). The interpreter-language and flag-title pipes update when their input objects change; unit and rendered-host tests cover both behaviors. The field-control replacement logic also recalculates validity after inheriting validators. These are merged Core behaviors; they do not prove application adoption or release acceptance.

Case-flag lifecycle fixes preserve existing `partyFlags.details` while excluding the `FlagLauncher`, retain the original snapshot after failed submission and clear it on success. The required Chromium journey now exercises the real flag writer and wizard in a synthetic host, submits through `CaseEditComponent.submitForm()`, and checks preserved details, callback failure, identical retry and successful cleanup. It also exercises Welsh interpreter choices. These local source and installed-package checks do not establish a full application route/CYA journey, live backend callbacks or consumer provider acceptance.

The migrated editor uses the datetime-picker package's own toggle because its current picker does not satisfy the legacy Material toggle's Angular type contract. Package compilation and Chromium checks cover keyboard opening and date selection; consumer verification remains required.

The editor retains Toolkit's payment input values with narrow template type escapes where the payment package declares different types. In particular, changing `SERVICEREQUEST` from boolean `false` to the string `'false'` changes a truthiness-based branch. These types do not establish compatibility with each consumer's payment version or host integration.

Complex-field templates retain the Toolkit `formGroup` binding with a narrow type escape because the inherited input admits `AbstractControl` while Angular's directive declares `FormGroup`. Compilation does not validate arbitrary runtime controls; consumer input shapes and nested rendering still need integration checks.

PR [#104](https://github.com/hmcts/rpx-xui-core-lib/pull/104) added the selective `case/notifier` entry while preserving the editor re-export. Its graph checks exclude payment and Media Viewer from notifier-only imports. `test:editor`, `test:editor:loading` and `test:editor:packed` exercise browser behavior, package graphs and the packed build; real consumer adoption and peer compatibility remain separate gates. See [editor compatibility evidence](tests/editor/DEPENDENCIES.md).

The aggregate feature matrix requires every registered editor Playwright journey as well as the Vitest browser scenarios, with separately bound native reports. `test-results/editor/features.html` describes Vitest browser scenarios only; driver results are in `driver.json` and `driver-junit.xml`. These show required test outcomes, not a code-coverage percentage or complete consumer acceptance.

The full local suite now runs the editor source, selective-loading and packed checks before its existing contract gate. Editor feature results are written to `test-results/editor/features.html` and `test-results/editor-packed/features.html`. The source-based editor contracts also appear in the aggregate feature evidence matrix when the complete evidence run succeeds; the packed check remains a separate full-suite gate. A full-suite pass also requires every earlier gate, including lint, to pass.

The case editor's conditional-show parser is generated from its checked-in Peggy grammar. After editing the grammar, run `yarn generate:condition-parser`; `yarn test:editor` verifies that the generated file matches it.

The case-flag display pipe follows the [Toolkit async contract fix](https://github.com/hmcts/ccd-case-ui-toolkit/pull/2360). It releases the previous subscription when the input is cleared or the requested field is absent. When a different field's translation emits synchronously, its value or language fallback now appears on the first evaluation.

The editor preserves the Toolkit's broad public `FormGroup` types. Its submit template uses Angular type escapes for the existing assumption that the `data` control is a form group; those escapes do not validate arbitrary host-provided controls at runtime.

Core's callback-errors component unsubscribes its own error stream when it is destroyed; the Toolkit component left that subscription active. Events emitted after destruction therefore no longer update the old component.

The inherited linked-case `getSelectedCCDTypeCaseReason()` declaration says `LinkReason[]`, but its runtime CCD entries wrap each reason as `{ value: reason }`. Core preserves both the existing declaration and runtime shape; callers should not rely on the declaration as proof of the payload shape. A future type correction requires consumer review.

For case lookup errors other than 401 and 403, Core emits the user-facing alert `Unable to load case details. Please try again.` Toolkit passed the error message as a string to an alert API expecting an object, which produced an undefined alert message in the local reproduction. This is an intentional behaviour change; the original error is retained on the error path, and consumer review and translation checks are still required.

Core error alerts follow updates from the active translation stream, and cancel that stream when the alert is replaced or cleared. Toolkit emitted only the translation available at the initial call. This intentional change is locally tested for delayed and stale responses; consumer review and real Welsh rendering remain outstanding. Warning and success alert translation behaviour remains unchanged.

Event-trigger, case-history, print and event-completion error paths use the alert service's object-shaped API, correcting the inherited empty-alert behavior. Real consumer error-handling parity remains unverified. A newer warning or success now cancels an earlier pending error translation so the earlier error cannot overwrite it.

The document tree now treats an absent `children` array as an empty list when flattening a node. Toolkit threw for that case; nested traversal order is unchanged. This behavior change is covered locally and requires consumer review.

The document field cancels its pending request when a replacement file is selected, before the new file is validated or uploaded. A slow earlier response can no longer overwrite the latest accepted file or restore a file after an invalid replacement. Upload state is tracked per document field. Its Cancel button is enabled only while that field owns a pending upload, and the click handler checks ownership again. An idle field cannot clear an accepted document while a different field uploads. This corrects inherited button behavior; the public global upload query, direct `cancelUpload()` method and the guard’s explicit shared-state navigation override retain their existing contracts. These paths have unit and Chromium coverage with controlled, out-of-order responses. The checks prove client-side field state only. They do not establish server-side cleanup if an upload completed before cancellation. See the [paired native Cancel screenshots](docs/validation/document-cancel.md) for the old and corrected button states.

Wizard redirects still resolve the route immediately. Failed wizard, review-page and confirmation navigation promises now reach Angular's `ErrorHandler` with the original error; confirmation navigation failure does not resubmit an accepted event. Host error handlers may log error details; consumers should review their logging policy.

Field-read initialization remains deferred, but no longer starts after the field has been destroyed. Initialization errors now reach Angular's `ErrorHandler` as the original error rather than an unhandled promise rejection. A host's error handler may log error details, so consumers should review its logging policy.

The linked-cases form now labels the case-reference and comments fields and removes a duplicate `caseNumber` ID from the proposed-links container. The original `caseNumber` error-summary anchor remains on the reference field container; consumers with selectors that depended on the duplicate ID should review them.

The linked-cases retry links no longer carry the `reload-linked-cases-tab` ID, which could occur more than once when both directions fail. Consumers using that selector should update it; the links retain their text and navigation.

Each collection item is now a separately labelled fieldset instead of sharing an unnamed fieldset. Item IDs, visible headings and add/remove behavior are retained; visual layout and screen-reader behavior still need consumer review.

Editor dialog close controls are now labelled buttons instead of clickable headings. Consumers using the former heading selector should update it; the controls retain their cancel result.

The migrated case-confirmation component uses an empty `FormGroup`, where Toolkit used a `FormControl` for its public `formGroup` property. Angular's strict template compiler rejects the old control at `[formGroup]`; rendered submission is covered locally. This public type and behavior difference is intentional and still requires consumer review before adoption.

The Toolkit footer is available from `case/editor-footer` and the existing editor path re-exports the same component and module. Core removes the inherited invalid `role="footer"`; the native `<footer>` now exposes its standard content-information landmark. Local Chromium and Axe checks cover both footer modes. This accessibility correction may affect consumers that selected the old ARIA role and should be included in cutover review.

The Toolkit header components are available from `case/editor-header`; the editor's existing header exports resolve to the same Core classes. Optional profile-cleanup tokens let the standalone header remain independent of the editor source, while `CaseEditorModule` aliases them to its existing `ProfileService` and `ProfileNotifier` instances. This preserves sign-out cleanup and keeps the standalone entry out of the editor's dependency graph; no application bundle-size gain is claimed until a consumer adopts the new entry.

The event-history API retains Toolkit's string-typed emitter and selected-event properties. Its template uses a localized Angular type escape because the source event model permits numeric IDs; the runtime value is forwarded unchanged. Consumers must not infer runtime string normalization from the legacy TypeScript annotation.

Editor link navigation retains Toolkit's empty-string `queryParams` fallback when no query is present. Angular's current router types require a localized TypeScript cast for that legacy runtime value; local tests confirm both the exact argument and its URL behavior.

The case notifier and editor use the existing Core `SessionStorageService` token rather than a second Toolkit copy. Normal one-argument reads retain Toolkit behavior. Core also supports `getItem(key, true)` to remove the item after reading; Toolkit's JavaScript implementation ignored an extra second argument, so callers relying on that unsupported usage must review the change.

The case notifier reuses Core's existing `CaseDetails` and `Draft` classes. Their field and draft helper definitions match the migrated Toolkit versions; class identity is now shared across these Core entry points, which changes `instanceof` results compared with two independent copies.

Query field resolution is reset for each query-writing attempt. If the current case cannot resolve an editable query field, Core clears the prior field and collection state and does not create a raise-query or response payload. This intentionally prevents a failed lookup from reusing data cached for a different case; consumer query journeys still require integration verification.

The editor's pipe module reuses Core's `CaseReferencePipe` and `CaseReferenceModule`. Formatting behavior is unchanged for the tested reference and draft examples; class identity is now shared instead of duplicated.

The editor's form module reuses the existing Core `DateInputComponent` and `DateInputModule` instead of a second component. The shared class identity is observable to consumers and remains subject to adoption review.

`yarn test:editor:translation-compatibility` is a strict adoption diagnostic for the installed legacy translation package. It currently fails against `rpx-xui-translation` 1.2.18 because its module and service are separate from Core's; it is intentionally separate from the Core development suite while the translation facade and consumer release path are unresolved. The packed preview facade is tested separately by `yarn test:package` and is not a released replacement.

### Current and prospective consumer compatibility

After building, run `node scripts/core-yarn.mjs test:compatibility` for the planned full dependency graph. Run `node scripts/check-compatibility.mjs --current` to install the actual built package metadata in the same five host profiles. Use Node 24.22.2 for both commands. The current mode writes to `test-results/compatibility-current`; the prospective mode retains `test-results/compatibility`. Both retain strict baseline/immutable install checks, translation identity checks and unresolved decision gates. A successful installation alone does not establish consumer adoption.

Core accepts Media Viewer `4.2.48 || 4.2.49`; the development build stays pinned to 4.2.49. The 4.2.48 immutable artifact has identical declarations and runtime JavaScript apart from Angular compiler-version metadata, and passed the isolated editor native tests and 23 Chromium journeys. This does not establish real document-viewing, annotation or application acceptance. Viewer 4.2.45 and unpublished future versions are outside this verified selection. The legacy Translation class-identity requirement remains a separate cutover gate.

The editor tests include a real rendered case-flag writer journey through location, type, comments and the CYA transition, followed by production submission-method failure and retry checks. It asserts persisted details immediately after type selection and verifies the initial snapshot survives failure and is absent after success. The pre-fix selector fails this browser check by removing the persisted detail. Refdata, translation, callback transport and unrelated service dependencies are synthetic; the external Viewer module is excluded from this flag-only host. This does not prove the routed CYA template, live application API or application provider wiring. Run `node scripts/core-yarn.mjs test:editor` and `node scripts/core-yarn.mjs test:editor:packed` locally on Node 24.22.2.

The case-flag interpreter step requires an option from the Reference Data list before continuing in search mode. Typing the exact language name still requires selecting the option. Manual entry remains available through its checkbox. The selected label follows the page language. When the preferred label is missing, the flag stores the available Reference Data label in its own language field and keeps the option key. Keyboard users can activate the error-summary links to focus either input without leaving the page. These are intentional changes from Toolkit. Local Chromium coverage uses synthetic Reference Data and translation. The new selection error still needs verification against the live Welsh catalogue.

Manage Org's CommonLib `Pagination` model is available as a type-only export from `@hmcts/rpx-xui-core-lib/ui/pagination`. Its required numeric fields remain `itemsPerPage`, `currentPage` and `totalItems`. Packed declaration checks exercise the actual user-table shape and reject missing fields or a string page index. Existing aggregate `ExuiCommonLibModule` imports still need feature-specific module replacements in each consumer; matching exported names alone do not establish template or provider compatibility.

### Remaining GOV.UK controls (local migration candidate)

Focused entries `ui/gov-radio`, `ui/gov-radios`, `ui/gov-checkboxes`, `ui/gov-checkbox`, `ui/gov-textarea` and `ui/gov-file-upload` preserve CommonLib selectors and input contracts. `ui/gov-checkbox` is independently importable for Manage Org permission forms; `ui/invitation` reexports the same checkbox class and module so existing invitation imports keep their identity. The shared wrapper, fieldset and host-removal directive live in `ui/form-group`; invitation and `ui/gov-date` forward the same fieldset class, so importing both entries does not register competing fieldsets. `ui/form-label` owns the single label class and `ui/gov-input` reexports it. Standalone form-label text stays raw by default except page headings; GOV.UK input and control templates explicitly request translated labels. **Intentional compatibility change:** consumers that render `xuilib-gov-label` directly from `ui/gov-input` must add `[translateLabel]="true"` to preserve the old always-translated label text. This opt-in keeps one class and selector across entries; it requires consumer review during cutover. The textarea intentionally fixes CommonLib's hardcoded `more-detail-hint` ID: hints now use each configured control ID and render only when present. This corrects missing described-by targets and duplicate hint IDs when several textareas appear together. Consumer markup/CSS and assistive-technology acceptance remain required. These entries are being validated locally and are not yet a completed consumer cutover.

The new textarea, file-upload and checkbox controls also explicitly expose `aria-invalid` from the parent error state and omit error description IDs when no error messages render. CommonLib showed an error class without the invalid attribute and could reference a missing error node. These are intentional accessibility corrections; the controls still use parent-owned error state rather than introducing new validators or changing submitted values.

Run the focused native controls checks with `node --test tests/form-primitives/*.test.mjs` after a build. After building, run `node scripts/core-yarn.mjs test:package` on Node 24.22.2 for the packed controls, invitation and CommonLib primitives browser journeys. The browser workspace uses the package gate’s installed consumer files, with existing repository tooling and external fixture packages linked where needed. The recorded archive digest must match the package gate’s digest, and the check rejects missing, skipped or flaky journeys.

### CommonLib HMCTS shell: main wrapper and primary navigation

The CommonLib `xuilib-hmcts-main-wrapper` and `xuilib-hmcts-primary-navigation` components are exposed as separate `ui/hmcts-main-wrapper` and `ui/hmcts-primary-navigation` entries. Their source is CommonLib commit `f8566da8a53bff16177deeef824a0642a631285c`; both retain their original Crown Copyright licence. The wrapper depends only on Core's error summary, banner and translation entries; primary navigation depends on translation. Approve Org is the confirmed consumer. Neither entry imports the CommonLib aggregate module.

The public inputs, selectors, translated text, projected content, summary-error `isFromValid` spelling, and `backEvent` output are retained. The legacy `any` error-message type remains under a narrow lint exception. CommonLib declares action callbacks as returning `{}`, while Manage Org's current wrapper uses `void`; Core exposes `void` because the wrapper ignores callback results. This intentionally widens which consumer callbacks type-check, but changes the exported return type, so the package contract compiles both shapes and consumer builds must still be checked before adoption. Two keyboard-access issues are corrected: event-only Back navigation now renders a real button, and wrapper action callbacks render real buttons instead of anchors without `href`. With `backLink` set, Back remains a router link and still emits `backEvent`. An empty or absent primary-navigation label uses the translated `Primary navigation` fallback, avoiding an empty `aria-label` and preserving an accessible name. The navigation Sass uses the public GOV.UK base module because the legacy `objects/width-container` path no longer exports its mixins in the current GOV.UK version. These intentional compatibility or build adjustments are documented for consumer review. Browser contracts cover route and event paths, validation/banner/action content, signed-in visibility, navigation state, keyboard operation and accessibility; package contracts check public declarations and isolate both entry graphs. Local synthetic-host evidence does not replace Approve Org's adoption and end-to-end acceptance.


### Query qualification

Run `yarn start` and open `http://localhost:4307/query-qualification` to try the required option, return to a saved selection and switch a Markdown detail to Welsh. Use `QueryQualificationModule` from `@hmcts/rpx-xui-core-lib/case/query-qualification` with the host HTTP, router, Markdown and Core translation providers. The gallery uses synthetic questions, including one with English-only guidance.

After `yarn build`, `yarn test:package` installs the archive in a separate Angular host and checks those two journeys against its production build. Its dependencies omit the editor, media viewer, payment component and NgRx. The package receipt records the gallery source, archive and resolved lockfile hashes.

### Source compatibility and local verification

Core keeps feature imports separate. Consolidating the repositories does not require an application to import the whole library. Use the entry that owns the required contract; matching class names do not always mean matching APIs.

| Previous contract | Core entry and migration note |
| --- | --- |
| Toolkit writer, workflow and shared services | `case/editor-source`; smaller existing feature entries remain available. |
| Toolkit test builders and mocks, including `createCaseEventTrigger` | `case/testing`; keep this entry out of application production imports. |
| Toolkit `AddressModel`, `AddressOption`, `WriteAddressFieldComponent`, `LoadingSpinnerModule` and `WorkbasketInput` | Use the Toolkit-compatible editor owner. CommonLib and standalone entries contain distinct contracts with some of the same names. Legacy `WorkbasketInput` wraps `workbasketInputs`; the standalone interface describes one item. |
| CommonLib `GovUiService` | `ui/form-group`; retains its empty public constructor and root injection identity. |
| CommonLib aggregate module and component arrays | Compose the existing selective feature modules instead of `ExuiCommonLibModule`, `COMMON_COMPONENTS` or `GOV_UI_COMPONENTS`. These aggregates are deliberately not recreated. |
| Node `Strategy` protected extensions | The legacy redaction marker and JSON replacer remain available to subclasses. Default Core diagnostics still avoid option, profile and error payloads. The compatibility helper does not guarantee that arbitrary caller-added logs are safe. |

Workbasket filtering has an intentional API split. The `case/workbasket-filters` controller exposes programmatic filtering, selection, form state and `PARAM_*` constants through `rpx-workbasket-filters`, with explicit service ports and a projected field renderer. The `case/editor-source` adapter retains `ccd-workbasket-filters`, `jurisdictions`, `defaults`, `onApply`, `onReset`, the converted `caseFields` cache and `getCaseFields`. Callers using one legacy component for both roles must adapt imports, template projection and provider bindings. This is not a drop-in single-class replacement.

Use Node 24.22.2 and the repository's pinned Yarn. Run `yarn build`, `yarn lint`, `yarn test:node:server` and `yarn test:editor` for focused feedback; run `yarn test:all` for the complete local acceptance workflow before pushing. `yarn test:package` installs the built archive and checks public declarations and selective loading. `yarn test:editor:packed` then replays editor contracts against that installed package. The Toolkit public-contract check compiles all 513 names in the recorded Toolkit API inventory under strict Node and bundler resolution; it checks import ownership, test-helper identity and production/test graph separation. API counts do not establish complete behavioural coverage or application adoption.

### Markdown provider migration and instance isolation

When rendering Core Markdown fields, replace `provideMarkdown(config)` or the providers from `MarkdownModule.forRoot(config)` with:

```ts
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
// At the original application or feature provider boundary:
providers: [provideCoreMarkdown(config)]
```

Keep a plain `MarkdownModule` import where the host also uses ngx declarations. `FieldReadModule` stays provider-free. The helper supplies one original SDK service and records its sanitizer and extensions at the injector that owns it. Child token overrides cannot silently replace an inherited service's policy. An unregistered stock service now reports the missing provider and clears stale content; this is an explicit migration prerequisite. A custom `parse` override remains authoritative, including its existing responsibility for sanitization.

Each stock render uses its own Marked parser, so sibling fields and later content changes no longer overwrite one another's link policy. Core does not change the global parser. Standard parser contexts are isolated; opaque caller subclasses retain their own state. Existing service identity, configured renderer/options, reloads and highlighting remain supported.

On a current parse or sanitizer failure, Core clears stale content and forwards the original error to Angular's `ErrorHandler`. A highlighting failure keeps the newly rendered sanitized HTML while reporting the error. Obsolete asynchronous results and writes after destruction are ignored. This does not cancel caller promises or establish SSR support.

### Search filter restoration

A saved jurisdiction is restored only if it exists in the current jurisdiction list. An unavailable saved choice stays in storage but does not dereference missing metadata; the existing sole-current-jurisdiction default still applies. With zero or several current jurisdictions, the user can make a valid current selection. Core also corrects the wrapper's misspelled event binding so `onJurisdiction` reaches its consumer. Native and browser regressions cover these intentional corrections.
