# Core library package release

## Selected direction

The first release candidate is `@hmcts/rpx-xui-core-lib@0.1.0-alpha.1`. It is unpublished on public npm. The plan is to publish under `next` through GitHub OIDC after an npm owner configures and verifies the Trusted Publisher and the release owners approve the candidate. The Angular package targets Angular 22. Core framework peers use `^22.3.0` and Angular Material, CDK and the Material Moment adapter use `~22.3.0`. Publication requires the owner setup and approvals below. [Core package manifest](../projects/core-lib/package.json)

`case/editor-source` exports the Core-owned date-time picker used by the palette and date range. Applications can import `case/datetime-picker-v22` when they need the picker without the editor. The rendered contracts cover date and time formats, field bounds and calendar selection. Package admission builds a minimal picker consumer on Angular `22.3.0` and checks that the picker declarations and runtime exclude `@ngxmc/datetime-picker`. A separate package check verifies that the editor-source declarations and the dependency graph loaded by `CaseViewerModule` also exclude it. [Editor public API](../projects/core-lib/case/editor-source/public-api.ts) · [Rendered picker contracts](../tests/editor/datetime-picker-rendered-parity.spec.ts) · [Packed package checks](../tests/package/verify-package.mjs)

`case/datetime-picker-shared` is an internal implementation entry. Import the picker from one of the public entries above.

## Required owner setup before any release

The Core release owner and security owner must approve the exact version/tag, public exposure, supported peer cohort and rollback/deprecation policy. Before a GitHub Release is created, an administrator must:

1. Verify ownership of the npm scope and package name. If the package does not yet exist, an authorised npm maintainer must first create it with a reviewed, digest-recorded `0.1.0-alpha.0` reservation using `npm stage publish <reviewed-alpha.0-tarball> --access public --tag bootstrap` from an authenticated session. The reservation tarball must identify `@hmcts/rpx-xui-core-lib` at `0.1.0-alpha.0`; do not stage the current `0.1.0-alpha.1` candidate. Staging creates the package settings without making that version installable. Record its stage ID; do not approve the reservation. The staged version occupies its semver slot, so the first installable Core release remains `0.1.0-alpha.1`. After that release succeeds, the maintainer rejects the unused reservation with 2FA. If the package already exists, verify its actual owner and skip this reservation step. See [npm staged publishing](https://docs.npmjs.com/cli/v11/commands/npm-stage/) and [new-package support](https://github.blog/changelog/2026-10-02-npm-staged-publishing-now-supports-creating-new-packages/).
2. Configure npm Trusted Publishing for the package with GitHub organisation `hmcts`, repository `rpx-xui-core-lib`, workflow filename `publish-core-npm.yml` and environment `npm-publish`. Explicitly permit direct `npm publish`: new trusted-publisher connections allow staged publishing by default, while direct publishing is a separate permission required by this workflow. Complete the first successful publish within npm's two-day publisher-configuration window.
3. Configure the GitHub `npm-publish` environment with XUI Admins and ExUI team as eligible required reviewers, self-review disabled, administrator bypass disabled, and the `v*` tag policy. GitHub requires approval from one listed reviewer/team, not both teams.
   For the first-alpha bootstrap only, also configure `core-alpha-approval`, `security-alpha-approval`, and `translation-alpha-approval` as three separate protected environments. Each must have exactly its named owner team as reviewer, self-review disabled, administrator bypass disabled, and only the `v*` tag policy. Confirm the Core, security and Translation team assignments and member permissions with their owners before enabling the release. GitHub requires only one approval within an environment; the separate jobs make all three approvals necessary for the same release run.
4. Set repository variable `CORE_NPM_PUBLISH_ENABLED=true` only after those controls and required PR/master gates are verified.
5. Confirm that the exact version is available and not already published.

The public npm lookup used for this assessment returned E404 for this name. npm can return the same response when a package is private or the caller lacks permission, so this does not prove that the name is unclaimed. The package owner must verify the package state and scope ownership before staging anything. The reservation requires a reviewed archive and owner action; it does not approve the installable release or justify a long-lived publish token.

The workflow requires a prerelease tag matching `v<package version>` and a tagged commit reachable from the default branch. It runs an immutable install, the full Core suite, the compatibility checks for the selected release route and a dependency audit. It records a SHA-256 digest for the tested tarball. The verify job checks the live `npm-publish` protections before running the suite. The publish job checks those protections again after approval, verifies the downloaded tarball digest and uses OIDC to publish with npm provenance under `next`. [Publish workflow](../.github/workflows/publish-core-npm.yml)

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

The package declares `ngx-editor@19.1.1` and version-specific optional peers for CCPay and Media Viewer. The CCPay range includes `6.6.3-cme-1202-angular-22.4` and the Viewer range includes `4.2.50-exui-5327-a22.2`. Use the manifest for the full ranges. Each application still needs an immutable install of the exact registry versions, a clean resolved peer graph and canonical Translation identity among the installed packages. [Core package manifest](../projects/core-lib/package.json) · [Compatibility decisions](../tests/fixtures/compatibility/decisions.json)

Strict releases require a passing current compatibility matrix. If the matrix remains blocked for `v0.1.0-alpha.1`, owners can use the separately approved bootstrap route above. Its attestation records that the matrix is blocked. Keep application adoption approval separate.

Each of AO, MO and MC must adopt the exact registry version and integrity digest through a reviewed change on its Angular 22 branch. Build and test the application, exercise the affected journeys and verify rollback. Record the package digest against the deployed revision used for AAT. A local tarball can support a rehearsal.

Do not unpublish a consumed package as rollback. Deprecate an unsafe prerelease and publish a corrected successor; keep the prior version immutable and record the digest and consumer state.
