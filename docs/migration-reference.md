# Migration Reference

## Keeping the migration current

The [migration factory](migration-factory.md) records pinned upstream changes and verifies Core evidence for a shadow delivery attempt.

The source libraries evolve alongside Core. Check the latest `master` in CommonLib, CCD Case UI Toolkit, Translation and Node at the start of each work session, at least a few times during an active workday, and again before opening or updating a Core PR. Record each repository and commit SHA in the migration handover. Compare changes with the migrated implementation, contracts, dependencies and consumer-facing behavior; bring relevant changes into Core with focused tests and update the migration evidence. A missing checkout or failed fetch is an explicit gap, not a clean upstream check.

### Source master sync — 2026-12-02

The following remote `master` snapshots were fetched and compared with the migrated Core behavior. This is a point-in-time code review, not proof of installed-consumer compatibility or application adoption.

| Source | Compared from | Fetched master | Result for Core |
| --- | --- | --- | --- |
| [CommonLib](https://github.com/hmcts/rpx-xui-common-lib/tree/880125eec3a561ba5e4938a4fed8a6077688fb0e) | `f8566da8a53bff16177deeef824a0642a631285c` | `880125eec3a561ba5e4938a4fed8a6077688fb0e` | The changed runtime behavior checked in filters, feature toggles, GOV.UK date, search service, user selection and shared UI is already represented in Core. No additional production-code port was identified. |
| [CCD Case UI Toolkit](https://github.com/hmcts/ccd-case-ui-toolkit/tree/64356ad3baa57f6dbb5b40bd946eda80317e2f8a) | `64356ad3baa57f6dbb5b40bd946eda80317e2f8a` (previously recorded snapshot) | `64356ad3baa57f6dbb5b40bd946eda80317e2f8a` | The remote master has not advanced since the previous snapshot. Search-result headings are translated for every field type in Core; the browser contract covers Text, Number, Date, DateTime, Complex, Label and FixedList while checking the case value remains intact. |
| [Translation](https://github.com/hmcts/rpx-xui-translation/tree/674b66f3ee9f486e78e85f3463a5ffa9ba7b8549) | `ca94b533c796a6f75c56c27dbf13a50b6feed0ed` | `674b66f3ee9f486e78e85f3463a5ffa9ba7b8549` (`v1.2.19`) | The latest cache-subscription and language-switch behavior is covered by Core's stronger lifecycle implementation and tests. Core already resolves `qs` to `6.17.1`; upstream workspace lockfile and audit-baseline changes were not copied wholesale. |
| [Node Lib](https://github.com/hmcts/rpx-xui-node-lib/tree/ebcdb88c8d8fdb819d035d1942d380ea0b647ec9) | `722b6284da957dbf4eebde0b49d36574d9664e3e` | `ebcdb88c8d8fdb819d035d1942d380ea0b647ec9` (`v2.30.36`) | The reviewed runtime delta replaces `deepmerge` with `deepmerge-ts` in CSP construction. Core keeps its purpose-built merge to preserve its tested directive and nonce rules; no new auth, session or routing behavior was identified. The full Node contract mapping is in [Node dispositions](validation/node-contract-dispositions.md). |

No production-code changes were needed from these four snapshots. Re-fetch before the next Core change; these SHAs do not certify what upstream contains after this review.

### Remote master recheck — 2026-12-03

The four remote `master` refs were checked again before continuing Core work. They are unchanged from the reviewed snapshots above: CommonLib `880125eec3a561ba5e4938a4fed8a6077688fb0e`, CCD Case UI Toolkit `64356ad3baa57f6dbb5b40bd946eda80317e2f8a`, Translation `674b66f3ee9f486e78e85f3463a5ffa9ba7b8549`, and Node Lib `ebcdb88c8d8fdb819d035d1942d380ea0b647ec9`. The source checkouts have unrelated uncommitted work, so they were left untouched; this was a remote-ref check, not a fresh comparison against changed local source.

### Remote master recheck — 2026-12-04

The four `master` refs were rechecked using each checkout's configured origin: HTTPS for CommonLib, CCD Case UI Toolkit and Translation; SSH for Node Lib. They match the 2026-12-03 reviewed revisions: CommonLib `880125eec3a561ba5e4938a4fed8a6077688fb0e`, CCD Case UI Toolkit `64356ad3baa57f6dbb5b40bd946eda80317e2f8a`, Translation `674b66f3ee9f486e78e85f3463a5ffa9ba7b8549`, and Node Lib `ebcdb88c8d8fdb819d035d1942d380ea0b647ec9`. This was a remote-ref check, not a checkout or a fresh comparison against the dirty source-library worktrees.

### Historical source and consumer master refresh — 2026-12-17 22:05 UTC

Authenticated GitHub master refs and package manifests were fetched for Core and all current source/consumer repositories. Local source checkouts were not reset or edited. The compatibility source hashes and profile projections are pinned to the four relevant Core/consumer masters below; this is a current manifest snapshot, not proof of application behavior, package adoption, or release acceptance.

| Repository | Version | Current master | Current manifest and adoption status |
| --- | --- | --- | --- |
| Core | 0.0.0 (private) | 26ee48d822d1fa3745b0ea99ee0297a8a22e2f15 | Current Core library peers include CCPay 6.6.1, Media Viewer 4.2.50, ngx-editor 19.0.0-beta.1 and Helmet ^8.1.0. |
| CommonLib | 3.2.31 | 6451c0abbc0bfc692dc95cd07c1e4b95877c3033 | Current source master recorded; rendered contact coverage is supplemental, not a full source parity claim. |
| CCD Case UI Toolkit | 7.4.34 | b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc | Current source master recorded; new reviewed rendered contracts are tracked in the stacked parity PRs. |
| Translation | 1.2.19 | 759c6264a9f39229ae442a2d6f45f21d3f69f6d7 | Canonical runtime identity remains unverified across Core and consumer artifacts. |
| Node Lib | 2.30.36 | 15e12928c0c838aa4d830427bdca53e918725e65 | Node Lib declares Helmet ^7.0.0, which differs from Core's ^8.1.0 peer. |
| Media Viewer | 4.2.50 | 654d6d50f10bea09a38432b1675526b0a104e1a7 | Current package manifest snapshot. |
| Webapp | 7.0.16 | d2b42099e51b9bd3458483e174203796b47e0bf3 | Does not declare Core. It uses CCPay 6.5.28, Toolkit 7.4.33 and Translation 1.2.19. |
| Manage Organisations | 5.0.0 | e6c35acc9aa9cabbcdba7942511a1103080138c1 | Does not declare Core. It uses CCPay 6.5.28, Toolkit 7.4.34 and Translation 1.2.19. |
| Approve Org | 0.0.0 (private) | 75a385b585d900cfb39f8b5c3d653d5a799ef6fd | Does not declare Core. It uses Toolkit 7.4.29 and ngx-editor 19.1.1; Angular Router/NgRx peer alignment remains open. |
| MC API repository | 0.0.1 (private root manifest) | Not independently refreshed | The current profile is derived from the Webapp root manifest; it does not pin a separate MC API repository or prove the deployed standalone API artifact's dependency graph or Core identity. |

### Historical strict current-package matrix — 2026-12-17 22:21 UTC

The canonical `node scripts/check-compatibility.mjs --current` run used the exact refreshed source profiles above and the built Core package from master `26ee48d822d1fa3745b0ea99ee0297a8a22e2f15`. It completed all five profiles but returned `blocked` (exit 1). The report is `test-results/compatibility-current/report.json` (SHA-256 `deca58c57018ec61cc20a121478415cc1aad55f22ba5e8d43f15d2e7fce65518`); the tested package archive SHA-256 is `82a1e556c12e4b9d7a8532119a2c37aa8a0466c9e1e0e6502e8fa9a52e8db60d`. All native Yarn install and immutable commands exited zero, but peer diagnostics meant no profile passed the clean/immutable acceptance checks. Translation identity failed for Core, Webapp, Manage Organisations and Approve Org; the standalone MC API profile has no identity probe and reports identity as not applicable.

The refreshed matrix exposes new Core peer diagnostics for Webapp and Manage Organisations (`@hmcts/ccpay-web-component` 6.5.28 versus Core 6.6.1), and for Approve Org (`@ngrx/router-store`/Angular Router and `ngx-editor` 19.1.1 versus the Core 19.0.0-beta.1 peer). The existing host-cohort diagnostics remain visible, including Angular/Zone, Media Viewer/Translation, Markdown and missing provider mismatches. The MC API profile is derived from the Webapp root manifest; no separate MC API repository was independently refreshed, and this matrix does not prove the deployed API artifact's dependency graph or Core identity. Current Webapp/AO/MO manifests still have no Core dependency, so application adoption is not demonstrated.

Owner decisions remain open for Core package version and registry visibility, the CCPay peer range, AO Angular Router/NgRx and ngx-editor peers, Node Lib's Helmet major, canonical Translation identity, and the actual deployed MC API artifact. Do not use this synthetic matrix as a full consumer application build or runtime acceptance.

### Current source and consumer master refresh — 2026-12-18 03:44 UTC

Authenticated GitHub master refs were re-read for Core and all relevant source and consumer repositories. The compatibility source files and profile projections were independently checked against their pinned commits; source bytes matched for all profiled files, and the Core profile now points to the current Core master. The 2026-12-17 table and matrix above remain historical evidence and have not been overwritten.

| Repository | Current master |
| --- | --- |
| Core | `381cdb4ea5550e642e9d5984192091b480e5e47e` |
| Webapp | `d2b42099e51b9bd3458483e174203796b47e0bf3` |
| Approve Org | `75a385b585d900cfb39f8b5c3d653d5a799ef6fd` |
| Manage Organisations | `e6c35acc9aa9cabbcdba7942511a1103080138c1` |
| Translation | `759c6264a9f39229ae442a2d6f45f21d3f69f6d7` |
| CommonLib | `6451c0abbc0bfc692dc95cd07c1e4b95877c3033` |
| CCD Case UI Toolkit | `b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc` |
| Node Lib | `15e12928c0c838aa4d830427bdca53e918725e65` |
| Media Viewer | `654d6d50f10bea09a38432b1675526b0a104e1a7` |

The source-profile refresh records manifests, lockfiles and build configuration at the exact consumer heads above. It does not make the synthetic current-package matrix a consumer build or establish package adoption. The separate MC API profile remains derived from Webapp root inputs; no standalone deployed API artifact or matching repository was independently identified.

### Core candidate profile pin refresh — 2026-12-18

The synthetic Core profile and source-contract now pin the exact #453 candidate `dd4a7d283afecb3dfd542bb8cb50faec69bd64d9`, based on Core master `24f99f9963edf9c37cc02d2fa0e0c090ff6531a3`. The profile's source file hashes match those exact candidate bytes; no peer, identity, or install acceptance expectation changed. This refresh updates provenance only. The previously completed strict matrix report (`deca58c57018ec61cc20a121478415cc1aad55f22ba5e8d43f15d2e7fce65518`) remains bound to its original Core package and source snapshot; changing profile pins does not reattribute that report to #453 or its base. A new strict matrix run is still required after coordinated consumer validation.

## Design and contribution

- [EXUI-5327](https://hmcts.atlassian.net/browse/EXUI-5327)
- [Architecture proposal](https://hmcts.atlassian.net/wiki/spaces/EXUI/pages/377880620/RPX+XUI+Core+Library+One+shared+core+selective+loading+EXUI-5327)
- [Contributing](../.github/CONTRIBUTING.md)
- [Security policy](../SECURITY.md)

EXUI owns this repository. Changes go through a pull request to `master`, the required `build` check and human review. Licensed under the [MIT licence](../LICENCE).

`case/sharing` supplies the case-sharing models and error messages used by webapp and manage organisations. These are copied from CommonLib commit `f8566da8a53bff16177deeef824a0642a631285c`, retain the original 2019 Crown Copyright licence, and remain a selective entry point; application adoption is not implied.

The local `case/selected-case` candidate provides the selected-case, list and confirmation components from CommonLib commit `81c1d2da7436bb901cc27f64935991a8123f8ba8`, using Core's sharing state and models. The confirmation component requires the Angular Router peer. The components now unsubscribe from shared state when destroyed; the legacy components left those subscriptions active. User row IDs now include the case ID to avoid collisions across cases; existing selectors for the old IDs need review. The accordion's `aria-controls` now points to its content ID; GOV.UK Frontend initialization controls its expanded state; local keyboard and scoped Axe checks pass, while real screen-reader and consumer review remain required. The list's `synchronizeStore` output now declares the array it emits; the legacy declaration said one `SharedCase`. This source-level type correction needs consumer review. Local unit and browser contracts cover teardown, removal, cancellation and confirmation; coexistence with the legacy state service, real translated content and consumer adoption still require validation.

The `case/share-case` entry includes the sharing and confirmation containers, user selector and error summary from the same CommonLib revision. Their state and input subscriptions now stop on destruction; continue validation reads one state emission rather than retaining a subscription after every click. The Add button now starts disabled until a user is selected; the legacy component initially allowed an attempt with no user. A missing user-picker label now falls back to the translatable 'Find a person' text; the Webapp caller currently supplies no label. Searching while the asynchronous user list is null now returns no matches instead of throwing, then refreshes the current query when the list arrives. The user selector uses Angular Material's current autocomplete API. Its visible label and hint now identify and describe the actual input, rather than using the hint as the input's name; `add-user-input` remains on the custom element for existing selectors, and the actual input uses `add-user-control`. The selected-cases heading is now an `h2` instead of `h3`. These are migration changes requiring consumer review. Synthetic browser checks exercise user lookup and addition, removal, no-change and last-user validation, and a scoped Axe scan. Multiple forms on the same page currently reuse IDs: a local two-form browser probe showed the second input receiving the first form’s accessible label. Each sharing or confirmation component now provides its own sharing-state service, so separate forms do not overwrite each other. This differs from Common Lib’s root-shared state; consumers that inject the root service and expect it to mirror a component must migrate to the component input and output contract. When rendering more than one sharing form, give each additional form a unique `idPrefix` (for example `second-`); the empty default retains existing single-form IDs. Reusing an empty or duplicate prefix still creates duplicate IDs. The error summary now uses a keyboard-accessible fragment link and focuses the relevant cases region; the local browser test covers Enter activation. Real application navigation, screen-reader review and consumer compatibility remain unverified.

The local packed-consumer checks exercise both sharing entry points and their focused unit contracts. Their browser bundles exclude the Media Viewer and payment component in that fixture; this does not measure an application's production bundle or establish mixed-library compatibility. The synthetic host also navigates to the Core confirmation component with pending changes; real application routes and acceptance remain outstanding.

### CommonLib secondary entries

Use selective imports under `@hmcts/rpx-xui-core-lib/` for `browser/window`, `browser/session-storage`, `reference/locations`, `reference/ref-data`, `terms/models`, `terms/confirmation`, `ui/cookie`, `ui/cookie-banner`, `ui/feature-toggle`, `ui/launch-darkly`, `ui/feature-toggle-directive`, `ui/feature-toggle-guard`, `ui/role-state`, `ui/role-guard`, `ui/task-data`, `ui/pagination`, `ui/hmcts-pagination`, `ui/hmcts-error-summary`, `ui/hmcts-sub-navigation`, `ui/address`, `ui/google-analytics`, `ui/google-tag-manager`, `ui/manage-session`, `ui/timeout-notifications`, `ui/let`, `ui/tabs`, `ui/gov-uk-table`, `ui/hmcts-identity-bar`, `address/normalization`, `address/lookup`, and `case/sharing-state`. Terms models are types; importing them as types contributes no runtime library code. Task data uses session storage, and the feature directive uses the feature service. Feature and role route guards have dedicated entries that depend on Angular Router; `ui/role-guard` re-exports `RoleMatching` from `ui/role-state` so both entries use the same enum. These guards provide client-side route gating only; they do not replace server-side authorization. `ui/feature-toggle` remains a lightweight contract entry; it does not import LaunchDarkly.

`ui/let`, `ui/tabs`, `ui/gov-uk-table` and `ui/hmcts-identity-bar` are independent CommonLib entries, so applications load only the module they import. They retain the CommonLib selectors and inputs. Set `ariaLabel` on `xuilib-tab` to name its tablist; Core forwards this through Material’s input so the name reaches the element with the tablist role. The table keeps translated captions and headings, row-header selection, links and `dd/MM/yyyy` date formatting; the identity bar renders `content.name` and stays hidden when the name is empty or the content/name has not arrived. This null-safe behavior is a deliberate correction to the source setter, which dereferenced `content.name` and threw for a null or incomplete asynchronous identity. The identity bar keeps the upstream styles but imports Core's GOV.UK base Sass module so all of its GOV.UK mixins resolve in the package build; this is a build-compatibility adjustment, not an intended visual change. Package checks verify public declarations and separate import graphs. Chromium checks cover template updates and falsy values, keyboard tab changes, translated identity and table labels, date and link rendering, row-header options, custom table classes and Axe. Current Web App, Approve Org and Manage Org template scans found no direct use of these four CommonLib selectors. Manage Organisations has a separately owned `app-govuk-table`; this migration slice does not change that app implementation or establish consumer adoption. Let and tabs are based on CommonLib commit `4b63706d8c0e056720db07da0a650825d287fae0`; table and identity bar are based on `880125eec3a561ba5e4938a4fed8a6077688fb0e`. Each entry carries its upstream MIT licence.

### CommonLib analytics and session runtime services

Core's `browser/window` token now supplies the browser `window` through a lazy root factory. Analytics consumers no longer need to copy CommonLib's aggregate-module provider. An explicit `{ provide: windowToken, useValue: ... }` or alias still overrides the default. Resolving the default outside a browser retains `windowProvider`'s `ReferenceError`; server-rendered consumers must supply their own implementation. Importing the entry does not resolve the browser global.

Four CommonLib services now have separate Core entry points: `ui/google-analytics`, `ui/google-tag-manager`, `ui/manage-session` and `ui/timeout-notifications`. Import only the service an application uses; they are not barrel-exported from Core's primary entry. `@ng-idle/core` and `@ng-idle/keepalive` are optional peers at 16.0.0, and only the two session entries import them. The package graph check verifies each built entry keeps unrelated editor, Media Viewer, payment and Node code out of that entry's bundle.

The analytics services keep their public class and method names, public key properties, route page-view payloads, user-event payloads and the GTM virtual-page payload. Initialization is explicit and remains under the consuming application's existing configuration and consent decisions. Core does not start either vendor service automatically. The GA implementation intentionally replaces CommonLib's inline executable script, which interpolated the analytics key into HTML, with a JavaScript data-layer queue and a URL-encoded external script URL. The shim queues each call as an `Arguments` object to preserve the CommonLib queue contract; local tests check initialization, events and route updates without contacting Google's live script. Failed script insertion retains CommonLib's console error signal, does not insert inline markup, and can be retried without duplicating initial configuration or route subscriptions. This is a security and lifecycle improvement; consumer owners still need to verify consent gating, environment-specific keys and analytics acceptance in each app.

The session services retain their idle schedule calculations, interrupt sources, countdown formatting and event names. Their unit tests verify the current contract and cleanup; a Chromium diagnostic journey exercises event wiring. That browser host substitutes controlled Idle and Keepalive probes, so it does not validate real timers, backend keep-alive calls or an application's sign-out flow. Those checks remain required in each consumer before adoption. Run the focused local slice with `yarn build && yarn test:runtime-services && yarn lint`; run `yarn test:all` for the repository evidence gate. The focused browser test intercepts and aborts vendor script requests, so test runs do not rely on sending analytics to Google.

### CommonLib HMCTS error summary and sub-navigation

`ui/hmcts-error-summary` and `ui/hmcts-sub-navigation` are independent secondary entries based on CommonLib revision [`880125eec3a561ba5e4938a4fed8a6077688fb0e`](https://github.com/hmcts/rpx-xui-common-lib/tree/880125eec3a561ba5e4938a4fed8a6077688fb0e/projects/exui-common-lib/src/lib/gov-ui/components). They retain the `xuilib-hmcts-error-summary` and `xuilib-hmcts-sub-navigation` selectors, public component names, message and navigation item shapes, translated text, navigation links and page-title behavior. Both entries load only their own control plus Core translation; Angular Router is a declared peer dependency. Neither is exported through Core's primary entry. Web App source currently uses both controls; this migration does not switch application imports or providers.

The migration records the following behavior corrections. Error targets use `getElementById`, which supports valid HTML IDs containing CSS punctuation and avoids parsing caller IDs as CSS selectors. Error-summary focus waits until Angular has inserted the updated summary and its pending timer is cancelled on destruction; the old synchronous `ngOnChanges` focus ran before the conditional summary existed. Summary links use real fragment anchors and prevent navigation while the existing handler focuses the field. This replaces Core's empty router command array, which emitted a link but dropped query parameters and changed the fragment/history; CommonLib's empty binding disabled RouterLink. Warning banners now use `role="alert"` so dynamically displayed warning text is announced. These changes preserve the normal flow and address the malformed-ID, missing-focus, non-link and announcement gaps demonstrated by the browser tests.

The five required Chromium contracts cover active/inactive navigation, the generated fragment link, focusing ordinary and punctuation-bearing field IDs, missing targets, title updates and clearing, warning announcement, and a scoped Axe scan. Package graph checks verify each entry is separately importable and does not pull the case editor, Media Viewer, payment component or Node code. This is Core-only evidence; Web App, Approve Organisation and Manage Organisations still need real consumer cutover review, route/provider checks and assistive-technology acceptance.

### LaunchDarkly feature toggles

`@hmcts/rpx-xui-core-lib/ui/launch-darkly` exports `LaunchDarklyService` separately from the lightweight `ui/feature-toggle` contract. Applications that do not use LaunchDarkly therefore do not load its SDK. `launchdarkly-js-client-sdk` is an optional peer (`^3.8.1`); install it only in consumers that provide this implementation. The service preserves the CommonLib user context and flag methods, uses the context passed to SDK initialization without a duplicate initial `identify()`, reuses one client when the client ID stays the same, and closes the previous client when the ID changes. Repeated structurally equivalent full contexts for the same client leave ready flags intact and share pending initialization or identification; changed roles, organisation or custom attributes still identify. The remembered context is independent of caller mutations, and failed identification can retry the same context. On identity changes it resets observed flags to their defaults until the new identity is ready; failed identification stays on defaults rather than exposing another user's flags. `getValueOnce()` now completes after the first ready value, consistent with its one-value purpose.

These are deliberate improvements over CommonLib's repeated client initialization and unbounded flag listeners. Unit coverage exercises defaults, live updates, identity races/failures, client replacement and service destruction; the package graph verifies the SDK is isolated to its own entry and remains optional for Node-only consumers. Consumers must preserve their actual LaunchDarkly provider wiring at cutover. In particular, Web App has a custom `McLaunchDarklyService` subclass and singleton guard that must be carried over or intentionally retired after checking its injector behavior. The tests mock the SDK: they do not verify project keys, browser network policy, production flag configuration or application journeys. Those remain consumer acceptance checks.

`ui/cookie-banner` provides the CommonLib `xuilib-cookie-banner` selector used by Web App and Manage Organisations. It is copied from CommonLib commit `f8566da8a53bff16177deeef824a0642a631285c` and retains its Crown Copyright licence. It depends on `ui/cookie` and `i18n`; consumers import this entry only where the banner is needed. It preserves the consent values, 365-day expiry, output names and Dynatrace opt-in behavior. The accessible region name now uses translated text, and the component reads the browser window from Angular's `DOCUMENT` token so server rendering without a window can safely skip reload. Tests that previously overrode CommonLib's `windowToken` must provide a `DOCUMENT` whose `defaultView` contains the browser window (or is `null` for the server case). The public output payload types and `window` property type remain broad for compatibility. Local unit, Chromium, package-graph and packed-consumer checks cover this entry; those checks do not establish that either application has cut over.

Run `yarn build`, `yarn lint`, and `yarn test:all` locally for the supervised complete evidence gate. For a focused investigation, use `yarn test:locations`, `yarn test:ref-data`, `yarn test:window`, `yarn test:cookie`, `yarn test:cookie-banner`, `yarn test:feature-toggle`, or `yarn test:roles` after building. The feature-toggle lane covers the service, directive and route guard; focused runs do not replace the full evidence gate.

These entries introduce Core Angular injection tokens. Core now provides `LaunchDarklyService` through the optional `ui/launch-darkly` entry; the lightweight `ui/feature-toggle` contract remains usable without loading the SDK. At cutover, select one implementation and bind the Core `FeatureToggleService` token to that exact instance with `useExisting`; ensure root and lazy-module consumers do not resolve parallel legacy and Core services. Local AO, MO and MC canaries currently exercise this identity for selected injectors, but do not prove every application scope, live SDK/network behavior or full authenticated journeys. Feature flags are rollout controls, never authorization checks. Avoid declaring both versions of the feature-toggle directive in the same Angular scope because they use the same selector. Validate each consumer's routing, providers and actual user journeys before replacing its existing imports.

The route guard preserves the current CommonLib contract: all `needsFeaturesEnabled` flags use a `true` fallback and must be enabled by default; only literal `expectFeatureEnabled: false` inverts that aggregate; a mismatch returns `featureDisabledRedirect`. Route data must provide a `needsFeaturesEnabled` array. As in CommonLib, a missing array throws and an empty array completes without a decision, which Angular Router treats as a navigation error. Consumer applications should keep their existing feature service as the single instance through an explicit `useExisting` provider alias while both libraries are in use.

### Pagination controls

The generic CommonLib `xuilib-pagination` control is available from `@hmcts/rpx-xui-core-lib/ui/pagination`. It preserves the `moreItems` and `firstRecord` inputs, `previousPage` and `nextPage` outputs, and the legacy `null` event payload. Its active actions remain links and its inactive actions remain non-interactive text, preserving the existing consumer selectors and behavior. Both controls now name the navigation landmark with a translated `aria-label` instead of a separate visually hidden label element. Its translated navigation name defaults to `Pagination navigation`; set `navigationLabel` when several pagination landmarks appear on the same page. The additive `paginationId` input defaults to the legacy `pagination-label`; consumers rendering more than one instance should supply distinct values.

`@hmcts/rpx-xui-core-lib/ui/hmcts-pagination` exposes the HMCTS numbered paginator used by `ui/user-list` and organisation lists. Its translated `navigationLabel` also defaults to `Pagination navigation` and can distinguish multiple paginators. Active page actions remain anchors because current CommonLib consumer tests select those anchors; Core prevents the `#` target from changing the route or page position. This avoids importing Angular Router into the selective pagination entry while preserving the consumer selector. The old fixed HMCTS `id="pagination-label"` is removed because it repeats when a page renders multiple paginators; inspected consumer apps do not select that ID. The user-list module continues to export that same component through its existing entry, so importing `ui/user-list` and importing `ui/hmcts-pagination` do not create duplicate component identities. Each entry has its own package graph; the generic control does not pull the numbered paginator, and either pagination entry excludes the case editor and Node implementation. Local Chromium tests cover keyboard operation, independent list state, the unchanged null event payload and automated accessibility checks. Real application styling, translated content and screen-reader acceptance remain consumer gates.

### Address lookup

The CommonLib address picker is available from `@hmcts/rpx-xui-core-lib/ui/address`. It preserves the `xuilib-write-address-field` and `xuilib-write-address-inputs` selectors, the camelCase `AddressModel`, address option labels, message constants, and the lookup outputs used by callers. The address selector receives focus when lookup results render, matching CommonLib's `focusElement` behavior. As in CommonLib, the consuming application provides `AddressService`; its lookup continues to call `/external/addresses?postcode=...`, returns an empty list for an empty postcode, maps the DPA result and labels selected addresses as `United Kingdom`.

The picker corrects one source styling defect: the inherited negative bottom margin pulled the manual-entry link over the Find address button in the local browser journey. Core uses normal spacing so both controls remain separately visible and operable. Consumer styling should still be checked during adoption.

`@hmcts/rpx-xui-core-lib/address/normalization` contains the shared pure postcode line parser and formatter. The address UI maps those fields into the CommonLib model; the editor maps them into the Toolkit PascalCase model and keeps its Welsh country-name rule. The small normalization entry has no Angular dependency. The new address/lookup entry exports the canonical AddressService and AddressModel without importing the address UI, Core i18n/Translation, Angular forms, Router or Node. The existing ui/address entry re-exports the same service/model constructors and retains the CommonLib picker. The packed lookup graph contains only address/lookup and address/normalization; the UI graph retains its Angular forms/http peers. Neither graph loads the full case editor, Node server, Media Viewer or payment component. Local unit contracts cover RD06 and ordinary DPA layout, line shifting/title casing, missing fields, service URL and response mapping, empty input, error propagation and model shape. The browser gallery checks the synthetic lookup/selection and request-failure empty state with Axe. Applications still own the real endpoint/proxy, caller validation and provider wiring; consumer styling, translations, application adoption and screen-reader acceptance remain to be verified.

### Hearing lookups

The CommonLib judicial and venue autocomplete controls are available as separate secondary entries: `@hmcts/rpx-xui-core-lib/ui/search-judicials` and `@hmcts/rpx-xui-core-lib/ui/search-venue`. Import only the module needed by the feature. Both retain the `xuilib-search-judicials` / `xuilib-search-venue` selectors and source form/event contracts, including the three-character minimum, selected-item exclusion, object selection, FormArray ID insertion and no-payload keydown notification (`undefined` at runtime).

The controls reuse Core's `FindAPersonService.searchJudicial` and `LocationService.searchLocations` APIs. Their requests use the existing Core endpoint and request formats. Each latest search replaces the preceding request; clearing the query, choosing an option or destroying the component cancels pending work. A unique exact judge full-name or venue-name match is selected and emitted automatically, as in CommonLib. When duplicate records have the same exact display name, Core leaves them for explicit selection rather than automatically selecting an ambiguous record; this is an intentional safety improvement. Failed requests now present the same empty-result state as a valid search with no matches, and a later query can retry. This replaces CommonLib's unmanaged `mergeMap` subscriptions, which could allow stale results and leave subscriptions active after component destruction.

Both controls retain CommonLib's public `autoCompleteInputBox` `@ViewChild` property. Their visible text follows real parent selection changes and resets as well as the initial value, so adding a venue and resetting the form clear the input. Validation-only emissions from an unchanged dirty selection retain the typed query. Raw input marks the selected control dirty before the debounce, including when clearing text. Semantic parent changes and resets cancel active and queued searches, including replacements whose display label is unchanged; unchanged validation does not cancel the queued query. The display callbacks accept both result objects and the strings the controls use for their selected labels, so Angular Material keeps the text visible after initialization and selection.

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

`@hmcts/rpx-xui-core-lib/ui/search-location` provides the migrated search component and module. The current Core compatibility profile requires Angular framework peers `^22.3.0` and Angular Material/CDK peers `~22.3.0`; Material and CDK are optional package-wide peers so Node-only consumers do not install the Angular UI stack. Consumers of this UI entry must provide the compatible Angular, Material and CDK packages. Core and legacy component and service classes have different runtime identities, so importing both does not automatically share providers or satisfy existing `ViewChild` queries. Coordinate imports, providers and selectors as one consumer change.

The consumer must give the input an appropriate accessible name. For a single instance, a contextual `<label for="inputLocationSearch">` can provide it; the component's existing fixed input ID is not suitable for multiple instances without further work. The test gallery's labelled host is synthetic. A separate unlabelled booking-style host intentionally demonstrates the existing Axe label violation; it is not evidence that the application is accessible. Real application naming, translation, keyboard behavior and peer compatibility remain to be verified.

The search component accepts `inputId` (default `inputLocationSearch`) and optional `accessibleLabel`. Supply a unique `inputId` for each instance and either pass a contextual `accessibleLabel`, translated through the Core translation service, or associate an external `<label>` with that ID. When `accessibleLabel` is supplied it takes precedence over an external label; omit it to preserve an external label. Empty or null values add no name. The existing Webapp booking caller still needs the separately proposed label change. A passing static or library test does not establish accessibility of that caller, production Welsh translations or consumer adoption.

### Terms display

`@hmcts/rpx-xui-core-lib/terms/display` provides the CommonLib terms display and its HTML and plain-text projection components, retaining their selectors and the `TCDocument` input. The HTML path translates before sanitizing; plain-text content is rendered as text. The component expects a non-null document: consumers should render it only after the document is available, as the existing Webapp wrapper does. The copied source and licence come from CommonLib commit `af4e0acd2334c99d09fe653aff5450ae4f76a6ae`.

The display uses the Core translation service. The currently published legacy and Core translation services are distinct injection tokens; switching providers requires an application-specific lifecycle and configuration review. Do not put the legacy CommonLib terms component and the Core display in the same Angular compilation scope: their matching selectors cause Angular's multiple-component error. A synthetic mixed-package control demonstrates this boundary, not application adoption.

The entry directly imports `@angular/platform-browser`. Angular framework, Material/CDK and RxJS peers are optional at the package level so consumers of the Node entry do not need to install the browser stack. A consumer importing a UI entry must provide those peers; the packed-package gate verifies a Node-only installation without them and builds the validation entry with Angular 20.3.35, Material/CDK 20.2.14 and RxJS 7.8.2. This is evidence for that tested cohort only, not broad version support or a real application cutover. The compatibility matrix also compares candidate peer diagnostics against each host's no-Core baseline so pre-existing warnings are not attributed to Core.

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

Select Node `24.22.2` using the asdf or nvm setup in [Develop locally](development.md#develop-locally) and confirm that `node --version` prints `v24.22.2`. Run the checked-in Yarn release from the repository root.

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


The `ui/find-person` entry contains the CommonLib component and service with request-local filtering for built-in mapping methods and immediate stale-search cancellation. Selecting a person cancels pending and active lookups. Default instances receive distinct input, hint and error IDs; caller-supplied idValue values must be unique. Consumer-owned focus links need an explicit stable idValue because generated defaults can change after component recreation. The accessible name falls back to English when a translation is unavailable or blank; while pending, the name includes the English translation-in-progress marker; the real Welsh phrase and screen-reader behaviour remain unverified. Multiple instances sharing one parent FormGroup still share a control and can issue duplicate lookups; replacing the parent group after initialization is unverified. Caseworker lookups capture the current user ID when the service creates the request, using uid when id is absent. Missing or unreadable user details and blank or non-string IDs clear the current-user exception to role filtering. Judicial and caseworker searches continue with their usual assigned-user exclusions. This deliberately tightens CommonLib behaviour. Overrides that read mutable public fields are not request-isolated. Remaining limitations are recorded in the local report. Hint and error DOM IDs are scoped to the component's effective ID; consumers must validate external references during cutover. The component retains the legacy selector and the service is a new public entry; real consumer identity, provider configuration and accessibility must be verified before adoption.

The `ui/find-task-name`, `ui/search-work-type` and `ui/find-work-type` entries expose separate migrated lookups. The standalone work-type search renders a translated visible label by default; callers that already render an external label can set `showLabel` to `false`, while `find-work-type` continues to use its configured label. The picker expects the nested task-type response used by the Webapp Pact, while the existing public `TaskService` model also permits flat records. When a picker encounters an incompatible response or malformed cached JSON, later searches for that service use an uncached, no-write request for the lifetime of that picker. This leaves shared cache entries and other consumers untouched, but can increase requests and a recreated picker can encounter the same incompatible cache again. Multiple default lookup IDs can still collide. The synthetic host and local package graphs do not establish real-consumer adoption, backend schema completeness or assistive-technology acceptance.

### Local Translation counterpart proof

`yarn test:all` builds its private `0.0.0-core-preview.0` counterpart from four vendored, hash-pinned facade files in `tests/fixtures/compatibility/translation-counterpart/`. The fixture records upstream revision `556370a00c517aeef0c5d3c328426978e1788323`; it does not download or validate a current Translation checkout. `CORE_TRANSLATION_COUNTERPART_SOURCE` does not select the aggregate package fixture. A green run therefore makes no claim about uncommitted or newer local Translation work.

The fixture's runtime and declaration files forward to Core, and the installed-package checks verify canonical class identity, source-file hashes and packed contents. Counterpart packaging uses the pinned Node installation's npm CLI; Git-backed packer tests remain separate checks. The native package report retains provenance and hashes for both counterpart and Core archives, which aggregate replay checks against the frozen profile. This is reproducible preview compatibility evidence, not a released Translation package or consumer acceptance. The legacy implementation and release build remain unchanged until accepted cutover.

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

There are three deliberate accessibility improvements over the legacy CommonLib rendering: an event-only Back action and action callbacks render as native buttons; route Back remains a link; and a blank navigation label falls back to the `Primary navigation` landmark key. The fallback improves Core's navigation; it does not fix Approve Org's app-owned navigation, which has its own empty `[label]` binding. The fallback goes through the translation pipe, but this repository does not own the production Welsh catalogue; Welsh coverage is represented only by the local test fixture and needs confirmation in the translation data before adoption. Approve Org's current master renders only its app-owned `app-hmcts-primary-navigation`. No current application master renders `xuilib-hmcts-primary-navigation`; adopting the Core navigation would be an explicit replacement, not an existing consumer's import change. Consumer adoption must coordinate the shell, selectors, imports, providers and release as a separate change. The active navigation item now uses `aria-current="page"` instead of CommonLib’s `true` value; this makes the current page explicit to assistive technology. Approve Org filters its app-owned navigation items by feature flag, so that filtering must remain in the application-owned shell during cutover.

### Rich-text editor migration coverage

The Core rich-text editor has Chromium journeys for text entry and ordered-list serialization, keyboard indentation and outdentation of nested list items, and sanitising pasted HTML before it reaches the form value. Initial and callback HTML keeps supported inline emphasis, alignment, indentation and ordered-list styles as safe markup before Angular delivers it to the editor. Browser coverage verifies unsafe callback markup cannot execute or persist, safe text remains editable, and the stored form value is sanitized. Typing and HTML or plain-text paste preserve legal citation brackets. On paste, explicit Markdown URL links become plain text labels and Word-specific date-range spacing still applies. The checks assert rendered editor state and the stored form payload. Word/Docmosis variants, complete source-library parity, application integration and assistive-technology review remain open.

### Case editor error-summary navigation

The separate editor error-message links use a route-relative Angular fragment. In consumer apps with `<base href="/">`, a raw `href="#fieldId"` can resolve to the application root instead of the current case route. The local Chromium journey starts from a nested route and checks that the error target, route and unsaved form value survive. Consumer-app routing and provider integration still need acceptance.

### Document required-file feedback and submission integrity

Core corrects an inherited document-field feedback issue: leaving an empty mandatory secure upload with Tab now shows `File required`, as the non-secure upload does. The legacy check incorrectly depended on an invalid hash control, although that control has no required validator. The three existing required document-reference validators still determine validity; the client hash control keeps its existing validation, and upload payloads and secure/non-secure response shapes are unchanged. Consumers that assert the absence of this error must update that expectation.

The native editor suite exercises actual document form registration, route/cache precedence, secure error recovery and upload teardown, together with hidden-field purging, wizard visibility overrides and rich-text validity/content retention. Run `node scripts/core-yarn.mjs build`, then `node scripts/core-yarn.mjs test:editor` for the source checks; After `test:package`, `test:editor:packed` runs the editor harness with the built archive installed. Public Core imports resolve to that archive, while internal mapper and component fixtures can still use copied source; a passing native case count is not independent installed-implementation proof for every owner. The package checks verify installed public APIs, runtime contracts and loading boundaries separately. `test:all` remains the complete local gate. These controlled local checks do not establish live document-service or application adoption acceptance.

### Case browser data and accessibility corrections

Core intentionally corrects these legacy failure paths:

- A missing preference cookie returns an empty string instead of throwing. Task context defaults an absent or empty language to `en`; an explicit `cy` remains Welsh. Cookie values keep embedded equals signs.
- A failed organisation lookup returns `[]` for that attempt and allows a later subscription to retry. Concurrent callers share the request. Successful results, including a genuine empty list, retain the configured cache lifetime; expiry also works with a synchronously cached HTTP response.
- Client-Context keeps the existing base64/numeric-entity wire format. New encodings escape ampersands before Unicode so literal entity text, semicolons and Unicode round-trip without truncation. Legacy numeric entities still decode; old ambiguous literal numeric entities cannot be distinguished retrospectively. Malformed stored context is logged without its payload and left untouched instead of interrupting event completion.
- Newly generated query messages omit the unsupported `isHmctsStaff` field, matching current Toolkit. Existing historical markers and their display remain intact. Core previously added the field to new staff queries only; response and followup messages already omitted it.
- Specific-access help uses the native disclosure state. Linked-case checkboxes have matching labels, and Remove is a keyboard-operable button that cannot submit the enclosing form.
- Flag labels preserve literal text such as `&copy;` and `<em>text</em>` instead of interpreting it as markup. The trusted label styling and Angular sanitizer remain. Each flag selector has its own native radio group and matching input/label IDs, so keyboard navigation uses one Tab stop without affecting another group. Generated radio IDs now include a per-instance prefix; consumer tests should use the associated label or accessible role rather than `#flag-selection-0`.

The local editor checks exercise the real components and service chains with controlled task, organisation and event responses. Application integration, live CCD acceptance and screen-reader review remain separate gates.

### Case event submission and return navigation

When a work-allocation task lookup fails before submission, the editor keeps the form values, displays the existing alert and enables Submit for a manual retry. Once CCD accepts the event, a subsequent task-completion failure confirms the saved event and displays the existing manual-completion warning. An optional event opened from an obsolete task link continues without a task. Automatic selection uses the signed-in user’s assigned task regardless of its position in the response.

Cancelling an event restores the previous query parameters and fragment, including when upgrading a legacy case-details path. Dismissing draft deletion enables the event button again. Query navigation and draft deletion release their own loading indicators when they finish. Normal event navigation continues to hand its indicator to the destination. A caller that passes `'caller'` to `deleteDraft` or `HttpService.delete` must release its own loading token. Callers that omit the argument retain the existing shared navigation cleanup on HTTP errors.

### Case viewer route resolution

The resolver reuses a cached case only when its ID matches the route. A matching child route keeps the current view without emitting another case notification. Returning to the matching root route announces it again. For a different ID, the resolver loads the requested case or draft and writes its ID, jurisdiction and case type to `caseInfo` after a successful load. Lookups that redirect on a 403 or 404 resolve to `null` and leave `caseInfo` untouched. A 401 still rejects the lookup.

In the full-access viewer, a callback-error notification updates the visible event-trigger button label to the warning continuation text. A Chromium journey exercises that change through the rendered viewer and event-trigger component; it does not establish consuming-application callback or service wiring.

### Toolkit search results

Run `yarn start` and open `http://localhost:4307/search-results` to select synthetic cases, sort columns locally and change pages. The delegated mode shows the sort and page events a host receives when it owns those operations.

Import `SearchResultModule` and `SearchResultComponent` from `@hmcts/rpx-xui-core-lib/case/search-results` for the `ccd-search-result` table used by Manage Case's list and search views. This entry exports the original `SearchService`, `RequestOptionsBuilder`, `SearchView`, result/column/item models and paging types. Existing host declarations can keep their `@ViewChild` sort reset, `sortHandler`, `changePage` and `selection` bindings. Use the host's Core `AbstractAppConfig`, `HttpService` and `LoadingService` from `case/notifier` when providing the search client and options builder. The classic GET, elastic POST and independent pagination request use the same request options.

Ordinary cells use the canonical Core read components, including nested complex and collection fields. Configure Core translation and `HttpClient` in the application injector. For Markdown label fields, configure `provideCoreMarkdown(...)` at that same provider boundary, as shown below. Toolkit’s mixed palette installed a default Markdown provider indirectly. The Core results entry uses the host’s configured Markdown service and HTTP interceptors. History, queries, linked cases and flags each load their own reader on demand. File view and payment keep separate entries. Supply the same configured services, route data and external feature modules required for those fields in their original Toolkit host. For example, Manage Case supplies `CaseFileViewService` in its cases module and configures payment, Media Viewer and NgRx in its existing app/module scopes. Hosts can reuse the canonical Core service classes from `case/read-fields`, `case/activity` and the corresponding advanced entries when migrating their providers. A lazy import defers the browser request. The Angular application build can still require the payment and Media Viewer peers to resolve the deferred modules.

Case selection now has translated checkbox names. Each result table owns its checkbox and caption IDs and has a separate pagination registration, and one Enter press on the sort link emits one consumer sort event. Use the checkbox's accessible name or the table-scoped `data-test="search-result-summary__text"` selector in user-interface tests. Pagination uses its existing translated `page` label. The Toolkit caption could count a draft twice and show a final row beyond the end of a local result set. The caption now reports the rows displayed on each local page, including each draft once. Server-paged results retain their separate draft count and use the number of rows returned for the current page. Nested read-only fields pass their optional form context directly to the label substitutor. This avoids Angular matching an unrelated edit-form directive on a results row. The writer still uses its original forms module. ComponentLauncher keeps Toolkit’s first-custom-argument rule, including its existing exception for a present display parameter that does not match `#ARGUMENT(...)`. Library and installed fixture evidence apply to synthetic hosts. Manage Case adoption remains a separate application change.

Toolkit master snapshot `64356ad3baa57f6dbb5b40bd946eda80317e2f8a` (v7.4.28) translates every search-result column heading regardless of field type. Core follows that behavior by passing each heading through `rpxTranslate`; the local Chromium browser contract checks translated Text, Number, Date, DateTime, Complex, Label and FixedList headings while retaining the original case value. This source revision was fetched from remote `master` on 2026-12-02. Consumer Welsh translation content still requires application verification.

Run `yarn test:browser search-results/search-results.spec.mjs` for the gallery journeys. The focused native checks run with `XUI_VITEST_RECEIPT=test-results/focused/search-results.json node scripts/core-yarn.mjs ng run editor-tests:vitest --watch=false --include="**/search-result*.spec.ts" --include="**/search-read*.spec.ts" --include="**/search-advanced-read.spec.ts"`. The package gate (`yarn build` followed by `yarn test:package`) installs the archive, compiles both Manage Case template shapes and checks cold requests, a history-only route, explicit vendor wiring, and the missing-payment-peer build outcome. Application cutover, live transport and the four-library compatibility gate require separate consumer evidence.

### Case creation intake

Run `yarn start` and open `http://localhost:4307/create-case-filters`. Family shows role and event eligibility, ordering and dependent-field resets; Tribunal shows the single-option defaults and the selected jurisdiction passed to Start. The gallery uses synthetic definitions from its local HTTP fixture and never creates a case.

Import `CreateCaseFiltersModule` and its selection contract from `@hmcts/rpx-xui-core-lib/case/create-case-filters`. The form retains the original `ccd-create-case-filters` selector and emits the jurisdiction, case-type and event IDs. `@hmcts/rpx-xui-core-lib/case/definitions` also exports the canonical `DefinitionsService` and `DefinitionsModule` for direct consumers. The module provides the service in its importing scope; it does not require one application-wide instance.

The migration also closes an inherited malformed-session edge case: missing, unparsable or non-array role data now fails closed, so no create event is eligible and Start stays disabled. Non-string entries in a role array are ignored; valid string roles retain the existing create-ACL check.

Configure the host's HTTP, translation, configuration and shared jurisdiction providers as shown in `apps/test-host/create-case-filters.ts`. Toolkit installed an HTTP client indirectly through its translation module; the Core intake uses the host's configured client. In a mixed Manage Case application, bind Core's `JurisdictionService` to the existing Toolkit instance so the retained wizard reads the jurisdiction and current case type announced by intake. Merely importing the two classes does not share their state. Application cutover, supported peers and registry release still need their own evidence.

Run `yarn test:browser create-case-filters/create-case-filters.spec.mjs` for the gallery or `XUI_VITEST_RECEIPT=test-results/focused/intake.json node scripts/core-yarn.mjs ng run editor-tests:vitest --watch=false --include="**/case-filter-intake.spec.ts"` for the component and service contracts. `yarn build` followed by `yarn test:package` checks the installed public entries, production Angular output and browser journeys from one candidate archive.

### Case Search filters

Run `yarn start` and open `http://localhost:4307/search-filters`. Choose Family, change DFJ Area, Local authority or the sample Alias, then Apply. The real filter writes the four saved-filter keys and displays its emitted selection; Reset clears both. Definitions and field metadata come from the loopback JSON fixture, without a CCD service or case writes.

Import `SearchFiltersModule` and `SearchFiltersWrapperComponent` from `@hmcts/rpx-xui-core-lib/case/editor-source`. The original wrapper, Apply/Reset payloads, compressed storage and conditional writer form are retained. This is the writer-bound entry: valid search metadata can select Collection and other editor writers. The module imports the writer palette and a stateless CaseFieldService, while inheriting application-owned case/profile/journey state. It no longer imports CaseEditorModule or creates that module’s private state in a lazy search injector. ProfileNotifier has a root fallback for standalone search hosts. The module exports only the search wrapper; the separate `case/search-results` entry supports selective readers.

Core result headings are unique per table. Bind `[resultsHeadingId]="results.headingId"` on the wrapper to the intended `<ccd-search-result #results>` instance. Omitting it retains the legacy heading lookup. The focus contract covers an already-rendered results table; it does not announce a later asynchronous response. Malformed or non-object saved jurisdiction, case-type or form-value data is logged and removed, so the filter falls back to current jurisdiction choices and empty form values instead of crashing during initialization or metadata loading.

Keep the host's HTTP, translation and shared state providers, as shown in `apps/test-host/search-filters.ts`. When mixing Core with Toolkit, explicitly bind matching stateful service tokens to the host's existing instances; identical class names do not share state. Metadata-selected Organisation writers also need the host's Core `OrganisationService` and `OrganisationConverter` bindings. The local tests prove Text, conditional Complex, FixedList, MultiSelectList and text Collection paths, not every possible CCD metadata shape or a real Manage Case search cutover.

Run `yarn test:browser search-filters/search-filters.spec.mjs` for the gallery and `XUI_VITEST_RECEIPT=test-results/focused/search-filters.json node scripts/core-yarn.mjs ng run editor-tests:vitest --watch=false --include="**/search-filters.spec.ts"` for the focused native contracts. The full `yarn test:all` also exercises these public imports against the physically installed archive through the packed editor suite.

The strict gallery uses exact-version, declaration-only Yarn patches for Media Viewer 4.2.50's `MomentDatePipe` overloads and datetime-picker 20.1.0's nullable date-filter callback. Their JavaScript is unchanged; `skipLibCheck` stays disabled. These root resolutions do not propagate to consuming applications. Remove each patch when its owning package publishes compatible declarations and the strict gallery, installed-package and consumer checks pass; unpatched strict consumers remain part of the open compatibility gate.

### Case-field label placeholders

Core keeps the original label if placeholder substitution exceeds 64,000,000 logical work units, 1,000,000 root own-field visits or 4,000,000 UTF-16 code units of intermediate text. A finite expansion can exceed a limit. In that case the whole original template is displayed, including unresolved placeholders. Each substitution call starts with a fresh budget. These counters describe the scanner's work on ordinary form data. They provide no universal timing or memory bound. Recovery during a language change on the same rendered field still needs a separate integration check.

### Case editor activity polling

Activity requests remain batched by case ID, while each rendered activity row now owns its own completion subject. Removing one row stops only the batch with no remaining rows; it cannot cancel another page's polling, and duplicate rows for one case remain independent. Completing, erroring or unsubscribing a row’s returned subject releases only that row’s ownership; another row keeps its shared batch alive. After a terminal polling error, newly subscribed rows can start a fresh batch. Existing errored rows require the consumer to resubscribe or remount; they do not recover automatically. Consumer-side activity rendering and polling load still need integration verification.
### Rich-text editor dependency compatibility

Core retains `ngx-editor` **19.0.0-beta.1** for its Angular 20 cohort. Version **19.1.1** declares `@angular/common`, `@angular/core`, `@angular/forms` and `@angular/platform-browser` peers at `>=22.0.0`, which does not match Core or the frozen Web App, Manage Organisations and Approve Org profiles at Angular 20.3.35. Approve Org's existing `19.1.1` selection with Angular 20 is recorded as an unresolved peer mismatch; it is not evidence that Core supports that combination. Revisit the editor upgrade after the host Angular cohort and package peer metadata agree, then rerun the packed compatibility matrix and rich-text browser journeys.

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

Core retains Toolkit's public `WorkAllocationService.completeAppropriateTask` method. It returns `true` when no matching task exists or the single matching task completes, returns `null` when Work Allocation is disabled, and rejects ambiguous searches or failed search/completion requests. Unlike the inherited fire-and-forget implementation, Core waits for the completion response before reporting success. Native tests exercise the actual public service and HTTP/error services against Angular's controlled HTTP backend, including those outcomes, URLs and bodies, authentication forwarding and manual-completion warnings. Controlled auth/session/alert ports do not establish real identity-provider, backend authorization or application rollout evidence.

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

The cancelled-task completion state now has a direct editor-unit contract and a Chromium Playwright journey for its guidance, task-return link, session-context removal and continuation result. The local host uses synthetic session storage; consuming-application provider wiring and cutover acceptance remain open. See the [legacy test disposition](../tests/legacy-test-dispositions.json).

The event-start empty-task fallback now uses the case resolved on the route to navigate to the no-tasks page. The Toolkit implementation indexed `tasks[0]` after an empty Work Allocation result and produced `undefined` jurisdiction and case-type segments, so the registered route could not match. Core preserves task-derived route identity when a task exists and covers the empty result with an editor unit contract and a Chromium journey through the rendered error page. This is a deliberate correction of an inherited failure; Toolkit-owner and consumer confirmation remain pending. See the [event-start disposition](../tests/legacy-test-dispositions.json).

The task resolver now has direct Core contracts for reading `eventId` and `caseId` from the route query, passing those values with the current case type and jurisdiction to Work Allocation, returning the response task list, and logging without a lookup when case context is missing. The multiple-tasks error page is covered for case identity, shared-spinner cleanup and the rendered alert, heading and return link in Chromium. The old Toolkit resolver test sets route `params` even though the resolver reads query parameters and does not assert the lookup arguments; the Core test exercises the actual route contract. These synthetic-host checks do not prove consuming-application route providers, Work Allocation wiring or screen-reader acceptance.

### Event submission recovery

Core now releases the task-preflight view when its decision arrives, so a rejected submission can show the existing answers again. A failed event POST retains client context and task-completion metadata for correction and retry. Once an event response has been accepted, that context is cleared even if subsequent task completion fails; the existing task-completion warning flow remains responsible for that outcome. This intentionally corrects Toolkit's unconditional error-path cleanup. Focused tests cover validation errors, callback warnings and transport failures followed by a successful retry, plus accepted-event/task-completion failure cleanup. Actual host-app navigation and acceptance still need consumer validation.

### Task outcome recovery

Reassigned-task panels now try the judicial lookup after a failed staff lookup and use the existing “another user” wording if neither lookup supplies a name. This corrects the inherited failure path that left the panel absent after a reference-data error. It does not change the task ownership checks performed when continuing. Cancelled and reassigned task summary links now prevent document navigation and focus their own problem heading. Rendered tests cover lookup errors and continuation; a Playwright keyboard journey verifies that the cancelled-task summary keeps the event URL and task context intact.

### Readonly collection rendering

Readonly collection tables now keep a converted field per rendered cell while its input contents are unchanged. This avoids destroying and recreating search-result readers on each change-detection pass. A bounded per-cell snapshot also detects nested in-place value changes, preserving the existing mutable CCD value contract. This adds a content comparison during checks; it is not a measured whole-application speed claim. The public `toCaseField` helper retains its conversion behavior.

### Workbasket Filters selective entry (in progress)

When composing filters with Core results, bind `[resultsHeadingId]="results.headingId"` and declare `#results` on the intended `ccd-search-result`. Both `rpx-workbasket-filters` and the `ccd-workbasket-filters` adapter forward this optional destination. Core results use unique heading IDs, so each filter instance needs its own target. Omitting the input retains the legacy fixed-ID lookup; it cannot identify a Core results table. The target must be rendered when Apply runs.

`@hmcts/rpx-xui-core-lib/case/workbasket-filters` provides the jurisdiction, case-type and state selection, query/default precedence, apply/reset events and storage ports. Import this entry directly; it does not require the case-editor entry. Hosts provide the filter data, storage, alert-preservation and jurisdiction-announcement ports, and project their own field renderer through `ng-template`. The Toolkit compatibility component keeps its `ccd-workbasket-filters` selector and supplies the existing conditional-show directive and field writer.

Angular 22 consumers can use `@hmcts/rpx-xui-core-lib/case/workbasket-filters-v22`. Its `rpx-workbasket-filters-v22` wrapper keeps the Core filter inputs and outputs and projects the paired Core-owned V22 date-time controls into the existing controller. Hosts still provide the workbasket ports and any dynamic field renderer. This is an additive Core selector, not an alias for Toolkit's `ccd-workbasket-filters` element.

Provide `WORKBASKET_INPUT_SOURCE`, `WORKBASKET_FILTER_STORAGE`, `WORKBASKET_ALERTS` and `WORKBASKET_JURISDICTION` in the host injector. The projected template receives `workbasketInputs`, `formGroup`, `selected` and an `apply(init)` callback. The Core module has no default providers, so applications keep control of their HTTP and browser-storage services.

The migration ignores late field responses after a newer selection, clears dynamic fields when the case type is removed and falls back to route values if saved query JSON is corrupt. A late successful response cannot populate old fields or mark a newer selection ready while that selection is still loading. Malformed saved field JSON keeps the field defaults, and values for fields removed from the current schema are ignored. Select controls retain Toolkit's responsive typography. Run `yarn test:editor`, `yarn test:editor:loading`, `yarn test:package` and `yarn test:browser --grep 'Workbasket filters'` to check the Core contracts, installed package graph and local Chromium journeys; these checks do not establish consumer adoption or release acceptance.

The Toolkit empty-options cases are also covered as a required Chromium journey: when a host supplies no case types, the dependent case-type, state and Apply controls are disabled; when a selected case type has no states, State remains disabled and applying the filter omits `case-state`. The host supplies the permitted options; this test does not implement or verify the consuming application's CRUD authorization policy.

The base Toolkit case-editor migration merged in PR [#73](https://github.com/hmcts/rpx-xui-core-lib/pull/73). The interpreter-language and flag-title pipes update when their input objects change; unit and rendered-host tests cover both behaviors. The field-control replacement logic also recalculates validity after inheriting validators. These are merged Core behaviors; they do not prove application adoption or release acceptance.

Case-flag lifecycle fixes preserve existing `partyFlags.details` while excluding the `FlagLauncher`, retain the original snapshot after failed submission and clear it on success. The required Chromium journey now exercises the real flag writer and wizard in a synthetic host, submits through `CaseEditComponent.submitForm()`, and checks preserved details, callback failure, identical retry and successful cleanup. It also exercises Welsh interpreter choices. These local source and installed-package checks do not establish a full application route/CYA journey, live backend callbacks or consumer provider acceptance.

The migrated editor uses the datetime-picker package's own toggle because its current picker does not satisfy the legacy Material toggle's Angular type contract. Package compilation and Chromium checks cover keyboard opening and date selection; consumer verification remains required.

The editor retains Toolkit's payment input values with narrow template type escapes where the payment package declares different types. In particular, changing `SERVICEREQUEST` from boolean `false` to the string `'false'` changes a truthiness-based branch. These types do not establish compatibility with each consumer's payment version or host integration.

Complex-field templates retain the Toolkit `formGroup` binding with a narrow type escape because the inherited input admits `AbstractControl` while Angular's directive declares `FormGroup`. Compilation does not validate arbitrary runtime controls; consumer input shapes and nested rendering still need integration checks.

PR [#104](https://github.com/hmcts/rpx-xui-core-lib/pull/104) added the selective `case/notifier` entry while preserving the editor re-export. Its graph checks exclude payment and Media Viewer from notifier-only imports. `test:editor`, `test:editor:loading` and `test:editor:packed` exercise browser behavior, package graphs and the packed build; real consumer adoption and peer compatibility remain separate gates. See [editor compatibility evidence](../tests/editor/DEPENDENCIES.md).

The aggregate feature matrix requires every registered editor Playwright journey as well as the Vitest browser scenarios, with separately bound native reports. `test-results/editor/features.html` describes Vitest browser scenarios only; driver results are in `driver.json` and `driver-junit.xml`. These show required test outcomes, not a code-coverage percentage or complete consumer acceptance.

The full local suite now runs the editor source, selective-loading and packed checks before its existing contract gate. Editor feature results are written to `test-results/editor/features.html` and `test-results/editor-packed/features.html`. The source-based editor contracts also appear in the aggregate feature evidence matrix when the complete evidence run succeeds; the packed check remains a separate full-suite gate. A full-suite pass also requires every earlier gate, including lint, to pass.

The case editor's conditional-show parser is generated from its checked-in Peggy grammar. After editing the grammar, run `yarn generate:condition-parser`; `yarn test:editor` verifies that the generated file matches it.

The case-flag display pipe follows the [Toolkit async contract fix](https://github.com/hmcts/ccd-case-ui-toolkit/pull/2360). It releases the previous subscription when the input is cleared or the requested field is absent. When a different field's translation emits synchronously, its value or language fallback now appears on the first evaluation.

The specific-access outcome pages have Chromium contracts for both rejection and success: rejection retains the case-specific return link and My Tasks destination, while success displays the requested case reference and links to My access. These exercise the real Core templates with synthetic route data and a pass-through translation pipe; they do not verify consuming-application routing, identity services or production translations. See the [access outcome disposition](../tests/legacy-test-dispositions.json).

The case-file reader's Chromium contracts verify that download keeps the selected document's filename and bytes, printing waits for the popup document to load, and the move dialog renders destination folders and submits the selected category with the case version and document path. Opening the dialog forces its component view to render in Core's zoneless host before it reads the selected document's category path. Toolkit called `print()` immediately after opening the URL; Core waits for the load event so the browser does not print the initial blank popup. The print test routes a local HTML fixture to the synthetic document URL, so it verifies popup navigation and print invocation, not PDF rendering, live document-service behavior or consumer adoption. The move journey records the service boundary but does not verify a live document-service response or refreshed production data. See the [case-file action disposition](../tests/legacy-test-dispositions.json).

The editor preserves the Toolkit's broad public `FormGroup` types. Its submit template uses Angular type escapes for the existing assumption that the `data` control is a form group; those escapes do not validate arbitrary host-provided controls at runtime.

Core's callback-errors component unsubscribes its own error stream when it is destroyed; the Toolkit component left that subscription active. Events emitted after destruction therefore no longer update the old component.

The inherited linked-case `getSelectedCCDTypeCaseReason()` declaration says `LinkReason[]`, but its runtime CCD entries wrap each reason as `{ value: reason }`. Core preserves both the existing declaration and runtime shape; callers should not rely on the declaration as proof of the payload shape. A future type correction requires consumer review.

For case lookup errors other than 401 and 403, Core emits the user-facing alert `Unable to load case details. Please try again.` Toolkit passed the error message as a string to an alert API expecting an object, which produced an undefined alert message in the local reproduction. This is an intentional behaviour change; the original error is retained on the error path, and consumer review and translation checks are still required.

Core error alerts follow updates from the active translation stream, and cancel that stream when the alert is replaced or cleared. Toolkit emitted only the translation available at the initial call. This intentional change is locally tested for delayed and stale responses; consumer review and real Welsh rendering remain outstanding. Warning and success alert translation behaviour remains unchanged.

Event-trigger, case-history, print and event-completion error paths use the alert service's object-shaped API, correcting the inherited empty-alert behavior. Real consumer error-handling parity remains unverified. A newer warning or success now cancels an earlier pending error translation so the earlier error cannot overwrite it.

The document tree now treats an absent `children` array as an empty list when flattening a node. Toolkit threw for that case; nested traversal order is unchanged. This behavior change is covered locally and requires consumer review.

The document field cancels its pending request when a replacement file is selected, before the new file is validated or uploaded. A slow earlier response can no longer overwrite the latest accepted file or restore a file after an invalid replacement. Upload state is tracked per document field. Its Cancel button is enabled only while that field owns a pending upload, and the click handler checks ownership again. An idle field cannot clear an accepted document while a different field uploads. This corrects inherited button behavior; the public global upload query, direct `cancelUpload()` method and the guard’s explicit shared-state navigation override retain their existing contracts. These paths have unit and Chromium coverage with controlled, out-of-order responses. The checks prove client-side field state only. They do not establish server-side cleanup if an upload completed before cancellation. See the [paired native Cancel screenshots](../docs/validation/document-cancel.md) for the old and corrected button states.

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

The current-package rehearsal was rerun on 2026-12-03 against Core commit `da8cba69cb8fa46804232237af9f7181d37df8cf` (Node 24.22.2; package SHA-256 `619a17a4d0496b60a58bc1969f8dc0d662710add13df03413a13dab99f5faf6a`). All five host package installs exited zero, but the strict matrix remains blocked by peer diagnostics and failed Translation identity probes in Core, Web App, Manage Organisations and Approve Org; the standalone MC API has no identity probe. Yarn's peer explanation confirms Approve Org's real cohort conflict: Core adds an Angular Router `^20.3.27` request while `@ngrx/router-store` 21.1.1 requires `^21.0.0`, and Core requests `ngx-editor` 19.0.0-beta.1 while Approve Org locks 19.1.1, whose Angular peers require version 22 or later. Do not widen Core's peer ranges to hide these conflicts. The same 14 support and identity decisions remain unresolved, so P5 is not accepted and the dependent P6/P7 bulk waves remain gated. This rehearsal is package-graph evidence, not a real application build, release or adoption check.

This candidate aligns Core's optional Media Viewer peer to `4.2.50`, matching current Toolkit, Webapp and Manage Organisations masters. Registry metadata for `4.2.50` no longer lists `mutable-div`, but it requires Translation `1.2.18`, while CommonLib, Toolkit, Webapp, Manage Organisations and Approve Org require `1.2.19`. The `4.2.48` and `4.2.49` package records are historical. None of these manifests or metadata establish real document-viewing, annotation or application acceptance. Media Viewer remains outside Core; resolve the Translation cohort and validate the packed package graph before consumer adoption. The legacy Translation class-identity requirement remains a separate cutover gate.

The editor tests include a real rendered case-flag writer journey through location, type, comments and the CYA transition, followed by production submission-method failure and retry checks. It asserts persisted details immediately after type selection and verifies the initial snapshot survives failure and is absent after success. The pre-fix selector fails this browser check by removing the persisted detail. Refdata, translation, callback transport and unrelated service dependencies are synthetic; the external Viewer module is excluded from this flag-only host. This does not prove the routed CYA template, live application API or application provider wiring. Run `node scripts/core-yarn.mjs test:editor` and `node scripts/core-yarn.mjs test:editor:packed` locally on Node 24.22.2.

The case-flag interpreter step requires an option from the Reference Data list before continuing in search mode. Typing the exact language name still requires selecting the option. Manual entry remains available through its checkbox. The selected label follows the page language. When the preferred label is missing, the flag stores the available Reference Data label in its own language field and keeps the option key. Keyboard users can activate the error-summary links to focus either input without leaving the page. These are intentional changes from Toolkit. Local Chromium coverage uses synthetic Reference Data and translation. The new selection error still needs verification against the live Welsh catalogue.

Manage Org's CommonLib `Pagination` model is available as a type-only export from `@hmcts/rpx-xui-core-lib/ui/pagination`. Its required numeric fields remain `itemsPerPage`, `currentPage` and `totalItems`. Packed declaration checks exercise the actual user-table shape and reject missing fields or a string page index. A local `commonlib` aggregate entry candidate now exposes `ExuiCommonLibModule`; its consumer template and provider compatibility still needs real AO/MO builds and focused runtime checks.

### Remaining GOV.UK controls (local migration candidate)

Focused entries `ui/gov-radio`, `ui/gov-radios`, `ui/gov-checkboxes`, `ui/gov-checkbox`, `ui/gov-textarea` and `ui/gov-file-upload` preserve CommonLib selectors and input contracts. `ui/gov-checkbox` is independently importable for Manage Org permission forms; `ui/invitation` reexports the same checkbox class and module so existing invitation imports keep their identity. The shared wrapper, fieldset and host-removal directive live in `ui/form-group`; invitation and `ui/gov-date` forward the same fieldset class, so importing both entries does not register competing fieldsets. `ui/form-label` owns the single label class and `ui/gov-input` reexports it. Standalone form-label text stays raw by default except page headings; GOV.UK input and control templates explicitly request translated labels. **Intentional compatibility change:** consumers that render `xuilib-gov-label` directly from `ui/gov-input` must add `[translateLabel]="true"` to preserve the old always-translated label text. This opt-in keeps one class and selector across entries; it requires consumer review during cutover. The textarea intentionally fixes CommonLib's hardcoded `more-detail-hint` ID: hints now use each configured control ID and render only when present. This corrects missing described-by targets and duplicate hint IDs when several textareas appear together. Consumer markup/CSS and assistive-technology acceptance remain required. These entries are being validated locally and are not yet a completed consumer cutover.

The new textarea, file-upload and checkbox controls also explicitly expose `aria-invalid` from the parent error state and omit error description IDs when no error messages render. CommonLib showed an error class without the invalid attribute and could reference a missing error node. These are intentional accessibility corrections; the controls still use parent-owned error state rather than introducing new validators or changing submitted values.

Run the focused native controls checks with `node --test tests/form-primitives/*.test.mjs` after a build. After building, run `node scripts/core-yarn.mjs test:package` on Node 24.22.2 for the packed controls, invitation and CommonLib primitives browser journeys. The browser workspace uses the package gate’s installed consumer files, with existing repository tooling and external fixture packages linked where needed. The recorded archive digest must match the package gate’s digest, and the check rejects missing, skipped or flaky journeys.

### CommonLib HMCTS shell: main wrapper and primary navigation

The CommonLib `xuilib-hmcts-main-wrapper` and `xuilib-hmcts-primary-navigation` components are exposed as separate `ui/hmcts-main-wrapper` and `ui/hmcts-primary-navigation` entries. Their source is CommonLib commit `f8566da8a53bff16177deeef824a0642a631285c`; both retain their original Crown Copyright licence. The wrapper depends only on Core's error summary, banner and translation entries; primary navigation depends on translation. Approve Org is a confirmed consumer of the main wrapper. No current consumer master renders the CommonLib primary-navigation component; local uncommitted application experiments are not adoption evidence. Neither Core entry imports the CommonLib aggregate module.

The public inputs, selectors, translated text, projected content, summary-error `isFromValid` spelling, and `backEvent` output are retained. The legacy `any` error-message type remains under a narrow lint exception. CommonLib declares action callbacks as returning `{}`, while Manage Org's current wrapper uses `void`; Core exposes `void` because the wrapper ignores callback results. This intentionally widens which consumer callbacks type-check, but changes the exported return type, so the package contract compiles both shapes and consumer builds must still be checked before adoption. Two keyboard-access issues are corrected: event-only Back navigation now renders a real button, and wrapper action callbacks render real buttons instead of anchors without `href`. With `backLink` set, Back remains a router link and still emits `backEvent`. An empty or absent primary-navigation label uses the translated `Primary navigation` fallback, avoiding an empty `aria-label` and preserving an accessible name. The navigation Sass uses the public GOV.UK base module because the legacy `objects/width-container` path no longer exports its mixins in the current GOV.UK version. These intentional compatibility or build adjustments are documented for consumer review. Browser contracts cover route and event paths, validation/banner/action content, signed-in visibility, navigation state, keyboard operation and accessibility; package contracts check public declarations and isolate both entry graphs. Local synthetic-host evidence does not replace Approve Org's adoption and end-to-end acceptance.


### Query qualification

Run `yarn start` and open `http://localhost:4307/query-qualification` to try the required option, return to a saved selection and switch a Markdown detail to Welsh. Use `QueryQualificationModule` from `@hmcts/rpx-xui-core-lib/case/query-qualification` with the host HTTP, router, Markdown and Core translation providers. The gallery uses synthetic questions, including one with English-only guidance.

After `yarn build`, `yarn test:package` installs the archive in a separate Angular host and checks those two journeys against its production build. Its dependencies omit the editor, media viewer, payment component and NgRx. The package receipt records the gallery source, archive and resolved lockfile hashes.

### Query writer journeys

The local `/query-writer?mode=raise|respond|followup` gallery renders the public Toolkit writer components with fictional case data and Core translation providers. Its required Chromium contracts cover trimmed raise payloads and user identity, the 200-character subject boundary and truncation, max-length error recovery, preserving a query while appending a closed response, an external follow-up without the close control, required-field recovery, and rejection of an empty response. These complement the existing query-details read journey and editor component contracts.

Run the focused slice with `QUERY_DETAILS_OUTPUT_DIR=/private/tmp/core-query-writer yarn playwright test -c tests/browser/query-details/focused.config.mjs`; it builds the package and test host before Chromium starts. Traces are retained for failures. This local host does not contact CCD or prove application routing, server-side authorization, persistence, or production-language content; consumer acceptance remains outstanding.

Core clears `QueryManagementService.fieldId` to an empty string when collection selection fails; the pinned Toolkit source test expects `undefined`. Clearing stale state prevents a previous case's field from being reused, and payload generation still throws and routes to service-down. This representation difference needs consumer-owner acceptance before cutover.

### Source compatibility and local verification

Core keeps feature imports separate. Consolidating the repositories does not require an application to import the whole library. Use the entry that owns the required contract; matching class names do not always mean matching APIs.

| Previous contract | Core entry and migration note |
| --- | --- |
| Toolkit writer, workflow and shared services | `case/editor-source`; smaller existing feature entries remain available. |
| Toolkit test builders and mocks, including `createCaseEventTrigger` | `case/testing`; keep this entry out of application production imports. |
| Toolkit `AddressModel`, `AddressOption`, `WriteAddressFieldComponent`, `LoadingSpinnerModule` and `WorkbasketInput` | Use the Toolkit-compatible editor owner. CommonLib and standalone entries contain distinct contracts with some of the same names. Legacy `WorkbasketInput` wraps `workbasketInputs`; the standalone interface describes one item. |
| CommonLib `GovUiService` | `ui/form-group`; retains its empty public constructor and root injection identity. |
| CommonLib aggregate module | Local candidate `commonlib` entry exports `ExuiCommonLibModule` and composes existing Core feature modules. Consumers still need to rewrite direct CommonLib symbols to their owning Core public entries. |
| Node `Strategy` protected extensions | The legacy redaction marker and JSON replacer remain available to subclasses. Default Core diagnostics still avoid option, profile and error payloads. The compatibility helper does not guarantee that arbitrary caller-added logs are safe. |

#### CommonLib aggregate module candidate

Core master `aa27d95a` has a local, unpushed secondary entry candidate at `@hmcts/rpx-xui-core-lib/commonlib`. It exports `ExuiCommonLibModule` and composes Core's current feature modules while preserving the source CommonLib aggregate's forms, router, Material, pagination, Translation child-module and window-provider wiring. The exact source aggregate is CommonLib master `6451c0a`; its class has no `forRoot` or `forChild` methods despite the older README examples.

The package build, bundler-mode type resolution and local entry-graph probe pass on this candidate. The graph excludes Media Viewer, payment and Node server code. This proves the packaging entry only: direct CommonLib symbols still need owning Core entry rewrites, and the aggregate does not establish component behavior parity or app-level compile/runtime acceptance. Node16 strict declaration resolution currently surfaces the existing `ngx-pagination@6.0.3` declaration interop error; the target A22 consumer build uses bundler resolution. The legacy `COMMON_COMPONENTS` and `GOV_UI_COMPONENTS` metadata arrays are exported from this entry in source order as compatibility values. Their component and module classes remain owned by the Core leaf modules; do not use these lists as `NgModule.declarations` or redeclare those classes. No claim is made that this aggregate alone replaces CommonLib's full public API.

One public DI-scope divergence remains owner-gated: pinned CommonLib provides `CaseSharingStateService` at root, while Core keeps component-scoped providers on both ShareCase components so simultaneous forms cannot overwrite each other's state. Removing those providers reproduced the source singleton identity in a focused assertion but failed the rendered simultaneous-forms contract; the component-scoped providers remain. Current AO/MO/MC scans found no direct injection of this service, but that does not prove all consumers avoid it. Keep the divergence explicit until the source owner accepts it or a scoped API preserves both identity and isolated workflows; this aggregate is not yet a complete drop-in replacement.

The same packed archive SHA-256 `687817e47ac5e4f8966ce43a279da467cc95a463843154963d1beb2698d09c74` was tried in isolated A22 consumer worktrees. The earlier MO canary passed `corepack yarn build`, focused Angular specs (73 passed, 1 skipped) and 18/18 focused Node tests. A later MO slice replaces the Cases feature's Toolkit `CaseListModule` and CommonLib aggregate import with Core's `ui/case-list`, `case/share-case`, and `ui/page-wrapper` modules; its production build passes, and the focused Cases browser run passed 184 tests, skipped 5, failed 0 (189 selected). It leaves no direct runtime imports or dependency references for Toolkit, CommonLib, Translation, or Node in `package.json`, `src`, `api`, or Playwright paths, but the full app suite and AAT have not run; CCPay and Media Viewer peer warnings remain. AO's candidate (base `7f66f28358a2ee850d7c34ff050ed41f1ba7e15`, tracked-diff SHA-256 `e31ac1924716cce22374931388bf7eea6cf2c225e5fa7ecbac0dd663f8b85440`) passed `yarn build:prod` and `yarn lint`, with no remaining CommonLib or Translation imports/dependencies in the scanned runtime/config paths. Its focused batch was 46/47; an exact base-versus-candidate comparison showed the same `AppRoutes > should navigate to sitemap path` NG0302 async-pipe failure on both revisions because `SitemapComponent` is not declared in the test module. This is a fixture defect present on the base and not caused by the Core cutover. These are isolated canaries, not CI, deployed behavior, release or adoption evidence. AO's build still reports CommonJS/deprecated-builder/polyfills warnings. No consumer PR has been changed or pushed.

For an Angular 22 migration trial, replace the module import with `ExuiCommonLibModule` from `@hmcts/rpx-xui-core-lib/commonlib`, then migrate other direct CommonLib symbols to their Core public entries. Confirm templates, providers, Translation identity, peer versions and user journeys in the consuming branch; the aggregate alone is not an adoption gate.

Workbasket filtering has an intentional API split. The `case/workbasket-filters` controller exposes programmatic filtering, selection, form state and `PARAM_*` constants through `rpx-workbasket-filters`, with explicit service ports and a projected field renderer. The `case/editor-source` adapter retains `ccd-workbasket-filters`, `jurisdictions`, `defaults`, `onApply`, `onReset`, the converted `caseFields` cache and `getCaseFields`. Callers using one legacy component for both roles must adapt imports, template projection and provider bindings. This is not a drop-in single-class replacement.

Use Node 24.22.2 and the repository's pinned Yarn. Run `yarn build`, `yarn lint`, `yarn test:node:server` and `yarn test:editor` for focused feedback; run `yarn test:all` for the complete local acceptance workflow before pushing. `yarn test:package` installs the built archive and checks public declarations and selective loading. `yarn test:editor:packed` then replays editor contracts against that installed package. The Toolkit public-contract check compiles all 513 names in the recorded Toolkit API inventory under strict Node and bundler resolution; it checks import ownership, test-helper identity and production/test graph separation. API counts do not establish complete behavioural coverage or application adoption.

### Markdown provider migration and instance isolation

When rendering Core Markdown fields, replace `provideMarkdown(config)` or the providers from `MarkdownModule.forRoot(config)` with:

```ts
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
// At the original application or feature provider boundary:
providers: [provideCoreMarkdown(config)]
```

Keep a plain `MarkdownModule` import where the host also uses ngx declarations. `FieldReadModule` stays provider-free. The helper supplies one original SDK service and records its sanitizer and extensions at the injector that owns it. Child token overrides cannot silently replace an inherited service's policy. An unregistered stock service now throws during component initialization, before rendering content; this is an explicit migration prerequisite. A custom `parse` override remains authoritative, including its existing responsibility for sanitization.

Each stock render uses its own Marked parser, so sibling fields and later content changes no longer overwrite one another's link policy. Core does not change the global parser. Standard parser contexts are isolated; opaque caller subclasses retain their own state. Existing service identity, configured renderer/options, reloads and highlighting remain supported.

On a current parse or sanitizer failure, Core clears stale content and forwards the original error to Angular's `ErrorHandler`. A highlighting failure keeps the newly rendered sanitized HTML while reporting the error. Obsolete asynchronous results and writes after destruction are ignored. This does not cancel caller promises or establish SSR support.

### Search filter restoration

A saved jurisdiction is restored only if it exists in the current jurisdiction list. An unavailable saved choice stays in storage but does not dereference missing metadata; the existing sole-current-jurisdiction default still applies. With zero or several current jurisdictions, the user can make a valid current selection. Core also corrects the wrapper's misspelled event binding so `onJurisdiction` reaches its consumer. Native and browser regressions cover these intentional corrections.

### Plain-text www autolink validation

Core requires literal dots in `www` autolinks. Toolkit treated any character as a separator, which incorrectly rejected text such as `<wwwxexample.com>` and caused excessive backtracking on long unfinished values. Core accepts those non-link lookalikes as plain text, continues to reject genuine `<www.example.com>` Markdown autolinks, and handles unfinished values without the overlapping label partitions. Existing values are not rewritten. The editor contract checks both separators before its long-input case so reverting the expression fails without freezing the test browser.

### Case Search criteria and saved preferences

Core no longer writes or restores `search-form-group-value`. That key has no verified user owner and can contain names, case references or other entered criteria. Core attempts to remove only that legacy key when the filter component initializes, including when no jurisdiction is available. If removal is denied, it emits a fixed warning without the criteria or error details and continues to ignore the key. The old value can remain on disk in that case; no successful deletion is claimed. Existing jurisdiction storage errors keep their previous behavior.

This intentionally removes automatic restoration of entered search criteria after reload or component recreation. Current form values and Apply payloads still work, including nested fields, lists and collections. Saved jurisdiction/case-type choices, metadata field IDs, definition-provided defaults, unrelated preferences and Reset retain their contracts. Core also ignores values another legacy writer places in this key after initialization. It does not control that writer or establish every application's logout behavior. Actual consumer logout and mixed-version integration need separate verification; an owner-scoped saved-criteria feature would require real identity and lifecycle wiring.

The local `search-filters` gallery has reload, initial legacy-state and unrelated-preference checks. Native component tests cover malformed legacy data, default values, empty jurisdiction lists and denied deletion. The complete `test:all` developer gate exercises these alongside the other supported local flows.

### Case-flag snapshots and English descriptions

Core hydrates formatted values into independent mutable values, including inputs whose root or nested objects already share references. Unrelated raw root keys remain. Switching from an edited flag to another flag can therefore restore abandoned changes from an unchanged formatted baseline. This prevents new snapshot aliasing; it cannot reconstruct an original baseline already overwritten before hydration.

When translation is unchecked, Core discards the unsubmitted translation-step form controls and retains the English Other-description source value. Re-entering the translation step and editing only Welsh therefore keeps the original English description. This corrects Toolkit behavior. Current Welsh checkbox clearing remains unchanged; whether existing saved Welsh translations should be deleted is an unresolved product-policy question, not a new decision made by this migration. Native production-sequence tests cover hydration, abandoned edits, sibling selection and translation-form re-entry; they do not replace real consumer acceptance.

### Saved judicial identities and summary focus

Core preserves a successfully resolved saved JudicialUser identity when the user focuses and leaves the field or dismisses its autocomplete. Toolkit cleared that identity because hydration did not mark it as a selected search result. Core now distinguishes resolved identity objects from unselected search strings; clearing the input or typing a replacement without selecting still removes stale `idamId`/`personalCode` from the submission. Missing service metadata and failed identity hydration now enter the same recoverable lookup-error path; they no longer dereference an absent first service entry. Native real-control and Chromium gallery checks cover the saved-value and replacement paths; actual consumer integration remains separate.

The CommonLib-derived HMCTS error summary now uses native fragment anchors with its existing focus handler and prevents default navigation. Activating a valid target by mouse or Enter retains the route, query parameters, existing fragment, history length and unsaved values. Missing targets remain text. This corrects Core's enabled empty-array RouterLink, which changed the URL and dropped query parameters; CommonLib's empty binding disabled RouterLink. Links gain a real keyboard-accessible destination without routing. The real local Angular Router gallery proves this component contract; no specific production consumer query dependency or assistive-technology acceptance is claimed. The separate editor error-message component is outside this correction.

### Lookup and feature-state verification boundaries

The hearing-lookups gallery has explicit synthetic parent validators and reset actions. Its judge validation reproduces the current Web App `updateValueAndValidity()` mechanism; the analogous venue check proves a generic host contract. The inspected Web App venue validator uses `setErrors()` and is not claimed to reproduce that value-change event. Direct checks also cover FormArray values, immediate validation, queued and active cancellation, same-label/different-ID changes, empty searches and teardown. Actual consuming-app routes and assistive-technology acceptance remain separate. Clearing a selected identity still follows the existing search debounce; this repair does not redesign immediate-submit payload semantics. Programmatic equal-value `setValue()` while dirty is indistinguishable from validation in this API; use `reset()` to explicitly clear a query.

LaunchDarkly checks use the installed SDK contract with a controlled client, including initial/pending/ready identical contexts, changed attributes, failed retry and stale completions. They do not contact a live flag service or establish production flicker frequency. The service compares all effective context attributes, not only a user key, and keeps safe defaults during real identity changes.

The PageValidation service suite adds six missing original Toolkit scenarios using the real field service, models and forms. Paired valid/invalid user-control states verify that the legacy JudicialUser/StaffUser suffixes resolve the intended control. A deliberate wrong-suffix fault failed the three user-control checks; the production service was restored unchanged. The FormValueService inventory already contains all 66 original named outcomes plus three Core cases, so this batch avoids duplicating that suite. These are capability-level mappings, not a claim of complete Toolkit parity.

### HTTP error status compatibility

Core uses the shared notifier HTTP error service for both public notifier and editor callers. A structured JSON error keeps the status supplied by its body, with the existing 403/429 special handling. Non-JSON, headerless, missing-status JSON and network status-zero responses retain Toolkit's default 500 error model. A plain nonzero status remains supported. Restoring this precedence prevents an opaque 401 from unexpectedly triggering sign-in; an explicit structured 401 still triggers the existing sign-in flow. Missing content-type headers are handled safely rather than reproducing the upstream null-header exception. Local neighbouring-flow fixtures now state their intended JSON/body status explicitly; this does not establish a live backend or application cutover.

### LaunchDarkly subclass compatibility

The SDK factory injection token remains available for Angular configuration and controlled tests. The constructor also retains a default SDK factory so existing Webapp subclasses can continue to call `super()` without an argument. The installed-package consumer fixture compiles that existing extension shape. This preserves construction compatibility; production initialization and provider acceptance remain separate checks.

### Node startup, ingress and outbound requests

Core registers middleware once. Requests await the current authentication initialization attempt. A failed transient OIDC discovery can retry after a one-second cooldown, with concurrent requests sharing the attempt. Static configuration and client-construction failures stay closed until corrected. Superseded discovery and S2S lease results cannot replace a newer configuration. This does not wire application health endpoints or establish deployed readiness behaviour.

The consuming application owns Express `trust proxy`. Core no longer changes it during middleware setup or callback URL derivation. Configure trusted ingress hops or networks before mounting Core, using the real ingress topology; blanket trust is not a replacement for that configuration.

Prefer CSRF headers. Body `_csrf` requires a body parser mounted before Core authentication; Webapp currently mounts authentication first. Issuing a session-bound token for an anonymous form necessarily creates session state even with `saveUninitialized: false`. Serve genuinely public static assets before session/auth to avoid unnecessary work, and retain CSRF protection for protected pages, mutations and anonymous forms. Core adds no file-extension or anonymous-user bypass.

The Core Axios instance now has a 15,000 ms default deadline, which a request may override. Its JSON headers belong to that instance; importing Core no longer changes the host's Axios defaults. S2S cache misses share one pending lease per configured instance, release failures for retry and renew cached tokens 60 seconds before expiry. **Intentional compatibility deviation:** an empty lease response calls `next(error)` and follows the host's Express error path; Node Lib returned without calling `next()`, leaving the request pending. Core prevents the protected route from running. Consumers should verify their expected error status and logging. This is process-local coalescing, not a distributed lock. OIDC requests share only currently pending provider checks and refresh grants for the same configured client, store, session and credential generation. Settled introspection results are never cached. Before submitting a refresh, Core re-reads the stored session; a removed profile, missing roles or changed recorded owner makes this request unauthenticated without deleting or overwriting the store. The stored profile must meet the same roles-presence condition used by the login verifier.

If a different request has already saved newer credentials, Core adopts them only for the same stable tagged `uid`, `id` or `sub`, after fresh provider validation. Legacy roles-only profiles can refresh an unchanged stored credential generation; they cannot adopt changed credentials without a stable owner identifier. This is an intentional fail-closed compatibility boundary for custom profiles. Invalid provider activity/expiry values are rejected; store or provider outages retain the host error path. The request-local profile is not replaced.

These checks prevent the demonstrated delayed-request race once newer credentials have been saved. They do not provide atomic compare-and-swap or fence late whole-session saves across processes. Actual IdAM refresh rotation policy and a revision-fenced shared-store contract remain release acceptance work; a Redis lease alone is insufficient. No cross-pod guarantee is claimed.

### Translation state, cache and language preference

Bare `RpxTranslationModule` and `forChild()` now inherit the host's HTTP client. `forRoot()` retains the default HTTP provisioning for existing applications. A lazy feature no longer creates a separate client that silently loses root functional interceptors. Hosts with custom root HTTP configuration must retain their explicit provider ordering and verify their interceptors during cutover.

Translation observers now live only while callers subscribe. The pipe keeps the same stream for equivalent arguments, detects changes to replacement values and releases the stream when its input becomes blank. Non-translatable values avoid an IndexedDB observer. Empty replacement maps preserve the whole phrase, empty phrases emit an empty string, and placeholder keys and replacement text are handled literally. HTTP failures cache their source-text fallback by default, matching Toolkit, while English remains selected if the response arrives after the user switches back. Set `cacheFailureFallback: false` to leave the failed phrase uncached and allow retry. Malformed-response fallbacks remain uncached. There is no background polling. Invalid or nonpositive cache validity does not write immediately expired rows.

`await translationService.clearCache()` is the logout/session-change boundary. It cancels queued and active translation requests, completes old translation streams and clears IndexedDB before resolving. A stale response cannot repopulate the cleared cache. Dispose the old case views and await this call before starting a new user session. Storage errors reject the promise; callers must not report that local data was cleared when that operation failed. New subscriptions remain usable afterward. Database open also removes expired rows and rows with an invalid expiry, even if their phrases are never requested again.

Translatable replacement values retain their existing HTTP/cache semantics. Pass private names, references and other case values through the explicit `literals` argument so those values bypass translation and storage. Cache cleanup does not make sending private values as translatable labels safe. Application logout wiring and a shared-browser acceptance test remain required at consumer cutover.

The preferred-language cookie now uses `Path=/`, a one-year maximum age and `SameSite=Strict`; HTTPS adds `Secure`, while local HTTP development remains usable. A matching root cookie takes precedence over an older deeper-path cookie. This changes the legacy session-only, path-scoped preference deliberately.

### Query response recovery

A saved query response and work-allocation task completion are separate outcomes. Once CCD accepts the response, a failed task completion is shown as a task-specific failure; retry targets the task rather than posting the response again. The recovery state belongs to the mounted component and is not a cross-reload idempotency guarantee. The English fallback phrases are `The response was saved, but the task could not be completed.` and `Retry task completion`; production Welsh content requires the normal translation and language-owner acceptance.

### Multi-select condition evaluation

Core compares multi-select values without reordering the caller’s array. Toolkit sorted that live array while evaluating show conditions, so simply displaying a conditional field could change later submission/display order. Core sorts a copy; equality and contains comparisons retain their existing code-unit ordering. Consumers must not rely on a condition evaluation to sort form data.

The validation diagnostic’s nested role form proves the public checkbox validator against a synthetic parent FormGroup. Its hand-written error markup is host evidence, not invitation-component or Approve Org acceptance. The separate invitation gallery renders Core’s real invitation and permission components, including their error descriptions; actual Approve Org adoption remains a consumer gate.

Core’s Material, CDK and Moment Adapter peer ranges permit `20.2.x` patches from `20.2.14` (`~20.2.14`); Core’s development and frozen consumer fixtures still test exactly `20.2.14`. This avoids forcing a Core republish solely to admit a host patch. A newly resolved patch still needs the consumer compatibility checks; the peer range is not evidence that an untested version has passed them.

### Stable lookup and case-list identities

Find Person and Find Task Name retain their legacy default input IDs across component recreation, so existing error-summary links still focus the field. Direct pages with several pickers must provide a distinct `idValue` for each; Generic Filter supplies field-name namespaces for its composed pickers.

Case List retains legacy checkbox IDs for ordinary case IDs and namespaces where those selectors are unambiguous. Numeric zero uses its configured value of `0`. Missing configured IDs use an index-based selector, and ambiguous values or namespaces use encoded selectors. Give each list on a page a stable, distinct `idValue` for document-wide ID uniqueness. For consumer tests, prefer the checkbox’s accessible name within its own table. Wrapped labels activate their own checkboxes even when lists share a namespace, and native Space handling emits one selection change. Selection follows the configured ID field.

### Filter ownership when identity changes

After writing or removing session `userDetails`, the host must call `FilterService.refreshStreams()` on identity load, sign-in, sign-out and owner changes. Existing subscribers receive the current owner-scoped setting. Missing identity emits null and preserves the owned persisted bytes, allowing the same user’s later sign-in to restore them. A confirmed different owner emits null and purges the mismatched record; this intentional privacy choice also applies when the previous value was cached in memory. This hook is a consumer cutover requirement; Core does not observe arbitrary writes to sessionStorage.

Workbasket saved settings now require `userDetails.filterOwnerHash`. Core does not restore legacy records without a provable owner or records belonging to another owner. The host must supply the existing owner hash; Core does not derive or log raw user IDs.

### Location input and role patterns

SearchLocation defaults to CommonLib's keydown allowlist: ASCII letters, spaces, apostrophes and hyphens, plus Tab, ArrowLeft, ArrowRight, Backspace and Enter; it prevents digits, `@`, Escape and Delete. The source-compatible `removeInvalidString` and `isCharacterValid` methods remain available. Set `[allowExtendedInput]="true"` only when a host needs Core's broader native keydown input and editing behavior. This policy filters keydown events only; paste and IME input are not filtered.

Role patterns retain the libraries’ trusted regular-expression semantics. Use explicit anchors for exact matching, and keep pattern configuration under application control. Invalid service-message patterns skip only that message; they do not suppress other valid messages.

### Analytics script authorization

Hosts must supply Angular’s `CSP_NONCE` from the nonce issued for the current HTML response. Google Analytics and Tag Manager attach it to their script elements; absent a nonce, Core logs a safe warning and leaves the external script unloaded. The Node policy no longer grants those domains general script trust. Direct legacy four-argument service construction remains valid, with the same no-nonce loading restriction. Verify the server-to-Angular nonce bridge in each real consumer.

### GOV.UK style compatibility

Core compiles component styles against GOV.UK Frontend 5.13.0, matching the current source libraries and applications. Query components import the base Sass utilities rather than embedding the full framework CSS. Hosts continue to supply their design-system stylesheet. Upgrade the framework and consumers together, with visual checks, instead of changing Core’s colour palette independently.


### Event dialogs and callback validation

The refresh notice is now a named, translated modal that keeps keyboard focus inside until the user dismisses it, then returns focus to the previous control. Core's four action dialogs take their accessible name from their own question and use viewport-bounded centred layouts. The CYA Change link owns its field-specific accessible name directly. These changes preserve the existing action results and do not establish production Welsh or screen-reader acceptance.

The Search Apply button relies on native Enter and Space activation, so an unavailable results heading cannot trigger a second request. Callback validation skips field paths whose collection row or intermediate control no longer exists, then continues mapping the remaining errors. Empty or malformed flag-reference responses now use the observable error channel rather than presenting an observable as a successful flag list.

Balanced bracket prose such as `[[Annex A]]` is valid in plain-text fields. Actual inline links and legacy nested-bracket URL definitions remain rejected by the existing Markdown validator. This corrects an inherited false positive without weakening those link restrictions.

## Document opening and URL validation

Core reserves a Media Viewer tab during the user click before requesting existing-case details. It sends the payload through the existing origin-, window- and token-checked handshake once those details arrive. Duplicate clicks during a pending lookup do not start another request; blocked popups make no request, and failed or empty lookups and component destruction close the reserved tab. Allowlisted HTML documents still open directly without requesting case details. This corrects the Toolkit timing that could lose browser user activation during an asynchronous lookup.

Document URLs are checked before and after the existing configured DM, DMv2 and Hearing Recording rewrites. Core rejects active schemes, credentials, control characters, protocol-relative URLs and final origins outside the application or configured document-service origins. Valid legacy document rewrites and the CDAM exclusion remain supported. A previously accepted arbitrary external document URL now fails closed; consumers must verify their actual configured service origins and document routes during cutover. Core gallery tests use local fixtures and do not prove live document-service, annotation or consumer acceptance.

## Editor value and embedding corrections

The Text writer trims both the displayed input and its caller-owned FormControl on blur. Toolkit trimmed only the DOM value, which could leave surrounding whitespace in the submitted case data. Null values stay null, and unchanged strings emit no extra change. Consumers that rely on preserving surrounding whitespace must review this correction before adoption.

Document upload metadata accepts case-insensitive comma-separated literal extensions such as `.pdf, .docx`; separators are trimmed and dots match literally. Existing regular-expression definitions retain their semantics, with an end-of-filename anchor. Names such as `notpdf` and `evidence.pdf.exe` no longer pass a PDF-only extension rule. This client check is usability validation; the receiving service remains responsible for content and upload security.

Linked-case writers, readers and both table directions leave application-owned headings intact. They no longer remove the first matching heading anywhere in the document. Hosts should review their own headings during cutover instead of relying on the library to delete them. Markdown URL-to-text rendering retains surrounding content when a bare URL has a malformed host, rather than letting URL parsing blank the whole label.

## Flag language and nested form contracts

Core stores both English and Welsh reference-data labels when a selected flag language supplies both. Toolkit stored only the active interface language (plus its fallback). Preserving both prevents later language changes from displaying the wrong label. Manual free text remains in its entered language. The update title keeps translated action text separate from the selected flag description; the template composes the visible heading.

JudicialUser and StaffUser autocomplete validation belongs to the containing Complex or collection-row form group. Unselected replacement text must invalidate that field rather than submit a previous identity. Serialization removes undeclared form helper keys recursively only along declared Complex schemas and Complex collection values; it retains collection IDs, declared fields even with helper-like names, opaque Custom values and incomplete schemas. Consumers should verify their actual nested definitions and submitted payloads during cutover.

## Rich-text normalization and collection naming

Core synchronizes the rendered editor with its sanitized saved value, including unsupported nodes and indentation whitespace. Plain-text paste retains paragraph breaks. Literal adjacent bracketed text such as `[DATE][TIME]` and `[1][a]` is preserved instead of losing the second group. This is a data-preservation correction: the shared Markdown submission validator is unchanged and may still reject text that matches its reference-link policy. Preservation does not imply submission acceptance.

Angle-bracket drafting text is distinguished from actual HTML. Ordinary encoded placeholders such as `<date on which the order was made>` remain usable; actual active markup, unsafe URLs and obfuscated payloads remain rejected or sanitized. Word paste uses explicit heading class tokens or outline metadata; incidental class substrings such as `word-heading` and a large-font descendant alone no longer turn a whole body paragraph into a heading. A smaller explicit child font overrides inherited large-font styling. Verify document-generation formatting during consumer adoption.

A rich-text field inside a collection takes its accessible name from the owning row legend when its own label is empty. Removing a row updates the surviving editor's ID and name association without replacing its DOM or losing its content. These synthetic-host contracts do not replace screen-reader or real consumer acceptance.

## Work-type search editing keys

Core allows ArrowUp and ArrowDown for autocomplete navigation, Home and End for caret movement, Delete for forward deletion, and Escape for closing the suggestion panel. CommonLib's pinned guard blocked these keys and prevented their browser defaults. Core continues to reject numeric input. This intentional compatibility improvement has unit and Chromium evidence; consuming applications still need to verify their autocomplete keyboard behavior.

### Recorded source, consumer and profile refresh — 2026-12-21 15:18 UTC

This table records the frozen validation state at 2026-12-21 15:18 UTC. Fetched source and consumer refs were checked against the exact profile files at that time. The fixtures bound to those Webapp, Manage Organisations, Approve Org and Toolkit revisions; the Core source projection bound to the exact #490 candidate, while the Core master row remained separate. The Angular 22 synthetic cohort pinned AO #1312's then-current head and its own immutable package/lock snapshot.

| Repository or cohort | Exact source/head at refresh | State relevant to migration at refresh |
| --- | --- | --- |
| Core master | `e274d8ff3fcd0fecb36bbce61c661dd1daff7d3d` | Package metadata is public `0.1.0-alpha.1` with `next` tag; npm lookup returned E404, so there is no published artifact yet. No current Webapp, AO or MO master declares Core. Draft #480 carries the dual Angular 20.3/22.3 peer ranges and still requires owner review. |
| Core candidate | `77b933abec261188b32c95bc1fac9258e7b8c91c` (#490) | Current profile source for the Case Flag candidate stacked on #489/#480. Hosted build is pending; not a release artifact. |
| Webapp master | `b0ece3cc769d06849543dc7051466ca9be0353f5` | Current lock snapshot refreshed (`yarn.lock` SHA-256 `b65eb10ef673ec3eb3b0b60dd39b0434d5bd476dc864f23016f39423912cefc3`). No Core dependency. |
| Approve Org master | `75a385b585d900cfb39f8b5c3d653d5a799ef6fd` | No Core dependency. |
| AO Angular 22 preview | `1de257ed5d4b77bf7489884b18107a645b5e9b19` (#1312) | Separate current preview cohort; the lock selects Dexie 4.4.7 while the package range remains `^4.4.4`. Hosted preview checks pass; owner review and merge remain open. |
| Manage Organisations master | `e6c35acc9aa9cabbcdba7942511a1103080138c1` | No Core dependency. |
| MO Angular 22 preview | `70a61ddf660cb83c72b0a84701e5cd9f75c7be41` (#1819) | The lock selects Dexie 4.4.7 while the range remains `^4.4.4`. Hosted preview checks pass, but this PR base is behind current MO master; it needs a current rebase and owner review. |
| CommonLib / Toolkit / Translation / Node Lib | `6451c0abbc0bfc692dc95cd07c1e4b95877c3033` / `b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc` / `759c6264a9f39229ae442a2d6f45f21d3f69f6d7` / `15e12928c0c838aa4d830427bdca53e918725e65` | Current source heads used by the parity inventory. Node's Helmet major and Translation identity remain adoption blockers. |

The refreshed strict `node scripts/check-compatibility.mjs --current` matrix completed all six profiles and correctly returned `blocked` (exit 1). It tested Core source `77b933abec261188b32c95bc1fac9258e7b8c91c` and package archive SHA-256 `8e315a9b11add8d53027566560c5cb753e89640ecc95308d8bc24ad66d2a3e5c`; report SHA-256 `6fe8b232e45c2f1f7d2ed3034389e6ef6b797a5d5c840e523d1e18554a55c365`. All native Yarn commands exited zero, but every profile failed the strict clean/immutable peer check. Canonical Translation class identity failed for Core, Webapp, AO and MO; the MC API profile remains derived from the Webapp root and has no independent identity probe. AO adds an Angular Router 20.3.35 versus NgRx Router Store 21 peer diagnostic. The known CCPay, Zone/Angular, Markdown, provider, Media Viewer/Translation and ngx-editor cohort differences remain visible. This matrix is not consumer adoption or release approval.

Dexie has moved forward in both Angular 22 preview locks: the previous AO/MO lock selections were 4.4.5/4.4.6 and are now 4.4.7; their declared range remains `^4.4.4`, which admits 4.4.7. Core's dependency remains exact `4.4.7`. No change lowers the Core version or rewinds either lock.

### Core source projection prepared for age-gate cleanup — 2026-12-22

The Core compatibility profile in this candidate now pins `93f1fe8cd3f4b295a80e9c73345f82c7c692b042`, the unmerged no-preapproval cleanup commit based on master `3b709d3c61554e676d07bf38f243ac7bedb9f7b3`. Its recorded `.yarnrc.yml`, `package.json` and `yarn.lock` hashes come from that exact commit. This prepares a current dependency-graph comparison; it does not turn the historical #490 matrix receipt above into evidence for the cleaned graph. Recheck the pin if the cleanup branch is merged or changed before the final strict matrix and full-suite validation.
