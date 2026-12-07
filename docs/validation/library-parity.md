# Original-library parity milestone

**Status: not yet certified.** Core contains the consolidated implementations, but a complete comparison of supported behaviour and original test assertions remains open. Passing the Core suite or copying an original implementation does not close that comparison.

## Baselines executed on 4 December 2026

The original suites ran in isolated, unchanged-source snapshots on Node 24.22.2, using each repository's pinned Yarn. Existing developer checkouts were preserved. All four original builds and their scripted lint checks passed; those scripts have different scopes.

| Original library | Pinned source commit | Original unit outcomes |
| --- | --- | --- |
| CommonLib | `880125eec3a561ba5e4938a4fed8a6077688fb0e` | 560 passed, 1 original skip |
| CCD Toolkit | `64356ad3baa57f6dbb5b40bd946eda80317e2f8a` | 3,546 passed, 32 original skips |
| Translation | `674b66f3ee9f486e78e85f3463a5ffa9ba7b8549` | 61 passed, no skips |
| Node-lib | `ebcdb88c8d8fdb819d035d1942d380ea0b647ec9` | 105 passed, 29 original skips |

These are executed runner outcomes, not a common denominator for migration completion. Parameterized cases, test helpers, test layers and runner expansion differ. Disabled tests and advisory scans must retain their original classification; a successful advisory test can still report accessibility findings.

Original browser baselines also passed at those pinned snapshots: CommonLib's 254 functional journeys on each of Chromium, Firefox and WebKit; Toolkit's 133 configured Chromium cases; and Translation's nine functional journeys on each of the three engines. Translation's two separate accessibility advisory tests recorded landmark and Welsh document-language findings despite passing as advisory tests.

CommonLib's separate strict automated accessibility run completed all 92 cases: 58 passed and 34 failed, with no scanner execution errors. Those findings need ownership and Core-counterpart triage; they are not 34 confirmed Core defects. Automated scanner and heuristic results do not replace assistive-technology acceptance. The original Toolkit packaged-consumer check was not run in this baseline. These results establish a reference for the comparison, not equivalent Core execution.

The Core branch `codex/wizard-flow-parity-20261204` passed the complete local `test:all` gate on Node 24.22.2 and checked-in Yarn 4.19.0 with 3,675 required outcomes. This run is bound to source SHA `8f607815b6012b8277baf9cb190c2df00d8070cb`, run `7c97a872-dae6-4361-a948-e755a19559fe` and source snapshot `8c4d32f751fc859addbcc233f19de732b422fd64181a05e04cffea1e5da4106c`. The receipt records a dirty worktree because these parity inventory changes were not committed; its source snapshot matched the full test-and-ledger state. The total combines native, browser and package checks; tooling self-checks run separately, and behaviours can appear in multiple lanes, so it is not a count of unique upstream scenarios ported. Editor coverage was 93.47% lines, 93.57% statements, 92.27% functions and 87.15% branches, above the 85% threshold for each metric within the report scope described below. The report mapped 497 owned files, left 518 candidates unmeasured and recorded 92 provider-remapping warnings; unmeasured files are excluded from those percentages. Odhín's browser report completed 58 feature groups. This paragraph was refreshed after the run to record its identity; no code, tests or ledger data changed afterward. The final documentation bytes are therefore not part of the run snapshot. This is local evidence; it does not establish exact-head CI, full assertion parity, consumer acceptance or release readiness.

## What closes parity

## Latest local parity increment

The Core test host now carries the seven CommonLib service-selection journeys as strict Chromium contracts: mixed-case filtering and keyboard selection, selected-option exclusion and restoration, select-all expansion and replacement, select-all removal, single-selection replacement, disabled-state focus preservation and the explicit `disabled=false` contract. They run through a dedicated `/service-selection` gallery, are registered in the browser inventory and feature-evidence map, and are covered by the contract-gate fixtures. A fresh local test-host run passed all seven in 4.0 seconds on Node 24.22.2. This is a completed parity slice, not a claim that the remaining CommonLib or Toolkit inventory is reconciled.

The same seven service-selection journeys now have a local three-engine matrix in [`tests/browser/service-selection/matrix.config.mjs`](../../tests/browser/service-selection/matrix.config.mjs). With the Core gallery running on port 4307, Chromium, Firefox and WebKit each passed all seven journeys (21/21 total) on Node 24.22.2. The matrix is an additional cross-engine confidence check; the required evidence inventory remains Chromium-only until the scheduled multi-engine acceptance lane is enabled.

The Core editor-date gallery now covers the Toolkit's mandatory and calendar-validity browser contracts: an incomplete date remains invalid until completed, a cleared mandatory date is rejected before a complete value is accepted, and an impossible date such as `2024-02-31` is rejected. These scenarios pass in the local Chromium lane and are registered as required browser evidence.


For each supported capability, record:

1. The original public contract and its Core entry point: exported types, token/provider identity, component inputs/outputs, services, routes, defaults, persistence and required styles/assets.
2. Meaningful original assertions and their Core replacements. Record reused, transformed, strengthened and intentionally changed behaviour separately. A matching test title or exported name is only a discovery aid.
3. Executed Core proof, including relevant failure paths and source/installed-package use. Add browser journeys where browser behaviour matters. A test must fail when its claimed contract is broken.
4. Any intentional difference and the existing decision or outstanding acceptance needed for it. Do not recreate approvals already recorded or count unsupported invalid inputs as supported legacy contracts without evidence.
5. Unassessed and uncovered requirements, with no required row silently omitted from the completion claim.

The [legacy disposition ledger](../../tests/legacy-test-dispositions.json) is a partial cross-reference. Its `scope.complete` remains false until the exhaustive comparison is reconciled. Larger Core test counts do not close its missing rows. At the pinned revisions, the inventory contains 118 CommonLib test specs (20 referenced by behavior groups; 98 still unassessed), 348 Toolkit entries (63 referenced; 284 unassessed; one Jenkins pipeline spec classified as supporting), 10 Translation test files (all referenced) and 17 Node-lib test files (16 referenced; one no-op `expect(true)` placeholder explicitly retired). The Toolkit entries comprise 347 unit/browser `*.spec.*` files, including one packaged-consumer header spec, and `playwright_tests/jenkins/validate.spec.groovy`; `tsconfig.spec.json` is excluded because it is test compiler configuration, not an executable test. “Referenced” means at least one behavior group points to that file, not that every assertion in it has been reconciled. Inventory digests were derived from file lists at the pinned source commits; tests guard the checked-in paths against those counts and digests without fetching other repositories at runtime. For example, the Toolkit query-reply and document-upload error contracts now point to existing Core assertions; the upstream 502 test with a tautological expectation is explicitly not counted as evidence. The remaining unassessed files are a triage backlog, not a claim that all their behavior is missing from Core.

## Coverage comparison

Core's source report currently measures the Editor, Translation and Node capability families. Other UI, forms and browser sources are outside those percentages; they may still have tests. The report exposes that scope rather than inventing executable counters for erased types and barrels.

Original Istanbul coverage and Core provider-remapped coverage use different file sets and counters. Toolkit's original LCOV even includes test fixtures, helpers and mocks. CommonLib's original report omits some executable owned files. Compare source ownership and meaningful assertions before interpreting a percentage increase. Do not shrink a denominator to reach a target. Editor must remain above 85% for lines, statements, functions and branches; that threshold alone is not full-library parity.

## Developer verification

Use the [local development workflow](../development.md) for installation, gallery startup, focused checks and the full `test:all` gate. Inspect the native reports, required-contract results and source-coverage scope together. Retain the command, source revision, run identity and any failed trace; videos are not required.

Before a parity certification, refresh all four source masters, reconcile intervening changes, freeze the candidate, run the complete local suite and final lint, and inspect exact-head CI and required review. Real application adoption, backend/provider policy, publishing and retirement remain separate milestones; an installed test host does not prove Webapp, Approve Organisations or Manage Organisations integration.
