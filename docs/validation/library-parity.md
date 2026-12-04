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

The latest clean Core code candidate, `f3b6d268951c334c9ecf453d86e8592c5d57e8d7`, passed the complete local `test:all` gate on Node 24.22.2 and checked-in Yarn 4.19.0 with 3,675 required outcomes. That total combines native, browser and package checks; tooling self-checks run separately, and behaviours can appear in multiple lanes, so it is not a count of unique upstream scenarios ported. The same run reported Editor coverage of 93.47% lines, 93.57% statements, 92.27% functions and 87.15% branches, exceeding the 85% threshold for each metric within the report scope described below. The report mapped 497 owned files, left 518 candidates unmeasured and recorded 105 provider-remapping warnings; unmeasured files are excluded from those percentages. Odhín's browser report completed 58 feature groups. Evidence is tied to run `b3c90cf4-d68c-4d41-b1f5-e96bcaedd3a6` and source snapshot `cdec823ccccf301cca6a71e17df117925f6d69515ea199e341c7780659a0e812`. This is local evidence; it does not establish exact-head CI, full assertion parity, consumer acceptance or release readiness.

## What closes parity

For each supported capability, record:

1. The original public contract and its Core entry point: exported types, token/provider identity, component inputs/outputs, services, routes, defaults, persistence and required styles/assets.
2. Meaningful original assertions and their Core replacements. Record reused, transformed, strengthened and intentionally changed behaviour separately. A matching test title or exported name is only a discovery aid.
3. Executed Core proof, including relevant failure paths and source/installed-package use. Add browser journeys where browser behaviour matters. A test must fail when its claimed contract is broken.
4. Any intentional difference and the existing decision or outstanding acceptance needed for it. Do not recreate approvals already recorded or count unsupported invalid inputs as supported legacy contracts without evidence.
5. Unassessed and uncovered requirements, with no required row silently omitted from the completion claim.

The [legacy disposition ledger](../../tests/legacy-test-dispositions.json) is a partial cross-reference. Its `scope.complete` remains false until the exhaustive comparison is reconciled. Larger Core test counts do not close its missing rows. At the pinned revisions, the Node-lib inventory now accounts for all 17 source test files (16 mapped to behavior groups; one no-op `expect(true)` placeholder explicitly retired), and the Translation inventory maps all 10 source test files. This is file-level accounting, not proof that every assertion in those files has an equivalent Core assertion. CommonLib and Toolkit do not yet have exhaustive source test-file inventories.

## Coverage comparison

Core's source report currently measures the Editor, Translation and Node capability families. Other UI, forms and browser sources are outside those percentages; they may still have tests. The report exposes that scope rather than inventing executable counters for erased types and barrels.

Original Istanbul coverage and Core provider-remapped coverage use different file sets and counters. Toolkit's original LCOV even includes test fixtures, helpers and mocks. CommonLib's original report omits some executable owned files. Compare source ownership and meaningful assertions before interpreting a percentage increase. Do not shrink a denominator to reach a target. Editor must remain above 85% for lines, statements, functions and branches; that threshold alone is not full-library parity.

## Developer verification

Use the [local development workflow](../development.md) for installation, gallery startup, focused checks and the full `test:all` gate. Inspect the native reports, required-contract results and source-coverage scope together. Retain the command, source revision, run identity and any failed trace; videos are not required.

Before a parity certification, refresh all four source masters, reconcile intervening changes, freeze the candidate, run the complete local suite and final lint, and inspect exact-head CI and required review. Real application adoption, backend/provider policy, publishing and retirement remain separate milestones; an installed test host does not prove Webapp, Approve Organisations or Manage Organisations integration.
