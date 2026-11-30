# Cross-browser assurance

Pull requests keep the existing Chromium acceptance gate. The separate **Cross-browser assurance (manual)** workflow validates a selected revision using read-only permissions. It runs the unchanged full foundation gate and dependency audit, plus separate Chromium, Firefox and WebKit functional-gallery jobs. These jobs are additional assurance, not proof of downstream application acceptance. Nightly activation remains an open delivery gate; no cron trigger is enabled.

The pinned Playwright 1.65.1 Firefox build 1572 has two observed accessibility-scan crashes matching [upstream issue #43967](https://github.com/microsoft/playwright/issues/43967). Both scans stay enabled and their failures remain failures. The [upstream browser roll #43982](https://github.com/microsoft/playwright/pull/43982) contains the fixed build 1575 on the development line; this repository keeps its approved stable toolchain. Activate the planned 02:23 UTC nightly only after a supported stable manifest includes the fix, the minimal reproduction passes, and all three complete engine matrices pass. Manual execution is available meanwhile; a failing Firefox job is not accepted or waived.

Each engine must discover and pass every functional browser contract in `tests/contracts.json`. The only excluded contracts are the six reviewed Chromium visual baselines; Firefox and WebKit do not compare or generate those PNGs. The runner then repeats all four Welsh translation persistence, HTTP-fallback, malformed-response and late-response journeys five times each. These journeys actually change the Core language and inspect translated content/cache behavior. A browser locale alone would not prove Welsh support.

Run one engine locally after the ordinary immutable installation and build:

```sh
node --version # v24.22.2
node .yarn/releases/yarn-4.19.0.cjs install --immutable
node .yarn/releases/yarn-4.19.0.cjs build
node tests/scheduled-browser/run.mjs firefox
```

Use `chromium`, `firefox` or `webkit`. The installed Playwright version and matching browser binaries must be available. Each engine uses two workers, zero retries, isolated browser contexts, and a private gallery on port 4307; stop another gallery first. Run the three commands sequentially on one checkout. The existing evidence lock prevents concurrent supervised runs from overwriting reports.

Reports are under `test-results/scheduled-browser/<engine>/`: separate `functional` and `repeat` HTML, JSON, JUnit, actual engine/version/toolchain records and failure traces. `verified.json` exists only after both complete inventories pass at the unchanged, normally built source snapshot. Empty discovery, filtered inventories, missing/duplicate outcomes, skips, expected failures and retries fail verification. Failure traces remain available; videos are disabled. Native Mac runs prove that platform only.

For Linux parity, reuse the exact pinned Playwright/Node24 Docker image and isolated-volume setup in [the visual guide](../visual/README.md). Replace its final Playwright command with `node tests/scheduled-browser/run.mjs <engine>` after the normal build. Run with `--platform linux/amd64` to match Actions, and do not copy Mac `node_modules` into Linux. The image contains matching browsers; no browser download or backend credentials are needed. The full foundation job keeps the reviewed Linux Chromium visual comparisons separate.

The manual workflow has its own concurrency group and cannot cancel push or PR CI. All jobs use read-only repository permissions and SHA-pinned actions. Manual matrix reports are retained as artifacts, including failures; they do not update public Odhín Pages. The existing trusted publisher still handles its original default-branch CI sources. Each artifact is named with its engine and source commit. A pass applies to that revision and toolchain, not a future dependency update or a consumer release.
