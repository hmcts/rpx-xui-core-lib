# Development

## Develop locally

Use Node **24.22.2** from `.nvmrc` and the checked-in Yarn release. With asdf:

```sh
core_node_path=$(asdf where nodejs "$(cat .nvmrc)")
export PATH="$core_node_path/bin:$PATH"
node --version
node scripts/verify-yarn-release.mjs &&
node scripts/core-yarn.mjs --version &&
node scripts/core-yarn.mjs install --immutable --mode=skip-build &&
node scripts/native-dependency-integrity.mjs &&
node scripts/core-yarn.mjs rebuild &&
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

If the package watch process is unstable on the local machine, use the one-shot
gallery workflow instead:

```sh
node scripts/core-yarn.mjs start:stable
```

This performs a normal Core build and then serves the gallery from that build on
port 4307. Re-run it after changing Core source; the Angular host itself still
reloads application and gallery changes while it is running.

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
NODE_OPTIONS=--max-old-space-size=8192 PLAYWRIGHT_WORKERS=8 node scripts/core-yarn.mjs playwright test -c tests/browser/playwright.config.mjs
```

On 2026-12-02, the 48-test Editor Chromium suite passed with `PLAYWRIGHT_WORKERS=6` on the 8-CPU/32-GB development machine; Playwright reported 14.5 seconds. This is a historical run, not the current suite size: use `tests/contracts.json` and the current run report for required driver counts. It verifies that six workers worked for that suite, but it is not a measured speed-up against a two-worker baseline and should not be treated as a universal default.

For a focused editor investigation, run `node scripts/core-yarn.mjs test:editor`; the full gate also runs `test:editor:loading` and `test:editor:packed`. The loading check inspects built entry-point graphs; the packed check requires a successful `test:package` from the current source and reinstalls that exact tarball with the recorded consumer lock. Tests importing the public editor entry exercise that installed runtime. Internal specs with direct source imports still exercise copied source with the installed public dependencies. The check verifies that the installed Core editor and `ngx-editor` resolve the same consumer-provided ProseMirror packages.

Some `tests/i18n` specs also run in the Editor target. When changing a shared spec, check both native receipts and register its exact executed names in both applicable `tests/contracts.json` lanes, `tests/editor/required-specs.json`, and the feature map. A Translation-only focused pass does not validate the Editor inventory. These repeated lane outcomes are not distinct migrated scenarios. The full suite runs native Editor checks before host, browser and package work so failures surface earlier; loading and installed-Editor checks still follow package validation. An early native failure retains native receipts and diagnostics but cannot claim browser evidence for an unrun lane.

Specs that construct public Core components should import their services through public Core entry points too. Keep source-only component fixtures separate; mixing source and packaged classes creates distinct DI tokens and component definitions. Use `ngOnDestroy()` for teardown instead of depending on private declaration details.

For focused package validation, stop the watcher and build after your last edit:

```sh
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs build
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:package
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:editor:packed
```

The package check rejects a missing, stale or watch build instead of labelling old output as current source. Rebuild normally when that check fails; do not update its recorded identity by hand.

For agent-assisted setup, testing and failure diagnosis, ask your repository-aware agent to read [the core local test skill](../.agents/skills/core-local-test/SKILL.md). For example: “Use `core-local-test` to run the full local gate for this checkout, inspect the feature report and explain any failures.” It uses these repository commands and keeps local evidence separate from remote and consumer acceptance.

### Native unit tests and JUnit

Run `node scripts/core-yarn.mjs build`, then `node scripts/core-yarn.mjs test:unit`. The unit command runs the existing Node and Angular native environments sequentially under the same local run lock. It does not start the Playwright driver, package, selective-loading or cache journeys. `test:all` remains the full acceptance command; `test:coverage` remains the separate three-suite source-coverage command.

Open `test-results/native-junit/<lane>.receipt.json` for each of the twelve product-native lanes and its actual JSON/TAP and XML paths/hashes. The appended build/watch tests use `test-results/native-junit/build-watch-support.xml`; their cases are not added to the product TAP inventory. Node uses its built-in JUnit reporter; Angular uses Vitest’s official reporter alongside the actual native JSON; the retained Node Jest lane converts its actual native assertion results and failure diagnostics. Missing, empty, duplicate, failed/skipped or mismatched cases and stale/changed source evidence block success. Run identifiers and hashes correlate files; they do not authenticate arbitrary externally substituted evidence.

The packed editor also writes a sibling JUnit file beside its own native JSON in `test-results/editor-packed`, separate from the source run. Its harness includes public installed imports, copied source fixtures and linked workspace integration/tooling dependencies. The count does not prove that every exercised owner came from the archive or establish clean consumer-peer admission. Failed native output is retained for investigation. Native failure PNGs are copied beside their JSON receipt into `<receipt>.failure-screenshots/`, so they survive temporary-workspace cleanup. Each receipt records relative paths and SHA-256 hashes, missing screenshots and any omissions beyond the 64-image / 32 MiB limit. Inspect the sibling JUnit and native diagnostics for assertion failures. Browser-driver failures retain Playwright traces; videos remain disabled and those outcomes stay separate from native unit evidence.

### Compare visual baselines

After a normal build, run `NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:visual`. Six Chromium comparisons cover English and Welsh input labels, hints, focus and validation errors. The full gate also runs these six cases. Review [the visual workflow](../tests/visual/README.md) for baseline approval, three-repeat stability checks and the optional tested Linux CI-image recipe. Native Mac-arm64 development does not require Docker. The visual gate supports Mac-arm64 and Linux-x64; other profiles fail explicitly until reviewed baselines are added. CI compares reviewed platform-specific baselines and refuses to create new ones; failures retain a trace and expected/actual/diff screenshots without videos. These are focused gallery checks, not visual coverage of every Core component or consumer theme.

### Cross-browser checks

PR acceptance keeps the Chromium gate. The separate [manual three-browser workflow](../tests/scheduled-browser/README.md) runs the full foundation gate plus Chromium, Firefox and WebKit functional journeys, with four Welsh translation journeys repeated five times per engine. Run it locally after a normal build with `node tests/scheduled-browser/run.mjs chromium` (or `firefox`/`webkit`), one engine at a time. Reports include actual engine details, JUnit, HTML and failure traces; videos stay disabled. The six reviewed Chromium visual comparisons remain a separate platform-specific gate.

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

Local checks verify native tooling on macOS arm64/x64 and glibc Linux arm64/x64, with `/usr/bin/git`, Python 3 and `/bin/ps` process inspection. Use a normal local terminal or an approved execution context that permits Chromium and owned-process inspection; restricted sandbox denials are environment failures. Other platforms need their own reviewed native archive manifest before dependency build scripts can run. Lint covers ESLint, library TypeScript, strict validation-source and gallery/template checking, and JavaScript scripts/config/tests.

### Inspect source coverage

The full `test:all` gate also collects source coverage from the same native editor, Translation and Node server executions. For a shorter source-only run after a normal build:

```sh
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs build
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:coverage
```

This clears previous `test-results/` and runs the three native suites sequentially under the existing run lock. Open `test-results/odhin/browser/source-coverage/index.html`; the full Odhín report also has a separate **Source coverage** tab. Standard HTML, LCOV, owned JSON, source inventories and same-run receipts are retained. Raw provider data is compressed outside the published report.

Source coverage follows capability ownership: Editor covers all production case entries, i18n covers translation, and Node covers the server and runtime entries. Coverage builds compile owned sources that tests do not import, so the native provider can report their real zero-hit counters without executing them just to increase coverage. An executable file missing from the native maps blocks acceptance. Erased declarations and pure re-export files are recorded separately; test fixtures cannot raise production percentages. Other UI, forms and browser sources remain visibly outside these three metrics. Assertions from other test layers are not silently merged.

Editor acceptance requires **strictly more than 85%** for lines, statements, functions and branches. Both `test:coverage` and the successful full `test:all` path enforce integer hit ratios; 85% exactly fails. Reports remain inspectable after a shortfall. The pinned same-version Vitest provider patch prevents a directory source-map entry from hiding all its unexecuted descendant files. Retire that patch only when an upstream release passes the two real-provider regression tests and the all-files completeness check. Do not remove owned source files, change counters or lower the target to obtain a pass.

The pinned Angular 20.3.43/Vitest 4.1.12 development patch enables generated-bundle collection and source-map attribution. The nonempty owned-source gate rejects the builder's former empty-success result. Coverage-disabled and installed-package runs retain their ordinary target configuration; revalidate this tooling patch when upgrading either runner.

## Replaying contract evidence

Replay a preserved evidence directory with its recorded source and CI run identity:

```sh
node scripts/core-yarn.mjs check:contracts --report-root /path/to/extracted-evidence --source-sha <tested-commit> --run-id <workflow-run-id> --attempt <run-attempt>
```

Missing, partial or mismatched identity, lane receipts, report bytes or candidate bytes fail the gate. Preserve `test-results/` intact, including the candidate, native reports and lane receipts; `test:all` deletes prior reports. Historical receipts without lane provenance require their matching historical gate; there is no fallback to unbound receipts. The source snapshot covers tracked and nonignored working-tree files at the recorded checks, not ignored files or installed dependencies, and cannot detect a transient edit restored between checks. The self-asserted digests and identifiers correlate evidence but do not authenticate its producer or run; verify workflow and artifact provenance separately.

Dependency advisories are checked daily at 06:23 UTC on the default branch, as well as on pull requests and pushes. This audit-only schedule does not start the browser gate or publish an Odhín report. A failing audit fails the workflow and retains the advisory report; repository maintainers must keep GitHub Actions failure notifications enabled. The separate three-browser nightly remains blocked as described above.

Native dependency verification is offline. It compares the installed files with reviewed digests derived from npm archives whose SHA-512 integrity was checked before unpacking. Yarn intentionally omits conditional archive checksums, so `install --immutable` alone is insufficient for those binaries. Stop on a verifier error; do not regenerate the manifest from installed files. For a reviewed dependency update, use `node scripts/update-native-dependency-integrity.mjs > /private/tmp/native-integrity-proposed.json`, inspect the proposed exact-version provenance and file changes, then update the checked-in manifest.

On the tested macOS setup, large gallery builds exceeded Node’s default heap. Use `NODE_OPTIONS=--max-old-space-size=6144 node scripts/core-yarn.mjs start` for the gallery, and an 8192 MiB limit for complete source-coverage runs. These are heap ceilings, not reserved memory. Reduce Playwright workers if other local workloads compete for memory; keep one gallery process per port.

Standalone gallery browser checks also start the Core build/watch process. Use the 8192 MiB heap setting for these checks; a default-heap run exhausted memory during the 4 December parity work. Do not start or restart that build while another check consumes `dist/core-lib`: consumers can otherwise see an incomplete package. Wait for the build to finish before focused native checks, or use separately installed worktrees for concurrent builds. The full `test:all` command already orders its shared build and test stages.
