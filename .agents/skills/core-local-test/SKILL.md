---
name: core-local-test
description: Start the RPX XUI core library gallery, run its local checks, or diagnose a local test failure. Use when a developer asks an agent to stand up, test, or troubleshoot this repository locally.
---

# Core library local testing

Use the repository containing this skill as the working directory. Read its nearest `AGENTS.md`, `package.json`, README and relevant runner configuration before acting; scripts and supported capabilities may have changed. Do not interpret a passing local test as consumer, release or CI acceptance.

## Prepare the checkout

Record `git rev-parse HEAD` and `git status --short` without resetting or cleaning local changes. Select the Node runtime from `.nvmrc`. With asdf, run `core_node_path=$(asdf where nodejs "$(cat .nvmrc)") && export PATH="$core_node_path/bin:$PATH"`. With nvm, run `nvm use`. Verify that `node --version` prints `v24.22.2` before running any checks. Before executing Yarn on a new checkout, run `node scripts/verify-yarn-release.mjs` (it uses only Node built-ins). Then run `node scripts/core-yarn.mjs --version` to use the checked-in release. When setup is authorised, run `node scripts/core-yarn.mjs install --immutable --mode=skip-build`, then `node scripts/native-dependency-integrity.mjs`; stop on any verification failure. Only after verification may you run `node scripts/core-yarn.mjs rebuild` and `node scripts/core-yarn.mjs playwright install chromium`. Do not regenerate integrity records from installed files. Do not change the lockfile, dependency versions or Yarn release as a setup workaround. Installation or browser setup may require network access; report failures rather than inferring readiness from existing files.

On this Mac, run full and contract-tooling checks outside the restricted sandbox: their browser launch and owned-process cleanup tests require `/bin/ps` process inspection. Treat a process-inspection denial as an environment failure; do not skip the cleanup check or remove an unverified owner’s lock.

Before a browser run, coordinate with other checkouts using this machine and inspect the ports in the active configs. The current strict suite uses 4307 (gallery), 4314 (translation) and 4414 (cache). On macOS `lsof -nP -iTCP:4307 -iTCP:4314 -iTCP:4414 -sTCP:LISTEN` shows current listeners; an empty result is only a point-in-time check. Do not kill an unknown listener. Run shared-port browser suites serially across checkouts and inspect the log for `EADDRINUSE` and `Port ... is already in use`. Even with `reuseExistingServer: false`, a concurrent bind can race: if a collision occurs, treat the affected test and any claimed same-run evidence as unverified even if the driver reports success. Preserve its log and repeat only after ownership and port availability are resolved.

## Choose the requested action

- **Start the gallery:** verify the Node version in `.nvmrc`, the checked-in Yarn release selected by `.yarnrc.yml` and that dependencies are installed. From the repo on the tested macOS setup, use `NODE_OPTIONS=--max-old-space-size=6144 node scripts/core-yarn.mjs start`. The launcher follows the configured Yarn release and returns its exit status. The watcher builds before serving `http://127.0.0.1:4307`. Before reporting ready, verify that the current watcher build completed successfully and no newer compile error is present, then check the intended view in a real browser: for the current validation gallery, its heading and interactive form must be usable. An HTTP response, error page, blank shell or stale output after a failed rebuild alone is not readiness. Report the URL, checkout/commit and whether the worktree is dirty; a dirty build is not an exact commit artifact. Keep the process alive only when the user asked to start it.
- **Run checks:** choose the smallest relevant documented commands for a focused request. For a full local gate on the tested macOS setup, use `NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:all`; it builds, lints, tests, checks the packed artifact and compares native reports with the required contract inventory. `test:cache-upgrade` needs the package artifact produced by `test:package`. Do not substitute test discovery, retries, filtered tests or `test:compatibility:contracts` for the full gate. The separate `test:compatibility` rehearsal currently reports a blocked full consumer graph; run it when compatibility is requested and report its nonzero result rather than treating it as the ordinary passing suite.
- **Diagnose a failure:** retain the first failure and inspect native terminal logs and available Playwright HTML, JUnit, JSON and trace artifacts before proposing a cause. When broader local evidence is needed after a failed strict gate, `node scripts/core-yarn.mjs test:diagnostic` runs independent checks and records failed or blocked prerequisites in `test-results/diagnostic-status.json`; it preserves prior reports in a printed backup. It does not replace `test:all` or establish readiness. The diagnostic and strict full gate share an exclusive lock; focused and `test:all:sequence` commands do not. After an abrupt kill inspect the lock owner and processes before removing a stale lock. Identify the earliest causal error and classify product, test, setup or environment failure only when evidence supports it. Reproduce narrowly when useful; do not weaken assertions or hide failures. Explain the smallest supported next step. Make source fixes only when separately requested or already in scope.

When adding or renaming required tests, reconcile `tests/contracts.json`, the feature map, native spec inventories, independent contract fixtures and rendered feature-count expectations together. Run `node scripts/core-yarn.mjs test:contracts` before the full gate; retain independent expected values rather than deriving them from the evidence under test.

## Filter migration checks

With the `.nvmrc` Node runtime selected, confirm that `node --version` prints `v24.22.2` and that `node scripts/core-yarn.mjs --version` succeeds using the release selected in `.yarnrc.yml`. Run the checks serially from the Core checkout.

```sh
node --version
node scripts/core-yarn.mjs --version
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:browser filter-renderers generic-filter
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs build
node --test tests/filter-state/filter-state.test.mjs tests/filter-renderers/renderers.test.mjs tests/generic-filter/generic-filter.test.mjs
node scripts/core-yarn.mjs lint
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:package
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs test:all
```

The gallery uses fictional values at `http://127.0.0.1:4307/filter-renderers` and `http://127.0.0.1:4307/generic-filter`. The installed Angular consumer also needs port 14880. Review the packed graphs and shared/split FilterService browser results under `test-results/package-evidence/`. In the completed Odhín browser feature matrix check Filter state, Filter renderers, Capitalize pipe, Generic Filter and Generic Filter accessibility, then verify the native browser report and the supervised unit and package receipts.

The [migration reference](../../../docs/migration-reference.md#generic-filter-and-saved-filter-state) records the pinned CommonLib and Web App revisions, verified compatibility changes, bundle sizes and the consumer adoption checks. Report local Core evidence and the separate gate for each consuming application.

## Protect local state

Before any command, inspect its current script and runner configuration to identify every directory or report it can remove or replace. Preserve affected evidence owned by this task in a separate evidence directory before running. Never overwrite another task's reports or fixtures, even when its run is inactive; if ownership is uncertain or belongs to another task, use an isolated worktree/output or stop and report the conflict rather than overwrite or copy live evidence.

Current examples: `test:all` removes `test-results/`; `test:node` and `test:i18n` replace their native reports; `test:package` replaces `test-results/package.json` and `test-results/package-evidence/`; `test:compatibility` replaces `test-results/compatibility/`; browser runs replace their configured reports, including `playwright-report/`; and `test:cache-upgrade` replaces `.angular/cache-upgrade/` as well as its browser reports. Recheck these paths when scripts change rather than treating this list as exhaustive.

Check for active runs and occupied ports before starting. The browser config starts its own server with `reuseExistingServer: false`; never attach to an unknown service merely because port 4307 responds. Stop only processes this invocation started, including on interruption. If a user asks to leave the gallery running, state how to stop that owned process.

**Chromium must always run outside the Codex/macOS sandbox.** Launch every test or tool that starts Chromium—including Playwright, Vitest browser mode, and browser-backed coverage—from an unrestricted or externally launched shell. If the sandbox blocks Chromium, classify that attempt as an environment failure and rerun outside the sandbox; never count the sandbox failure as test evidence. Use only synthetic data and local fixtures. Do not print credentials, case data or secrets. Do not push, publish, merge or change access settings as part of this skill.

Installation and the packed-consumer check may require registry access; a warm checkout is not proof that the suite is offline. If dependencies, browsers, an approved runtime or a required report are unavailable, state the blocker and keep that check unpassed. Do not install, upgrade or download an alternative toolchain silently.

## Return evidence

Report the requested action, checkout and commit/dirty state, commands actually run, pass/fail/blocked result and paths to relevant native reports. For the full gate inspect `test-results/lane-provenance/run.json`, the required contracts result and `test-results/odhin/browser/index.html`; include its run ID and source snapshot when available. A feature row represents required test outcomes, not complete feature or code coverage. For a failure, include the first causal evidence and what remains unverified. For a running gallery, include the local URL and process ownership/stop instructions. Do not claim all four libraries are locally covered while their migration is incomplete.
