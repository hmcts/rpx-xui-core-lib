# Core library package release

## Selected direction

The migration delivery decision is to prepare a public npm package using GitHub OIDC Trusted Publishing, with Core peer support for Angular 20.3 and Angular 22.3. The proposed first version is `0.1.0-alpha.1`, published only with the `next` dist-tag. This is a candidate, not an approved release. No package is published by this repository change.

The package now has a separate `@hmcts/rpx-xui-core-lib/case/datetime-picker-v22` entry for the Core-owned date-time picker. Package admission verifies its declarations/runtime and compiles a minimal Angular 22.3 consumer, while the existing `case/editor-source` entry remains on the Angular 20 picker dependency. This proves the new entry can be consumed by the tested Angular 22 toolchain; it does not prove full editor-source or application compatibility with Angular 22. The v22 picker contract covers format-driven date/time fields, field bounds, keyboard/overlay behavior and date selection; unsupported legacy third-party presentation settings are not exposed.

The `case/datetime-picker-shared` package subpath is an internal implementation seam used by Core's Angular 20 and Angular 22 picker entries. Consumers should import the picker entry they use, not this helper subpath; Core may change it without treating those helper exports as a supported application API.

## Required owner setup before any release

The Core release owner and security owner must approve the exact version/tag, public exposure, supported peer cohort and rollback/deprecation policy. Before a GitHub Release is created, an administrator must:

1. Configure npm Trusted Publishing for `hmcts/rpx-xui-core-lib` and `.github/workflows/publish-core-npm.yml`.
2. In npm's trusted-publisher settings, explicitly allow `npm publish`, select the exact repository/workflow and `npm-publish` environment, and complete the first successful publish within npm's two-day publisher-configuration window.
3. Configure the GitHub `npm-publish` environment with XUI Admins and ExUI team as eligible required reviewers, self-review disabled, administrator bypass disabled, and the `v*` tag policy. GitHub requires approval from one listed reviewer/team, not both teams.
   For the first-alpha bootstrap only, also configure `core-alpha-approval`, `security-alpha-approval`, and `translation-alpha-approval` as three separate protected environments. Each must have exactly its named owner team as reviewer, self-review disabled, administrator bypass disabled, and only the `v*` tag policy. Confirm the Core, security and Translation team assignments and member permissions with their owners before enabling the release. GitHub requires only one approval within an environment; the separate jobs make all three approvals necessary for the same release run.
4. Set repository variable `CORE_NPM_PUBLISH_ENABLED=true` only after those controls and required PR/master gates are verified.
5. Confirm that the exact version is available and not already published.

The public npm lookup used for this assessment returned E404 for this name. npm can return the same response when a package is private or the caller lacks permission, so this does not prove that the name is unclaimed. The package owner must verify the package state and scope ownership before configuring a publisher. If the package is new, approve a bootstrap path compatible with OIDC; if it already exists, confirm the authorized package and publisher settings. Do not substitute a long-lived publish token or publish an unapproved placeholder version.

The workflow accepts only a prerelease tag matching `v<package version>`, requires the tag commit to be reachable from the default branch, runs immutable install, the full Core suite, strict current-profile compatibility and production dependency audit, and packages the exact tested tarball with a SHA-256 digest. The verify job checks the live `npm-publish` protections before running the suite; after environment approval, the publish job checks them again immediately before publishing. The publish job verifies the downloaded tarball digest, receives only `id-token: write`, clears token auth and publishes with npm provenance to the `next` tag. It never moves a prerelease onto `latest`.

A green PR check or package build does not configure npm trusted publishing, approve public exposure, or approve a GitHub Release. A missing `CORE_NPM_PUBLISH_ENABLED` stops the release-verification job. A missing GitHub environment does not provide an approval gate: GitHub can create a referenced environment without protection rules. The workflow fails closed unless the environment still lists both eligible reviewer teams, has self-review disabled, denies administrator bypass, and allows exactly the `v*` tag policy. One listed reviewer/team approval is sufficient under GitHub's environment semantics; the two required PR approvals including CODEOWNER are a separate gate. Before setting the repository variable or publishing, an administrator must verify `npm-publish` and that npm Trusted Publishing names this exact repository, workflow, and environment. Do not bypass those checks or set the variable from a PR. See [GitHub environment configuration](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) and [reviewer behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).

For `v0.1.0-alpha.1` only, a release owner may supply `CORE_FIRST_ALPHA_BOOTSTRAP_RECORD` with `schemaVersion: 1`, `mode: first-alpha-bootstrap`, `decision: requested`, the exact tag/source SHA/archive SHA-256, and `auditReference`. This record is evidence of the requested exception, not an approval. The verify job retains the blocked matrix and private Translation counterpart proof. The three separate environment approvals must succeed before `npm-publish` can start. The published attestation labels the matrix `blocked` and binds the request-record digest; do not describe this route as strict compatibility acceptance. Clear the variable after the attempt.

## Approving one frozen candidate

Keep the list of required decisions and their scope in `tests/fixtures/compatibility/decisions.json`. The release owner collects the reviewed decisions separately once the commit and full-suite package are frozen. For each entry preserve its ID, selection, conflict and required proof. Record `status` as `accepted` only with actual owner and reviewer agreement. Include `owner`, `reviewer`, `evidence` (a review record reference), `sourceSha` (the full release commit) and `artifactSha256` (the digest of `test-results/package-evidence/candidate.tgz`). Keep credentials, personal data and confidential evidence out of this file.

Before enabling the release, test the reviewed JSON array from outside the clean checkout.

```sh
node scripts/check-compatibility.mjs --current --candidate test-results/package-evidence/candidate.tgz --approvals "$APPROVALS_FILE"
```

An authorised administrator sets the repository variable `CORE_COMPATIBILITY_APPROVALS` to that reviewed JSON array for the release. Restrict variable administration to trusted release owners. Clear it after the release or when the candidate changes. The checks validate the supplied fields. The administrator and protected reviewer are responsible for verifying who authorised each decision.

Before approving publication, download the verification artifact and compare the approval digest in `core-lib-verification.json` against the SHA-256 of the independently reviewed file, including its exact whitespace. Match the commit, package digest, suite run and profile results. Reject discrepancies. Archive the reviewed file and receipt with the release evidence before the 30-day artifact expiry. Raw approvals stay outside the uploaded artifact.

The verification job checks the commit, approved package and native compatibility results. It compares the staged archive and approval digests with the report before upload. A new commit or different package bytes require new approval. Investigate any packaging drift before retrying. Existing peer, identity and protected environment checks still apply.

## Compatibility and adoption

The package metadata proposes Angular 20.3 and 22.3 peer ranges, but this does not establish dual-cohort compatibility. A disposable AO Angular 22.3 consumer build and two Reinvite boundary tests passed; this is narrow evidence only. The new `case/datetime-picker-v22` subpath removes the Angular 20-only picker from that entry's packed declaration/runtime and compiles in an isolated Angular 22.3 consumer. The existing `case/editor-source` remains tied to the Angular 20 picker, so it is not full editor-source dual-cohort proof. Core's peer range accepts CCPay `6.5.28`, `6.6.1`, and the published Angular 22 prerelease `6.6.2-cme-1202-angular-22.1`; that prerelease declares Angular `^22.2.6` peers and requires Translation `1.2.20-angular-22-upgrade`. This range only identifies acceptable package versions. The current MO Angular 22 PR still uses CCPay `6.5.28`, so the peer graph remains blocked until its owner moves to a compatible package and validates the exact Core artifact. The Angular 22 `ngx-editor@19.1.1` cohort still conflicts with current Angular 20 consumers. Media Viewer and consumer dependency graphs also need exact packed validation. These are blockers, not accepted warnings. The release workflow requires the strict matrix to pass, so publication remains blocked until the relevant library owners resolve the graph and complete packed validation for both Angular cohorts.

After a prerelease is approved, AO should adopt the exact registry version and integrity digest in a reviewed change, run install/build, focused and full journeys, rollback proof, then AAT against the deployed revision with the package digest recorded. MO/Webapp adoption and MC deployed artifact identity are separate owner gates. A local `file:` tarball is not a release.

Do not unpublish a consumed package as rollback. Deprecate an unsafe prerelease and publish a corrected successor; keep the prior version immutable and record the digest and consumer state.
