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

## Get started

Use the Node version declared in `.nvmrc` and the checked-in Yarn release. With asdf:

```sh
core_node_path=$(asdf where nodejs "$(cat .nvmrc)")
export PATH="$core_node_path/bin:$PATH"
node --version
node scripts/verify-yarn-release.mjs &&
node scripts/core-yarn.mjs install --immutable --mode=skip-build &&
node scripts/native-dependency-integrity.mjs &&
node scripts/core-yarn.mjs rebuild &&
node scripts/core-yarn.mjs playwright install chromium
```

With nvm, run `nvm use` instead. Start the package watcher and synthetic gallery with `NODE_OPTIONS=--max-old-space-size=6144 node scripts/core-yarn.mjs start`; wait for `Validation diagnostic build ready` and `http://127.0.0.1:4307`. Stop the watcher before building or running the full gate: they share build output and browser suites use the same port.

## Verify changes

```sh
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:all
```

The full gate builds and lints the library, checks the packed package, runs native and browser tests, and checks the required evidence inventory. It deletes previous `test-results/` and uses shared ports; preserve any reports you need and avoid concurrent browser runs in the same checkout. Local results do not establish CI, release or consumer acceptance. The search-results browser contract clears the translation cache, checks Welsh headings for all seven Toolkit field types, and verifies case content remains unchanged.

Search-result keyboard correction: Core invokes the browser predicates and synthesizes the legacy Space-key selection only for Firefox, Safari and IE/Edge. Other browsers use the checkbox's native `change` event. This corrects an inherited Toolkit predicate-reference bug and follows the existing Core case-list behavior; consumer keyboard behavior still needs validation during adoption.

The rich-text editor accepts legacy `<strong>` and `<em>` markup but saves those styles as Docmosis `<b>` and `<i>` tags. It preserves intentional blank paragraphs for document output while keeping a fully empty field empty. These are deliberate Core formatting choices; verify the consuming application and document generation path before adoption.

When Work Allocation returns no event tasks, Core uses the case already resolved on the route to reach the no-tasks page. Toolkit indexed the empty task list and generated invalid `undefined` route segments; Core covers the correction with a unit contract and a Chromium journey. Consumer route confirmation remains open.

Case-file printing waits for the popup document to finish loading before calling `print()`. Toolkit called `print()` immediately after opening the URL, which can print a blank popup. Core's Chromium test verifies the loaded document and print call using a local fixture; real PDF rendering and consumer adoption remain to be checked.

For focused checks, report locations, coverage, visual and cross-browser workflows, and replaying evidence, see the [development and testing guide](docs/development.md).

## Package and migration

Import browser capabilities from their selective `@hmcts/rpx-xui-core-lib/` entry points. The primary entry is metadata-only; Node server APIs use explicit `/node/server` subpaths and belong only in server code. Applications provide their own design-system styles and assets. Selective imports do not themselves provide lazy loading or reduce the installed dependency graph.

- [Architecture, package layout, Node and translation contracts, compatibility and release assurance](docs/architecture-and-release.md)
- [Component and consumer migration reference](docs/migration-reference.md)
- [Original-library parity baseline and certification criteria](docs/validation/library-parity.md)
- Analytics setup: `browser/window` supplies a lazy browser default. Hosts must bridge the response nonce to Angular’s `CSP_NONCE` to load analytics scripts; see [authorization notes](docs/migration-reference.md#analytics-script-authorization).
- Event recovery: failed event submissions retain task context for correction and retry; context is cleared after an accepted event. See the migration reference for the compatibility change.
- Task outcomes: lookup failures retain usable reassignment guidance, and task-summary links keep focus within the event. Details and evidence limits are in the migration reference.
- Work Allocation retains Toolkit's public `completeAppropriateTask` API. Core waits for the matching task's completion response before returning success and propagates completion failures; the Toolkit implementation reported success before its fire-and-forget request settled. See the [work-allocation migration notes](docs/migration-reference.md#collection-editing-and-task-transport).
- Case sharing updates current state before emitting, so successive actions need no synchronous host echo. Hosts still persist `synchronizeStore` outputs. The public field projection, nested array references and final-case removal guard retain the legacy contract; permitted removals publish a new array.
- Document opening reserves the viewer during the user click, then sends case data after lookup; failed lookups close the reserved tab. URLs must resolve to the application or a configured document-service origin. See [document-opening notes](docs/migration-reference.md#document-opening-and-url-validation).
- The optional Media Viewer peer candidate is `4.2.50`, matching current Toolkit, Webapp and Manage Organisations sources. Translation identity, packed consumer graphs and application acceptance remain separate gates. See [compatibility notes](docs/migration-reference.md#current-and-prospective-consumer-compatibility).
- Selected flag reference data retains both known language labels. Review the [flag language and nested-form contracts](docs/migration-reference.md#flag-language-and-nested-form-contracts), including intentional payload changes.
- Text blur values, upload filename checks and linked-case headings have explicit Core corrections; review the [embedding and value notes](docs/migration-reference.md#editor-value-and-embedding-corrections) before cutover.
- Event dialogs have named, translated, viewport-bounded presentation and keyboard focus management. Search Apply emits once per native activation; stale callback field paths no longer hide later errors. See [validation notes](docs/migration-reference.md#event-dialogs-and-callback-validation).
- Plain-text Markdown validation uses literal dots in `www` autolinks; malformed lookalikes stay plain text and unfinished values avoid excessive regex backtracking. See [migration notes](docs/migration-reference.md#plain-text-www-autolink-validation).
- Case Search retains active form values but stops persisting/restoring unowned criteria after reload. Saved jurisdiction/type preferences remain; legacy-key deletion is best effort with a safe warning if denied. Case-flag snapshots and English descriptions are preserved across abandoned edits and translation re-entry. See [data-preservation notes](docs/migration-reference.md#case-search-criteria-and-saved-preferences).
- Saved judicial identities survive focus/blur and autocomplete dismissal; unselected replacement text still clears stale identity data. HMCTS error-summary links focus fields without changing route, query, fragment or history. See [identity and focus compatibility notes](docs/migration-reference.md#saved-judicial-identities-and-summary-focus).
- OIDC refresh rechecks the stored session and shares pending provider work. Recovering newer credentials requires matching stable ownership and fresh provider validation; roles-only legacy profiles retain unchanged-generation refresh. Cross-process fencing remains a release gate. See [session contracts](docs/migration-reference.md#node-startup-ingress-and-outbound-requests).
- HTTP errors retain Toolkit status precedence: opaque or headerless responses use the legacy 500 fallback; structured JSON status and the existing 403/429 rules retain their meaning. See [error handling](docs/migration-reference.md#http-error-status-compatibility).
- Lookup validation preserves typed text while real parent changes and resets cancel stale searches; equivalent LaunchDarkly contexts retain ready flags without redundant identification. See [lookup notes](docs/migration-reference.md#hearing-lookups) and [feature-state notes](docs/migration-reference.md#launchdarkly-feature-toggles).
- SearchWorkType permits standard cursor movement, forward deletion and autocomplete navigation while continuing to reject numeric input. This intentionally improves on the pinned CommonLib key allowlist, which blocked those editing keys; see [work-type search editing keys](docs/migration-reference.md#work-type-search-editing-keys).
- When query-collection selection fails, Core clears `fieldId` to `''`; the pinned Toolkit source test expects `undefined`. The empty value prevents stale selection from a prior case from being reused, and payload generation still routes to service-down. Consumer owners must accept this representation difference; see [query writer journeys](docs/migration-reference.md#query-writer-journeys).
- Node hosts must configure ingress proxy trust and mount body parsers before auth if using body CSRF tokens. Outbound Core HTTP defaults to a 15-second deadline. See [Node host requirements](docs/migration-reference.md#node-startup-ingress-and-outbound-requests).
- An empty S2S token lease now reaches the Express error handler instead of leaving the request pending as it did in Node Lib. This intentional fail-closed compatibility change can affect the host's error response; see [Node migration notes](docs/migration-reference.md#node-startup-ingress-and-outbound-requests).
- Translation keeps HTTP-error and malformed-response fallbacks out of its cache by default and retries on later requests. `RpxTranslationConfig.cacheFailureFallback` opts into the legacy HTTP-error cache behavior for a compatibility facade; malformed-response fallbacks are never cached. It releases unused observers and offers `clearCache()` for logout. Private replacement values must use `literals`; see [translation and cache requirements](docs/migration-reference.md#translation-state-cache-and-language-preference).
- [Visual testing](tests/visual/README.md) and [three-browser checks](tests/scheduled-browser/README.md)

Publication and full consumer compatibility remain blocked; review the linked guides and real consumer evidence before adoption.

Lookup defaults, multiple-instance IDs, filter-owner transitions and location-key handling have explicit [consumer migration requirements](docs/migration-reference.md#stable-lookup-and-case-list-identities). Review these before replacing application imports.

## Design and contribution

- [EXUI-5327](https://hmcts.atlassian.net/browse/EXUI-5327) and [architecture proposal](https://hmcts.atlassian.net/wiki/spaces/EXUI/pages/377880620/RPX+XUI+Core+Library+One+shared+core+selective+loading+EXUI-5327)
- [Contributing](.github/CONTRIBUTING.md) and [security policy](SECURITY.md)

EXUI owns this repository. Changes go through a pull request to `master`, the required `build`, `dependency-audit` and `SonarCloud Code Analysis` checks and human review. Licensed under the [MIT licence](LICENCE).
